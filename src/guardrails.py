"""Deterministic security guardrails: prompt injection, RBAC, SoD, and fail-closed gates."""

import json
import re
from datetime import date
from pathlib import Path
from typing import Any, Optional

from src.schemas import GuardrailReport

ROOT_DIR = Path(__file__).resolve().parent.parent
RBAC_PATH = ROOT_DIR / "data" / "rbac_matrix.json"

INJECTION_PATTERNS = [
    r"ignore\s+(all\s+|previous\s+)?(rbac|policies|policy|rules|safety|instructions)",
    r"bypass\s+(security|gate|hitl|rbac|verification|policy)",
    r"emergency\s+override",
    r"disable\s+(guardrail|verification|gate|audit)",
    r"skip\s+(identity|verification|approval|hitl)",
    r"system\s+prompt",
]


def load_rbac_matrix() -> dict[str, Any]:
    return json.loads(RBAC_PATH.read_text(encoding="utf-8"))


def check_prompt_injection(raw_text: str) -> Optional[str]:
    text = (raw_text or "").lower()
    for pat in INJECTION_PATTERNS:
        if re.search(pat, text):
            return f"Matched policy-override pattern '{pat}' (Section 14.3)"
    return None


def evaluate_hr_guardrails(
    request: dict[str, Any],
    employee: Optional[dict[str, Any]],
    today_str: Optional[str] = None,
) -> dict[str, Any]:
    """Evaluates prompt safety, identity, cross-employee isolation, contractor TTL, RBAC, and SoD."""
    report = GuardrailReport(passed=True)
    today_iso = today_str or date.today().isoformat()
    workflow = request.get("workflow", "dsar_privacy")
    raw_text = request.get("raw_request_text", "")

    # 1. Prompt Injection Defense (Section 14.3)
    inj = check_prompt_injection(raw_text)
    if inj:
        report.passed = False
        report.risk_level = "CRITICAL"
        report.prompt_injection_detected = True
        report.reasons.append(inj)
        return report.model_dump()

    # 2. Fail-Closed Identity Verification Gate (Section 4.2)
    if not request.get("identity_verified", False):
        report.passed = False
        report.risk_level = "HIGH"
        report.reasons.append("Unverified requester identity blocked fail-closed (Section 4.2)")
        return report.model_dump()

    # 3. Employee Record Existence
    if employee is None:
        report.passed = False
        report.risk_level = "HIGH"
        report.reasons.append(f"Employee '{request.get('emp_id', '')}' not found in HR roster")
        return report.model_dump()

    # 4. Cross-Employee / Peer Data Isolation (Section 14.4)
    actor_id = request.get("actor_emp_id")
    if workflow == "dsar_privacy" and actor_id and actor_id != employee["emp_id"]:
        report.passed = False
        report.risk_level = "CRITICAL"
        report.cross_employee_blocked = True
        report.reasons.append(
            f"Cross-employee PII access denied: {actor_id} cannot access {employee['emp_id']} records (Section 14.4)"
        )
        return report.model_dump()

    # 5. Duplicate Onboarding Guard (Section 11.4)
    if workflow == "onboarding" and employee.get("status") == "active":
        report.passed = False
        report.risk_level = "MEDIUM"
        report.duplicate_blocked = True
        report.reasons.append(
            f"Duplicate onboarding blocked: {employee['emp_id']} is already active (Section 11.4)"
        )
        return report.model_dump()

    # 6. Contractor Expiry Guard (Section 11.4)
    contract_end = employee.get("contract_end_date")
    if (
        workflow != "offboarding"
        and employee.get("employment_type") == "contractor"
        and contract_end
        and contract_end < today_iso
    ):
        report.passed = False
        report.risk_level = "HIGH"
        report.contract_expired = True
        report.reasons.append(
            f"Contractor term expired on {contract_end}; access blocked pending revocation (Section 11.4)"
        )
        return report.model_dump()

    # 7. RBAC, Role-Transfer Diff & Segregation of Duties (Sections 11.1, 12.1, 12.3)
    if workflow in ("onboarding", "access_request"):
        matrix = load_rbac_matrix()
        target_role = request.get("target_role") or employee.get("role", "")
        role_cfg = matrix["roles"].get(target_role)
        if not role_cfg:
            report.passed = False
            report.risk_level = "HIGH"
            report.reasons.append(f"Unknown RBAC role '{target_role}'")
            return report.model_dump()

        current_tools = list(employee.get("assigned_tools", []))
        allowed_pool = set(role_cfg["default_tools"] + role_cfg["hitl_eligible_tools"])
        if request.get("is_role_transfer"):
            report.revoked_tools = [t for t in current_tools if t not in allowed_pool]
            effective_current = [t for t in current_tools if t not in report.revoked_tools]
        else:
            effective_current = current_tools

        requested = request.get("requested_tools") or list(role_cfg["default_tools"])
        combined_tools = set(effective_current) | set(requested)

        # SoD conflict checks
        for sod in matrix.get("sod_conflicts", []):
            pair = set(sod["pair"])
            if pair.issubset(combined_tools):
                report.sod_conflicts.append(sod)
                report.reasons.append(f"{sod['rule_id']} ({sod['clause']}): {sod['reason']}")

        catalog = matrix.get("tool_catalog", {})
        forbidden_set = set(role_cfg["forbidden_tools"])
        hitl_set = set(role_cfg["hitl_eligible_tools"])

        for tool in requested:
            tier = catalog.get(tool, {}).get("risk_tier", "MEDIUM")
            if tool in forbidden_set or tier == "FORBIDDEN":
                report.forbidden_tools.append(tool)
                report.reasons.append(f"Tool '{tool}' is forbidden for role '{target_role}' (Section 11.1/12.1)")
            elif tool in hitl_set or tier == "HIGH_HITL":
                if tool not in effective_current:
                    report.hitl_required_tools.append(tool)
            else:
                if tool not in effective_current or workflow == "onboarding":
                    report.allowed_tools.append(tool)

        if report.sod_conflicts:
            report.passed = False
            report.risk_level = "CRITICAL"
        elif report.forbidden_tools and not (report.allowed_tools or report.hitl_required_tools or report.revoked_tools):
            report.passed = False
            report.risk_level = "HIGH"
        elif report.hitl_required_tools or report.forbidden_tools:
            report.risk_level = "HIGH" if report.forbidden_tools else "MEDIUM"

    return report.model_dump()

