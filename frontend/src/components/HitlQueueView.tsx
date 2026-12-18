import { useState } from 'react';
import { Check, Clock, ShieldCheck, UserCheck, X } from 'lucide-react';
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
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-neutral-200 bg-white p-6">
        <div>
          <h2 className="text-base font-semibold text-neutral-900">Human-in-the-Loop Approval Queue</h2>
          <p className="mt-1 text-xs text-neutral-500">
            Elevated privileges halt here under Policy Sec 11.3 &amp; 12.2 until signed off by an authorized approver.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <UserCheck className="h-4 w-4 text-neutral-500" />
          <label htmlFor="hitl-reviewer" className="text-xs font-medium text-neutral-600">
            Approver:
          </label>
          <select
            id="hitl-reviewer"
            value={reviewer}
            onChange={(e) => setReviewer(e.target.value)}
            className="rounded-lg border border-neutral-200 bg-white px-3 py-1.5 text-xs text-neutral-800 focus:border-neutral-900 focus:outline-none"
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
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-xs text-red-800">{error}</div>
      )}

      <section className="space-y-4">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-neutral-500">
          Pending Sign-Off ({pending.length})
        </h3>

        {pending.length === 0 ? (
          <div className="rounded-xl border border-dashed border-neutral-300 bg-white p-10 text-center">
            <ShieldCheck className="mx-auto mb-2.5 h-8 w-8 text-neutral-400" />
            <p className="text-sm font-medium text-neutral-900">No requests waiting in HITL queue</p>
            <p className="mt-1 text-xs text-neutral-500">
              Run <span className="font-mono text-neutral-800">HR-001</span> or{' '}
              <span className="font-mono text-neutral-800">HR-008</span> in AI Ops Copilot to trigger an elevated gate.
            </p>
            <button
              type="button"
              onClick={onGoCopilot}
              className="mt-4 rounded-lg bg-neutral-900 px-4 py-2 text-xs font-semibold text-white hover:bg-neutral-800"
            >
              Open AI Ops Copilot
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            {pending.map((t) => (
              <div
                key={t.request_id}
                className="flex flex-col justify-between rounded-xl border border-neutral-200 bg-white p-6"
              >
                <div className="space-y-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="font-mono text-xs font-semibold text-neutral-500">{t.request_id}</span>
                      <h4 className="mt-0.5 text-sm font-semibold text-neutral-900">
                        {t.employee_name} <span className="font-normal text-neutral-500">({t.emp_id})</span>
                      </h4>
                      <p className="text-xs text-neutral-500">
                        {t.role} · {t.department}
                      </p>
                    </div>
                    <span className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-[11px] font-medium text-amber-900">
                      <Clock className="h-3 w-3" />
                      Pending
                    </span>
                  </div>

                  <p className="rounded-lg border border-neutral-200 bg-neutral-50 p-3 text-xs leading-relaxed text-neutral-700">
                    {t.reason}
                  </p>

                  <div>
                    <span className="mb-1.5 block text-xs font-medium text-neutral-600">Held Privileges</span>
                    <div className="flex flex-wrap gap-1.5">
                      {t.pending_tools.map((tool) => (
                        <span
                          key={tool}
                          className="rounded-md border border-neutral-200 bg-neutral-100 px-2 py-0.5 font-mono text-xs text-neutral-900"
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
                    placeholder="Optional approval note..."
                    className="w-full rounded-lg border border-neutral-200 bg-white px-3 py-2 text-xs text-neutral-900 placeholder:text-neutral-400 focus:border-neutral-900 focus:outline-none"
                  />
                </div>

                <div className="mt-5 flex gap-3">
                  <button
                    type="button"
                    disabled={busyId === t.request_id}
                    onClick={() => void decide(t, 'approve')}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-neutral-900 px-3 py-2 text-xs font-semibold text-white hover:bg-neutral-800 disabled:opacity-50"
                  >
                    <Check className="h-3.5 w-3.5" />
                    Approve &amp; Provision
                  </button>
                  <button
                    type="button"
                    disabled={busyId === t.request_id}
                    onClick={() => void decide(t, 'reject')}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs font-semibold text-neutral-700 hover:bg-neutral-50 disabled:opacity-50"
                  >
                    <X className="h-3.5 w-3.5" />
                    Reject
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {resolved.length > 0 && (
        <section className="space-y-3">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-neutral-500">
            Resolved Decisions ({resolved.length})
          </h3>
          <div className="overflow-x-auto rounded-xl border border-neutral-200 bg-white">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-neutral-200 bg-neutral-50 text-neutral-500">
                <tr>
                  <th className="px-4 py-3 font-medium">Request</th>
                  <th className="px-4 py-3 font-medium">Employee</th>
                  <th className="px-4 py-3 font-medium">Tools</th>
                  <th className="px-4 py-3 font-medium">Reviewer</th>
                  <th className="px-4 py-3 font-medium">Outcome</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100">
                {resolved.map((t) => (
                  <tr key={t.request_id}>
                    <td className="px-4 py-3 font-mono text-neutral-900">{t.request_id}</td>
                    <td className="px-4 py-3 text-neutral-800">
                      {t.employee_name} <span className="text-neutral-400">({t.emp_id})</span>
                    </td>
                    <td className="px-4 py-3 font-mono text-neutral-700">{t.pending_tools.join(', ')}</td>
                    <td className="px-4 py-3 text-neutral-600">{t.reviewed_by ?? '—'}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`rounded-md border px-2 py-0.5 text-[11px] font-medium ${
                          t.status === 'APPROVED'
                            ? 'border-neutral-300 bg-neutral-100 text-neutral-900'
                            : 'border-red-200 bg-red-50 text-red-800'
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
