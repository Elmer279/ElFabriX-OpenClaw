import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Lock,
  RefreshCw,
  Send,
  ShieldCheck,
} from 'lucide-react';
import type { NavSection } from '../../types';

interface TelegramViewProps {
  onNavigate: (section: NavSection) => void;
}

interface TelegramSettings {
  notifyCriticalErrors: boolean;
  notifyHighResource: boolean;
  notifyLowDisk: boolean;
  notifyLowBattery: boolean;
  notifySecurityAlerts: boolean;
  notifyRepairResults: boolean;
  notifyScheduledReports: boolean;
  allowAuthorizedCommands: boolean;
}

interface TelegramPairingState {
  botUsername: string;
  botId: string;
  userId: string;
  pairingCode: string;
  pairingApproved: boolean;
  botDescription?: string;
  updatedAt?: string;
}

interface TelegramStatusPayload {
  telegramConfigured: boolean;
  telegramBotConfigured: boolean;
  telegramChatConfigured: boolean;
  telegramChatIdSource?: 'env' | 'pairing' | 'none';
  telegramSettings: TelegramSettings;
  telegramPairing?: TelegramPairingState;
}

interface LogEntry {
  id: string;
  time: string;
  severity: string;
  action: string;
  detail: string;
  status: string;
}

const DEFAULT_SETTINGS: TelegramSettings = {
  notifyCriticalErrors: true,
  notifyHighResource: true,
  notifyLowDisk: true,
  notifyLowBattery: true,
  notifySecurityAlerts: true,
  notifyRepairResults: true,
  notifyScheduledReports: false,
  allowAuthorizedCommands: false,
};

const DEFAULT_BOT_DESCRIPTION =
  'I\'m the ElFabriX- The Master. I help with research, analysis, and creative work. When you ask me anything, just say "help" for tools and "read" for files.';

const DEFAULT_PAIRING: TelegramPairingState = {
  botUsername: '@Master_ElFabriX_bot',
  botId: '9132285805',
  userId: '8345352256',
  pairingCode: 'W3BLJ25G',
  pairingApproved: false,
  botDescription: DEFAULT_BOT_DESCRIPTION,
};

