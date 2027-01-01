import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Bot,
  Check,
  CheckCircle2,
  CloudUpload,
  Copy,
  Database,
  Download,
  Eye,
  EyeOff,
  FileSpreadsheet,
  GitBranch,
  KeyRound,
  Loader2,
  Pause,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Trash2,
  UserCircle,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type {
  ActivityEvent,
  AgentRecord,
  AgentRole,
  AgentTask,
  AppSettings,
  EnvKeyValueRow,
  EvaluationMetric,
  ModelProvider,
  ModelRoute,
  NavSection,
  OperatorProfileSyncConfig,
  TaskStatus,
  ToolPermission,
  WorkflowPipeline,
} from '../types';
import { evaluateAgentOpenClawReadiness } from '../data/openClawAgentProfiles';
import { downloadCsv, downloadJson } from '../utils/export';
import { ApiIntegrationsPanel } from './ApiIntegrationsPanel';
import { FreeLlmAgentPanel } from './FreeLlmAgentPanel';
import { OperatorPhotoCard } from './OperatorPhotoCard';
import { PersonalAccountsPanel } from './PersonalAccountsPanel';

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
  tasks = [],
  workflows = [],
  envRows = [],
  tools = [],
  onOpenDeploy,
  onInspect,
  onToggleStatus,
  onRunTest,
  onOpenWorkflows,
  onOpenTasks,
  onOpenApiIntegrations,
  onSyncRegistry,
  syncingRegistry = false,
}: {
  agents: AgentRecord[];
  tasks?: AgentTask[];
  workflows?: WorkflowPipeline[];
  envRows?: EnvKeyValueRow[];
  tools?: ToolPermission[];
  onOpenDeploy: () => void;
  onInspect: (agent: AgentRecord) => void;
  onToggleStatus: (id: string) => void;
  onRunTest?: (id: string) => void;
  onOpenWorkflows?: () => void;
  onOpenTasks?: () => void;
  onOpenApiIntegrations?: () => void;
  onSyncRegistry?: () => void;
  syncingRegistry?: boolean;
}) {
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<'All' | AgentRole>('All');
  const [statusFilter, setStatusFilter] = useState<'All' | AgentRecord['status']>('All');
  const [providerFilter, setProviderFilter] = useState<string>('All');

  const providers = useMemo(() => {
    const set = new Set<string>(['All']);
    agents.forEach((a) => set.add(a.provider));
    return Array.from(set).sort((a, b) => (a === 'All' ? -1 : b === 'All' ? 1 : a.localeCompare(b)));
  }, [agents]);

  const workflowCountByAgent = useMemo(() => {
    const map = new Map<string, number>();
    workflows.forEach((wf) => {
      const seen = new Set<string>();
      wf.steps.forEach((step) => {
        if (!seen.has(step.agentId)) {
          seen.add(step.agentId);
          map.set(step.agentId, (map.get(step.agentId) ?? 0) + 1);
        }
      });
    });
    return map;
  }, [workflows]);

  const taskCountByAgent = useMemo(() => {
    const map = new Map<string, number>();
    tasks.forEach((t) => {
      map.set(t.agentId, (map.get(t.agentId) ?? 0) + 1);
    });
    return map;
  }, [tasks]);

  const populatedEnvRows = useMemo(
    () => envRows.filter((row) => row.key.trim().length > 0),
    [envRows]
  );

  const keyStatsByAgent = useMemo(() => {
    const map = new Map<string, { total: number; connected: number }>();
    populatedEnvRows.forEach((row) => {
      const assigned = new Set(row.assignedAgentIds ?? []);
      assigned.forEach((agentId) => {
        const current = map.get(agentId) ?? { total: 0, connected: 0 };
        current.total += 1;
        if (row.connected) current.connected += 1;
        map.set(agentId, current);
      });
    });
    return map;
  }, [populatedEnvRows]);

  const keysByAgent = useMemo(() => {
    const map = new Map<string, EnvKeyValueRow[]>();
    populatedEnvRows.forEach((row) => {
      const assigned = new Set(row.assignedAgentIds ?? []);
      assigned.forEach((agentId) => {
        const list = map.get(agentId) ?? [];
        list.push(row);
        map.set(agentId, list);
      });
    });
    return map;
  }, [populatedEnvRows]);

  const linkedKeysTotal = useMemo(
    () =>
      populatedEnvRows.filter(
        (row) => (row.assignedAgentIds ?? []).some((id) => agents.some((a) => a.id === id))
      ).length,
    [populatedEnvRows, agents]
  );

  const connectedKeysTotal = useMemo(
    () => populatedEnvRows.filter((row) => row.connected).length,
    [populatedEnvRows]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return agents.filter((a) => {
      if (roleFilter !== 'All' && a.role !== roleFilter) return false;
      if (statusFilter !== 'All' && a.status !== statusFilter) return false;
      if (providerFilter !== 'All' && a.provider !== providerFilter) return false;
      if (q) {
        const agentKeys = (keysByAgent.get(a.id) ?? []).map((r) => r.key.toLowerCase());
        const match =
          a.name.toLowerCase().includes(q) ||
          a.model.toLowerCase().includes(q) ||
          a.codename.toLowerCase().includes(q) ||
          a.provider.toLowerCase().includes(q) ||
          a.owner.toLowerCase().includes(q) ||
          (a.primaryTask ?? '').toLowerCase().includes(q) ||
          (a.builtInMemory?.filePath ?? '').toLowerCase().includes(q) ||
          (a.skills ?? []).some(
            (s) =>
              s.name.toLowerCase().includes(q) ||
              s.openClawSkill.toLowerCase().includes(q)
          ) ||
          (a.integrations ?? []).some((i) => i.toLowerCase().includes(q)) ||
          a.tools.some((tool) => tool.toLowerCase().includes(q)) ||
          agentKeys.some((k) => k.includes(q));
        if (!match) return false;
      }
      return true;
    });
  }, [agents, search, roleFilter, statusFilter, providerFilter, keysByAgent]);

  const activeCount = useMemo(
    () => agents.filter((a) => a.status === 'Active').length,
    [agents]
  );
  const idleCount = useMemo(
    () => agents.filter((a) => a.status === 'Idle').length,
    [agents]
  );
  const avgPassRate = useMemo(() => {
    if (agents.length === 0) return 0;
    return agents.reduce((sum, a) => sum + a.successRate, 0) / agents.length;
  }, [agents]);
  const totalConcurrency = useMemo(
    () => agents.reduce((sum, a) => sum + a.concurrency, 0),
    [agents]
  );

  const uniqueNameCount = useMemo(
    () => new Set(agents.map((a) => a.name.trim().toLowerCase())).size,
    [agents]
  );

  const openClawReadyCount = useMemo(
    () =>
      agents.filter((a) =>
        evaluateAgentOpenClawReadiness(
          a,
          taskCountByAgent.get(a.id) ?? 0,
          workflowCountByAgent.get(a.id) ?? 0,
          (keyStatsByAgent.get(a.id) ?? { total: 0 }).total
        ).ready
      ).length,
    [agents, taskCountByAgent, workflowCountByAgent, keyStatsByAgent]
  );

  return (
    <div className="space-y-4">
      <SectionHeader
        title="Agent Registry"
        subtitle={`OpenClaw fleet readiness ${openClawReadyCount}/${agents.length} (agentic loop, memory, skills, task, integrations) · ${uniqueNameCount}/${agents.length} unique names · ${workflows.length} workflows · ${tools.length} tools.`}
        action={
          <>
            {onSyncRegistry && (
              <button
                type="button"
                disabled={syncingRegistry}
                onClick={onSyncRegistry}
                className="px-3.5 py-2 rounded-lg text-xs font-medium bg-[#0e1f44] border border-cyan-400/35 text-cyan-200 hover:bg-cyan-500/15 disabled:opacity-50 inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${syncingRegistry ? 'animate-spin' : ''}`} />
                {syncingRegistry ? 'Syncing…' : 'Sync Fleet & Keys'}
              </button>
            )}
            <button
              type="button"
              onClick={() =>
                downloadCsv(
                  'elfabrix-agents.csv',
                  agents.map((a) => {
                    const stats = keyStatsByAgent.get(a.id) ?? { total: 0, connected: 0 };
                    return {
                      Name: a.name,
                      Codename: a.codename,
                      Owner: a.owner,
                      Role: a.role,
                      Status: a.status,
                      Provider: a.provider,
                      Model: a.model,
                      Concurrency: a.concurrency,
                      Workflows: workflowCountByAgent.get(a.id) ?? 0,
                      Tasks: taskCountByAgent.get(a.id) ?? 0,
                      AssignedApiKeys: stats.total,
                      ApiKeyNames: (keysByAgent.get(a.id) ?? []).map((r) => r.key).join('; '),
                      ConnectedKeys: stats.connected,
                      Tools: a.tools.join('; '),
                      AgenticLoop: (a.agenticLoop?.steps ?? []).join(' -> '),
                      PrimaryTask: a.primaryTask ?? '',
                      Skills: (a.skills ?? []).map((s) => s.openClawSkill).join('; '),
                      BuiltInMemory: a.builtInMemory?.filePath ?? '',
                      MemoryEntries: a.builtInMemory?.entries?.length ?? 0,
                      Integrations: (a.integrations ?? []).join('; '),
                      TasksCompleted: a.tasksCompleted,
                      SuccessRate: a.successRate,
                      AvgLatencySec: a.avgLatencySec,
                      MemoryScope: a.memoryScope,
                      LastActive: a.lastActive,
                    };
                  })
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

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="kpi-blue rounded-2xl p-4">
          <p className="text-[11px] font-medium text-sky-200/80">Total Agents</p>
          <p className="text-2xl font-bold text-white mt-1 tabular-nums">{agents.length}</p>
        </div>
        <div className="kpi-emerald rounded-2xl p-4">
          <p className="text-[11px] font-medium text-emerald-200/80">Active / Idle</p>
          <p className="text-2xl font-bold text-white mt-1 tabular-nums">
            {activeCount} <span className="text-base font-medium text-emerald-200/75">/ {idleCount}</span>
          </p>
        </div>
        <div className="kpi-purple rounded-2xl p-4">
          <p className="text-[11px] font-medium text-violet-200/80">OpenClaw Ready</p>
          <p className="text-2xl font-bold text-white mt-1 tabular-nums">
            {openClawReadyCount}{' '}
            <span className="text-base font-medium text-violet-200/75">/ {agents.length}</span>
          </p>
          <p className="text-[10.5px] text-violet-200/75 mt-0.5 tabular-nums">
            {avgPassRate.toFixed(1)}% avg pass rate
          </p>
        </div>
        <div className="kpi-amber rounded-2xl p-4">
          <p className="text-[11px] font-medium text-amber-200/80">API Keys Linked</p>
          <p className="text-2xl font-bold text-white mt-1 tabular-nums">
            {linkedKeysTotal}{' '}
            <span className="text-base font-medium text-amber-200/75">/ {populatedEnvRows.length}</span>
          </p>
          <p className="text-[10.5px] text-amber-200/75 mt-0.5 tabular-nums">
            {connectedKeysTotal} connected · {totalConcurrency} slots
          </p>
        </div>
      </div>

      <div className="panel-surface rounded-2xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter by name, codename, owner, model, provider, or tool..."
            className="w-full h-9 pl-9 pr-3 rounded-lg bg-[#07122a] border border-white/15 text-xs text-white placeholder:text-slate-400 focus:outline-none focus:border-sky-400"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter by provider"
            value={providerFilter}
            onChange={(e) => setProviderFilter(e.target.value)}
            className="h-9 px-3 rounded-lg bg-[#07122a] border border-white/15 text-xs text-slate-200 focus:outline-none focus:border-sky-400"
          >
            {providers.map((p) => (
              <option key={p} value={p}>
                {p === 'All' ? 'All Providers' : p}
              </option>
            ))}
          </select>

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
                <th className="px-5 py-3 text-center">Agent</th>
                <th className="px-4 py-3 text-center">Role</th>
                <th className="px-4 py-3 text-center">OpenClaw Profile</th>
                <th className="px-4 py-3 text-center">Model</th>
                <th className="px-4 py-3 text-center">API Integrations</th>
                <th className="px-4 py-3 text-center">Status</th>
                <th className="px-4 py-3 text-center">Synced Load</th>
                <th className="px-4 py-3 text-center">Concurrency</th>
                <th className="px-4 py-3 text-center">Runs</th>
                <th className="px-4 py-3 text-center">Pass Rate</th>
                <th className="px-4 py-3 text-center">Latency</th>
                <th className="px-5 py-3 text-center">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06]">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={12} className="px-5 py-10 text-center text-slate-400">
                    No agents match your current filter.
                  </td>
                </tr>
              ) : (
                filtered.map((agent) => {
                  const wfCount = workflowCountByAgent.get(agent.id) ?? 0;
                  const tskCount = taskCountByAgent.get(agent.id) ?? 0;
                  const keyStats = keyStatsByAgent.get(agent.id) ?? { total: 0, connected: 0 };
                  const linkedKeys = keysByAgent.get(agent.id) ?? [];
                  return (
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
                            <div className="text-[11px] text-slate-400">
                              <span className="font-mono">{agent.codename}</span> · {agent.owner}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-slate-200 whitespace-nowrap">{agent.role}</td>
                      <td className="px-4 py-3 min-w-[210px] max-w-[260px]">
                        {(() => {
                          const readiness = evaluateAgentOpenClawReadiness(
                            agent,
                            taskCountByAgent.get(agent.id) ?? 0,
                            workflowCountByAgent.get(agent.id) ?? 0,
                            keyStatsByAgent.get(agent.id)?.total ?? 0
                          );
                          return (
                            <div className="space-y-0.5">
                              <div className="flex items-center gap-1.5 text-[10.5px]">
                                <span
                                  className={`font-semibold tabular-nums ${
                                    readiness.ready ? 'text-emerald-300' : 'text-amber-300'
                                  }`}
                                >
                                  {readiness.score}/{readiness.total} Agentic
                                </span>
                                <span className="text-slate-600">·</span>
                                <span className="text-violet-300">
                                  {agent.skills?.length ?? 0} skills
                                </span>
                                <span className="text-slate-600">·</span>
                                <span className="text-cyan-300">
                                  {agent.builtInMemory?.entries?.length ?? 0} mem
                                </span>
                              </div>
                              <div
                                className="text-[10.5px] text-slate-400 truncate"
                                title={agent.primaryTask ?? agent.systemPrompt}
                              >
                                {agent.primaryTask ?? agent.systemPrompt}
                              </div>
                              <div className="text-[10px] font-mono text-slate-500 truncate">
                                {agent.builtInMemory?.filePath ?? `memory/${agent.codename}.md`} · {agent.integrations?.length ?? 0} integrations
                              </div>
                            </div>
                          );
                        })()}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className="text-slate-200">{agent.model}</div>
                        <div className="text-[11px] text-sky-300/90">{agent.provider}</div>
                      </td>
                      <td
                        className="px-4 py-3"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {linkedKeys.length === 0 ? (
                          <button
                            type="button"
                            onClick={onOpenApiIntegrations}
                            className="text-[11px] text-slate-500 hover:text-sky-300"
                          >
                            Unassigned
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={onOpenApiIntegrations}
                            className="text-left group space-y-0.5"
                            title={linkedKeys.map((k) => k.key).join(', ')}
                          >
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10.5px] font-mono">
                              {linkedKeys.slice(0, 2).map((k) => (
                                <span
                                  key={k.no}
                                  className={
                                    k.connected
                                      ? 'text-sky-300 group-hover:text-sky-200'
                                      : k.hasValue
                                        ? 'text-emerald-300 group-hover:text-emerald-200'
                                        : 'text-amber-300 group-hover:text-amber-200'
                                  }
                                >
                                  {k.key}
                                </span>
                              ))}
                            </div>
                            {linkedKeys.length > 2 && (
                              <div className="text-[10px] text-slate-400">
                                +{linkedKeys.length - 2} more ({keyStats.connected} connected)
                              </div>
                            )}
                          </button>
                        )}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span className={`font-semibold ${STATUS_TEXT_COLOR[agent.status]}`}>
                          {agent.status}
                        </span>
                      </td>
                      <td
                        className="px-4 py-3 whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="flex items-center gap-2 text-[11px]">
                          {onOpenWorkflows ? (
                            <button
                              type="button"
                              onClick={onOpenWorkflows}
                              className="text-sky-300 hover:text-sky-200 underline-offset-2 hover:underline"
                            >
                              {wfCount} WF
                            </button>
                          ) : (
                            <span className="text-slate-300">{wfCount} WF</span>
                          )}
                          <span className="text-slate-600">·</span>
                          {onOpenTasks ? (
                            <button
                              type="button"
                              onClick={onOpenTasks}
                              className="text-violet-300 hover:text-violet-200 underline-offset-2 hover:underline"
                            >
                              {tskCount} Tasks
                            </button>
                          ) : (
                            <span className="text-slate-300">{tskCount} Tasks</span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums text-slate-200">
                        {agent.concurrency}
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
                      <td
                        className="px-5 py-3 text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center gap-1.5">
                          {onRunTest && (
                            <button
                              type="button"
                              onClick={() => onRunTest(agent.id)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-sky-400/30 bg-sky-500/10 text-[11px] text-sky-200 hover:bg-sky-500/20"
                              title="Run agent diagnostic check"
                            >
                              <CheckCircle2 className="w-3 h-3" /> Test
                            </button>
                          )}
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
                        </div>
                      </td>
                    </tr>
                  );
                })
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
  tasks = [],
  onTriggerPipeline,
  onOpenTasksForWorkflow,
}: {
  workflows: WorkflowPipeline[];
  tasks?: AgentTask[];
  onTriggerPipeline: (workflowId: string) => void;
  onOpenTasksForWorkflow?: (workflowName: string) => void;
}) {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('All');

  const categories = useMemo(() => {
    const set = new Set<string>(['All']);
    workflows.forEach((wf) => set.add(wf.category));
    return Array.from(set);
  }, [workflows]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return workflows.filter((wf) => {
      if (category !== 'All' && wf.category !== category) return false;
      if (
        q &&
        !wf.name.toLowerCase().includes(q) &&
        !wf.description.toLowerCase().includes(q) &&
        !wf.category.toLowerCase().includes(q) &&
        !wf.steps.some(
          (s) =>
            s.agentName.toLowerCase().includes(q) ||
            s.label.toLowerCase().includes(q)
        )
      ) {
        return false;
      }
      return true;
    });
  }, [workflows, search, category]);

  const totalRuns = useMemo(
    () => workflows.reduce((sum, wf) => sum + wf.runsCount, 0),
    [workflows]
  );
  const runningCount = useMemo(
    () => workflows.filter((wf) => wf.isRunning).length,
    [workflows]
  );
  const avgPassRate = useMemo(() => {
    if (workflows.length === 0) return 0;
    return workflows.reduce((sum, wf) => sum + wf.passRate, 0) / workflows.length;
  }, [workflows]);

  const taskCountByWorkflow = useMemo(() => {
    const map = new Map<string, number>();
    tasks.forEach((t) => {
      map.set(t.workflowName, (map.get(t.workflowName) ?? 0) + 1);
    });
    return map;
  }, [tasks]);

  return (
    <div className="space-y-4">
      <SectionHeader
        title="Workflows"
        subtitle="Synchronized multi-agent, discovery scout, mobile release, and workspace pipelines."
        action={
          <button
            type="button"
            onClick={() =>
              downloadCsv(
                'elfabrix-workflows.csv',
                workflows.map((wf) => ({
                  Name: wf.name,
                  Category: wf.category,
                  Schedule: wf.schedule,
                  Steps: wf.steps.length,
                  Runs: wf.runsCount,
                  AvgDurationMin: wf.avgDurationMin,
                  PassRate: wf.passRate,
                  LastRun: wf.lastRun,
                }))
              )
            }
            className="px-3.5 py-2 rounded-lg text-xs font-medium bg-[#0e1f44] border border-white/15 text-slate-200 hover:bg-white/10 inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="kpi-blue rounded-2xl p-4">
          <p className="text-[11px] font-medium text-sky-200/80">Total Pipelines</p>
          <p className="text-2xl font-bold text-white mt-1 tabular-nums">{workflows.length}</p>
        </div>
        <div className="kpi-purple rounded-2xl p-4">
          <p className="text-[11px] font-medium text-violet-200/80">Running Now</p>
          <p className="text-2xl font-bold text-white mt-1 tabular-nums">{runningCount}</p>
        </div>
        <div className="kpi-emerald rounded-2xl p-4">
          <p className="text-[11px] font-medium text-emerald-200/80">Avg Pass Rate</p>
          <p className="text-2xl font-bold text-white mt-1 tabular-nums">{avgPassRate.toFixed(1)}%</p>
        </div>
        <div className="kpi-amber rounded-2xl p-4">
          <p className="text-[11px] font-medium text-amber-200/80">Total Runs</p>
          <p className="text-2xl font-bold text-white mt-1 tabular-nums">{totalRuns.toLocaleString()}</p>
        </div>
      </div>

      <div className="panel-surface rounded-2xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter pipelines, steps, or agents..."
            className="w-full h-9 pl-9 pr-3 rounded-lg bg-[#07122a] border border-white/15 text-xs text-white placeholder:text-slate-400 focus:outline-none focus:border-sky-400"
          />
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors ${
                category === cat
                  ? 'bg-sky-500/25 border-sky-400/45 text-white'
                  : 'bg-[#07122a] border-white/10 text-slate-400 hover:text-slate-100'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {filtered.map((wf) => {
          const linkedTasks = taskCountByWorkflow.get(wf.name) ?? 0;
          return (
            <section key={wf.id} className="panel-surface rounded-2xl p-5 flex flex-col gap-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-sky-300 font-medium">
                    <GitBranch className="w-3.5 h-3.5 shrink-0" />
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
                      className={`px-3 py-2 rounded-xl border text-xs min-w-[118px] ${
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

              <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-white/[0.07] text-[11.5px] text-slate-400 tabular-nums">
                <div className="flex items-center gap-2">
                  <span>Last run: {wf.lastRun}</span>
                  {onOpenTasksForWorkflow && linkedTasks > 0 && (
                    <button
                      type="button"
                      onClick={() => onOpenTasksForWorkflow(wf.name)}
                      className="px-2 py-0.5 rounded bg-sky-500/15 border border-sky-400/30 text-[10.5px] font-medium text-sky-200 hover:bg-sky-500/25"
                    >
                      {linkedTasks} {linkedTasks === 1 ? 'task' : 'tasks'} →
                    </button>
                  )}
                </div>
                <span>
                  {wf.runsCount} runs · {wf.avgDurationMin}m avg ·{' '}
                  <strong className="text-emerald-300 font-semibold">{wf.passRate}% pass</strong>
                </span>
              </div>
            </section>
          );
        })}
        {filtered.length === 0 && (
          <div className="lg:col-span-2 panel-surface rounded-2xl p-8 text-center text-xs text-slate-400">
            No workflows match your current search or category filter.
          </div>
        )}
      </div>
    </div>
  );
}

/* 3. Task Queue View */
export function TaskQueueView({
  tasks,
  workflows = [],
  initialWorkflowFilter = 'All',
  onOpenNewTask,
  onUpdateStatus,
  onDeleteTask,
}: {
  tasks: AgentTask[];
  workflows?: WorkflowPipeline[];
  initialWorkflowFilter?: string;
  onOpenNewTask: () => void;
  onUpdateStatus: (id: string, status: TaskStatus) => void;
  onDeleteTask: (id: string) => void;
}) {
  const [filter, setFilter] = useState<'All' | TaskStatus>('All');
  const [workflowFilter, setWorkflowFilter] = useState<string>(initialWorkflowFilter);
  const [search, setSearch] = useState('');

  useEffect(() => {
    setWorkflowFilter(initialWorkflowFilter);
  }, [initialWorkflowFilter]);

  const workflowNames = useMemo(() => {
    const names = new Set<string>(['All']);
    workflows.forEach((wf) => names.add(wf.name));
    tasks.forEach((t) => names.add(t.workflowName));
    return Array.from(names);
  }, [workflows, tasks]);

  const counts = useMemo(() => {
    const running = tasks.filter((t) => t.status === 'Running').length;
    const queued = tasks.filter((t) => t.status === 'Queued').length;
    const completed = tasks.filter((t) => t.status === 'Completed').length;
    const attention = tasks.filter((t) => t.status === 'Failed' || t.status === 'Retrying').length;
    return { running, queued, completed, attention };
  }, [tasks]);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tasks.filter((t) => {
      if (filter !== 'All' && t.status !== filter) return false;
      if (workflowFilter !== 'All' && t.workflowName !== workflowFilter) return false;
      if (
        q &&
        !t.title.toLowerCase().includes(q) &&
        !t.summary.toLowerCase().includes(q) &&
        !t.agentName.toLowerCase().includes(q) &&
        !t.workflowName.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [tasks, filter, workflowFilter, search]);

  return (
    <div className="space-y-4">
      <SectionHeader
        title="Task Queue"
        subtitle="Inspect and control live delegations across Workflows, Discovery Scouts, and Mobile Releases."
        action={
          <>
            <button
              type="button"
              onClick={() =>
                downloadCsv(
                  'elfabrix-task-queue.csv',
                  tasks.map((t) => ({
                    Title: t.title,
                    Agent: t.agentName,
                    Workflow: t.workflowName,
                    Priority: t.priority,
                    Status: t.status,
                    DurationSec: t.durationSec,
                    Created: t.createdAt,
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
              onClick={onOpenNewTask}
              className="px-4 py-2 rounded-lg text-xs font-semibold bg-gradient-to-r from-violet-600 to-indigo-500 text-white hover:brightness-110 inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              Queue Task
            </button>
          </>
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="kpi-blue rounded-2xl p-4">
          <p className="text-[11px] font-medium text-sky-200/80">Total Tasks</p>
          <p className="text-2xl font-bold text-white mt-1 tabular-nums">{tasks.length}</p>
        </div>
        <div className="kpi-purple rounded-2xl p-4">
          <p className="text-[11px] font-medium text-violet-200/80">Running / Queued</p>
          <p className="text-2xl font-bold text-white mt-1 tabular-nums">
            {counts.running} / {counts.queued}
          </p>
        </div>
        <div className="kpi-emerald rounded-2xl p-4">
          <p className="text-[11px] font-medium text-emerald-200/80">Completed</p>
          <p className="text-2xl font-bold text-white mt-1 tabular-nums">{counts.completed}</p>
        </div>
        <div className="kpi-amber rounded-2xl p-4">
          <p className="text-[11px] font-medium text-amber-200/80">Retrying / Failed</p>
          <p className="text-2xl font-bold text-white mt-1 tabular-nums">{counts.attention}</p>
        </div>
      </div>

      <div className="panel-surface rounded-2xl p-4 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div className="flex flex-col sm:flex-row gap-2.5 flex-1">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search tasks, agents, or workflows..."
              className="w-full h-9 pl-9 pr-3 rounded-lg bg-[#07122a] border border-white/15 text-xs text-white placeholder:text-slate-400 focus:outline-none focus:border-sky-400"
            />
          </div>
          <select
            aria-label="Filter by workflow"
            value={workflowFilter}
            onChange={(e) => setWorkflowFilter(e.target.value)}
            className="h-9 px-3 rounded-lg bg-[#07122a] border border-white/15 text-xs text-slate-200 focus:outline-none focus:border-sky-400"
          >
            {workflowNames.map((wfName) => (
              <option key={wfName} value={wfName}>
                {wfName === 'All' ? 'All Workflows' : wfName}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[#07122a] border border-white/10">
          {(['All', 'Running', 'Queued', 'Retrying', 'Completed', 'Failed'] as const).map((tab) => {
            const tabCount =
              tab === 'All' ? tasks.length : tasks.filter((t) => t.status === tab).length;
            return (
              <button
                key={tab}
                type="button"
                onClick={() => setFilter(tab)}
                className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors whitespace-nowrap tabular-nums ${
                  filter === tab
                    ? 'bg-sky-500/25 text-white border border-sky-400/35'
                    : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                {tab} ({tabCount})
              </button>
            );
          })}
        </div>
      </div>

      <div className="panel-surface rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-white/[0.08] text-slate-400 font-medium">
                <th className="px-5 py-3 text-center">Task</th>
                <th className="px-4 py-3 text-center">Agent</th>
                <th className="px-4 py-3 text-center">Priority</th>
                <th className="px-4 py-3 text-center">Status</th>
                <th className="px-4 py-3 text-center">Duration</th>
                <th className="px-4 py-3 text-center">Created</th>
                <th className="px-5 py-3 text-center">Controls</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06]">
              {visible.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-5 py-10 text-center text-slate-400">
                    No tasks match your current filter.
                  </td>
                </tr>
              ) : (
                visible.map((t) => (
                  <tr key={t.id} className="hover:bg-white/[0.03]">
                    <td className="px-5 py-3 max-w-md">
                      <p className="font-semibold text-white">{t.title}</p>
                      <p className="text-[11px] text-slate-400 truncate mt-0.5">
                        <span className="text-sky-300/90">{t.workflowName}</span> · {t.summary}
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
                    <td className="px-4 py-3 text-right tabular-nums text-slate-200 whitespace-nowrap">
                      {t.durationSec > 0 ? `${t.durationSec}s` : '—'}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums text-slate-400 whitespace-nowrap">
                      {t.createdAt}
                    </td>
                    <td className="px-5 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        {t.status === 'Queued' && (
                          <button
                            type="button"
                            onClick={() => onUpdateStatus(t.id, 'Running')}
                            className="p-1.5 rounded-md bg-sky-500/15 text-sky-300 hover:bg-sky-500/25"
                            title="Start Task"
                          >
                            <Play className="w-3.5 h-3.5" />
                          </button>
                        )}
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
                <th className="px-5 py-3 text-center">Workload</th>
                <th className="px-4 py-3 text-center">Primary Model</th>
                <th className="px-4 py-3 text-center">Fallback</th>
                <th className="px-4 py-3 text-center">Max Latency</th>
                <th className="px-4 py-3 text-center">Cost / 1M</th>
                <th className="px-4 py-3 text-center">Traffic</th>
                <th className="px-5 py-3 text-center">Auto-Fallback</th>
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
const EVALS_STORAGE_KEY = 'elfabrix-eval-runs-v1';

export function EvaluationsView({ evals }: { evals: EvaluationMetric[] }) {
  const [roleFilter, setRoleFilter] = useState<'All' | AgentRole>('All');
  const [search, setSearch] = useState('');
  const [items, setItems] = useState<EvaluationMetric[]>(() => {
    try {
      const raw = localStorage.getItem(EVALS_STORAGE_KEY);
      if (!raw) return evals;
      const saved = JSON.parse(raw) as EvaluationMetric[];
      if (!Array.isArray(saved) || saved.length === 0) return evals;
      const byId = new Map(saved.map((s) => [s.id, s]));
      return evals.map((ev) => byId.get(ev.id) ?? ev);
    } catch {
      return evals;
    }
  });
  const [runningId, setRunningId] = useState<string | null>(null);

  const persistEvals = (next: EvaluationMetric[]) => {
    setItems(next);
    try {
      localStorage.setItem(EVALS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage quota errors
    }
  };

  const rerunSuite = (id: string) => {
    setRunningId(id);
    window.setTimeout(() => {
      const next = items.map((ev) => {
        if (ev.id !== id) return ev;
        const nextPassed = Math.min(ev.totalCases, Math.max(ev.casesPassed, Math.round(ev.totalCases * Math.min(0.995, (ev.current + 0.4) / 100))));
        const nextCurrent = Number(((nextPassed / ev.totalCases) * 100).toFixed(1));
        return { ...ev, casesPassed: nextPassed, current: nextCurrent, lastEvaluated: 'Just now' };
      });
      persistEvals(next);
      setRunningId(null);
    }, 450);
  };

  const rerunAll = () => {
    setRunningId('__all__');
    window.setTimeout(() => {
      const next = items.map((ev) => ({ ...ev, lastEvaluated: 'Just now' }));
      persistEvals(next);
      setRunningId(null);
    }, 600);
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((ev) => {
      if (roleFilter !== 'All' && ev.role !== roleFilter) return false;
      if (
        q &&
        !ev.suite.toLowerCase().includes(q) &&
        !ev.agentName.toLowerCase().includes(q) &&
        !ev.role.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [items, roleFilter, search]);

  const avgCurrent = useMemo(() => {
    if (items.length === 0) return 0;
    return items.reduce((sum, ev) => sum + ev.current, 0) / items.length;
  }, [items]);
  const avgDelta = useMemo(() => {
    if (items.length === 0) return 0;
    return items.reduce((sum, ev) => sum + (ev.current - ev.baseline), 0) / items.length;
  }, [items]);
  const totalPassed = useMemo(() => items.reduce((sum, ev) => sum + ev.casesPassed, 0), [items]);
  const totalCases = useMemo(() => items.reduce((sum, ev) => sum + ev.totalCases, 0), [items]);

  return (
    <div className="space-y-4">
      <SectionHeader
        title="Evaluations"
        subtitle="Track synchronized regression suites across Fleet Agents, Discovery Scouts, and Mobile Store Compliance."
        action={
          <>
            <button
              type="button"
              onClick={() =>
                downloadCsv(
                  'elfabrix-evaluations.csv',
                  items.map((ev) => ({
                    Suite: ev.suite,
                    Agent: ev.agentName,
                    Role: ev.role,
                    Baseline: ev.baseline,
                    Current: ev.current,
                    Delta: Number((ev.current - ev.baseline).toFixed(1)),
                    CasesPassed: ev.casesPassed,
                    TotalCases: ev.totalCases,
                    LastEvaluated: ev.lastEvaluated,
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
              disabled={runningId !== null}
              onClick={rerunAll}
              className="px-4 py-2 rounded-lg text-xs font-semibold bg-gradient-to-r from-blue-600 to-sky-500 text-white hover:brightness-110 disabled:opacity-55 inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${runningId === '__all__' ? 'animate-spin' : ''}`} />
              {runningId === '__all__' ? 'Running Suites...' : 'Run All Suites'}
            </button>
          </>
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="kpi-blue rounded-2xl p-4">
          <p className="text-[11px] font-medium text-sky-200/80">Total Suites</p>
          <p className="text-2xl font-bold text-white mt-1 tabular-nums">{items.length}</p>
        </div>
        <div className="kpi-emerald rounded-2xl p-4">
          <p className="text-[11px] font-medium text-emerald-200/80">Avg Pass Rate</p>
          <p className="text-2xl font-bold text-white mt-1 tabular-nums">{avgCurrent.toFixed(1)}%</p>
        </div>
        <div className="kpi-purple rounded-2xl p-4">
          <p className="text-[11px] font-medium text-violet-200/80">Avg Delta vs Baseline</p>
          <p className={`text-2xl font-bold mt-1 tabular-nums ${avgDelta >= 0 ? 'text-emerald-300' : 'text-rose-300'}`}>
            {avgDelta >= 0 ? '+' : ''}
            {avgDelta.toFixed(1)}%
          </p>
        </div>
        <div className="kpi-amber rounded-2xl p-4">
          <p className="text-[11px] font-medium text-amber-200/80">Cases Passed</p>
          <p className="text-2xl font-bold text-white mt-1 tabular-nums">
            {totalPassed}/{totalCases}
          </p>
        </div>
      </div>

      <div className="panel-surface rounded-2xl p-5">
        <h2 className="text-sm font-semibold text-white mb-4">Baseline vs Current Pass Rate (%)</h2>
        <div className="h-[260px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={filtered} margin={{ top: 8, right: 16, left: -16, bottom: 0 }}>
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

      <div className="panel-surface rounded-2xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter suites or agents..."
            className="w-full h-9 pl-9 pr-3 rounded-lg bg-[#07122a] border border-white/15 text-xs text-white placeholder:text-slate-400 focus:outline-none focus:border-sky-400"
          />
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {(['All', ...ALL_ROLES] as const).map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setRoleFilter(r)}
              className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors ${
                roleFilter === r
                  ? 'bg-sky-500/25 border-sky-400/45 text-white'
                  : 'bg-[#07122a] border-white/10 text-slate-400 hover:text-slate-100'
              }`}
            >
              {r}
            </button>
          ))}
        </div>
      </div>

      <div className="panel-surface rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-white/[0.08] text-slate-400 font-medium">
                <th className="px-5 py-3 text-center">Suite</th>
                <th className="px-4 py-3 text-center">Agent</th>
                <th className="px-4 py-3 text-center">Baseline</th>
                <th className="px-4 py-3 text-center">Current</th>
                <th className="px-4 py-3 text-center">Delta</th>
                <th className="px-4 py-3 text-center">Cases Passed</th>
                <th className="px-4 py-3 text-center">Last Run</th>
                <th className="px-5 py-3 text-center">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06]">
              {filtered.map((ev) => {
                const delta = ev.current - ev.baseline;
                const isRunning = runningId === ev.id || runningId === '__all__';
                return (
                  <tr key={ev.id} className="hover:bg-white/[0.03]">
                    <td className="px-5 py-3 font-semibold text-white">{ev.suite}</td>
                    <td className="px-4 py-3 text-slate-200 whitespace-nowrap">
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
                    <td className="px-4 py-3 text-right text-slate-400 tabular-nums whitespace-nowrap">
                      {ev.lastEvaluated}
                    </td>
                    <td className="px-5 py-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        disabled={runningId !== null}
                        onClick={() => rerunSuite(ev.id)}
                        className="px-2.5 py-1 rounded-md bg-[#0e1f44] border border-white/15 text-[11px] text-sky-200 hover:bg-sky-500/20 disabled:opacity-45 inline-flex items-center gap-1"
                      >
                        <RefreshCw className={`w-3 h-3 ${isRunning ? 'animate-spin' : ''}`} />
                        Re-run
                      </button>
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

/* 6. Memory & Tools View */
export function MemoryToolsView({
  tools,
  onToggleRoleTool,
  onNavigateSection,
  embedded = false,
}: {
  tools: ToolPermission[];
  onToggleRoleTool: (toolId: string, role: AgentRole) => void;
  onNavigateSection?: (section: NavSection) => void;
  embedded?: boolean;
}) {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('All');

  const categories = useMemo(() => {
    const set = new Set<string>(['All']);
    tools.forEach((t) => set.add(t.category));
    return Array.from(set);
  }, [tools]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tools.filter((t) => {
      if (category !== 'All' && t.category !== category) return false;
      if (
        q &&
        !t.name.toLowerCase().includes(q) &&
        !t.description.toLowerCase().includes(q) &&
        !t.category.toLowerCase().includes(q) &&
        !t.endpoint.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [tools, search, category]);

  const totalCalls = useMemo(() => tools.reduce((sum, t) => sum + t.dailyCalls, 0), [tools]);
  const activeBindings = useMemo(
    () =>
      tools.reduce(
        (sum, t) => sum + ALL_ROLES.filter((role) => t.enabledRoles[role]).length,
        0
      ),
    [tools]
  );

  const memoryLayers: { title: string; scope: string; section: NavSection; detail: string }[] = [
    {
      title: 'Multi-Agent Memory',
      scope: 'Multi-Agent Studio',
      section: 'applications',
      detail: 'Shared blueprint memory, project scout history, and gate approvals.',
    },
    {
      title: 'Mobile App Memory',
      scope: 'App Project Studio',
      section: 'app-application',
      detail: 'SDK disclosures, AC1–AC8 verdicts, Store Review checklist, and deploy config.',
    },
    {
      title: 'WebApp & MCP Memory',
      scope: 'WebApp Studio',
      section: 'webapp-application',
      detail: 'MCP design servers, capability plans, .mcp.json bundles, and deployment targets.',
    },
  ];

  return (
    <div className="space-y-4">
      {embedded ? (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold tracking-tight text-white">Memory &amp; Tools</h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Synchronized role-scoped access matrix for MCP connectors, discovery scouts, mobile CI, and studio memory stores.
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              downloadCsv(
                'elfabrix-memory-tools.csv',
                tools.map((t) => ({
                  Name: t.name,
                  Category: t.category,
                  Endpoint: t.endpoint,
                  DailyCalls: t.dailyCalls,
                  ...Object.fromEntries(ALL_ROLES.map((r) => [r, t.enabledRoles[r] ? 'Yes' : 'No'])),
                }))
              )
            }
            className="px-3.5 py-2 rounded-lg text-xs font-medium bg-[#0e1f44] border border-white/15 text-slate-200 hover:bg-white/10 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            Export Matrix CSV
          </button>
        </div>
      ) : (
        <SectionHeader
          title="Memory & Tools"
          subtitle="Synchronized role-scoped access matrix for MCP connectors, discovery scouts, mobile CI, and studio memory stores."
          action={
            <button
              type="button"
              onClick={() =>
                downloadCsv(
                  'elfabrix-memory-tools.csv',
                  tools.map((t) => ({
                    Name: t.name,
                    Category: t.category,
                    Endpoint: t.endpoint,
                    DailyCalls: t.dailyCalls,
                    ...Object.fromEntries(ALL_ROLES.map((r) => [r, t.enabledRoles[r] ? 'Yes' : 'No'])),
                  }))
                )
              }
              className="px-3.5 py-2 rounded-lg text-xs font-medium bg-[#0e1f44] border border-white/15 text-slate-200 hover:bg-white/10 inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Export Matrix CSV
            </button>
          }
        />
      )}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="kpi-blue rounded-2xl p-4">
          <p className="text-[11px] font-medium text-sky-200/80">Total Connectors</p>
          <p className="text-2xl font-bold text-white mt-1 tabular-nums">{tools.length}</p>
        </div>
        <div className="kpi-emerald rounded-2xl p-4">
          <p className="text-[11px] font-medium text-emerald-200/80">Daily Tool Calls</p>
          <p className="text-2xl font-bold text-white mt-1 tabular-nums">{totalCalls.toLocaleString()}</p>
        </div>
        <div className="kpi-purple rounded-2xl p-4">
          <p className="text-[11px] font-medium text-violet-200/80">Active Role Bindings</p>
          <p className="text-2xl font-bold text-white mt-1 tabular-nums">
            {activeBindings} / {tools.length * ALL_ROLES.length}
          </p>
        </div>
        <div className="kpi-amber rounded-2xl p-4">
          <p className="text-[11px] font-medium text-amber-200/80">Categories</p>
          <p className="text-2xl font-bold text-white mt-1 tabular-nums">{Math.max(0, categories.length - 1)}</p>
        </div>
      </div>

      {/* Synchronized Studio Memory Layers */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        {memoryLayers.map((layer) => (
          <div key={layer.title} className="panel-surface rounded-2xl p-4 flex flex-col justify-between gap-2.5">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-[11px] font-medium text-sky-300">
                <Database className="w-3.5 h-3.5" />
                <span>{layer.scope}</span>
              </div>
              <h2 className="text-sm font-bold text-white">{layer.title}</h2>
              <p className="text-[11.5px] text-slate-400 leading-relaxed">{layer.detail}</p>
            </div>
            {onNavigateSection && (
              <button
                type="button"
                onClick={() => onNavigateSection(layer.section)}
                className="text-left text-[11px] font-semibold text-sky-300 hover:text-sky-200"
              >
                Open Studio →
              </button>
            )}
          </div>
        ))}
      </div>

      <div className="panel-surface rounded-2xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter connectors or endpoints..."
            className="w-full h-9 pl-9 pr-3 rounded-lg bg-[#07122a] border border-white/15 text-xs text-white placeholder:text-slate-400 focus:outline-none focus:border-sky-400"
          />
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors ${
                category === cat
                  ? 'bg-sky-500/25 border-sky-400/45 text-white'
                  : 'bg-[#07122a] border-white/10 text-slate-400 hover:text-slate-100'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      <div className="panel-surface rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-white/[0.08] text-slate-400 font-medium">
                <th className="px-5 py-3 text-center">Tool Connector</th>
                <th className="px-4 py-3 text-center">Daily Calls</th>
                <th className="px-4 py-3 text-center">Scope</th>
                {ALL_ROLES.map((role) => (
                  <th key={role} className="px-3 py-3 text-center whitespace-nowrap">
                    {role === 'Orchestrator' ? 'Orch.' : role}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06]">
              {filtered.map((tool) => {
                const enabledCount = ALL_ROLES.filter((r) => tool.enabledRoles[r]).length;
                return (
                  <tr key={tool.id} className="hover:bg-white/[0.03]">
                    <td className="px-5 py-3.5 max-w-xs">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-white">{tool.name}</span>
                        <span className="px-1.5 py-0.5 rounded bg-sky-500/15 border border-sky-400/25 text-[10px] font-mono text-sky-300">
                          {tool.category}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-400 mt-0.5">{tool.description}</div>
                      <div className="text-[10.5px] font-mono text-sky-300/80 mt-0.5">
                        {tool.endpoint}
                      </div>
                    </td>
                    <td className="px-4 py-3.5 text-right tabular-nums text-slate-200">
                      {tool.dailyCalls.toLocaleString()}
                    </td>
                    <td className="px-4 py-3.5 text-right tabular-nums text-slate-400 whitespace-nowrap">
                      {enabledCount}/{ALL_ROLES.length} roles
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
                );
              })}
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
              <th className="px-5 py-3 text-center">Event</th>
              <th className="px-4 py-3 text-center">Details</th>
              <th className="px-4 py-3 text-center">Actor</th>
              <th className="px-5 py-3 text-center">Time</th>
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

export type SettingsTab = 'api-settings' | 'memory-tools' | 'personal-account';

/* 9. Settings View */
export function SettingsView({
  settings,
  agents = [],
  tools = [],
  activeTab: controlledTab,
  onTabChange,
  onToggleRoleTool,
  onNavigateSection,
  onSave,
  onProfileSynced,
  onResetDefaults,
  onEnvRowsChanged,
}: {
  settings: AppSettings;
  agents?: AgentRecord[];
  tools?: ToolPermission[];
  activeTab?: SettingsTab;
  onTabChange?: (tab: SettingsTab) => void;
  onToggleRoleTool?: (toolId: string, role: AgentRole) => void;
  onNavigateSection?: (section: NavSection) => void;
  onSave: (next: AppSettings) => void | Promise<void>;
  onProfileSynced?: (next: AppSettings) => void;
  onResetDefaults: () => void;
  onEnvRowsChanged?: () => void;
}) {
  const [internalTab, setInternalTab] = useState<SettingsTab>('api-settings');
  const activeTab = controlledTab ?? internalTab;
  const setActiveTab = (tab: SettingsTab) => {
    setInternalTab(tab);
    onTabChange?.(tab);
  };
  const [draft, setDraft] = useState<AppSettings>(settings);
  const [integrationsRefreshToken, setIntegrationsRefreshToken] = useState(0);
  const [showGovIds, setShowGovIds] = useState(false);

  const [profileSyncConfig, setProfileSyncConfig] = useState<OperatorProfileSyncConfig>({
    title: 'Environment OpenClaw - LLM',
    tabName: 'ElFabriX Operator Profile & Government IDs',
    spreadsheetUrl: 'https://docs.google.com/spreadsheets/d/15NXKc87QVE-kXrPnx4UX-jlU-xU7n_YNOUGLgM6yUSg/edit',
    supabaseTable: 'ElFabriX Operator Profile & Government IDs',
    sheetSynced: false,
    autoSyncSheet: true,
    supabaseSynced: false,
  });
  const [profileSupabaseConfigured, setProfileSupabaseConfigured] = useState(false);
  const [profileSupabaseHost, setProfileSupabaseHost] = useState('Supabase');
  const [fetchingProfileSheet, setFetchingProfileSheet] = useState(false);
  const [syncingProfileSupabase, setSyncingProfileSupabase] = useState(false);
  const [showProfileSheetConfig, setShowProfileSheetConfig] = useState(false);
  const [profileSheetUrlDraft, setProfileSheetUrlDraft] = useState('');
  const [profileTabNameDraft, setProfileTabNameDraft] = useState('');
  const [profileSyncNotice, setProfileSyncNotice] = useState<{
    tone: 'success' | 'error' | 'info';
    message: string;
  } | null>(null);
  const [copiedProfileSql, setCopiedProfileSql] = useState(false);

  useEffect(() => {
    setDraft(settings);
  }, [settings]);

  const loadOperatorProfileSyncStatus = async () => {
    try {
      const res = await fetch('/api/settings/operator-profile/sync-status');
      if (!res.ok) return;
      const data = (await res.json()) as {
        syncConfig?: OperatorProfileSyncConfig;
        supabaseConfigured?: boolean;
        supabaseHost?: string;
      };
      if (data.syncConfig) {
        setProfileSyncConfig(data.syncConfig);
        setProfileSheetUrlDraft((prev) => prev || data.syncConfig?.spreadsheetUrl || '');
        setProfileTabNameDraft((prev) => prev || data.syncConfig?.tabName || '');
      }
      if (typeof data.supabaseConfigured === 'boolean') {
        setProfileSupabaseConfigured(data.supabaseConfigured);
      }
      if (data.supabaseHost) {
        setProfileSupabaseHost(data.supabaseHost);
      }
    } catch {
      // Keep UI usable if status endpoint is temporarily unreachable
    }
  };

  useEffect(() => {
    if (activeTab === 'personal-account') {
      void loadOperatorProfileSyncStatus();
    }
  }, [activeTab]);

  const handleFetchOperatorProfileSheet = async () => {
    setFetchingProfileSheet(true);
    setProfileSyncNotice(null);
    try {
      const res = await fetch('/api/settings/operator-profile/fetch-sheet', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          spreadsheetUrl: profileSheetUrlDraft.trim() || profileSyncConfig.spreadsheetUrl,
          tabName: profileTabNameDraft.trim() || profileSyncConfig.tabName,
          title: profileSyncConfig.title,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        settings?: AppSettings;
        syncConfig?: OperatorProfileSyncConfig;
        supabaseSync?: { synced: boolean; message: string };
        message?: string;
        error?: string;
      };
      if (data.syncConfig) {
        setProfileSyncConfig(data.syncConfig);
        setProfileSheetUrlDraft(data.syncConfig.spreadsheetUrl);
        setProfileTabNameDraft(data.syncConfig.tabName);
      }
      if (!res.ok) {
        setProfileSyncNotice({
          tone: 'error',
          message: data.error || 'Could not fetch Operator Profile from Google Sheet.',
        });
        return;
      }
      if (data.settings) {
        setDraft(data.settings);
        onProfileSynced?.(data.settings);
      }
      setProfileSyncNotice({
        tone: data.supabaseSync?.synced ? 'success' : 'info',
        message:
          data.message ||
          'Fetched operator profile from Google Sheet.',
      });
    } catch {
      setProfileSyncNotice({
        tone: 'error',
        message: 'Network error while fetching Operator Profile from Google Sheet.',
      });
    } finally {
      setFetchingProfileSheet(false);
    }
  };

  const handleSyncOperatorProfileSupabase = async () => {
    setSyncingProfileSupabase(true);
    setProfileSyncNotice(null);
    try {
      const res = await fetch('/api/settings/operator-profile/sync-supabase', {
        method: 'POST',
      });
      const data = (await res.json().catch(() => ({}))) as {
        syncConfig?: OperatorProfileSyncConfig;
        supabaseSync?: { synced: boolean; message: string };
        message?: string;
        error?: string;
      };
      if (data.syncConfig) {
        setProfileSyncConfig(data.syncConfig);
      }
      setProfileSyncNotice({
        tone: data.supabaseSync?.synced ? 'success' : 'info',
        message:
          data.supabaseSync?.message ||
          data.message ||
          data.error ||
          'Supabase sync finished.',
      });
    } catch {
      setProfileSyncNotice({
        tone: 'error',
        message: 'Network error while syncing Operator Profile to Supabase.',
      });
    } finally {
      setSyncingProfileSupabase(false);
    }
  };

  const handleCopyProfileSql = async () => {
    if (!profileSyncConfig.missingTableSql) return;
    try {
      await navigator.clipboard.writeText(profileSyncConfig.missingTableSql);
      setCopiedProfileSql(true);
      window.setTimeout(() => setCopiedProfileSql(false), 2000);
    } catch {
      setProfileSyncNotice({
        tone: 'info',
        message: 'Select and copy the SQL snippet below to create public."ElFabriX Operator Profile & Government IDs" in Supabase.',
      });
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await onSave(draft);
    if (activeTab === 'personal-account') {
      await loadOperatorProfileSyncStatus();
    }
  };

  const settingsTabs: Array<{
    id: SettingsTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'api-settings', label: 'API Settings', icon: KeyRound },
    { id: 'memory-tools', label: 'Memory & Tools', icon: Database },
    { id: 'personal-account', label: 'Connected Account', icon: UserCircle },
  ];

  return (
    <div className="space-y-5 max-w-5xl">
      <SectionHeader
        title="Settings"
        subtitle="Configure OpenClaw workspace identity, concurrency defaults, and alert policies."
        action={
          <button
            type="button"
            onClick={() => onNavigateSection?.('agents')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-mono font-medium bg-emerald-500/12 text-emerald-200 border border-emerald-400/30 hover:bg-emerald-500/20 transition-colors"
            title="Open Agent Registry"
          >
            <span>Agent: Vaultkeeper · claw-db-01</span>
          </button>
        }
      />

      <nav
        aria-label="Settings sections"
        className="flex flex-wrap items-center gap-1.5 border-b border-white/[0.08] pb-3"
      >
        {settingsTabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${
                isActive
                  ? 'bg-sky-500/20 text-white border border-sky-400/45 shadow-sm'
                  : 'text-slate-300 border border-transparent hover:text-white hover:bg-white/[0.06]'
              }`}
            >
              <Icon className={`w-3.5 h-3.5 shrink-0 ${isActive ? 'text-sky-300' : 'text-slate-400'}`} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </nav>

      {activeTab === 'api-settings' && (
        <div className="space-y-5">
          <form onSubmit={handleSubmit} className="panel-surface rounded-2xl p-6 space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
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
                <p className="text-sm font-semibold text-white">Free LLM Provider API and Free API Discovery Agent</p>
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

          <FreeLlmAgentPanel
            agents={agents}
            onIntegrationsChanged={() => setIntegrationsRefreshToken((n) => n + 1)}
          />

          <ApiIntegrationsPanel
            agents={agents}
            refreshToken={integrationsRefreshToken}
            onEnvRowsChanged={onEnvRowsChanged}
          />
        </div>
      )}

      {activeTab === 'memory-tools' && (
        <MemoryToolsView
          tools={tools}
          onToggleRoleTool={onToggleRoleTool ?? (() => {})}
          onNavigateSection={onNavigateSection}
          embedded
        />
      )}

      {activeTab === 'personal-account' && (
        <div className="space-y-5">
          <form onSubmit={handleSubmit} className="panel-surface rounded-2xl p-6 space-y-6">
            <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-white">Workspace Identity &amp; Operator Profile</h2>
                <p className="text-[11.5px] text-slate-400 mt-0.5">
                  Synchronized from Google Sheet{' '}
                  <span className="text-slate-200 font-medium">&ldquo;{profileSyncConfig.title}&rdquo;</span>{' '}
                  and mirrored to Supabase table{' '}
                  <span className="font-mono text-sky-300">public.{profileSyncConfig.supabaseTable}</span>.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={fetchingProfileSheet}
                  onClick={() => void handleFetchOperatorProfileSheet()}
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 hover:bg-emerald-500/30 disabled:opacity-50 inline-flex items-center gap-1.5 transition-colors"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${fetchingProfileSheet ? 'animate-spin' : ''}`} />
                  {fetchingProfileSheet ? 'Fetching…' : 'Fetch & Sync'}
                </button>
                <button
                  type="button"
                  disabled={syncingProfileSupabase}
                  onClick={() => void handleSyncOperatorProfileSupabase()}
                  className="px-3 py-1.5 rounded-lg text-xs font-medium bg-[#0e1f44] border border-sky-400/35 text-sky-200 hover:bg-sky-500/15 disabled:opacity-50 inline-flex items-center gap-1.5 transition-colors"
                >
                  {syncingProfileSupabase ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <CloudUpload className="w-3.5 h-3.5" />
                  )}
                  Sync Supabase
                </button>
                <button
                  type="button"
                  onClick={() => setShowProfileSheetConfig((prev) => !prev)}
                  className="px-2.5 py-1.5 rounded-lg text-xs font-medium bg-[#07122a] border border-white/15 text-slate-300 hover:text-white hover:border-white/25 inline-flex items-center gap-1.5 transition-colors"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  Source
                </button>
              </div>
            </div>

            {/* Google Sheet & Supabase Sync Status Bar */}
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl bg-[#061229]/90 border border-white/10 px-3.5 py-2.5 text-[11px]">
                <div className="flex flex-wrap items-center gap-2 min-w-0">
                  <FileSpreadsheet className="w-4 h-4 text-emerald-300 shrink-0" />
                  <span className="font-semibold text-white truncate">
                    {profileSyncConfig.title} · {profileSyncConfig.tabName}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded border text-[10px] font-medium whitespace-nowrap ${
                      profileSyncConfig.sheetSynced
                        ? 'bg-emerald-500/15 border-emerald-400/35 text-emerald-200'
                        : 'bg-amber-500/15 border-amber-400/35 text-amber-200'
                    }`}
                  >
                    {profileSyncConfig.sheetSynced
                      ? `Sheet Synced${profileSyncConfig.lastSheetSyncedAt ? ` · ${profileSyncConfig.lastSheetSyncedAt}` : ''}`
                      : 'Not Synced Yet'}
                  </span>
                </div>
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[10px] font-medium whitespace-nowrap ${
                    profileSyncConfig.supabaseSynced
                      ? 'bg-sky-500/15 border-sky-400/35 text-sky-200'
                      : profileSupabaseConfigured
                      ? 'bg-sky-500/10 border-sky-400/25 text-sky-300'
                      : 'bg-white/[0.06] border-white/15 text-slate-300'
                  }`}
                >
                  <Database className="w-3 h-3 shrink-0" />
                  {profileSyncConfig.supabaseSynced
                    ? `Supabase Synced${profileSyncConfig.lastSupabaseSyncedAt ? ` · ${profileSyncConfig.lastSupabaseSyncedAt}` : ''}`
                    : profileSupabaseConfigured
                    ? `Supabase Ready (${profileSupabaseHost})`
                    : `Supabase (${profileSupabaseHost})`}
                </span>
              </div>

              {showProfileSheetConfig && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-xl bg-[#07122a]/85 border border-white/10 p-3.5">
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-medium text-slate-300 mb-1">
                      Google Sheet URL
                    </label>
                    <input
                      type="url"
                      value={profileSheetUrlDraft}
                      onChange={(e) => setProfileSheetUrlDraft(e.target.value)}
                      placeholder="https://docs.google.com/spreadsheets/d/..."
                      className="w-full px-3 py-1.5 rounded-lg bg-[#050e21] border border-white/15 text-xs font-mono text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-medium text-slate-300 mb-1">
                      Worksheet Tab Name
                    </label>
                    <input
                      type="text"
                      value={profileTabNameDraft}
                      onChange={(e) => setProfileTabNameDraft(e.target.value)}
                      placeholder="ElFabriX Operator Profile & Government IDs"
                      className="w-full px-3 py-1.5 rounded-lg bg-[#050e21] border border-white/15 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
                    />
                  </div>
                </div>
              )}

              {profileSyncNotice && (
                <div
                  role="status"
                  className={`rounded-xl border px-3.5 py-2.5 text-[11.5px] leading-relaxed ${
                    profileSyncNotice.tone === 'success'
                      ? 'bg-emerald-500/10 border-emerald-400/35 text-emerald-200'
                      : profileSyncNotice.tone === 'error'
                      ? 'bg-rose-500/10 border-rose-400/35 text-rose-200'
                      : 'bg-sky-500/10 border-sky-400/30 text-sky-200'
                  }`}
                >
                  {profileSyncNotice.message}
                </div>
              )}

              {!profileSyncNotice &&
                !profileSyncConfig.supabaseSynced &&
                profileSyncConfig.lastSupabaseMessage && (
                  <p className="text-[11px] text-slate-400 px-1">
                    {profileSyncConfig.lastSupabaseMessage}
                  </p>
                )}

              {Array.isArray(profileSyncConfig.warnings) && profileSyncConfig.warnings.length > 0 && (
                <div className="rounded-xl bg-amber-500/10 border border-amber-400/30 px-3.5 py-2.5 space-y-1">
                  {profileSyncConfig.warnings.map((warning, idx) => (
                    <div key={idx} className="flex items-start gap-2 text-[11px] text-amber-200">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-amber-300" />
                      <span>{warning}</span>
                    </div>
                  ))}
                </div>
              )}

              {profileSyncConfig.missingTableSql && !profileSyncConfig.supabaseSynced && (
                <div className="rounded-xl bg-[#050e21] border border-sky-400/25 p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-sky-200">
                      Supabase SQL Setup (<span className="font-mono">public.&quot;ElFabriX Operator Profile &amp; Government IDs&quot;</span>)
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleCopyProfileSql()}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded text-[10.5px] font-medium bg-sky-500/15 border border-sky-400/30 text-sky-200 hover:bg-sky-500/25"
                    >
                      {copiedProfileSql ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                      {copiedProfileSql ? 'Copied' : 'Copy SQL'}
                    </button>
                  </div>
                  <pre className="text-[10.5px] leading-relaxed font-mono text-slate-300 overflow-x-auto whitespace-pre-wrap">
                    {profileSyncConfig.missingTableSql}
                  </pre>
                </div>
              )}
            </div>

            {/* 1. Personal & Contact Information (id omitted from display) */}
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2 border-b border-white/[0.08] pb-1.5">
                <h3 className="text-[11px] font-semibold uppercase tracking-wider text-sky-300/90">
                  1. Personal &amp; Contact Information
                </h3>
                <button
                  type="button"
                  onClick={() => setShowGovIds((prev) => !prev)}
                  className="inline-flex items-center gap-1 text-[11px] text-slate-300 hover:text-white transition-colors"
                >
                  {showGovIds ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  <span>{showGovIds ? 'Hide IDs' : 'Show IDs'}</span>
                </button>
              </div>
              <OperatorPhotoCard
                operatorName={draft.operatorName}
                operatorRole={draft.operatorRole}
                photoUrl={draft.operatorPhoto}
                savedPhotoUrl={settings.operatorPhoto}
                onChange={(nextPhoto) => setDraft({ ...draft, operatorPhoto: nextPhoto })}
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-300 mb-1">workspace_name</label>
                  <input
                    type="text"
                    value={draft.workspaceName}
                    onChange={(e) => setDraft({ ...draft, workspaceName: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg bg-[#07122a] border border-white/15 text-sm text-white focus:outline-none focus:border-sky-400"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">operator_name</label>
                  <input
                    type="text"
                    value={draft.operatorName}
                    onChange={(e) => setDraft({ ...draft, operatorName: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg bg-[#07122a] border border-white/15 text-sm text-white focus:outline-none focus:border-sky-400"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">operator_role</label>
                  <input
                    type="text"
                    value={draft.operatorRole}
                    onChange={(e) => setDraft({ ...draft, operatorRole: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg bg-[#07122a] border border-white/15 text-sm text-white focus:outline-none focus:border-sky-400"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">date_of_birth</label>
                  <input
                    type="date"
                    value={draft.operatorDateOfBirth || ''}
                    onChange={(e) => setDraft({ ...draft, operatorDateOfBirth: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg bg-[#07122a] border border-white/15 text-sm text-white focus:outline-none focus:border-sky-400 [color-scheme:dark]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">email</label>
                  <input
                    type="email"
                    maxLength={160}
                    placeholder="name@example.com"
                    value={draft.operatorEmail || ''}
                    onChange={(e) => setDraft({ ...draft, operatorEmail: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg bg-[#07122a] border border-white/15 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-300 mb-1">cellphone_number</label>
                  <input
                    type="tel"
                    maxLength={40}
                    placeholder="+63 9XX XXX XXXX"
                    value={draft.operatorCellphone || ''}
                    onChange={(e) => setDraft({ ...draft, operatorCellphone: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg bg-[#07122a] border border-white/15 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-300 mb-1">address</label>
                  <input
                    type="text"
                    maxLength={400}
                    placeholder="House/Unit No., Street, Barangay, City/Municipality, Province"
                    value={draft.operatorAddress || ''}
                    onChange={(e) => setDraft({ ...draft, operatorAddress: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg bg-[#07122a] border border-white/15 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">position</label>
                  <input
                    type="text"
                    maxLength={120}
                    placeholder="e.g. Teacher III"
                    value={draft.operatorPosition || ''}
                    onChange={(e) => setDraft({ ...draft, operatorPosition: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg bg-[#07122a] border border-white/15 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">deped_employee_number</label>
                  <input
                    type="text"
                    maxLength={64}
                    placeholder="Employee number"
                    value={draft.operatorDepEdEmployeeNumber || ''}
                    onChange={(e) =>
                      setDraft({ ...draft, operatorDepEdEmployeeNumber: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-lg bg-[#07122a] border border-white/15 text-sm font-mono text-white placeholder:font-sans placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-300 mb-1">employer</label>
                  <input
                    type="text"
                    maxLength={200}
                    placeholder="School / Office / Organization"
                    value={draft.operatorEmployer || ''}
                    onChange={(e) => setDraft({ ...draft, operatorEmployer: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg bg-[#07122a] border border-white/15 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-300 mb-1">employer_address</label>
                  <input
                    type="text"
                    maxLength={400}
                    placeholder="Employer complete address"
                    value={draft.operatorEmployerAddress || ''}
                    onChange={(e) => setDraft({ ...draft, operatorEmployerAddress: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg bg-[#07122a] border border-white/15 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">tin_no</label>
                  <input
                    type={showGovIds ? 'text' : 'password'}
                    autoComplete="off"
                    maxLength={64}
                    placeholder="000-000-000-000"
                    value={draft.operatorTinNo || ''}
                    onChange={(e) => setDraft({ ...draft, operatorTinNo: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg bg-[#07122a] border border-white/15 text-sm font-mono text-white placeholder:font-sans placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">sss_no</label>
                  <input
                    type={showGovIds ? 'text' : 'password'}
                    autoComplete="off"
                    maxLength={64}
                    placeholder="00-0000000-0"
                    value={draft.operatorSssNo || ''}
                    onChange={(e) => setDraft({ ...draft, operatorSssNo: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg bg-[#07122a] border border-white/15 text-sm font-mono text-white placeholder:font-sans placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">gsis_no</label>
                  <input
                    type={showGovIds ? 'text' : 'password'}
                    autoComplete="off"
                    maxLength={64}
                    placeholder="GSIS BP / CRN number"
                    value={draft.operatorGsisNo || ''}
                    onChange={(e) => setDraft({ ...draft, operatorGsisNo: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg bg-[#07122a] border border-white/15 text-sm font-mono text-white placeholder:font-sans placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">umid_no</label>
                  <input
                    type={showGovIds ? 'text' : 'password'}
                    autoComplete="off"
                    maxLength={64}
                    placeholder="0000-0000000-0"
                    value={draft.operatorUmidNo || ''}
                    onChange={(e) => setDraft({ ...draft, operatorUmidNo: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg bg-[#07122a] border border-white/15 text-sm font-mono text-white placeholder:font-sans placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">philhealth_no</label>
                  <input
                    type={showGovIds ? 'text' : 'password'}
                    autoComplete="off"
                    maxLength={64}
                    placeholder="00-000000000-0"
                    value={draft.operatorPhilHealthNo || ''}
                    onChange={(e) => setDraft({ ...draft, operatorPhilHealthNo: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg bg-[#07122a] border border-white/15 text-sm font-mono text-white placeholder:font-sans placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">pagibig_no</label>
                  <input
                    type={showGovIds ? 'text' : 'password'}
                    autoComplete="off"
                    maxLength={64}
                    placeholder="0000-0000-0000"
                    value={draft.operatorPagIbigNo || ''}
                    onChange={(e) => setDraft({ ...draft, operatorPagIbigNo: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg bg-[#07122a] border border-white/15 text-sm font-mono text-white placeholder:font-sans placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
                  />
                </div>
              </div>
            </div>

            <div className="flex justify-end pt-3 border-t border-white/[0.08]">
              <button
                type="submit"
                className="px-5 py-2 rounded-lg text-xs font-semibold bg-gradient-to-r from-blue-600 to-sky-500 text-white hover:brightness-110"
              >
                Save Account
              </button>
            </div>
          </form>

          <PersonalAccountsPanel />
        </div>
      )}
    </div>
  );
}
