import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  Bot,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  FileText,
  GitBranch,
  Lightbulb,
  ListTodo,
  Megaphone,
  Plus,
  RefreshCw,
  Route,
  Send,
  Settings,
  Sparkles,
  Wrench,
  Zap,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { COMMAND_CENTER_AREAS } from '../data/commandCenterSync';
import { INSIGHTS_30D, INSIGHTS_6M } from '../data/seedData';
import type {
  ActivityEvent,
  AgentRecord,
  AgentTask,
  AppSettings,
  DispatchNotice,
  EnvKeyValueRow,
  NavSection,
  ScheduledRun,
} from '../types';
import { HeroBannerBackdrop, KpiSparkline, OpenClawCrest } from './OpenClawArt';

interface OverviewViewProps {
  settings: AppSettings;
  agents: AgentRecord[];
  tasks: AgentTask[];
  activity: ActivityEvent[];
  scheduledRuns: ScheduledRun[];
  dispatches: DispatchNotice[];
  envRows?: EnvKeyValueRow[];
  workflowCount?: number;
  toolCount?: number;
  onNavigate: (section: NavSection) => void;
  onOpenDeployModal: () => void;
  onOpenTaskModal: () => void;
  onOpenWorkflowModal: () => void;
  onExportReport: () => void;
  applicationCount?: number;
  integrationCount?: number;
  webAppCount?: number;
  appProjectCount?: number;
}

const DONUT_COLORS = ['#3b82f6', '#8b5cf6', '#22c55e', '#f59e0b', '#ec4899'];

const BAR_GRADIENTS = [
  { id: 'barBlue', top: '#38bdf8', bottom: '#2563eb' },
  { id: 'barViolet', top: '#a78bfa', bottom: '#7c3aed' },
  { id: 'barEmerald', top: '#34d399', bottom: '#059669' },
  { id: 'barAmber', top: '#fbbf24', bottom: '#ea580c' },
  { id: 'barPink', top: '#f472b6', bottom: '#db2777' },
];

