import { useState } from 'react';
import { Check, Clock, ShieldAlert, ShieldCheck, UserCheck, X } from 'lucide-react';
import { api } from '../api';
import type { HITLTicket } from '../types';

interface HitlQueueViewProps {
  tickets: HITLTicket[];
  onUpdated: () => Promise<void>;
  onGoCopilot: () => void;
}

const REVIEWERS = ['VP Engineering (Rahul Sharma)', 'InfoSec Lead (Kavya Iyer)', 'HR Director (Priya Nambiar)'];

export function HitlQueueView({ tickets, onUpdated, onGoCopilot }: HitlQueueViewProps) {
  const [reviewer, setReviewer] = useState(REVIEWERS[0]);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string>('');
  const [error, setError] = useState<string>('');

  const pending = tickets.filter((t) => t.status === 'PENDING_APPROVAL');
  const resolved = tickets.filter((t) => t.status !== 'PENDING_APPROVAL');

  const decide = async (ticket: HITLTicket, decision: 'approve' | 'reject') => {
    setBusyId(ticket.request_id);
    setError('');
    try {
      await api.decideHitl(ticket.request_id, {
        request_id: ticket.request_id,
        decision,
        reviewer,
        note: notes[ticket.request_id] ?? '',
      });
      await onUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Decision failed');
    } finally {
      setBusyId('');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
        <div>
          <h2 className="flex items-center gap-2 text-base font-semibold text-slate-100">
            <ShieldAlert className="h-5 w-5 text-amber-400" />
            Fail-Closed Human-in-the-Loop (HITL) Approval Queue
          </h2>
          <p className="mt-0.5 text-xs text-slate-400">
            Elevated entitlements (AWS Prod, Payroll, Billing Approve) halt here under Policy Sec 11.3 &amp; 12.2 until signed off.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <UserCheck className="h-4 w-4 text-indigo-400" />
          <label htmlFor="hitl-reviewer" className="text-xs text-slate-400">
            Active Approver:
          </label>
          <select
            id="hitl-reviewer"
            value={reviewer}
            onChange={(e) => setReviewer(e.target.value)}
            className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-100 focus:border-indigo-500 focus:outline-none"
          >
            {REVIEWERS.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200">{error}</div>
      )}

      {/* Pending Tickets */}
      <section className="space-y-3">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-amber-300">
          Pending Sign-Off ({pending.length})
        </h3>

        {pending.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-800 bg-slate-900/40 p-8 text-center">
            <ShieldCheck className="mx-auto mb-2 h-8 w-8 text-emerald-400/80" />
            <p className="text-sm font-medium text-slate-200">No elevated requests waiting in HITL queue</p>
            <p className="mt-1 text-xs text-slate-400">
              Run <span className="font-mono text-indigo-300">HR-001</span> (Onboarding with AWS Prod RO) or{' '}
              <span className="font-mono text-indigo-300">HR-008</span> (JIT Prod Access) in AI Ops Copilot to trigger a gate.
            </p>
            <button
              type="button"
              onClick={onGoCopilot}
              className="mt-4 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500"
            >
              Go to AI Ops Copilot
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {pending.map((t) => (
              <div
                key={t.request_id}
                className="flex flex-col justify-between rounded-2xl border border-amber-500/35 bg-slate-900/80 p-4"
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="font-mono text-xs font-bold text-amber-300">{t.request_id}</span>
                      <h4 className="text-sm font-semibold text-slate-100">
                        {t.employee_name} <span className="font-normal text-slate-400">({t.emp_id})</span>
                      </h4>
                      <p className="text-xs text-slate-400">
                        {t.role} · {t.department}
                      </p>
                    </div>
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-amber-300 ring-1 ring-amber-500/30">
                      <Clock className="h-3 w-3" />
                      PENDING
                    </span>
                  </div>

                  <p className="rounded-lg bg-slate-950/80 p-2.5 text-xs text-slate-300">{t.reason}</p>

                  <div>
                    <span className="mb-1 block text-[11px] font-medium text-slate-400">Held Privileges</span>
                    <div className="flex flex-wrap gap-1.5">
                      {t.pending_tools.map((tool) => (
                        <span
                          key={tool}
                          className="rounded-md bg-amber-500/15 px-2 py-0.5 font-mono text-xs text-amber-200 ring-1 ring-amber-500/30"
                        >
                          {tool}
                        </span>
                      ))}
                    </div>
                  </div>

                  <input
                    type="text"
                    value={notes[t.request_id] ?? ''}
                    onChange={(e) => setNotes((prev) => ({ ...prev, [t.request_id]: e.target.value }))}
                    placeholder="Optional justification / ticket note..."
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none"
                  />
                </div>

                <div className="mt-4 flex gap-2">
                  <button
                    type="button"
                    disabled={busyId === t.request_id}
                    onClick={() => void decide(t, 'approve')}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
                  >
                    <Check className="h-4 w-4" />
                    Approve &amp; Provision
                  </button>
                  <button
                    type="button"
                    disabled={busyId === t.request_id}
                    onClick={() => void decide(t, 'reject')}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-rose-600/90 px-3 py-2 text-xs font-semibold text-white hover:bg-rose-500 disabled:opacity-50"
                  >
                    <X className="h-4 w-4" />
                    Reject &amp; Lock
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Resolved History */}
      {resolved.length > 0 && (
        <section className="space-y-3">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Resolved Decisions ({resolved.length})
          </h3>
          <div className="overflow-x-auto rounded-2xl border border-slate-800 bg-slate-900/60">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-800 bg-slate-950/70 text-slate-400">
                <tr>
                  <th className="px-4 py-2.5">Request</th>
                  <th className="px-4 py-2.5">Employee</th>
                  <th className="px-4 py-2.5">Tools</th>
                  <th className="px-4 py-2.5">Reviewer</th>
                  <th className="px-4 py-2.5">Outcome</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80">
                {resolved.map((t) => (
                  <tr key={t.request_id}>
                    <td className="px-4 py-2.5 font-mono text-slate-200">{t.request_id}</td>
                    <td className="px-4 py-2.5 text-slate-200">
                      {t.employee_name} <span className="text-slate-400">({t.emp_id})</span>
                    </td>
                    <td className="px-4 py-2.5 font-mono text-indigo-300">{t.pending_tools.join(', ')}</td>
                    <td className="px-4 py-2.5 text-slate-300">{t.reviewed_by ?? '—'}</td>
                    <td className="px-4 py-2.5">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                          t.status === 'APPROVED'
                            ? 'bg-emerald-500/15 text-emerald-300'
                            : 'bg-rose-500/15 text-rose-300'
                        }`}
                      >
                        {t.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}

