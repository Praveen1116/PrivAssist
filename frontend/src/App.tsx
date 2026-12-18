import { useCallback, useEffect, useState } from 'react';
import { Bot, Database, RefreshCw, ShieldAlert, ShieldCheck, TrendingUp, Users } from 'lucide-react';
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
  const [resetKey, setResetKey] = useState(0);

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
      setResetKey((k) => k + 1);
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
    <div className="min-h-screen bg-[#FAFAFA] text-neutral-900 flex flex-col">
      <header className="sticky top-0 z-30 border-b border-neutral-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-6 pt-4 pb-3">
          <div className="flex items-center gap-3.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-neutral-900 text-white">
              <ShieldCheck className="h-4 w-4" />
            </div>
            <div>
              <div className="flex items-center gap-2.5">
                <span className="text-base font-semibold tracking-tight text-neutral-900">PrivAssist</span>
                <span className="rounded-md border border-neutral-200 bg-neutral-50 px-2 py-0.5 text-[11px] font-medium text-neutral-600">
                  AceVector HR &amp; DPDP Desk
                </span>
              </div>
              <p className="mt-0.5 text-xs text-neutral-500">
                Parallel Fan-Out/Fan-In · Hybrid BM25+HNSW RAG · Fail-Closed RBAC
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <span className="inline-flex items-center gap-2 rounded-lg border border-neutral-200 bg-white px-3 py-1.5 text-xs font-medium text-neutral-700">
              <span className={`h-2 w-2 rounded-full ${apiOnline ? 'bg-neutral-900' : 'bg-red-600'}`} />
              {apiOnline ? 'API Connected' : 'API Offline'}
            </span>

            <button
              type="button"
              onClick={() => void handleModeToggle()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 bg-white px-3 py-1.5 text-xs font-medium text-neutral-700 transition hover:bg-neutral-50"
              title="Toggle MCP Mode (Live Google Sheets vs Local Sandbox)"
            >
              <Database className="h-3.5 w-3.5 text-neutral-500" />
              MCP: {dash?.mcp_mode ?? 'LOCAL_SANDBOX'}
            </button>

            <button
              type="button"
              disabled={busy}
              onClick={() => void handleReset()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 bg-white px-3 py-1.5 text-xs font-medium text-neutral-700 transition hover:bg-neutral-50 disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 text-neutral-500 ${busy ? 'animate-spin' : ''}`} />
              Reset Demo
            </button>
          </div>
        </div>

        <nav className="mx-auto flex max-w-6xl gap-6 overflow-x-auto px-6">
          {navItems.map(({ key, label, icon: Icon, badge }) => {
            const active = tab === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setTab(key)}
                className={`inline-flex items-center gap-2 border-b-2 py-3 text-sm font-medium transition ${
                  active
                    ? 'border-neutral-900 text-neutral-900'
                    : 'border-transparent text-neutral-500 hover:text-neutral-900'
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{label}</span>
                {badge !== undefined && badge > 0 && (
                  <span className="rounded-full bg-neutral-900 px-2 py-0.5 text-[11px] font-medium text-white">
                    {badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-6 py-8">
        {tab === 'copilot' ? (
          <CopilotView
            employees={dash?.employees ?? []}
            apiOnline={apiOnline}
            resetKey={resetKey}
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
          <div className="rounded-xl border border-neutral-200 bg-white p-8 text-sm text-neutral-500">
            Start FastAPI (<code className="font-mono text-neutral-800">uvicorn api:app --reload</code>) to load live ROI &amp; Audit data.
          </div>
        )}
      </main>
    </div>
  );
}
