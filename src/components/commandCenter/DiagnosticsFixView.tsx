import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Plus,
  RefreshCw,
  ShieldCheck,
  Wrench,
  XCircle,
} from 'lucide-react';
import { DIAGNOSTIC_RECOVERY_STEPS } from '../../data/commandCenterSync';
import {
  LAPTOP_ALLOWLIST_ACTIONS,
  type LaptopRepairTicket,
} from '../../data/laptopManagerData';
import type { NavSection } from '../../types';

interface DiagnosticsFixViewProps {
  onNavigate: (section: NavSection) => void;
}

interface DiagnosticProbe {
  name: string;
  source: string;
  status: 'Healthy' | 'Needs Setup' | 'Unavailable';
  detail: string;
  actionLabel?: string;
  actionSection?: NavSection;
}

export function DiagnosticsFixView({ onNavigate }: DiagnosticsFixViewProps) {
  const [probes, setProbes] = useState<DiagnosticProbe[]>([]);
  const [repairs, setRepairs] = useState<LaptopRepairTicket[]>([]);
  const [counts, setCounts] = useState<{
    pendingApprovals: number;
    repairs: number;
    allowlistCount: number;
    logs: number;
  } | null>(null);
  const [isScanning, setIsScanning] = useState(false);
  const [lastScanned, setLastScanned] = useState<string | null>(null);

  // Queue allowlisted action state
  const [selectedActionId, setSelectedActionId] = useState<string>(
    LAPTOP_ALLOWLIST_ACTIONS[0]?.id ?? ''
  );
  const [issueNotes, setIssueNotes] = useState('');
  const [queuing, setQueuing] = useState(false);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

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
          actionLabel: 'API Settings',
          actionSection: 'settings',
        });
        results.push({
          name: 'Telegram Bot Integration',
          source: '/api/laptop-manager/status',
          status: sData.telegramConfigured ? 'Healthy' : 'Needs Setup',
          detail: sData.telegramConfigured
            ? 'TELEGRAM_BOT_TOKEN and chat target are configured server-side.'
            : 'Set TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID in server secrets.',
          actionLabel: 'Open Telegram',
          actionSection: 'telegram',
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

    try {
      const apiRes = await fetch('/api/api-integrations');
      if (apiRes.ok) {
        const apiData = (await apiRes.json()) as {
          integrations?: Array<{ lastStatus: string }>;
        };
        const list = Array.isArray(apiData.integrations) ? apiData.integrations : [];
        const working = list.filter((i) => i.lastStatus === 'working').length;
        const missing = list.filter((i) => i.lastStatus === 'missing-secret').length;
        const errors = list.filter((i) => i.lastStatus === 'error').length;
        results.push({
          name: 'Registered API Integrations',
          source: '/api/api-integrations',
          status: errors > 0 ? 'Unavailable' : working > 0 ? 'Healthy' : 'Needs Setup',
          detail: `${working} working · ${missing} missing secret · ${errors} error (${list.length} total).`,
          actionLabel: 'Manage APIs',
          actionSection: 'settings',
        });
      }
    } catch {
      results.push({
        name: 'Registered API Integrations',
        source: '/api/api-integrations',
        status: 'Unavailable',
        detail: 'Could not query registered API integrations.',
      });
    }

    try {
      const wRes = await fetch('/api/webapps/integrations/status');
      if (wRes.ok) {
        const wData = (await wRes.json()) as {
          githubConfigured?: boolean;
          hostingerConfigured?: boolean;
        };
        const gh = Boolean(wData.githubConfigured);
        const hs = Boolean(wData.hostingerConfigured);
        results.push({
          name: 'GitHub & Hostinger Deploy Bridge',
          source: '/api/webapps/integrations/status',
          status: gh && hs ? 'Healthy' : 'Needs Setup',
          detail: `GitHub: ${gh ? 'Configured' : 'Missing GITHUB_TOKEN'} · Hostinger: ${hs ? 'Configured' : 'Missing HOSTINGER_API_TOKEN'}.`,
          actionLabel: 'WebApp Studio',
          actionSection: 'webapp-application',
        });
      }
    } catch {
      // Optional probe
    }

    try {
      const pRes = await fetch('/api/provider-discovery/status');
      if (pRes.ok) {
        const pData = (await pRes.json()) as { providers?: unknown[]; updatedAt?: string | null };
        const count = Array.isArray(pData.providers) ? pData.providers.length : 0;
        results.push({
          name: 'LLM Provider Discovery Registry',
          source: '/api/provider-discovery/status',
          status: count > 0 ? 'Healthy' : 'Needs Setup',
          detail:
            count > 0
              ? `${count} discovered provider(s) cached in registry.`
              : 'No cached provider inventory yet — run a discovery refresh.',
          actionLabel: 'Open Discovery',
          actionSection: 'provider-discovery',
        });
      }
    } catch {
      // Optional probe
    }

    results.push({
      name: 'Local Windows Laptop Agent',
      source: 'local-laptop-agent',
      status: 'Needs Setup',
      detail:
        'Run the companion Python agent on your Windows laptop for live hardware telemetry and allowlisted repairs.',
      actionLabel: 'Laptop Manager',
      actionSection: 'efx-mod-i',
    });

    try {
      const rRes = await fetch('/api/laptop-manager/repairs');
      if (rRes.ok) {
        const rData = await rRes.json();
        setRepairs(Array.isArray(rData.repairs) ? rData.repairs.slice(0, 20) : []);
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

  const handleQueueRepair = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedActionId || queuing) return;
    setQueuing(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/laptop-manager/repairs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          actionId: selectedActionId,
          rootCause: issueNotes.trim() || undefined,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        repair?: LaptopRepairTicket;
        error?: string;
      };
      if (!res.ok || !data.repair) {
        setFeedback({ ok: false, text: data.error || `Failed to queue action (HTTP ${res.status}).` });
        return;
      }
      setIssueNotes('');
      setFeedback({
        ok: true,
        text: `Queued "${data.repair.title}" (${data.repair.status}).`,
      });
      await runReadOnlyChecks();
    } catch {
      setFeedback({ ok: false, text: 'Could not reach the repair queue endpoint.' });
    } finally {
      setQueuing(false);
    }
  };

  const handleUpdateRepairStatus = async (
    id: string,
    status: LaptopRepairTicket['status'],
    verificationResult?: string
  ) => {
    setUpdatingId(id);
    setFeedback(null);
    try {
      const res = await fetch(`/api/laptop-manager/repairs/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status,
          ...(verificationResult ? { verificationResult } : {}),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        repair?: LaptopRepairTicket;
        error?: string;
      };
      if (!res.ok || !data.repair) {
        setFeedback({ ok: false, text: data.error || 'Could not update ticket status.' });
        return;
      }
      setRepairs((prev) => prev.map((r) => (r.id === id ? data.repair! : r)));
      setFeedback({ ok: true, text: `Ticket "${data.repair.title}" marked ${data.repair.status}.` });
      void runReadOnlyChecks();
    } catch {
      setFeedback({ ok: false, text: 'Could not update repair ticket.' });
    } finally {
      setUpdatingId(null);
    }
  };

  const selectedSpec = LAPTOP_ALLOWLIST_ACTIONS.find((a) => a.id === selectedActionId);

  return (
    <div className="space-y-4">
      <section className="panel-surface rounded-2xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Wrench className="w-5 h-5 text-cyan-300" />
            <h1 className="text-xl font-bold text-white tracking-tight">
              Diagnostics, Fix &amp; Recovery
            </h1>
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-mono bg-emerald-500/15 text-emerald-200 border border-emerald-400/35">
              Agentic Agent: Yoda · claw-diag-01
            </span>
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-mono bg-cyan-500/15 text-cyan-200 border border-cyan-400/30">
              8-Step Evidence-Based Workflow
            </span>
          </div>
          <p className="text-xs text-slate-400">
            Operated by <span className="text-emerald-300 font-semibold">Yoda</span> — live integration probes, allowlisted ticket queueing, explicit operator approval, verification, and audit logging.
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

      {feedback && (
        <div
          role="status"
          className={`rounded-xl px-4 py-2.5 text-xs border flex items-center gap-2 ${
            feedback.ok
              ? 'bg-emerald-500/10 border-emerald-400/35 text-emerald-200'
              : 'bg-rose-500/10 border-rose-400/35 text-rose-200'
          }`}
        >
          {feedback.ok ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertTriangle className="w-4 h-4 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Summary Counts */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="panel-surface rounded-2xl p-4">
          <p className="text-[11px] font-mono uppercase text-slate-400">Allowlisted Actions</p>
          <p className="text-2xl font-bold text-white tabular-nums mt-1">
            {counts ? counts.allowlistCount : '—'}
          </p>
        </div>
        <div className="panel-surface rounded-2xl p-4">
          <p className="text-[11px] font-mono uppercase text-slate-400">Pending Approvals</p>
          <p className="text-2xl font-bold text-amber-300 tabular-nums mt-1">
            {counts ? counts.pendingApprovals : '—'}
          </p>
        </div>
        <div className="panel-surface rounded-2xl p-4">
          <p className="text-[11px] font-mono uppercase text-slate-400">Recorded Repairs</p>
          <p className="text-2xl font-bold text-cyan-300 tabular-nums mt-1">
            {counts ? counts.repairs : '—'}
          </p>
        </div>
        <div className="panel-surface rounded-2xl p-4">
          <p className="text-[11px] font-mono uppercase text-slate-400">Audit Log Entries</p>
          <p className="text-2xl font-bold text-white tabular-nums mt-1">
            {counts ? counts.logs : '—'}
          </p>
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
                <div className="flex flex-wrap items-center gap-3 pt-0.5">
                  <p className="text-[10px] font-mono text-slate-500">Source: {probe.source}</p>
                  {probe.actionLabel && probe.actionSection && (
                    <button
                      type="button"
                      onClick={() => onNavigate(probe.actionSection!)}
                      className="inline-flex items-center gap-0.5 text-[10.5px] font-semibold text-cyan-300 hover:text-cyan-200"
                    >
                      <span>{probe.actionLabel}</span>
                      <ArrowUpRight className="w-3 h-3" />
                    </button>
                  )}
                </div>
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

      {/* Queue Allowlisted Diagnostic / Repair Action */}
      <section className="panel-surface rounded-2xl p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-white">Queue Allowlisted Action</h2>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Actions requiring approval enter the approval gate before execution on your connected host.
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 text-[11px] text-cyan-300">
            <ShieldCheck className="w-3.5 h-3.5" /> Strict allowlist enforced server-side
          </span>
        </div>

        <form onSubmit={handleQueueRepair} className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-end">
          <div className="lg:col-span-5">
            <label className="block text-[11px] font-medium text-slate-300 mb-1">
              Allowlisted Action
            </label>
            <select
              value={selectedActionId}
              onChange={(e) => setSelectedActionId(e.target.value)}
              className="w-full h-9 px-3 rounded-lg bg-[#07122a] border border-white/15 text-xs text-white focus:outline-none focus:border-cyan-400/70"
            >
              {LAPTOP_ALLOWLIST_ACTIONS.map((action) => (
                <option key={action.id} value={action.id}>
                  {action.label} ({action.riskLevel === 'requires_approval' ? 'Approval Required' : 'Safe Auto'})
                </option>
              ))}
            </select>
          </div>
          <div className="lg:col-span-5">
            <label className="block text-[11px] font-medium text-slate-300 mb-1">
              Context / Observed Symptom (optional)
            </label>
            <input
              type="text"
              value={issueNotes}
              onChange={(e) => setIssueNotes(e.target.value)}
              maxLength={400}
              placeholder="e.g. High memory after Docker build"
              className="w-full h-9 px-3 rounded-lg bg-[#07122a] border border-white/15 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-400/70"
            />
          </div>
          <div className="lg:col-span-2">
            <button
              type="submit"
              disabled={queuing || !selectedActionId}
              className="w-full h-9 rounded-lg text-xs font-semibold bg-cyan-500 text-slate-950 hover:bg-cyan-400 disabled:opacity-50 inline-flex items-center justify-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{queuing ? 'Queueing…' : 'Queue Ticket'}</span>
            </button>
          </div>
          {selectedSpec && (
            <div className="lg:col-span-12 rounded-xl bg-[#050c1d] border border-white/[0.08] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <span className="text-slate-300">{selectedSpec.description}</span>
              <code className="font-mono text-cyan-300">{selectedSpec.commandPreview}</code>
            </div>
          )}
        </form>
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
            No repair requests queued yet. Queue an allowlisted action above or launch ElFabriX AI Laptop Manager.
          </div>
        ) : (
          <div className="divide-y divide-white/[0.06]">
            {repairs.map((item) => {
              const busy = updatingId === item.id;
              return (
                <div
                  key={item.id}
                  className="px-5 py-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-semibold text-white truncate">{item.title || item.actionId}</p>
                      <span className="text-[10.5px] font-mono text-slate-400">{item.category}</span>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-mono border ${
                          item.status === 'Verified Fixed'
                            ? 'bg-emerald-500/15 text-emerald-300 border-emerald-400/30'
                            : item.status === 'Awaiting Approval'
                            ? 'bg-amber-500/15 text-amber-200 border-amber-400/30'
                            : item.status === 'Rejected' || item.status === 'Failed'
                            ? 'bg-rose-500/15 text-rose-300 border-rose-400/30'
                            : 'bg-sky-500/15 text-sky-200 border-sky-400/30'
                        }`}
                      >
                        {item.status}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-400">{item.rootCause}</p>
                    <p className="text-[10.5px] font-mono text-cyan-300/80 truncate">
                      {item.actionId} · {item.commandPreview}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    {item.status === 'Awaiting Approval' && (
                      <>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleUpdateRepairStatus(item.id, 'Approved')}
                          className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-emerald-500/20 border border-emerald-400/35 text-emerald-200 hover:bg-emerald-500/30 disabled:opacity-50 inline-flex items-center gap-1"
                        >
                          <CheckCircle2 className="w-3 h-3" />
                          Approve
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleUpdateRepairStatus(item.id, 'Rejected')}
                          className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-rose-500/15 border border-rose-400/35 text-rose-200 hover:bg-rose-500/25 disabled:opacity-50 inline-flex items-center gap-1"
                        >
                          <XCircle className="w-3 h-3" />
                          Reject
                        </button>
                      </>
                    )}
                    {(item.status === 'Detected' || item.status === 'Approved') && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          void handleUpdateRepairStatus(
                            item.id,
                            'Verified Fixed',
                            'Verified by operator in Diagnostics, Fix & Recovery.'
                          )
                        }
                        className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-sky-500/20 border border-sky-400/35 text-sky-200 hover:bg-sky-500/30 disabled:opacity-50"
                      >
                        Mark Verified
                      </button>
                    )}
                    <span className="text-[10.5px] font-mono text-slate-500 pl-1">
                      {new Date(item.createdAt).toLocaleTimeString()}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
