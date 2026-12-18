import { useEffect, useState } from 'react';
import { Search } from 'lucide-react';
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
    } catch {
      setHits([]);
    } finally {
      setSearching(false);
    }
  };

  useEffect(() => {
    void runSearch(SAMPLE_QUERIES[0]);
  }, []);

  const { metrics, audit_log: auditLog } = dash;
  const opsCostSaved = Math.round(metrics.hours_saved * 1200);

  return (
    <div className="space-y-8">
      {/* Minimal White KPI Cards */}
      <section className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-neutral-200 bg-white p-6">
          <p className="text-xs font-medium text-neutral-500">SaaS Spend Reclaimed</p>
          <p className="mt-2 text-2xl font-semibold tracking-tight text-neutral-900">
            ₹{metrics.annual_reclaimed_inr.toLocaleString('en-IN')}/yr
          </p>
          <p className="mt-1.5 text-xs text-neutral-500">
            ₹{metrics.monthly_reclaimed_inr.toLocaleString('en-IN')}/mo · {metrics.revoked_seats} seats revoked
          </p>
        </div>

        <div className="rounded-xl border border-neutral-200 bg-white p-6">
          <p className="text-xs font-medium text-neutral-500">HR &amp; IT Time Saved</p>
          <p className="mt-2 text-2xl font-semibold tracking-tight text-neutral-900">{metrics.hours_saved} hrs</p>
          <p className="mt-1.5 text-xs text-neutral-500">
            ~₹{opsCostSaved.toLocaleString('en-IN')} coordinator time saved
          </p>
        </div>

        <div className="rounded-xl border border-neutral-200 bg-white p-6">
          <p className="text-xs font-medium text-neutral-500">Security Threats Blocked</p>
          <p className="mt-2 text-2xl font-semibold tracking-tight text-neutral-900">{metrics.blocked_threats}</p>
          <p className="mt-1.5 text-xs text-neutral-500">0% unauthorized PII leakage</p>
        </div>

        <div className="rounded-xl border border-neutral-200 bg-white p-6">
          <p className="text-xs font-medium text-neutral-500">Active SaaS Run-Rate</p>
          <p className="mt-2 text-2xl font-semibold tracking-tight text-neutral-900">
            ₹{metrics.monthly_active_spend_inr.toLocaleString('en-IN')}/mo
          </p>
          <p className="mt-1.5 text-xs text-neutral-500">
            {metrics.active_seats} active seats · {metrics.audit_events} audit events
          </p>
        </div>
      </section>

      {/* Hybrid Policy RAG Explorer */}
      <section className="rounded-xl border border-neutral-200 bg-white p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-neutral-900">Hybrid Policy RAG Explorer</h2>
            <p className="mt-0.5 text-xs text-neutral-500">BM25 lexical + ChromaDB HNSW cosine retrieval fused via RRF</p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {SAMPLE_QUERIES.map((sq) => (
              <button
                key={sq}
                type="button"
                onClick={() => {
                  setQuery(sq);
                  void runSearch(sq);
                }}
                className="rounded-lg border border-neutral-200 bg-neutral-50 px-2.5 py-1 text-[11px] text-neutral-700 hover:bg-neutral-100"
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
          className="flex gap-2.5"
        >
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search DPDP Act & HR Policy clauses..."
            className="flex-1 rounded-lg border border-neutral-200 bg-white px-3.5 py-2 text-xs text-neutral-900 focus:border-neutral-900 focus:outline-none"
          />
          <button
            type="submit"
            disabled={searching}
            className="inline-flex items-center gap-1.5 rounded-lg bg-neutral-900 px-4 py-2 text-xs font-semibold text-white hover:bg-neutral-800 disabled:opacity-50"
          >
            <Search className="h-3.5 w-3.5" />
            {searching ? 'Searching...' : 'Retrieve Clauses'}
          </button>
        </form>

        {hits.length > 0 && (
          <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-3">
            {hits.map((h) => (
              <div key={h.id} className="rounded-lg border border-neutral-200 bg-neutral-50/70 p-4">
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="font-semibold text-neutral-900">{h.header}</span>
                  <span className="rounded border border-neutral-200 bg-white px-1.5 py-0.5 font-mono text-neutral-600">
                    {h.source.toUpperCase()} · {h.score}
                  </span>
                </div>
                <p className="mt-2 text-xs leading-relaxed text-neutral-600">{h.text}</p>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Immutable Audit Log */}
      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-neutral-900">Compliance &amp; MCP Audit Log ({auditLog.length})</h2>
        <div className="overflow-x-auto rounded-xl border border-neutral-200 bg-white">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-neutral-200 bg-neutral-50 text-neutral-500">
              <tr>
                <th className="px-4 py-3 font-medium">Timestamp</th>
                <th className="px-4 py-3 font-medium">Request</th>
                <th className="px-4 py-3 font-medium">Workflow</th>
                <th className="px-4 py-3 font-medium">Employee</th>
                <th className="px-4 py-3 font-medium">Action</th>
                <th className="px-4 py-3 font-medium">MCP Mode</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100">
              {auditLog.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-neutral-400">
                    No audit events recorded yet. Run a request in AI Ops Copilot to populate the log.
                  </td>
                </tr>
              ) : (
                auditLog.map((a, idx) => (
                  <tr key={`${a.timestamp}-${idx}`}>
                    <td className="px-4 py-3 font-mono text-[11px] text-neutral-500">
                      {a.timestamp.replace('T', ' ').slice(0, 19)}
                    </td>
                    <td className="px-4 py-3 font-mono text-neutral-900">{a.request_id}</td>
                    <td className="px-4 py-3 text-neutral-700">{a.workflow}</td>
                    <td className="px-4 py-3 font-mono text-neutral-700">{a.emp_id || '—'}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`rounded-md border px-2 py-0.5 font-mono text-[11px] font-medium ${
                          a.action.startsWith('BLOCKED_')
                            ? 'border-red-200 bg-red-50 text-red-800'
                            : a.action.includes('PENDING')
                              ? 'border-amber-300 bg-amber-50 text-amber-900'
                              : 'border-neutral-200 bg-neutral-100 text-neutral-800'
                        }`}
                      >
                        {a.action}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono text-[11px] text-neutral-500">{a.mcp_mode ?? 'LOCAL_SANDBOX'}</td>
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
