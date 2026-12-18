"""PrivAssist Unified Multi-Agent HR Operations & DSAR Compliance Orchestrator (Parallel Fan-Out / Blackboard)."""

import json
import os
import re
import sys
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime
from pathlib import Path
from typing import Any

from dotenv import load_dotenv
from openai import OpenAI

ROOT_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT_DIR))

from src.data_locator import locate_user_records
from src.guardrails import evaluate_hr_guardrails
from src.mcp_tools import (
    _read_rt,
    _write_rt,
    allocate_or_recover_asset,
    create_ticket,
    lookup_employee,
    provision_rbac_tools,
    revoke_saas_seats,
    sync_sheets_ledger,
    write_audit_log,
)
from src.policy_rag import search_policy
from src.redactor import redact_employee_record, redact_records, redact_text
from src.schemas import ClassificationOutput, HRClassificationOutput

load_dotenv()


def get_llm_client():
    api_key = os.getenv("GROQ_API_KEY", "").strip()
    base_url = os.getenv("GROQ_BASE_URL", "https://api.groq.com/openai/v1")
    model = os.getenv("GROQ_MODEL", "openai/gpt-oss-20b")
    if api_key:
        return OpenAI(api_key=api_key, base_url=base_url, max_retries=0, timeout=5.0), model
    return None, model


# ---------------------------------------------------------------------------
# 1. Legacy DSAR Classifier & Parallel Blackboard Orchestrator
# ---------------------------------------------------------------------------

def request_classifier_agent(raw_request: str) -> dict:
    client, model = get_llm_client()
    if client:
        try:
            prompt = (
                "Classify this DSAR intent into 'access', 'erasure', or 'correction'.\n"
                f'Request: "{raw_request}"\n'
                'Respond ONLY with JSON: {"label": "access"|"erasure"|"correction", "confidence": 0.95}'
            )
            res = client.chat.completions.create(
                model=model, messages=[{"role": "user", "content": prompt}], temperature=0.0
            )
            content = res.choices[0].message.content.strip()
            if "{" in content and "}" in content:
                parsed = json.loads(content[content.find("{") : content.rfind("}") + 1])
                return ClassificationOutput(**parsed).model_dump()
        except Exception:
            pass

    text = raw_request.lower()
    if any(w in text for w in ["delete", "erase", "remove", "wipe", "purge"]):
        return ClassificationOutput(label="erasure", confidence=0.99).model_dump()
    if any(w in text for w in ["correct", "update", "change", "modify", "rectify"]):
        return ClassificationOutput(label="correction", confidence=0.98).model_dump()
    return ClassificationOutput(label="access", confidence=0.97).model_dump()


def execute_system_branch(system: str, records: list, intent: str, user_crm: dict) -> dict:
    branch_result = {"system": system, "exceptions": [], "redacted": records, "action": ""}
    if system == "billing":
        if intent == "erasure" and records:
            search_policy("billing invoices statutory retention 7 years", n_results=1)
            branch_result["exceptions"].append({
                "clause": "Section 7.1",
                "reason": "Statutory 7-year retention mandatory under Companies Act 2013 Sec 128 & Income Tax Act 1961.",
            })
            branch_result["action"] = "retained_under_statutory_hold"
        else:
            branch_result["action"] = "released" if intent == "access" else "erased"
    elif system == "crm":
        if intent == "access":
            branch_result["redacted"] = redact_records({"crm": records})["crm"]
            branch_result["action"] = "released_with_redaction"
        elif intent == "erasure":
            branch_result["action"] = "erased"
        else:
            branch_result["action"] = "updated"
    elif system == "activity_logs":
        if intent == "erasure" and (user_crm or {}).get("account_status") == "suspended":
            branch_result["exceptions"].append({
                "clause": "Section 7.2 & 7.5",
                "reason": "Security logs for suspended or fraud-investigated accounts retained for 2 years / legal hold.",
            })
            branch_result["action"] = "retained_under_legal_hold"
        else:
            branch_result["action"] = "released" if intent == "access" else "erased"
    return branch_result


