"""PrivAssist FastAPI Backend serving Parallel HR/DSAR Orchestration, MCP, HITL & ROI APIs."""

import json
import os
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Any, Literal, Optional

from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from src.guardrails import load_rbac_matrix
from src.mcp_tools import get_mcp_mode, get_runtime_snapshot, reset_sandbox_state
from src.policy_rag import load_and_index_policy, search_policy
from src.privacy_desk import list_hitl_queue, process_hr_request, resolve_hitl_decision
from src.redactor import redact_employee_record
from src.schemas import HITLDecision

ROOT_DIR = Path(__file__).resolve().parent

@asynccontextmanager
async def lifespan(_app: FastAPI):
    load_and_index_policy()
    yield


app = FastAPI(title="PrivAssist HR & Compliance API", version="2.0.0", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class ProcessHRPayload(BaseModel):
    request_id: Optional[str] = None
    workflow: Optional[Literal["onboarding", "access_request", "offboarding", "dsar_privacy"]] = None
    dsar_subtype: Optional[Literal["access", "erasure", "correction"]] = None
    emp_id: str = ""
    actor_emp_id: Optional[str] = None
    requester_name: str = ""
    requester_email: str = ""
    target_role: str = ""
    department: str = ""
    is_role_transfer: bool = False
    requested_tools: list[str] = Field(default_factory=list)
    requested_asset_type: str = ""
    identity_verified: bool = True
    raw_request_text: str
    use_llm: bool = True


class ModePayload(BaseModel):
    mode: Literal["live", "sandbox"]


@app.get("/api/health")
def health() -> dict[str, Any]:
    return {"status": "ok", "mcp_mode": get_mcp_mode()}


@app.get("/api/scenarios")
def get_scenarios() -> list[dict[str, Any]]:
    data = json.loads((ROOT_DIR / "data" / "hr_demo_scenarios.json").read_text(encoding="utf-8"))
    return data["hr_scenarios"]


@app.post("/api/process")
def process_request(payload: ProcessHRPayload) -> dict[str, Any]:
    req_dict = {k: v for k, v in payload.model_dump().items() if v is not None and k != "use_llm"}
    return process_hr_request(req_dict, use_llm=payload.use_llm)


@app.get("/api/hitl")
def get_hitl() -> list[dict[str, Any]]:
    return list_hitl_queue()


@app.post("/api/hitl/{request_id}/decide")
def decide_hitl(request_id: str, body: HITLDecision) -> dict[str, Any]:
    res = resolve_hitl_decision(request_id, body.decision, body.reviewer, body.note)
    if res["status"] == "not_found":
        raise HTTPException(status_code=404, detail=f"HITL ticket {request_id} not found")
    return res


@app.get("/api/rbac-matrix")
def rbac_matrix() -> dict[str, Any]:
    return load_rbac_matrix()


@app.get("/api/policy/search")
def policy_search(q: str = Query(..., min_length=2), n: int = Query(3, ge=1, le=8)) -> list[dict[str, Any]]:
    return search_policy(q, n_results=n)


@app.get("/api/dashboard")
def dashboard() -> dict[str, Any]:
    snap = get_runtime_snapshot()
    safe_employees = [redact_employee_record(e, mask_restricted=True) for e in snap["employees"]]
    seats = snap["saas_licenses"]
    audit = snap["audit_log"]
    hitl = snap["hitl_queue"]

    revoked_seats = [s for s in seats if s["status"] == "revoked"]
    active_seats = [s for s in seats if s["status"] == "active"]
    monthly_reclaimed = sum(s["monthly_cost_inr"] for s in revoked_seats)
    monthly_active_spend = sum(s["monthly_cost_inr"] for s in active_seats)
    hours_saved = round(sum(a.get("roi", {}).get("hours_saved", 0.0) for a in audit), 1)
    blocked_count = sum(1 for a in audit if str(a.get("action", "")).startswith("BLOCKED_"))

    return {
        "mcp_mode": snap["mcp_mode"],
        "metrics": {
            "total_employees": len(safe_employees),
            "active_seats": len(active_seats),
            "revoked_seats": len(revoked_seats),
            "monthly_active_spend_inr": monthly_active_spend,
            "monthly_reclaimed_inr": monthly_reclaimed,
            "annual_reclaimed_inr": monthly_reclaimed * 12,
            "hours_saved": hours_saved,
            "blocked_threats": blocked_count,
            "pending_hitl": sum(1 for h in hitl if h["status"] == "PENDING_APPROVAL"),
            "audit_events": len(audit),
        },
        "employees": safe_employees,
        "saas_licenses": seats,
        "it_assets": snap["it_assets"],
        "hitl_queue": hitl,
        "audit_log": list(reversed(audit)),
    }


@app.post("/api/reset")
def reset_demo() -> dict[str, Any]:
    return reset_sandbox_state()


@app.post("/api/mode")
def toggle_mode(body: ModePayload) -> dict[str, Any]:
    os.environ["FORCE_LOCAL_MCP"] = "1" if body.mode == "sandbox" else "0"
    return {"mcp_mode": get_mcp_mode()}


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(
        "api:app",
        host="127.0.0.1",
        port=8000,
        reload=True,
        reload_excludes=["frontend/*", "data/*", "chroma_db/*", ".venv/*"],
    )

