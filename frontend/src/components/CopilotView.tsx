import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Cpu,
  Lock,
  Play,
  ShieldAlert,
  Unlock,
} from 'lucide-react';
import { api } from '../api';
import type { EmployeeRecord, HRScenario, ProcessHRResponse, WorkflowType } from '../types';

interface CopilotViewProps {
  employees: EmployeeRecord[];
  apiOnline: boolean;
  resetKey: number;
  onCompleted: () => Promise<void>;
  onGoHitl: () => void;
}

const FEATURED_SCENARIOS: Array<{ id: string; label: string }> = [
  { id: 'HR-001', label: 'Onboard SDE-2' },
  { id: 'HR-002', label: 'SoD Block' },
  { id: 'HR-003', label: 'Injection Defense' },
  { id: 'HR-005', label: 'Offboard & Reclaim' },
  { id: 'HR-006', label: 'Redacted DSAR' },
];

const STATUS_BADGE: Record<ProcessHRResponse['status'], string> = {
  COMPLETED: 'border-neutral-300 bg-neutral-100 text-neutral-900',
  PENDING_HITL: 'border-amber-300 bg-amber-50 text-amber-900',
  BLOCKED: 'border-red-200 bg-red-50 text-red-800',
};

export function CopilotView({ employees, apiOnline, resetKey, onCompleted, onGoHitl }: CopilotViewProps) {
  const [scenarios, setScenarios] = useState<HRScenario[]>([]);
  const [selectedId, setSelectedId] = useState<string>('HR-001');
  const [empId, setEmpId] = useState<string>('EMP-101');
  const [actorEmpId, setActorEmpId] = useState<string>('');
  const [workflow, setWorkflow] = useState<WorkflowType | ''>('');
  const [targetRole, setTargetRole] = useState<string>('SDE-2');
  const [department, setDepartment] = useState<string>('Engineering - Payments');
  const [isRoleTransfer, setIsRoleTransfer] = useState<boolean>(false);
  const [requestedTools, setRequestedTools] = useState<string[]>([
    'google_workspace',
    'slack',
    'github_enterprise',
    'jira',
    'aws_staging',
    'aws_prod_ro',
  ]);
  const [requestedAssetType, setRequestedAssetType] = useState<string>('');
  const [identityVerified, setIdentityVerified] = useState<boolean>(true);
  const [rawText, setRawText] = useState<string>(
    'Onboard Ananya Verma as SDE-2 in Engineering - Payments starting Monday. Provision standard dev stack plus AWS Production Read-Only and assign an available MacBook.',
  );
  const [useLlm, setUseLlm] = useState<boolean>(true);
  const [running, setRunning] = useState<boolean>(false);
  const [error, setError] = useState<string>('');
  const [result, setResult] = useState<ProcessHRResponse | null>(null);
  const [showBlackboard, setShowBlackboard] = useState<boolean>(false);

  useEffect(() => {
    if (!apiOnline && scenarios.length > 0) return;
    void api
      .scenarios()
      .then((list) => {
        setScenarios(list);
        if (!result && list.length > 0 && selectedId === 'HR-001') {
          const first = list.find((s) => s.request_id === 'HR-001') ?? list[0];
          if (first) applyScenario(first);
        }
      })
      .catch(() => {});
  }, [apiOnline]);

  useEffect(() => {
    if (resetKey > 0) {
      setResult(null);
      setError('');
    }
  }, [resetKey]);

  const clearPresetOverrides = () => {
    setSelectedId('');
    setActorEmpId('');
    setIsRoleTransfer(false);
    setRequestedTools([]);
    setRequestedAssetType('');
  };

  const applyScenario = (s: HRScenario) => {
    setSelectedId(s.request_id);
    setEmpId(s.emp_id);
    setActorEmpId(s.actor_emp_id ?? '');
    setWorkflow(s.workflow);
    setTargetRole(s.target_role);
    setDepartment(s.department);
    setIsRoleTransfer(Boolean(s.is_role_transfer));
    setRequestedTools(s.requested_tools ?? []);
    setRequestedAssetType(s.requested_asset_type ?? '');
    setIdentityVerified(s.identity_verified);
    setRawText(s.raw_request_text);
    setError('');
  };

  const handleRun = async (e: React.FormEvent) => {
    e.preventDefault();
    setRunning(true);
    setError('');
    try {
      const res = await api.process({
        request_id: selectedId || undefined,
        workflow: workflow || undefined,
        emp_id: empId,
        actor_emp_id: actorEmpId || undefined,
        target_role: targetRole || undefined,
        department: department || undefined,
        is_role_transfer: isRoleTransfer,
        requested_tools: requestedTools,
        requested_asset_type: requestedAssetType || undefined,
        identity_verified: identityVerified,
        raw_request_text: rawText,
        use_llm: useLlm,
      });
      setResult(res);
      await onCompleted();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Request failed');
    } finally {
      setRunning(false);
    }
  };

  const preSteps =
    result?.execution_trace.filter((s) => s.parallel_group !== 'fan_out' && !s.step.startsWith('Fan-In')) ?? [];
  const fanOutSteps = result?.execution_trace.filter((s) => s.parallel_group === 'fan_out') ?? [];
  const fanInSteps = result?.execution_trace.filter((s) => s.step.startsWith('Fan-In')) ?? [];

  return (
    <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
      {/* Left: Clean Intake Console */}
      <section className="space-y-6 lg:col-span-5">
        <div className="rounded-xl border border-neutral-200 bg-white p-6">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-neutral-900">Quick Scenarios</h2>
            <span className="text-xs text-neutral-400">{scenarios.length} cases</span>
          </div>

          <div className="flex flex-wrap gap-2">
            {FEATURED_SCENARIOS.map((item) => {
              const found = scenarios.find((s) => s.request_id === item.id);
              const active = selectedId === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  disabled={!found}
                  onClick={() => found && applyScenario(found)}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                    active
                      ? 'border-neutral-900 bg-neutral-900 text-white'
                      : 'border-neutral-200 bg-white text-neutral-700 hover:bg-neutral-50'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>

          <div className="mt-5">
            <label htmlFor="all-scenarios" className="mb-1.5 block text-xs font-medium text-neutral-600">
              All Scenarios
            </label>
            <select
              id="all-scenarios"
              value={selectedId}
              onChange={(e) => {
                const val = e.target.value;
                if (!val) {
                  clearPresetOverrides();
                  setEmpId('');
                  setWorkflow('');
                  setTargetRole('');
                  setDepartment('');
                  setRawText('');
                  return;
                }
                const found = scenarios.find((s) => s.request_id === val);
                if (found) applyScenario(found);
              }}
              className="w-full rounded-lg border border-neutral-200 bg-white px-3 py-2 text-xs text-neutral-800 focus:border-neutral-900 focus:outline-none"
            >
              {scenarios.map((s) => (
                <option key={s.request_id} value={s.request_id}>
                  {s.request_id} · {s.requester_name} ({s.workflow})
                </option>
              ))}
              <option value="">Custom Free-Text Request</option>
            </select>
          </div>
        </div>

        <form onSubmit={(e) => void handleRun(e)} className="space-y-5 rounded-xl border border-neutral-200 bg-white p-6">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-neutral-900">Request Details</h2>
            <button
              type="button"
              onClick={() => setIdentityVerified((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                identityVerified
                  ? 'border-neutral-200 bg-neutral-50 text-neutral-800'
                  : 'border-red-200 bg-red-50 text-red-800'
              }`}
            >
              {identityVerified ? <Unlock className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}
              {identityVerified ? 'Verified Session' : 'Unverified (Fail-Closed)'}
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="target-emp" className="mb-1.5 block text-xs font-medium text-neutral-600">
                Employee
              </label>
              <select
                id="target-emp"
                value={empId}
                onChange={(e) => {
                  const next = e.target.value;
                  clearPresetOverrides();
                  setEmpId(next);
                  const found = employees.find((emp) => emp.emp_id === next);
                  setTargetRole(found ? found.role : '');
                  setDepartment(found ? found.department : '');
                }}
                className="w-full rounded-lg border border-neutral-200 bg-white px-3 py-2 text-xs text-neutral-800 focus:border-neutral-900 focus:outline-none"
              >
                <option value="">Auto-detect from prompt</option>
                {employees.map((emp) => (
                  <option key={emp.emp_id} value={emp.emp_id}>
                    {emp.emp_id} · {emp.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="workflow-mode" className="mb-1.5 block text-xs font-medium text-neutral-600">
                Workflow
              </label>
              <select
                id="workflow-mode"
                value={workflow}
                onChange={(e) => {
                clearPresetOverrides();
                setWorkflow(e.target.value as WorkflowType | '');
              }}
                className="w-full rounded-lg border border-neutral-200 bg-white px-3 py-2 text-xs text-neutral-800 focus:border-neutral-900 focus:outline-none"
              >
                <option value="">Auto-Classify (AI)</option>
                <option value="onboarding">Onboarding</option>
                <option value="access_request">JIT Access / Transfer</option>
                <option value="offboarding">Offboarding &amp; Reclaim</option>
                <option value="dsar_privacy">Workforce DSAR</option>
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="prompt-box" className="mb-1.5 block text-xs font-medium text-neutral-600">
              Prompt
            </label>
            <textarea
              id="prompt-box"
              rows={4}
              value={rawText}
              onChange={(e) => {
                if (selectedId) clearPresetOverrides();
                setRawText(e.target.value);
              }}
              placeholder="Describe the onboarding, access, offboarding, or privacy request..."
              className="w-full rounded-lg border border-neutral-200 bg-white p-3 text-sm leading-relaxed text-neutral-900 placeholder:text-neutral-400 focus:border-neutral-900 focus:outline-none"
            />
          </div>

          {requestedTools.length > 0 && (
            <div>
              <span className="mb-1.5 block text-xs font-medium text-neutral-600">Requested Tools</span>
              <div className="flex flex-wrap gap-1.5">
                {requestedTools.map((t) => (
                  <span
                    key={t}
                    className="rounded-md border border-neutral-200 bg-neutral-50 px-2 py-0.5 font-mono text-[11px] text-neutral-700"
                  >
                    {t}
                  </span>
                ))}
              </div>
            </div>
          )}

          <div className="flex items-center justify-between border-t border-neutral-100 pt-4">
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-neutral-600">
              <input
                type="checkbox"
                checked={useLlm}
                onChange={(e) => setUseLlm(e.target.checked)}
                className="rounded border-neutral-300 text-neutral-900 focus:ring-neutral-900"
              />
              Groq LPU Classifier
            </label>

            <button
              type="submit"
              disabled={running || !rawText.trim()}
              className="inline-flex items-center gap-2 rounded-lg bg-neutral-900 px-4 py-2 text-xs font-semibold text-white transition hover:bg-neutral-800 disabled:opacity-50"
            >
              <Play className="h-3.5 w-3.5" />
              {running ? 'Running...' : 'Run PrivAssist'}
            </button>
          </div>

          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-800">{error}</div>
          )}
        </form>
      </section>

      {/* Right: Breathable Output Surface */}
      <section className="space-y-6 lg:col-span-7" aria-live="polite">
        {!result ? (
          <div className="flex h-full min-h-[420px] flex-col items-center justify-center rounded-xl border border-dashed border-neutral-300 bg-white p-10 text-center">
            <Cpu className="mb-3 h-8 w-8 text-neutral-400" />
            <h3 className="text-sm font-semibold text-neutral-900">Ready to Orchestrate</h3>
            <p className="mt-1.5 max-w-sm text-xs leading-relaxed text-neutral-500">
              Pick a scenario on the left or enter a custom HR/DPDP request to inspect parallel Fan-Out execution, RBAC
              guardrails, and policy citations.
            </p>
          </div>
        ) : (
          <>
            {/* Status Card */}
            <div className="rounded-xl border border-neutral-200 bg-white p-6">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-0.5 text-xs font-semibold ${STATUS_BADGE[result.status]}`}
                    >
                      {result.status === 'BLOCKED' ? (
                        <ShieldAlert className="h-3.5 w-3.5" />
                      ) : result.status === 'PENDING_HITL' ? (
                        <AlertTriangle className="h-3.5 w-3.5" />
                      ) : (
                        <CheckCircle2 className="h-3.5 w-3.5" />
                      )}
                      {result.action}
                    </span>
                    <span className="rounded-md border border-neutral-200 bg-neutral-50 px-2 py-0.5 text-[11px] font-medium text-neutral-600">
                      Risk: {result.guardrails.risk_level}
                    </span>
                  </div>
                  <p className="text-xs leading-relaxed text-neutral-600">{result.summary}</p>
                </div>

                <div className="flex flex-wrap items-center gap-2 text-xs text-neutral-600">
                  <span className="inline-flex items-center gap-1 rounded-md border border-neutral-200 bg-neutral-50 px-2.5 py-1 font-mono">
                    <Clock className="h-3.5 w-3.5 text-neutral-400" />
                    {result.total_latency_ms} ms
                  </span>
                  <span className="rounded-md border border-neutral-200 bg-neutral-50 px-2.5 py-1 font-medium">
                    +{result.roi.hours_saved}h saved
                  </span>
                  {result.roi.monthly_cost_reclaimed_inr > 0 && (
                    <span className="rounded-md border border-neutral-900 bg-neutral-900 px-2.5 py-1 font-semibold text-white">
                      ₹{result.roi.monthly_cost_reclaimed_inr.toLocaleString('en-IN')}/mo reclaimed
                    </span>
                  )}
                  {result.status === 'PENDING_HITL' && (
                    <button
                      type="button"
                      onClick={onGoHitl}
                      className="inline-flex items-center gap-1 rounded-md bg-neutral-900 px-3 py-1 font-semibold text-white hover:bg-neutral-800"
                    >
                      Review HITL <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Parallel Pipeline */}
            <div className="rounded-xl border border-neutral-200 bg-white p-6">
              <div className="mb-4 flex items-center justify-between">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-neutral-500">
                  Execution Trace (Parallel Fan-Out / Fan-In)
                </h3>
                <span className="font-mono text-[11px] text-neutral-500">{result.mcp_sync.mode}</span>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                {preSteps.map((s) => (
                  <div key={s.step} className="rounded-lg border border-neutral-200 bg-neutral-50/70 p-3">
                    <div className="flex items-center justify-between text-[11px] text-neutral-500">
                      <span className="font-medium text-neutral-700">{s.agent}</span>
                      <span className="font-mono">{s.latency_ms}ms</span>
                    </div>
                    <p className="mt-1 text-xs font-semibold text-neutral-900">{s.step}</p>
                    <p className="mt-0.5 truncate text-[11px] text-neutral-500" title={s.detail}>
                      {s.detail}
                    </p>
                  </div>
                ))}
              </div>

              {fanOutSteps.length > 0 && (
                <div className="mt-3 rounded-lg border border-neutral-200 bg-neutral-50 p-3.5">
                  <div className="mb-2.5 text-[11px] font-semibold uppercase tracking-wider text-neutral-500">
                    Concurrent Fan-Out Branches → Blackboard
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    {fanOutSteps.map((s) => (
                      <div key={s.step} className="rounded-lg border border-neutral-200 bg-white p-3">
                        <div className="flex items-center justify-between text-[11px] text-neutral-500">
                          <span className="font-medium text-neutral-700">{s.agent}</span>
                          <span className="font-mono">{s.latency_ms}ms</span>
                        </div>
                        <p className="mt-1 text-xs font-semibold text-neutral-900">{s.step.replace('Fan-Out: ', '')}</p>
                        <p className="mt-0.5 line-clamp-2 text-[11px] text-neutral-500">{s.detail}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {fanInSteps.map((s) => (
                <div
                  key={s.step}
                  className="mt-3 flex items-center justify-between rounded-lg border border-neutral-200 bg-neutral-50 px-3.5 py-2.5 text-xs"
                >
                  <span className="font-medium text-neutral-800">
                    {s.agent}: <span className="font-normal text-neutral-600">{s.step}</span>
                  </span>
                  <span className="font-mono text-[11px] text-neutral-500">
                    {s.detail} · {s.latency_ms}ms
                  </span>
                </div>
              ))}
            </div>

            {/* Guardrails & Policy Citations */}
            <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
              <div className="rounded-xl border border-neutral-200 bg-white p-6">
                <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-neutral-500">
                  RBAC &amp; Guardrail Checks
                </h3>
                <div className="space-y-3 text-xs">
                  <div className="flex flex-wrap gap-1.5">
                    {result.guardrails.allowed_tools.map((t) => (
                      <span key={t} className="rounded-md border border-neutral-200 bg-neutral-100 px-2 py-0.5 font-mono text-[11px] text-neutral-800">
                        +{t}
                      </span>
                    ))}
                    {result.guardrails.hitl_required_tools.map((t) => (
                      <span key={t} className="rounded-md border border-amber-300 bg-amber-50 px-2 py-0.5 font-mono text-[11px] text-amber-900">
                        HITL:{t}
                      </span>
                    ))}
                    {result.guardrails.forbidden_tools.map((t) => (
                      <span key={t} className="rounded-md border border-red-200 bg-red-50 px-2 py-0.5 font-mono text-[11px] text-red-800">
                        DENIED:{t}
                      </span>
                    ))}
                    {result.guardrails.revoked_tools.map((t) => (
                      <span key={t} className="rounded-md border border-neutral-300 bg-white px-2 py-0.5 font-mono text-[11px] text-neutral-600 line-through">
                        {t}
                      </span>
                    ))}
                  </div>
                  {result.guardrails.reasons.length > 0 ? (
                    <ul className="list-disc space-y-1.5 pl-4 text-neutral-600">
                      {result.guardrails.reasons.map((r) => (
                        <li key={r}>{r}</li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-neutral-500">All deterministic identity, RBAC, and SoD checks passed.</p>
                  )}
                </div>
              </div>

              <div className="rounded-xl border border-neutral-200 bg-white p-6">
                <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-neutral-500">
                  Policy Citations (BM25 + HNSW)
                </h3>
                <div className="space-y-3">
                  {result.policies.map((p) => (
                    <div key={p.id} className="rounded-lg border border-neutral-200 bg-neutral-50/70 p-3">
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="font-semibold text-neutral-900">{p.header}</span>
                        <span className="rounded border border-neutral-200 bg-white px-1.5 py-0.5 font-mono text-neutral-600">
                          {p.source.toUpperCase()} · {p.score}
                        </span>
                      </div>
                      <p className="mt-1.5 line-clamp-2 text-[11px] leading-relaxed text-neutral-600">{p.text}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Payload / Blackboard */}
            <div className="rounded-xl border border-neutral-200 bg-white p-6">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-neutral-500">
                  {result.redacted_payload ? 'Redacted Workforce PII Output' : 'MCP Output & Blackboard'}
                </h3>
                <button
                  type="button"
                  onClick={() => setShowBlackboard((v) => !v)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-neutral-700 hover:text-neutral-900"
                >
                  {showBlackboard ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                  {showBlackboard ? 'Show Output Summary' : 'Inspect Raw Blackboard'}
                </button>
              </div>
              <pre className="mt-3 max-h-60 overflow-auto rounded-lg border border-neutral-200 bg-neutral-50 p-4 font-mono text-[11px] leading-relaxed text-neutral-800">
                {JSON.stringify(
                  showBlackboard ? result.blackboard : result.redacted_payload ?? result.fan_out_results,
                  null,
                  2,
                )}
              </pre>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
