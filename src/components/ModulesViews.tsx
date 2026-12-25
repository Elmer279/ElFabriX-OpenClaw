import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Bot,
  Check,
  CheckCircle2,
  Download,
  GitBranch,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Search,
  Trash2,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { DAILY_SPEND_DATA } from '../data/seedData';
import type {
  ActivityEvent,
  AgentRecord,
  AgentRole,
  AgentTask,
  AppSettings,
  EvaluationMetric,
  ModelProvider,
  ModelRoute,
  TaskStatus,
  ToolPermission,
  WorkflowPipeline,
} from '../types';
import { downloadCsv, downloadJson } from '../utils/export';

const ALL_ROLES: AgentRole[] = [
  'Orchestrator',
  'Engineering',
  'Research',
  'Operations',
  'Security',
  'Content',
];

const STATUS_TEXT_COLOR: Record<string, string> = {
  Active: 'text-emerald-300',
  Completed: 'text-emerald-300',
  Running: 'text-sky-300',
  Idle: 'text-slate-300',
  Queued: 'text-violet-300',
  Paused: 'text-amber-300',
  Retrying: 'text-amber-300',
  Degraded: 'text-rose-300',
  Failed: 'text-rose-300',
};

function SectionHeader({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-white">{title}</h1>
        <p className="text-xs sm:text-sm text-slate-400 mt-0.5">{subtitle}</p>
      </div>
      {action && <div className="shrink-0 flex items-center gap-2">{action}</div>}
    </div>
  );
}

