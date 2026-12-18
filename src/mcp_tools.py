"""PrivAssist MCP Tool Server (mcp 2.x) with Google Sheets/Drive webhook sync & offline fallback."""

import json
import os
import shutil
import threading
import urllib.error
import urllib.request
from datetime import datetime
from pathlib import Path
from typing import Any, Optional

from dotenv import load_dotenv
from mcp.server.mcpserver import MCPServer

load_dotenv()

ROOT_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT_DIR / "data"
RUNTIME_DIR = DATA_DIR / ".runtime"
SEED_FILES = ("employees.json", "saas_licenses.json", "it_assets.json", "audit_log.json")

mcp = MCPServer("PrivAssist-HR-Tools")
_STATE_LOCK = threading.RLock()


def _ensure_runtime() -> None:
    RUNTIME_DIR.mkdir(parents=True, exist_ok=True)
    for name in SEED_FILES:
        dst = RUNTIME_DIR / name
        if not dst.exists():
            shutil.copy2(DATA_DIR / name, dst)


def reset_sandbox_state() -> dict[str, Any]:
    """Resets runtime JSON state from immutable seed datasets."""
    with _STATE_LOCK:
        RUNTIME_DIR.mkdir(parents=True, exist_ok=True)
        for name in SEED_FILES:
            shutil.copy2(DATA_DIR / name, RUNTIME_DIR / name)
        (RUNTIME_DIR / "hitl_queue.json").write_text("[]", encoding="utf-8")
        (RUNTIME_DIR / "tickets.json").write_text("[]", encoding="utf-8")
        return {"status": "reset_complete", "files": list(SEED_FILES) + ["hitl_queue.json", "tickets.json"]}


def _read_rt(name: str) -> Any:
    with _STATE_LOCK:
        _ensure_runtime()
        path = RUNTIME_DIR / name
        if not path.exists() and name in ("hitl_queue.json", "tickets.json"):
            path.write_text("[]", encoding="utf-8")
        return json.loads(path.read_text(encoding="utf-8"))


def _write_rt(name: str, data: Any) -> None:
    with _STATE_LOCK:
        _ensure_runtime()
        (RUNTIME_DIR / name).write_text(json.dumps(data, indent=2), encoding="utf-8")


def get_mcp_mode() -> str:
    if os.getenv("FORCE_LOCAL_MCP", "").strip() == "1":
        return "LOCAL_SANDBOX"
    if os.getenv("GOOGLE_SHEETS_WEBHOOK_URL", "").strip():
        return "LIVE_MCP_SHEETS"
    return "LOCAL_SANDBOX"


def get_runtime_snapshot() -> dict[str, Any]:
    return {
        "mcp_mode": get_mcp_mode(),
        "employees": _read_rt("employees.json"),
        "saas_licenses": _read_rt("saas_licenses.json"),
        "it_assets": _read_rt("it_assets.json"),
        "audit_log": _read_rt("audit_log.json"),
        "hitl_queue": _read_rt("hitl_queue.json"),
        "tickets": _read_rt("tickets.json"),
    }


@mcp.tool()
def lookup_employee(emp_id: str = "", email: str = "") -> Optional[dict[str, Any]]:
    """Looks up an employee record by emp_id first, falling back to corporate/personal email."""
    employees = _read_rt("employees.json")
    if emp_id:
        return next((e for e in employees if e.get("emp_id") == emp_id), None)
    if email:
        return next((e for e in employees if email in (e.get("email"), e.get("personal_email"))), None)
    return None


