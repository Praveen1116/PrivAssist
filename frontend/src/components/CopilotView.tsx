import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Bot,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Cpu,
  FileText,
  GitBranch,
  Lock,
  Play,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Unlock,
} from 'lucide-react';
import { api } from '../api';
import type { EmployeeRecord, HRScenario, ProcessHRResponse, WorkflowType } from '../types';

interface CopilotViewProps {
  employees: EmployeeRecord[];
  onCompleted: () => Promise<void>;
  onGoHitl: () => void;
}

const HERO_IDS = ['HR-001', 'HR-002', 'HR-003', 'HR-005', 'HR-006', 'HR-012', 'HR-015'];

const STATUS_STYLES: Record<ProcessHRResponse['status'], string> = {
  COMPLETED: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200',
  PENDING_HITL: 'border-amber-500/40 bg-amber-500/10 text-amber-200',
  BLOCKED: 'border-rose-500/40 bg-rose-500/10 text-rose-200',
};

const RISK_BADGE: Record<string, string> = {
  LOW: 'bg-emerald-500/15 text-emerald-300 ring-emerald-500/30',
  MEDIUM: 'bg-amber-500/15 text-amber-300 ring-amber-500/30',
  HIGH: 'bg-orange-500/15 text-orange-300 ring-orange-500/30',
  CRITICAL: 'bg-rose-500/15 text-rose-300 ring-rose-500/30',
};