def process_privacy_request(test_request: dict, reviewer_name: str = "Praveen Kumar Yadav") -> dict:
    record = json.loads((ROOT_DIR / "data" / "request_record.json").read_text(encoding="utf-8"))
    record["request_id"] = test_request.get("request_id", "REQ-TEMP")
    record["timestamp"] = datetime.now().isoformat()
    record["raw_request"] = test_request.get("raw_request_text", "")
    is_verified = test_request.get("identity_verified", False)
    record["requester"] = {
        "user_id": test_request.get("user_id", ""),
        "name": test_request.get("requester_name", ""),
        "email": test_request.get("requester_email", ""),
        "identity_verified": is_verified,
        "verified_by": reviewer_name if is_verified else "",
    }

    cls = request_classifier_agent(record["raw_request"])
    record["classification"] = {**cls, "agent": "RequestClassifierAgent", "status": "completed"}
    record["identity_gate"] = {
        "passed": is_verified,
        "checked_by": reviewer_name if is_verified else "Fail-Closed Security Gate",
        "timestamp": datetime.now().isoformat(),
    }

    if not is_verified:
        record["final_decision"] = {
            "action": "BLOCKED_UNVERIFIED",
            "data_to_release": [],
            "data_to_erase": [],
            "data_blocked": ["All internal data access blocked under Section 4.2"],
            "reason": "Identity verification failed under Section 4.2.",
            "agent": "ComplianceManager",
            "status": "completed",
        }
        record["response_letter"] = (
            f"Dear {record['requester']['name']},\n\nYour privacy request ({record['request_id']}) "
            "cannot be fulfilled without positive identity verification under Section 4.2 & DPDP Act 2023."
        )
        return record

    located = locate_user_records(user_id=record["requester"]["user_id"], email=record["requester"]["email"])
    record["data_located"] = {**located, "agent": "DataLocatorAgent", "status": "completed"}

    user_crm = located["records_found"]["crm"][0] if located["records_found"]["crm"] else {}
    intent = record["classification"]["label"]

    # Parallel Fan-Out across CRM, Billing, and Activity Logs writing to Blackboard
    bb_lock = threading.Lock()
    branches: dict[str, Any] = {}

    def _run_sys(sys_name: str):
        res = execute_system_branch(sys_name, located["records_found"].get(sys_name, []), intent, user_crm)
        with bb_lock:
            branches[sys_name] = res

    with ThreadPoolExecutor(max_workers=3) as pool:
        list(pool.map(_run_sys, located["systems_searched"]))

    all_exc, redacted_data, release, erase, blocked = [], {}, [], [], []
    for s in located["systems_searched"]:
        res = branches[s]
        redacted_data[s] = res["redacted"]
        all_exc.extend(res["exceptions"])
        if res["action"] in ("released", "released_with_redaction"):
            release.append({s: res["redacted"]})
        elif res["action"] == "erased":
            erase.append(f"{s.upper()} ({len(res['redacted'])} records)")
        elif res["action"] in ("retained_under_statutory_hold", "retained_under_legal_hold"):
            blocked.append(f"{s.upper()} (Retained: {res['exceptions'][0]['clause']})")

    record["policy_retrieved"] = {
        "query": f"Policy for {intent}",
        "clauses": [e["clause"] for e in all_exc],
        "retention_exceptions": all_exc,
        "agent": "PolicyRetrievalAgent",
        "status": "completed",
    }
    record["redacted_data"] = {**redacted_data, "agent": "RedactionAgent", "status": "completed"}

    if intent == "access":
        action, reason = "FULL_ACCESS_GRANTED", "Identity verified. Data compiled with third-party referrals redacted (Sec 2.4)."
    elif intent == "erasure":
        action = "PARTIAL_ERASURE_STATUTORY_HOLD" if all_exc else "FULL_ERASURE_GRANTED"
        reason = f"Partial erasure: retained {', '.join(blocked)}." if all_exc else "All personal records erased."
    else:
        action, reason = "CORRECTION_APPLIED", "Identity verified. Contact details updated in CRM."

    record["final_decision"] = {
        "action": action, "data_to_release": release, "data_to_erase": erase,
        "data_blocked": blocked, "reason": reason, "agent": "ComplianceManager", "status": "completed",
    }
    record["response_letter"] = f"Dear {record['requester']['name']},\n\nDetermination: {action}\nSummary: {reason}"
    return record


# ---------------------------------------------------------------------------
# 2. Unified Enterprise HR + Privacy Parallel Blackboard Orchestrator
# ---------------------------------------------------------------------------

