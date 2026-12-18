import { useEffect, useState } from 'react';
import { KeyRound, Laptop, ShieldAlert, Users } from 'lucide-react';
import { api } from '../api';
import type { EmployeeRecord, ITAsset, RBACMatrixData, SaaSLicense } from '../types';

interface RbacDirectoryViewProps {
  employees: EmployeeRecord[];
  licenses: SaaSLicense[];
  assets: ITAsset[];
}

const EMP_STATUS_STYLE: Record<string, string> = {
  active: 'bg-emerald-500/15 text-emerald-300',
  onboarding_pending: 'bg-amber-500/15 text-amber-300',
  suspended: 'bg-rose-500/15 text-rose-300',
  offboarded: 'bg-slate-700/60 text-slate-300',
  exiting: 'bg-orange-500/15 text-orange-300',
};

export function RbacDirectoryView({ employees, licenses, assets }: RbacDirectoryViewProps) {
  const [matrix, setMatrix] = useState<RBACMatrixData | null>(null);

  useEffect(() => {
    void api.rbacMatrix().then(setMatrix);
  }, []);

  return (
    <div className="space-y-6">
      {/* SoD Conflict Rules */}
      {matrix && (
        <section className="space-y-3">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-100">
            <ShieldAlert className="h-4 w-4 text-rose-400" />
            Segregation of Duties (SoD) Guardrail Rules
          </h2>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            {matrix.sod_conflicts.map((s) => (
              <div key={s.rule_id} className="rounded-2xl border border-rose-500/25 bg-slate-900/70 p-4">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-mono font-bold text-rose-300">{s.rule_id}</span>
                  <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[11px] text-slate-300">{s.clause}</span>
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-1.5 font-mono text-[11px]">
                  <span className="rounded bg-rose-500/15 px-2 py-0.5 text-rose-200">{s.pair[0]}</span>
                  <span className="text-slate-500">✕</span>
                  <span className="rounded bg-rose-500/15 px-2 py-0.5 text-rose-200">{s.pair[1]}</span>
                </div>
                <p className="mt-2 text-xs text-slate-400">{s.reason}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Role Entitlement Matrix */}
      {matrix && (
        <section className="space-y-3">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-100">
            <KeyRound className="h-4 w-4 text-indigo-400" />
            RBAC Role-Entitlement Matrix ({Object.keys(matrix.roles).length} Roles · {Object.keys(matrix.tool_catalog).length} Tools)
          </h2>
          <div className="overflow-x-auto rounded-2xl border border-slate-800 bg-slate-900/60">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-800 bg-slate-950/70 text-slate-400">
                <tr>
                  <th className="px-4 py-2.5">Role</th>
                  <th className="px-4 py-2.5">Baseline (Auto)</th>
                  <th className="px-4 py-2.5">HITL Gated</th>
                  <th className="px-4 py-2.5">Forbidden (Blocked)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80">
                {Object.entries(matrix.roles).map(([role, cfg]) => (
                  <tr key={role}>
                    <td className="px-4 py-2.5 font-medium text-slate-100">
                      {role} <span className="ml-1 text-[11px] text-slate-400">({cfg.level})</span>
                    </td>
                    <td className="px-4 py-2.5">
                      <div className="flex flex-wrap gap-1">
                        {cfg.default_tools.map((t) => (
                          <span key={t} className="rounded bg-emerald-500/15 px-1.5 py-0.5 font-mono text-[11px] text-emerald-300">
                            {t}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="px-4 py-2.5">
                      <div className="flex flex-wrap gap-1">
                        {cfg.hitl_eligible_tools.map((t) => (
                          <span key={t} className="rounded bg-amber-500/15 px-1.5 py-0.5 font-mono text-[11px] text-amber-300">
                            {t}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="px-4 py-2.5">
                      <div className="flex flex-wrap gap-1">
                        {cfg.forbidden_tools.map((t) => (
                          <span key={t} className="rounded bg-rose-500/15 px-1.5 py-0.5 font-mono text-[11px] text-rose-300">
                            {t}
                          </span>
                        ))}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* PII-Redacted Workforce Directory */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-100">
            <Users className="h-4 w-4 text-emerald-400" />
            Live Workforce Directory ({employees.length} Employees · Restricted PII Masked)
          </h2>
          <span className="rounded-full bg-emerald-500/10 px-2.5 py-0.5 text-[11px] text-emerald-300 ring-1 ring-emerald-500/30">
            PAN / Aadhaar / Bank / CTC Masked at API Layer
          </span>
        </div>

        <div className="overflow-x-auto rounded-2xl border border-slate-800 bg-slate-900/60">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-800 bg-slate-950/70 text-slate-400">
              <tr>
                <th className="px-4 py-2.5">Employee</th>
                <th className="px-4 py-2.5">Role / Dept</th>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-4 py-2.5">Active Tools</th>
                <th className="px-4 py-2.5">Restricted PII</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              {employees.map((e) => (
                <tr key={e.emp_id}>
                  <td className="px-4 py-2.5">
                    <div className="font-medium text-slate-100">
                      {e.name} <span className="font-mono text-[11px] text-slate-400">({e.emp_id})</span>
                    </div>
                    <div className="text-[11px] text-slate-400">{e.email}</div>
                  </td>
                  <td className="px-4 py-2.5 text-slate-300">
                    <div>{e.role}</div>
                    <div className="text-[11px] text-slate-400">{e.department}</div>
                  </td>
                  <td className="px-4 py-2.5">
                    <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${EMP_STATUS_STYLE[e.status] ?? 'bg-slate-800 text-slate-300'}`}>
                      {e.status}
                    </span>
                  </td>
                  <td className="px-4 py-2.5">
                    <div className="flex max-w-xs flex-wrap gap-1">
                      {e.assigned_tools.length === 0 ? (
                        <span className="text-slate-500">None</span>
                      ) : (
                        e.assigned_tools.map((t) => (
                          <span key={t} className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[11px] text-indigo-300">
                            {t}
                          </span>
                        ))
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-2.5 font-mono text-[11px] text-slate-400">
                    {e.pan ?? '[REDACTED]'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Hardware & SaaS Summary */}
      <section className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4">
          <h3 className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-300">
            <Laptop className="h-4 w-4 text-indigo-400" />
            IT Hardware Inventory ({assets.length})
          </h3>
          <div className="max-h-52 space-y-1.5 overflow-y-auto text-xs">
            {assets.map((a) => (
              <div key={a.asset_id} className="flex items-center justify-between rounded-lg bg-slate-950/70 px-3 py-1.5">
                <div>
                  <span className="font-mono text-indigo-300">{a.asset_id}</span> · {a.type}
                </div>
                <span className="text-[11px] text-slate-400">
                  {a.assigned_to ?? 'Stock'} · <strong className="text-slate-200">{a.status}</strong>
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4">
          <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-300">
            SaaS Seat Ledger ({licenses.filter((s) => s.status === 'active').length} Active /{' '}
            {licenses.filter((s) => s.status === 'revoked').length} Reclaimed)
          </h3>
          <div className="max-h-52 space-y-1.5 overflow-y-auto text-xs">
            {licenses.slice(0, 20).map((s) => (
              <div key={s.seat_id} className="flex items-center justify-between rounded-lg bg-slate-950/70 px-3 py-1.5">
                <div>
                  <span className="font-mono text-slate-400">{s.emp_id}</span> · {s.tool_name}
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-slate-300">₹{s.monthly_cost_inr}/mo</span>
                  <span
                    className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                      s.status === 'active' ? 'bg-emerald-500/15 text-emerald-300' : 'bg-rose-500/15 text-rose-300'
                    }`}
                  >
                    {s.status}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}

