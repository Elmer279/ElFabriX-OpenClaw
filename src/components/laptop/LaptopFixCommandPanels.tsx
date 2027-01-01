import React, { useEffect, useMemo, useState } from 'react';
import {
  Bot,
  CalendarClock,
  CheckCircle2,
  Download,
  Loader2,
  Lock,
  Send,
  ShieldAlert,
  ShieldCheck,
  Terminal,
  Wrench,
} from 'lucide-react';
import {
  LAPTOP_ALLOWLIST_ACTIONS,
  LAPTOP_EXAMPLE_COMMANDS,
  LAPTOP_REPAIR_CATEGORIES,
  type LaptopActivityLog,
  type LaptopCommandResult,
  type LaptopRepairCategory,
  type LaptopRepairTicket,
  type LaptopScheduleItem,
  type LaptopTelegramSettings,
} from '../../data/laptopManagerData';
import { DIAGNOSTIC_RECOVERY_STEPS } from '../../data/commandCenterSync';
import { cardClass, mutedText, subCardClass } from './LaptopOpsPanels';

export function LaptopFixRepairPanel({
  light,
  agentConnected,
  repairs,
  runningActionId,
  onQueueRepair,
  onApproveRepair,
  onRejectRepair,
  onRunAction,
  onOpenFixer,
}: {
  light: boolean;
  agentConnected: boolean;
  repairs: LaptopRepairTicket[];
  runningActionId: string | null;
  onQueueRepair: (actionId: string) => void;
  onApproveRepair: (ticket: LaptopRepairTicket, createRestorePoint: boolean) => void;
  onRejectRepair: (ticket: LaptopRepairTicket) => void;
  onRunAction: (actionId: string) => void;
  onOpenFixer?: () => void;
}) {
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [createRestorePoint, setCreateRestorePoint] = useState(true);

  const utilities = useMemo(() => {
    return selectedCategory === 'All'
      ? LAPTOP_ALLOWLIST_ACTIONS
      : LAPTOP_ALLOWLIST_ACTIONS.filter((a) => a.category === selectedCategory);
  }, [selectedCategory]);

  return (
    <div className="space-y-4">
      <div className={`${cardClass(light)} p-5 space-y-4`}>
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold flex items-center gap-2">
              <Wrench className="w-4 h-4 text-sky-400" />
              AI Fix &amp; Repair Center
            </h3>
            <p className={`text-xs ${mutedText(light)} mt-0.5`}>
              Workflow: MONITOR → DETECT → ANALYZE → DIAGNOSE → RECOMMEND → REPAIR → VERIFY → REPORT. Sensitive utilities require explicit approval.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            {onOpenFixer && (
              <button
                type="button"
                onClick={onOpenFixer}
                className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-amber-500 text-slate-950 hover:bg-amber-400 inline-flex items-center gap-1.5"
              >
                <Bot className="w-3.5 h-3.5" />
                <span>Run Fixer Agent</span>
              </button>
            )}
            <label className="inline-flex items-center gap-2 text-xs cursor-pointer shrink-0">
              <input
                type="checkbox"
                checked={createRestorePoint}
                onChange={(e) => setCreateRestorePoint(e.target.checked)}
                className="accent-sky-400 w-4 h-4"
              />
              <span>Create Windows Restore Point before system repairs</span>
            </label>
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {['All', ...LAPTOP_REPAIR_CATEGORIES].map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`px-2.5 py-1 rounded-md text-[11px] font-medium border ${
                selectedCategory === cat
                  ? 'bg-sky-500/20 border-sky-400 text-sky-400'
                  : light
                  ? 'border-slate-300 text-slate-600'
                  : 'border-white/10 text-slate-400 hover:text-white'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
          {utilities.map((util) => (
            <div key={util.id} className={`${subCardClass(light)} p-3.5 flex flex-col justify-between gap-2.5`}>
              <div className="space-y-1">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-xs font-semibold">{util.label}</p>
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-medium shrink-0 ${
                      util.riskLevel === 'safe_auto'
                        ? 'bg-emerald-500/15 text-emerald-400'
                        : 'bg-amber-500/15 text-amber-400'
                    }`}
                  >
                    {util.riskLevel === 'safe_auto' ? 'Safe Auto' : 'Approval'}
                  </span>
                </div>
                <p className={`text-[11px] ${mutedText(light)}`}>{util.description}</p>
                <p className="text-[10.5px] font-mono text-sky-400 truncate">{util.commandPreview}</p>
              </div>
              <button
                type="button"
                disabled={Boolean(runningActionId)}
                onClick={() =>
                  util.riskLevel === 'safe_auto' && agentConnected
                    ? onRunAction(util.id)
                    : onQueueRepair(util.id)
                }
                className="w-full py-1.5 rounded-lg text-xs font-semibold border border-sky-400/40 text-sky-400 hover:bg-sky-500/10 disabled:opacity-45"
              >
                {util.riskLevel === 'safe_auto' && agentConnected
                  ? 'Run Safe Diagnostic'
                  : 'Queue Repair Ticket'}
              </button>
            </div>
          ))}
        </div>
      </div>

      <div className={`${cardClass(light)} p-5 space-y-3`}>
        <h3 className="text-sm font-semibold">Repair Queue &amp; Verified History ({repairs.length})</h3>
        {repairs.length === 0 ? (
          <p className={`text-xs ${mutedText(light)}`}>
            No repair tickets queued yet. Select a utility above or ask the AI Command Center to diagnose issues.
          </p>
        ) : (
          <div className="space-y-2.5">
            {repairs.map((ticket) => (
              <div key={ticket.id} className={`${subCardClass(light)} p-4 space-y-2 text-xs`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-semibold">
                      {ticket.title}{' '}
                      <span className={`font-mono text-[10.5px] font-normal ${mutedText(light)}`}>
                        · {ticket.category}
                      </span>
                    </p>
                    <p className={`text-[11px] ${mutedText(light)}`}>{ticket.rootCause}</p>
                  </div>
                  <span className="px-2 py-0.5 rounded bg-sky-500/15 text-sky-400 font-medium text-[11px]">
                    {ticket.status}
                  </span>
                </div>
                <p className="font-mono text-[11px] text-amber-400">{ticket.commandPreview}</p>
                {ticket.verificationResult && (
                  <p className="text-emerald-400">Verification: {ticket.verificationResult}</p>
                )}
                {(ticket.status === 'Awaiting Approval' || ticket.status === 'Detected') && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    <button
                      type="button"
                      disabled={!agentConnected || Boolean(runningActionId)}
                      onClick={() => onApproveRepair(ticket, createRestorePoint)}
                      className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-500 text-slate-950 disabled:opacity-45"
                    >
                      Approve &amp; Execute
                    </button>
                    <button
                      type="button"
                      onClick={() => onRejectRepair(ticket)}
                      className="px-3 py-1.5 rounded-lg text-xs font-medium border border-rose-400/40 text-rose-400"
                    >
                      Reject
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      <div className={`${cardClass(light)} p-5 space-y-3`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold">Standard 8-Step Recovery Sequence</h3>
          <span className="inline-flex items-center gap-1.5 text-[11px] text-sky-400">
            <ShieldCheck className="w-3.5 h-3.5" /> No arbitrary shell commands allowed
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          {DIAGNOSTIC_RECOVERY_STEPS.map((st) => (
            <div key={st.step} className={`${subCardClass(light)} p-3 space-y-1`}>
              <p className="text-[10.5px] font-mono text-sky-400">
                STEP {st.step} · {st.name.toUpperCase()}
              </p>
              <p className={`text-[11px] leading-relaxed ${mutedText(light)}`}>{st.detail}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function LaptopCommandCenterPanel({
  light,
  agentConnected,
  results,
  submitting,
  onSendCommand,
  onRunAction,
  onQueueRepair,
}: {
  light: boolean;
  agentConnected: boolean;
  results: LaptopCommandResult[];
  submitting: boolean;
  onSendCommand: (command: string) => void;
  onRunAction: (actionId: string) => void;
  onQueueRepair: (actionId: string) => void;
}) {
  const [input, setInput] = useState('');

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || submitting) return;
    onSendCommand(input.trim());
    setInput('');
  };

  return (
    <div className="space-y-4">
      <div className={`${cardClass(light)} p-5 space-y-4`}>
        <div>
          <h3 className="text-sm font-semibold flex items-center gap-2">
            <Bot className="w-4 h-4 text-sky-400" />
            Yoda AI Command Center
          </h3>
          <p className={`text-xs ${mutedText(light)} mt-0.5`}>
            Issue natural-language requests. Agentic Agent <strong className={light ? 'text-slate-900' : 'text-white'}>Yoda</strong> interprets intent, maps strictly to allowlisted utilities, and never executes raw AI shell text.
          </p>
        </div>

        <form onSubmit={submit} className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="e.g. Why is my laptop running slowly?"
            className={`flex-1 h-11 px-4 rounded-xl border text-sm focus:outline-none focus:border-sky-400 ${
              light ? 'bg-white border-slate-300' : 'bg-[#07122a] border-white/15 text-white'
            }`}
          />
          <button
            type="submit"
            disabled={!input.trim() || submitting}
            className="px-5 h-11 rounded-xl text-xs font-semibold bg-gradient-to-r from-blue-600 to-sky-500 text-white disabled:opacity-45 inline-flex items-center justify-center gap-2 shrink-0"
          >
            {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            Ask Yoda
          </button>
        </form>

        <div className="flex flex-wrap gap-1.5">
          {LAPTOP_EXAMPLE_COMMANDS.map((cmd) => (
            <button
              key={cmd}
              type="button"
              onClick={() => onSendCommand(cmd)}
              disabled={submitting}
              className={`px-2.5 py-1 rounded-md text-[11px] border text-left disabled:opacity-45 ${
                light
                  ? 'border-slate-300 hover:bg-slate-100 text-slate-700'
                  : 'border-white/10 hover:bg-white/10 text-slate-300'
              }`}
            >
              {cmd}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-3">
        {results.length === 0 ? (
          <div className={`${cardClass(light)} p-8 text-center text-xs ${mutedText(light)}`}>
            Run any example command above to inspect structured Yoda diagnosis, recommended actions, and verification steps.
          </div>
        ) : (
          results.map((res) => (
            <article key={res.id} className={`${cardClass(light)} p-5 space-y-3 text-xs`}>
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] pb-2">
                <p className="font-semibold text-sm">&ldquo;{res.userCommand}&rdquo;</p>
                <span className="font-mono text-[10.5px] text-sky-400">
                  Module: {res.module}
                </span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className={`${subCardClass(light)} p-3`}>
                  <p className="font-semibold text-sky-400 mb-1">AI Analysis</p>
                  <p className="leading-relaxed">{res.analysis}</p>
                </div>
                <div className={`${subCardClass(light)} p-3`}>
                  <p className="font-semibold text-amber-400 mb-1">Detected Problem</p>
                  <p className="leading-relaxed">{res.detectedProblem}</p>
                </div>
                <div className={`${subCardClass(light)} p-3`}>
                  <p className="font-semibold text-emerald-400 mb-1">Recommended Solution</p>
                  <p className="leading-relaxed">{res.recommendedSolution}</p>
                </div>
                <div className={`${subCardClass(light)} p-3 space-y-1`}>
                  <p className="font-semibold">Execution Status &amp; Verification</p>
                  <p className={mutedText(light)}>{res.executionStatus}</p>
                  <p className="text-emerald-400">{res.verificationResult}</p>
                </div>
              </div>
              {res.blockedItems.length > 0 && (
                <p className="text-rose-400 text-[11px]">
                  Blocked non-allowlisted suggestions: {res.blockedItems.join(', ')}
                </p>
              )}
              {res.proposedActions.length > 0 && (
                <div className="flex flex-wrap gap-2 pt-1">
                  {res.proposedActions.map((act) => (
                    <button
                      key={act.actionId}
                      type="button"
                      onClick={() =>
                        act.riskLevel === 'safe_auto' && agentConnected
                          ? onRunAction(act.actionId)
                          : onQueueRepair(act.actionId)
                      }
                      className={`px-3 py-1.5 rounded-lg font-semibold border ${
                        act.riskLevel === 'safe_auto'
                          ? 'bg-sky-500 border-sky-400 text-slate-950'
                          : 'border-amber-400/50 text-amber-400'
                      }`}
                    >
                      {act.label} ({act.riskLevel === 'safe_auto' ? 'Auto' : 'Approval'})
                    </button>
                  ))}
                </div>
              )}
            </article>
          ))
        )}
      </div>
    </div>
  );
}

export function LaptopAutomationPanel({
  light,
  schedules,
  onSaveSchedules,
}: {
  light: boolean;
  schedules: LaptopScheduleItem[];
  onSaveSchedules: (next: LaptopScheduleItem[]) => void;
}) {
  return (
    <div className={`${cardClass(light)} p-5 space-y-4`}>
      <div>
        <h3 className="text-sm font-semibold flex items-center gap-2">
          <CalendarClock className="w-4 h-4 text-sky-400" />
          Automated Maintenance Schedules
        </h3>
        <p className={`text-xs ${mutedText(light)} mt-0.5`}>
          Configure automated checks and Telegram digest alerts (saved on server).
        </p>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {schedules.map((item) => (
          <div key={item.id} className={`${subCardClass(light)} p-4 space-y-2 text-xs`}>
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="font-semibold">{item.name}</p>
                <p className="font-mono text-[10.5px] text-sky-400">{item.frequencyLabel}</p>
              </div>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={item.enabled}
                  onChange={() =>
                    onSaveSchedules(
                      schedules.map((s) =>
                        s.id === item.id ? { ...s, enabled: !s.enabled } : s
                      )
                    )
                  }
                  className="accent-sky-400 w-4 h-4"
                />
                <span>{item.enabled ? 'On' : 'Off'}</span>
              </label>
            </div>
            <p className={mutedText(light)}>{item.description}</p>
            <label className="inline-flex items-center gap-1.5 text-[11px] cursor-pointer">
              <input
                type="checkbox"
                checked={item.notifyTelegram}
                onChange={() =>
                  onSaveSchedules(
                    schedules.map((s) =>
                      s.id === item.id ? { ...s, notifyTelegram: !s.notifyTelegram } : s
                    )
                  )
                }
                className="accent-emerald-400"
              />
              <span>Notify via Telegram</span>
            </label>
          </div>
        ))}
      </div>
    </div>
  );
}

export function LaptopTelegramPanel({
  light,
  configured,
  settings,
  onSaveSettings,
  onSendTest,
}: {
  light: boolean;
  configured: boolean;
  settings: LaptopTelegramSettings;
  onSaveSettings: (next: LaptopTelegramSettings) => void;
  onSendTest: (title: string, message: string) => Promise<void>;
}) {
  const [testMsg, setTestMsg] = useState('Yoda health check test alert from ElFabriX AI Laptop Manager.');
  const [sending, setSending] = useState(false);

  const toggles: Array<{ key: keyof LaptopTelegramSettings; label: string }> = [
    { key: 'notifyCriticalErrors', label: 'Critical system errors' },
    { key: 'notifyHighResource', label: 'High CPU or RAM consumption' },
    { key: 'notifyLowDisk', label: 'Low disk space warnings' },
    { key: 'notifyLowBattery', label: 'Low battery alerts' },
    { key: 'notifySecurityAlerts', label: 'Security & Defender alerts' },
    { key: 'notifyRepairResults', label: 'Successful and failed repair operations' },
    { key: 'notifyScheduledReports', label: 'Scheduled maintenance reports' },
    { key: 'allowAuthorizedCommands', label: 'Allow authorized Telegram diagnostic commands' },
  ];

  return (
    <div className={`${cardClass(light)} p-5 space-y-4 text-xs`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold">Telegram Bot Notifications</h3>
          <p className={mutedText(light)}>
            Reads <span className="font-mono">TELEGRAM_BOT_TOKEN</span> and <span className="font-mono">TELEGRAM_CHAT_ID</span> strictly from server Secrets.
          </p>
        </div>
        <span
          className={`px-2.5 py-1 rounded-full font-semibold ${
            configured
              ? 'bg-emerald-500/15 text-emerald-400'
              : 'bg-amber-500/15 text-amber-400'
          }`}
        >
          {configured ? 'Configured in Secrets' : 'Setup Needed in Settings → Secrets'}
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        {toggles.map((item) => (
          <label
            key={item.key}
            className={`${subCardClass(light)} p-3 flex items-center justify-between gap-2 cursor-pointer`}
          >
            <span>{item.label}</span>
            <input
              type="checkbox"
              checked={settings[item.key]}
              onChange={() =>
                onSaveSettings({ ...settings, [item.key]: !settings[item.key] })
              }
              className="accent-sky-400 w-4 h-4"
            />
          </label>
        ))}
      </div>

      <div className="flex flex-col sm:flex-row gap-2 pt-2">
        <input
          type="text"
          value={testMsg}
          onChange={(e) => setTestMsg(e.target.value)}
          className={`flex-1 h-10 px-3 rounded-lg border focus:outline-none focus:border-sky-400 ${
            light ? 'bg-white border-slate-300' : 'bg-[#07122a] border-white/15 text-white'
          }`}
        />
        <button
          type="button"
          disabled={sending || !testMsg.trim()}
          onClick={() => {
            setSending(true);
            void onSendTest('Test Notification', testMsg.trim()).finally(() => setSending(false));
          }}
          className="px-4 h-10 rounded-lg font-semibold bg-sky-500 text-slate-950 disabled:opacity-45"
        >
          {sending ? 'Sending…' : 'Send Test Alert'}
        </button>
      </div>
    </div>
  );
}

export function LaptopLogsPanel({
  light,
  logs,
}: {
  light: boolean;
  logs: LaptopActivityLog[];
}) {
  const [kindFilter, setKindFilter] = useState('all');
  const filtered = useMemo(
    () => (kindFilter === 'all' ? logs : logs.filter((l) => l.kind === kindFilter)),
    [logs, kindFilter]
  );

  return (
    <div className={`${cardClass(light)} p-5 space-y-4 text-xs`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold flex items-center gap-2">
          <Terminal className="w-4 h-4 text-sky-400" />
          Activity &amp; Audit Logs ({filtered.length})
        </h3>
        <div className="flex flex-wrap gap-1.5">
          {['all', 'diagnosis', 'repair', 'approval', 'command', 'security', 'telegram', 'schedule'].map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => setKindFilter(k)}
              className={`px-2 py-1 rounded border text-[11px] capitalize ${
                kindFilter === k
                  ? 'bg-sky-500/20 border-sky-400 text-sky-400'
                  : light
                  ? 'border-slate-300'
                  : 'border-white/10 text-slate-400'
              }`}
            >
              {k}
            </button>
          ))}
        </div>
      </div>

      <div className="divide-y divide-white/[0.06] max-h-[520px] overflow-y-auto">
        {filtered.length === 0 ? (
          <p className={`py-8 text-center ${mutedText(light)}`}>No matching audit entries.</p>
        ) : (
          filtered.map((entry) => (
            <div key={entry.id} className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="font-semibold">{entry.action}</p>
                <p className={`${mutedText(light)} truncate`}>{entry.detail}</p>
              </div>
              <div className="flex items-center gap-2 shrink-0 text-[10.5px]">
                <span className="font-mono text-sky-400">{entry.actor}</span>
                <span
                  className={`px-2 py-0.5 rounded font-medium ${
                    entry.status === 'Blocked' || entry.status === 'Failed'
                      ? 'bg-rose-500/15 text-rose-400'
                      : entry.status === 'Pending Approval'
                      ? 'bg-amber-500/15 text-amber-400'
                      : 'bg-emerald-500/15 text-emerald-400'
                  }`}
                >
                  {entry.status}
                </span>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

export function LaptopSettingsPanel({
  light,
  agentUrl,
  agentToken,
  agentConnected,
  agentStatusMessage,
  fixerConnected = true,
  onToggleFixerConnected,
  onOpenFixer,
  onChangeAgentUrl,
  onChangeAgentToken,
  onConnect,
  onDisconnect,
}: {
  light: boolean;
  agentUrl: string;
  agentToken: string;
  agentConnected: boolean;
  agentStatusMessage: string | null;
  fixerConnected?: boolean;
  onToggleFixerConnected?: () => void;
  onOpenFixer?: () => void;
  onChangeAgentUrl: (url: string) => void;
  onChangeAgentToken: (token: string) => void;
  onConnect: () => void;
  onDisconnect: () => void;
}) {
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const [fixerLlms, setFixerLlms] = useState<Array<{ key: string; provider: string; configured: boolean }>>([]);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const res = await fetch('/api/laptop-manager/fixer/llm-integrations');
        if (!res.ok) return;
        const data = (await res.json()) as {
          integrations?: Array<{ key: string; provider: string; configured: boolean }>;
        };
        if (active) setFixerLlms(Array.isArray(data.integrations) ? data.integrations : []);
      } catch {
        // ignore transient error
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const readyLlmCount = fixerLlms.filter((l) => l.configured).length;
  return (
    <div className="space-y-4 text-xs">
      <div className={`${cardClass(light)} p-5 space-y-4`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold flex items-center gap-2">
              <Lock className="w-4 h-4 text-sky-400" />
              Local Windows Agent Pairing
            </h3>
            <p className={mutedText(light)}>
              Session tokens are held strictly in memory — never saved in browser storage or source code.
            </p>
          </div>
          <span
            className={`px-2.5 py-1 rounded-full font-semibold ${
              agentConnected
                ? 'bg-emerald-500/15 text-emerald-400'
                : 'bg-slate-500/15 text-slate-400'
            }`}
          >
            {agentConnected ? 'Connected' : 'Disconnected'}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div>
            <label className="block text-[11px] font-medium mb-1">Local Agent URL</label>
            <input
              type="text"
              value={agentUrl}
              onChange={(e) => onChangeAgentUrl(e.target.value)}
              placeholder="http://127.0.0.1:8787"
              className={`w-full h-10 px-3 rounded-lg border font-mono focus:outline-none focus:border-sky-400 ${
                light ? 'bg-white border-slate-300' : 'bg-[#07122a] border-white/15 text-white'
              }`}
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium mb-1">Session Bearer Token (In-Memory)</label>
            <input
              type="password"
              value={agentToken}
              onChange={(e) => onChangeAgentToken(e.target.value)}
              placeholder="Paste token printed by laptop_agent.py"
              className={`w-full h-10 px-3 rounded-lg border font-mono focus:outline-none focus:border-sky-400 ${
                light ? 'bg-white border-slate-300' : 'bg-[#07122a] border-white/15 text-white'
              }`}
            />
          </div>
        </div>

        {agentStatusMessage && (
          <p className={agentConnected ? 'text-emerald-400' : 'text-amber-400'}>
            {agentStatusMessage}
          </p>
        )}

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={onConnect}
            className="px-4 py-2 rounded-lg font-semibold bg-sky-500 text-slate-950 hover:bg-sky-400"
          >
            Connect &amp; Verify Live Telemetry
          </button>
          {agentConnected && (
            <button
              type="button"
              onClick={onDisconnect}
              className="px-4 py-2 rounded-lg font-medium border border-rose-400/40 text-rose-400"
            >
              Disconnect
            </button>
          )}
        </div>

        {/* Connected OpenClaw Agent: Fixer */}
        <div
          className={`rounded-xl border p-4 space-y-3 ${
            fixerConnected
              ? light
                ? 'border-emerald-300 bg-emerald-50'
                : 'border-emerald-400/30 bg-emerald-500/[0.08]'
              : light
                ? 'border-slate-300 bg-slate-50'
                : 'border-white/10 bg-white/[0.03]'
          }`}
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <Wrench className={`w-4 h-4 shrink-0 ${fixerConnected ? 'text-emerald-400' : 'text-amber-400'}`} />
                <span className="text-xs font-bold">Fixer</span>
                <span className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-sky-500/15 text-sky-400 border border-sky-400/30">
                  claw-fix-01
                </span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-semibold inline-flex items-center gap-1 ${
                    fixerConnected
                      ? 'bg-emerald-500/20 text-emerald-400'
                      : 'bg-slate-500/20 text-slate-400'
                  }`}
                >
                  <CheckCircle2 className="w-3 h-3" />
                  {fixerConnected
                    ? agentConnected
                      ? 'Connected · Streaming Live Host'
                      : 'Connected to Local Agent Bridge'
                    : 'Not Connected'}
                </span>
                {fixerLlms.length > 0 && (
                  <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-amber-500/15 text-amber-300 border border-amber-400/30">
                    {readyLlmCount}/{fixerLlms.length} LLM APIs Ready
                  </span>
                )}
              </div>
              <p className={`text-[11px] leading-relaxed ${mutedText(light)}`}>
                {fixerConnected
                  ? agentConnected
                    ? 'Fixer receives real-time Windows telemetry from this paired host and queues strictly allowlisted repairs behind your approval.'
                    : 'Fixer is bound to this Local Agent bridge and will automatically receive live CPU, RAM, disk, and repair access once laptop_agent.py is paired above.'
                  : 'Connect Fixer so it can read paired host telemetry and propose allowlisted repairs from Diagnostics, Fix & Devices.'}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {onOpenFixer && (
                <button
                  type="button"
                  onClick={onOpenFixer}
                  className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold border ${
                    light
                      ? 'border-slate-300 text-slate-700 hover:bg-white'
                      : 'border-white/15 text-slate-200 hover:bg-white/10'
                  }`}
                >
                  Open Fixer
                </button>
              )}
              {onToggleFixerConnected && (
                <button
                  type="button"
                  onClick={onToggleFixerConnected}
                  className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold ${
                    fixerConnected
                      ? 'border border-rose-400/40 text-rose-400 hover:bg-rose-500/10'
                      : 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                  }`}
                >
                  {fixerConnected ? 'Disconnect Fixer' : 'Connect Fixer'}
                </button>
              )}
            </div>
          </div>
          {fixerLlms.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {fixerLlms.map((llm) => (
                <span
                  key={llm.key}
                  className={`px-2 py-0.5 rounded text-[10px] font-mono border ${
                    llm.configured
                      ? light
                        ? 'bg-white border-emerald-300 text-emerald-800'
                        : 'bg-emerald-500/10 border-emerald-400/30 text-emerald-300'
                      : 'border-white/10 text-slate-400'
                  }`}
                >
                  {llm.provider} · {llm.key}
                </span>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className={`${cardClass(light)} p-5 space-y-3`}>
        <h3 className="text-sm font-semibold">Download Local Windows Agent Bundle</h3>
        <p className={mutedText(light)}>
          Run on your Windows laptop with Python 3.10+. Supports psutil, WMI/CIM, PowerShell, SQLite audit logging, Private Network Access headers, and strict command allowlisting.
        </p>
        <div className="flex flex-wrap gap-2">
          {['laptop_agent.py', 'requirements.txt', 'README.md'].map((file) => (
            <button
              key={file}
              type="button"
              onClick={() => {
                void (async () => {
                  setDownloadError(null);
                  try {
                    const res = await fetch(`/api/laptop-manager/agent-bundle/${file}`);
                    if (!res.ok) throw new Error(`HTTP ${res.status}`);
                    const blob = await res.blob();
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = file;
                    document.body.appendChild(a);
                    a.click();
                    a.remove();
                    URL.revokeObjectURL(url);
                  } catch (err) {
                    setDownloadError(
                      `Could not download ${file} (${err instanceof Error ? err.message : 'network error'}).`
                    );
                  }
                })();
              }}
              className={`px-3.5 py-2 rounded-lg font-medium border inline-flex items-center gap-1.5 ${
                light ? 'border-slate-300 hover:bg-slate-100' : 'border-white/15 hover:bg-white/10'
              }`}
            >
              <Download className="w-3.5 h-3.5 text-sky-400" />
              {file}
            </button>
          ))}
        </div>
        {downloadError && (
          <p className="text-[11px] text-rose-400">{downloadError}</p>
        )}
        <div className={`${subCardClass(light)} p-3 space-y-1.5`}>
          <p className="text-[11px] font-semibold">Windows PowerShell Launch Command (exact origin)</p>
          <pre className="text-[11px] font-mono overflow-x-auto whitespace-pre-wrap break-all select-all">
{`pip install -r requirements.txt
$env:LAPTOP_ALLOWED_ORIGIN="${typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000'}"
python laptop_agent.py`}
          </pre>
          <p className={`text-[10.5px] ${mutedText(light)}`}>
            If Chrome/Edge shows a Local Network Access prompt when connecting from HTTPS, click Allow.
          </p>
        </div>
      </div>

      <div className={`${cardClass(light)} p-5 space-y-3`}>
        <h3 className="text-sm font-semibold flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-emerald-400" />
          Validated Command Allowlist ({LAPTOP_ALLOWLIST_ACTIONS.length} utilities)
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
          {LAPTOP_ALLOWLIST_ACTIONS.map((a) => (
            <div key={a.id} className={`${subCardClass(light)} p-2.5 flex items-center justify-between gap-2`}>
              <div className="min-w-0">
                <p className="font-mono text-[11px] truncate">{a.id}</p>
                <p className={`text-[10.5px] truncate ${mutedText(light)}`}>{a.label}</p>
              </div>
              <span className={`text-[10px] font-medium shrink-0 ${a.riskLevel === 'safe_auto' ? 'text-emerald-400' : 'text-amber-400'}`}>
                {a.riskLevel === 'safe_auto' ? 'Auto' : 'Approval'}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