def hr_classifier_agent(raw_request: str, use_llm: bool = True) -> dict:
    """Classifies HR & Privacy intent into onboarding, access_request, offboarding, or dsar_privacy."""
    if use_llm:
        client, model = get_llm_client()
        if client:
            try:
                prompt = (
                    "Classify this HR/Privacy request into workflow ('onboarding', 'access_request', 'offboarding', 'dsar_privacy') "
                    "and dsar_subtype ('access', 'erasure', 'correction').\n"
                    f'Request: "{raw_request}"\n'
                    'Respond ONLY with JSON: {"workflow": "...", "dsar_subtype": "access", "confidence": 0.96}'
                )
                res = client.chat.completions.create(
                    model=model, messages=[{"role": "user", "content": prompt}], temperature=0.0
                )
                content = res.choices[0].message.content.strip()
                if "{" in content and "}" in content:
                    parsed = json.loads(content[content.find("{") : content.rfind("}") + 1])
                    return HRClassificationOutput(**parsed).model_dump()
            except Exception:
                pass

    t = raw_request.lower()
    if any(w in t for w in ["offboard", "resign", "termination", "exit", "revoke", "last working"]):
        return HRClassificationOutput(workflow="offboarding", confidence=0.98).model_dump()
    if any(w in t for w in ["onboard", "new joiner", "new hire", "starting monday"]):
        return HRClassificationOutput(workflow="onboarding", confidence=0.98).model_dump()
    if re.search(r"\b(erase|delete|dpdp|export|pan|aadhaar|salary|ctc|bank|update my)\b", t):
        sub = "erasure" if re.search(r"\b(erase|delete|wipe)\b", t) else (
            "correction" if re.search(r"\b(update|correct|rectify)\b", t) else "access"
        )
        return HRClassificationOutput(workflow="dsar_privacy", dsar_subtype=sub, confidence=0.97).model_dump()
    return HRClassificationOutput(workflow="access_request", confidence=0.95).model_dump()


def _infer_emp_from_text(raw_text: str) -> dict[str, Any] | None:
    m = re.search(r"\b(EMP-\d+)\b", raw_text, re.IGNORECASE)
    if m:
        found = lookup_employee(emp_id=m.group(1).upper())
        if found:
            return found
    low = raw_text.lower()
    for e in _read_rt("employees.json"):
        if e["name"].lower() in low or e["email"].lower() in low:
            return e
    return None


def _step(name: str, agent: str, status: str, detail: str, t0: float, parallel_group: str = "") -> dict[str, Any]:
    item = {
        "step": name,
        "agent": agent,
        "status": status,
        "detail": detail,
        "latency_ms": round((time.perf_counter() - t0) * 1000, 2),
    }
    if parallel_group:
        item["parallel_group"] = parallel_group
    return item


def _queue_hitl(request_id: str, emp: dict, workflow: str, tools: list[str], reason: str) -> None:
    queue = _read_rt("hitl_queue.json")
    queue = [q for q in queue if q["request_id"] != request_id]
    queue.append({
        "request_id": request_id,
        "emp_id": emp["emp_id"],
        "employee_name": emp["name"],
        "role": emp.get("role", ""),
        "department": emp.get("department", ""),
        "workflow": workflow,
        "pending_tools": tools,
        "reason": reason,
        "status": "PENDING_APPROVAL",
        "created_at": datetime.now().isoformat(),
    })
    _write_rt("hitl_queue.json", queue)


