import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Bot,
  Database,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  TrendingUp,
  Users,
} from 'lucide-react';
import { api } from './api';
import { CopilotView } from './components/CopilotView';
import { HitlQueueView } from './components/HitlQueueView';
import { RbacDirectoryView } from './components/RbacDirectoryView';
import { RoiAuditView } from './components/RoiAuditView';
import type { DashboardData } from './types';

type TabKey = 'copilot' | 'hitl' | 'rbac' | 'roi';

export default function App() {
  const [tab, setTab] = useState<TabKey>('copilot');
  const [dash, setDash] = useState<DashboardData | null>(null);
  const [apiOnline, setApiOnline] = useState(false);
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const data = await api.dashboard();
      setDash(data);
      setApiOnline(true);
    } catch {
      setApiOnline(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const handleReset = async () => {
    setBusy(true);
    try {
      await api.reset();
      await refresh();
    } finally {
      setBusy(false);
    }
  };

  const handleModeToggle = async () => {
    if (!dash) return;
    const next = dash.mcp_mode === 'LIVE_MCP_SHEETS' ? 'sandbox' : 'live';
    await api.setMode(next);
    await refresh();
  };

  const navItems: Array<{ key: TabKey; label: string; icon: typeof Bot; badge?: number }> = [
    { key: 'copilot', label: 'AI Ops Copilot', icon: Bot },
    { key: 'hitl', label: 'HITL Approvals', icon: ShieldAlert, badge: dash?.metrics.pending_hitl ?? 0 },
    { key: 'rbac', label: 'RBAC & Directory', icon: Users },
    { key: 'roi', label: 'ROI & Audit', icon: TrendingUp },
  ];

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-slate-950/90 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600/20 text-indigo-400 ring-1 ring-indigo-500/40">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-base font-semibold tracking-tight">PrivAssist</span>
                <span className="rounded-full bg-indigo-500/15 px-2 py-0.5 text-[11px] font-medium text-indigo-300 ring-1 ring-indigo-500/30">
                  HR Ops &amp; DPDP Desk
                </span>
              </div>
              <p className="text-xs text-slate-400">
                Parallel Fan-Out/Fan-In • Hybrid BM25+HNSW RAG • Fail-Closed Guardrails
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ring-1 ${
                apiOnline
                  ? 'bg-emerald-500/10 text-emerald-300 ring-emerald-500/30'
                  : 'bg-rose-500/10 text-rose-300 ring-rose-500/30'
              }`}
            >
              <Activity className="h-3.5 w-3.5" />
              {apiOnline ? 'API Connected' : 'API Offline'}
            </span>

            <button
              type="button"
              onClick={() => void handleModeToggle()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-300 ring-1 ring-slate-700 hover:bg-slate-800"
              title="Toggle MCP Mode (Live Google Sheets vs Local Sandbox)"
            >
              <Database className="h-3.5 w-3.5 text-indigo-400" />
              MCP: {dash?.mcp_mode ?? 'LOCAL_SANDBOX'}
            </button>

            <button
              type="button"
              disabled={busy}
              onClick={() => void handleReset()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-300 ring-1 ring-slate-700 hover:bg-slate-800 disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${busy ? 'animate-spin' : ''}`} />
              Reset Demo
            </button>
          </div>
        </div>

        <nav className="mx-auto flex max-w-7xl gap-1 overflow-x-auto px-4 pb-2">
          {navItems.map(({ key, label, icon: Icon, badge }) => {
            const active = tab === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setTab(key)}
                className={`inline-flex items-center gap-2 rounded-lg px-3 py-1.5 text-sm font-medium transition ${
                  active
                    ? 'bg-indigo-600 text-white shadow-sm shadow-indigo-600/30'
                    : 'text-slate-400 hover:bg-slate-900 hover:text-slate-200'
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{label}</span>
                {badge !== undefined && badge > 0 && (
                  <span className="rounded-full bg-amber-500/20 px-1.5 py-0.5 text-[11px] font-semibold text-amber-300">
                    {badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </header>

      <main className="mx-auto w-full max-w-7xl flex-1 p-4 md:p-6">
        {tab === 'copilot' ? (
          <CopilotView
            employees={dash?.employees ?? []}
            onCompleted={refresh}
            onGoHitl={() => setTab('hitl')}
          />
        ) : tab === 'hitl' ? (
          <HitlQueueView
            tickets={dash?.hitl_queue ?? []}
            onUpdated={refresh}
            onGoCopilot={() => setTab('copilot')}
          />
        ) : tab === 'rbac' ? (
          <RbacDirectoryView
            employees={dash?.employees ?? []}
            licenses={dash?.saas_licenses ?? []}
            assets={dash?.it_assets ?? []}
          />
        ) : dash ? (
          <RoiAuditView dash={dash} />
        ) : (
          <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6 text-sm text-slate-400">
            Start FastAPI (`uvicorn api:app --reload`) to load live ROI &amp; Audit data.
          </div>
        )}
      </main>
    </div>
  );
}