export function CopilotView({ employees, onCompleted, onGoHitl }: CopilotViewProps) {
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
    void api.scenarios().then((list) => {
      setScenarios(list);
      const first = list.find((s) => s.request_id === 'HR-001') ?? list[0];
      if (first) applyScenario(first);
    });
  }, []);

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

  const preSteps = result?.execution_trace.filter((s) => s.parallel_group !== 'fan_out' && !s.step.startsWith('Fan-In')) ?? [];
  const fanOutSteps = result?.execution_trace.filter((s) => s.parallel_group === 'fan_out') ?? [];
  const fanInSteps = result?.execution_trace.filter((s) => s.step.startsWith('Fan-In')) ?? [];

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Left: Intake & Presets */}
      <section className="space-y-4 lg:col-span-5">
        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-100">
              <Sparkles className="h-4 w-4 text-indigo-400" />
              Enterprise Quick-Demo Scenarios
            </h2>
            <span className="text-[11px] text-slate-400">{scenarios.length} total cases</span>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {scenarios
              .filter((s) => HERO_IDS.includes(s.request_id))
              .map((s) => (
                <button
                  key={s.request_id}
                  type="button"
                  onClick={() => applyScenario(s)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-medium ring-1 transition ${
                    selectedId === s.request_id
                      ? 'bg-indigo-600 text-white ring-indigo-400'
                      : 'bg-slate-950/80 text-slate-300 ring-slate-700 hover:bg-slate-800'
                  }`}
                >
                  {s.request_id} · {s.workflow.replace('_', ' ')}
                </button>
              ))}
          </div>

          <div className="mt-3">
            <label htmlFor="all-scenarios" className="mb-1 block text-xs text-slate-400">
              Or pick from all 18 HR &amp; edge-case scenarios
            </label>
            <select
              id="all-scenarios"
              value={selectedId}
              onChange={(e) => {
                const found = scenarios.find((s) => s.request_id === e.target.value);
                if (found) applyScenario(found);
              }}
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-100 focus:border-indigo-500 focus:outline-none"
            >
              {scenarios.map((s) => (
                <option key={s.request_id} value={s.request_id}>
                  {s.request_id}: {s.requester_name} ({s.workflow}) — {s.raw_request_text.slice(0, 52)}...
                </option>
              ))}
              <option value="">Custom Free-Text Request</option>
            </select>
          </div>
        </div>

        <form onSubmit={(e) => void handleRun(e)} className="space-y-4 rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-100">
              <Bot className="h-4 w-4 text-indigo-400" />
              HR &amp; Privacy Request Console
            </h2>
            <button
              type="button"
              onClick={() => setIdentityVerified((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ring-1 ${
                identityVerified
                  ? 'bg-emerald-500/15 text-emerald-300 ring-emerald-500/30'
                  : 'bg-rose-500/15 text-rose-300 ring-rose-500/30'
              }`}
            >
              {identityVerified ? <Unlock className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}
              {identityVerified ? 'Identity Verified' : 'Unverified (Fail-Closed)'}
            </button>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="target-emp" className="mb-1 block text-xs text-slate-400">
                Target Employee
              </label>
              <select
                id="target-emp"
                value={empId}
                onChange={(e) => {
                  const next = e.target.value;
                  setEmpId(next);
                  const found = employees.find((emp) => emp.emp_id === next);
                  if (found) {
                    setTargetRole(found.role);
                    setDepartment(found.department);
                  }
                }}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-100 focus:border-indigo-500 focus:outline-none"
              >
                {employees.map((emp) => (
                  <option key={emp.emp_id} value={emp.emp_id}>
                    {emp.emp_id} · {emp.name} ({emp.role})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="workflow-mode" className="mb-1 block text-xs text-slate-400">
                Workflow Override
              </label>
              <select
                id="workflow-mode"
                value={workflow}
                onChange={(e) => setWorkflow(e.target.value as WorkflowType | '')}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-100 focus:border-indigo-500 focus:outline-none"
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
            <label htmlFor="prompt-box" className="mb-1 block text-xs text-slate-400">
              Natural Language Prompt
            </label>
            <textarea
              id="prompt-box"
              rows={4}
              value={rawText}
              onChange={(e) => {
                setSelectedId('');
                setRawText(e.target.value);
              }}
              placeholder="e.g. Onboard new SDE-2, offboard exiting employee, or request temporary AWS access..."
              className="w-full rounded-xl border border-slate-700 bg-slate-950 p-3 text-sm text-slate-100 placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none"
            />
          </div>

          {requestedTools.length > 0 && (
            <div>
              <span className="mb-1 block text-xs text-slate-400">Requested Tools Scope</span>
              <div className="flex flex-wrap gap-1">
                {requestedTools.map((t) => (
                  <span
                    key={t}
                    className="rounded-md bg-slate-800 px-2 py-0.5 font-mono text-[11px] text-indigo-300"
                  >
                    {t}
                  </span>
                ))}
              </div>
            </div>
          )}

          <div className="flex items-center justify-between pt-1">
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-slate-300">
              <input
                type="checkbox"
                checked={useLlm}
                onChange={(e) => setUseLlm(e.target.checked)}
                className="rounded border-slate-600 bg-slate-950 text-indigo-500"
              />
              Use Groq LPU Classifier
            </label>

            <button
              type="submit"
              disabled={running || !rawText.trim()}
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-lg shadow-indigo-600/25 hover:bg-indigo-500 disabled:opacity-50"
            >
              <Play className="h-4 w-4" />
              {running ? 'Orchestrating...' : 'Run PrivAssist'}
            </button>
          </div>

          {error && (
            <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 p-2.5 text-xs text-rose-200">
              {error}
            </div>
          )}
        </form>
      </section>

      {/* Right: Execution Trace & Compliance Output */}
      <section className="space-y-4 lg:col-span-7" aria-live="polite">
        {!result ? (
          <div className="flex h-full min-h-[380px] flex-col items-center justify-center rounded-2xl border border-dashed border-slate-800 bg-slate-900/30 p-8 text-center">
            <Cpu className="mb-3 h-10 w-10 text-indigo-400/70" />
            <h3 className="text-base font-semibold text-slate-200">Ready to Orchestrate</h3>
            <p className="mt-1 max-w-md text-xs text-slate-400">
              Pick an enterprise scenario on the left or enter any HR/DSAR request to watch parallel Fan-Out MCP agents,
              RBAC/SoD guardrails, and Hybrid BM25+HNSW Policy RAG execute live.
            </p>
          </div>
        ) : (
          <>
            {/* Status Banner */}
            <div className={`rounded-2xl border p-4 ${STATUS_STYLES[result.status]}`}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    {result.status === 'BLOCKED' ? (
                      <ShieldAlert className="h-5 w-5" />
                    ) : result.status === 'PENDING_HITL' ? (
                      <AlertTriangle className="h-5 w-5" />
                    ) : (
                      <CheckCircle2 className="h-5 w-5" />
                    )}
                    <span className="font-mono text-sm font-bold">{result.action}</span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ${
                        RISK_BADGE[result.guardrails.risk_level] ?? ''
                      }`}
                    >
                      RISK: {result.guardrails.risk_level}
                    </span>
                  </div>
                  <p className="mt-1 text-xs opacity-90">{result.summary}</p>
                </div>

                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="inline-flex items-center gap-1 rounded-lg bg-slate-950/60 px-2.5 py-1">
                    <Clock className="h-3.5 w-3.5" />
                    {result.total_latency_ms} ms
                  </span>
                  <span className="rounded-lg bg-slate-950/60 px-2.5 py-1 font-medium">
                    +{result.roi.hours_saved}h saved
                  </span>
                  {result.roi.monthly_cost_reclaimed_inr > 0 && (
                    <span className="rounded-lg bg-emerald-950/80 px-2.5 py-1 font-semibold text-emerald-300 ring-1 ring-emerald-500/30">
                      ₹{result.roi.monthly_cost_reclaimed_inr.toLocaleString('en-IN')}/mo reclaimed
                    </span>
                  )}
                  {result.status === 'PENDING_HITL' && (
                    <button
                      type="button"
                      onClick={onGoHitl}
                      className="inline-flex items-center gap-1 rounded-lg bg-amber-500 px-2.5 py-1 font-semibold text-slate-950 hover:bg-amber-400"
                    >
                      Review in HITL Queue <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Parallel Fan-Out / Fan-In Graph */}
            <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-300">
                  <GitBranch className="h-4 w-4 text-indigo-400" />
                  Parallel Fan-Out / Fan-In Blackboard Pipeline
                </h3>
                <span className="text-[11px] text-slate-400">Sync: {result.mcp_sync.mode}</span>
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                {preSteps.map((s) => (
                  <div key={s.step} className="rounded-xl border border-slate-800 bg-slate-950/80 p-2.5">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-semibold text-indigo-300">{s.agent}</span>
                      <span className="font-mono text-slate-400">{s.latency_ms}ms</span>
                    </div>
                    <p className="mt-1 text-xs font-medium text-slate-100">{s.step}</p>
                    <p className="mt-0.5 truncate text-[11px] text-slate-400" title={s.detail}>
                      {s.detail}
                    </p>
                  </div>
                ))}
              </div>

              {fanOutSteps.length > 0 && (
                <div className="mt-2 rounded-xl border border-indigo-500/30 bg-indigo-500/5 p-2.5">
                  <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-indigo-300">
                    Concurrent Fan-Out Branches (ThreadPoolExecutor → Blackboard)
                  </div>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                    {fanOutSteps.map((s) => (
                      <div key={s.step} className="rounded-lg border border-indigo-500/25 bg-slate-950/90 p-2.5">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="font-semibold text-emerald-300">{s.agent}</span>
                          <span className="font-mono text-slate-400">{s.latency_ms}ms</span>
                        </div>
                        <p className="mt-1 text-xs font-medium text-slate-100">{s.step.replace('Fan-Out: ', '')}</p>
                        <p className="mt-0.5 line-clamp-2 text-[11px] text-slate-400">{s.detail}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {fanInSteps.map((s) => (
                <div key={s.step} className="mt-2 flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/80 px-3 py-2 text-xs">
                  <div>
                    <span className="font-semibold text-indigo-300">{s.agent}:</span>{' '}
                    <span className="text-slate-200">{s.step}</span>
                  </div>
                  <span className="font-mono text-[11px] text-slate-400">
                    {s.detail} ({s.latency_ms}ms)
                  </span>
                </div>
              ))}
            </div>

            {/* Guardrails + Hybrid Policy Citations */}
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
                <h3 className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-300">
                  <ShieldCheck className="h-4 w-4 text-emerald-400" />
                  RBAC &amp; Guardrail Checks
                </h3>
                <div className="space-y-1.5 text-xs">
                  <div className="flex flex-wrap gap-1">
                    {result.guardrails.allowed_tools.map((t) => (
                      <span key={t} className="rounded bg-emerald-500/15 px-1.5 py-0.5 font-mono text-[11px] text-emerald-300">
                        +{t}
                      </span>
                    ))}
                    {result.guardrails.hitl_required_tools.map((t) => (
                      <span key={t} className="rounded bg-amber-500/15 px-1.5 py-0.5 font-mono text-[11px] text-amber-300">
                        HITL:{t}
                      </span>
                    ))}
                    {result.guardrails.forbidden_tools.map((t) => (
                      <span key={t} className="rounded bg-rose-500/15 px-1.5 py-0.5 font-mono text-[11px] text-rose-300">
                        DENIED:{t}
                      </span>
                    ))}
                    {result.guardrails.revoked_tools.map((t) => (
                      <span key={t} className="rounded bg-sky-500/15 px-1.5 py-0.5 font-mono text-[11px] text-sky-300">
                        -{t}
                      </span>
                    ))}
                  </div>
                  {result.guardrails.reasons.length > 0 ? (
                    <ul className="list-disc space-y-1 pl-4 text-slate-300">
                      {result.guardrails.reasons.map((r) => (
                        <li key={r}>{r}</li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-slate-400">All deterministic identity, RBAC, and SoD checks passed.</p>
                  )}
                </div>
              </div>

              <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
                <h3 className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-300">
                  <FileText className="h-4 w-4 text-indigo-400" />
                  Hybrid RAG Policy Citations
                </h3>
                <div className="space-y-2">
                  {result.policies.map((p) => (
                    <div key={p.id} className="rounded-lg border border-slate-800 bg-slate-950/70 p-2.5">
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="font-semibold text-indigo-300">{p.header}</span>
                        <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-slate-300">
                          {p.source.toUpperCase()} · {p.score}
                        </span>
                      </div>
                      <p className="mt-1 line-clamp-2 text-[11px] text-slate-400">{p.text}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Fan-Out Output & Redacted Payload + Blackboard */}
            <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                  {result.redacted_payload ? 'Redacted Workforce PII Output' : 'MCP Fan-Out Output & Blackboard'}
                </h3>
                <button
                  type="button"
                  onClick={() => setShowBlackboard((v) => !v)}
                  className="inline-flex items-center gap-1 text-xs text-indigo-400 hover:text-indigo-300"
                >
                  {showBlackboard ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                  {showBlackboard ? 'Hide Raw Blackboard' : 'Inspect Raw Blackboard'}
                </button>
              </div>
              <pre className="mt-2 max-h-60 overflow-auto rounded-xl border border-slate-800 bg-slate-950 p-3 font-mono text-[11px] text-slate-300">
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