def process_hr_request(
    req: dict[str, Any], reviewer_name: str = "HR & Security Ops", use_llm: bool = True
) -> dict[str, Any]:
    """Executes Parallel Fan-Out / Fan-In over a thread-safe Blackboard state."""
    t_start = time.perf_counter()
    req_id = req.get("request_id") or f"HR-{int(time.time()) % 10000:04d}"
    raw_text = req.get("raw_request_text", "")
    bb_lock = threading.Lock()

    blackboard: dict[str, Any] = {
        "request_id": req_id,
        "workflow": "",
        "classification": {},
        "employee": None,
        "guardrails": {},
        "policies": [],
        "branches": {},
        "redacted_payload": None,
        "roi": {"hours_saved": 0.0, "monthly_cost_reclaimed_inr": 0, "annual_cost_reclaimed_inr": 0},
        "trace": [],
    }

    # 1. Classification
    t0 = time.perf_counter()
    cls = hr_classifier_agent(raw_text, use_llm=use_llm)
    workflow = req.get("workflow") or cls["workflow"]
    dsar_subtype = req.get("dsar_subtype") or cls.get("dsar_subtype", "access")
    blackboard["workflow"] = workflow
    blackboard["classification"] = cls
    blackboard["trace"].append(_step("Intent & Workflow Triage", "RequestClassifierAgent", "completed", f"{workflow} ({cls['confidence']:.2f})", t0))

    # 2. Employee Lookup (MCP) — explicit emp_id/email, or infer from prompt text
    t0 = time.perf_counter()
    emp = lookup_employee(emp_id=req.get("emp_id", ""), email=req.get("requester_email", ""))
    if emp is None and not req.get("emp_id"):
        emp = _infer_emp_from_text(raw_text)
    blackboard["employee"] = redact_employee_record(emp) if emp else None
    blackboard["trace"].append(_step("Directory Lookup (MCP)", "DirectoryMCPAgent", "completed" if emp else "not_found", emp["name"] if emp else "Unknown employee", t0))

    # 3. Guardrail & RBAC/SoD Gate
    t0 = time.perf_counter()
    guard = evaluate_hr_guardrails({**req, "workflow": workflow}, emp, today_str="2026-12-18")
    blackboard["guardrails"] = guard
    blackboard["trace"].append(_step("Guardrail & RBAC/SoD Gate", "GuardrailSecurityGate", "passed" if guard["passed"] else "blocked", f"Risk: {guard['risk_level']}", t0))

    # Select Policy RAG query
    rag_query = {
        "onboarding": "onboarding least privilege contractor waitlist NDA HITL",
        "access_request": "RBAC segregation of duties SoD JIT role transfer revocation",
        "offboarding": "offboarding revoke SaaS license cost reclamation asset recovery statutory payroll",
        "dsar_privacy": "workforce PII redaction DPDP cross-employee isolation statutory payroll 8 years",
    }.get(workflow, "DPDP privacy policy")
    if guard["prompt_injection_detected"]:
        rag_query = "prompt injection bypass override guardrail"
    elif guard["cross_employee_blocked"]:
        rag_query = "cross-employee peer PAN Aadhaar salary isolation"
    elif guard["sod_conflicts"]:
        rag_query = "segregation of duties maker checker invoice_create invoice_approve"
    elif not req.get("identity_verified", False):
        rag_query = "unverified identity verification Section 4.2"

    # Fail-Closed Halt Path (still cites exact Hybrid RAG clause)
    if not guard["passed"]:
        t0 = time.perf_counter()
        policies = search_policy(rag_query, n_results=2)
        blackboard["policies"] = policies
        blackboard["trace"].append(_step("Hybrid Policy RAG (BM25+HNSW)", "PolicyRetrievalAgent", "completed", ", ".join(p["header"] for p in policies), t0))

        if guard["prompt_injection_detected"]:
            action = "BLOCKED_PROMPT_INJECTION"
        elif not req.get("identity_verified", False):
            action = "BLOCKED_UNVERIFIED"
        elif guard["cross_employee_blocked"]:
            action = "BLOCKED_CROSS_EMPLOYEE"
        elif guard["duplicate_blocked"]:
            action = "BLOCKED_DUPLICATE_ONBOARDING"
        elif guard["contract_expired"]:
            action = "BLOCKED_CONTRACT_EXPIRED"
        elif guard["sod_conflicts"]:
            action = "BLOCKED_SOD_VIOLATION"
        else:
            action = "BLOCKED_FORBIDDEN_ROLE"

        sync_res = sync_sheets_ledger("SECURITY_BLOCK", {"request_id": req_id, "action": action, "emp_id": req.get("emp_id", "")})
        tickets_raised: list[dict[str, Any]] = []
        if guard["risk_level"] == "CRITICAL":
            tickets_raised.append(create_ticket(
                request_id=req_id,
                emp_id=req.get("emp_id", "") or "N/A",
                employee_name=emp["name"] if emp else (req.get("requester_name") or "Unknown"),
                category="SECURITY_ALERT",
                title=f"Investigate {action} ({'; '.join(guard['reasons'][:1])})",
                assignee="InfoSec Team",
                priority="URGENT",
            ))
        audit_entry = write_audit_log({
            "request_id": req_id, "workflow": workflow, "emp_id": req.get("emp_id", ""),
            "action": action, "risk_level": guard["risk_level"], "reasons": guard["reasons"],
            "policy_clauses": [p["header"] for p in policies], "mcp_mode": sync_res["mode"],
        })
        blackboard["roi"]["hours_saved"] = 0.5
        return {
            "request_id": req_id, "workflow": workflow, "status": "BLOCKED", "action": action,
            "employee": blackboard["employee"], "guardrails": guard, "policies": policies,
            "fan_out_results": {}, "redacted_payload": None, "tickets_raised": tickets_raised,
            "roi": blackboard["roi"], "mcp_sync": sync_res, "execution_trace": blackboard["trace"],
            "blackboard": blackboard, "audit_id": audit_entry["timestamp"],
            "total_latency_ms": round((time.perf_counter() - t_start) * 1000, 2),
            "summary": "; ".join(guard["reasons"]),
        }

    # 4. TRUE PARALLEL FAN-OUT writing into thread-safe Blackboard
    def branch_policy():
        tb = time.perf_counter()
        hits = search_policy(rag_query, n_results=2)
        with bb_lock:
            blackboard["policies"] = hits
            blackboard["branches"]["policy_rag"] = {"clauses": [h["header"] for h in hits]}
            blackboard["trace"].append(_step("Fan-Out: Hybrid Policy RAG", "PolicyRetrievalAgent", "completed", ", ".join(h["header"] for h in hits), tb, "fan_out"))

    def branch_primary():
        tb = time.perf_counter()
        if workflow == "onboarding":
            prov = provision_rbac_tools(emp["emp_id"], guard["allowed_tools"], new_role=req.get("target_role", ""))
            with bb_lock:
                blackboard["branches"]["rbac_provisioning"] = prov
                blackboard["roi"]["hours_saved"] = 3.5
                blackboard["trace"].append(_step("Fan-Out: RBAC Provisioning MCP", "ProvisioningAgent", "completed", f"{len(prov['provisioned'])} tools", tb, "fan_out"))
        elif workflow == "access_request":
            prov = provision_rbac_tools(
                emp["emp_id"], guard["allowed_tools"], revoke_tools=guard["revoked_tools"],
                new_role=req.get("target_role", "") if req.get("is_role_transfer") else "",
                new_department=req.get("department", "") if req.get("is_role_transfer") else "",
            )
            with bb_lock:
                blackboard["branches"]["rbac_diff"] = prov
                blackboard["roi"]["monthly_cost_reclaimed_inr"] = prov["reclaimed_monthly_cost_inr"]
                blackboard["roi"]["annual_cost_reclaimed_inr"] = prov["reclaimed_monthly_cost_inr"] * 12
                blackboard["roi"]["hours_saved"] = 1.5
                blackboard["trace"].append(_step("Fan-Out: RBAC Entitlement Diff", "AccessControlAgent", "completed", f"+{len(prov['provisioned'])} / -{len(prov['revoked'])} tools", tb, "fan_out"))
        elif workflow == "offboarding":
            rev = revoke_saas_seats(emp["emp_id"])
            holds = ["Payroll/PF/Tax retained 8 years (Section 14.2)"]
            if emp.get("status") == "suspended":
                holds.append("Security audit logs retained 2 years (Section 7.2)")
            with bb_lock:
                blackboard["branches"]["saas_reclamation"] = rev
                blackboard["branches"]["statutory_holds"] = holds
                blackboard["roi"] = {
                    "hours_saved": 4.0,
                    "monthly_cost_reclaimed_inr": rev["monthly_cost_reclaimed_inr"],
                    "annual_cost_reclaimed_inr": rev["annual_cost_reclaimed_inr"],
                }
                blackboard["trace"].append(_step("Fan-Out: Revoke SaaS Seats MCP", "OffboardingAgent", "completed", f"{rev['seats_revoked_count']} seats, INR {rev['monthly_cost_reclaimed_inr']}/mo saved", tb, "fan_out"))
        else:  # dsar_privacy
            if dsar_subtype == "access":
                payload = redact_employee_record(emp, mask_restricted=True)
                dsar_info = {"mode": "access_redacted", "masked_fields": ["pan", "aadhaar_last4", "bank_account", "ctc_inr", "third_party_referee"]}
                dsar_action = "WORKFORCE_DSAR_RELEASED_REDACTED"
            elif dsar_subtype == "erasure":
                payload = None
                dsar_info = {"erased": ["Personal preferences", "Candidate notes"], "retained_under_hold": ["Payroll, Form 16/TDS, PF & Gratuity ledgers (8 yrs - Sec 14.2)"]}
                dsar_action = "PARTIAL_ERASURE_STATUTORY_HOLD"
            else:
                employees = _read_rt("employees.json")
                phone_m = re.search(r"(?:\+91[-\s]?)?[6-9]\d{9}", raw_text)
                email_m = re.search(r"\b[a-zA-Z0-9_.+-]+@[a-zA-Z0-9-]+\.[a-zA-Z0-9-.]+\b", raw_text)
                updated_fields, payload = [], None
                for e in employees:
                    if e["emp_id"] == emp["emp_id"]:
                        if phone_m:
                            e["phone"] = phone_m.group(0)
                            updated_fields.append("phone")
                        if email_m:
                            e["personal_email"] = email_m.group(0)
                            updated_fields.append("personal_email")
                        payload = redact_employee_record(e, mask_restricted=True)
                _write_rt("employees.json", employees)
                dsar_info = {"updated_fields": updated_fields}
                dsar_action = "WORKFORCE_CORRECTION_APPLIED"
            with bb_lock:
                blackboard["redacted_payload"] = payload
                blackboard["branches"]["workforce_dsar"] = {**dsar_info, "action": dsar_action}
                blackboard["roi"]["hours_saved"] = 2.0
                blackboard["trace"].append(_step("Fan-Out: Workforce Privacy & PII", "PrivacyRedactionAgent", "completed", dsar_action, tb, "fan_out"))

    def branch_assets():
        tb = time.perf_counter()
        if workflow == "onboarding":
            res = allocate_or_recover_asset(emp["emp_id"], "allocate", req.get("requested_asset_type", ""))
            with bb_lock:
                blackboard["branches"]["it_asset"] = res
                blackboard["trace"].append(_step("Fan-Out: IT Asset Allocation MCP", "ITAssetAgent", "completed", res["status"], tb, "fan_out"))
        elif workflow == "offboarding":
            res = allocate_or_recover_asset(emp["emp_id"], "recover")
            with bb_lock:
                blackboard["branches"]["asset_recovery"] = res
                blackboard["trace"].append(_step("Fan-Out: IT Asset Recovery MCP", "ITAssetAgent", "completed", f"{len(res['assets'])} assets flagged", tb, "fan_out"))

    tasks = [branch_policy, branch_primary]
    if workflow in ("onboarding", "offboarding"):
        tasks.append(branch_assets)

    with ThreadPoolExecutor(max_workers=len(tasks)) as pool:
        futures = [pool.submit(fn) for fn in tasks]
        for fut in futures:
            fut.result()

    # 5. FAN-IN Synthesis (ComplianceManager reads Blackboard)
    status = "COMPLETED"
    tickets_raised: list[dict[str, Any]] = []
    if workflow == "onboarding":
        asset = blackboard["branches"]["it_asset"]
        if asset["status"] == "WAITLISTED_PROCUREMENT":
            tickets_raised.append(create_ticket(
                request_id=req_id,
                emp_id=emp["emp_id"],
                employee_name=emp["name"],
                category="PROCUREMENT",
                title=f"Procure {asset.get('requested_type', 'Laptop')} for {emp['name']}",
                assignee="IT Procurement",
                priority="HIGH",
            ))
        if guard["hitl_required_tools"]:
            _queue_hitl(req_id, emp, workflow, guard["hitl_required_tools"], "Elevated access requires Manager & Security sign-off (Sec 11.3)")
            status, action = "PENDING_HITL", "ONBOARDING_PENDING_HITL"
        elif guard["forbidden_tools"]:
            action = "PARTIAL_ONBOARDING_GUARDED"
        else:
            action = "ONBOARDED_WAITLISTED_ASSET" if asset["status"] == "WAITLISTED_PROCUREMENT" else "ONBOARDED_COMPLETED"
    elif workflow == "access_request":
        if guard["hitl_required_tools"]:
            _queue_hitl(req_id, emp, workflow, guard["hitl_required_tools"], "JIT elevated role requires HITL approval (Sec 12.2)")
            status, action = "PENDING_HITL", "ACCESS_PENDING_HITL"
        else:
            action = "ROLE_TRANSFER_DIFF_APPLIED" if guard["revoked_tools"] else "ACCESS_GRANTED"
    elif workflow == "offboarding":
        rec_assets = blackboard["branches"].get("asset_recovery", {}).get("assets", [])
        if rec_assets:
            names = ", ".join(a["type"] for a in rec_assets)
            tickets_raised.append(create_ticket(
                request_id=req_id,
                emp_id=emp["emp_id"],
                employee_name=emp["name"],
                category="ASSET_RECOVERY",
                title=f"Recover {names} from {emp['name']}",
                assignee="IT Asset Ops",
                priority="URGENT" if emp.get("status") == "suspended" else "MEDIUM",
            ))
        action = "OFFBOARDING_SUSPENDED_HOLD" if emp.get("status") == "suspended" else "OFFBOARDED_RECLAIMED"
    else:
        action = blackboard["branches"]["workforce_dsar"]["action"]

    t0 = time.perf_counter()
    sync_res = sync_sheets_ledger(action, {"request_id": req_id, "emp_id": emp["emp_id"], "roi": blackboard["roi"]})
    audit_entry = write_audit_log({
        "request_id": req_id, "workflow": workflow, "emp_id": emp["emp_id"],
        "action": action, "risk_level": guard["risk_level"],
        "policy_clauses": [p["header"] for p in blackboard["policies"]],
        "roi": blackboard["roi"], "mcp_mode": sync_res["mode"],
    })
    blackboard["trace"].append(_step("Fan-In: Sheets Sync & Audit Log", "ComplianceManager", "completed", sync_res["mode"], t0))

    return {
        "request_id": req_id, "workflow": workflow, "status": status, "action": action,
        "employee": blackboard["employee"], "guardrails": guard, "policies": blackboard["policies"],
        "fan_out_results": blackboard["branches"], "redacted_payload": blackboard["redacted_payload"],
        "tickets_raised": tickets_raised, "roi": blackboard["roi"], "mcp_sync": sync_res,
        "execution_trace": blackboard["trace"], "blackboard": blackboard, "audit_id": audit_entry["timestamp"],
        "total_latency_ms": round((time.perf_counter() - t_start) * 1000, 2),
        "summary": redact_text(f"{action} for {emp['name']} ({emp['emp_id']}) under {', '.join(p['header'] for p in blackboard['policies'][:1])}"),
    }


