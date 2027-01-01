import React from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Bell,
  BookOpen,
  Bot,
  Calendar,
  Check,
  CheckCircle2,
  CloudSun,
  Cpu,
  Hourglass,
  LayoutGrid,
  MessageSquare,
  MessageSquareText,
  Mic,
  MicOff,
  Moon,
  Newspaper,
  NotebookPen,
  Send,
  Settings,
  Sparkles,
  Square,
  Sun,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type {
  ActivityEvent,
  AgentRecord,
  AgentTask,
  NavSection,
  ProjectApplication,
} from '../types';
import type { ApprovalItem, OrbState } from '../data/elfabrixCommandData';
import type { CommandCenterLiveStatus } from './CommandCenterSyncHub';
import { ElFabriXOrb } from './ElFabriXOrb';
import { OperatorAvatar } from './OpenClawArt';
import { OrbPromptLibrary } from './OrbPromptLibrary';

interface ElFabriXCommandDeckProps {
  isDark: boolean;
  reducedMotion: boolean;
  greeting: string;
  dateLabel: string;
  timeLabel: string;
  operatorName: string;
  operatorPhoto?: string;
  orbState: OrbState;
  activeOperation: string;
  micActive: boolean;
  audioLevel?: number;
  isMuted: boolean;
  isOrbProcessing: boolean;
  orbQuickInput: string;
  orbError: string | null;
  lastReply: string;
  caption: string;
  liveStatus: CommandCenterLiveStatus | null;
  apiHealthy: boolean | null;
  applications: ProjectApplication[];
  agents: AgentRecord[];
  tasks: AgentTask[];
  activity: ActivityEvent[];
  pendingApprovals: ApprovalItem[];
  notifOpen: boolean;
  notifRef: React.RefObject<HTMLDivElement | null>;
  onToggleNotif: () => void;
  onCloseNotif: () => void;
  onToggleTheme: () => void;
  onToggleMic: () => void;
  onToggleMute: () => void;
  onStopOperation: () => void;
  onOpenSettings: () => void;
  onOrbQuickInputChange: (val: string) => void;
  onSubmitQuickOrb: (e: React.FormEvent) => void;
  onDismissOrbError: () => void;
  onRefreshHealth: () => void;
  onNavigate?: (section: NavSection) => void;
}

const TIMELINE_STATES: Array<{
  key: 'idle' | 'listening' | 'processing' | 'speaking' | 'executing';
  label: string;
  sub: string;
  match: OrbState[];
  ringClass: string;
  dotColor: string;
}> = [
  {
    key: 'idle',
    label: 'Idle',
    sub: 'Ready',
    match: ['IDLE'],
    ringClass: 'border-emerald-400/70 bg-emerald-500/20 text-emerald-300 shadow-[0_0_16px_rgba(16,185,129,0.45)]',
    dotColor: 'bg-emerald-400',
  },
  {
    key: 'listening',
    label: 'Listening',
    sub: 'Speak Now',
    match: ['LISTENING'],
    ringClass: 'border-cyan-400/80 bg-cyan-500/20 text-cyan-200 shadow-[0_0_18px_rgba(34,211,238,0.55)]',
    dotColor: 'bg-cyan-400',
  },
  {
    key: 'processing',
    label: 'Processing',
    sub: 'Thinking...',
    match: ['THINKING'],
    ringClass: 'border-violet-400/80 bg-violet-500/20 text-violet-200 shadow-[0_0_18px_rgba(139,92,246,0.5)]',
    dotColor: 'bg-violet-400',
  },
  {
    key: 'speaking',
    label: 'Speaking',
    sub: 'Responding...',
    match: ['SPEAKING'],
    ringClass: 'border-amber-400/80 bg-amber-500/20 text-amber-200 shadow-[0_0_18px_rgba(245,158,11,0.5)]',
    dotColor: 'bg-amber-400',
  },
  {
    key: 'executing',
    label: 'Executing',
    sub: 'Taking Action...',
    match: ['WORKING', 'NEEDS APPROVAL'],
    ringClass: 'border-emerald-400/80 bg-emerald-500/20 text-emerald-200 shadow-[0_0_18px_rgba(52,211,153,0.5)]',
    dotColor: 'bg-emerald-400',
  },
];

function RadialRing({
  valuePct,
  label,
  displayText,
  color,
  trackColor = 'rgba(148,163,184,0.18)',
  size = 74,
  stroke = 7,
}: {
  valuePct: number | null;
  label?: string;
  displayText: string;
  color: string;
  trackColor?: string;
  size?: number;
  stroke?: number;
}) {
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const pct = valuePct === null ? 0 : Math.max(0, Math.min(100, valuePct));
  const offset = circ * (1 - pct / 100);

  return (
    <div className="flex flex-col items-center gap-1.5">
      <div className="relative" style={{ width: size, height: size }}>
        <svg width={size} height={size} className="-rotate-90">
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke={trackColor}
            strokeWidth={stroke}
          />
          {valuePct !== null && (
            <circle
              cx={size / 2}
              cy={size / 2}
              r={r}
              fill="none"
              stroke={color}
              strokeWidth={stroke}
              strokeLinecap="round"
              strokeDasharray={circ}
              strokeDashoffset={offset}
              style={{ filter: `drop-shadow(0 0 6px ${color})` }}
            />
          )}
        </svg>
        <div className="absolute inset-0 flex items-center justify-center">
          <span className="text-[11px] font-bold text-white tabular-nums">{displayText}</span>
        </div>
      </div>
      {label && <span className="text-[11px] font-medium text-slate-300">{label}</span>}
    </div>
  );
}

