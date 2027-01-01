import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Database,
  KeyRound,
  PlugZap,
  RefreshCw,
  Server,
  ShieldCheck,
  Wrench,
} from 'lucide-react';
import {
  IT_REPAIR_PLAYBOOKS,
  type ItRepairPlaybook,
} from '../../data/commandCenterSync';
import type { LaptopNavId } from '../../data/laptopManagerData';
import type { NavSection } from '../../types';

interface DiagnosticsFixViewProps {
  onNavigate: (section: NavSection) => void;
  agentConnected?: boolean;
  agentHostname?: string | null;
  onOpenTab?: (tab: LaptopNavId) => void;
  embedded?: boolean;
  light?: boolean;
}

interface DiagnosticProbe {
  name: string;
  source: string;
  status: 'Healthy' | 'Needs Setup' | 'Optional' | 'Unavailable';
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
  optional?: boolean;
  actionLabel: string;
  actionSection?: NavSection;
  actionType?: 'verify-keys' | 'focus-mcp';
}

export function DiagnosticsFixView({
  onNavigate,
  agentConnected = false,
  agentHostname = null,
  onOpenTab,
  embedded = false,
  light = false,
}: DiagnosticsFixViewProps) {
  const [probes, setProbes] = useState<DiagnosticProbe[]>([]);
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
    supabaseReady: false,
    sheetsSynced: false,
    providerCount: 0,
  });

  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [fixerLlms, setFixerLlms] = useState<Array<{ key: string; provider: string; configured: boolean }>>([]);

  const openDeviceTab = (tab: LaptopNavId) => {
    if (onOpenTab) {
      onOpenTab(tab);
    } else {
      onNavigate('efx-mod-i');
    }
  };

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
      supabaseReady: false,
      sheetsSynced: false,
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
          githubVerified?: boolean;
          githubLogin?: string;
          githubError?: string;
          hostingerConfigured?: boolean;
          hostingerVerified?: boolean;
          hostingerWebsiteCount?: number;
          hostingerError?: string;
        };
        const gh = Boolean(wData.githubConfigured);
        const ghOk = Boolean(wData.githubVerified);
        const hs = Boolean(wData.hostingerConfigured);
        const hsOk = Boolean(wData.hostingerVerified);
        nextFlags.githubConfigured = ghOk || gh;
        nextFlags.hostingerConfigured = hsOk || hs;
        const ghLabel = ghOk
          ? `Connected${wData.githubLogin ? ` (@${wData.githubLogin})` : ''}`
          : gh
          ? wData.githubError || 'Token set (verification failed)'
          : 'Missing GITHUB_TOKEN (add in Settings → API Integrations or Secrets)';
        const hsLabel = hsOk
          ? `Connected${typeof wData.hostingerWebsiteCount === 'number' ? ` (${wData.hostingerWebsiteCount} site(s))` : ''}`
          : hs
          ? wData.hostingerError || 'Token set (verification failed)'
          : 'Missing HOSTINGER_API_TOKEN (add in Settings → API Integrations or Secrets)';
        results.push({
          name: 'GitHub & Hostinger Deploy Bridge',
          source: '/api/webapps/integrations/status',
          status: ghOk && hsOk ? 'Healthy' : 'Needs Setup',
          detail: `GitHub: ${ghLabel} · Hostinger: ${hsLabel}.`,
          actionLabel: gh && hs ? 'WebApp Studio' : 'API Integrations',
          actionSection: gh && hs ? 'webapp-application' : 'settings',
        });
      }
    } catch {
      // Optional probe
    }

    try {
      const sbRes = await fetch('/api/supabase/schema');
      if (sbRes.ok) {
        const sbData = (await sbRes.json()) as {
          supabaseHost?: string;
          tables?: Array<{ name: string; rowCount: number; rlsEnabled: boolean }>;
          error?: string;
        };
        const tables = Array.isArray(sbData.tables) ? sbData.tables : [];
        const allRls = tables.length > 0 && tables.every((t) => t.rlsEnabled);
        nextFlags.supabaseReady = tables.length > 0 && allRls;
        results.push({
          name: 'Supabase Database (ElFabriX Database OpenClaw)',
          source: '/api/supabase/schema',
          status: tables.length > 0 ? (allRls ? 'Healthy' : 'Needs Setup') : 'Needs Setup',
          detail:
            tables.length > 0
              ? `${tables.length} table(s) live on ${sbData.supabaseHost || 'Supabase'} (${tables
                  .map((t) => `${t.name}: ${t.rowCount}`)
                  .join(', ')}) · ${allRls ? 'RLS enabled on all tables.' : 'Check RLS settings.'}`
              : sbData.error || 'No schema metadata available yet — check Supabase credentials.',
        });
      }
    } catch {
      results.push({
        name: 'Supabase Database (ElFabriX Database OpenClaw)',
        source: '/api/supabase/schema',
        status: 'Unavailable',
        detail: 'Could not reach Supabase schema inspection endpoint.',
      });
    }

    try {
      const gsRes = await fetch('/api/api-integrations/env-rows');
      if (gsRes.ok) {
        const gsData = (await gsRes.json()) as {
          rows?: unknown[];
          sheetConfig?: {
            title?: string;
            tabName?: string;
            sheetSynced?: boolean;
            lastSheetSyncedAt?: string;
          };
        };
        const cfg = gsData.sheetConfig;
        const synced = Boolean(cfg?.sheetSynced);
        nextFlags.sheetsSynced = synced;
        results.push({
          name: 'Google Sheets Sync (Environment OpenClaw - LLM)',
          source: '/api/api-integrations/env-rows',
          status: synced ? 'Healthy' : 'Needs Setup',
          detail: synced
            ? `Tab "${cfg?.tabName || 'LLM'}" synced (${Array.isArray(gsData.rows) ? gsData.rows.length : 0} row(s))${
                cfg?.lastSheetSyncedAt ? ` · ${cfg.lastSheetSyncedAt}` : ''
              }.`
            : 'Sheet sync has not completed yet — open Settings → API Integrations.',
          actionLabel: 'Settings',
          actionSection: 'settings',
        });
      }
    } catch {
      // Optional probe
    }

    try {
      const pRes = await fetch('/api/provider-discovery/status');
      if (pRes.ok) {
        const pData = (await pRes.json()) as {
          providers?: unknown[];
          availableCount?: number;
          discoveryCount?: number;
          discoveredApiCount?: number;
        };
        const count = Array.isArray(pData.providers) ? pData.providers.length : 0;
        const availableCount = Number(pData.availableCount ?? 0);
        const discoveryCount = Number(pData.discoveryCount ?? 0);
        const discoveredApiCount = Number(pData.discoveredApiCount ?? 0);
        nextFlags.providerCount = count + discoveryCount;
        const hasAny = count > 0 || discoveryCount > 0;
        const parts: string[] = [];
        if (count > 0) parts.push(`${count} registry provider(s) (${availableCount} live)`);
        if (discoveryCount > 0) parts.push(`${discoveryCount} Free LLM discovery entry(ies)`);
        if (discoveredApiCount > 0) parts.push(`${discoveredApiCount} cataloged row(s)`);
        results.push({
          name: 'Free LLM Provider API and Free API Discovery Agent',
          source: '/api/provider-discovery/status',
          status: hasAny ? 'Healthy' : 'Needs Setup',
          detail: hasAny
            ? `${parts.join(' · ')}.`
            : 'No cached discovery inventory yet — run a scan in Settings.',
          actionLabel: 'Open Settings',
          actionSection: 'settings',
        });
      }
    } catch {
      // Optional probe
    }

    results.push({
      name: 'Local Windows Laptop Agent',
      source: 'http://127.0.0.1:8787',
      status: agentConnected ? 'Healthy' : 'Optional',
      detail: agentConnected
        ? `Live host telemetry connected${agentHostname ? ` (${agentHostname})` : ''}. Allowlisted repairs execute directly.`
        : 'Optional companion Python agent — runs on your Windows laptop. Pair in Host Agent Setup to enable live hardware telemetry and repairs.',
      actionLabel: agentConnected ? 'Device Overview' : 'Host Agent Setup',
      actionSection: 'efx-mod-i',
    });

    try {
      const fxRes = await fetch('/api/laptop-manager/fixer/llm-integrations');
      if (fxRes.ok) {
        const fxData = (await fxRes.json()) as {
          integrations?: Array<{ key: string; provider: string; configured: boolean }>;
        };
        setFixerLlms(Array.isArray(fxData.integrations) ? fxData.integrations : []);
      }
    } catch {
      // Optional probe
    }

    setSetupFlags(nextFlags);
    setProbes(results);
    setLastScanned(new Date().toLocaleTimeString());
    setIsScanning(false);
  }, [agentConnected, agentHostname]);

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

  const handlePlaybookAction = (pb: ItRepairPlaybook) => {
    if (pb.actionType === 'verify-keys') {
      void handleVerifyCoreKeys();
    } else if (pb.actionType === 'focus-mcp') {
      mcpInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      window.setTimeout(() => mcpInputRef.current?.focus(), 200);
    } else if (pb.targetSection === 'efx-mod-i') {
      openDeviceTab(agentConnected ? 'overview' : 'settings');
    } else if (pb.targetSection) {
      onNavigate(pb.targetSection);
    }
  };

  const healthyCount = probes.filter((p) => p.status === 'Healthy').length;
  const setupNeededCount = probes.filter(
    (p) => p.status === 'Needs Setup' || p.status === 'Optional'
  ).length;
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
      id: 'chk-supabase',
      label: 'Supabase Database (RLS Enabled)',
      detail: setupFlags.supabaseReady
        ? 'All connected Supabase tables verified with Row Level Security.'
        : 'Check Supabase credentials and table RLS status.',
      done: setupFlags.supabaseReady,
      actionLabel: 'Re-check',
      actionSection: 'diagnostics',
    },
    {
      id: 'chk-sheets',
      label: 'Google Sheets Sync',
      detail: setupFlags.sheetsSynced
        ? 'Environment OpenClaw - LLM sheet is synced.'
        : 'Sync Google Sheets from Settings → API Integrations.',
      done: setupFlags.sheetsSynced,
      actionLabel: 'Settings',
      actionSection: 'settings',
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
      id: 'chk-mcp',
      label: 'MCP Server HTTPS Endpoint',
      detail: mcpResult?.ok
        ? `Last probe succeeded: ${mcpResult.message}`
        : 'Optional — test any external HTTPS MCP server URL with the live probe.',
      done: Boolean(mcpResult?.ok),
      optional: true,
      actionLabel: 'Probe URL',
      actionType: 'focus-mcp',
    },
    {
      id: 'chk-laptop',
      label: 'Windows Companion Laptop Agent',
      detail: agentConnected
        ? `Connected${agentHostname ? ` to ${agentHostname}` : ''} — live telemetry & execution active.`
        : 'Optional — install Python agent on your laptop for live hardware stats.',
      done: agentConnected,
      optional: true,
      actionLabel: agentConnected ? 'Device Overview' : 'Host Agent Setup',
      actionSection: 'efx-mod-i',
    },
  ];

  const requiredChecklist = setupChecklist.filter((c) => !c.optional);
  const completedRequiredCount = requiredChecklist.filter((c) => c.done).length;
  const pendingOptionalCount = setupChecklist.filter((c) => c.optional && !c.done).length;

  return (
    <div className="space-y-4">
      <section
        className={`rounded-2xl p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 border ${
          embedded
            ? light
              ? 'bg-white border-slate-200'
              : 'bg-[#0b1836] border-white/10'
            : 'panel-surface'
        }`}
      >
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Wrench className="w-4 h-4 text-cyan-300" />
            <h2 className={`text-base font-bold tracking-tight ${light ? 'text-slate-900' : 'text-white'}`}>
              Platform Diagnostics &amp; Live Probes
            </h2>
            <span
              className={`px-2.5 py-0.5 rounded-full text-[11px] font-mono border ${
                coreReady
                  ? 'bg-emerald-500/15 text-emerald-300 border-emerald-400/35'
                  : 'bg-amber-500/15 text-amber-300 border-amber-400/35'
              }`}
            >
              {coreReady ? 'Live Verified' : 'Needs Setup'}
            </span>
          </div>
          <p className={`text-xs ${light ? 'text-slate-600' : 'text-slate-400'}`}>
            Live backend, Supabase, Google Sheets, external API, AI key, MCP, and Telegram probes.
            {lastScanned ? ` · Last check: ${lastScanned}` : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void handleVerifyCoreKeys()}
            disabled={isVerifyingKeys}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-emerald-500/15 border border-emerald-400/35 text-emerald-300 hover:bg-emerald-500/25 disabled:opacity-50"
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
            onClick={() => openDeviceTab('fix-repair')}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-cyan-500 text-slate-950 hover:bg-cyan-400"
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>AI Fix &amp; Repair</span>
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

      {/* Fixer Agentic Remediation Card */}
      <section className="panel-surface rounded-2xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 border border-amber-400/25">
        <div className="space-y-1.5 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <Wrench className="w-4 h-4 text-amber-300" />
            <h3 className="text-sm font-semibold text-white">Fixer</h3>
            <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-sky-500/15 text-sky-300 border border-sky-400/30">
              claw-fix-01
            </span>
            <span className="px-2 py-0.5 rounded text-[10px] font-medium bg-amber-500/15 text-amber-300 border border-amber-400/30">
              OpenClaw Remediation Agent
            </span>
            <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-emerald-500/15 text-emerald-300 border border-emerald-400/30">
              {fixerLlms.filter((l) => l.configured).length}/{fixerLlms.length} LLM APIs Ready
            </span>
          </div>
          <p className="text-xs text-slate-400 leading-relaxed">
            Runs the 8-step OpenClaw loop (Analyze → Plan → Execute → Observe → Evaluate → Correct → Validate → Report) using LLM APIs assigned in Settings → API Integrations, proposing strictly allowlisted fixes.
          </p>
          {fixerLlms.length > 0 && (
            <div className="flex flex-wrap gap-1.5 pt-0.5">
              {fixerLlms.map((llm) => (
                <span
                  key={llm.key}
                  className={`px-2 py-0.5 rounded text-[10px] font-mono border ${
                    llm.configured
                      ? 'bg-emerald-500/10 text-emerald-300 border-emerald-400/30'
                      : 'bg-white/[0.04] text-slate-400 border-white/10'
                  }`}
                >
                  {llm.provider} · {llm.key}
                </span>
              ))}
            </div>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('settings')}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium bg-[#0f2148] border border-white/15 text-slate-200 hover:border-cyan-400/50"
          >
            <KeyRound className="w-3.5 h-3.5" />
            <span>LLM API Settings</span>
          </button>
          <button
            type="button"
            onClick={() => openDeviceTab('fixer')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-amber-500 text-slate-950 hover:bg-amber-400"
          >
            <Wrench className="w-3.5 h-3.5" />
            <span>Open Fixer Agent</span>
          </button>
        </div>
      </section>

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
                      onClick={() =>
                        probe.actionSection === 'efx-mod-i'
                          ? openDeviceTab(agentConnected ? 'overview' : 'settings')
                          : onNavigate(probe.actionSection!)
                      }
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
                    : probe.status === 'Optional'
                    ? 'bg-sky-500/10 text-sky-200 border-sky-400/30'
                    : probe.status === 'Needs Setup'
                    ? 'bg-amber-500/15 text-amber-200 border-amber-400/30'
                    : 'bg-rose-500/15 text-rose-300 border-rose-400/30'
                }`}
              >
                {probe.status === 'Healthy' ? (
                  <CheckCircle2 className="w-3 h-3" />
                ) : probe.status === 'Optional' ? (
                  <PlugZap className="w-3 h-3" />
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
              {completedRequiredCount}/{requiredChecklist.length} Core Ready
              {pendingOptionalCount > 0 ? ` · ${pendingOptionalCount} Optional` : ''}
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
                  ) : item.optional ? (
                    <PlugZap className="w-4 h-4 text-sky-300 shrink-0 mt-0.5" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
                  )}
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="text-xs font-semibold text-white">{item.label}</p>
                      {item.optional && !item.done && (
                        <span className="px-1.5 py-0.5 rounded text-[9.5px] font-mono bg-sky-500/10 text-sky-200 border border-sky-400/25">
                          Optional
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-400">{item.detail}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (item.actionType === 'verify-keys') {
                      void handleVerifyCoreKeys();
                    } else if (item.actionType === 'focus-mcp') {
                      mcpInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                      window.setTimeout(() => mcpInputRef.current?.focus(), 200);
                    } else if (item.actionSection === 'diagnostics') {
                      void runReadOnlyChecks();
                    } else if (item.actionSection === 'efx-mod-i') {
                      openDeviceTab(agentConnected ? 'overview' : 'settings');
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

          <div className="rounded-xl bg-[#050c1d] border border-white/[0.08] p-3 text-[11px] text-slate-400 space-y-1.5">
            <p className="font-semibold text-slate-200">Quick Reference Endpoints</p>
            <p className="font-mono text-cyan-300/90 truncate">Local: http://127.0.0.1:3000/api/health</p>
            <button
              type="button"
              onClick={() => {
                setMcpUrl('https://elfabrix.com/api/health');
                mcpInputRef.current?.focus();
              }}
              className="font-mono text-sky-300/90 hover:text-sky-200 hover:underline truncate block text-left"
              title="Use this URL in the MCP probe"
            >
              External: https://elfabrix.com/api/health
            </button>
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

      {/* Single source of truth handoff to AI Fix & Repair (no duplicate queue) */}
      <section className="panel-surface rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-sm font-semibold text-white flex items-center gap-2">
            <Database className="w-4 h-4 text-cyan-300" />
            Unified Repair Queue &amp; Execution
          </h2>
          <p className="text-xs text-slate-400">
            All {counts ? counts.allowlistCount : 20} allowlisted repair actions, the{' '}
            <strong className="text-slate-200">
              {counts ? counts.repairs : 0} ticket(s)
            </strong>{' '}
            ({counts ? counts.pendingApprovals : 0} pending approval), and the 8-step recovery sequence live in one place under{' '}
            <strong className="text-cyan-300">AI Fix &amp; Repair</strong> so approved actions actually execute on your paired host agent.
          </p>
        </div>
        <button
          type="button"
          onClick={() => openDeviceTab('fix-repair')}
          className="shrink-0 inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-cyan-500 text-slate-950 hover:bg-cyan-400"
        >
          <Wrench className="w-3.5 h-3.5" />
          <span>Open AI Fix &amp; Repair</span>
        </button>
      </section>
    </div>
  );
}
