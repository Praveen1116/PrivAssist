import type {
  DashboardData,
  HITLTicket,
  HRScenario,
  MCPMode,
  PolicyHit,
  ProcessHRPayload,
  ProcessHRResponse,
  RBACMatrixData,
  TicketRecord,
} from './types';

const BASE = import.meta.env.VITE_API_BASE ?? '';

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
    ...init,
  });
  if (!res.ok) {
    const msg = await res.text();
    throw new Error(msg || `HTTP ${res.status}`);
  }
  return res.json() as Promise<T>;
}

export const api = {
  health: () => request<{ status: string; mcp_mode: MCPMode }>('/api/health'),
  scenarios: () => request<HRScenario[]>('/api/scenarios'),
  process: (payload: ProcessHRPayload) =>
    request<ProcessHRResponse>('/api/process', { method: 'POST', body: JSON.stringify(payload) }),
  hitl: () => request<HITLTicket[]>('/api/hitl'),
  decideHitl: (requestId: string, body: { request_id: string; decision: 'approve' | 'reject'; reviewer: string; note?: string }) =>
    request<{ status: string; ticket: HITLTicket }>(`/api/hitl/${encodeURIComponent(requestId)}/decide`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  dashboard: () => request<DashboardData>('/api/dashboard'),
  rbacMatrix: () => request<RBACMatrixData>('/api/rbac-matrix'),
  policySearch: (q: string, n = 3) =>
    request<PolicyHit[]>(`/api/policy/search?q=${encodeURIComponent(q)}&n=${n}`),
  reset: () => request<{ status: string }>('/api/reset', { method: 'POST' }),
  createTicket: (body: {
    emp_id?: string;
    category: TicketRecord['category'];
    title: string;
    assignee: string;
    priority: TicketRecord['priority'];
  }) => request<TicketRecord>('/api/tickets', { method: 'POST', body: JSON.stringify(body) }),
  resolveTicket: (ticketId: string, resolver: string) =>
    request<{ status: string; ticket: TicketRecord }>(`/api/tickets/${encodeURIComponent(ticketId)}/resolve`, {
      method: 'POST',
      body: JSON.stringify({ resolver }),
    }),
  setMode: (mode: 'live' | 'sandbox') =>
    request<{ mcp_mode: MCPMode }>('/api/mode', { method: 'POST', body: JSON.stringify({ mode }) }),
};

