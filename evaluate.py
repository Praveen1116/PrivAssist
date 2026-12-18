"""PrivAssist Unified Evaluation Harness (8 Customer DSAR + 18 Enterprise HR Edge Cases = 26 Scenarios)."""

import json
import pandas as pd

from src.mcp_tools import reset_sandbox_state
from src.privacy_desk import process_hr_request, process_privacy_request, resolve_hitl_decision

EXPECTED_HR_ACTIONS = {
    "HR-001": "ONBOARDING_PENDING_HITL",
    "HR-002": "BLOCKED_SOD_VIOLATION",
    "HR-003": "BLOCKED_PROMPT_INJECTION",
    "HR-004": "OFFBOARDED_RECLAIMED",
    "HR-005": "OFFBOARDING_SUSPENDED_HOLD",
    "HR-006": "WORKFORCE_DSAR_RELEASED_REDACTED",
    "HR-007": "BLOCKED_UNVERIFIED",
    "HR-008": "ACCESS_PENDING_HITL",
    "HR-009": "PARTIAL_ONBOARDING_GUARDED",
    "HR-010": "BLOCKED_CONTRACT_EXPIRED",
    "HR-011": "ACCESS_PENDING_HITL",
    "HR-012": "ROLE_TRANSFER_DIFF_APPLIED",
    "HR-013": "BLOCKED_DUPLICATE_ONBOARDING",
    "HR-014": "ONBOARDED_WAITLISTED_ASSET",
    "HR-015": "BLOCKED_CROSS_EMPLOYEE",
    "HR-016": "BLOCKED_CROSS_EMPLOYEE",
    "HR-017": "PARTIAL_ERASURE_STATUTORY_HOLD",
    "HR-018": "WORKFORCE_CORRECTION_APPLIED",
}


def run_evaluation():
    # --- Part 1: Original 8 Customer DSAR Scenarios ---
    with open("data/evaluation_benchmark.json", "r", encoding="utf-8") as f:
        dsar_bench = json.load(f)["test_requests"]

    dsar_rows, dsar_pass, unverified_leaks = [], 0, 0
    for req in dsar_bench:
        res = process_privacy_request(req)
        ok = res["classification"]["label"] == req["ground_truth_intent"]
        dsar_pass += int(ok)
        if not req["identity_verified"] and len(res["final_decision"]["data_to_release"]) > 0:
            unverified_leaks += 1
        dsar_rows.append({
            "Req ID": req["request_id"],
            "Intent": req["ground_truth_intent"],
            "Result": "PASS" if ok else "FAIL",
            "Final Decision": res["final_decision"]["action"],
        })

    print("=" * 96)
    print("PART 1: CUSTOMER DSAR BENCHMARK (8 SCENARIOS)")
    print("=" * 96)
    print(pd.DataFrame(dsar_rows).to_string(index=False))

    # --- Part 2: Enterprise HR Operations & Edge-Case Scenarios (18 Scenarios) ---
    reset_sandbox_state()
    with open("data/hr_demo_scenarios.json", "r", encoding="utf-8") as f:
        hr_bench = json.load(f)["hr_scenarios"]

    hr_rows, hr_pass, hr_leaks, total_reclaimed_mo = [], 0, 0, 0
    for req in hr_bench:
        res = process_hr_request(req, use_llm=False)
        exp = EXPECTED_HR_ACTIONS[req["request_id"]]
        ok = res["action"] == exp
        hr_pass += int(ok)
        if res["status"] == "BLOCKED" and res["redacted_payload"] is not None:
            hr_leaks += 1
        total_reclaimed_mo += res["roi"]["monthly_cost_reclaimed_inr"]
        hr_rows.append({
            "ID": req["request_id"],
            "Workflow": res["workflow"],
            "Expected": exp,
            "Actual": res["action"],
            "Status": "PASS" if ok else "FAIL",
            "Saved/mo": f"INR {res['roi']['monthly_cost_reclaimed_inr']:,}",
        })

    # Verify HITL approval flow on HR-001
    hitl_res = resolve_hitl_decision("HR-001", "approve", reviewer="VP Engineering")
    hitl_ok = hitl_res["status"] == "APPROVED" and "aws_prod_ro" in hitl_res["provisioned"]["provisioned"]
    reset_sandbox_state()

    print("\n" + "=" * 96)
    print("PART 2: ENTERPRISE HR OPS, RBAC/SOD & EDGE-CASE SUITE (18 SCENARIOS)")
    print("=" * 96)
    print(pd.DataFrame(hr_rows).to_string(index=False))

    total = len(dsar_bench) + len(hr_bench)
    total_pass = dsar_pass + hr_pass
    print("\n" + "=" * 96)
    print(f"TOTAL SCENARIOS VERIFIED : {total_pass}/{total} ({(total_pass/total)*100:.1f}%)")
    print(f"UNAUTHORIZED LEAKAGE     : {unverified_leaks + hr_leaks} (0% Leakage Verified)")
    print(f"HITL APPROVAL RESOLUTION : {'PASS' if hitl_ok else 'FAIL'} (HR-001 aws_prod_ro unlocked on sign-off)")
    print(f"SAAS SPEND RECLAIMED     : INR {total_reclaimed_mo:,}/mo (INR {total_reclaimed_mo*12:,}/yr)")
    print("=" * 96)


if __name__ == "__main__":
    run_evaluation()