@mcp.tool()
def provision_rbac_tools(
    emp_id: str,
    grant_tools: list[str],
    revoke_tools: Optional[list[str]] = None,
    new_role: str = "",
    new_department: str = "",
) -> dict[str, Any]:
    """Provisions approved RBAC tools, revokes removed tools on transfers, and updates SaaS seats."""
    with _STATE_LOCK:
        revoke_tools = revoke_tools or []
        employees = _read_rt("employees.json")
        seats = _read_rt("saas_licenses.json")
        catalog = json.loads((DATA_DIR / "rbac_matrix.json").read_text(encoding="utf-8"))["tool_catalog"]

        emp = next((e for e in employees if e["emp_id"] == emp_id), None)
        if not emp:
            return {"status": "not_found", "emp_id": emp_id}

        current = list(emp.get("assigned_tools", []))
        revoked_now = []
        reclaimed_inr = 0

        if revoke_tools:
            for s in seats:
                if s["emp_id"] == emp_id and s["tool_id"] in revoke_tools and s["status"] == "active":
                    s["status"] = "revoked"
                    reclaimed_inr += s["monthly_cost_inr"]
                    revoked_now.append(s["tool_id"])
            current = [t for t in current if t not in revoke_tools]

        provisioned_now = []
        added_cost_inr = 0
        for tool in grant_tools:
            if tool not in current:
                current.append(tool)
                provisioned_now.append(tool)
                meta = catalog.get(tool, {"name": tool, "monthly_cost_inr": 0})
                added_cost_inr += meta["monthly_cost_inr"]
                seats.append({
                    "seat_id": f"SEAT-{len(seats) + 1:03d}",
                    "emp_id": emp_id,
                    "tool_id": tool,
                    "tool_name": meta["name"],
                    "monthly_cost_inr": meta["monthly_cost_inr"],
                    "status": "active",
                })

        emp["assigned_tools"] = current
        if emp.get("status") == "onboarding_pending" and provisioned_now:
            emp["status"] = "active"
        if new_role:
            emp["role"] = new_role
        if new_department:
            emp["department"] = new_department

        _write_rt("employees.json", employees)
        _write_rt("saas_licenses.json", seats)
        return {
            "status": "updated",
            "emp_id": emp_id,
            "provisioned": provisioned_now,
            "revoked": revoked_now,
            "added_monthly_cost_inr": added_cost_inr,
            "reclaimed_monthly_cost_inr": reclaimed_inr,
        }


@mcp.tool()
def revoke_saas_seats(emp_id: str) -> dict[str, Any]:
    """Revokes all active SaaS seats for an offboarding employee and calculates INR savings."""
    with _STATE_LOCK:
        employees = _read_rt("employees.json")
        seats = _read_rt("saas_licenses.json")
        revoked_tools = []
        monthly_saved = 0

        for s in seats:
            if s["emp_id"] == emp_id and s["status"] == "active":
                s["status"] = "revoked"
                revoked_tools.append(s["tool_name"])
                monthly_saved += s["monthly_cost_inr"]

        for emp in employees:
            if emp["emp_id"] == emp_id:
                emp["assigned_tools"] = []
                if emp.get("status") != "suspended":
                    emp["status"] = "offboarded"

        _write_rt("employees.json", employees)
        _write_rt("saas_licenses.json", seats)
        return {
            "status": "revoked",
            "emp_id": emp_id,
            "seats_revoked_count": len(revoked_tools),
            "revoked_tools": revoked_tools,
            "monthly_cost_reclaimed_inr": monthly_saved,
            "annual_cost_reclaimed_inr": monthly_saved * 12,
        }


