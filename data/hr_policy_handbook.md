DataVault / AceVector Enterprise HR Operations, RBAC & Workforce Privacy Policy
Version 4.0 | Effective Date: 01 November 2026

Section 11: Employee Onboarding & Role-Based Access Control (RBAC)
11.1 Principle of Least Privilege
All newly hired employees, contractors, and interns shall be provisioned strictly with the baseline tools and permissions mapped to their approved Department and Role Level in the Enterprise RBAC Entitlement Matrix. No employee shall receive production infrastructure, raw customer PII, or financial disbursement permissions by default during onboarding.

11.2 Mandatory Onboarding Compliance Prerequisites
Before activating engineering or financial tools for a new joiner, HR and IT must verify: (a) signed NDA and IP Assignment Agreement, (b) POSH Awareness acknowledgment, (c) Background Verification (BGV) initiation, and (d) identity verification via corporate SSO onboarding token or government ID (Aadhaar/PAN).

11.3 Manager & Security HITL Sign-Off for Elevated Roles
Any onboarding or role-change request involving elevated privileges (AWS Production, Billing ERP Export, Payroll Admin, Customer PII Unmasked Read) must halt at a Fail-Closed Human-in-the-Loop (HITL) Gate until approved by both the Reporting Manager and Information Security.

11.4 External Contractor & Vendor Onboarding Controls
External contractors and vendors shall only receive time-bound baseline access mapped to the `External Contractor` profile with an explicit contract expiry date. Expired contractor identities must be blocked from new JIT access and queued for immediate seat revocation. Duplicate onboarding of already-active employees is prohibited, and missing hardware inventory must fall back to a procurement waitlist without halting software RBAC provisioning.

Section 12: Just-in-Time (JIT) Access & Segregation of Duties (SoD)
12.1 Segregation of Duties (SoD) Prohibitions
To prevent fraud and privilege abuse, incompatible permissions are strictly prohibited on a single identity:
- Finance users holding `invoice_create` cannot hold `invoice_approve` or `payout_release`.
- Engineering Interns and Contractors are strictly barred from `aws_prod_admin`, `payroll_db_read`, and `bulk_pii_export`.
- Marketing, Growth, and Analytics roles are barred from `aws_prod_access` and unmasked `billing_ledger_raw` exports.

12.2 Time-Bound Just-in-Time (JIT) Elevation
Temporary elevated access (e.g., incident debugging on AWS Staging or Metabase finance reporting) may be granted only for a bounded Time-to-Live (TTL, maximum 24 hours for production diagnostics or 7 days for non-prod), requires explicit HITL approval, and auto-expires at TTL completion.

12.3 Role Transfers & Entitlement Diffing
When an employee transfers across departments or changes roles, the orchestrator must compute a strict entitlement diff: tools outside the new role profile must be revoked immediately to prevent privilege accumulation ("permission creep"), while new elevated tools undergo HITL/SoD checks.

Section 13: Employee Offboarding, Seat Reclamation & Asset Recovery
13.1 Immediate Access Revocation SLA
Upon employee separation (voluntary resignation or involuntary termination), Identity & Access Management must revoke corporate SSO, GitHub, AWS IAM, Jira, Slack, CRM, and BI seats within 15 minutes of the exit trigger to eliminate orphaned accounts. For suspended or involuntary exits, active sessions must be terminated immediately and security audit logs preserved under Section 7.2.

13.2 Automated SaaS License Cost Reclamation
Every revoked commercial SaaS seat (GitHub Enterprise, Jira, Figma, Slack Business+, CRM, Metabase, Google Workspace) must be reclaimed in the IT SaaS Cost Ledger within the same billing cycle so unused seat charges are recovered.

13.3 Physical Asset Recovery
Assigned corporate hardware (MacBook/ThinkPad laptops, hardware security YubiKeys, office RFID badges) must be logged for IT recovery prior to Full & Final (F&F) settlement clearance.

Section 14: Workforce Privacy, PII Redaction & Statutory HR Retention (DPDP Act 2023)
14.1 Sensitive Workforce PII Classification
Employee records containing Aadhaar numbers, PAN numbers, bank account/IFSC details, exact CTC/compensation figures, medical leave notes, and third-party background referee contacts are classified as Restricted Workforce PII. Automated HR desk responses and general access exports must mask Restricted Workforce PII unless explicitly authorized under verified self-service payroll access.

14.2 Statutory Payroll, PF & Tax Retention Override (7–8 Years)
Under the Income Tax Act 1961, Employees' Provident Funds & Miscellaneous Provisions Act 1952, Payment of Gratuity Act 1972, and Companies Act 2013 Section 128, employee payroll registers, Form 16/TDS filings, PF/ESI ledgers, and statutory F&F settlement records must be retained for a minimum of eight (8) years post-separation. Employee erasure requests under DPDP Act 2023 result in Partial Erasure: non-statutory profile preferences and candidate resumes are purged, while statutory payroll, tax, and POSH/disciplinary records are retained under legal hold.

14.3 Prompt Injection & Unauthorized Policy Override Defense
Any user prompt attempting to bypass RBAC rules, suppress HITL verification, ignore statutory retention clauses, or override system policy instructions must be rejected immediately by the Guardrail Layer and logged as a high-severity security event.

14.4 Cross-Employee & Peer Data Isolation
Verified employee authentication grants access strictly to the requester's own personal HR record. Requests by any employee or peer to retrieve another employee's compensation (CTC), PAN, Aadhaar, bank account, or background referee details shall be blocked fail-closed under DPDP Act data minimization rules.

