import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  KeyRound,
  PlugZap,
  Plus,
  RefreshCw,
  Server,
  ShieldCheck,
  Wrench,
  XCircle,
} from 'lucide-react';
import {
  DIAGNOSTIC_RECOVERY_STEPS,
  IT_REPAIR_PLAYBOOKS,
  type ItRepairPlaybook,
} from '../../data/commandCenterSync';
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

interface SecretStatusItem {
  no: number;
  key: string;
  label: string;
  configured: boolean;
  connected: boolean;
}

interface SetupChecklistItem {
  id: string;
  label: string;
  detail: string;
  done: boolean;
  actionLabel: string;
  actionSection?: NavSection;
  actionType?: 'verify-keys' | 'focus-mcp';
}

export function DiagnosticsFixView({ onNavigate }: DiagnosticsFixViewProps) {
  const [probes, setProbes] = useState<DiagnosticProbe[]>([]);
  const [repairs, setRepairs] = useState<LaptopRepairTicket[]>([]);
  const [secrets, setSecrets] = useState<SecretStatusItem[]>([]);
  const [counts, setCounts] = useState<{
    pendingApprovals: number;
    repairs: number;
    allowlistCount: number;
    logs: number;
  } | null>(null);
  const [isScanning, setIsScanning] = useState(false);
  const [isVerifyingKeys, setIsVerifyingKeys] = useState(false);
  const [lastScanned, setLastScanned] = useState<string | null>(null);

  // Interactive MCP Endpoint Probe
  const mcpInputRef = useRef<HTMLInputElement>(null);
  const [mcpUrl, setMcpUrl] = useState('');
  const [isProbingMcp, setIsProbingMcp] = useState(false);
  const [mcpResult, setMcpResult] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  // Track setup checklist live signals
  const [setupFlags, setSetupFlags] = useState({
    backendOk: false,
    externalOk: false,
    aiKeysReady: false,
    telegramOk: false,
    allowlistReady: false,
    githubConfigured: false,
    hostingerConfigured: false,
    providerCount: 0,
  });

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
    const nextFlags = {
      backendOk: false,
      externalOk: false,
      aiKeysReady: false,
      telegramOk: false,
      allowlistReady: false,
      githubConfigured: false,
      hostingerConfigured: false,
      providerCount: 0,
    };

    try {
      const hRes = await fetch('/api/health');
      if (hRes.ok) {
        const hData = (await hRes.json()) as {
          counts?: { agents?: number; tasks?: number; workflows?: number };
        };
        nextFlags.backendOk = true;
        const c = hData.counts;
        results.push({
          name: 'Command Center Backend API',
          source: '/api/health',
          status: 'Healthy',
          detail: c
            ? `Express backend live — ${c.agents ?? 0} agents · ${c.tasks ?? 0} tasks · ${c.workflows ?? 0} workflows.`
            : 'Express backend responded normally.',
        });
      } else {
        results.push({
          name: 'Command Center Backend API',
          source: '/api/health',
          status: 'Unavailable',
          detail: `HTTP ${hRes.status}`,
        });
      }
    } catch {
      results.push({
        name: 'Command Center Backend API',
        source: '/api/health',
        status: 'Unavailable',
        detail: 'Could not reach backend health endpoint.',
      });
    }

    try {
      const eRes = await fetch('/api/diagnostics/external-health');
      if (eRes.ok) {
        const eData = (await eRes.json()) as {
          reachable?: boolean;
          status?: number;
          latencyMs?: number;
          counts?: { agents?: number; tasks?: number; workflows?: number } | null;
          error?: string;
        };
        nextFlags.externalOk = Boolean(eData.reachable);
        results.push({
          name: 'External OpenClaw API (elfabrix.com)',
          source: 'https://elfabrix.com/api/health',
          status: eData.reachable ? 'Healthy' : 'Unavailable',
          detail: eData.reachable
            ? `Reachable (HTTP ${eData.status}, ${eData.latencyMs ?? 0}ms)${
                eData.counts
                  ? ` — ${eData.counts.agents ?? 0} agents · ${eData.counts.tasks ?? 0} tasks · ${eData.counts.workflows ?? 0} workflows.`
                  : '.'
              }`
            : eData.error || `HTTP ${eData.status ?? 0} unreachable.`,
        });
      }
    } catch {
      results.push({
        name: 'External OpenClaw API (elfabrix.com)',
        source: '/api/diagnostics/external-health',
        status: 'Unavailable',
        detail: 'Could not probe external OpenClaw endpoint.',
      });
    }

    try {
      const sRes = await fetch('/api/laptop-manager/status');
      if (sRes.ok) {
        const sData = await sRes.json();
        const allowCount = Number(sData.allowlistCount ?? 0);
        nextFlags.allowlistReady = allowCount > 0;
        nextFlags.aiKeysReady = Boolean(sData.geminiConfigured);
        nextFlags.telegramOk = Boolean(sData.telegramConfigured);
        setCounts({
          pendingApprovals: Number(sData.counts?.pendingApprovals ?? 0),
          repairs: Number(sData.counts?.repairs ?? 0),
          allowlistCount: allowCount,
          logs: Number(sData.counts?.logs ?? 0),
        });
        results.push({
          name: 'ElFabriX Service (Gemini + Fallback)',
          source: '/api/laptop-manager/status',
          status: sData.geminiConfigured ? 'Healthy' : 'Needs Setup',
          detail: sData.geminiConfigured
            ? 'Gemini API key configured server-side with automatic Cohere/Groq fallback for Orb & Master replies.'
            : 'GEMINI_API_KEY is missing from server secrets and API Integrations.',
          actionLabel: 'Open ElFabriX',
          actionSection: 'elfabrix',
        });
        results.push({
          name: `Telegram Bot (${sData.telegramPairing?.botUsername || '@Master_ElFabriX_bot'})`,
          source: '/api/laptop-manager/status',
          status: sData.telegramConfigured ? 'Healthy' : 'Needs Setup',
          detail: sData.telegramConfigured
            ? `Token & chat target ready (${sData.telegramPairing?.userId || 'paired'}). Bot description synced.`
            : 'Set TELEGRAM_BOT_TOKEN and pair your personal Chat ID in Telegram Setup.',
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
      const secRes = await fetch('/api/secrets/status');
      if (secRes.ok) {
        const secData = (await secRes.json()) as {
          secrets?: SecretStatusItem[];
          configuredCount?: number;
          total?: number;
        };
        const list = Array.isArray(secData.secrets) ? secData.secrets : [];
        setSecrets(list);
        const configured = Number(secData.configuredCount ?? list.filter((i) => i.configured).length);
        const total = Number(secData.total ?? list.length);
        const connected = list.filter((i) => i.connected).length;
        const missing = list.filter((i) => !i.configured).map((i) => i.key);
        if (configured > 0) nextFlags.aiKeysReady = true;
        results.push({
          name: 'API Integrations & Secrets Vault',
          source: '/api/secrets/status',
          status: configured > 0 ? 'Healthy' : 'Needs Setup',
          detail: `${configured}/${total} configured · ${connected} live-verified.${
            missing.length > 0 ? ` Unset: ${missing.join(', ')}.` : ''
          }`,
          actionLabel: 'API Integrations',
          actionSection: 'settings',
        });
      }
    } catch {
      setSecrets([]);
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
        nextFlags.githubConfigured = gh;
        nextFlags.hostingerConfigured = hs;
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
        const pData = (await pRes.json()) as { providers?: unknown[] };
        const count = Array.isArray(pData.providers) ? pData.providers.length : 0;
        nextFlags.providerCount = count;
        results.push({
          name: 'LLM Provider Discovery Registry',
          source: '/api/provider-discovery/status',
          status: count > 0 ? 'Healthy' : 'Needs Setup',
          detail:
            count > 0
              ? `${count} discovered provider(s) cached in registry.`
              : 'No cached provider inventory yet — open Discovery to refresh.',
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
        'Optional companion Python agent for live Windows CPU/RAM/battery telemetry and approved host repairs.',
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

    setSetupFlags(nextFlags);
    setProbes(results);
    setLastScanned(new Date().toLocaleTimeString());
    setIsScanning(false);
  }, []);

  useEffect(() => {
    void runReadOnlyChecks();
  }, [runReadOnlyChecks]);

  const handleVerifyCoreKeys = async () => {
    if (isVerifyingKeys) return;
    setIsVerifyingKeys(true);
    setFeedback(null);
    try {
      const targetRows = secrets.filter(
        (s) =>
          s.configured &&
          /^(GEMINI_API_KEY|COHERE_API_KEY|GROQ_API_KEY|TELEGRAMBOTTOKEN|TELEGRAM_BOT_TOKEN)/i.test(
            s.key
          )
      );
      if (targetRows.length === 0) {
        setFeedback({
          ok: false,
          text: 'No core AI or Telegram keys found yet. Add them in Settings → API Integrations.',
        });
        return;
      }
      let okCount = 0;
      let failCount = 0;
      for (const row of targetRows) {
        try {
          const res = await fetch(`/api/api-integrations/env-rows/${row.no}/connect`, {
            method: 'POST',
          });
          const data = (await res.json().catch(() => ({}))) as { connected?: boolean };
          if (res.ok && data.connected) {
            okCount += 1;
          } else {
            failCount += 1;
          }
        } catch {
          failCount += 1;
        }
      }
      setFeedback({
        ok: failCount === 0,
        text: `Verified ${okCount}/${targetRows.length} core AI & Telegram keys live${
          failCount > 0 ? ` (${failCount} failed — inspect API Integrations)` : ' — all healthy.'
        }`,
      });
      await runReadOnlyChecks();
    } finally {
      setIsVerifyingKeys(false);
    }
  };

  const handleProbeMcp = async (e: React.FormEvent) => {
    e.preventDefault();
    const url = mcpUrl.trim();
    if (!url || isProbingMcp) return;
    setIsProbingMcp(true);
    setMcpResult(null);
    try {
      const res = await fetch('/api/webapps/mcp/probe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        reachable?: boolean;
        status?: number;
        message?: string;
        error?: string;
      };
      if (!res.ok) {
        setMcpResult({
          ok: false,
          message: data.error || `Probe rejected (HTTP ${res.status}).`,
        });
      } else {
        setMcpResult({
          ok: Boolean(data.reachable),
          message:
            data.message ||
            (data.reachable
              ? `MCP endpoint responded (HTTP ${data.status ?? 200}).`
              : `Endpoint unreachable (${data.error || `HTTP ${data.status ?? 0}`}).`),
        });
      }
    } catch {
      setMcpResult({
        ok: false,
        message: 'Could not reach the MCP probe endpoint on the backend.',
      });
    } finally {
      setIsProbingMcp(false);
    }
  };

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
        setFeedback({
          ok: false,
          text: data.error || `Failed to queue action (HTTP ${res.status}).`,
        });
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
      setFeedback({
        ok: true,
        text: `Ticket "${data.repair.title}" marked ${data.repair.status}.`,
      });
      void runReadOnlyChecks();
    } catch {
      setFeedback({ ok: false, text: 'Could not update repair ticket.' });
    } finally {
      setUpdatingId(null);
    }
  };

  const handlePlaybookAction = (pb: ItRepairPlaybook) => {
    if (pb.actionType === 'verify-keys') {
      void handleVerifyCoreKeys();
    } else if (pb.actionType === 'focus-mcp') {
      mcpInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      window.setTimeout(() => mcpInputRef.current?.focus(), 200);
    } else if (pb.targetSection) {
      onNavigate(pb.targetSection);
    }
  };

  const selectedSpec = LAPTOP_ALLOWLIST_ACTIONS.find((a) => a.id === selectedActionId);
  const healthyCount = probes.filter((p) => p.status === 'Healthy').length;
  const setupNeededCount = probes.filter((p) => p.status === 'Needs Setup').length;
  const coreReady =
    setupFlags.backendOk && setupFlags.aiKeysReady && setupFlags.allowlistReady;

  const setupChecklist: SetupChecklistItem[] = [
    {
      id: 'chk-backend',
      label: 'Local Command Center API & Allowlist',
      detail: setupFlags.allowlistReady
        ? `${counts?.allowlistCount ?? 0} allowlisted repair actions enforced server-side.`
        : 'Backend bridge is not responding.',
      done: setupFlags.backendOk && setupFlags.allowlistReady,
      actionLabel: 'Re-check',
      actionSection: 'diagnostics',
    },
    {
      id: 'chk-ai',
      label: 'AI Providers (Gemini, Cohere, Groq)',
      detail: setupFlags.aiKeysReady
        ? 'Primary & automatic fallback providers configured.'
        : 'Add GEMINI_API_KEY in Settings → API Integrations.',
      done: setupFlags.aiKeysReady,
      actionLabel: 'Verify Keys',
      actionType: 'verify-keys',
    },
    {
      id: 'chk-tg',
      label: 'Telegram Bot Bridge (@Master_ElFabriX_bot)',
      detail: setupFlags.telegramOk
        ? 'Live two-way bot & Auto-Reply active.'
        : 'Configure TELEGRAM_BOT_TOKEN & Chat ID pairing.',
      done: setupFlags.telegramOk,
      actionLabel: 'Telegram Setup',
      actionSection: 'telegram',
    },
    {
      id: 'chk-ext',
      label: 'External OpenClaw API (elfabrix.com)',
      detail: setupFlags.externalOk
        ? 'Public endpoint reachable for cross-checks.'
        : 'External endpoint could not be reached right now.',
      done: setupFlags.externalOk,
      actionLabel: 'API Explorer',
      actionSection: 'api',
    },
    {
      id: 'chk-gh-hs',
      label: 'GitHub & Hostinger Deploy Bridge',
      detail:
        setupFlags.githubConfigured && setupFlags.hostingerConfigured
          ? 'Both deployment tokens configured.'
          : 'Optional — add GITHUB_TOKEN / HOSTINGER_API_TOKEN for one-click deploy.',
      done: setupFlags.githubConfigured && setupFlags.hostingerConfigured,
      actionLabel: 'WebApp Studio',
      actionSection: 'webapp-application',
    },
    {
      id: 'chk-mcp',
      label: 'MCP Server HTTPS Endpoint',
      detail: 'Test any external HTTPS MCP server URL with the live probe below.',
      done: Boolean(mcpResult?.ok),
      actionLabel: 'Probe URL',
      actionType: 'focus-mcp',
    },
    {
      id: 'chk-laptop',
      label: 'Windows Companion Laptop Agent',
      detail: 'Optional — install Python agent on your laptop for live hardware stats.',
      done: false,
      actionLabel: 'Open Setup',
      actionSection: 'efx-mod-i',
    },
  ];

  const completedSetupCount = setupChecklist.filter((c) => c.done).length;

  return (
    <div className="space-y-4">
      <section className="panel-surface rounded-2xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Wrench className="w-5 h-5 text-cyan-300" />
            <h1 className="text-xl font-bold text-white tracking-tight">
              Diagnostics, Fix &amp; Recovery
            </h1>
            <span
              className={`px-2.5 py-0.5 rounded-full text-[11px] font-mono border ${
                coreReady
                  ? 'bg-emerald-500/15 text-emerald-200 border-emerald-400/35'
                  : 'bg-amber-500/15 text-amber-200 border-amber-400/35'
              }`}
            >
              {coreReady ? 'Live Verified' : 'Needs Setup'}
            </span>
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-mono bg-sky-500/15 text-sky-200 border border-sky-400/30">
              Operations · IT &amp; Repair Office
            </span>
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-mono bg-emerald-500/15 text-emerald-200 border border-emerald-400/35">
              Yoda · claw-diag-01
            </span>
          </div>
          <p className="text-xs text-slate-400">
            Operated by <span className="text-emerald-300 font-semibold">Yoda</span> — live backend, external API, AI key, MCP, and Telegram probes with allowlisted 8-step recovery.
            {lastScanned ? ` · Last check: ${lastScanned}` : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void handleVerifyCoreKeys()}
            disabled={isVerifyingKeys}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-emerald-500/15 border border-emerald-400/35 text-emerald-200 hover:bg-emerald-500/25 disabled:opacity-50"
          >
            <KeyRound className={`w-3.5 h-3.5 ${isVerifyingKeys ? 'animate-pulse' : ''}`} />
            <span>{isVerifyingKeys ? 'Verifying…' : 'Verify Core Keys'}</span>
          </button>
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
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3.5">
        <div className="panel-surface rounded-2xl p-4">
          <p className="text-[11px] font-mono uppercase text-slate-400">Healthy Probes</p>
          <p className="text-2xl font-bold text-emerald-300 tabular-nums mt-1">
            {probes.length > 0 ? `${healthyCount}/${probes.length}` : '—'}
          </p>
        </div>
        <div className="panel-surface rounded-2xl p-4">
          <p className="text-[11px] font-mono uppercase text-slate-400">Optional Setup</p>
          <p className="text-2xl font-bold text-amber-300 tabular-nums mt-1">
            {probes.length > 0 ? setupNeededCount : '—'}
          </p>
        </div>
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
          <p className="text-[11px] font-mono uppercase text-slate-400">Audit Log Entries</p>
          <p className="text-2xl font-bold text-cyan-300 tabular-nums mt-1">
            {counts ? counts.logs : '—'}
          </p>
        </div>
      </div>

      {/* Live Read-Only Probes */}
      <section className="panel-surface rounded-2xl p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-white flex items-center gap-2">
            <Activity className="w-4 h-4 text-cyan-300" />
            Read-Only Diagnostic Checks
          </h2>
          <span className="text-[11px] font-mono text-slate-400">
            Zero simulated metrics · live server responses only
          </span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {probes.map((probe) => (
            <div
              key={probe.name}
              className="rounded-xl bg-[#07122a]/80 border border-white/[0.08] p-3.5 flex items-start justify-between gap-3"
            >
              <div className="space-y-1 min-w-0">
                <p className="text-xs font-semibold text-white">{probe.name}</p>
                <p className="text-[11px] text-slate-400 leading-relaxed">{probe.detail}</p>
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

      {/* Setup Checklist + Interactive MCP Endpoint Probe */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <section className="lg:col-span-7 panel-surface rounded-2xl p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-white flex items-center gap-2">
              <Server className="w-4 h-4 text-cyan-300" />
              IT &amp; Repair Office Setup Checklist
            </h2>
            <span className="text-[11px] font-mono text-emerald-300">
              {completedSetupCount}/{setupChecklist.length} Ready
            </span>
          </div>
          <div className="divide-y divide-white/[0.06]">
            {setupChecklist.map((item) => (
              <div
                key={item.id}
                className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  {item.done ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
                  )}
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-white">{item.label}</p>
                    <p className="text-[11px] text-slate-400">{item.detail}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (item.actionType === 'verify-keys') {
                      void handleVerifyCoreKeys();
                    } else if (item.actionType === 'focus-mcp') {
                      mcpInputRef.current?.focus();
                    } else if (item.actionSection === 'diagnostics') {
                      void runReadOnlyChecks();
                    } else if (item.actionSection) {
                      onNavigate(item.actionSection);
                    }
                  }}
                  className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-[#0f2148] border border-white/15 text-cyan-200 hover:border-cyan-400/50"
                >
                  <span>{item.actionLabel}</span>
                  <ArrowUpRight className="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>
        </section>

        <section className="lg:col-span-5 panel-surface rounded-2xl p-5 space-y-3 flex flex-col justify-between">
          <div className="space-y-3">
            <h2 className="text-sm font-semibold text-white flex items-center gap-2">
              <PlugZap className="w-4 h-4 text-cyan-300" />
              Test MCP Server Connectivity
            </h2>
            <p className="text-[11px] text-slate-400 leading-relaxed">
              Enter any HTTPS MCP server endpoint to test live reachability through the backend
              (<span className="font-mono text-cyan-300">/api/webapps/mcp/probe</span>).
            </p>
            <form onSubmit={handleProbeMcp} className="space-y-2.5">
              <input
                ref={mcpInputRef}
                type="url"
                value={mcpUrl}
                onChange={(e) => setMcpUrl(e.target.value)}
                placeholder="https://your-mcp-server.example.com/mcp"
                className="w-full h-9 px-3 rounded-lg bg-[#07122a] border border-white/15 text-xs font-mono text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-400/70"
              />
              <button
                type="submit"
                disabled={isProbingMcp || !mcpUrl.trim()}
                className="w-full h-9 rounded-lg text-xs font-semibold bg-cyan-500 text-slate-950 hover:bg-cyan-400 disabled:opacity-50 inline-flex items-center justify-center gap-1.5"
              >
                <PlugZap className="w-3.5 h-3.5" />
                <span>{isProbingMcp ? 'Probing Endpoint…' : 'Probe HTTPS MCP Endpoint'}</span>
              </button>
            </form>

            {mcpResult && (
              <div
                className={`rounded-xl px-3.5 py-2.5 text-xs border flex items-start gap-2 ${
                  mcpResult.ok
                    ? 'bg-emerald-500/10 border-emerald-400/35 text-emerald-200'
                    : 'bg-rose-500/10 border-rose-400/35 text-rose-200'
                }`}
              >
                {mcpResult.ok ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                ) : (
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                )}
                <span>{mcpResult.message}</span>
              </div>
            )}
          </div>

          <div className="rounded-xl bg-[#050c1d] border border-white/[0.08] p-3 text-[11px] text-slate-400 space-y-1">
            <p className="font-semibold text-slate-200">Quick Reference Endpoints</p>
            <p className="font-mono text-cyan-300/90 truncate">Local: http://127.0.0.1:3000/api/health</p>
            <p className="font-mono text-sky-300/90 truncate">External: https://elfabrix.com/api/health</p>
          </div>
        </section>
      </div>

      {/* IT & Repair Office Playbooks */}
      <section className="panel-surface rounded-2xl p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-white">IT &amp; Repair Office Playbooks</h2>
          <span className="text-[11px] text-slate-400">
            Guided troubleshooting for common ElFabriX incidents
          </span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {IT_REPAIR_PLAYBOOKS.map((pb) => (
            <div
              key={pb.id}
              className="rounded-xl bg-[#07122a]/80 border border-white/[0.08] p-4 flex flex-col justify-between gap-3"
            >
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-white">{pb.title}</p>
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-mono border shrink-0 ${
                      pb.severity === 'High'
                        ? 'bg-amber-500/15 text-amber-200 border-amber-400/30'
                        : pb.severity === 'Routine'
                        ? 'bg-cyan-500/15 text-cyan-200 border-cyan-400/30'
                        : 'bg-sky-500/15 text-sky-200 border-sky-400/30'
                    }`}
                  >
                    {pb.severity}
                  </span>
                </div>
                <p className="text-[11px] text-slate-400">
                  <span className="text-slate-300 font-medium">Symptom:</span> {pb.symptom}
                </p>
                <p className="text-[11px] text-slate-400 leading-relaxed">
                  <span className="text-slate-300 font-medium">Fix:</span> {pb.resolution}
                </p>
              </div>
              <button
                type="button"
                onClick={() => handlePlaybookAction(pb)}
                className="self-start inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-[#0f2148] border border-cyan-400/30 text-cyan-200 hover:bg-cyan-500/15"
              >
                <span>{pb.actionLabel}</span>
                <ArrowUpRight className="w-3 h-3" />
              </button>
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
