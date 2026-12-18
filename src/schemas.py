"""PrivAssist Pydantic data contracts and LLM tool schemas."""

from typing import Any, Dict, List, Literal, Optional
from pydantic import BaseModel, Field


class ClassificationOutput(BaseModel):
    label: Literal["access", "erasure", "correction"]
    confidence: float = Field(..., ge=0.0, le=1.0)


class HRClassificationOutput(BaseModel):
    workflow: Literal["onboarding", "access_request", "offboarding", "dsar_privacy"]
    dsar_subtype: Literal["access", "erasure", "correction"] = "access"
    confidence: float = Field(..., ge=0.0, le=1.0)


class IdentityGateOutput(BaseModel):
    passed: bool
    checked_by: str
    timestamp: str


class PolicyException(BaseModel):
    clause: str
    reason: str


class GuardrailReport(BaseModel):
    passed: bool
    risk_level: Literal["LOW", "MEDIUM", "HIGH", "CRITICAL"] = "LOW"
    prompt_injection_detected: bool = False
    cross_employee_blocked: bool = False
    duplicate_blocked: bool = False
    contract_expired: bool = False
    sod_conflicts: List[Dict[str, Any]] = Field(default_factory=list)
    forbidden_tools: List[str] = Field(default_factory=list)
    hitl_required_tools: List[str] = Field(default_factory=list)
    allowed_tools: List[str] = Field(default_factory=list)
    revoked_tools: List[str] = Field(default_factory=list)
    reasons: List[str] = Field(default_factory=list)


class HITLDecision(BaseModel):
    request_id: str
    decision: Literal["approve", "reject"]
    reviewer: str = "Security & HR Lead"
    note: str = ""


class ROIMetrics(BaseModel):
    hours_saved: float = 0.0
    monthly_cost_reclaimed_inr: int = 0
    annual_cost_reclaimed_inr: int = 0


class FinalDecisionOutput(BaseModel):
    action: str
    data_to_release: List[Dict[str, Any]] = Field(default_factory=list)
    data_to_erase: List[str] = Field(default_factory=list)
    data_blocked: List[str] = Field(default_factory=list)
    reason: str
    agent: str = "ComplianceManager"
    status: str = "completed"


TOOL_SCHEMAS = [
    {
        "type": "function",
        "function": {
            "name": "locate_user_records",
            "description": "Locate user records across CRM, Billing, and Activity Logs.",
            "parameters": {
                "type": "object",
                "properties": {
                    "user_id": {"type": "string"},
                    "email": {"type": "string"},
                },
                "required": ["user_id"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "search_policy",
            "description": "Hybrid BM25 + HNSW search over DPDP and HR policies.",
            "parameters": {
                "type": "object",
                "properties": {
                    "query": {"type": "string"},
                    "n_results": {"type": "integer", "default": 2},
                },
                "required": ["query"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "redact_records",
            "description": "Mask third-party and restricted PII under DPDP & HR Policy.",
            "parameters": {
                "type": "object",
                "properties": {"records_dict": {"type": "object"}},
                "required": ["records_dict"],
            },
        },
    },
]
