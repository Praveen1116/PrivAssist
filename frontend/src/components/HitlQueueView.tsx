import { useState } from 'react';
import { Check, Clock, Plus, ShieldCheck, Ticket, UserCheck, X } from 'lucide-react';
import { api } from '../api';
import type { EmployeeRecord, HITLTicket, TicketRecord } from '../types';

interface HitlQueueViewProps {
  tickets: HITLTicket[];
  hrTickets: TicketRecord[];
  employees: EmployeeRecord[];
  onUpdated: () => Promise<void>;
  onGoCopilot: () => void;
}

const REVIEWERS = ['VP Engineering (Rahul Sharma)', 'InfoSec Lead (Kavya Iyer)', 'HR Director (Priya Nambiar)'];

export function HitlQueueView({ tickets, hrTickets, employees, onUpdated, onGoCopilot }: HitlQueueViewProps) {
  const [reviewer, setReviewer] = useState(REVIEWERS[0]);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string>('');
  const [error, setError] = useState<string>('');

  const [showNewTicket, setShowNewTicket] = useState(false);
  const [newEmpId, setNewEmpId] = useState('EMP-101');
  const [newCat, setNewCat] = useState<TicketRecord['category']>('IT_SUPPORT');
  const [newTitle, setNewTitle] = useState('');
  const [newPriority, setNewPriority] = useState<TicketRecord['priority']>('MEDIUM');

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

  const handleRaiseTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    setBusyId('NEW_TICKET');
    setError('');
    try {
      await api.createTicket({
        emp_id: newEmpId,
        category: newCat,
        title: newTitle.trim(),
        assignee: newCat === 'SECURITY_ALERT' ? 'InfoSec Team' : newCat === 'HR_OPS' ? 'HR Operations' : 'IT Operations',
        priority: newPriority,
      });
      setNewTitle('');
      setShowNewTicket(false);
      await onUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to raise ticket');
    } finally {
      setBusyId('');
    }
  };

  const handleResolveTicket = async (ticketId: string) => {
    setBusyId(ticketId);
    setError('');
    try {
      await api.resolveTicket(ticketId, reviewer);
      await onUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to resolve ticket');
    } finally {
      setBusyId('');
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-neutral-200 bg-white p-6">
        <div>
          <h2 className="text-base font-semibold text-neutral-900">Approvals &amp; IT/HR Tickets</h2>
          <p className="mt-1 text-xs text-neutral-500">
            Review elevated access sign-offs and track auto-raised procurement, asset recovery, and security tickets.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <UserCheck className="h-4 w-4 text-neutral-500" />
          <label htmlFor="hitl-reviewer" className="text-xs font-medium text-neutral-600">
            Reviewer:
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

      {/* Pending Access Approvals */}
      <section className="space-y-4">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-neutral-500">
          Pending Access Sign-Off ({pending.length})
        </h3>

        {pending.length === 0 ? (
          <div className="rounded-xl border border-dashed border-neutral-300 bg-white p-8 text-center">
            <ShieldCheck className="mx-auto mb-2.5 h-7 w-7 text-neutral-400" />
            <p className="text-sm font-medium text-neutral-900">No elevated approvals waiting</p>
            <p className="mt-1 text-xs text-neutral-500">
              Run <span className="font-mono text-neutral-800">HR-001</span> or{' '}
              <span className="font-mono text-neutral-800">HR-008</span> in HR Copilot to trigger an elevated gate.
            </p>
            <button
              type="button"
              onClick={onGoCopilot}
              className="mt-4 rounded-lg bg-neutral-900 px-4 py-2 text-xs font-semibold text-white hover:bg-neutral-800"
            >
              Open HR Copilot
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            {pending.map((t) => (
              <div key={t.request_id} className="flex flex-col justify-between rounded-xl border border-neutral-200 bg-white p-6">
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

      {/* Raised HR / IT / Security Tickets */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-neutral-500">
            <Ticket className="h-4 w-4 text-neutral-500" />
            HR &amp; IT Tickets ({hrTickets.filter((t) => t.status === 'OPEN').length} Open / {hrTickets.length} Total)
          </h3>
          <button
            type="button"
            onClick={() => setShowNewTicket((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 bg-white px-3 py-1.5 text-xs font-medium text-neutral-800 hover:bg-neutral-50"
          >
            <Plus className="h-3.5 w-3.5" />
            {showNewTicket ? 'Close' : 'Raise Ticket'}
          </button>
        </div>

        {showNewTicket && (
          <form onSubmit={(e) => void handleRaiseTicket(e)} className="grid grid-cols-1 gap-3 rounded-xl border border-neutral-200 bg-white p-5 md:grid-cols-12">
            <div className="md:col-span-3">
              <label htmlFor="tkt-emp" className="mb-1 block text-[11px] font-medium text-neutral-600">Employee</label>
              <select
                id="tkt-emp"
                value={newEmpId}
                onChange={(e) => setNewEmpId(e.target.value)}
                className="w-full rounded-lg border border-neutral-200 bg-white px-2.5 py-2 text-xs text-neutral-800"
              >
                {employees.map((emp) => (
                  <option key={emp.emp_id} value={emp.emp_id}>
                    {emp.emp_id} · {emp.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="md:col-span-2">
              <label htmlFor="tkt-cat" className="mb-1 block text-[11px] font-medium text-neutral-600">Category</label>
              <select
                id="tkt-cat"
                value={newCat}
                onChange={(e) => setNewCat(e.target.value as TicketRecord['category'])}
                className="w-full rounded-lg border border-neutral-200 bg-white px-2.5 py-2 text-xs text-neutral-800"
              >
                <option value="IT_SUPPORT">IT Support</option>
                <option value="PROCUREMENT">Procurement</option>
                <option value="ASSET_RECOVERY">Asset Recovery</option>
                <option value="HR_OPS">HR Ops</option>
                <option value="SECURITY_ALERT">Security Alert</option>
              </select>
            </div>
            <div className="md:col-span-2">
              <label htmlFor="tkt-prio" className="mb-1 block text-[11px] font-medium text-neutral-600">Priority</label>
              <select
                id="tkt-prio"
                value={newPriority}
                onChange={(e) => setNewPriority(e.target.value as TicketRecord['priority'])}
                className="w-full rounded-lg border border-neutral-200 bg-white px-2.5 py-2 text-xs text-neutral-800"
              >
                <option value="LOW">LOW</option>
                <option value="MEDIUM">MEDIUM</option>
                <option value="HIGH">HIGH</option>
                <option value="URGENT">URGENT</option>
              </select>
            </div>
            <div className="md:col-span-3">
              <label htmlFor="tkt-title" className="mb-1 block text-[11px] font-medium text-neutral-600">Summary</label>
              <input
                id="tkt-title"
                type="text"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="e.g. Issue replacement YubiKey"
                className="w-full rounded-lg border border-neutral-200 bg-white px-3 py-2 text-xs text-neutral-900 focus:border-neutral-900 focus:outline-none"
              />
            </div>
            <div className="flex items-end md:col-span-2">
              <button
                type="submit"
                disabled={busyId === 'NEW_TICKET' || !newTitle.trim()}
                className="w-full rounded-lg bg-neutral-900 px-3 py-2 text-xs font-semibold text-white hover:bg-neutral-800 disabled:opacity-50"
              >
                Submit Ticket
              </button>
            </div>
          </form>
        )}

        <div className="overflow-x-auto rounded-xl border border-neutral-200 bg-white">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-neutral-200 bg-neutral-50 text-neutral-500">
              <tr>
                <th className="px-4 py-3 font-medium">Ticket</th>
                <th className="px-4 py-3 font-medium">Category</th>
                <th className="px-4 py-3 font-medium">Summary</th>
                <th className="px-4 py-3 font-medium">Assignee</th>
                <th className="px-4 py-3 font-medium">Priority</th>
                <th className="px-4 py-3 font-medium">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100">
              {hrTickets.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-neutral-400">
                    No tickets raised yet. Offboarding asset recovery, out-of-stock laptops, and critical blocks raise tickets automatically.
                  </td>
                </tr>
              ) : (
                hrTickets.map((t) => (
                  <tr key={t.ticket_id}>
                    <td className="px-4 py-3.5 font-mono font-medium text-neutral-900">
                      {t.ticket_id}
                      <div className="text-[11px] font-normal text-neutral-400">{t.emp_id}</div>
                    </td>
                    <td className="px-4 py-3.5 font-mono text-[11px] text-neutral-700">{t.category}</td>
                    <td className="px-4 py-3.5 text-neutral-800">{t.title}</td>
                    <td className="px-4 py-3.5 text-neutral-600">{t.assignee}</td>
                    <td className="px-4 py-3.5">
                      <span
                        className={`rounded-md border px-2 py-0.5 text-[11px] font-medium ${
                          t.priority === 'URGENT'
                            ? 'border-red-200 bg-red-50 text-red-800'
                            : t.priority === 'HIGH'
                              ? 'border-amber-300 bg-amber-50 text-amber-900'
                              : 'border-neutral-200 bg-neutral-50 text-neutral-700'
                        }`}
                      >
                        {t.priority}
                      </span>
                    </td>
                    <td className="px-4 py-3.5">
                      {t.status === 'OPEN' ? (
                        <button
                          type="button"
                          disabled={busyId === t.ticket_id}
                          onClick={() => void handleResolveTicket(t.ticket_id)}
                          className="rounded-md border border-neutral-300 bg-white px-2.5 py-1 text-[11px] font-medium text-neutral-800 hover:bg-neutral-50 disabled:opacity-50"
                        >
                          Mark Resolved
                        </button>
                      ) : (
                        <span className="rounded-md border border-neutral-200 bg-neutral-100 px-2 py-0.5 text-[11px] text-neutral-600">
                          Resolved
                        </span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {resolved.length > 0 && (
        <section className="space-y-3">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-neutral-500">
            Resolved Approvals ({resolved.length})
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
