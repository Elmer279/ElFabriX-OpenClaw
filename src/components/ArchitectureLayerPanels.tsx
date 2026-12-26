import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  Download,
  Play,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Terminal,
  Zap,
} from 'lucide-react';
import type {
  ActivityEvent,
  AgentRecord,
  AgentTask,
  ModelRoute,
  NavSection,
  ProjectApplication,
  ScheduledRun,
  ToolPermission,
  WorkflowPipeline,
} from '../types';
import { MOBILE_APP_INTEGRATIONS } from '../data/mobileAppSpecData';
import { SINGLE_AGENT_INTEGRATIONS } from '../data/singleAgentSpecData';
import { downloadCsv } from '../utils/export';

const CHANNELS_STORAGE_KEY = 'elfabrix-arch-channels-v1';

interface ChannelConfig {
  id: string;
  name: string;
  kind: string;
  description: string;
  enabled: boolean;
  defaultTarget: string;
}

const DEFAULT_CHANNELS: ChannelConfig[] = [
  {
    id: 'gateway',
    name: 'OpenClaw Gateway',
    kind: 'Core Router',
    description: 'Primary message bus dispatching agent events, approvals, and tool notifications.',
    enabled: true,
    defaultTarget: 'mcp://gateway.elfabrix/dispatch',
  },
  {
    id: 'slack',
    name: 'Slack',
    kind: 'Active MCP',
    description: 'Structured incident threads, release briefs, and Gate #6 alerts via Slack Notify.',
    enabled: true,
    defaultTarget: 'mcp://slack.openclaw/post',
  },
  {
    id: 'webchat',
    name: 'WebChat',
    kind: 'Embedded UI',
    description: 'In-app interactive chat inside Mobile App Deployer and Store Review Agent.',
    enabled: true,
    defaultTarget: 'studio://app-application/chat',
  },
  {
    id: 'telegram',
    name: 'Telegram',
    kind: 'Optional Bot',
    description: 'Mobile alert forwarding for urgent escalations and release approvals.',
    enabled: false,
    defaultTarget: 'webhook://telegram.bot/notify',
  },
  {
    id: 'discord',
    name: 'Discord',
    kind: 'Optional Guild',
    description: 'Community and developer guild summaries posted to designated channels.',
    enabled: false,
    defaultTarget: 'webhook://discord.com/api/hooks',
  },
  {
    id: 'whatsapp',
    name: 'WhatsApp',
    kind: 'Optional Business',
    description: 'Operator status notifications delivered through WhatsApp Business API.',
    enabled: false,
    defaultTarget: 'webhook://whatsapp.business/send',
  },
];

function loadChannels(): ChannelConfig[] {
  try {
    const raw = localStorage.getItem(CHANNELS_STORAGE_KEY);
    if (!raw) return DEFAULT_CHANNELS;
    const saved = JSON.parse(raw) as Record<string, boolean>;
    return DEFAULT_CHANNELS.map((ch) => ({
      ...ch,
      enabled: typeof saved[ch.id] === 'boolean' ? saved[ch.id] : ch.enabled,
    }));
  } catch {
    return DEFAULT_CHANNELS;
  }
}