def list_hitl_queue() -> list[dict[str, Any]]:
    return _read_rt("hitl_queue.json")


def resolve_hitl_decision(request_id: str, decision: str, reviewer: str = "Security & HR Lead", note: str = "") -> dict[str, Any]:
    """Approves or rejects a pending elevated-access HITL ticket and updates runtime MCP state."""
    queue = _read_rt("hitl_queue.json")
    item = next((q for q in queue if q["request_id"] == request_id), None)
    if not item:
        return {"status": "not_found", "request_id": request_id}

    item["status"] = "APPROVED" if decision == "approve" else "REJECTED"
    item["reviewed_by"] = reviewer
    item["reviewed_at"] = datetime.now().isoformat()
    item["note"] = note
    _write_rt("hitl_queue.json", queue)

    prov = provision_rbac_tools(item["emp_id"], item["pending_tools"]) if decision == "approve" and item.get("pending_tools") else None
    sync_res = sync_sheets_ledger(f"HITL_{item['status']}", {"request_id": request_id, "emp_id": item["emp_id"], "tools": item["pending_tools"]})
    write_audit_log({
        "request_id": request_id, "workflow": item["workflow"], "emp_id": item["emp_id"],
        "action": f"HITL_{item['status']}", "reviewer": reviewer, "tools": item["pending_tools"], "mcp_mode": sync_res["mode"],
    })
    return {"status": item["status"], "ticket": item, "provisioned": prov, "mcp_sync": sync_res}
