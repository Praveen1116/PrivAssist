export type WorkflowType = 'onboarding' | 'access_request' | 'offboarding' | 'dsar_privacy';
export type DSARSubtype = 'access' | 'erasure' | 'correction';
export type MCPMode = 'LIVE_MCP_SHEETS' | 'LOCAL_SANDBOX' | 'LOCAL_SANDBOX_FALLBACK';

export interface HRScenario {
  request_id: string;
  workflow: WorkflowType;
  dsar_subtype?: DSARSubtype;
  emp_id: string;
  actor_emp_id?: string;
  requester_name: string;
  requester_email: string;
  target_role: string;
  department: string;
  is_role_transfer?: boolean;
  previous_role?: string;
  requested_tools: string[];
  requested_asset_type?: string;
  identity_verified: boolean;
  verification_method: string;
  raw_request_text: string;
}

export interface ProcessHRPayload {
  request_id?: string;
  workflow?: WorkflowType;
  dsar_subtype?: DSARSubtype;
  emp_id: string;
  actor_emp_id?: string;
  requester_name?: string;
  requester_email?: string;
  target_role?: string;
  department?: string;
  is_role_transfer?: boolean;
  requested_tools?: string[];
  requested_asset_type?: string;
  identity_verified: boolean;
  raw_request_text: string;
  use_llm?: boolean;
}

export interface ExecutionStep {
  step: string;
  agent: string;
  status: string;
  detail: string;
  latency_ms: number;
  parallel_group?: string;
}

export interface GuardrailReport {
  passed: boolean;
  risk_level: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  prompt_injection_detected: boolean;
  cross_employee_blocked: boolean;
  duplicate_blocked: boolean;
  contract_expired: boolean;
  sod_conflicts: Array<{ rule_id: string; clause: string; reason: string; pair: string[] }>;
  forbidden_tools: string[];
  hitl_required_tools: string[];
  allowed_tools: string[];
  revoked_tools: string[];
  reasons: string[];
}

export interface PolicyHit {
  id: string;
  header: string;
  section: string;
  source: string;
  score: number;
  text: string;
}

export interface ROIMetrics {
  hours_saved: number;
  monthly_cost_reclaimed_inr: number;
  annual_cost_reclaimed_inr: number;
}

export interface EmployeeRecord {
  emp_id: string;
  name: string;
  email: string;
  personal_email?: string;
  phone?: string;
  department: string;
  role: string;
  level: string;
  manager: string;
  employment_type: string;
  status: string;
  join_date?: string;
  contract_end_date?: string;
  pan?: string;
  aadhaar_last4?: string;
  bank_account?: string;
  ctc_inr?: string | number;
  assigned_tools: string[];
  assets: string[];
  third_party_referee?: string;
}

export interface TicketRecord {
  ticket_id: string;
  request_id: string;
  emp_id: string;
  employee_name: string;
  category: 'IT_SUPPORT' | 'PROCUREMENT' | 'ASSET_RECOVERY' | 'HR_OPS' | 'SECURITY_ALERT';
  title: string;
  assignee: string;
  priority: 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';
  status: 'OPEN' | 'RESOLVED';
  created_at: string;
  resolved_by?: string;
  resolved_at?: string;
}

export interface ProcessHRResponse {
  request_id: string;
  workflow: WorkflowType;
  status: 'COMPLETED' | 'PENDING_HITL' | 'BLOCKED';
  action: string;
  employee: EmployeeRecord | null;
  guardrails: GuardrailReport;
  policies: PolicyHit[];
  fan_out_results: Record<string, unknown>;
  redacted_payload: EmployeeRecord | null;
  tickets_raised?: TicketRecord[];
  roi: ROIMetrics;
  mcp_sync: { mode: MCPMode; synced: boolean; fallback_reason?: string };
  execution_trace: ExecutionStep[];
  blackboard: Record<string, unknown>;
  audit_id: string;
  total_latency_ms: number;
  summary: string;
}

export interface HITLTicket {
  request_id: string;
  emp_id: string;
  employee_name: string;
  role: string;
  department: string;
  workflow: WorkflowType;
  pending_tools: string[];
  reason: string;
  status: 'PENDING_APPROVAL' | 'APPROVED' | 'REJECTED';
  created_at: string;
  reviewed_by?: string;
  reviewed_at?: string;
  note?: string;
}

export interface SaaSLicense {
  seat_id: string;
  emp_id: string;
  tool_id: string;
  tool_name: string;
  monthly_cost_inr: number;
  status: 'active' | 'revoked';
}

export interface ITAsset {
  asset_id: string;
  type: string;
  serial: string;
  assigned_to: string | null;
  status: string;
  value_inr: number;
}

export interface AuditEntry {
  timestamp: string;
  request_id: string;
  workflow: string;
  emp_id: string;
  action: string;
  risk_level?: string;
  policy_clauses?: string[];
  roi?: ROIMetrics;
  mcp_mode?: string;
  reviewer?: string;
}

export interface DashboardData {
  mcp_mode: MCPMode;
  metrics: {
    total_employees: number;
    active_seats: number;
    revoked_seats: number;
    monthly_active_spend_inr: number;
    monthly_reclaimed_inr: number;
    annual_reclaimed_inr: number;
    hours_saved: number;
    blocked_threats: number;
    pending_hitl: number;
    open_tickets: number;
    audit_events: number;
  };
  employees: EmployeeRecord[];
  saas_licenses: SaaSLicense[];
  it_assets: ITAsset[];
  hitl_queue: HITLTicket[];
  tickets: TicketRecord[];
  audit_log: AuditEntry[];
}

export interface RBACMatrixData {
  roles: Record<
    string,
    {
      level: string;
      default_tools: string[];
      hitl_eligible_tools: string[];
      forbidden_tools: string[];
    }
  >;
  tool_catalog: Record<string, { name: string; monthly_cost_inr: number; risk_tier: string }>;
  sod_conflicts: Array<{ rule_id: string; pair: string[]; clause: string; reason: string }>;
}