export function ElFabriXCommandDeck({
  isDark,
  reducedMotion,
  greeting,
  dateLabel,
  timeLabel,
  operatorName,
  operatorPhoto,
  orbState,
  activeOperation,
  micActive,
  audioLevel = 0,
  isMuted,
  isOrbProcessing,
  orbQuickInput,
  orbError,
  lastReply,
  caption,
  liveStatus,
  apiHealthy,
  applications,
  agents,
  tasks,
  activity,
  pendingApprovals,
  notifOpen,
  notifRef,
  onToggleNotif,
  onCloseNotif,
  onToggleTheme,
  onToggleMic,
  onToggleMute,
  onStopOperation,
  onOpenSettings,
  onOrbQuickInputChange,
  onSubmitQuickOrb,
  onDismissOrbError,
  onRefreshHealth,
  onNavigate,
}: ElFabriXCommandDeckProps) {
  const activeAgentsCount = agents.filter((a) => a.status === 'Active').length;
  const idleAgentsCount = agents.filter((a) => a.status === 'Idle').length;
  const degradedAgentsCount = agents.filter((a) => a.status === 'Degraded').length;
  const failedTasksCount = tasks.filter((t) => t.status === 'Failed').length;
  const errorCount = degradedAgentsCount + failedTasksCount;
  const quickInputRef = React.useRef<HTMLTextAreaElement>(null);

  const [weatherSummary, setWeatherSummary] = React.useState<{
    location: string;
    tempC: number;
    condition: string;
  } | null>(null);

  React.useEffect(() => {
    let cancelled = false;
    const DEFAULT_WEATHER_CITY = 'Tarlac City, Philippines';
    const resolveTargetCity = () => {
      try {
        const locationOn = window.localStorage.getItem('elfabrix_weather_autosync') === 'true';
        if (!locationOn) return DEFAULT_WEATHER_CITY;
        return window.localStorage.getItem('elfabrix_weather_city')?.trim() || DEFAULT_WEATHER_CITY;
      } catch {
        return DEFAULT_WEATHER_CITY;
      }
    };
    const loadSummary = async () => {
      try {
        const city = resolveTargetCity();
        const res = await fetch(`/api/weather/live?city=${encodeURIComponent(city)}`);
        if (!res.ok) return;
        const data = (await res.json()) as {
          location?: string;
          current?: { tempC?: number; condition?: string };
        };
        if (!cancelled && data.current) {
          setWeatherSummary({
            location: (data.location || city).split(',')[0],
            tempC: Number(data.current.tempC ?? 0),
            condition: data.current.condition || 'Live',
          });
        }
      } catch {
        // leave summary empty when offline
      }
    };
    const onWeatherUpdated = (e: Event) => {
      const detail = (e as CustomEvent<{ location?: string; tempC?: number; condition?: string }>).detail;
      if (detail && typeof detail.location === 'string') {
        setWeatherSummary({
          location: detail.location,
          tempC: Number(detail.tempC ?? 0),
          condition: detail.condition || 'Live',
        });
      } else {
        void loadSummary();
      }
    };
    const onStorage = (e: StorageEvent) => {
      if (!e.key || e.key === 'elfabrix_weather_city' || e.key === 'elfabrix_weather_autosync') {
        void loadSummary();
      }
    };
    void loadSummary();
    const timer = window.setInterval(() => void loadSummary(), 10 * 60 * 1000);
    window.addEventListener('elfabrix-weather-updated', onWeatherUpdated);
    window.addEventListener('storage', onStorage);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      window.removeEventListener('elfabrix-weather-updated', onWeatherUpdated);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  // Honest readiness percentage calculated strictly from real checks (not fake telemetry)
  const checks = [
    apiHealthy === true,
    Boolean(liveStatus?.geminiConfigured),
    Boolean(liveStatus?.telegramConfigured),
    errorCount === 0,
  ];
  const readinessPct =
    apiHealthy === null
      ? null
      : Math.round((checks.filter(Boolean).length / checks.length) * 100);

  const deckShell = isDark
    ? 'bg-gradient-to-b from-[#04112b] via-[#030d24] to-[#020817] border border-cyan-400/30 shadow-[0_0_55px_rgba(6,182,212,0.12)] text-slate-100'
    : 'bg-gradient-to-b from-slate-900 via-[#061838] to-[#031026] border border-cyan-500/40 shadow-xl text-slate-100';

  const glassCard =
    'rounded-2xl bg-[#041332]/75 border border-cyan-400/28 shadow-[inset_0_1px_0_rgba(125,211,252,0.14),0_8px_28px_rgba(2,6,23,0.45)] backdrop-blur-md';

  const featuredApps = applications.slice(0, 2);
  const recentActivity = activity.slice(0, 4);

  const systemStatusLabel =
    apiHealthy === null
      ? 'Checking...'
      : apiHealthy
      ? 'System Online'
      : 'API Offline';

  const systemStatusDot =
    apiHealthy === null
      ? 'bg-sky-400'
      : apiHealthy
      ? 'bg-emerald-400 shadow-[0_0_8px_#34d399]'
      : 'bg-rose-400 shadow-[0_0_8px_#fb7185]';

  return (
    <div className={`relative rounded-3xl overflow-hidden ${deckShell}`}>
      {/* Subtle futuristic grid glow background */}
      <div
        className="pointer-events-none absolute inset-0 opacity-35"
        style={{
          backgroundImage:
            'radial-gradient(circle at 30% 48%, rgba(14,165,233,0.28), transparent 44%), radial-gradient(circle at 80% 18%, rgba(34,211,238,0.16), transparent 36%), linear-gradient(rgba(56,189,248,0.04) 1px, transparent 1px), linear-gradient(90deg, rgba(56,189,248,0.04) 1px, transparent 1px)',
          backgroundSize: '100% 100%, 100% 100%, 38px 38px, 38px 38px',
        }}
      />

      <div className="relative z-10 p-4 sm:p-5 space-y-4">
        {/* TOP FUTURISTIC HEADER */}
        <header className="relative flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-4 border-b border-cyan-400/35">
          {/* Glowing accent line */}
          <div className="pointer-events-none absolute -bottom-px left-0 h-[2px] w-72 bg-gradient-to-r from-cyan-400 via-sky-400 to-transparent shadow-[0_0_12px_#22d3ee]" />

          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-cyan-400/30 to-blue-600/30 border border-cyan-400/50 shadow-[0_0_18px_rgba(34,211,238,0.35)] flex items-center justify-center shrink-0">
              <Cpu className="w-6 h-6 text-cyan-200" />
            </div>
            <div className="min-w-0">
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-white leading-tight truncate">
                ElFabriX Command Center
              </h1>
              <p className="text-[11px] sm:text-xs text-cyan-200/80 tracking-wide truncate">
                AI Operations • Multi-Agent Monitoring • Voice Assistant • Unified Messaging
              </p>
              <div className="mt-1 inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-cyan-500/15 border border-cyan-400/35 text-[10.5px] font-medium text-cyan-200">
                <span className="w-1.5 h-1.5 rounded-full bg-cyan-300 shadow-[0_0_6px_#67e8f9]" />
                Agentic Agent: <strong className="text-white">ElFabriX - The Master</strong>
                <span className="font-mono text-cyan-300/80">· claw-cmd-01</span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
            <span className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#061c3d]/90 border border-emerald-400/35 text-xs font-semibold text-emerald-200">
              <span className={`w-2.5 h-2.5 rounded-full ${systemStatusDot}`} />
              {systemStatusLabel}
            </span>

            <div className="px-3 py-1.5 rounded-full bg-[#061c3d]/80 border border-cyan-400/20 text-xs font-mono text-slate-200 tabular-nums">
              {dateLabel} &nbsp; {timeLabel}
            </div>

            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={`Switch to ${isDark ? 'light' : 'dark'} accents`}
              className="w-9 h-9 rounded-full bg-[#061c3d]/85 border border-cyan-400/25 flex items-center justify-center text-slate-200 hover:text-white hover:border-cyan-300/60"
            >
              {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            <div className="relative" ref={notifRef}>
              <button
                type="button"
                onClick={onToggleNotif}
                aria-label="Toggle pending notifications"
                className="relative w-9 h-9 rounded-full bg-[#061c3d]/85 border border-cyan-400/25 flex items-center justify-center text-slate-200 hover:text-white hover:border-cyan-300/60"
              >
                <Bell className="w-4 h-4" />
                {pendingApprovals.length > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-[10px] font-bold text-white flex items-center justify-center tabular-nums shadow-[0_0_8px_#f43f5e]">
                    {pendingApprovals.length}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 rounded-xl p-3 z-40 bg-[#071636] border border-cyan-400/40 shadow-2xl">
                  <div className="flex items-center justify-between pb-2 border-b border-white/10">
                    <span className="text-xs font-semibold text-white">Pending Approvals</span>
                    <button type="button" onClick={onCloseNotif} aria-label="Close notifications" className="text-slate-400 hover:text-white">
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="mt-2 space-y-2 max-h-60 overflow-y-auto text-xs">
                    {pendingApprovals.length === 0 ? (
                      <p className="text-slate-400">No pending approval alerts right now.</p>
                    ) : (
                      pendingApprovals.map((item) => (
                        <div key={item.id} className="rounded-lg p-2.5 bg-[#041028] border border-white/10">
                          <p className="font-semibold text-white">{item.requestedAction}</p>
                          <p className="text-[11px] text-slate-400 mt-0.5">
                            {item.requestingAgent} · {item.category} · {item.expiresIn}
                          </p>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            <div className="shrink-0">
              <OperatorAvatar name={operatorName} photoUrl={operatorPhoto} />
            </div>
          </div>
        </header>

        {/* ROW 1 — COMPACT 4 KPI CARDS + SYSTEM HEALTH GAUGE */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-12 gap-2.5 items-stretch">
          <button
            type="button"
            onClick={() => onNavigate?.('applications')}
            className={`xl:col-span-2 ${glassCard} rounded-xl px-3 py-2.5 flex items-center gap-2.5 text-left hover:border-sky-300/60 transition-colors`}
          >
            <div className="w-9 h-9 rounded-xl bg-sky-500/20 border border-sky-400/50 shadow-[0_0_14px_rgba(56,189,248,0.28)] flex items-center justify-center shrink-0">
              <LayoutGrid className="w-4 h-4 text-sky-300" />
            </div>
            <div className="min-w-0">
              <p className="text-xl font-bold text-white leading-none tabular-nums">
                {String(applications.length).padStart(2, '0')}
              </p>
              <p className="text-[11px] font-semibold text-slate-200 leading-tight mt-0.5 truncate">Applications</p>
              <p className="text-[9.5px] text-emerald-300 leading-tight truncate">
                {applications.length > 0 ? 'Registered Live' : 'None Registered'}
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigate?.('agents')}
            className={`xl:col-span-2 ${glassCard} rounded-xl px-3 py-2.5 flex items-center gap-2.5 text-left hover:border-emerald-300/60 transition-colors`}
          >
            <div className="w-9 h-9 rounded-xl bg-emerald-500/20 border border-emerald-400/50 shadow-[0_0_14px_rgba(16,185,129,0.3)] flex items-center justify-center shrink-0">
              <Bot className="w-4 h-4 text-emerald-300" />
            </div>
            <div className="min-w-0">
              <p className="text-xl font-bold text-white leading-none tabular-nums">
                {String(activeAgentsCount).padStart(2, '0')}
              </p>
              <p className="text-[11px] font-semibold text-slate-200 leading-tight mt-0.5 truncate">Active Agents</p>
              <p className="text-[9.5px] text-emerald-300 leading-tight truncate">In Registry</p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigate?.('agents')}
            className={`xl:col-span-2 ${glassCard} rounded-xl px-3 py-2.5 flex items-center gap-2.5 text-left hover:border-amber-300/60 transition-colors`}
          >
            <div className="w-9 h-9 rounded-xl bg-amber-500/20 border border-amber-400/50 shadow-[0_0_14px_rgba(245,158,11,0.28)] flex items-center justify-center shrink-0">
              <Hourglass className="w-4 h-4 text-amber-300" />
            </div>
            <div className="min-w-0">
              <p className="text-xl font-bold text-white leading-none tabular-nums">
                {String(idleAgentsCount).padStart(2, '0')}
              </p>
              <p className="text-[11px] font-semibold text-slate-200 leading-tight mt-0.5 truncate">Idle Agents</p>
              <p className="text-[9.5px] text-amber-300 leading-tight truncate">Waiting for Tasks</p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigate?.('diagnostics')}
            className={`xl:col-span-2 ${glassCard} rounded-xl px-3 py-2.5 flex items-center gap-2.5 text-left transition-colors ${
              errorCount > 0 ? 'hover:border-rose-300/60' : 'hover:border-emerald-300/60'
            }`}
          >
            <div
              className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 ${
                errorCount > 0
                  ? 'bg-rose-500/20 border-rose-400/50 shadow-[0_0_14px_rgba(244,63,94,0.3)]'
                  : 'bg-emerald-500/20 border-emerald-400/50 shadow-[0_0_14px_rgba(16,185,129,0.28)]'
              }`}
            >
              {errorCount > 0 ? (
                <AlertTriangle className="w-4 h-4 text-rose-300" />
              ) : (
                <CheckCircle2 className="w-4 h-4 text-emerald-300" />
              )}
            </div>
            <div className="min-w-0">
              <p className="text-xl font-bold text-white leading-none tabular-nums">
                {String(errorCount).padStart(2, '0')}
              </p>
              <p className="text-[11px] font-semibold text-slate-200 leading-tight mt-0.5 truncate">Errors</p>
              <p className={`text-[9.5px] leading-tight truncate ${errorCount > 0 ? 'text-rose-300' : 'text-emerald-300'}`}>
                {errorCount > 0 ? 'Needs Attention' : 'Clear'}
              </p>
            </div>
          </button>

          {/* Compact System Health Gauge Card */}
          <div className={`sm:col-span-2 xl:col-span-4 ${glassCard} rounded-xl px-3 py-2 flex items-center gap-3`}>
            <div className="shrink-0">
              <RadialRing
                valuePct={readinessPct}
                displayText={readinessPct === null ? '—' : `${readinessPct}%`}
                color="#22c55e"
                size={48}
                stroke={5}
              />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between gap-2 mb-1">
                <span className="text-[11px] font-semibold text-white truncate">System Health</span>
                <span className="text-[9.5px] font-mono text-cyan-300/80 shrink-0">
                  Readiness Score
                </span>
              </div>
              <div className="grid grid-cols-2 gap-x-3 gap-y-0.5 text-[10px]">
                {[
                  { label: 'CPU', dot: 'bg-rose-400', val: 'N/A' },
                  { label: 'RAM', dot: 'bg-amber-400', val: 'N/A' },
                  { label: 'Disk', dot: 'bg-emerald-400', val: 'N/A' },
                  { label: 'Network', dot: 'bg-teal-400', val: 'N/A' },
                ].map((row) => (
                  <div key={row.label} className="flex items-center justify-between gap-1.5 min-w-0">
                    <span className="inline-flex items-center gap-1 text-slate-300 truncate">
                      <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${row.dot}`} />
                      {row.label}
                    </span>
                    <span className="font-mono text-[9.5px] text-slate-400 shrink-0" title="Connect local Windows agent for live host readings">
                      {row.val}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* ROW 2 — CENTERPIECE HERO DECK */}
        <div className="grid grid-cols-1 xl:grid-cols-[minmax(240px,calc(41.666%-3cm-10px))_minmax(0,1fr)_minmax(240px,25%)] gap-4 items-stretch">
          {/* Left: Compact Voice Greeting, Push-to-Talk & 5-State Timeline Card (-3cm width) */}
          <section className={`${glassCard} border-cyan-300/45 p-4 flex flex-col justify-between gap-4 min-w-0`}>
            <div className="text-center space-y-1">
              <div className="inline-flex items-center justify-center gap-1.5 text-cyan-300 mb-0.5">
                <span className="h-2 w-0.5 rounded-full bg-cyan-400/70" />
                <span className="h-3.5 w-0.5 rounded-full bg-cyan-300" />
                <Mic className="w-4 h-4" />
                <span className="h-3.5 w-0.5 rounded-full bg-cyan-300" />
                <span className="h-2 w-0.5 rounded-full bg-cyan-400/70" />
              </div>
              <h2 className="text-lg font-bold text-white leading-tight">{greeting}!</h2>
              <p className="text-[11.5px] font-medium text-slate-100 leading-snug">
                {apiHealthy === false
                  ? 'Backend API unreachable.'
                  : liveStatus?.geminiConfigured
                  ? 'ElFabriX is ready.'
                  : 'Add API key for live AI replies.'}
              </p>
              <p className="text-[11.5px] font-semibold text-cyan-300 leading-snug">
                How may I assist you?
              </p>
            </div>

            {/* Compact Push-to-Talk Strip */}
            <div className="flex items-center gap-2.5 rounded-xl bg-cyan-500/[0.07] border border-cyan-400/25 p-2.5 min-w-0">
              <button
                type="button"
                onClick={onToggleMic}
                aria-pressed={micActive}
                aria-label={micActive ? 'Stop listening and send voice command' : 'Tap to speak to ElFabriX AI'}
                className={`w-11 h-11 rounded-full border-2 flex items-center justify-center shrink-0 transition-all duration-200 hover:scale-105 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300 ${
                  micActive
                    ? 'bg-emerald-500/30 border-emerald-300 text-emerald-100 shadow-[0_0_20px_rgba(16,185,129,0.65)]'
                    : 'bg-cyan-500/20 border-cyan-300 text-cyan-100 shadow-[0_0_20px_rgba(34,211,238,0.5)]'
                }`}
              >
                {micActive ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
              </button>
              <div className="min-w-0 flex-1">
                <p className="text-[10.5px] font-semibold text-cyan-200 leading-tight">
                  {micActive ? 'Listening… tap to send' : 'Tap mic to speak'}
                </p>
                <p className="text-[10px] text-slate-300 leading-snug line-clamp-2 mt-0.5">
                  {micActive ? 'Voice capture active' : lastReply}
                </p>
              </div>
            </div>

            {/* Compact 5-State Timeline */}
            <div className="rounded-xl bg-[#031029]/65 border border-cyan-400/20 px-2.5 py-2.5">
              <div className="relative flex flex-col gap-2">
                <div className="pointer-events-none absolute left-[11px] top-3 bottom-3 w-[1.5px] bg-gradient-to-b from-emerald-400/50 via-cyan-400/40 to-emerald-400/50" />
                {TIMELINE_STATES.map((st) => {
                  const isActive = st.match.includes(orbState);
                  return (
                    <div
                      key={st.key}
                      className={`relative z-10 flex items-center gap-2 rounded-lg px-1 py-0.5 transition-colors ${
                        isActive ? 'bg-white/[0.06]' : ''
                      }`}
                    >
                      <div
                        className={`w-6 h-6 rounded-full border flex items-center justify-center shrink-0 transition-all ${
                          isActive
                            ? st.ringClass
                            : 'border-white/20 bg-[#051430] text-slate-400'
                        }`}
                      >
                        {st.key === 'idle' && (
                          <span className={`w-2 h-2 rounded-full ${isActive ? 'bg-emerald-300' : 'bg-emerald-500/70'}`} />
                        )}
                        {st.key === 'listening' && <Activity className="w-3 h-3" />}
                        {st.key === 'processing' && <Cpu className="w-3 h-3" />}
                        {st.key === 'speaking' && <Volume2 className="w-3 h-3" />}
                        {st.key === 'executing' && <Check className="w-3 h-3" />}
                      </div>
                      <div className="flex-1 flex items-center justify-between gap-2 min-w-0">
                        <span className={`text-[11px] font-semibold truncate ${isActive ? 'text-white' : 'text-slate-300'}`}>
                          {st.label}
                        </span>
                        <span className={`text-[9.5px] shrink-0 ${isActive ? 'text-cyan-200' : 'text-slate-400'}`}>
                          {st.sub}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* 2.5cm Tall Chat Command Input */}
            <form onSubmit={onSubmitQuickOrb} className="flex items-stretch gap-1.5 min-w-0">
              <textarea
                ref={quickInputRef}
                value={orbQuickInput}
                onChange={(e) => onOrbQuickInputChange(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    if (orbQuickInput.trim() && !isOrbProcessing) {
                      e.currentTarget.form?.requestSubmit();
                    }
                  }
                }}
                disabled={isOrbProcessing}
                placeholder="Type a command to Orb..."
                className="flex-1 min-w-0 h-[2.5cm] resize-none px-2.5 py-2 rounded-xl bg-[#030e24] border border-cyan-400/30 text-[11px] leading-relaxed text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-300"
              />
              <div className="flex flex-col gap-1.5 shrink-0 w-10 h-[2.5cm]">
                <button
                  type="submit"
                  disabled={!orbQuickInput.trim() || isOrbProcessing}
                  aria-label="Send command to Orb"
                  title="Send command"
                  className="flex-1 rounded-xl bg-cyan-500 text-slate-950 font-semibold flex items-center justify-center hover:bg-cyan-400 disabled:opacity-40"
                >
                  <Send className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate?.('telegram')}
                  title="Open Telegram"
                  aria-label="Open Telegram"
                  className="h-9 rounded-xl bg-sky-500/15 border border-sky-400/40 text-sky-200 hover:bg-sky-500/25 flex flex-col items-center justify-center gap-0.5 text-[9.5px] font-semibold"
                >
                  <Send className="w-2.5 h-2.5" />
                  <span>TG</span>
                </button>
              </div>
            </form>

            {orbError && (
              <div className="rounded-lg bg-rose-500/15 border border-rose-400/40 px-2.5 py-1.5 text-[10px] text-rose-200 flex items-center justify-between gap-1.5">
                <span className="truncate">{orbError}</span>
                <button type="button" onClick={onDismissOrbError} className="text-rose-200 hover:text-white shrink-0">
                  <X className="w-3 h-3" />
                </button>
              </div>
            )}

            {/* 3 Control Buttons: Mute / Stop / Settings */}
            <div className="space-y-2">
              <div className="grid grid-cols-3 gap-1.5">
                <button
                  type="button"
                  onClick={onToggleMute}
                  className="flex flex-col items-center justify-center gap-0.5 py-2 rounded-lg bg-[#07193a] border border-cyan-400/25 text-[10px] font-medium text-slate-200 hover:border-cyan-300/60"
                >
                  {isMuted ? <VolumeX className="w-3.5 h-3.5 text-rose-300" /> : <Volume2 className="w-3.5 h-3.5 text-cyan-300" />}
                  <span>{isMuted ? 'Unmute' : 'Mute'}</span>
                </button>
                <button
                  type="button"
                  onClick={onStopOperation}
                  className="flex flex-col items-center justify-center gap-0.5 py-2 rounded-lg bg-[#07193a] border border-cyan-400/25 text-[10px] font-medium text-slate-200 hover:border-rose-400/60"
                >
                  <Square className="w-3.5 h-3.5 fill-current text-slate-100" />
                  <span>Stop</span>
                </button>
                <button
                  type="button"
                  onClick={onOpenSettings}
                  className="flex flex-col items-center justify-center gap-0.5 py-2 rounded-lg bg-[#07193a] border border-cyan-400/25 text-[10px] font-medium text-slate-200 hover:border-cyan-300/60"
                >
                  <Settings className="w-3.5 h-3.5 text-cyan-300" />
                  <span>Settings</span>
                </button>
              </div>
              <p className="text-[9.5px] font-mono text-center text-slate-400 truncate" title={caption}>
                {caption}
              </p>
            </div>
          </section>

          {/* Center: High-Tech Glowing Orb + Collapsible Quick Prompts */}
          <div className="flex flex-col items-center justify-center gap-3 px-2 py-2 min-w-0">
            <ElFabriXOrb
              state={orbState}
              isDark={true}
              reducedMotion={reducedMotion}
              activeOperation={activeOperation}
              micActive={micActive}
              audioLevel={audioLevel}
              onToggleListen={onToggleMic}
              variant="deck"
            />
            <div className="w-full max-w-[360px]">
              <OrbPromptLibrary
                isDark={true}
                compact
                weatherSummary={weatherSummary}
                onSelect={(text) => {
                  onOrbQuickInputChange(text);
                  quickInputRef.current?.focus();
                }}
              />
            </div>
          </div>

          {/* Far Right: Unified Messaging Panel */}
          <section className={`${glassCard} p-4 flex flex-col gap-3 min-w-0`}>
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-white flex items-center gap-1.5">
                <MessageSquareText className="w-4 h-4 text-cyan-300" />
                <span>Unified Messaging</span>
              </h2>
              <button
                type="button"
                onClick={() => onNavigate?.('telegram')}
                className="text-[11px] font-medium text-cyan-300 hover:text-cyan-200 inline-flex items-center gap-1"
              >
                Open Telegram <ArrowRight className="w-3 h-3" />
              </button>
            </div>

            <div className="flex-1 flex flex-col justify-between gap-2.5">
              {[
                {
                  name: 'Telegram',
                  detail: liveStatus === null ? 'Checking status…' : liveStatus.telegramConfigured ? 'Bot configured server-side' : 'Needs bot token setup',
                  icon: Send,
                  iconBg: 'bg-sky-500 text-white shadow-[0_0_12px_rgba(14,165,233,0.5)]',
                  target: 'telegram' as NavSection,
                  badge: pendingApprovals.length > 0 ? pendingApprovals.length : undefined,
                },
                {
                  name: 'ALStein',
                  detail: 'Direct messaging with ALStein AI',
                  icon: Sparkles,
                  iconBg: 'bg-indigo-500 text-white shadow-[0_0_12px_rgba(99,102,241,0.5)]',
                  target: 'alstein' as NavSection,
                },
                {
                  name: 'Internal Chat',
                  detail: liveStatus?.geminiConfigured ? 'Open full-page chat workspace' : 'Needs Gemini API key',
                  icon: MessageSquare,
                  iconBg: 'bg-emerald-500 text-slate-950 shadow-[0_0_12px_rgba(16,185,129,0.5)]',
                  target: 'internal-chat' as NavSection,
                },
                {
                  name: 'Calendar',
                  detail: 'Schedule events, tasks & reminders',
                  icon: Calendar,
                  iconBg: 'bg-amber-500 text-slate-950 shadow-[0_0_12px_rgba(245,158,11,0.45)]',
                  target: 'calendar' as NavSection,
                },
                {
                  name: 'Notes',
                  detail: 'Pinned notes, drafts & action items',
                  icon: NotebookPen,
                  iconBg: 'bg-violet-500 text-white shadow-[0_0_12px_rgba(139,92,246,0.45)]',
                  target: 'notes' as NavSection,
                },
                {
                  name: 'MCP',
                  detail: 'Notebook LM connector & source hub',
                  icon: BookOpen,
                  iconBg: 'bg-fuchsia-500 text-white shadow-[0_0_12px_rgba(217,70,239,0.45)]',
                  target: 'mcp-notebooklm' as NavSection,
                },
                {
                  name: 'Live Weather Update',
                  detail: weatherSummary
                    ? `MayWeather · ${weatherSummary.location} · ${weatherSummary.tempC}°C`
                    : 'MayWeather · Live forecast & advisories',
                  icon: CloudSun,
                  iconBg: 'bg-sky-400 text-slate-950 shadow-[0_0_12px_rgba(56,189,248,0.45)]',
                  target: 'weather' as NavSection,
                },
                {
                  name: 'News Update',
                  detail: 'Marites · World · PH · Region 3 (≤48h)',
                  icon: Newspaper,
                  iconBg: 'bg-indigo-500 text-white shadow-[0_0_12px_rgba(99,102,241,0.45)]',
                  target: 'news' as NavSection,
                },
                {
                  name: 'Workflows',
                  detail: 'Multi-agent execution pipelines',
                  icon: Bot,
                  iconBg: 'bg-cyan-500 text-slate-950 shadow-[0_0_12px_rgba(34,211,238,0.45)]',
                  target: 'workflows' as NavSection,
                },
              ].map((ch) => {
                const Icon = ch.icon;
                return (
                  <button
                    key={ch.name}
                    type="button"
                    onClick={() => onNavigate?.(ch.target)}
                    className="w-full flex items-center gap-3 p-2.5 rounded-xl bg-[#071a3d]/70 border border-white/[0.08] hover:border-cyan-400/45 text-left transition-colors"
                  >
                    <div className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${ch.iconBg}`}>
                      <Icon className="w-5 h-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-white">{ch.name}</span>
                        {ch.badge && (
                          <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-[10px] font-bold text-white flex items-center justify-center tabular-nums">
                            {ch.badge}
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-400 truncate mt-0.5">{ch.detail}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        </div>

        {/* ROW 3 — 2-COLUMN BOTTOM DECK */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
          {/* Multi-Agent Applications */}
          <section className={`lg:col-span-6 ${glassCard} p-4 space-y-3`}>
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-white">Multi-Agent Applications</h2>
              <button
                type="button"
                onClick={() => onNavigate?.('applications')}
                className="text-[11px] font-medium text-cyan-300 hover:text-cyan-200 inline-flex items-center gap-1"
              >
                View All <ArrowRight className="w-3 h-3" />
              </button>
            </div>

            {featuredApps.length === 0 ? (
              <div className="rounded-xl bg-[#071a3d]/60 border border-white/10 p-6 text-center text-xs text-slate-400">
                No registered applications yet. Create one in Multi-Agent Applications.
              </div>
            ) : (
              <div className="space-y-3">
                {featuredApps.map((app) => {
                  const progressPct = Math.max(0, Math.min(100, app.completionPct ?? 0));
                  return (
                    <button
                      key={app.id}
                      type="button"
                      onClick={() => onNavigate?.('applications')}
                      className="w-full text-left rounded-xl bg-[#071a3d]/70 border border-white/[0.08] hover:border-cyan-400/45 p-3 space-y-2 transition-colors"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="w-9 h-9 rounded-lg bg-sky-500/20 border border-sky-400/40 flex items-center justify-center shrink-0">
                            <Bot className="w-4 h-4 text-sky-300" />
                          </div>
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-white truncate">{app.name}</p>
                            <p className="text-[10.5px] text-slate-400 truncate">
                              {app.assignedAgentIds?.length ?? 0} Agent(s) · {app.applicationType || 'multi'}
                            </p>
                          </div>
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase border shrink-0 ${
                            app.status === 'Active'
                              ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/40'
                              : 'bg-sky-500/20 text-sky-200 border-sky-400/40'
                          }`}
                        >
                          {app.status}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <div className="h-2 flex-1 rounded-full bg-slate-800/80 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-cyan-400 shadow-[0_0_10px_rgba(34,211,238,0.45)]"
                            style={{ width: `${progressPct}%` }}
                          />
                        </div>
                        <span className="text-[10px] font-mono text-slate-400 shrink-0 tabular-nums">
                          {progressPct}%
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          {/* Live Activity Feed */}
          <section className={`lg:col-span-6 ${glassCard} p-4 flex flex-col justify-between gap-3`}>
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-white flex items-center gap-1.5">
                <Activity className="w-4 h-4 text-cyan-300" />
                <span>Live Activity Feed</span>
              </h2>
              <span
                className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold border ${
                  apiHealthy
                    ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/40'
                    : 'bg-slate-500/20 text-slate-300 border-slate-400/30'
                }`}
              >
                {apiHealthy ? 'STREAMING' : 'PAUSED'}
              </span>
            </div>

            <div className="space-y-2.5 flex-1">
              {recentActivity.length === 0 ? (
                <p className="text-xs text-slate-400 py-4 text-center">No recent events recorded yet.</p>
              ) : (
                recentActivity.map((ev) => {
                  const iconColor =
                    ev.kind === 'alert'
                      ? 'bg-rose-500/25 text-rose-300 border-rose-400/40'
                      : ev.kind === 'route'
                      ? 'bg-sky-500/25 text-sky-300 border-sky-400/40'
                      : ev.kind === 'schedule'
                      ? 'bg-amber-500/25 text-amber-300 border-amber-400/40'
                      : 'bg-emerald-500/25 text-emerald-300 border-emerald-400/40';
                  return (
                    <div key={ev.id} className="flex items-center justify-between gap-2.5 text-xs">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className={`w-6 h-6 rounded-full border flex items-center justify-center shrink-0 ${iconColor}`}>
                          {ev.kind === 'alert' ? (
                            <AlertTriangle className="w-3.5 h-3.5" />
                          ) : (
                            <CheckCircle2 className="w-3.5 h-3.5" />
                          )}
                        </span>
                        <span className="text-slate-200 truncate">{ev.title}</span>
                      </div>
                      <span className="text-[10.5px] font-mono text-slate-400 tabular-nums shrink-0">
                        {ev.time}
                      </span>
                    </div>
                  );
                })
              )}
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => onNavigate?.('logs')}
                className="text-[11px] font-medium text-cyan-300 hover:text-cyan-200 inline-flex items-center gap-1"
              >
                View All Logs <ArrowRight className="w-3 h-3" />
              </button>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