/* 1. Agent Registry */
export function AgentRegistryView({
  agents,
  onOpenDeploy,
  onInspect,
  onToggleStatus,
}: {
  agents: AgentRecord[];
  onOpenDeploy: () => void;
  onInspect: (agent: AgentRecord) => void;
  onToggleStatus: (id: string) => void;
}) {
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<'All' | AgentRole>('All');
  const [statusFilter, setStatusFilter] = useState<'All' | AgentRecord['status']>('All');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return agents.filter((a) => {
      if (roleFilter !== 'All' && a.role !== roleFilter) return false;
      if (statusFilter !== 'All' && a.status !== statusFilter) return false;
      if (
        q &&
        !a.name.toLowerCase().includes(q) &&
        !a.model.toLowerCase().includes(q) &&
        !a.codename.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [agents, search, roleFilter, statusFilter]);

  return (
    <div className="space-y-4">
      <SectionHeader
        title="Agent Registry"
        subtitle="Manage deployed autonomous agents, model bindings, and execution limits."
        action={
          <>
            <button
              type="button"
              onClick={() =>
                downloadCsv(
                  'openclaw-agents.csv',
                  agents.map((a) => ({
                    Name: a.name,
                    Codename: a.codename,
                    Role: a.role,
                    Status: a.status,
                    Provider: a.provider,
                    Model: a.model,
                    SuccessRate: a.successRate,
                    TasksCompleted: a.tasksCompleted,
                    MonthlyCostUsd: a.monthlyCostUsd,
                  }))
                )
              }
              className="px-3.5 py-2 rounded-lg text-xs font-medium bg-[#0e1f44] border border-white/15 text-slate-200 hover:bg-white/10 inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Export CSV
            </button>
            <button
              type="button"
              onClick={onOpenDeploy}
              className="px-4 py-2 rounded-lg text-xs font-semibold bg-gradient-to-r from-blue-600 to-sky-500 text-white hover:brightness-110 inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              Deploy Agent
            </button>
          </>
        }
      />

      <div className="panel-surface rounded-2xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter by name, codename, or model..."
            className="w-full h-9 pl-9 pr-3 rounded-lg bg-[#07122a] border border-white/15 text-xs text-white placeholder:text-slate-400 focus:outline-none focus:border-sky-400"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter by role"
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value as 'All' | AgentRole)}
            className="h-9 px-3 rounded-lg bg-[#07122a] border border-white/15 text-xs text-slate-200 focus:outline-none focus:border-sky-400"
          >
            <option value="All">All Roles</option>
            {ALL_ROLES.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(e.target.value as 'All' | AgentRecord['status'])
            }
            className="h-9 px-3 rounded-lg bg-[#07122a] border border-white/15 text-xs text-slate-200 focus:outline-none focus:border-sky-400"
          >
            <option value="All">All Statuses</option>
            <option value="Active">Active</option>
            <option value="Idle">Idle</option>
            <option value="Paused">Paused</option>
            <option value="Degraded">Degraded</option>
          </select>
        </div>
      </div>

      <div className="panel-surface rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-white/[0.08] text-slate-400 font-medium">
                <th className="px-5 py-3">Agent</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">Model</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Runs</th>
                <th className="px-4 py-3 text-right">Pass Rate</th>
                <th className="px-4 py-3 text-right">Latency</th>
                <th className="px-4 py-3 text-right">Spend</th>
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06]">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-5 py-10 text-center text-slate-400">
                    No agents match your current filter.
                  </td>
                </tr>
              ) : (
                filtered.map((agent) => (
                  <tr
                    key={agent.id}
                    className="hover:bg-white/[0.03] transition-colors cursor-pointer"
                    onClick={() => onInspect(agent)}
                  >
                    <td className="px-5 py-3">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-lg bg-sky-500/15 border border-sky-400/25 flex items-center justify-center text-sky-300 shrink-0">
                          <Bot className="w-4 h-4" />
                        </div>
                        <div>
                          <div className="font-semibold text-white">{agent.name}</div>
                          <div className="text-[11px] font-mono text-slate-400">
                            {agent.codename}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-slate-200">{agent.role}</td>
                    <td className="px-4 py-3 text-slate-300 whitespace-nowrap">
                      {agent.model}
                    </td>
                    <td className="px-4 py-3">
                      <span className={`font-semibold ${STATUS_TEXT_COLOR[agent.status]}`}>
                        {agent.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums text-white">
                      {agent.tasksCompleted.toLocaleString()}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums text-slate-100">
                      {agent.successRate}%
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums text-slate-300">
                      {agent.avgLatencySec}s
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums text-slate-100">
                      ${agent.monthlyCostUsd}
                    </td>
                    <td
                      className="px-5 py-3 text-right whitespace-nowrap"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        onClick={() => onToggleStatus(agent.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-white/15 text-[11px] text-slate-200 hover:bg-white/10"
                      >
                        {agent.status === 'Paused' ? (
                          <>
                            <Play className="w-3 h-3" /> Resume
                          </>
                        ) : (
                          <>
                            <Pause className="w-3 h-3" /> Pause
                          </>
                        )}
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

/* 2. Workflows View */
export function WorkflowsView({
  workflows,
  onTriggerPipeline,
}: {
  workflows: WorkflowPipeline[];
  onTriggerPipeline: (workflowId: string) => void;
}) {
  return (
    <div className="space-y-4">
      <SectionHeader
        title="Workflows"
        subtitle="Multi-agent handoff pipelines orchestrated across roles with deterministic verification."
      />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {workflows.map((wf) => (
          <section key={wf.id} className="panel-surface rounded-2xl p-5 flex flex-col gap-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 text-xs text-sky-300 font-medium">
                  <GitBranch className="w-3.5 h-3.5" />
                  <span>{wf.category}</span>
                  <span aria-hidden="true" className="text-slate-600">
                    ·
                  </span>
                  <span className="text-slate-400">{wf.schedule}</span>
                </div>
                <h2 className="text-lg font-bold text-white mt-1">{wf.name}</h2>
                <p className="text-xs text-slate-400 mt-1 leading-relaxed">{wf.description}</p>
              </div>
              <button
                type="button"
                disabled={wf.isRunning}
                onClick={() => onTriggerPipeline(wf.id)}
                className="px-3.5 py-2 rounded-lg text-xs font-semibold bg-gradient-to-r from-emerald-500 to-teal-500 text-slate-950 hover:brightness-110 disabled:opacity-60 whitespace-nowrap shrink-0 inline-flex items-center gap-1.5"
              >
                <Play className="w-3.5 h-3.5" />
                {wf.isRunning ? 'Running...' : 'Run Pipeline'}
              </button>
            </div>

            {/* Step Chain */}
            <div className="flex flex-wrap items-center gap-2 pt-1">
              {wf.steps.map((step, idx) => (
                <React.Fragment key={step.id}>
                  <div
                    className={`px-3 py-2 rounded-xl border text-xs min-w-[116px] ${
                      step.status === 'Running'
                        ? 'bg-sky-500/20 border-sky-400/60 text-white'
                        : step.status === 'Completed'
                        ? 'bg-emerald-500/12 border-emerald-400/35 text-emerald-100'
                        : 'bg-[#07122a] border-white/10 text-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold">{step.agentName}</span>
                      <span className="text-[10px] opacity-80">{step.status}</span>
                    </div>
                    <div className="text-[11px] opacity-75 truncate mt-0.5">{step.label}</div>
                  </div>
                  {idx < wf.steps.length - 1 && (
                    <ArrowRight className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                  )}
                </React.Fragment>
              ))}
            </div>

            <div className="flex items-center justify-between pt-3 border-t border-white/[0.07] text-[11.5px] text-slate-400 tabular-nums">
              <span>Last run: {wf.lastRun}</span>
              <span>
                {wf.runsCount} runs · {wf.avgDurationMin}m avg ·{' '}
                <strong className="text-emerald-300 font-semibold">{wf.passRate}% pass</strong>
              </span>
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}

/* 3. Task Queue View */
export function TaskQueueView({
  tasks,
  onOpenNewTask,
  onUpdateStatus,
  onDeleteTask,
}: {
  tasks: AgentTask[];
  onOpenNewTask: () => void;
  onUpdateStatus: (id: string, status: TaskStatus) => void;
  onDeleteTask: (id: string) => void;
}) {
  const [filter, setFilter] = useState<'All' | TaskStatus>('All');
  const visible = filter === 'All' ? tasks : tasks.filter((t) => t.status === filter);

  return (
    <div className="space-y-4">
      <SectionHeader
        title="Task Queue"
        subtitle="Inspect active, queued, and failed delegations across your OpenClaw agents."
        action={
          <button
            type="button"
            onClick={onOpenNewTask}
            className="px-4 py-2 rounded-lg text-xs font-semibold bg-gradient-to-r from-violet-600 to-indigo-500 text-white hover:brightness-110 inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            Queue Task
          </button>
        }
      />

      <div className="flex flex-wrap items-center gap-1.5 p-1 rounded-xl bg-[#0b1735] border border-white/10 w-fit">
        {(['All', 'Running', 'Queued', 'Retrying', 'Completed', 'Failed'] as const).map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => setFilter(tab)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
              filter === tab
                ? 'bg-sky-500/25 text-white border border-sky-400/35'
                : 'text-slate-400 hover:text-slate-100'
            }`}
          >
            {tab}
          </button>
        ))}
      </div>

      <div className="panel-surface rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-white/[0.08] text-slate-400 font-medium">
                <th className="px-5 py-3">Task</th>
                <th className="px-4 py-3">Agent</th>
                <th className="px-4 py-3">Priority</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Tokens</th>
                <th className="px-4 py-3 text-right">Created</th>
                <th className="px-5 py-3 text-right">Controls</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06]">
              {visible.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-5 py-10 text-center text-slate-400">
                    No tasks in the &ldquo;{filter}&rdquo; queue.
                  </td>
                </tr>
              ) : (
                visible.map((t) => (
                  <tr key={t.id} className="hover:bg-white/[0.03]">
                    <td className="px-5 py-3 max-w-md">
                      <p className="font-semibold text-white">{t.title}</p>
                      <p className="text-[11px] text-slate-400 truncate mt-0.5">
                        {t.workflowName} · {t.summary}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-slate-200 whitespace-nowrap">{t.agentName}</td>
                    <td className="px-4 py-3">
                      <span
                        className={
                          t.priority === 'High'
                            ? 'text-amber-300 font-semibold'
                            : 'text-slate-300'
                        }
                      >
                        {t.priority}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span className={`font-semibold ${STATUS_TEXT_COLOR[t.status]}`}>
                        {t.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums text-slate-200">
                      {t.tokensUsed.toLocaleString()}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums text-slate-400 whitespace-nowrap">
                      {t.createdAt}
                    </td>
                    <td className="px-5 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        {t.status !== 'Completed' && (
                          <button
                            type="button"
                            onClick={() => onUpdateStatus(t.id, 'Completed')}
                            className="p-1.5 rounded-md bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25"
                            title="Mark Completed"
                          >
                            <Check className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {(t.status === 'Failed' || t.status === 'Retrying') && (
                          <button
                            type="button"
                            onClick={() => onUpdateStatus(t.id, 'Running')}
                            className="p-1.5 rounded-md bg-sky-500/15 text-sky-300 hover:bg-sky-500/25"
                            title="Retry Task"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onDeleteTask(t.id)}
                          className="p-1.5 rounded-md text-slate-400 hover:text-rose-300 hover:bg-rose-500/15"
                          title="Remove Task"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

/* 4. Model Routing View */
export function ModelRoutingView({
  routes,
  onUpdateRouteModel,
  onToggleFallback,
}: {
  routes: ModelRoute[];
  onUpdateRouteModel: (id: string, model: string) => void;
  onToggleFallback: (id: string) => void;
}) {
  const modelChoices = [
    'Gemini 2.5 Pro',
    'Gemini 2.5 Flash',
    'Claude 3.7 Sonnet',
    'GPT-4.1',
    'DeepSeek R1',
    'Llama 3.3 70B',
  ];

  return (
    <div className="space-y-4">
      <SectionHeader
        title="Model Routing"
        subtitle="Configure primary models, automatic fallback chains, and latency ceilings per workload."
      />

      <div className="panel-surface rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-white/[0.08] text-slate-400 font-medium">
                <th className="px-5 py-3">Workload</th>
                <th className="px-4 py-3">Primary Model</th>
                <th className="px-4 py-3">Fallback</th>
                <th className="px-4 py-3 text-right">Max Latency</th>
                <th className="px-4 py-3 text-right">Cost / 1M</th>
                <th className="px-4 py-3 text-right">Traffic</th>
                <th className="px-5 py-3 text-right">Auto-Fallback</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06]">
              {routes.map((rt) => (
                <tr key={rt.id} className="hover:bg-white/[0.03]">
                  <td className="px-5 py-3.5 font-semibold text-white">{rt.workload}</td>
                  <td className="px-4 py-3.5">
                    <select
                      aria-label={`Primary model for ${rt.workload}`}
                      value={rt.primaryModel}
                      onChange={(e) => onUpdateRouteModel(rt.id, e.target.value)}
                      className="bg-[#07122a] border border-white/15 rounded-lg px-2.5 py-1.5 text-xs text-slate-100 focus:outline-none focus:border-sky-400"
                    >
                      {modelChoices.map((m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="px-4 py-3.5 text-slate-300">{rt.fallbackModel}</td>
                  <td className="px-4 py-3.5 text-right tabular-nums text-slate-200">
                    {rt.maxLatencyMs.toLocaleString()} ms
                  </td>
                  <td className="px-4 py-3.5 text-right tabular-nums text-slate-200">
                    ${rt.costPer1MTokens.toFixed(2)}
                  </td>
                  <td className="px-4 py-3.5 text-right tabular-nums text-sky-300 font-semibold">
                    {rt.trafficShare}%
                  </td>
                  <td className="px-5 py-3.5 text-right">
                    <button
                      type="button"
                      onClick={() => onToggleFallback(rt.id)}
                      className={`px-3 py-1 rounded-lg text-[11px] font-semibold border transition-colors ${
                        rt.autoFallback
                          ? 'bg-emerald-500/20 border-emerald-400/40 text-emerald-200'
                          : 'bg-[#07122a] border-white/15 text-slate-400'
                      }`}
                    >
                      {rt.autoFallback ? 'Enabled' : 'Disabled'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

/* 5. Evaluations View */
export function EvaluationsView({ evals }: { evals: EvaluationMetric[] }) {
  return (
    <div className="space-y-4">
      <SectionHeader
        title="Evaluations"
        subtitle="Track regression benchmarks comparing current agent pass rates against baseline suites."
      />

      <div className="panel-surface rounded-2xl p-5">
        <h2 className="text-sm font-semibold text-white mb-4">Baseline vs Current Pass Rate (%)</h2>
        <div className="h-[260px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={evals} margin={{ top: 8, right: 16, left: -16, bottom: 0 }}>
              <CartesianGrid stroke="rgba(148,178,232,0.1)" strokeDasharray="3 3" vertical={false} />
              <XAxis
                dataKey="agentName"
                axisLine={false}
                tickLine={false}
                tick={{ fill: '#b3c5e6', fontSize: 11.5 }}
              />
              <YAxis
                domain={[80, 100]}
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
              <Legend wrapperStyle={{ fontSize: '12px' }} />
              <Bar dataKey="baseline" name="Baseline" fill="#475569" radius={[6, 6, 0, 0]} maxBarSize={26} />
              <Bar dataKey="current" name="Current" fill="#38bdf8" radius={[6, 6, 0, 0]} maxBarSize={26} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="panel-surface rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-white/[0.08] text-slate-400 font-medium">
                <th className="px-5 py-3">Suite</th>
                <th className="px-4 py-3">Agent</th>
                <th className="px-4 py-3 text-right">Baseline</th>
                <th className="px-4 py-3 text-right">Current</th>
                <th className="px-4 py-3 text-right">Delta</th>
                <th className="px-4 py-3 text-right">Cases Passed</th>
                <th className="px-5 py-3 text-right">Last Run</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06]">
              {evals.map((ev) => {
                const delta = ev.current - ev.baseline;
                return (
                  <tr key={ev.id} className="hover:bg-white/[0.03]">
                    <td className="px-5 py-3 font-semibold text-white">{ev.suite}</td>
                    <td className="px-4 py-3 text-slate-200">
                      {ev.agentName} · <span className="text-slate-400">{ev.role}</span>
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums text-slate-400">
                      {ev.baseline.toFixed(1)}%
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums font-semibold text-white">
                      {ev.current.toFixed(1)}%
                    </td>
                    <td
                      className={`px-4 py-3 text-right tabular-nums font-semibold ${
                        delta >= 0 ? 'text-emerald-300' : 'text-rose-300'
                      }`}
                    >
                      {delta >= 0 ? '+' : ''}
                      {delta.toFixed(1)}%
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums text-slate-200">
                      {ev.casesPassed} / {ev.totalCases}
                    </td>
                    <td className="px-5 py-3 text-right text-slate-400 tabular-nums">
                      {ev.lastEvaluated}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

/* 6. Token Spend View */
export function TokenSpendView({
  agents,
  budgetUsd,
  onChangeBudget,
}: {
  agents: AgentRecord[];
  budgetUsd: number;
  onChangeBudget: (val: number) => void;
}) {
  const totalSpend = agents.reduce((sum, a) => sum + a.monthlyCostUsd, 0);
  const totalTokens = agents.reduce((sum, a) => sum + a.monthlyTokensM, 0);
  const pct = Math.min(Math.round((totalSpend / Math.max(budgetUsd, 1)) * 100), 100);

  return (
    <div className="space-y-4">
      <SectionHeader
        title="Token Spend"
        subtitle="Monitor provider spend, monthly token consumption, and fleet budget caps."
        action={
          <button
            type="button"
            onClick={() =>
              downloadCsv(
                'openclaw-token-spend.csv',
                agents.map((a) => ({
                  Agent: a.name,
                  Provider: a.provider,
                  Model: a.model,
                  TokensM: a.monthlyTokensM,
                  MonthlyCostUsd: a.monthlyCostUsd,
                }))
              )
            }
            className="px-3.5 py-2 rounded-lg text-xs font-medium bg-[#0e1f44] border border-white/15 text-slate-200 hover:bg-white/10 inline-flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" />
            Export Spend CSV
          </button>
        }
      />

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="kpi-blue rounded-2xl p-5">
          <p className="text-xs text-slate-200">Month-to-Date Spend</p>
          <p className="text-3xl font-bold text-white tabular-nums mt-1">
            ${totalSpend.toLocaleString()}
          </p>
          <p className="text-xs text-sky-200 mt-1 tabular-nums">{pct}% of monthly cap</p>
        </div>
        <div className="kpi-emerald rounded-2xl p-5">
          <p className="text-xs text-slate-200">Tokens Processed</p>
          <p className="text-3xl font-bold text-white tabular-nums mt-1">
            {totalTokens.toFixed(1)}M
          </p>
          <p className="text-xs text-emerald-200 mt-1">Across {agents.length} agents</p>
        </div>
        <div className="panel-surface rounded-2xl p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-300 font-medium">Monthly Budget Cap</span>
            <span className="font-mono tabular-nums font-semibold text-amber-300">
              ${budgetUsd.toLocaleString()}
            </span>
          </div>
          <input
            type="range"
            min={2000}
            max={12000}
            step={200}
            value={budgetUsd}
            onChange={(e) => onChangeBudget(Number(e.target.value))}
            className="w-full accent-amber-400 my-3"
          />
          <div className="h-2 rounded-full bg-white/10 overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-sky-400 via-emerald-400 to-amber-400 rounded-full"
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>
      </div>

      <div className="panel-surface rounded-2xl p-5">
        <h2 className="text-sm font-semibold text-white mb-4">Daily Provider Spend (USD)</h2>
        <div className="h-[270px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={DAILY_SPEND_DATA} margin={{ top: 10, right: 12, left: -16, bottom: 0 }}>
              <CartesianGrid stroke="rgba(148,178,232,0.1)" strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="day" axisLine={false} tickLine={false} tick={{ fill: '#b3c5e6', fontSize: 11.5 }} />
              <YAxis axisLine={false} tickLine={false} tick={{ fill: '#8ca3cc', fontSize: 11 }} />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#091633',
                  borderColor: 'rgba(125,180,255,0.28)',
                  borderRadius: '10px',
                  fontSize: '12px',
                  color: '#f8fafc',
                }}
              />
              <Legend wrapperStyle={{ fontSize: '12px' }} />
              <Area type="monotone" dataKey="anthropic" stackId="1" stroke="#a78bfa" fill="#a78bfa" fillOpacity={0.35} name="Anthropic" />
              <Area type="monotone" dataKey="google" stackId="1" stroke="#38bdf8" fill="#38bdf8" fillOpacity={0.35} name="Google" />
              <Area type="monotone" dataKey="openai" stackId="1" stroke="#34d399" fill="#34d399" fillOpacity={0.35} name="OpenAI" />
              <Area type="monotone" dataKey="other" stackId="1" stroke="#fbbf24" fill="#fbbf24" fillOpacity={0.35} name="Open Weights" />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}

/* 7. Memory & Tools View */
export function MemoryToolsView({
  tools,
  onToggleRoleTool,
}: {
  tools: ToolPermission[];
  onToggleRoleTool: (toolId: string, role: AgentRole) => void;
}) {
  return (
    <div className="space-y-4">
      <SectionHeader
        title="Memory & Tools"
        subtitle="Role-scoped access matrix for external MCP connectors, sandboxes, and shared knowledge bases."
      />

      <div className="panel-surface rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-white/[0.08] text-slate-400 font-medium">
                <th className="px-5 py-3">Tool Connector</th>
                <th className="px-4 py-3 text-right">Daily Calls</th>
                {ALL_ROLES.map((role) => (
                  <th key={role} className="px-3 py-3 text-center whitespace-nowrap">
                    {role === 'Orchestrator' ? 'Orch.' : role}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06]">
              {tools.map((tool) => (
                <tr key={tool.id} className="hover:bg-white/[0.03]">
                  <td className="px-5 py-3.5 max-w-xs">
                    <div className="font-semibold text-white">{tool.name}</div>
                    <div className="text-[11px] text-slate-400 mt-0.5">{tool.description}</div>
                    <div className="text-[10.5px] font-mono text-sky-300/80 mt-0.5">
                      {tool.endpoint}
                    </div>
                  </td>
                  <td className="px-4 py-3.5 text-right tabular-nums text-slate-200">
                    {tool.dailyCalls.toLocaleString()}
                  </td>
                  {ALL_ROLES.map((role) => {
                    const enabled = tool.enabledRoles[role];
                    return (
                      <td key={role} className="px-3 py-3.5 text-center">
                        <button
                          type="button"
                          onClick={() => onToggleRoleTool(tool.id, role)}
                          aria-label={`Toggle ${tool.name} for ${role}`}
                          className={`w-8 h-8 rounded-lg border inline-flex items-center justify-center transition-colors ${
                            enabled
                              ? 'bg-emerald-500/20 border-emerald-400/45 text-emerald-300'
                              : 'bg-[#07122a] border-white/10 text-slate-600 hover:text-slate-300'
                          }`}
                        >
                          {enabled ? <CheckCircle2 className="w-4 h-4" /> : '—'}
                        </button>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

/* 8. Audit Logs View */
export function AuditLogsView({
  activity,
  onExportJson,
}: {
  activity: ActivityEvent[];
  onExportJson: () => void;
}) {
  const [query, setQuery] = useState('');
  const filtered = activity.filter((a) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (
      a.title.toLowerCase().includes(q) ||
      a.detail.toLowerCase().includes(q) ||
      a.actor.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-4">
      <SectionHeader
        title="Reports & Logs"
        subtitle="Chronological audit trail of agent deployments, pipeline runs, and routing updates."
        action={
          <button
            type="button"
            onClick={onExportJson}
            className="px-3.5 py-2 rounded-lg text-xs font-medium bg-[#0e1f44] border border-white/15 text-slate-200 hover:bg-white/10 inline-flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" />
            Export JSON
          </button>
        }
      />

      <div className="panel-surface rounded-2xl p-4">
        <div className="relative max-w-sm">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search audit events..."
            className="w-full h-9 pl-9 pr-3 rounded-lg bg-[#07122a] border border-white/15 text-xs text-white placeholder:text-slate-400 focus:outline-none focus:border-sky-400"
          />
        </div>
      </div>

      <div className="panel-surface rounded-2xl overflow-hidden">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-white/[0.08] text-slate-400 font-medium">
              <th className="px-5 py-3">Event</th>
              <th className="px-4 py-3">Details</th>
              <th className="px-4 py-3">Actor</th>
              <th className="px-5 py-3 text-right">Time</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/[0.06]">
            {filtered.map((ev) => (
              <tr key={ev.id} className="hover:bg-white/[0.03]">
                <td className="px-5 py-3 font-semibold text-white whitespace-nowrap">{ev.title}</td>
                <td className="px-4 py-3 text-slate-300">{ev.detail}</td>
                <td className="px-4 py-3 text-sky-300 whitespace-nowrap">{ev.actor}</td>
                <td className="px-5 py-3 text-right tabular-nums text-slate-400 whitespace-nowrap">
                  {ev.time}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function ProviderDiscoveryView({ settings, onRefresh }: { settings: AppSettings; onRefresh: () => Promise<void> }) {
  const [status, setStatus] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const refresh = async () => {
    setBusy(true);
    try {
      const res = await fetch('/api/provider-discovery/refresh', { method: 'POST' });
      if (res.ok) setStatus(await res.json());
      await onRefresh();
    } finally {
      setBusy(false);
    }
  };
  useEffect(() => {
    fetch('/api/provider-discovery/status').then((res) => res.ok ? res.json() : null).then(setStatus).catch(() => {});
  }, []);
  const providers = status?.providers ?? [];
  return (
    <div className="space-y-4 max-w-5xl">
      <SectionHeader title="Provider Discovery" subtitle="Automatically discover, health-check, rank, and safely route across approved LLM providers." action={<button type="button" onClick={refresh} disabled={busy} className="px-4 py-2 rounded-lg text-xs font-semibold bg-gradient-to-r from-blue-600 to-sky-500 text-white disabled:opacity-50">{busy ? 'Refreshing…' : 'Refresh inventory'}</button>} />
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {[['Routing', settings.defaultProvider === 'Automatic' ? 'Automatic' : settings.defaultProvider], ['Refresh', settings.providerDiscoveryAutoRefresh ? `${settings.providerDiscoveryIntervalMinutes} min` : 'Manual'], ['Approval', settings.providerDiscoveryApprovalRequired ? 'Required' : 'Automatic']].map(([label, value]) => <div key={label} className="panel-surface rounded-xl p-4"><p className="text-[11px] text-slate-400">{label}</p><p className="text-lg font-semibold text-white mt-1">{value}</p></div>)}
      </div>
      <div className="panel-surface rounded-2xl overflow-hidden"><div className="px-5 py-4 border-b border-white/[0.08]"><p className="text-sm font-semibold text-white">Discovered providers</p><p className="text-[11.5px] text-slate-400 mt-1">New remote providers remain pending approval; unavailable providers are retained for retry.</p></div><div className="divide-y divide-white/[0.06]">{providers.length ? providers.map((provider: any) => <div key={provider.id ?? provider.name} className="px-5 py-4 flex items-center justify-between gap-4"><div><p className="text-sm font-semibold text-white">{provider.name ?? provider.id}</p><p className="text-[11px] text-slate-400">{provider.modelCount ?? provider.models?.length ?? 0} models · {provider.status ?? 'unknown'}</p></div><span className="text-xs text-sky-300">{provider.approvalStatus ?? 'configured'}</span></div>) : <div className="px-5 py-8 text-sm text-slate-400">No live inventory yet. Use Refresh inventory to check configured providers.</div>}</div></div>
    </div>
  );
}

/* 9. Settings View */
export function SettingsView({
  settings,
  onSave,
  onResetDefaults,
}: {
  settings: AppSettings;
  onSave: (next: AppSettings) => void;
  onResetDefaults: () => void;
}) {
  const [draft, setDraft] = useState<AppSettings>(settings);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave(draft);
  };

  return (
    <div className="space-y-4 max-w-3xl">
      <SectionHeader
        title="Settings"
        subtitle="Configure OpenClaw workspace identity, concurrency defaults, and alert policies."
      />

      <form onSubmit={handleSubmit} className="panel-surface rounded-2xl p-6 space-y-5">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">Workspace Name</label>
            <input
              type="text"
              value={draft.workspaceName}
              onChange={(e) => setDraft({ ...draft, workspaceName: e.target.value })}
              className="w-full px-3 py-2 rounded-lg bg-[#07122a] border border-white/15 text-sm text-white focus:outline-none focus:border-sky-400"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">Routing Provider</label>
            <select
              value={draft.defaultProvider}
              onChange={(e) =>
                setDraft({ ...draft, defaultProvider: e.target.value as ModelProvider })
              }
              className="w-full px-3 py-2 rounded-lg bg-[#07122a] border border-white/15 text-sm text-white focus:outline-none focus:border-sky-400"
            >
              {(['Automatic', 'FreeLLMAPI', 'Groq', 'Gemini', 'Mistral', 'OpenRouter', 'Ollama'] as ModelProvider[]).map(
                (p) => (
                  <option key={p} value={p}>
                    {p === 'Automatic' ? 'Automatic — best healthy provider' : p}
                  </option>
                )
              )}
            </select>
          </div>
          <p className="text-[11px] text-sky-300 sm:col-span-2 -mt-2">
            Automatic routing uses the discovery registry, health checks, latency ranking, cooldowns, and local fallback providers.
          </p>
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">Operator Name</label>
            <input
              type="text"
              value={draft.operatorName}
              onChange={(e) => setDraft({ ...draft, operatorName: e.target.value })}
              className="w-full px-3 py-2 rounded-lg bg-[#07122a] border border-white/15 text-sm text-white focus:outline-none focus:border-sky-400"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">Operator Role</label>
            <input
              type="text"
              value={draft.operatorRole}
              onChange={(e) => setDraft({ ...draft, operatorRole: e.target.value })}
              className="w-full px-3 py-2 rounded-lg bg-[#07122a] border border-white/15 text-sm text-white focus:outline-none focus:border-sky-400"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">
              Max Global Concurrency
            </label>
            <input
              type="number"
              min={4}
              max={256}
              value={draft.maxGlobalConcurrency}
              onChange={(e) =>
                setDraft({ ...draft, maxGlobalConcurrency: Number(e.target.value) })
              }
              className="w-full px-3 py-2 rounded-lg bg-[#07122a] border border-white/15 text-sm text-white tabular-nums focus:outline-none focus:border-sky-400"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">
              Audit Retention (Days)
            </label>
            <input
              type="number"
              min={7}
              max={365}
              value={draft.auditRetentionDays}
              onChange={(e) =>
                setDraft({ ...draft, auditRetentionDays: Number(e.target.value) })
              }
              className="w-full px-3 py-2 rounded-lg bg-[#07122a] border border-white/15 text-sm text-white tabular-nums focus:outline-none focus:border-sky-400"
            />
          </div>
        </div>

        <div className="space-y-4 pt-4 border-t border-white/[0.08]">
          <div>
            <p className="text-sm font-semibold text-white">LLM Provider Discovery Agent</p>
            <p className="text-[11.5px] text-slate-400 mt-1">Maintain approved provider/model inventories and local endpoints. New remote providers remain pending approval.</p>
          </div>
          {[
            ['providerDiscoveryEnabled', 'Enable provider discovery', 'Maintain the provider registry.'],
            ['providerDiscoveryAutoRefresh', 'Automatic refresh', 'Refresh provider and model inventories automatically.'],
            ['providerDiscoveryApprovalRequired', 'Approval required', 'Keep new remote providers pending until approved.'],
          ].map(([key, label, help]) => (
            <label key={key} className="flex items-center justify-between gap-3 cursor-pointer">
              <div><p className="text-xs font-semibold text-white">{label}</p><p className="text-[11.5px] text-slate-400">{help}</p></div>
              <input type="checkbox" checked={Boolean(draft[key as keyof AppSettings])} onChange={(e) => setDraft({ ...draft, [key]: e.target.checked })} className="w-4 h-4 accent-sky-500" />
            </label>
          ))}
          <label className="flex items-center justify-between gap-3">
            <div><p className="text-xs font-semibold text-white">Refresh interval</p><p className="text-[11.5px] text-slate-400">Minutes between automatic discovery runs.</p></div>
            <input type="number" min={5} max={1440} value={draft.providerDiscoveryIntervalMinutes} onChange={(e) => setDraft({ ...draft, providerDiscoveryIntervalMinutes: Number(e.target.value) })} className="w-24 px-2 py-1.5 rounded-lg bg-[#07122a] border border-white/15 text-sm text-white tabular-nums" />
          </label>
        </div>

        <div className="space-y-3 pt-2 border-t border-white/[0.08]">
          <label className="flex items-center justify-between gap-3 cursor-pointer">
            <div>
              <p className="text-xs font-semibold text-white">Auto-Retry Failed Tasks</p>
              <p className="text-[11.5px] text-slate-400">
                Automatically route transient timeouts to fallback providers.
              </p>
            </div>
            <input
              type="checkbox"
              checked={draft.autoRetryFailed}
              onChange={(e) => setDraft({ ...draft, autoRetryFailed: e.target.checked })}
              className="w-4 h-4 accent-sky-500"
            />
          </label>
          <label className="flex items-center justify-between gap-3 cursor-pointer">
            <div>
              <p className="text-xs font-semibold text-white">Failure Alert Notifications</p>
              <p className="text-[11.5px] text-slate-400">
                Surface degraded agents and schema mismatches in header alerts.
              </p>
            </div>
            <input
              type="checkbox"
              checked={draft.emailAlerts}
              onChange={(e) => setDraft({ ...draft, emailAlerts: e.target.checked })}
              className="w-4 h-4 accent-sky-500"
            />
          </label>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-white/[0.08]">
          <button
            type="button"
            onClick={onResetDefaults}
            className="px-3.5 py-2 rounded-lg text-xs font-medium text-rose-300 hover:bg-rose-500/15 transition-colors"
          >
            Reset Demo Data
          </button>
          <button
            type="submit"
            className="px-5 py-2 rounded-lg text-xs font-semibold bg-gradient-to-r from-blue-600 to-sky-500 text-white hover:brightness-110"
          >
            Save Preferences
          </button>
        </div>
      </form>
    </div>
  );
}
