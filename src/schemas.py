"""
PrivAssist - Agent Function & Data Schemas
Defines formal Pydantic data schemas and OpenAI/Groq function calling tool schemas.
"""

from typing import Literal, List, Dict, Any, Optional
from pydantic import BaseModel, Field


# ==============================================================================
# 1. Pydantic Schemas for Agent Outputs & State Contracts
# ==============================================================================

class ClassificationOutput(BaseModel):
    """Schema for RequestClassifierAgent structured output."""
    label: Literal["access", "erasure", "correction"] = Field(
        ..., description="The classified legal intent under DPDP Act / GDPR."
    )
    confidence: float = Field(
        ..., ge=0.0, le=1.0, description="Confidence score between 0.0 and 1.0."
    )


class IdentityGateOutput(BaseModel):
    """Schema for Fail-Closed Identity Verification Gate."""
    passed: bool = Field(..., description="Whether user identity was positively verified.")
    checked_by: str = Field(..., description="Reviewer name or security gate identifier.")
    timestamp: str = Field(..., description="ISO 8601 evaluation timestamp.")


class PolicyException(BaseModel):
    """Schema for statutory retention exception retrieved by PolicyRetrievalAgent."""
    clause: str = Field(..., description="Policy clause identifier, e.g. 'Section 7.1'.")
    reason: str = Field(..., description="Legal rationale citing statutory acts.")


class FinalDecisionOutput(BaseModel):
    """Schema for ComplianceManager final determination."""
    action: str = Field(..., description="Final determination label.")
    data_to_release: List[Dict[str, Any]] = Field(default_factory=list)
    data_to_erase: List[str] = Field(default_factory=list)
    data_blocked: List[str] = Field(default_factory=list)
    reason: str = Field(..., description="Comprehensive legal justification.")
    agent: str = Field(default="ComplianceManager")
    status: str = Field(default="completed")


# ==============================================================================
# 2. OpenAI / Groq Compatible Function Calling (Tool) Schemas
# ==============================================================================

TOOL_SCHEMAS = [
    {
        "type": "function",
        "function": {
            "name": "locate_user_records",
            "description": "Locate user personal records across enterprise systems (CRM, Billing ERP, Activity Logs).",
            "parameters": {
                "type": "object",
                "properties": {
                    "user_id": {
                        "type": "string",
                        "description": "Unique user identifier (e.g. 'U001')."
                    },
                    "email": {
                        "type": "string",
                        "description": "User's registered primary email address."
                    }
                },
                "required": ["user_id"]
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "search_policy",
            "description": "Semantic vector search over company privacy policy and statutory retention clauses in ChromaDB.",
            "parameters": {
                "type": "object",
                "properties": {
                    "query": {
                        "type": "string",
                        "description": "Natural language query for statutory policy clauses (e.g., 'billing invoices statutory retention 7 years')."
                    },
                    "n_results": {
                        "type": "integer",
                        "description": "Number of top matching statutory clauses to retrieve.",
                        "default": 2
                    }
                },
                "required": ["query"]
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "redact_records",
            "description": "Redacts sensitive third-party personal details and referrals under DPDP Act Section 2.4/7.4.",
            "parameters": {
                "type": "object",
                "properties": {
                    "records_dict": {
                        "type": "object",
                        "description": "Dictionary of located records grouped by system."
                    }
                },
                "required": ["records_dict"]
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "execute_system_branch",
            "description": "Processes an isolated data system branch (CRM, Billing, Activity Logs) in the Fan-Out phase.",
            "parameters": {
                "type": "object",
                "properties": {
                    "system": {
                        "type": "string",
                        "enum": ["crm", "billing", "activity_logs"],
                        "description": "The enterprise data system to process."
                    },
                    "records": {
                        "type": "array",
                        "description": "List of user records located in this system."
                    },
                    "intent": {
                        "type": "string",
                        "enum": ["access", "erasure", "correction"],
                        "description": "The verified privacy intent."
                    },
                    "user_crm": {
                        "type": "object",
                        "description": "The user's core CRM profile data for contextual policy evaluation."
                    }
                },
                "required": ["system", "records", "intent", "user_crm"]
            }
        }
    }
]

