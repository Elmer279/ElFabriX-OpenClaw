import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  RefreshCw,
  ShieldCheck,
  Wrench,
} from 'lucide-react';
import { DIAGNOSTIC_RECOVERY_STEPS } from '../../data/commandCenterSync';
import type { NavSection } from '../../types';

interface DiagnosticsFixViewProps {
  onNavigate: (section: NavSection) => void;
}

interface RepairItem {
  id: string;
  issue: string;
  actionId: string;
  status: string;
  createdAt: string;
  verified?: boolean;
}

interface DiagnosticProbe {
  name: string;
  source: string;
  status: 'Healthy' | 'Needs Setup' | 'Unavailable';
  detail: string;
}

export function DiagnosticsFixView({ onNavigate }: DiagnosticsFixViewProps) {
  const [probes, setProbes] = useState<DiagnosticProbe[]>([]);
  const [repairs, setRepairs] = useState<RepairItem[]>([]);
  const [counts, setCounts] = useState<{
    pendingApprovals: number;
    repairs: number;
    allowlistCount: number;
    logs: number;
  } | null>(null);
  const [isScanning, setIsScanning] = useState(false);
  const [lastScanned, setLastScanned] = useState<string | null>(null);

  const runReadOnlyChecks = useCallback(async () => {
    setIsScanning(true);
    const results: DiagnosticProbe[] = [];
    try {
      const hRes = await fetch('/api/health');
      results.push({
        name: 'Command Center Backend API',
        source: '/api/health',
        status: hRes.ok ? 'Healthy' : 'Unavailable',
        detail: hRes.ok ? 'Express backend responded normally.' : `HTTP ${hRes.status}`,
      });
    } catch {
      results.push({
        name: 'Command Center Backend API',
        source: '/api/health',
        status: 'Unavailable',
        detail: 'Could not reach backend health endpoint.',
      });
    }

    try {
      const sRes = await fetch('/api/laptop-manager/status');
      if (sRes.ok) {
        const sData = await sRes.json();
        setCounts({
          pendingApprovals: Number(sData.counts?.pendingApprovals ?? 0),
          repairs: Number(sData.counts?.repairs ?? 0),
          allowlistCount: Number(sData.allowlistCount ?? 0),
          logs: Number(sData.counts?.logs ?? 0),
        });
        results.push({
          name: 'ElFabriX Service (Gemini)',
          source: '/api/laptop-manager/status',
          status: sData.geminiConfigured ? 'Healthy' : 'Needs Setup',
          detail: sData.geminiConfigured
            ? 'Server-side GEMINI_API_KEY is configured.'
            : 'GEMINI_API_KEY is missing from server secrets.',
        });
        results.push({
          name: 'Telegram Bot Integration',
          source: '/api/laptop-manager/status',
          status: sData.telegramConfigured ? 'Healthy' : 'Needs Setup',
          detail: sData.telegramConfigured
            ? 'Both TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID are set server-side.'
            : 'Set TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID in server secrets.',
        });
      }
    } catch {
      setCounts(null);
      results.push({
        name: 'Laptop Manager Bridge',
        source: '/api/laptop-manager/status',
        status: 'Unavailable',
        detail: 'Could not reach diagnostic bridge status endpoint.',
      });
    }

    results.push({
      name: 'Local Windows Laptop Agent',
      source: 'local-laptop-agent',
      status: 'Needs Setup',
      detail: 'Run the local Python agent on your Windows laptop for live hardware telemetry and allowlisted repairs.',
    });

    try {
      const rRes = await fetch('/api/laptop-manager/repairs');
      if (rRes.ok) {
        const rData = await rRes.json();
        setRepairs(Array.isArray(rData.repairs) ? rData.repairs.slice(0, 12) : []);
      }
    } catch {
      setRepairs([]);
    }

    setProbes(results);
    setLastScanned(new Date().toLocaleTimeString());
    setIsScanning(false);
  }, []);

  useEffect(() => {
    void runReadOnlyChecks();
  }, [runReadOnlyChecks]);

  return (
    <div className="space-y-4">
      <section className="panel-surface rounded-2xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Wrench className="w-5 h-5 text-cyan-300" />
            <h1 className="text-xl font-bold text-white tracking-tight">Diagnostics, Fix &amp; Recovery</h1>
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-mono bg-cyan-500/15 text-cyan-200 border border-cyan-400/30">
              8-Step Evidence-Based Workflow
            </span>
          </div>
          <p className="text-xs text-slate-400">
            Read-only health checks, root-cause diagnosis, explicit operator approval, allowlisted backend execution, verification, and audit logging.
            {lastScanned ? ` · Last check: ${lastScanned}` : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void runReadOnlyChecks()}
            disabled={isScanning}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-[#0f2148] border border-white/15 text-slate-100 hover:border-cyan-400/50 disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isScanning ? 'animate-spin' : ''}`} />
            <span>Run Read-Only Checks</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('efx-mod-i')}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-cyan-500 text-slate-950 hover:bg-cyan-400"
          >
            <Wrench className="w-3.5 h-3.5" />
            <span>Open AI Laptop Manager</span>
          </button>
        </div>
      </section>

      {/* Summary Counts */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="panel-surface rounded-2xl p-4">
          <p className="text-[11px] font-mono uppercase text-slate-400">Allowlisted Actions</p>
          <p className="text-2xl font-bold text-white tabular-nums mt-1">{counts ? counts.allowlistCount : '—'}</p>
        </div>
        <div className="panel-surface rounded-2xl p-4">
          <p className="text-[11px] font-mono uppercase text-slate-400">Pending Approvals</p>
          <p className="text-2xl font-bold text-amber-300 tabular-nums mt-1">{counts ? counts.pendingApprovals : '—'}</p>
        </div>
        <div className="panel-surface rounded-2xl p-4">
          <p className="text-[11px] font-mono uppercase text-slate-400">Recorded Repairs</p>
          <p className="text-2xl font-bold text-cyan-300 tabular-nums mt-1">{counts ? counts.repairs : '—'}</p>
        </div>
        <div className="panel-surface rounded-2xl p-4">
          <p className="text-[11px] font-mono uppercase text-slate-400">Audit Log Entries</p>
          <p className="text-2xl font-bold text-white tabular-nums mt-1">{counts ? counts.logs : '—'}</p>
        </div>
      </div>

      {/* Live Read-Only Probes */}
      <section className="panel-surface rounded-2xl p-5 space-y-3">
        <h2 className="text-sm font-semibold text-white">Read-Only Diagnostic Checks</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {probes.map((probe) => (
            <div
              key={probe.name}
              className="rounded-xl bg-[#07122a]/80 border border-white/[0.08] p-3.5 flex items-start justify-between gap-3"
            >
              <div className="space-y-1 min-w-0">
                <p className="text-xs font-semibold text-white">{probe.name}</p>
                <p className="text-[11px] text-slate-400">{probe.detail}</p>
                <p className="text-[10px] font-mono text-slate-500">Source: {probe.source}</p>
              </div>
              <span
                className={`px-2 py-0.5 rounded text-[10.5px] font-mono border shrink-0 inline-flex items-center gap-1 ${
                  probe.status === 'Healthy'
                    ? 'bg-emerald-500/15 text-emerald-300 border-emerald-400/30'
                    : probe.status === 'Needs Setup'
                    ? 'bg-amber-500/15 text-amber-200 border-amber-400/30'
                    : 'bg-rose-500/15 text-rose-300 border-rose-400/30'
                }`}
              >
                {probe.status === 'Healthy' ? (
                  <CheckCircle2 className="w-3 h-3" />
                ) : (
                  <AlertTriangle className="w-3 h-3" />
                )}
                {probe.status}
              </span>
            </div>
          ))}
        </div>
      </section>

      {/* 8-Step Sequence */}
      <section className="panel-surface rounded-2xl p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-white">Standard 8-Step Recovery Sequence</h2>
          <span className="inline-flex items-center gap-1.5 text-[11px] text-cyan-300">
            <ShieldCheck className="w-3.5 h-3.5" /> No arbitrary shell commands allowed
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          {DIAGNOSTIC_RECOVERY_STEPS.map((st) => (
            <div
              key={st.step}
              className="rounded-xl bg-[#07122a]/70 border border-white/[0.08] p-3 space-y-1"
            >
              <p className="text-[10.5px] font-mono text-cyan-300">
                STEP {st.step} · {st.name.toUpperCase()}
              </p>
              <p className="text-[11px] text-slate-300 leading-relaxed">{st.detail}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Recent Repair Queue */}
      <section className="panel-surface rounded-2xl overflow-hidden">
        <div className="px-5 py-3 border-b border-white/[0.08] flex items-center justify-between">
          <h2 className="text-sm font-semibold text-white">Recent Repair &amp; Approval Records</h2>
          <span className="text-[11px] font-mono text-slate-400">{repairs.length} record(s)</span>
        </div>
        {repairs.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-400">
            No repair requests queued yet. Launch ElFabriX AI Laptop Manager to diagnose or queue allowlisted actions.
          </div>
        ) : (
          <div className="divide-y divide-white/[0.06]">
            {repairs.map((item) => (
              <div key={item.id} className="px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                <div className="space-y-0.5 min-w-0">
                  <p className="font-semibold text-white truncate">{item.issue || item.actionId}</p>
                  <p className="text-[11px] font-mono text-slate-400">Action: {item.actionId}</p>
                </div>
                <div className="flex items-center gap-2 shrink-0 font-mono text-[11px]">
                  <span className="px-2 py-0.5 rounded bg-white/[0.06] border border-white/15 text-slate-200">
                    {item.status}
                  </span>
                  <span className="text-slate-500">{item.createdAt}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