/* Layer 01: Sessions & Memory Scope Panel */
export function SessionsContextPanel({
  agents,
  tasks,
  onInspectAgent,
}: {
  agents: AgentRecord[];
  tasks: AgentTask[];
  onInspectAgent: (agent: AgentRecord) => void;
}) {
  const scopeGroups = useMemo(() => {
    const map: Record<'Global' | 'Workspace' | 'Session', AgentRecord[]> = {
      Global: [],
      Workspace: [],
      Session: [],
    };
    agents.forEach((a) => {
      map[a.memoryScope].push(a);
    });
    return map;
  }, [agents]);

  const activeTasks = useMemo(
    () => tasks.filter((t) => ['Running', 'Queued', 'Retrying'].includes(t.status)),
    [tasks]
  );

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
        {(['Global', 'Workspace', 'Session'] as const).map((scope) => (
          <div key={scope} className="panel-surface rounded-2xl p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-white">{scope} Memory</h3>
              <span className="text-xs font-mono text-sky-300">
                {scopeGroups[scope].length} agents
              </span>
            </div>
            <p className="text-xs text-slate-400">
              {scope === 'Global'
                ? 'Shared across all workflows, studios, and operational incidents.'
                : scope === 'Workspace'
                ? 'Scoped to active projects, briefs, and studio compliance checks.'
                : 'Ephemeral per-run execution context cleared after completion.'}
            </p>
            <div className="flex flex-wrap gap-1.5 pt-1">
              {scopeGroups[scope].map((a) => (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => onInspectAgent(a)}
                  className="px-2 py-1 rounded-md bg-[#07122a] border border-white/10 text-[11px] text-slate-200 hover:border-sky-400/40"
                >
                  {a.name}
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>

      <div className="panel-surface rounded-2xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-white/[0.08] flex items-center justify-between">
          <h3 className="text-sm font-semibold text-white">
            Active & Queued Context Sessions ({activeTasks.length})
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-white/[0.08] text-slate-400 font-medium">
                <th className="px-5 py-2.5">Session Task</th>
                <th className="px-4 py-2.5">Agent</th>
                <th className="px-4 py-2.5">Workflow</th>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-5 py-2.5 text-right">Started</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06]">
              {activeTasks.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-5 py-8 text-center text-slate-400">
                    No active or queued sessions right now.
                  </td>
                </tr>
              ) : (
                activeTasks.map((t) => (
                  <tr key={t.id} className="hover:bg-white/[0.03]">
                    <td className="px-5 py-2.5 font-medium text-white">{t.title}</td>
                    <td className="px-4 py-2.5 text-slate-200">{t.agentName}</td>
                    <td className="px-4 py-2.5 text-slate-300">{t.workflowName}</td>
                    <td className="px-4 py-2.5">
                      <span
                        className={`font-semibold ${
                          t.status === 'Running'
                            ? 'text-sky-300'
                            : t.status === 'Retrying'
                            ? 'text-amber-300'
                            : 'text-violet-300'
                        }`}
                      >
                        {t.status}
                      </span>
                    </td>
                    <td className="px-5 py-2.5 text-right text-slate-400">{t.createdAt}</td>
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

/* Layer 02: Sub-Agents & Agent Teams Panel */
export function AgentTeamsPanel({
  agents,
  applications,
  workflows,
  onInspectAgent,
  onNavigate,
}: {
  agents: AgentRecord[];
  applications: ProjectApplication[];
  workflows: WorkflowPipeline[];
  onInspectAgent: (agent: AgentRecord) => void;
  onNavigate: (section: NavSection) => void;
}) {
  const teams = useMemo(() => {
    const map = new Map<string, AgentRecord[]>();
    agents.forEach((a) => {
      const list = map.get(a.owner) ?? [];
      list.push(a);
      map.set(a.owner, list);
    });
    return Array.from(map.entries()).sort((a, b) => b[1].length - a[1].length);
  }, [agents]);

  const studioSubAgents = useMemo(
    () =>
      agents.filter(
        (a) =>
          a.id.startsWith('ag-scout-') ||
          a.id.startsWith('ag-store-') ||
          ['Agent Studio', 'Multi-Agent Studio', 'Mobile Studio'].includes(a.owner)
      ),
    [agents]
  );

  return (
    <div className="space-y-4">
      <div className="panel-surface rounded-2xl p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3.5">
          <div>
            <h3 className="text-sm font-semibold text-white">
              Dedicated Studio Sub-Agents ({studioSubAgents.length})
            </h3>
            <p className="text-xs text-slate-400">
              Specialized scouts and release agents synced with Agent Studio, Multi-Agent Studio, and Mobile Studio.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('app-application')}
            className="text-xs font-medium text-sky-300 hover:text-sky-200 inline-flex items-center gap-1"
          >
            Open App Studio <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
          {studioSubAgents.map((a) => (
            <button
              key={a.id}
              type="button"
              onClick={() => onInspectAgent(a)}
              className="text-left p-3.5 rounded-xl bg-[#07122a] border border-white/[0.08] hover:border-sky-400/40 transition-colors"
            >
              <p className="text-[10.5px] font-mono text-sky-300">{a.codename}</p>
              <p className="text-sm font-semibold text-white mt-0.5">{a.name}</p>
              <p className="text-[11px] text-slate-400 mt-0.5">
                {a.owner} · {a.model}
              </p>
              <p className="text-[11px] text-emerald-300 font-semibold mt-2">
                {a.status} · {a.successRate}% pass
              </p>
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
        {teams.map(([owner, members]) => {
          const teamWfCount = workflows.filter((wf) =>
            wf.steps.some((s) => members.some((m) => m.id === s.agentId))
          ).length;
          return (
            <div key={owner} className="panel-surface rounded-2xl p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-white">{owner}</h3>
                <span className="text-[11px] font-mono text-sky-300">
                  {members.length} agents · {teamWfCount} WF
                </span>
              </div>
              <div className="space-y-1.5">
                {members.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => onInspectAgent(m)}
                    className="w-full px-3 py-1.5 rounded-lg bg-[#07122a] border border-white/[0.07] hover:border-sky-400/35 flex items-center justify-between text-xs"
                  >
                    <span className="text-slate-100 font-medium">{m.name}</span>
                    <span className="text-[11px] text-slate-400">{m.role}</span>
                  </button>
                ))}
              </div>
            </div>
          );
        })}
      </div>

      <div className="panel-surface rounded-2xl p-4">
        <h3 className="text-sm font-semibold text-white mb-2.5">
          Assigned Multi-Agent Applications ({applications.length})
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {applications.map((app) => (
            <button
              key={app.id}
              type="button"
              onClick={() => onNavigate('applications')}
              className="text-left px-3.5 py-2.5 rounded-xl bg-[#07122a] border border-white/[0.08] hover:border-sky-400/40 flex items-center justify-between gap-2"
            >
              <div className="min-w-0">
                <p className="text-xs font-semibold text-white truncate">{app.name}</p>
                <p className="text-[11px] text-slate-400 truncate">
                  {app.assignedAgentIds.length} agents · {app.workflowName}
                </p>
              </div>
              <span className="text-[11px] font-mono text-emerald-300 shrink-0">
                {app.completionPct}%
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

/* Layer 03: Plugins & Mobile SDKs + Skills/ClawHub Panel */
export function PluginsSkillsPanel({
  mode,
  tools,
  onNavigate,
}: {
  mode: 'plugins' | 'skills';
  tools: ToolPermission[];
  onNavigate: (section: NavSection) => void;
}) {
  const [search, setSearch] = useState('');

  if (mode === 'plugins') {
    const q = search.trim().toLowerCase();
    const mobileList = MOBILE_APP_INTEGRATIONS.filter(
      (i) =>
        !q ||
        i.name.toLowerCase().includes(q) ||
        i.category.toLowerCase().includes(q) ||
        i.description.toLowerCase().includes(q)
    );
    return (
      <div className="space-y-3.5">
        <div className="panel-surface rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter mobile SDK plugins by name or category..."
            className="w-full sm:max-w-sm h-9 px-3 rounded-lg bg-[#07122a] border border-white/15 text-xs text-white placeholder:text-slate-400 focus:outline-none focus:border-sky-400"
          />
          <button
            type="button"
            onClick={() => onNavigate('app-application')}
            className="px-3.5 py-2 rounded-lg text-xs font-semibold bg-[#0e1f44] border border-white/15 text-slate-200 hover:bg-white/10 inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Smartphone className="w-3.5 h-3.5 text-sky-300" />
            Manage in App Studio ({MOBILE_APP_INTEGRATIONS.length})
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
          {mobileList.map((sdk) => (
            <div key={sdk.id} className="panel-surface rounded-2xl p-4 space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-xs font-semibold text-white">{sdk.name}</p>
                  <p className="text-[11px] text-sky-300/90 mt-0.5">{sdk.category}</p>
                </div>
                <span className="text-[11px] font-medium text-emerald-300 shrink-0">
                  {sdk.compatibility}
                </span>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">{sdk.description}</p>
              <p className="text-[11px] text-slate-400 font-mono truncate">
                {sdk.envKeys && sdk.envKeys.length > 0
                  ? `Env: ${sdk.envKeys.join(', ')}`
                  : 'Zero API keys required'}
              </p>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
        {SINGLE_AGENT_INTEGRATIONS.map((item) => (
          <div key={item.id} className="panel-surface rounded-2xl p-4 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-semibold text-white">{item.name}</h3>
              <span className="text-[11px] text-sky-300">{item.priority}</span>
            </div>
            <p className="text-[11px] text-slate-400">{item.category}</p>
            <p className="text-xs text-slate-300 leading-relaxed">{item.description}</p>
          </div>
        ))}
      </div>

      <div className="panel-surface rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-white">ClawHub & Live MCP Packs</h3>
          <p className="text-xs text-slate-400">
            {tools.length} active MCP tool connectors synchronized across all 6 agent roles.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('agent-application')}
          className="px-3.5 py-2 rounded-lg text-xs font-semibold bg-[#0e1f44] border border-white/15 text-slate-200 hover:bg-white/10 inline-flex items-center gap-1.5 whitespace-nowrap"
        >
          Open Agent Studio <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}

/* Layer 04: MCP Endpoints & A2A Handoff / CLI Panel */
export function IntegrationsA2APanel({
  mode,
  tools,
  workflows,
}: {
  mode: 'mcp' | 'a2a';
  tools: ToolPermission[];
  workflows: WorkflowPipeline[];
}) {
  if (mode === 'mcp') {
    return (
      <div className="panel-surface rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-white/[0.08] text-slate-400 font-medium">
                <th className="px-5 py-3">Connector</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3">MCP Endpoint</th>
                <th className="px-4 py-3 text-right">Enabled Roles</th>
                <th className="px-5 py-3 text-right">Daily Calls</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06]">
              {tools.map((tool) => {
                const enabledCount = Object.values(tool.enabledRoles).filter(Boolean).length;
                return (
                  <tr key={tool.id} className="hover:bg-white/[0.03]">
                    <td className="px-5 py-3 font-semibold text-white">{tool.name}</td>
                    <td className="px-4 py-3 text-sky-300">{tool.category}</td>
                    <td className="px-4 py-3 font-mono text-[11px] text-slate-300">
                      {tool.endpoint}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums text-slate-200">
                      {enabledCount} / 6
                    </td>
                    <td className="px-5 py-3 text-right tabular-nums text-white">
                      {tool.dailyCalls.toLocaleString()}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
        {workflows.map((wf) => (
          <div key={wf.id} className="panel-surface rounded-2xl p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-white">{wf.name}</h3>
              <span className="text-[11px] text-sky-300">{wf.category}</span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
              {wf.steps.map((step, idx) => (
                <React.Fragment key={step.id}>
                  <span className="px-2 py-1 rounded-md bg-[#07122a] border border-white/10 text-slate-200">
                    {step.agentName}
                  </span>
                  {idx < wf.steps.length - 1 && (
                    <ArrowRight className="w-3 h-3 text-slate-500 shrink-0" />
                  )}
                </React.Fragment>
              ))}
            </div>
          </div>
        ))}
      </div>

      <div className="panel-surface rounded-2xl p-4 space-y-2">
        <div className="flex items-center gap-2 text-xs font-semibold text-white">
          <Terminal className="w-4 h-4 text-sky-300" />
          CLI & Control Protocol Snippets
        </div>
        <pre className="p-3.5 rounded-xl bg-[#07122a] border border-white/[0.08] text-[11px] font-mono text-slate-200 overflow-x-auto">
{`curl -sS http://127.0.0.1:3000/api/health
curl -sS http://127.0.0.1:3000/api/agents
curl -sS http://127.0.0.1:3000/api/workflows
curl -sS -X POST http://127.0.0.1:3000/api/workflows/wf-mobile-release/run`}
        </pre>
      </div>
    </div>
  );
}

/* Layer 05: Cron Schedules, Heartbeat & Hooks Panel */
export function SchedulesHooksPanel({
  scheduledRuns,
  workflows,
  onTriggerPipeline,
}: {
  scheduledRuns: ScheduledRun[];
  workflows: WorkflowPipeline[];
  onTriggerPipeline: (workflowId: string) => void;
}) {
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
        {scheduledRuns.map((run) => (
          <div key={run.id} className="panel-surface rounded-2xl p-4 flex flex-col justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="w-11 h-11 rounded-xl bg-sky-500/15 border border-sky-400/25 flex flex-col items-center justify-center shrink-0">
                <span className="text-[10px] font-semibold text-sky-300 uppercase">
                  {run.month}
                </span>
                <span className="text-sm font-bold text-white leading-none">{run.day}</span>
              </div>
              <div>
                <h3 className="text-xs font-semibold text-white">{run.title}</h3>
                <p className="text-[11px] text-slate-400 mt-0.5">{run.detail}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onTriggerPipeline(run.workflowId)}
              className="w-full py-1.5 rounded-lg bg-[#0e1f44] border border-white/15 text-[11.5px] font-medium text-sky-200 hover:bg-white/10 inline-flex items-center justify-center gap-1.5"
            >
              <Play className="w-3 h-3" /> Run Linked Pipeline
            </button>
          </div>
        ))}
      </div>

      <div className="panel-surface rounded-2xl p-4 space-y-2.5">
        <div className="flex items-center gap-2 text-sm font-semibold text-white">
          <Clock className="w-4 h-4 text-sky-300" />
          Heartbeat & Release Gate Hooks
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {workflows.map((wf) => (
            <div
              key={wf.id}
              className="px-3.5 py-2.5 rounded-xl bg-[#07122a] border border-white/[0.08] flex items-center justify-between text-xs gap-2"
            >
              <div className="min-w-0">
                <p className="font-medium text-white truncate">{wf.name}</p>
                <p className="text-[11px] text-slate-400">{wf.schedule}</p>
              </div>
              <span className="text-[11px] font-mono text-emerald-300 shrink-0">
                {wf.passRate}%
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/* Layer 06: Channels & Communication Panel */
export function ChannelsPanel({
  tools,
  activity,
  onToast,
}: {
  tools: ToolPermission[];
  activity: ActivityEvent[];
  onToast: (message: string) => void;
}) {
  const [channels, setChannels] = useState<ChannelConfig[]>(() => loadChannels());

  const slackTool = tools.find((t) => t.name === 'Slack Notify');

  const toggleChannel = (id: string) => {
    setChannels((prev) => {
      const next = prev.map((ch) =>
        ch.id === id ? { ...ch, enabled: !ch.enabled } : ch
      );
      const map: Record<string, boolean> = {};
      next.forEach((c) => {
        map[c.id] = c.enabled;
      });
      localStorage.setItem(CHANNELS_STORAGE_KEY, JSON.stringify(map));
      const target = next.find((c) => c.id === id);
      if (target) {
        onToast(`${target.name} ${target.enabled ? 'enabled' : 'disabled'} in Gateway.`);
      }
      return next;
    });
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
        {channels.map((ch) => (
          <div key={ch.id} className="panel-surface rounded-2xl p-4 flex flex-col justify-between gap-3">
            <div>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-white">{ch.name}</h3>
                  <p className="text-[11px] text-sky-300/90">{ch.kind}</p>
                </div>
                <button
                  type="button"
                  onClick={() => toggleChannel(ch.id)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold border transition-colors ${
                    ch.enabled
                      ? 'bg-emerald-500/15 border-emerald-400/35 text-emerald-200'
                      : 'bg-[#07122a] border-white/15 text-slate-400 hover:text-white'
                  }`}
                >
                  {ch.enabled ? 'Enabled' : 'Disabled'}
                </button>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed mt-2">{ch.description}</p>
            </div>
            <div className="pt-2 border-t border-white/[0.07] flex items-center justify-between text-[11px] text-slate-400">
              <span className="font-mono truncate">{ch.defaultTarget}</span>
              {ch.id === 'slack' && slackTool && (
                <span className="text-sky-300 shrink-0 ml-2">
                  {slackTool.dailyCalls} calls/d
                </span>
              )}
            </div>
          </div>
        ))}
      </div>

      <div className="panel-surface rounded-2xl p-4">
        <h3 className="text-sm font-semibold text-white mb-2.5">
          Recent Dispatch Feed ({activity.length})
        </h3>
        <div className="space-y-2">
          {activity.slice(0, 6).map((ev) => (
            <div
              key={ev.id}
              className="px-3.5 py-2.5 rounded-xl bg-[#07122a] border border-white/[0.08] flex items-center justify-between gap-3 text-xs"
            >
              <div className="min-w-0">
                <p className="font-medium text-white truncate">{ev.title}</p>
                <p className="text-[11px] text-slate-400 truncate">
                  {ev.detail} · {ev.actor}
                </p>
              </div>
              <span className="text-[11px] text-slate-500 shrink-0">{ev.time}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/* Layer 07: Guardrails & Secrets Posture Panel */
export function SecurityGuardrailsPanel({
  agents,
  tools,
  onNavigate,
}: {
  agents: AgentRecord[];
  tools: ToolPermission[];
  onNavigate: (section: NavSection) => void;
}) {
  const securityAgents = agents.filter((a) => a.role === 'Security');
  const checks = [
    {
      title: 'Server-Side API Key Isolation',
      detail: 'Private LLM and integration credentials stay in server-side process.env; .env.example holds placeholder names only.',
      status: 'Enforced',
    },
    {
      title: 'Google Workspace OAuth Scope',
      detail: 'Client-side memory-only OAuth tokens passed to API routes via Bearer headers with zero server-side client secrets.',
      status: 'Enforced',
    },
    {
      title: 'Gate #6 Mobile Release Sign-Off',
      detail: 'Android & iOS production submissions remain locked behind Store Review Agent compliance audit and explicit Gate #6 confirmation.',
      status: 'Active',
    },
    {
      title: 'Role-Scoped MCP Tool Matrix',
      detail: `${tools.length} tool connectors gated individually across all 6 agent roles (Orchestrator, Engineering, Research, Operations, Security, Content).`,
      status: 'Active',
    },
  ];

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
        {checks.map((c) => (
          <div key={c.title} className="panel-surface rounded-2xl p-4 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-300 shrink-0" />
                <h3 className="text-sm font-semibold text-white">{c.title}</h3>
              </div>
              <span className="text-[11px] font-semibold text-emerald-300">{c.status}</span>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">{c.detail}</p>
          </div>
        ))}
      </div>

      <div className="panel-surface rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-white">
            Active Security Agents ({securityAgents.length})
          </h3>
          <p className="text-xs text-slate-400">
            {securityAgents.map((a) => `${a.name} (${a.model})`).join(' · ')}
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('app-application')}
          className="px-3.5 py-2 rounded-lg text-xs font-semibold bg-[#0e1f44] border border-white/15 text-slate-200 hover:bg-white/10 inline-flex items-center gap-1.5 whitespace-nowrap"
        >
          Open Store Review Agent <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}

/* Layer 08: Agent Diagnostics & Usage Panel */
export function DiagnosticsUsagePanel({
  agents,
  onRunTest,
}: {
  agents: AgentRecord[];
  onRunTest: (id: string) => void;
}) {
  return (
    <div className="space-y-4">
      <div className="panel-surface rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-white/[0.08] text-slate-400 font-medium">
                <th className="px-5 py-3">Agent</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Runs</th>
                <th className="px-4 py-3 text-right">Pass Rate</th>
                <th className="px-4 py-3 text-right">Latency</th>
                <th className="px-4 py-3 text-right">Concurrency</th>
                <th className="px-5 py-3 text-right">Diagnostic</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06]">
              {agents.map((a) => (
                <tr key={a.id} className="hover:bg-white/[0.03]">
                  <td className="px-5 py-2.5">
                    <div className="font-semibold text-white">{a.name}</div>
                    <div className="text-[11px] text-slate-400">{a.model}</div>
                  </td>
                  <td className="px-4 py-2.5 text-slate-200">{a.status}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums text-white">
                    {a.tasksCompleted.toLocaleString()}
                  </td>
                  <td className="px-4 py-2.5 text-right tabular-nums text-emerald-300">
                    {a.successRate}%
                  </td>
                  <td className="px-4 py-2.5 text-right tabular-nums text-slate-300">
                    {a.avgLatencySec}s
                  </td>
                  <td className="px-4 py-2.5 text-right tabular-nums text-slate-200">
                    {a.concurrency}
                  </td>
                  <td className="px-5 py-2.5 text-right">
                    <button
                      type="button"
                      onClick={() => onRunTest(a.id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-sky-400/30 bg-sky-500/10 text-[11px] text-sky-200 hover:bg-sky-500/20"
                    >
                      <Zap className="w-3 h-3" /> Test
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="panel-surface rounded-2xl p-4">
        <h3 className="text-xs font-semibold text-white">Token Costs Policy</h3>
        <p className="text-xs text-slate-400 mt-1">
          The dedicated Token Spend view has been removed from navigation per workspace preference. Usage volume, latency, and evaluation pass rates remain live across all 14 agents above.
        </p>
      </div>
    </div>
  );
}

/* Layer 09: Storage, Knowledge & Backups Panel */
export function StorageBackupsPanel({
  agents,
  tasks,
  workflows,
  tools,
  routes,
  activity,
  applications,
  onExportSnapshot,
  onNavigate,
}: {
  agents: AgentRecord[];
  tasks: AgentTask[];
  workflows: WorkflowPipeline[];
  tools: ToolPermission[];
  routes: ModelRoute[];
  activity: ActivityEvent[];
  applications: ProjectApplication[];
  onExportSnapshot: () => void;
  onNavigate: (section: NavSection) => void;
}) {
  const stores = [
    { name: 'Agents Registry', records: agents.length, source: '/api/agents' },
    { name: 'Workflow Pipelines', records: workflows.length, source: '/api/workflows' },
    { name: 'Task Queue', records: tasks.length, source: '/api/tasks' },
    { name: 'MCP Tools & Knowledge', records: tools.length, source: '/api/tools' },
    { name: 'Model Routes', records: routes.length, source: '/api/routes' },
    { name: 'Project Applications', records: applications.length, source: '/api/applications' },
    { name: 'Audit Activity Log', records: activity.length, source: '/api/activity' },
  ];

  return (
    <div className="space-y-4">
      <div className="panel-surface rounded-2xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-white/[0.08] flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-white">Live Data Store Inventory</h3>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() =>
                downloadCsv(
                  'elfabrix-storage-inventory.csv',
                  stores.map((s) => ({ Store: s.name, Records: s.records, Endpoint: s.source }))
                )
              }
              className="px-3 py-1.5 rounded-lg text-xs font-medium bg-[#0e1f44] border border-white/15 text-slate-200 hover:bg-white/10 inline-flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" /> CSV
            </button>
            <button
              type="button"
              onClick={onExportSnapshot}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-gradient-to-r from-blue-600 to-sky-500 text-white hover:brightness-110 inline-flex items-center gap-1.5"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Export JSON Snapshot
            </button>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-white/[0.08] text-slate-400 font-medium">
                <th className="px-5 py-2.5">Collection</th>
                <th className="px-4 py-2.5">Live API Endpoint</th>
                <th className="px-5 py-2.5 text-right">Records</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06]">
              {stores.map((s) => (
                <tr key={s.name} className="hover:bg-white/[0.03]">
                  <td className="px-5 py-2.5 font-medium text-white">{s.name}</td>
                  <td className="px-4 py-2.5 font-mono text-[11px] text-sky-300">{s.source}</td>
                  <td className="px-5 py-2.5 text-right tabular-nums text-white">{s.records}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="panel-surface rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-white">External Drive & Document Sync</h3>
          <p className="text-xs text-slate-400">
            Access Drive files, Docs, Sheets, and Calendar securely via Google Workspace OAuth.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('workspace')}
          className="px-3.5 py-2 rounded-lg text-xs font-semibold bg-[#0e1f44] border border-white/15 text-slate-200 hover:bg-white/10 inline-flex items-center gap-1.5 whitespace-nowrap"
        >
          Open Google Workspace <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}

/* Layer 10: Studio Builders & Release Readiness Panel */
export function ReleaseReadinessPanel({
  workflows,
  agents,
  onNavigate,
}: {
  workflows: WorkflowPipeline[];
  agents: AgentRecord[];
  onNavigate: (section: NavSection) => void;
}) {
  const builders: { title: string; subtitle: string; section: NavSection }[] = [
    {
      title: 'Multi-Agent Project Application',
      subtitle: 'Orchestrate crew pipelines, routing meshes, and multi-agent discovery scouts.',
      section: 'applications',
    },
    {
      title: 'Agent Project Application',
      subtitle: 'Author autonomous single agents with hybrid web discovery and live staging.',
      section: 'agent-application',
    },
    {
      title: 'App Project Application',
      subtitle: 'Ship Android & iOS apps with 21 native SDKs, Store Review Agent, and Gate #6 CI.',
      section: 'app-application',
    },
  ];

  const releasePipelines = workflows.filter((wf) =>
    ['Mobile', 'Discovery', 'Engineering'].includes(wf.category)
  );
  const mobileAgents = agents.filter((a) => a.owner === 'Mobile Studio');

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
        {builders.map((b) => (
          <div key={b.section} className="panel-surface rounded-2xl p-4 flex flex-col justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-white">{b.title}</h3>
              <p className="text-xs text-slate-300 leading-relaxed mt-1.5">{b.subtitle}</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate(b.section)}
              className="text-xs font-medium text-sky-300 hover:text-sky-200 inline-flex items-center gap-1"
            >
              Open Builder <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        ))}
      </div>

      <div className="panel-surface rounded-2xl p-4 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-white">
            Release Readiness & Gate #6 Agents
          </h3>
          <span className="text-[11px] font-semibold text-emerald-300 inline-flex items-center gap-1">
            <CheckCircle2 className="w-3.5 h-3.5" /> {mobileAgents.length} Mobile Agents Ready
          </span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {releasePipelines.map((wf) => (
            <div
              key={wf.id}
              className="px-3.5 py-2.5 rounded-xl bg-[#07122a] border border-white/[0.08] flex items-center justify-between gap-2 text-xs"
            >
              <div className="min-w-0">
                <p className="font-medium text-white truncate">{wf.name}</p>
                <p className="text-[11px] text-slate-400">
                  {wf.category} · {wf.steps.length} steps · {wf.runsCount} runs
                </p>
              </div>
              <span className="text-[11px] font-mono text-emerald-300 shrink-0">
                {wf.passRate}%
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
