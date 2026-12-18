"""Regex + field-level PII redaction engine under DPDP Act & Workforce Privacy Policy."""

import copy
import re
from typing import Any

PII_PATTERNS = [
    (re.compile(r"\b[A-Z]{5}[0-9]{4}[A-Z]\b"), "[REDACTED_PAN]"),
    (re.compile(r"\b\d{4}[\s-]?\d{4}[\s-]?\d{4}\b"), "[REDACTED_AADHAAR]"),
    (re.compile(r"\b[A-Z]{4}0[A-Z0-9]{6}[- ]?\d{6,18}\b"), "[REDACTED_BANK_ACCT]"),
    (re.compile(r"(?:\+91[-\s]?)?[6-9]\d{9}\b"), "[REDACTED_PHONE]"),
    (re.compile(r"\b[a-zA-Z0-9_.+-]+@[a-zA-Z0-9-]+\.[a-zA-Z0-9-.]+\b"), "[REDACTED_EMAIL]"),
]

RESTRICTED_EMP_FIELDS = ("pan", "aadhaar_last4", "bank_account", "ctc_inr")


def redact_text(text: str) -> str:
    """Scrubs PAN, Aadhaar, bank accounts, phone numbers, and emails from raw text."""
    out = text
    for pattern, tag in PII_PATTERNS:
        out = pattern.sub(tag, out)
    return out


def redact_records(records_found: dict[str, Any]) -> dict[str, Any]:
    """Masks third-party referral PII in CRM exports under Policy Section 2.4 & 7.4."""
    redacted = copy.deepcopy(records_found)
    for record in redacted.get("crm", []):
        if record.get("third_party_referral"):
            record["third_party_referral"] = "[REDACTED_THIRD_PARTY_REFERRAL]"
    redacted.setdefault("billing", [])
    redacted.setdefault("activity_logs", [])
    return redacted


def redact_employee_record(emp: dict[str, Any], mask_restricted: bool = True) -> dict[str, Any]:
    """Masks restricted workforce PII (PAN, Aadhaar, bank, CTC, third-party referee) per Sec 14.1."""
    clean = copy.deepcopy(emp)
    if clean.get("third_party_referee"):
        clean["third_party_referee"] = "[REDACTED_THIRD_PARTY_REFEREE]"
    if mask_restricted:
        for field in RESTRICTED_EMP_FIELDS:
            if field in clean and clean[field] is not None:
                clean[field] = "[REDACTED_RESTRICTED_PII]"
    return clean
