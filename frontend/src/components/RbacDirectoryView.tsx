import { useEffect, useState } from 'react';
import { api } from '../api';
import type { EmployeeRecord, ITAsset, RBACMatrixData, SaaSLicense } from '../types';

interface RbacDirectoryViewProps {
  employees: EmployeeRecord[];
  licenses: SaaSLicense[];
  assets: ITAsset[];
}

export function RbacDirectoryView({ employees, licenses, assets }: RbacDirectoryViewProps) {
  const [matrix, setMatrix] = useState<RBACMatrixData | null>(null);

  useEffect(() => {
    void api.rbacMatrix().then(setMatrix).catch(() => {});
  }, []);

  return (
    <div className="space-y-8">
      {/* SoD Conflict Rules */}
      {matrix && (
        <section className="space-y-3">
          <h2 className="text-sm font-semibold text-neutral-900">Segregation of Duties (SoD) Rules</h2>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {matrix.sod_conflicts.map((s) => (
              <div key={s.rule_id} className="rounded-xl border border-neutral-200 bg-white p-5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-mono font-semibold text-neutral-900">{s.rule_id}</span>
                  <span className="rounded border border-neutral-200 bg-neutral-50 px-2 py-0.5 text-[11px] text-neutral-600">
                    {s.clause}
                  </span>
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-1.5 font-mono text-[11px]">
                  <span className="rounded border border-red-200 bg-red-50 px-2 py-0.5 text-red-800">{s.pair[0]}</span>
                  <span className="text-neutral-400">×</span>
                  <span className="rounded border border-red-200 bg-red-50 px-2 py-0.5 text-red-800">{s.pair[1]}</span>
                </div>
                <p className="mt-2.5 text-xs leading-relaxed text-neutral-500">{s.reason}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Role Entitlement Matrix */}
      {matrix && (
        <section className="space-y-3">
          <h2 className="text-sm font-semibold text-neutral-900">
            Role-Entitlement Matrix ({Object.keys(matrix.roles).length} Roles · {Object.keys(matrix.tool_catalog).length} Tools)
          </h2>
          <div className="overflow-x-auto rounded-xl border border-neutral-200 bg-white">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-neutral-200 bg-neutral-50 text-neutral-500">
                <tr>
                  <th className="px-4 py-3 font-medium">Role</th>
                  <th className="px-4 py-3 font-medium">Baseline (Auto)</th>
                  <th className="px-4 py-3 font-medium">HITL Gated</th>
                  <th className="px-4 py-3 font-medium">Forbidden</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100">
                {Object.entries(matrix.roles).map(([role, cfg]) => (
                  <tr key={role}>
                    <td className="px-4 py-3.5 font-medium text-neutral-900">
                      {role} <span className="ml-1 text-[11px] font-normal text-neutral-400">({cfg.level})</span>
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="flex flex-wrap gap-1.5">
                        {cfg.default_tools.map((t) => (
                          <span key={t} className="rounded border border-neutral-200 bg-neutral-100 px-2 py-0.5 font-mono text-[11px] text-neutral-800">
                            {t}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="flex flex-wrap gap-1.5">
                        {cfg.hitl_eligible_tools.map((t) => (
                          <span key={t} className="rounded border border-amber-300 bg-amber-50 px-2 py-0.5 font-mono text-[11px] text-amber-900">
                            {t}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="flex flex-wrap gap-1.5">
                        {cfg.forbidden_tools.map((t) => (
                          <span key={t} className="rounded border border-red-200 bg-red-50 px-2 py-0.5 font-mono text-[11px] text-red-800">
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
          <h2 className="text-sm font-semibold text-neutral-900">Workforce Directory ({employees.length} Employees)</h2>
          <span className="rounded-md border border-neutral-200 bg-white px-2.5 py-1 text-[11px] font-medium text-neutral-600">
            PAN / Aadhaar / Bank / CTC Masked at API Layer
          </span>
        </div>

        <div className="overflow-x-auto rounded-xl border border-neutral-200 bg-white">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-neutral-200 bg-neutral-50 text-neutral-500">
              <tr>
                <th className="px-4 py-3 font-medium">Employee</th>
                <th className="px-4 py-3 font-medium">Role / Department</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Active Tools</th>
                <th className="px-4 py-3 font-medium">Restricted PII</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100">
              {employees.map((e) => (
                <tr key={e.emp_id}>
                  <td className="px-4 py-3.5">
                    <div className="font-medium text-neutral-900">
                      {e.name} <span className="font-mono text-[11px] font-normal text-neutral-400">({e.emp_id})</span>
                    </div>
                    <div className="mt-0.5 text-[11px] text-neutral-500">{e.email}</div>
                  </td>
                  <td className="px-4 py-3.5 text-neutral-700">
                    <div>{e.role}</div>
                    <div className="mt-0.5 text-[11px] text-neutral-400">{e.department}</div>
                  </td>
                  <td className="px-4 py-3.5">
                    <span
                      className={`rounded-md border px-2 py-0.5 text-[11px] font-medium ${
                        e.status === 'suspended'
                          ? 'border-red-200 bg-red-50 text-red-800'
                          : e.status === 'onboarding_pending'
                            ? 'border-amber-300 bg-amber-50 text-amber-900'
                            : 'border-neutral-200 bg-neutral-50 text-neutral-700'
                      }`}
                    >
                      {e.status}
                    </span>
                  </td>
                  <td className="px-4 py-3.5">
                    <div className="flex max-w-xs flex-wrap gap-1.5">
                      {e.assigned_tools.length === 0 ? (
                        <span className="text-neutral-400">None</span>
                      ) : (
                        e.assigned_tools.map((t) => (
                          <span key={t} className="rounded border border-neutral-200 bg-neutral-50 px-1.5 py-0.5 font-mono text-[11px] text-neutral-700">
                            {t}
                          </span>
                        ))
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-3.5 font-mono text-[11px] text-neutral-400">
                    {e.pan ?? '[REDACTED]'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Hardware & SaaS Summary */}
      <section className="grid grid-cols-1 gap-6 md:grid-cols-2">
        <div className="rounded-xl border border-neutral-200 bg-white p-6">
          <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-neutral-500">
            IT Hardware Inventory ({assets.length})
          </h3>
          <div className="max-h-56 space-y-2 overflow-y-auto text-xs">
            {assets.map((a) => (
              <div key={a.asset_id} className="flex items-center justify-between rounded-lg border border-neutral-100 bg-neutral-50 px-3 py-2">
                <div>
                  <span className="font-mono font-medium text-neutral-900">{a.asset_id}</span> · {a.type}
                </div>
                <span className="text-[11px] text-neutral-500">
                  {a.assigned_to ?? 'Stock'} · <strong className="text-neutral-800">{a.status}</strong>
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-neutral-200 bg-white p-6">
          <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-neutral-500">
            SaaS Seat Ledger ({licenses.filter((s) => s.status === 'active').length} Active /{' '}
            {licenses.filter((s) => s.status === 'revoked').length} Reclaimed)
          </h3>
          <div className="max-h-56 space-y-2 overflow-y-auto text-xs">
            {licenses.slice(0, 20).map((s) => (
              <div key={s.seat_id} className="flex items-center justify-between rounded-lg border border-neutral-100 bg-neutral-50 px-3 py-2">
                <div>
                  <span className="font-mono text-neutral-500">{s.emp_id}</span> · {s.tool_name}
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-neutral-700">₹{s.monthly_cost_inr}/mo</span>
                  <span
                    className={`rounded border px-1.5 py-0.5 text-[10px] font-medium ${
                      s.status === 'active'
                        ? 'border-neutral-200 bg-white text-neutral-800'
                        : 'border-red-200 bg-red-50 text-red-800'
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
