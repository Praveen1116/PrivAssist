import { useState } from 'react';
import { BookOpen, Clock, IndianRupee, Search, ShieldAlert, TrendingUp } from 'lucide-react';
import { api } from '../api';
import type { DashboardData, PolicyHit } from '../types';

interface RoiAuditViewProps {
  dash: DashboardData;
}

const SAMPLE_QUERIES = [
  'maker checker invoice_create invoice_approve',
  'offboarding revoke SaaS license cost reclamation',
  '8 years payroll PF TDS statutory retention',
  'cross-employee peer PAN Aadhaar salary isolation',
];

export function RoiAuditView({ dash }: RoiAuditViewProps) {
  const [query, setQuery] = useState(SAMPLE_QUERIES[0]);
  const [hits, setHits] = useState<PolicyHit[]>([]);
  const [searching, setSearching] = useState(false);

  const runSearch = async (q: string) => {
    if (q.trim().length < 2) return;
    setSearching(true);
    try {
      setHits(await api.policySearch(q, 3));
    } finally {
      setSearching(false);
    }
  };

  const { metrics, audit_log: auditLog } = dash;
  const opsCostSaved = Math.round(metrics.hours_saved * 1200);

  return (
    <div className="space-y-6">
      {/* Executive ROI KPIs */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4">
          <div className="flex items-center justify-between text-xs text-emerald-300">
            <span>SaaS Spend Reclaimed</span>
            <IndianRupee className="h-4 w-4" />
          </div>
          <p className="mt-2 text-2xl font-bold text-white">
            ₹{metrics.annual_reclaimed_inr.toLocaleString('en-IN')}/yr
          </p>
          <p className="mt-1 text-xs text-emerald-200/80">
            ₹{metrics.monthly_reclaimed_inr.toLocaleString('en-IN')}/mo across {metrics.revoked_seats} revoked seats
          </p>
        </div>

        <div className="rounded-2xl border border-indigo-500/30 bg-indigo-500/10 p-4">
          <div className="flex items-center justify-between text-xs text-indigo-300">
            <span>HR &amp; IT Time Saved</span>
            <Clock className="h-4 w-4" />
          </div>
          <p className="mt-2 text-2xl font-bold text-white">{metrics.hours_saved} hrs</p>
          <p className="mt-1 text-xs text-indigo-200/80">
            ~₹{opsCostSaved.toLocaleString('en-IN')} coordinator time saved
          </p>
        </div>

        <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-4">
          <div className="flex items-center justify-between text-xs text-rose-300">
            <span>Security Threats Blocked</span>
            <ShieldAlert className="h-4 w-4" />
          </div>
          <p className="mt-2 text-2xl font-bold text-white">{metrics.blocked_threats}</p>
          <p className="mt-1 text-xs text-rose-200/80">0% unauthorized PII leakage</p>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Active SaaS Run-Rate</span>
            <TrendingUp className="h-4 w-4 text-indigo-400" />
          </div>
          <p className="mt-2 text-2xl font-bold text-white">
            ₹{metrics.monthly_active_spend_inr.toLocaleString('en-IN')}/mo
          </p>
          <p className="mt-1 text-xs text-slate-400">
            {metrics.active_seats} active seats · {metrics.audit_events} audit events
          </p>
        </div>
      </section>

      {/* Hybrid Policy RAG Explorer */}
      <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-100">
            <BookOpen className="h-4 w-4 text-indigo-400" />
            Hybrid Policy RAG Explorer (BM25 Lexical + ChromaDB HNSW Cosine via RRF)
          </h2>
          <div className="flex flex-wrap gap-1.5">
            {SAMPLE_QUERIES.map((sq) => (
              <button
                key={sq}
                type="button"
                onClick={() => {
                  setQuery(sq);
                  void runSearch(sq);
                }}
                className="rounded-lg bg-slate-950 px-2 py-1 text-[11px] text-slate-300 ring-1 ring-slate-800 hover:bg-slate-800"
              >
                {sq.slice(0, 26)}...
              </button>
            ))}
          </div>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void runSearch(query);
          }}
          className="flex gap-2"
        >
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search DPDP Act & HR Policy clauses..."
            className="flex-1 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-100 focus:border-indigo-500 focus:outline-none"
          />
          <button
            type="submit"
            disabled={searching}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
          >
            <Search className="h-3.5 w-3.5" />
            {searching ? 'Searching...' : 'Retrieve Clauses'}
          </button>
        </form>

        {hits.length > 0 && (
          <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-3">
            {hits.map((h) => (
              <div key={h.id} className="rounded-xl border border-slate-800 bg-slate-950/80 p-3">
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="font-semibold text-indigo-300">{h.header}</span>
                  <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-slate-300">
                    {h.source.toUpperCase()} · {h.score}
                  </span>
                </div>
                <p className="mt-1.5 text-xs text-slate-400">{h.text}</p>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Immutable Audit Log */}
      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-slate-100">
          Immutable Compliance &amp; MCP Audit Log ({auditLog.length})
        </h2>
        <div className="overflow-x-auto rounded-2xl border border-slate-800 bg-slate-900/60">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-800 bg-slate-950/70 text-slate-400">
              <tr>
                <th className="px-4 py-2.5">Timestamp</th>
                <th className="px-4 py-2.5">Request</th>
                <th className="px-4 py-2.5">Workflow</th>
                <th className="px-4 py-2.5">Employee</th>
                <th className="px-4 py-2.5">Action</th>
                <th className="px-4 py-2.5">MCP Mode</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              {auditLog.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-6 text-center text-slate-500">
                    No audit events recorded yet. Execute a workflow in AI Ops Copilot to populate the audit trail.
                  </td>
                </tr>
              ) : (
                auditLog.map((a, idx) => (
                  <tr key={`${a.timestamp}-${idx}`}>
                    <td className="px-4 py-2 font-mono text-[11px] text-slate-400">
                      {a.timestamp.replace('T', ' ').slice(0, 19)}
                    </td>
                    <td className="px-4 py-2 font-mono text-slate-200">{a.request_id}</td>
                    <td className="px-4 py-2 text-slate-300">{a.workflow}</td>
                    <td className="px-4 py-2 font-mono text-slate-300">{a.emp_id || '—'}</td>
                    <td className="px-4 py-2">
                      <span
                        className={`rounded-md px-2 py-0.5 font-mono text-[11px] font-semibold ${
                          a.action.startsWith('BLOCKED_')
                            ? 'bg-rose-500/15 text-rose-300'
                            : a.action.includes('PENDING')
                              ? 'bg-amber-500/15 text-amber-300'
                              : 'bg-emerald-500/15 text-emerald-300'
                        }`}
                      >
                        {a.action}
                      </span>
                    </td>
                    <td className="px-4 py-2 font-mono text-[11px] text-indigo-300">{a.mcp_mode ?? 'LOCAL_SANDBOX'}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