export function OverviewView({
  settings,
  agents,
  tasks,
  activity,
  scheduledRuns,
  dispatches,
  envRows = [],
  workflowCount = 0,
  toolCount = 0,
  onNavigate,
  onOpenDeployModal,
  onOpenTaskModal,
  onOpenWorkflowModal,
  onExportReport,
  applicationCount = 0,
  integrationCount = 0,
  webAppCount = 0,
  appProjectCount = 0,
}: OverviewViewProps) {
  const [dispatchOffset, setDispatchOffset] = useState(0);
  const [distMode, setDistMode] = useState<'By Role' | 'By Provider'>('By Role');
  const [insightRange, setInsightRange] = useState<'Last 6 Months' | 'Last 30 Days'>('Last 6 Months');
  const [liveHealth, setLiveHealth] = useState<{
    apiHealthy: boolean;
    geminiConfigured: boolean;
    telegramConfigured: boolean;
    pendingApprovals: number;
    integrationsWorking: number;
    integrationsTotal: number;
    githubConfigured: boolean;
    hostingerConfigured: boolean;
    checkedAt: string;
  } | null>(null);
  const [isRefreshingHealth, setIsRefreshingHealth] = useState(false);

  const refreshLiveHealth = useCallback(async () => {
    setIsRefreshingHealth(true);
    try {
      const [hRes, lRes, apiRes, webRes] = await Promise.all([
        fetch('/api/health').catch(() => null),
        fetch('/api/laptop-manager/status').catch(() => null),
        fetch('/api/api-integrations').catch(() => null),
        fetch('/api/webapps/integrations/status').catch(() => null),
      ]);
      const apiHealthy = Boolean(hRes && hRes.ok);
      let geminiConfigured = false;
      let telegramConfigured = false;
      let pendingApprovals = 0;
      let integrationsWorking = 0;
      let integrationsTotal = 0;
      let githubConfigured = false;
      let hostingerConfigured = false;
      if (lRes && lRes.ok) {
        const lData = await lRes.json();
        geminiConfigured = Boolean(lData.geminiConfigured);
        telegramConfigured = Boolean(lData.telegramConfigured);
        pendingApprovals = Number(lData.counts?.pendingApprovals ?? 0);
      }
      if (apiRes && apiRes.ok) {
        const aData = await apiRes.json();
        const list = Array.isArray(aData.integrations) ? aData.integrations : [];
        integrationsTotal = list.length;
        integrationsWorking = list.filter((i: { lastStatus?: string }) => i.lastStatus === 'working').length;
      }
      if (webRes && webRes.ok) {
        const wData = await webRes.json();
        githubConfigured = Boolean(wData.githubConfigured);
        hostingerConfigured = Boolean(wData.hostingerConfigured);
      }
      setLiveHealth({
        apiHealthy,
        geminiConfigured,
        telegramConfigured,
        pendingApprovals,
        integrationsWorking,
        integrationsTotal,
        githubConfigured,
        hostingerConfigured,
        checkedAt: new Date().toLocaleTimeString(),
      });
    } catch {
      setLiveHealth(null);
    } finally {
      setIsRefreshingHealth(false);
    }
  }, []);

  useEffect(() => {
    void refreshLiveHealth();
  }, [refreshLiveHealth]);

  const now = useMemo(() => new Date(), []);
  const formattedDate = useMemo(
    () =>
      new Intl.DateTimeFormat('en-US', {
        weekday: 'short',
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      }).format(now),
    [now]
  );
  const greeting = useMemo(() => {
    const hour = now.getHours();
    if (hour < 12) return 'Good Morning,';
    if (hour < 18) return 'Good Afternoon,';
    return 'Good Evening,';
  }, [now]);

  // Derived KPI metrics tied directly to live state
  const activeAgents = agents.filter((a) => a.status === 'Active').length;
  const idleAgents = agents.filter((a) => a.status === 'Idle').length;
  const pausedAgents = agents.filter((a) => a.status === 'Paused').length;
  const degradedAgents = agents.filter((a) => a.status === 'Degraded').length;
  const populatedEnvKeys = envRows.filter((r) => r.key.trim().length > 0);
  const connectedEnvKeys = populatedEnvKeys.filter((r) => r.connected).length;
  const agentIdSet = new Set(agents.map((a) => a.id));
  const linkedAgentIds = new Set<string>();
  populatedEnvKeys.forEach((row) =>
    (row.assignedAgentIds ?? []).forEach((id) => {
      if (agentIdSet.has(id)) linkedAgentIds.add(id);
    })
  );
  const queuedAndRetrying = tasks.filter(
    (t) => t.status === 'Queued' || t.status === 'Retrying'
  ).length;
  const runningTasks = tasks.filter((t) => t.status === 'Running').length;
  const failedTasks = tasks.filter((t) => t.status === 'Failed').length;
  const totalCompletedRuns = agents.reduce((sum, a) => sum + a.tasksCompleted, 0);

  // Rotate dispatch notices with prev/next buttons
  const rotatedDispatches = useMemo(() => {
    const len = dispatches.length;
    if (len === 0) return [];
    return dispatches.map((_, i) => dispatches[(i + dispatchOffset) % len]);
  }, [dispatches, dispatchOffset]);

  // Task Status Donut breakdown using EXACT live task counts (no artificial multipliers)
  const statusData = useMemo(() => {
    const raw = [
      { name: 'Completed', value: tasks.filter((t) => t.status === 'Completed').length },
      { name: 'Running', value: tasks.filter((t) => t.status === 'Running').length },
      { name: 'Queued', value: tasks.filter((t) => t.status === 'Queued').length },
      { name: 'Retrying', value: tasks.filter((t) => t.status === 'Retrying').length },
      { name: 'Failed', value: tasks.filter((t) => t.status === 'Failed').length },
    ];
    const total = raw.reduce((s, r) => s + r.value, 0);
    return {
      total,
      items: raw.map((r, idx) => ({
        ...r,
        color: DONUT_COLORS[idx],
        pct: total > 0 ? Math.round((r.value / total) * 100) : 0,
      })),
    };
  }, [tasks]);

  // Distribution Bar Chart data
  const distributionData = useMemo(() => {
    const bucket = new Map<string, number>();
    agents.forEach((agent) => {
      const key = distMode === 'By Role' ? agent.role : agent.provider;
      bucket.set(key, (bucket.get(key) ?? 0) + agent.tasksCompleted);
    });
    return Array.from(bucket.entries())
      .map(([label, count]) => ({
        label: label === 'Orchestrator' ? 'Orch.' : label,
        fullLabel: label,
        count,
      }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);
  }, [agents, distMode]);

  const insightsData = insightRange === 'Last 6 Months' ? INSIGHTS_6M : INSIGHTS_30D;

  const activityMeta = (kind: ActivityEvent['kind']) => {
    switch (kind) {
      case 'deploy':
        return { icon: Bot, bg: 'bg-emerald-500/20 text-emerald-300 border-emerald-400/35' };
      case 'complete':
        return { icon: CheckCircle2, bg: 'bg-blue-500/20 text-blue-300 border-blue-400/35' };
      case 'route':
        return { icon: Route, bg: 'bg-violet-500/20 text-violet-300 border-violet-400/35' };
      case 'schedule':
        return { icon: Calendar, bg: 'bg-amber-500/20 text-amber-300 border-amber-400/35' };
      case 'alert':
        return { icon: AlertTriangle, bg: 'bg-rose-500/20 text-rose-300 border-rose-400/35' };
    }
  };

  const quickActions = [
    {
      label: 'Deploy Agent',
      icon: Plus,
      onClick: onOpenDeployModal,
      tileClass:
        'bg-gradient-to-br from-blue-500/22 to-blue-900/35 border-blue-400/25 hover:border-blue-400/60',
      iconClass: 'bg-blue-500/25 text-blue-300 border-blue-400/35',
    },
    {
      label: 'Run Pipeline',
      icon: GitBranch,
      onClick: onOpenWorkflowModal,
      tileClass:
        'bg-gradient-to-br from-emerald-500/22 to-emerald-950/35 border-emerald-400/25 hover:border-emerald-400/60',
      iconClass: 'bg-emerald-500/25 text-emerald-300 border-emerald-400/35',
    },
    {
      label: 'Queue Task',
      icon: ListTodo,
      onClick: onOpenTaskModal,
      tileClass:
        'bg-gradient-to-br from-violet-500/22 to-purple-950/35 border-violet-400/25 hover:border-violet-400/60',
      iconClass: 'bg-violet-500/25 text-violet-300 border-violet-400/35',
    },
    {
      label: 'Export Report',
      icon: Download,
      onClick: onExportReport,
      tileClass:
        'bg-gradient-to-br from-amber-500/22 to-orange-950/35 border-amber-400/25 hover:border-amber-400/60',
      iconClass: 'bg-amber-500/25 text-amber-300 border-amber-400/35',
    },
    {
      label: 'Model Routes',
      icon: Route,
      onClick: () => onNavigate('routing'),
      tileClass:
        'bg-gradient-to-br from-fuchsia-500/20 to-indigo-950/35 border-fuchsia-400/25 hover:border-fuchsia-400/60',
      iconClass: 'bg-fuchsia-500/25 text-fuchsia-300 border-fuchsia-400/35',
    },
    {
      label: 'Settings',
      icon: Settings,
      onClick: () => onNavigate('settings'),
      tileClass:
        'bg-gradient-to-br from-cyan-500/20 to-slate-900/45 border-cyan-400/25 hover:border-cyan-400/60',
      iconClass: 'bg-cyan-500/25 text-cyan-300 border-cyan-400/35',
    },
  ];

  const kpiCards = [
    {
      label: 'Total Agents',
      value: agents.length.toLocaleString(),
      statusTag: `${degradedAgents} degraded`,
      sub: `${idleAgents} idle · ${pausedAgents} paused`,
      cardClass: 'kpi-blue',
      iconBg: 'bg-sky-500/90 text-white shadow-lg shadow-sky-500/30',
      icon: Bot,
      sparkColor: '#60a5fa',
      sparkData: [6, 9, 7, 13, 10, 16, 15, 20],
      sparkId: 'sp-blue',
      target: 'agents' as NavSection,
    },
    {
      label: 'Active Agents',
      value: activeAgents.toLocaleString(),
      statusTag: `${agents.length > 0 ? Math.round((activeAgents / agents.length) * 100) : 0}% of fleet`,
      sub: `${linkedAgentIds.size}/${agents.length} linked to API keys`,
      cardClass: 'kpi-emerald',
      iconBg: 'bg-emerald-400/90 text-slate-950 shadow-lg shadow-emerald-500/30',
      icon: Activity,
      sparkColor: '#34d399',
      sparkData: [8, 12, 10, 15, 13, 18, 16, 21],
      sparkId: 'sp-emerald',
      target: 'agents' as NavSection,
    },
    {
      label: 'Queued & Retrying',
      value: queuedAndRetrying.toLocaleString(),
      statusTag: `${runningTasks} running`,
      sub: `${failedTasks} failed task(s)`,
      cardClass: 'kpi-purple',
      iconBg: 'bg-violet-500/90 text-white shadow-lg shadow-violet-500/30',
      icon: ListTodo,
      sparkColor: '#c084fc',
      sparkData: [14, 10, 16, 12, 9, 13, 10, 8],
      sparkId: 'sp-purple',
      target: 'tasks' as NavSection,
    },
    {
      label: 'Runs Recorded',
      value: totalCompletedRuns.toLocaleString(),
      statusTag: 'Demo Data',
      sub: `${tasks.length} tracked task(s)`,
      cardClass: 'kpi-amber',
      iconBg: 'bg-amber-400/90 text-slate-950 shadow-lg shadow-amber-500/30',
      icon: FileText,
      sparkColor: '#fbbf24',
      sparkData: [5, 11, 8, 14, 11, 17, 15, 22],
      sparkId: 'sp-amber',
      target: 'logs' as NavSection,
    },
  ];

  return (
    <div className="space-y-4">
      {/* 1. Dispatch Ticker Strip */}
      <div className="panel-surface rounded-2xl flex items-center gap-3 p-1.5 pr-3 overflow-hidden">
        <button
          type="button"
          onClick={() => onNavigate('logs')}
          className="flex items-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-indigo-500 via-violet-500 to-fuchsia-500 text-white text-xs font-semibold whitespace-nowrap shrink-0 shadow-md shadow-violet-600/30 hover:brightness-110 transition"
        >
          <Megaphone className="w-3.5 h-3.5" />
          <span>Dispatch</span>
        </button>

        <div className="flex-1 min-w-0 flex items-center gap-5 overflow-hidden px-1">
          {rotatedDispatches.map((item, idx) => (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.targetSection)}
              className={`items-center gap-2 text-xs text-slate-200 hover:text-sky-200 transition-colors truncate ${
                idx === 0 ? 'flex' : idx === 1 ? 'hidden md:flex' : 'hidden xl:flex'
              }`}
            >
              <span className="truncate">{item.text}</span>
              <span
                className={`text-[10px] font-semibold px-1.5 py-0.5 rounded shrink-0 ${
                  item.tag === 'New'
                    ? 'bg-emerald-500/20 text-emerald-300'
                    : item.tag === 'Info'
                    ? 'bg-sky-500/20 text-sky-300'
                    : 'bg-violet-500/20 text-violet-300'
                }`}
              >
                {item.tag}
              </span>
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() =>
              setDispatchOffset((prev) => (prev - 1 + dispatches.length) % dispatches.length)
            }
            aria-label="Previous notice"
            className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-300 hover:text-white hover:bg-white/10 transition-colors"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setDispatchOffset((prev) => (prev + 1) % dispatches.length)}
            aria-label="Next notice"
            className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-300 hover:text-white hover:bg-white/10 transition-colors"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* 2. Hero Split Row (Wide Banner + Operator Greeting Card) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-stretch">
        <div className="xl:col-span-9 relative rounded-2xl overflow-hidden border border-sky-400/28 shadow-xl min-h-[158px] flex flex-col justify-center px-6 py-5">
          <HeroBannerBackdrop />
          <div className="relative z-10 max-w-xl">
            <h1 className="text-3xl sm:text-[34px] font-bold tracking-tight text-white leading-tight">
              {settings.workspaceName}
            </h1>
            <p className="text-[15px] font-medium text-sky-100 mt-1">
              Multi-Agent Control Plane
            </p>
            <p className="text-xs sm:text-[13px] text-slate-200/85 mt-2.5">
              Specialized Agents &nbsp;|&nbsp; Coordinated Workflows &nbsp;|&nbsp; Verified Execution
            </p>
          </div>
        </div>

        <div className="xl:col-span-3 panel-surface rounded-2xl p-5 flex items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-xs text-slate-300">
              <Calendar className="w-3.5 h-3.5 text-sky-300 shrink-0" />
              <span className="tabular-nums truncate">{formattedDate}</span>
            </div>
            <p className="text-sm text-slate-300 mt-3">{greeting}</p>
            <p className="text-lg font-bold text-white tracking-tight truncate">
              {settings.operatorName}
            </p>
            <p className="text-[11.5px] text-slate-400 mt-0.5 truncate">
              {settings.operatorRole
                ? `${settings.operatorRole} · ${settings.workspaceName}`
                : settings.workspaceName}
            </p>
          </div>

          <div className="flex flex-col items-center text-center shrink-0">
            <OpenClawCrest className="w-[2cm] h-[2cm]" />
            <span className="text-[10.5px] font-medium text-slate-300 leading-tight mt-0.5">
              {liveHealth === null ? 'Checking…' : liveHealth.apiHealthy ? 'API Reachable' : 'API Unreachable'}
            </span>
          </div>
        </div>
      </div>

      {/* 2b. Command Center Live Status & ElFabriX Entry Strip */}
      <section className="panel-surface rounded-2xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 border border-cyan-400/20">
        <div className="flex flex-wrap items-center gap-2.5 text-[11px] font-mono">
          <span className="px-2.5 py-1 rounded-full border bg-[#07122a] border-white/10 text-slate-200 inline-flex items-center gap-1.5">
            <span className={`w-2 h-2 rounded-full ${liveHealth?.apiHealthy ? 'bg-emerald-400' : liveHealth ? 'bg-rose-400' : 'bg-slate-500'}`} />
            Backend API: {liveHealth === null ? 'Unknown' : liveHealth.apiHealthy ? 'Healthy' : 'Unavailable'}
          </span>
          <span className="px-2.5 py-1 rounded-full border bg-[#07122a] border-white/10 text-slate-200 inline-flex items-center gap-1.5">
            <span className={`w-2 h-2 rounded-full ${liveHealth?.geminiConfigured ? 'bg-emerald-400' : liveHealth ? 'bg-amber-400' : 'bg-slate-500'}`} />
            ElFabriX: {liveHealth === null ? 'Unknown' : liveHealth.geminiConfigured ? 'Configured' : 'Needs Key'}
          </span>
          <span className="px-2.5 py-1 rounded-full border bg-[#07122a] border-white/10 text-slate-200 inline-flex items-center gap-1.5">
            <span className={`w-2 h-2 rounded-full ${liveHealth?.telegramConfigured ? 'bg-emerald-400' : liveHealth ? 'bg-amber-400' : 'bg-slate-500'}`} />
            Telegram: {liveHealth === null ? 'Unknown' : liveHealth.telegramConfigured ? 'Configured' : 'Needs Setup'}
          </span>
          <button
            type="button"
            onClick={() => onNavigate('settings')}
            className="px-2.5 py-1 rounded-full border bg-[#07122a] border-white/10 hover:border-sky-400/40 text-slate-200 inline-flex items-center gap-1.5 transition-colors"
          >
            <span
              className={`w-2 h-2 rounded-full ${
                liveHealth && liveHealth.integrationsWorking > 0
                  ? 'bg-emerald-400'
                  : liveHealth
                  ? 'bg-amber-400'
                  : 'bg-slate-500'
              }`}
            />
            APIs:{' '}
            {liveHealth === null
              ? 'Unknown'
              : `${liveHealth.integrationsWorking}/${liveHealth.integrationsTotal} Working`}
          </button>
          <button
            type="button"
            onClick={() => onNavigate('webapp-application')}
            className="px-2.5 py-1 rounded-full border bg-[#07122a] border-white/10 hover:border-sky-400/40 text-slate-200 inline-flex items-center gap-1.5 transition-colors"
          >
            <span
              className={`w-2 h-2 rounded-full ${
                liveHealth?.githubConfigured && liveHealth?.hostingerConfigured
                  ? 'bg-emerald-400'
                  : liveHealth
                  ? 'bg-amber-400'
                  : 'bg-slate-500'
              }`}
            />
            Deploy:{' '}
            {liveHealth === null
              ? 'Unknown'
              : `GH ${liveHealth.githubConfigured ? 'OK' : 'Off'} · HS ${
                  liveHealth.hostingerConfigured ? 'OK' : 'Off'
                }`}
          </button>
          {liveHealth?.checkedAt && (
            <span className="text-slate-500">Checked {liveHealth.checkedAt}</span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void refreshLiveHealth()}
            disabled={isRefreshingHealth}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-[#0f2148] border border-white/15 text-slate-200 hover:border-cyan-400/50 disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isRefreshingHealth ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('telegram')}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-[#0f2148] border border-white/15 text-slate-200 hover:border-cyan-400/50"
          >
            <Send className="w-3.5 h-3.5 text-cyan-300" />
            <span>Telegram</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('diagnostics')}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-[#0f2148] border border-white/15 text-slate-200 hover:border-cyan-400/50"
          >
            <Wrench className="w-3.5 h-3.5 text-amber-300" />
            <span>
              Diagnostics{liveHealth && liveHealth.pendingApprovals > 0 ? ` (${liveHealth.pendingApprovals})` : ''}
            </span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('elfabrix')}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-cyan-500 text-slate-950 hover:bg-cyan-400"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Open ElFabriX</span>
          </button>
        </div>
      </section>

      {/* 3. Main Bento Body: Left 8-col + Right 4-col */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        {/* Left & Center 8 columns */}
        <div className="xl:col-span-8 space-y-4">
          {/* 4 Accent KPI Sparkline Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            {kpiCards.map((card) => {
              const Icon = card.icon;
              return (
                <button
                  key={card.label}
                  type="button"
                  onClick={() => onNavigate(card.target)}
                  className={`${card.cardClass} rounded-2xl p-4 text-left transition-transform duration-150 hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-300`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div
                      className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${card.iconBg}`}
                    >
                      <Icon className="w-[18px] h-[18px]" />
                    </div>
                    <div className="text-right">
                      <p className="text-[11.5px] font-medium text-slate-200/90 whitespace-nowrap">
                        {card.label}
                      </p>
                      <p className="text-[26px] font-bold text-white leading-tight tracking-tight tabular-nums mt-0.5">
                        {card.value}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-end justify-between gap-2 mt-3">
                    <KpiSparkline
                      values={card.sparkData}
                      stroke={card.sparkColor}
                      fillId={card.sparkId}
                    />
                    <div className="text-right leading-tight">
                      <div className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-cyan-200 tabular-nums">
                        <span>{card.statusTag}</span>
                      </div>
                      <p className="text-[10.5px] text-slate-300/80 whitespace-nowrap">{card.sub}</p>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Middle Chart Row: Task Status Donut + Agent Distribution Bars */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Donut Card */}
            <section className="panel-surface rounded-2xl p-5 flex flex-col">
              <div className="flex items-center justify-between gap-2 mb-3">
                <div className="flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-sky-300" />
                  <h2 className="text-[15px] font-semibold text-white">Task Overview</h2>
                </div>
                <span className="px-2 py-0.5 rounded bg-emerald-500/15 border border-emerald-400/30 text-[10.5px] font-mono text-emerald-300">
                  Exact Queue Counts
                </span>
              </div>

              <div className="flex-1 flex flex-col sm:flex-row items-center gap-4 min-h-[196px]">
                <div className="relative w-[158px] h-[158px] shrink-0">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={statusData.items}
                        dataKey="value"
                        nameKey="name"
                        innerRadius={48}
                        outerRadius={72}
                        paddingAngle={2}
                        stroke="none"
                      >
                        {statusData.items.map((entry) => (
                          <Cell key={entry.name} fill={entry.color} />
                        ))}
                      </Pie>
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#091633',
                          borderColor: 'rgba(125,180,255,0.28)',
                          borderRadius: '10px',
                          fontSize: '12px',
                          color: '#f8fafc',
                        }}
                        itemStyle={{ color: '#e2e8f0' }}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                  <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                    <span className="text-[10.5px] text-slate-400">Total Tasks</span>
                    <span className="text-xl font-bold text-white tabular-nums">
                      {statusData.total}
                    </span>
                  </div>
                </div>

                <div className="flex-1 w-full space-y-2">
                  {statusData.items.map((item) => (
                    <div
                      key={item.name}
                      className="flex items-center justify-between text-xs gap-2"
                    >
                      <span className="flex items-center gap-2 text-slate-200 min-w-0">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: item.color }}
                        />
                        <span className="truncate">{item.name}</span>
                      </span>
                      <span className="flex items-center gap-3 tabular-nums shrink-0">
                        <span className="font-semibold text-white">{item.value}</span>
                        <span className="text-slate-400 w-8 text-right">{item.pct}%</span>
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </section>

            {/* Vertical Bar Chart Card */}
            <section className="panel-surface rounded-2xl p-5 flex flex-col">
              <div className="flex items-center justify-between gap-2 mb-3">
                <div className="flex items-center gap-2">
                  <Bot className="w-4 h-4 text-sky-300" />
                  <h2 className="text-[15px] font-semibold text-white">Agent Workload</h2>
                </div>
                <select
                  aria-label="Workload grouping"
                  value={distMode}
                  onChange={(e) => setDistMode(e.target.value as 'By Role' | 'By Provider')}
                  className="bg-[#0f2148] border border-white/15 rounded-lg px-2.5 py-1 text-[11.5px] text-slate-200 focus:outline-none focus:border-sky-400"
                >
                  <option value="By Role">By Role</option>
                  <option value="By Provider">By Provider</option>
                </select>
              </div>

              <div className="flex-1 min-h-[196px] w-full">
                <ResponsiveContainer width="100%" height={196}>
                  <BarChart
                    data={distributionData}
                    margin={{ top: 14, right: 6, left: -18, bottom: 0 }}
                  >
                    <defs>
                      {BAR_GRADIENTS.map((g) => (
                        <linearGradient key={g.id} id={g.id} x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor={g.top} />
                          <stop offset="100%" stopColor={g.bottom} />
                        </linearGradient>
                      ))}
                    </defs>
                    <CartesianGrid
                      stroke="rgba(148, 178, 232, 0.1)"
                      strokeDasharray="3 3"
                      vertical={false}
                    />
                    <XAxis
                      dataKey="label"
                      axisLine={false}
                      tickLine={false}
                      tick={{ fill: '#b3c5e6', fontSize: 11 }}
                    />
                    <YAxis
                      axisLine={false}
                      tickLine={false}
                      tick={{ fill: '#8ca3cc', fontSize: 11 }}
                    />
                    <Tooltip
                      cursor={{ fill: 'rgba(125,180,255,0.06)' }}
                      contentStyle={{
                        backgroundColor: '#091633',
                        borderColor: 'rgba(125,180,255,0.28)',
                        borderRadius: '10px',
                        fontSize: '12px',
                        color: '#f8fafc',
                      }}
                      formatter={(val) => [`${Number(val ?? 0).toLocaleString()} runs`, 'Completed']}
                      labelFormatter={(_label, payload) =>
                        String(payload?.[0]?.payload?.fullLabel ?? _label)
                      }
                    />
                    <Bar dataKey="count" radius={[8, 8, 2, 2]} maxBarSize={38}>
                      {distributionData.map((entry, idx) => (
                        <Cell
                          key={entry.fullLabel}
                          fill={`url(#${BAR_GRADIENTS[idx % BAR_GRADIENTS.length].id})`}
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>
          </div>

          {/* Bottom Row: Scheduled Runs + Quick Actions 3x2 */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Scheduled Runs */}
            <section className="panel-surface rounded-2xl p-5">
              <div className="flex items-center justify-between mb-3.5">
                <div className="flex items-center gap-2">
                  <Clock className="w-4 h-4 text-sky-300" />
                  <h2 className="text-[15px] font-semibold text-white">Scheduled Runs</h2>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('workflows')}
                  className="inline-flex items-center gap-1 text-xs font-medium text-sky-300 hover:text-sky-200 whitespace-nowrap"
                >
                  <span>View All</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="divide-y divide-white/[0.07]">
                {scheduledRuns.map((run) => (
                  <button
                    key={run.id}
                    type="button"
                    onClick={() => onNavigate('workflows')}
                    className="w-full flex items-center justify-between gap-3 py-3 first:pt-1 last:pb-1 text-left hover:bg-white/[0.03] rounded-lg px-1.5 -mx-1.5 transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-11 h-11 rounded-xl bg-[#10224a] border border-sky-400/20 flex flex-col items-center justify-center shrink-0">
                        <span className="text-sm font-bold text-white leading-none tabular-nums">
                          {run.day}
                        </span>
                        <span className="text-[10px] text-slate-400 mt-0.5">{run.month}</span>
                      </div>
                      <div className="min-w-0">
                        <p className="text-[13px] font-semibold text-white truncate">{run.title}</p>
                        <p className="text-[11.5px] text-slate-400 truncate mt-0.5">{run.detail}</p>
                      </div>
                    </div>

                    <span
                      className={`text-[11px] font-semibold shrink-0 ${
                        run.category === 'Training'
                          ? 'text-sky-300'
                          : run.category === 'Audit'
                          ? 'text-emerald-300'
                          : 'text-violet-300'
                      }`}
                    >
                      {run.category}
                    </span>
                  </button>
                ))}
              </div>
            </section>

            {/* Quick Actions 3x2 grid */}
            <section className="panel-surface rounded-2xl p-5">
              <div className="flex items-center gap-2 mb-3.5">
                <Zap className="w-4 h-4 text-sky-300" />
                <h2 className="text-[15px] font-semibold text-white">Quick Actions</h2>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                {quickActions.map((action) => {
                  const Icon = action.icon;
                  return (
                    <button
                      key={action.label}
                      type="button"
                      onClick={action.onClick}
                      className={`rounded-xl border p-3 flex flex-col items-center justify-center gap-2 text-center transition-all duration-150 hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${action.tileClass}`}
                    >
                      <div
                        className={`w-9 h-9 rounded-lg border flex items-center justify-center ${action.iconClass}`}
                      >
                        <Icon className="w-4 h-4" />
                      </div>
                      <span className="text-[11.5px] font-medium text-slate-100 whitespace-nowrap">
                        {action.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          </div>
        </div>

        {/* Right Column 4 cols: Recent Activity + Execution Insights */}
        <div className="xl:col-span-4 space-y-4">
          {/* Recent Activity Feed */}
          <section className="panel-surface rounded-2xl p-5">
            <div className="flex items-center justify-between mb-3.5">
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-sky-300" />
                <h2 className="text-[15px] font-semibold text-white">Recent Activity</h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('logs')}
                className="inline-flex items-center gap-1 text-xs font-medium text-sky-300 hover:text-sky-200 whitespace-nowrap"
              >
                <span>View All</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="divide-y divide-white/[0.06]">
              {activity.slice(0, 5).map((ev) => {
                const meta = activityMeta(ev.kind);
                const Icon = meta.icon;
                return (
                  <div key={ev.id} className="flex items-start gap-3 py-3 first:pt-1 last:pb-1">
                    <div
                      className={`w-9 h-9 rounded-full border flex items-center justify-center shrink-0 mt-0.5 ${meta.bg}`}
                    >
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-[13px] font-semibold text-white truncate">{ev.title}</p>
                        <span className="text-[11px] text-slate-400 tabular-nums shrink-0">
                          {ev.time}
                        </span>
                      </div>
                      <p className="text-[11.5px] text-slate-400 truncate mt-0.5">{ev.detail}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Execution Insights Dual Line Chart */}
          <section className="panel-surface rounded-2xl p-5">
            <div className="flex items-center justify-between gap-2 mb-2">
              <div className="flex items-center gap-2">
                <Lightbulb className="w-4 h-4 text-sky-300" />
                <h2 className="text-[15px] font-semibold text-white">Fleet Insights</h2>
                <span className="px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-400/30 text-[9.5px] font-mono text-amber-200">
                  Demo Data
                </span>
              </div>
              <select
                aria-label="Fleet insights timeframe"
                value={insightRange}
                onChange={(e) =>
                  setInsightRange(e.target.value as 'Last 6 Months' | 'Last 30 Days')
                }
                className="bg-[#0f2148] border border-white/15 rounded-lg px-2.5 py-1 text-[11.5px] text-slate-200 focus:outline-none focus:border-sky-400"
              >
                <option value="Last 6 Months">Last 6 Months</option>
                <option value="Last 30 Days">Last 30 Days</option>
              </select>
            </div>

            <div className="flex items-center justify-end gap-4 text-[11px] text-slate-300 mb-2">
              <span className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-sky-400" />
                Completed
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-violet-400" />
                Retries
              </span>
            </div>

            <div className="h-[176px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={insightsData} margin={{ top: 6, right: 8, left: -24, bottom: 0 }}>
                  <CartesianGrid
                    stroke="rgba(148, 178, 232, 0.1)"
                    strokeDasharray="3 3"
                    vertical={false}
                  />
                  <XAxis
                    dataKey="period"
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: '#8ca3cc', fontSize: 11 }}
                  />
                  <YAxis
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: '#8ca3cc', fontSize: 11 }}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#091633',
                      borderColor: 'rgba(125,180,255,0.28)',
                      borderRadius: '10px',
                      fontSize: '12px',
                      color: '#f8fafc',
                    }}
                  />
                  <Line
                    type="monotone"
                    dataKey="completed"
                    name="Completed"
                    stroke="#38bdf8"
                    strokeWidth={2.5}
                    dot={{ r: 3.5, fill: '#38bdf8', strokeWidth: 0 }}
                    activeDot={{ r: 5 }}
                  />
                  <Line
                    type="monotone"
                    dataKey="retries"
                    name="Retries"
                    stroke="#a78bfa"
                    strokeWidth={2.5}
                    dot={{ r: 3.5, fill: '#a78bfa', strokeWidth: 0 }}
                    activeDot={{ r: 5 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </section>
        </div>
      </div>

      {/* Synchronized ElFabriX Command Center Architecture Map */}
      <section className="panel-surface rounded-2xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-white/[0.07] pb-3">
          <div>
            <h2 className="text-sm font-semibold text-white">
              ElFabriX Command Center — Synchronized Architecture
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Live mapping of every Command Center area, studio, agent registry, messaging bridge, and diagnostic tool.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono text-sky-300 shrink-0 tabular-nums">
            <span>Apps: {applicationCount}</span>
            <span>WebApps: {webAppCount}</span>
            <span>Mobile: {appProjectCount}</span>
            <span>Agents: {agents.length}</span>
            <span>Workflows: {workflowCount}</span>
            <span>Tools: {toolCount}</span>
            <span>APIs: {populatedEnvKeys.length || integrationCount}</span>
            {populatedEnvKeys.length > 0 && (
              <span className="text-emerald-300">Connected: {connectedEnvKeys}</span>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2.5">
          {COMMAND_CENTER_AREAS.map((area) => {
            const resolvedStatus =
              area.id === 'cc-orb'
                ? liveHealth?.geminiConfigured
                  ? 'Live Verified'
                  : liveHealth
                    ? 'Needs Setup'
                    : area.defaultStatus
                : area.id === 'cc-telegram'
                  ? liveHealth?.telegramConfigured
                    ? 'Live Verified'
                    : liveHealth
                      ? 'Needs Setup'
                      : area.defaultStatus
                  : area.id === 'cc-diagnostics'
                    ? liveHealth?.apiHealthy
                      ? 'Live Verified'
                      : liveHealth
                        ? 'Needs Setup'
                        : area.defaultStatus
                    : area.defaultStatus;
            return (
              <button
                key={area.id}
                type="button"
                onClick={() => onNavigate(area.targetSection)}
                className="text-left rounded-xl bg-[#07122a]/80 border border-white/[0.08] hover:border-sky-400/45 p-3 space-y-1 transition-colors"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-white truncate">
                    <span className="font-mono text-[10px] text-slate-500 mr-1.5">
                      {String(area.order).padStart(2, '0')}
                    </span>
                    {area.name}
                  </span>
                  <ArrowUpRight className="w-3.5 h-3.5 text-sky-300 shrink-0" />
                </div>
                <p className="text-[11px] text-slate-400 line-clamp-2">{area.purpose}</p>
                <p
                  className={`text-[10px] font-mono truncate ${
                    resolvedStatus === 'Live Verified' ? 'text-emerald-300/90' : 'text-amber-300/90'
                  }`}
                >
                  {area.linkedOffice} · {resolvedStatus}
                </p>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}