export function TelegramView({ onNavigate }: TelegramViewProps) {
  const [status, setStatus] = useState<TelegramStatusPayload | null>(null);
  const [settings, setSettings] = useState<TelegramSettings>(DEFAULT_SETTINGS);
  const [pairing, setPairing] = useState<TelegramPairingState>(DEFAULT_PAIRING);
  const [isSavingPairing, setIsSavingPairing] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [testTitle, setTestTitle] = useState('ElFabriX Command Center Check');
  const [testMessage, setTestMessage] = useState('Diagnostic test notification from ElFabriX Command Center.');
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [lastChecked, setLastChecked] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setIsLoading(true);
    try {
      const [statusRes, logsRes] = await Promise.all([
        fetch('/api/laptop-manager/status'),
        fetch('/api/laptop-manager/logs?kind=telegram'),
      ]);
      if (statusRes.ok) {
        const sData = (await statusRes.json()) as TelegramStatusPayload;
        setStatus(sData);
        if (sData.telegramSettings) setSettings(sData.telegramSettings);
        if (sData.telegramPairing) setPairing(sData.telegramPairing);
      }
      if (logsRes.ok) {
        const lData = (await logsRes.json()) as { logs?: LogEntry[] };
        setLogs(Array.isArray(lData.logs) ? lData.logs.slice(0, 20) : []);
      }
      setLastChecked(new Date().toLocaleTimeString());
    } catch {
      setStatus(null);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const toggleSetting = async (key: keyof TelegramSettings) => {
    const next = { ...settings, [key]: !settings[key] };
    setSettings(next);
    setIsSaving(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/laptop-manager/telegram/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(next),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      setFeedback({ ok: true, text: 'Telegram policy saved on server.' });
    } catch (err: any) {
      setSettings(settings);
      setFeedback({ ok: false, text: err?.message || 'Failed to update settings.' });
    } finally {
      setIsSaving(false);
    }
  };

  const handleCopy = (key: string, value: string) => {
    navigator.clipboard?.writeText(value).catch(() => undefined);
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey(null), 1500);
  };

  const handleSavePairing = async (e?: React.FormEvent, nextApproved?: boolean) => {
    e?.preventDefault();
    const payload: TelegramPairingState = {
      ...pairing,
      pairingApproved: nextApproved ?? pairing.pairingApproved,
    };
    setIsSavingPairing(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/laptop-manager/telegram/pairing', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = (await res.json().catch(() => ({}))) as {
        telegramPairing?: TelegramPairingState;
        error?: string;
      };
      if (!res.ok || !data.telegramPairing) {
        throw new Error(data.error || `HTTP ${res.status}`);
      }
      setPairing(data.telegramPairing);
      setFeedback({ ok: true, text: 'OpenClaw Telegram pairing details saved on server.' });
      await loadData();
    } catch (err: any) {
      setFeedback({ ok: false, text: err?.message || 'Failed to save pairing details.' });
    } finally {
      setIsSavingPairing(false);
    }
  };

  const handleRegeneratePairingCode = async () => {
    setIsSavingPairing(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/laptop-manager/telegram/pairing/regenerate', {
        method: 'POST',
      });
      const data = (await res.json().catch(() => ({}))) as {
        telegramPairing?: TelegramPairingState;
        error?: string;
      };
      if (!res.ok || !data.telegramPairing) {
        throw new Error(data.error || `HTTP ${res.status}`);
      }
      setPairing(data.telegramPairing);
      setFeedback({ ok: true, text: `Generated new pairing code: ${data.telegramPairing.pairingCode}` });
      await loadData();
    } catch (err: any) {
      setFeedback({ ok: false, text: err?.message || 'Failed to regenerate pairing code.' });
    } finally {
      setIsSavingPairing(false);
    }
  };

  const handleSyncDescription = async () => {
    const description = (pairing.botDescription ?? DEFAULT_BOT_DESCRIPTION).trim();
    if (!description) return;
    setIsSavingPairing(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/laptop-manager/telegram/description', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ description }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        botDescription?: string;
        telegramSynced?: boolean;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        throw new Error(data.error || `HTTP ${res.status}`);
      }
      setPairing((prev) => ({
        ...prev,
        botDescription: data.botDescription ?? description,
      }));
      setFeedback({
        ok: Boolean(data.telegramSynced),
        text: data.telegramSynced
          ? 'Bot description saved and synced live to Telegram.'
          : `Bot description saved on server (${data.error || 'Telegram sync pending'}).`,
      });
      await loadData();
    } catch (err: any) {
      setFeedback({ ok: false, text: err?.message || 'Failed to sync bot description.' });
    } finally {
      setIsSavingPairing(false);
    }
  };

  const approvalCommand = pairing.pairingCode.trim()
    ? `openclaw pairing approve telegram ${pairing.pairingCode.trim()}`
    : 'openclaw pairing approve telegram <CODE>';

  const handleSendTest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!testMessage.trim()) return;
    setIsSending(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/laptop-manager/telegram/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: testTitle.trim(), message: testMessage.trim() }),
      });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string; message?: string };
      if (!res.ok || !data.ok) throw new Error(data.error || `HTTP ${res.status}`);
      setFeedback({ ok: true, text: data.message || 'Test alert delivered.' });
      await loadData();
    } catch (err: any) {
      setFeedback({ ok: false, text: err?.message || 'Test send failed.' });
      await loadData();
    } finally {
      setIsSending(false);
    }
  };

  const settingRows: Array<{ key: keyof TelegramSettings; label: string; desc: string }> = [
    { key: 'notifyCriticalErrors', label: 'Critical System Errors', desc: 'Send immediate alert on verified backend or agent failures.' },
    { key: 'notifySecurityAlerts', label: 'Security & Suspicious Activity', desc: 'Escalate Defender, firewall, or unauthorized access warnings.' },
    { key: 'notifyRepairResults', label: 'Diagnostics & Repair Outcomes', desc: 'Report approved recovery execution and post-fix verification.' },
    { key: 'notifyHighResource', label: 'High Resource Pressure', desc: 'Notify when connected host telemetry exceeds thresholds.' },
    { key: 'notifyLowDisk', label: 'Low Disk Space', desc: 'Warn when available storage drops below safe margin.' },
    { key: 'notifyLowBattery', label: 'Low Battery / Power Events', desc: 'Alert when laptop battery or health enters warning state.' },
    { key: 'notifyScheduledReports', label: 'Scheduled Summaries', desc: 'Send recurring operational digest notifications.' },
    { key: 'allowAuthorizedCommands', label: 'Allowlisted Inbound Commands', desc: 'Keep OFF until authorized Telegram user/chat ID allowlist is verified.' },
  ];

  return (
    <div className="space-y-4">
      <section className="panel-surface rounded-2xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Send className="w-5 h-5 text-cyan-300" />
            <h1 className="text-xl font-bold text-white tracking-tight">Telegram Integration (Priority 1)</h1>
            <span
              className={`px-2.5 py-0.5 rounded-full text-[11px] font-mono font-semibold border ${
                status === null
                  ? 'bg-rose-500/15 text-rose-300 border-rose-400/30'
                  : status.telegramConfigured
                  ? 'bg-emerald-500/15 text-emerald-300 border-emerald-400/30'
                  : 'bg-amber-500/15 text-amber-200 border-amber-400/30'
              }`}
            >
              {status === null ? 'Status Unavailable' : status.telegramConfigured ? 'Server Configured' : 'Needs Setup'}
            </span>
            <button
              type="button"
              onClick={() => onNavigate('agents')}
              className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-mono font-medium bg-cyan-500/12 text-cyan-200 border border-cyan-400/30 hover:bg-cyan-500/20 transition-colors"
              title="Open Agent Registry"
            >
              <span>Agent: Hermes · claw-tg-01</span>
            </button>
          </div>
          <p className="text-xs text-slate-400">
            Secure server-side Bot API bridge, notification routing, allowlist safeguards, test alerts, and delivery audit logs.
            {lastChecked ? ` · Last checked: ${lastChecked}` : ''}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void loadData()}
            disabled={isLoading}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-[#0f2148] border border-white/15 text-slate-100 hover:border-cyan-400/50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            <span>Refresh Diagnostics</span>
          </button>
        </div>
      </section>

      {/* Connection Health Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
        <div className="panel-surface rounded-2xl p-4 space-y-1">
          <p className="text-[11px] font-mono uppercase text-slate-400">TELEGRAM_BOT_TOKEN</p>
          <p className="text-sm font-semibold text-white">
            {status === null ? 'Unknown' : status.telegramBotConfigured ? 'Present (Server-Side)' : 'Not Configured'}
          </p>
          <p className="text-[11px] text-slate-400">Stored strictly in environment secrets, never in browser code.</p>
        </div>
        <div className="panel-surface rounded-2xl p-4 space-y-1">
          <p className="text-[11px] font-mono uppercase text-slate-400">TELEGRAM_CHAT_ID</p>
          <p className="text-sm font-semibold text-white">
            {status === null
              ? 'Unknown'
              : status.telegramChatConfigured
              ? 'Present (Server-Side)'
              : status.telegramChatIdSource === 'pairing'
              ? `Paired (${pairing.userId})`
              : 'Not Configured'}
          </p>
          <p className="text-[11px] text-slate-400">Authorized target chat ID for outbound operational alerts.</p>
        </div>
        <div className="panel-surface rounded-2xl p-4 space-y-1">
          <p className="text-[11px] font-mono uppercase text-slate-400">Secret Handling</p>
          <p className="text-sm font-semibold text-emerald-300 inline-flex items-center gap-1.5">
            <Lock className="w-4 h-4" /> Protected Server Only
          </p>
          <p className="text-[11px] text-slate-400">No bot token fields or localStorage storage in the UI.</p>
        </div>
      </div>

      {/* OpenClaw Bot Pairing */}
      <section className="panel-surface rounded-2xl p-5 space-y-4 border border-cyan-400/20">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-0.5">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-semibold text-white">
                OpenClaw Telegram Pairing ({pairing.botUsername || '@Master_ElFabriX_bot'})
              </h2>
              <span
                className={`px-2 py-0.5 rounded-full text-[10.5px] font-semibold border ${
                  pairing.pairingApproved
                    ? 'bg-emerald-500/15 text-emerald-300 border-emerald-400/35'
                    : 'bg-amber-500/15 text-amber-200 border-amber-400/35'
                }`}
              >
                {pairing.pairingApproved ? 'Approved on Host' : 'Pending Host Approval'}
              </span>
            </div>
            <p className="text-[11.5px] text-slate-400">
              Non-secret bot and pairing identifiers linked to your workspace. Bot tokens stay strictly in server environment secrets.
            </p>
          </div>
          {pairing.botUsername && (
            <a
              href={`https://t.me/${pairing.botUsername.replace(/^@/, '')}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-[#0e1f44] border border-sky-400/35 text-sky-200 hover:bg-sky-500/15 shrink-0"
            >
              <span>Open {pairing.botUsername}</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          )}
        </div>

        <form onSubmit={(e) => void handleSavePairing(e)} className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label className="block text-[11px] font-medium text-slate-300 mb-1">Bot Username</label>
            <input
              type="text"
              value={pairing.botUsername}
              onChange={(e) => setPairing({ ...pairing, botUsername: e.target.value })}
              placeholder="@Master_ElFabriX_bot"
              className="w-full h-9 px-3 rounded-lg bg-[#07122a] border border-white/15 text-xs font-mono text-white focus:outline-none focus:border-cyan-400/70"
            />
          </div>
          <div>
            <div className="flex items-center justify-between gap-2 mb-1">
              <label className="block text-[11px] font-medium text-slate-300">Bot ID</label>
              <button
                type="button"
                onClick={() => handleCopy('botId', pairing.botId)}
                className="inline-flex items-center gap-1 text-[10px] text-cyan-300 hover:text-cyan-200"
              >
                {copiedKey === 'botId' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                {copiedKey === 'botId' ? 'Copied' : 'Copy'}
              </button>
            </div>
            <input
              type="text"
              value={pairing.botId}
              onChange={(e) => setPairing({ ...pairing, botId: e.target.value })}
              placeholder="9132285805"
              className="w-full h-9 px-3 rounded-lg bg-[#07122a] border border-white/15 text-xs font-mono text-white focus:outline-none focus:border-cyan-400/70"
            />
          </div>
          <div>
            <div className="flex items-center justify-between gap-2 mb-1">
              <label className="block text-[11px] font-medium text-slate-300">Telegram User ID (Chat ID)</label>
              <button
                type="button"
                onClick={() => handleCopy('userId', pairing.userId)}
                className="inline-flex items-center gap-1 text-[10px] text-cyan-300 hover:text-cyan-200"
              >
                {copiedKey === 'userId' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                {copiedKey === 'userId' ? 'Copied' : 'Copy'}
              </button>
            </div>
            <input
              type="text"
              value={pairing.userId}
              onChange={(e) => setPairing({ ...pairing, userId: e.target.value })}
              placeholder="8345352256"
              className="w-full h-9 px-3 rounded-lg bg-[#07122a] border border-white/15 text-xs font-mono text-white focus:outline-none focus:border-cyan-400/70"
            />
            {pairing.userId.trim() && pairing.userId.trim() === pairing.botId.trim() && (
              <p className="text-[10.5px] text-amber-300 mt-1">
                Matches Bot ID — use your personal Telegram Chat ID instead.
              </p>
            )}
          </div>
          <div>
            <div className="flex items-center justify-between gap-2 mb-1">
              <label className="block text-[11px] font-medium text-slate-300">Pairing Code</label>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={isSavingPairing}
                  onClick={() => void handleRegeneratePairingCode()}
                  className="inline-flex items-center gap-1 text-[10px] text-sky-300 hover:text-sky-200 disabled:opacity-50"
                >
                  <RefreshCw className="w-3 h-3" />
                  Regenerate
                </button>
                <button
                  type="button"
                  onClick={() => handleCopy('code', pairing.pairingCode)}
                  className="inline-flex items-center gap-1 text-[10px] text-cyan-300 hover:text-cyan-200"
                >
                  {copiedKey === 'code' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                  {copiedKey === 'code' ? 'Copied' : 'Copy'}
                </button>
              </div>
            </div>
            <input
              type="text"
              value={pairing.pairingCode}
              onChange={(e) => setPairing({ ...pairing, pairingCode: e.target.value })}
              placeholder="W3BLJ25G"
              className="w-full h-9 px-3 rounded-lg bg-[#07122a] border border-white/15 text-xs font-mono text-white focus:outline-none focus:border-cyan-400/70"
            />
          </div>

          <div className="md:col-span-2 lg:col-span-4 space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="block text-[11px] font-medium text-slate-300">
                Bot Description (Telegram Profile)
              </label>
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-mono text-slate-500">
                  {(pairing.botDescription ?? DEFAULT_BOT_DESCRIPTION).length}/512
                </span>
                <button
                  type="button"
                  onClick={() =>
                    handleCopy('desc', pairing.botDescription ?? DEFAULT_BOT_DESCRIPTION)
                  }
                  className="inline-flex items-center gap-1 text-[10px] text-cyan-300 hover:text-cyan-200"
                >
                  {copiedKey === 'desc' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                  {copiedKey === 'desc' ? 'Copied' : 'Copy'}
                </button>
                <button
                  type="button"
                  disabled={isSavingPairing}
                  onClick={() => void handleSyncDescription()}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[10.5px] font-semibold bg-sky-500/20 border border-sky-400/35 text-sky-200 hover:bg-sky-500/30 disabled:opacity-50"
                >
                  <Send className="w-3 h-3" />
                  Sync to Telegram
                </button>
              </div>
            </div>
            <textarea
              rows={2}
              maxLength={512}
              value={pairing.botDescription ?? DEFAULT_BOT_DESCRIPTION}
              onChange={(e) => setPairing({ ...pairing, botDescription: e.target.value })}
              className="w-full px-3 py-2 rounded-lg bg-[#07122a] border border-white/15 text-xs text-white focus:outline-none focus:border-cyan-400/70 resize-none"
            />
          </div>

          <div className="md:col-span-2 lg:col-span-4 rounded-xl bg-[#050c1d] border border-white/10 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="min-w-0 space-y-0.5">
              <p className="text-[10.5px] text-slate-400">
                Run this on the machine hosting your OpenClaw gateway to approve pairing:
              </p>
              <code className="block text-xs font-mono text-cyan-200 break-all">
                {approvalCommand}
              </code>
            </div>
            <button
              type="button"
              onClick={() => handleCopy('cmd', approvalCommand)}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-semibold bg-[#0e1f44] border border-sky-400/35 text-sky-200 hover:bg-sky-500/15 shrink-0"
            >
              {copiedKey === 'cmd' ? <Check className="w-3.5 h-3.5 text-emerald-300" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedKey === 'cmd' ? 'Copied' : 'Copy Command'}</span>
            </button>
          </div>

          <div className="md:col-span-2 lg:col-span-4 flex flex-wrap items-center justify-between gap-2 pt-1">
            <p className="text-[11px] text-amber-200/90">
              Security reminder: rotate your bot token via <span className="font-mono">@BotFather</span> if it ever appeared in a screenshot, and set <span className="font-mono">TELEGRAM_BOT_TOKEN</span> only in server environment secrets.
            </p>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={isSavingPairing}
                onClick={() => void handleSavePairing(undefined, !pairing.pairingApproved)}
                className="px-3 py-1.5 rounded-lg text-xs font-medium border border-emerald-400/35 text-emerald-200 hover:bg-emerald-500/15 disabled:opacity-50"
              >
                {pairing.pairingApproved ? 'Mark Pending' : 'Mark Approved on Host'}
              </button>
              <button
                type="submit"
                disabled={isSavingPairing}
                className="px-4 py-1.5 rounded-lg text-xs font-semibold bg-cyan-500 text-slate-950 hover:bg-cyan-400 disabled:opacity-50"
              >
                {isSavingPairing ? 'Saving…' : 'Save Pairing Details'}
              </button>
            </div>
          </div>
        </form>
      </section>

      {/* Main Split: Test Sender + Policy Controls */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <section className="lg:col-span-5 panel-surface rounded-2xl p-5 space-y-4">
          <h2 className="text-sm font-semibold text-white">Send Test Notification</h2>
          <form onSubmit={handleSendTest} className="space-y-3">
            <div>
              <label className="block text-[11px] font-medium text-slate-300 mb-1">Alert Title</label>
              <input
                type="text"
                value={testTitle}
                onChange={(e) => setTestTitle(e.target.value)}
                maxLength={120}
                className="w-full h-9 px-3 rounded-lg bg-[#07122a] border border-white/15 text-xs text-white focus:outline-none focus:border-cyan-400/70"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-300 mb-1">Message Body</label>
              <textarea
                rows={4}
                value={testMessage}
                onChange={(e) => setTestMessage(e.target.value)}
                maxLength={3500}
                className="w-full p-3 rounded-lg bg-[#07122a] border border-white/15 text-xs text-white focus:outline-none focus:border-cyan-400/70"
              />
            </div>
            <button
              type="submit"
              disabled={isSending || !testMessage.trim()}
              className="w-full inline-flex items-center justify-center gap-2 h-10 rounded-xl text-xs font-semibold bg-cyan-500 text-slate-950 hover:bg-cyan-400 disabled:opacity-50"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{isSending ? 'Delivering…' : 'Send Test via Bot API'}</span>
            </button>
          </form>

          {feedback && (
            <div
              className={`rounded-lg px-3 py-2 text-xs border flex items-start gap-2 ${
                feedback.ok
                  ? 'bg-emerald-500/10 border-emerald-400/30 text-emerald-200'
                  : 'bg-rose-500/10 border-rose-400/30 text-rose-200'
              }`}
            >
              {feedback.ok ? <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" /> : <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />}
              <span>{feedback.text}</span>
            </div>
          )}

          <div className="rounded-xl bg-[#07142e] border border-white/10 p-3.5 space-y-1.5 text-[11px] text-slate-300">
            <p className="font-semibold text-white flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-cyan-300" /> Setup Environment Keys (Placeholders)
            </p>
            <p className="font-mono text-cyan-200/90">TELEGRAM_BOT_TOKEN=</p>
            <p className="font-mono text-cyan-200/90">TELEGRAM_CHAT_ID=</p>
            <p className="text-slate-400 pt-1">
              Add these in server environment secrets. Treat all inbound Telegram text as untrusted input; never allow it to run shell commands or override policy.
            </p>
          </div>
        </section>

        <section className="lg:col-span-7 panel-surface rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-white">Alert Routing &amp; Command Policy</h2>
            {isSaving && <span className="text-[11px] font-mono text-cyan-300">Saving…</span>}
          </div>

          <div className="divide-y divide-white/[0.06]">
            {settingRows.map((row) => (
              <label key={row.key} className="py-3 flex items-start justify-between gap-4 cursor-pointer">
                <div>
                  <p className="text-xs font-semibold text-white">{row.label}</p>
                  <p className="text-[11px] text-slate-400 mt-0.5">{row.desc}</p>
                </div>
                <input
                  type="checkbox"
                  checked={settings[row.key]}
                  onChange={() => void toggleSetting(row.key)}
                  className="mt-1 h-4 w-4 accent-cyan-400 shrink-0"
                />
              </label>
            ))}
          </div>
        </section>
      </div>

      {/* Delivery Audit History */}
      <section className="panel-surface rounded-2xl overflow-hidden">
        <div className="px-5 py-3 border-b border-white/[0.08] flex items-center justify-between">
          <h2 className="text-sm font-semibold text-white">Telegram Delivery Audit Log</h2>
          <span className="text-[11px] font-mono text-slate-400">{logs.length} record(s)</span>
        </div>
        {logs.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-400">
            No Telegram delivery attempts recorded yet.
          </div>
        ) : (
          <div className="divide-y divide-white/[0.06]">
            {logs.map((entry) => (
              <div key={entry.id} className="px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                <div className="space-y-0.5 min-w-0">
                  <p className="font-semibold text-white truncate">{entry.action}</p>
                  <p className="text-slate-400 truncate">{entry.detail}</p>
                </div>
                <div className="flex items-center gap-2.5 shrink-0 font-mono text-[11px]">
                  <span
                    className={`px-2 py-0.5 rounded border ${
                      entry.status === 'Completed'
                        ? 'bg-emerald-500/15 text-emerald-300 border-emerald-400/30'
                        : 'bg-rose-500/15 text-rose-300 border-rose-400/30'
                    }`}
                  >
                    {entry.status}
                  </span>
                  <span className="text-slate-500">{entry.time}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
