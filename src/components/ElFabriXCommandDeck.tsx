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
  NotebookPen,
  Send,
  Settings,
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
          <span className="text-sm font-bold text-white tabular-nums">{displayText}</span>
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

  const [weatherSummary, setWeatherSummary] = React.useState<{
    location: string;
    tempC: number;
    condition: string;
  } | null>(null);

  React.useEffect(() => {
    let cancelled = false;
    const loadSummary = async () => {
      try {
        let city = 'Manila';
        try {
          city = window.localStorage.getItem('elfabrix_weather_city')?.trim() || 'Manila';
        } catch {
          // ignore
        }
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
    void loadSummary();
    const timer = window.setInterval(() => void loadSummary(), 10 * 60 * 1000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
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

        {/* ROW 1 — 4 KPI CARDS + SYSTEM HEALTH GAUGE */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-12 gap-3.5 items-stretch">
          <button
            type="button"
            onClick={() => onNavigate?.('applications')}
            className={`xl:col-span-2 ${glassCard} p-4 flex items-center gap-3.5 text-left hover:border-sky-300/60 transition-colors`}
          >
            <div className="w-13 h-13 rounded-2xl bg-sky-500/20 border border-sky-400/50 shadow-[0_0_20px_rgba(56,189,248,0.3)] flex items-center justify-center shrink-0">
              <LayoutGrid className="w-6 h-6 text-sky-300" />
            </div>
            <div className="min-w-0">
              <p className="text-3xl font-bold text-white leading-none tabular-nums">
                {String(applications.length).padStart(2, '0')}
              </p>
              <p className="text-xs font-semibold text-slate-200 mt-1">Applications</p>
              <p className="text-[10.5px] text-emerald-300 truncate">
                {applications.length > 0 ? 'Registered Live' : 'None Registered'}
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigate?.('agents')}
            className={`xl:col-span-2 ${glassCard} p-4 flex items-center gap-3.5 text-left hover:border-emerald-300/60 transition-colors`}
          >
            <div className="w-13 h-13 rounded-2xl bg-emerald-500/20 border border-emerald-400/50 shadow-[0_0_20px_rgba(16,185,129,0.35)] flex items-center justify-center shrink-0">
              <Bot className="w-6 h-6 text-emerald-300" />
            </div>
            <div className="min-w-0">
              <p className="text-3xl font-bold text-white leading-none tabular-nums">
                {String(activeAgentsCount).padStart(2, '0')}
              </p>
              <p className="text-xs font-semibold text-slate-200 mt-1">Active Agents</p>
              <p className="text-[10.5px] text-emerald-300 truncate">In Registry</p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigate?.('agents')}
            className={`xl:col-span-2 ${glassCard} p-4 flex items-center gap-3.5 text-left hover:border-amber-300/60 transition-colors`}
          >
            <div className="w-13 h-13 rounded-2xl bg-amber-500/20 border border-amber-400/50 shadow-[0_0_20px_rgba(245,158,11,0.32)] flex items-center justify-center shrink-0">
              <Hourglass className="w-6 h-6 text-amber-300" />
            </div>
            <div className="min-w-0">
              <p className="text-3xl font-bold text-white leading-none tabular-nums">
                {String(idleAgentsCount).padStart(2, '0')}
              </p>
              <p className="text-xs font-semibold text-slate-200 mt-1">Idle Agents</p>
              <p className="text-[10.5px] text-amber-300 truncate">Waiting for Tasks</p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigate?.('diagnostics')}
            className={`xl:col-span-2 ${glassCard} p-4 flex items-center gap-3.5 text-left hover:border-rose-300/60 transition-colors`}
          >
            <div className="w-13 h-13 rounded-2xl bg-rose-500/20 border border-rose-400/50 shadow-[0_0_20px_rgba(244,63,94,0.35)] flex items-center justify-center shrink-0">
              <AlertTriangle className="w-6 h-6 text-rose-300" />
            </div>
            <div className="min-w-0">
              <p className="text-3xl font-bold text-white leading-none tabular-nums">
                {String(errorCount).padStart(2, '0')}
              </p>
              <p className="text-xs font-semibold text-slate-200 mt-1">Errors</p>
              <p className={`text-[10.5px] truncate ${errorCount > 0 ? 'text-rose-300' : 'text-emerald-300'}`}>
                {errorCount > 0 ? 'Needs Attention' : 'Clear'}
              </p>
            </div>
          </button>

          {/* System Health Gauge Card */}
          <div className={`sm:col-span-2 xl:col-span-4 ${glassCard} p-4 flex flex-col justify-between`}>
            <div className="flex items-center justify-between gap-2 mb-1">
              <span className="text-xs font-semibold text-white">System Health</span>
              <span className="text-[10px] font-mono text-cyan-300/80">
                Readiness Score
              </span>
            </div>
            <div className="flex items-center justify-between gap-4">
              <RadialRing
                valuePct={readinessPct}
                displayText={readinessPct === null ? '—' : `${readinessPct}%`}
                color="#22c55e"
                size={76}
                stroke={7}
              />
              <div className="flex-1 space-y-1 text-xs">
                {[
                  { label: 'CPU', dot: 'bg-rose-400', val: 'N/A' },
                  { label: 'RAM', dot: 'bg-amber-400', val: 'N/A' },
                  { label: 'Disk', dot: 'bg-emerald-400', val: 'N/A' },
                  { label: 'Network', dot: 'bg-teal-400', val: 'N/A' },
                ].map((row) => (
                  <div key={row.label} className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-slate-300">
                      <span className={`w-2 h-2 rounded-full ${row.dot}`} />
                      {row.label}
                    </span>
                    <span className="font-mono text-[11px] text-slate-400" title="Connect local Windows agent for live host readings">
                      {row.val}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* ROW 2 — CENTERPIECE HERO DECK */}
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-stretch">
          {/* Left: Vertical State Timeline + Glowing Orb */}
          <div className="xl:col-span-5 flex items-center gap-3 sm:gap-4 px-1 py-2">
            {/* Vertical Orb State Timeline */}
            <div className="relative flex flex-col justify-between gap-3.5 shrink-0 py-2">
              <div className="pointer-events-none absolute left-[15px] top-5 bottom-5 w-[2px] bg-gradient-to-b from-emerald-400/50 via-cyan-400/40 to-emerald-400/50" />
              {TIMELINE_STATES.map((st) => {
                const isActive = st.match.includes(orbState);
                return (
                  <div key={st.key} className="relative z-10 flex items-center gap-2.5">
                    <div
                      className={`w-8 h-8 rounded-full border flex items-center justify-center transition-all ${
                        isActive
                          ? st.ringClass
                          : 'border-white/20 bg-[#051430] text-slate-400'
                      }`}
                    >
                      {st.key === 'idle' && <span className={`w-2.5 h-2.5 rounded-full ${isActive ? 'bg-emerald-300' : 'bg-emerald-500/70'}`} />}
                      {st.key === 'listening' && <Activity className="w-4 h-4" />}
                      {st.key === 'processing' && <Cpu className="w-4 h-4" />}
                      {st.key === 'speaking' && <Volume2 className="w-4 h-4" />}
                      {st.key === 'executing' && <Check className="w-4 h-4" />}
                    </div>
                    <div className="leading-tight hidden sm:block">
                      <p className={`text-xs font-semibold ${isActive ? 'text-white' : 'text-slate-300'}`}>
                        {st.label}
                      </p>
                      <p className="text-[10px] text-slate-400">{st.sub}</p>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Holographic Metallic ElFabriX */}
            <div className="flex-1 flex flex-col items-center justify-center min-w-0">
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
            </div>
          </div>

          {/* Center: Voice Greeting & Push-to-Talk Card */}
          <section className={`xl:col-span-4 ${glassCard} border-cyan-300/45 p-5 flex flex-col justify-between gap-4`}>
            <div className="text-center space-y-2">
              <div className="inline-flex items-center justify-center gap-2 text-cyan-300">
                <span className="h-3 w-0.5 rounded-full bg-cyan-400/70" />
                <span className="h-5 w-0.5 rounded-full bg-cyan-300" />
                <Mic className="w-5 h-5" />
                <span className="h-5 w-0.5 rounded-full bg-cyan-300" />
                <span className="h-3 w-0.5 rounded-full bg-cyan-400/70" />
              </div>
              <h2 className="text-2xl font-bold text-white leading-tight">{greeting}!</h2>
              <p className="text-sm font-medium text-slate-100">
                {apiHealthy === false
                  ? 'Backend API unreachable.'
                  : liveStatus?.geminiConfigured
                  ? 'ElFabriX is ready.'
                  : 'Add API key for live AI replies.'}
              </p>
              <p className="text-sm font-semibold text-cyan-300">How may I assist you?</p>
            </div>

            {/* Glowing Circular Mic Push-to-Talk Button */}
            <div className="flex flex-col items-center gap-2.5">
              <button
                type="button"
                onClick={onToggleMic}
                aria-pressed={micActive}
                aria-label={micActive ? 'Stop listening and send voice command' : 'Tap to speak to ElFabriX AI'}
                className={`w-20 h-20 rounded-full border-2 flex items-center justify-center transition-all duration-200 hover:scale-105 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300 ${
                  micActive
                    ? 'bg-emerald-500/30 border-emerald-300 text-emerald-100 shadow-[0_0_32px_rgba(16,185,129,0.7)]'
                    : 'bg-cyan-500/20 border-cyan-300 text-cyan-100 shadow-[0_0_32px_rgba(34,211,238,0.6)]'
                }`}
              >
                {micActive ? <MicOff className="w-8 h-8" /> : <Mic className="w-8 h-8" />}
              </button>
              <p className="text-[11px] text-slate-300 text-center line-clamp-2 max-w-[230px]">
                {micActive ? 'Listening… tap to stop & send' : lastReply}
              </p>
            </div>

            {/* Subtle text command fallback */}
            <form onSubmit={onSubmitQuickOrb} className="flex items-center gap-1.5">
              <input
                type="text"
                value={orbQuickInput}
                onChange={(e) => onOrbQuickInputChange(e.target.value)}
                disabled={isOrbProcessing}
                placeholder="Type a command to Orb..."
                className="flex-1 h-8 px-2.5 rounded-lg bg-[#030e24] border border-cyan-400/25 text-[11.5px] text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-300"
              />
              <button
                type="submit"
                disabled={!orbQuickInput.trim() || isOrbProcessing}
                aria-label="Send command to Orb"
                className="h-8 px-2.5 rounded-lg bg-cyan-500 text-slate-950 font-semibold text-xs hover:bg-cyan-400 disabled:opacity-40"
              >
                <Send className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate?.('telegram')}
                title="Open Telegram"
                aria-label="Open Telegram"
                className="h-8 px-2 rounded-lg bg-sky-500/15 border border-sky-400/40 text-sky-200 hover:bg-sky-500/25 inline-flex items-center gap-1 text-[10.5px] font-semibold shrink-0"
              >
                <Send className="w-3 h-3" />
                <span>TG</span>
              </button>
            </form>

            {orbError && (
              <div className="rounded-lg bg-rose-500/15 border border-rose-400/40 px-2.5 py-1.5 text-[11px] text-rose-200 flex items-center justify-between gap-2">
                <span className="truncate">{orbError}</span>
                <button type="button" onClick={onDismissOrbError} className="text-rose-200 hover:text-white">
                  <X className="w-3 h-3" />
                </button>
              </div>
            )}

            {/* 3 Control Buttons matching screenshot: Mute / Stop / Settings */}
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={onToggleMute}
                className="flex flex-col items-center justify-center gap-1 py-2.5 rounded-xl bg-[#07193a] border border-cyan-400/25 text-[11px] font-medium text-slate-200 hover:border-cyan-300/60"
              >
                {isMuted ? <VolumeX className="w-4 h-4 text-rose-300" /> : <Volume2 className="w-4 h-4 text-cyan-300" />}
                <span>{isMuted ? 'Unmute' : 'Mute'}</span>
              </button>
              <button
                type="button"
                onClick={onStopOperation}
                className="flex flex-col items-center justify-center gap-1 py-2.5 rounded-xl bg-[#07193a] border border-cyan-400/25 text-[11px] font-medium text-slate-200 hover:border-rose-400/60"
              >
                <Square className="w-4 h-4 fill-current text-slate-100" />
                <span>Stop</span>
              </button>
              <button
                type="button"
                onClick={onOpenSettings}
                className="flex flex-col items-center justify-center gap-1 py-2.5 rounded-xl bg-[#07193a] border border-cyan-400/25 text-[11px] font-medium text-slate-200 hover:border-cyan-300/60"
              >
                <Settings className="w-4 h-4 text-cyan-300" />
                <span>Settings</span>
              </button>
            </div>
            <p className="text-[10px] font-mono text-center text-slate-400 truncate" title={caption}>
              {caption}
            </p>
          </section>

          {/* Far Right: Unified Messaging Panel */}
          <section className={`xl:col-span-3 ${glassCard} p-4 flex flex-col gap-3`}>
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
                    ? `${weatherSummary.location} · ${weatherSummary.tempC}°C · ${weatherSummary.condition}`
                    : 'Live forecast & city conditions',
                  icon: CloudSun,
                  iconBg: 'bg-sky-400 text-slate-950 shadow-[0_0_12px_rgba(56,189,248,0.45)]',
                  target: 'weather' as NavSection,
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
