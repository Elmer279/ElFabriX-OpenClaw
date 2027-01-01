import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Brain,
  CheckCircle2,
  Cpu,
  KeyRound,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Wrench,
  Zap,
} from 'lucide-react';
import { OPENCLAW_AGENT_PROFILES, OPENCLAW_LOOP_STEPS } from '../../data/openClawAgentProfiles';
import type {
  FixerLlmIntegration,
  FixerLoopStep,
  FixerRunResult,
  LaptopRepairTicket,
  LaptopTelemetrySnapshot,
} from '../../data/laptopManagerData';
import type { NavSection } from '../../types';
import { cardClass, mutedText, subCardClass } from './LaptopOpsPanels';

interface FixerAgentPanelProps {
  light: boolean;
  agentConnected: boolean;
  telemetry: LaptopTelemetrySnapshot | null;
  repairs: LaptopRepairTicket[];
  runningActionId: string | null;
  onRunAction: (actionId: string) => void;
  onQueueRepair: (actionId: string) => void;
  onNavigate?: (section: NavSection) => void;
  onOpenFixRepair: () => void;
}

const FIXER_PRESETS: string[] = [
  'Audit platform health probes and propose minimal allowlisted fixes.',
  'Diagnose sluggish performance and high memory usage safely.',
  'Check network connectivity, DNS health, and security posture.',
  'Inspect current repair queue and plan post-fix verification steps.',
];

interface LiveProbeLite {
  name: string;
  status: string;
  detail: string;
}