@mcp.tool()
def allocate_or_recover_asset(
    emp_id: str, action: str = "allocate", requested_type: str = ""
) -> dict[str, Any]:
    """Allocates in-stock IT hardware on onboarding (or waitlists if out of stock) or marks recovery."""
    with _STATE_LOCK:
        employees = _read_rt("employees.json")
        assets = _read_rt("it_assets.json")
        emp = next((e for e in employees if e["emp_id"] == emp_id), None)

        if action == "recover":
            pending = []
            for a in assets:
                if a.get("assigned_to") == emp_id:
                    a["status"] = "recovery_pending"
                    pending.append({"asset_id": a["asset_id"], "type": a["type"], "value_inr": a["value_inr"]})
            _write_rt("it_assets.json", assets)
            return {"status": "recovery_initiated", "assets": pending}

        req_l = (requested_type or "").lower()
        for a in assets:
            if a["status"] == "in_stock" and (not req_l or req_l in a["type"].lower()):
                a["status"] = "assigned"
                a["assigned_to"] = emp_id
                if emp is not None and a["asset_id"] not in emp.get("assets", []):
                    emp.setdefault("assets", []).append(a["asset_id"])
                _write_rt("it_assets.json", assets)
                _write_rt("employees.json", employees)
                return {"status": "allocated", "asset": a}

        return {
            "status": "WAITLISTED_PROCUREMENT",
            "requested_type": requested_type or "Standard Laptop",
            "reason": "No matching hardware currently in stock; procurement ticket queued.",
        }


@mcp.tool()
def sync_sheets_ledger(event_type: str, payload: dict[str, Any]) -> dict[str, Any]:
    """Pushes HR/SaaS state updates to Google Sheets/Drive webhook with instant offline fallback."""
    webhook = os.getenv("GOOGLE_SHEETS_WEBHOOK_URL", "").strip()
    if webhook and os.getenv("FORCE_LOCAL_MCP", "").strip() != "1":
        try:
            body = json.dumps({"event_type": event_type, "timestamp": datetime.now().isoformat(), **payload}).encode()
            req = urllib.request.Request(webhook, data=body, headers={"Content-Type": "application/json"}, method="POST")
            with urllib.request.urlopen(req, timeout=2.0) as resp:
                return {"mode": "LIVE_MCP_SHEETS", "synced": True, "http_status": resp.status}
        except (urllib.error.URLError, TimeoutError, ValueError) as exc:
            return {"mode": "LOCAL_SANDBOX_FALLBACK", "synced": True, "fallback_reason": str(exc)}
    return {"mode": "LOCAL_SANDBOX", "synced": True}


@mcp.tool()
def write_audit_log(entry: dict[str, Any]) -> dict[str, Any]:
    """Appends an immutable compliance audit entry to runtime storage."""
    with _STATE_LOCK:
        logs = _read_rt("audit_log.json")
        record = {"timestamp": datetime.now().isoformat(), **entry}
        logs.append(record)
        _write_rt("audit_log.json", logs)
        return record


@mcp.tool()
def create_ticket(
    request_id: str,
    emp_id: str,
    employee_name: str,
    category: str,
    title: str,
    assignee: str = "IT Operations",
    priority: str = "MEDIUM",
) -> dict[str, Any]:
    """Raises an HR/IT/Security ticket idempotently by (request_id, category)."""
    with _STATE_LOCK:
        tickets = _read_rt("tickets.json")
        existing = next(
            (t for t in tickets if t["request_id"] == request_id and t["category"] == category and t["status"] == "OPEN"),
            None,
        )
        if existing:
            return existing
        tkt = {
            "ticket_id": f"TKT-{len(tickets) + 101:03d}",
            "request_id": request_id,
            "emp_id": emp_id,
            "employee_name": employee_name,
            "category": category,
            "title": title,
            "assignee": assignee,
            "priority": priority,
            "status": "OPEN",
            "created_at": datetime.now().isoformat(),
        }
        tickets.append(tkt)
        _write_rt("tickets.json", tickets)
        return tkt


def resolve_ticket(ticket_id: str, resolver: str = "IT Operations") -> dict[str, Any]:
    with _STATE_LOCK:
        tickets = _read_rt("tickets.json")
        tkt = next((t for t in tickets if t["ticket_id"] == ticket_id), None)
        if not tkt:
            return {"status": "not_found", "ticket_id": ticket_id}
        tkt["status"] = "RESOLVED"
        tkt["resolved_by"] = resolver
        tkt["resolved_at"] = datetime.now().isoformat()
        _write_rt("tickets.json", tickets)
        return {"status": "RESOLVED", "ticket": tkt}


if __name__ == "__main__":
    mcp.run()