export function FixerAgentPanel({
  light,
  agentConnected,
  telemetry,
  repairs,
  runningActionId,
  onRunAction,
  onQueueRepair,
  onNavigate,
  onOpenFixRepair,
}: FixerAgentPanelProps) {
  const profile = OPENCLAW_AGENT_PROFILES['ag-fixer'];
  const [integrations, setIntegrations] = useState<FixerLlmIntegration[]>([]);
  const [loadingIntegrations, setLoadingIntegrations] = useState(true);
  const [selectedKey, setSelectedKey] = useState<string>('auto');
  const [mission, setMission] = useState('');
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<FixerRunResult[]>([]);
  const [showProfileDetails, setShowProfileDetails] = useState(false);

  const loadIntegrations = useCallback(async () => {
    setLoadingIntegrations(true);
    try {
      const res = await fetch('/api/laptop-manager/fixer/llm-integrations');
      if (!res.ok) return;
      const data = (await res.json()) as { integrations?: FixerLlmIntegration[] };
      setIntegrations(Array.isArray(data.integrations) ? data.integrations : []);
    } catch {
      // keep existing list
    } finally {
      setLoadingIntegrations(false);
    }
  }, []);

  useEffect(() => {
    void loadIntegrations();
  }, [loadIntegrations]);

  const fetchLiveProbesSummary = async (): Promise<LiveProbeLite[]> => {
    const out: LiveProbeLite[] = [];
    const safeFetch = async (url: string) => {
      try {
        const res = await fetch(url);
        return res.ok ? await res.json() : null;
      } catch {
        return null;
      }
    };

    const [health, laptop, secrets] = await Promise.all([
      safeFetch('/api/health'),
      safeFetch('/api/laptop-manager/status'),
      safeFetch('/api/secrets/status'),
    ]);

    out.push({
      name: 'Command Center Backend API',
      status: health ? 'Healthy' : 'Unavailable',
      detail: health?.counts
        ? `${health.counts.agents ?? 0} agents · ${health.counts.tasks ?? 0} tasks · ${health.counts.workflows ?? 0} workflows`
        : health
          ? 'Backend reachable'
          : 'Unreachable',
    });

    if (laptop) {
      out.push({
        name: 'ElFabriX AI & Repair Bridge',
        status: laptop.geminiConfigured ? 'Healthy' : 'Needs Setup',
        detail: `${laptop.allowlistCount ?? 0} allowlisted actions · ${laptop.counts?.pendingApprovals ?? 0} pending approvals`,
      });
      out.push({
        name: 'Telegram Bot Bridge',
        status: laptop.telegramConfigured ? 'Healthy' : 'Needs Setup',
        detail: laptop.telegramConfigured ? 'Configured' : 'Needs TELEGRAM_BOT_TOKEN / pairing',
      });
    }

    if (secrets) {
      out.push({
        name: 'API Integrations & Secrets Vault',
        status: Number(secrets.configuredCount ?? 0) > 0 ? 'Healthy' : 'Needs Setup',
        detail: `${secrets.configuredCount ?? 0}/${secrets.total ?? 0} keys configured`,
      });
    }

    out.push({
      name: 'Local Windows Laptop Agent',
      status: agentConnected ? 'Healthy' : 'Optional',
      detail: agentConnected
        ? `Connected (${telemetry?.hostname || 'host'})`
        : 'Not paired — hardware telemetry unavailable',
    });

    return out;
  };

  const handleRunFixer = async (overrideMission?: string) => {
    const promptText = (overrideMission ?? mission).trim();
    if (!promptText || running) return;
    setRunning(true);
    setError(null);
    try {
      const probes = await fetchLiveProbesSummary();
      const res = await fetch('/api/laptop-manager/fixer/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mission: promptText,
          preferredKey: selectedKey === 'auto' ? '' : selectedKey,
          agentConnected,
          telemetry,
          probes,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || `Fixer run failed (HTTP ${res.status}).`);
        return;
      }
      setResults((prev) => [data as FixerRunResult, ...prev]);
      if (!overrideMission) setMission('');
    } catch {
      setError('Could not reach Fixer backend endpoint (/api/laptop-manager/fixer/run).');
    } finally {
      setRunning(false);
    }
  };

  const configuredCount = integrations.filter((i) => i.configured).length;
  const pendingTickets = repairs.filter(
    (r) => r.status === 'Awaiting Approval' || r.status === 'Detected'
  ).length;

  const stepBadgeClass = (status: FixerLoopStep['status']) => {
    if (status === 'completed') return 'bg-emerald-500/15 text-emerald-300 border-emerald-400/35';
    if (status === 'gated') return 'bg-amber-500/15 text-amber-300 border-amber-400/35';
    if (status === 'attention') return 'bg-rose-500/15 text-rose-300 border-rose-400/35';
    return 'bg-slate-500/15 text-slate-300 border-slate-400/30';
  };

  return (
    <div className="space-y-4">
      {/* Fixer Identity & LLM API Header Card */}
      <section className={`${cardClass(light)} p-5 space-y-4`}>
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-amber-500/20 border border-amber-400/40 flex items-center justify-center shrink-0">
                <Wrench className="w-4 h-4 text-amber-300" />
              </div>
              <h2 className="text-base font-bold tracking-tight">Fixer</h2>
              <span className="px-2 py-0.5 rounded-md text-[10.5px] font-mono bg-sky-500/15 text-sky-300 border border-sky-400/30">
                claw-fix-01
              </span>
              <span className="px-2 py-0.5 rounded-md text-[10.5px] font-medium bg-emerald-500/15 text-emerald-300 border border-emerald-400/30">
                OpenClaw Agentic
              </span>
              <span className="px-2 py-0.5 rounded-md text-[10.5px] font-medium bg-amber-500/15 text-amber-300 border border-amber-400/30">
                Approval-Gated
              </span>
            </div>
            <p className={`text-xs leading-relaxed ${mutedText(light)}`}>
              {profile.primaryTask}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowProfileDetails((v) => !v)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium border inline-flex items-center gap-1.5 ${
                light ? 'border-slate-300 hover:bg-slate-100' : 'border-white/15 hover:bg-white/10'
              }`}
            >
              <Brain className="w-3.5 h-3.5 text-cyan-300" />
              <span>{showProfileDetails ? 'Hide Skills & Memory' : 'Skills & Memory'}</span>
            </button>
            <button
              type="button"
              onClick={onOpenFixRepair}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-cyan-500/15 border border-cyan-400/35 text-cyan-300 hover:bg-cyan-500/25 inline-flex items-center gap-1.5"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Repair Queue ({pendingTickets})</span>
            </button>
          </div>
        </div>

        {/* 8-Step OpenClaw Loop Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-1.5">
          {OPENCLAW_LOOP_STEPS.map((step, idx) => (
            <div
              key={step}
              className={`${subCardClass(light)} px-2.5 py-1.5 text-center`}
            >
              <p className="text-[9.5px] font-mono text-sky-400">0{idx + 1}</p>
              <p className="text-[11px] font-semibold">{step}</p>
            </div>
          ))}
        </div>

        {/* Assigned LLM APIs from Settings */}
        <div className={`${subCardClass(light)} p-3.5 space-y-2.5`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <KeyRound className="w-3.5 h-3.5 text-emerald-400" />
              <p className="text-xs font-semibold">
                Assigned LLM APIs from Settings → API Integrations
              </p>
              <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-emerald-500/15 text-emerald-300 border border-emerald-400/30">
                {configuredCount}/{integrations.length} Ready
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void loadIntegrations()}
                disabled={loadingIntegrations}
                className="text-[11px] text-sky-400 hover:underline inline-flex items-center gap-1"
              >
                <RefreshCw className={`w-3 h-3 ${loadingIntegrations ? 'animate-spin' : ''}`} />
                Refresh
              </button>
              {onNavigate && (
                <button
                  type="button"
                  onClick={() => onNavigate('settings')}
                  className="text-[11px] font-semibold text-cyan-300 hover:underline inline-flex items-center gap-1"
                >
                  <span>Manage in Settings</span>
                  <ArrowUpRight className="w-3 h-3" />
                </button>
              )}
            </div>
          </div>

          {integrations.length === 0 ? (
            <p className={`text-[11px] ${mutedText(light)}`}>
              {loadingIntegrations
                ? 'Loading assigned LLM API integrations…'
                : 'No LLM API keys are assigned to Fixer yet. Open Settings → API Integrations to assign one.'}
            </p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {integrations.map((item) => (
                <div
                  key={item.key}
                  className={`px-2.5 py-1.5 rounded-lg border text-[11px] flex items-center gap-2 ${
                    item.configured
                      ? light
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                        : 'bg-emerald-500/10 border-emerald-400/30 text-emerald-200'
                      : light
                        ? 'bg-slate-100 border-slate-200 text-slate-600'
                        : 'bg-white/[0.04] border-white/10 text-slate-400'
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      item.configured ? 'bg-emerald-400' : 'bg-amber-400'
                    }`}
                  />
                  <span className="font-semibold">{item.provider}</span>
                  <span className="font-mono opacity-80">{item.key}</span>
                  <span className="opacity-70 hidden sm:inline">· {item.model}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Collapsible Skills & Built-in Memory */}
        {showProfileDetails && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 pt-1">
            <div className={`${subCardClass(light)} p-3.5 space-y-2`}>
              <p className="text-xs font-semibold flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                OpenClaw Skills ({profile.skills.length})
              </p>
              <div className="space-y-2">
                {profile.skills.map((sk) => (
                  <div key={sk.id} className="text-[11px] space-y-0.5">
                    <p className="font-semibold">
                      {sk.name}{' '}
                      <span className="font-mono text-sky-400 font-normal">({sk.openClawSkill})</span>
                    </p>
                    <p className={mutedText(light)}>{sk.purpose}</p>
                  </div>
                ))}
              </div>
            </div>
            <div className={`${subCardClass(light)} p-3.5 space-y-2`}>
              <p className="text-xs font-semibold flex items-center gap-1.5">
                <Cpu className="w-3.5 h-3.5 text-cyan-300" />
                Built-in Memory ({profile.memoryFilePath})
              </p>
              <div className="space-y-2">
                {profile.memoryEntries.map((mem) => (
                  <div key={mem.id} className="text-[11px] space-y-0.5">
                    <p className="font-semibold">
                      {mem.title}{' '}
                      <span className="font-mono text-[10px] uppercase text-amber-300">
                        [{mem.kind}]
                      </span>
                    </p>
                    <p className={mutedText(light)}>{mem.detail}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Run Fixer Mission Form */}
      <section className={`${cardClass(light)} p-5 space-y-3.5`}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold flex items-center gap-2">
              <Zap className="w-4 h-4 text-amber-300" />
              Dispatch Fixer Agentic Remediation
            </h3>
            <p className={`text-xs ${mutedText(light)} mt-0.5`}>
              Fixer reads live platform probes and paired host telemetry, selects strictly allowlisted repairs, and never executes raw shell commands.
            </p>
          </div>
          <label className="inline-flex items-center gap-2 text-[11px] shrink-0">
            <span className={mutedText(light)}>LLM Route:</span>
            <select
              value={selectedKey}
              onChange={(e) => setSelectedKey(e.target.value)}
              className={`h-8 px-2.5 rounded-lg border text-[11px] font-mono ${
                light
                  ? 'bg-white border-slate-300 text-slate-900'
                  : 'bg-[#07122a] border-white/15 text-white'
              }`}
            >
              <option value="auto">Automatic Fallback ({configuredCount} ready)</option>
              {integrations
                .filter((i) => i.configured)
                .map((i) => (
                  <option key={i.key} value={i.key}>
                    {i.provider} ({i.key})
                  </option>
                ))}
            </select>
          </label>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleRunFixer();
          }}
          className="flex flex-col sm:flex-row gap-2"
        >
          <input
            type="text"
            value={mission}
            onChange={(e) => setMission(e.target.value)}
            placeholder="Describe what Fixer should diagnose, fix, and verify…"
            className={`flex-1 h-11 px-4 rounded-xl border text-sm focus:outline-none focus:border-amber-400 ${
              light ? 'bg-white border-slate-300' : 'bg-[#07122a] border-white/15 text-white'
            }`}
          />
          <button
            type="submit"
            disabled={!mission.trim() || running}
            className="px-5 h-11 rounded-xl text-xs font-semibold bg-amber-500 text-slate-950 hover:bg-amber-400 disabled:opacity-45 inline-flex items-center justify-center gap-2 shrink-0"
          >
            {running ? <Loader2 className="w-4 h-4 animate-spin" /> : <Wrench className="w-4 h-4" />}
            <span>{running ? 'Running 8-Step Loop…' : 'Run Fixer'}</span>
          </button>
        </form>

        <div className="flex flex-wrap gap-1.5">
          {FIXER_PRESETS.map((preset) => (
            <button
              key={preset}
              type="button"
              disabled={running}
              onClick={() => void handleRunFixer(preset)}
              className={`px-2.5 py-1 rounded-md text-[11px] border text-left disabled:opacity-45 ${
                light
                  ? 'border-slate-300 hover:bg-slate-100 text-slate-700'
                  : 'border-white/10 hover:bg-white/10 text-slate-300'
              }`}
            >
              {preset}
            </button>
          ))}
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-xl px-4 py-2.5 text-xs border bg-rose-500/10 border-rose-400/35 text-rose-200 flex items-start gap-2"
          >
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}
      </section>

      {/* Run History & 8-Step Loop Trace */}
      <div className="space-y-3">
        {results.length === 0 ? (
          <div className={`${cardClass(light)} p-8 text-center text-xs ${mutedText(light)}`}>
            Launch any preset above or describe an incident to run Fixer&rsquo;s 8-step OpenClaw remediation loop using your assigned LLM API from Settings.
          </div>
        ) : (
          results.map((res) => (
            <article key={res.id} className={`${cardClass(light)} p-5 space-y-4 text-xs`}>
              <div className="flex flex-wrap items-start justify-between gap-2 border-b border-white/[0.08] pb-3">
                <div className="space-y-0.5">
                  <p className="font-semibold text-sm">&ldquo;{res.mission}&rdquo;</p>
                  <p className={`text-[11px] ${mutedText(light)}`}>
                    {new Date(res.timestamp).toLocaleTimeString()} · Confidence:{' '}
                    <strong className="text-sky-400">{res.confidence}</strong>
                  </p>
                </div>
                <span className="px-2.5 py-1 rounded-md text-[10.5px] font-mono bg-emerald-500/15 text-emerald-300 border border-emerald-400/30">
                  {res.llmUsed.provider} · {res.llmUsed.key}
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className={`${subCardClass(light)} p-3`}>
                  <p className="font-semibold text-amber-400 mb-1">Root Cause Diagnosis</p>
                  <p className="leading-relaxed">{res.rootCause}</p>
                </div>
                <div className={`${subCardClass(light)} p-3`}>
                  <p className="font-semibold text-sky-400 mb-1">Remediation Plan</p>
                  <p className="leading-relaxed">{res.fixPlan}</p>
                </div>
                <div className={`${subCardClass(light)} p-3`}>
                  <p className="font-semibold text-purple-300 mb-1">Self-Correction Check</p>
                  <p className="leading-relaxed">{res.selfCorrection}</p>
                </div>
                <div className={`${subCardClass(light)} p-3`}>
                  <p className="font-semibold text-emerald-400 mb-1">Verification Summary</p>
                  <p className="leading-relaxed">{res.verificationSummary}</p>
                </div>
              </div>

              <div className="space-y-2">
                <p className="text-[11px] font-mono uppercase text-slate-400">
                  8-Step OpenClaw Agentic Trace
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                  {res.loopSteps.map((st, idx) => (
                    <div key={st.step} className={`${subCardClass(light)} p-2.5 space-y-1`}>
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-[10.5px] font-mono font-semibold text-sky-400">
                          {idx + 1}. {st.step}
                        </span>
                        <span
                          className={`px-1.5 py-0.5 rounded text-[9.5px] font-mono border uppercase ${stepBadgeClass(
                            st.status
                          )}`}
                        >
                          {st.status}
                        </span>
                      </div>
                      <p className={`text-[11px] leading-relaxed ${mutedText(light)}`}>
                        {st.summary}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              {res.blockedItems.length > 0 && (
                <p className="text-rose-400 text-[11px]">
                  Blocked non-allowlisted suggestions: {res.blockedItems.join(', ')}
                </p>
              )}

              {res.proposedActions.length > 0 && (
                <div className="space-y-2 pt-1">
                  <p className="text-[11px] font-semibold flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                    Validated Allowlisted Actions
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {res.proposedActions.map((act) => (
                      <button
                        key={act.actionId}
                        type="button"
                        disabled={Boolean(runningActionId)}
                        onClick={() =>
                          act.riskLevel === 'safe_auto' && agentConnected
                            ? onRunAction(act.actionId)
                            : onQueueRepair(act.actionId)
                        }
                        title={act.reason}
                        className={`px-3 py-1.5 rounded-lg font-semibold border disabled:opacity-45 ${
                          act.riskLevel === 'safe_auto'
                            ? 'bg-sky-500 border-sky-400 text-slate-950 hover:bg-sky-400'
                            : 'border-amber-400/50 text-amber-400 hover:bg-amber-500/10'
                        }`}
                      >
                        {act.label} ({act.riskLevel === 'safe_auto' ? 'Auto' : 'Queue Approval'})
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </article>
          ))
        )}
      </div>
    </div>
  );
}
