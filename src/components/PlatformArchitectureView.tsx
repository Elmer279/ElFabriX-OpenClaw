import React, { useEffect, useState } from 'react';
import { ArrowRight, CheckCircle2, Layers, Settings2 } from 'lucide-react';
import type {
  ActivityEvent,
  AgentRecord,
  AgentTask,
  AppSettings,
  EvaluationMetric,
  ModelRoute,
  NavSection,
  ProjectApplication,
  ScheduledRun,
  TaskStatus,
  ToolPermission,
  WorkflowPipeline,
} from '../types';
import {
  ARCHITECTURE_BY_ID,
  PLATFORM_ARCHITECTURE_LAYERS,
} from '../data/architectureData';
import { MOBILE_APP_INTEGRATIONS } from '../data/mobileAppSpecData';
import { ApiExplorerView } from './ApiExplorerView';
import { GoogleWorkspaceView } from './GoogleWorkspaceView';
import { LiveActivityView } from './commandCenter/LiveActivityView';
import {
  AgentRegistryView,
  EvaluationsView,
  MemoryToolsView,
  ModelRoutingView,
  ProviderDiscoveryView,
  TaskQueueView,
  WorkflowsView,
} from './ModulesViews';
import {
  AgentTeamsPanel,
  ChannelsPanel,
  DiagnosticsUsagePanel,
  IntegrationsA2APanel,
  PluginsSkillsPanel,
  ReleaseReadinessPanel,
  SchedulesHooksPanel,
  SecurityGuardrailsPanel,
  SessionsContextPanel,
  StorageBackupsPanel,
} from './ArchitectureLayerPanels';

interface PlatformArchitectureViewProps {
  section: NavSection;
  settings: AppSettings;
  agents: AgentRecord[];
  applications: ProjectApplication[];
  tasks: AgentTask[];
  workflows: WorkflowPipeline[];
  routes: ModelRoute[];
  tools: ToolPermission[];
  activity: ActivityEvent[];
  evals: EvaluationMetric[];
  scheduledRuns: ScheduledRun[];
  onNavigate: (section: NavSection) => void;
  onOpenDeployAgent: () => void;
  onInspectAgent: (agent: AgentRecord) => void;
  onToggleAgentStatus: (id: string) => void;
  onRunAgentTest: (id: string) => void;
  onTriggerPipeline: (workflowId: string) => void;
  onOpenNewTask: () => void;
  onUpdateTaskStatus: (id: string, status: TaskStatus) => void;
  onDeleteTask: (id: string) => void;
  onUpdateRouteModel: (id: string, model: string) => void;
  onToggleFallback: (id: string) => void;
  onToggleRoleTool: (toolId: string, role: keyof ToolPermission['enabledRoles']) => void;
  onRefreshApi: () => Promise<void>;
  onExportSnapshot: () => void;
  onToast: (message: string) => void;
}

const STAGE_STYLE: Record<'Connected' | 'Active' | 'Configurable', string> = {
  Connected: 'text-emerald-300',
  Active: 'text-sky-300',
  Configurable: 'text-amber-300',
};

export function PlatformArchitectureView({
  section,
  settings,
  agents,
  applications,
  tasks,
  workflows,
  routes,
  tools,
  activity,
  evals,
  scheduledRuns,
  onNavigate,
  onOpenDeployAgent,
  onInspectAgent,
  onToggleAgentStatus,
  onRunAgentTest,
  onTriggerPipeline,
  onOpenNewTask,
  onUpdateTaskStatus,
  onDeleteTask,
  onUpdateRouteModel,
  onToggleFallback,
  onToggleRoleTool,
  onRefreshApi,
  onExportSnapshot,
  onToast,
}: PlatformArchitectureViewProps) {
  const layer =
    ARCHITECTURE_BY_ID.get(section) ?? PLATFORM_ARCHITECTURE_LAYERS[0];

  const [activeTab, setActiveTab] = useState<string>(layer.tabs[0]?.id ?? 'overview');
  const [taskWorkflowFilter, setTaskWorkflowFilter] = useState<string>('All');

  useEffect(() => {
    setActiveTab(layer.tabs[0]?.id ?? 'overview');
    setTaskWorkflowFilter('All');
  }, [layer.id, layer.tabs]);

  const connectedCount = layer.capabilities.filter((c) => c.stage === 'Connected').length;
  const activeCount = layer.capabilities.filter((c) => c.stage === 'Active').length;

  const liveMetricsByLayer: Partial<Record<NavSection, { label: string; value: string; subLabel: string; subValue: string }>> = {
    'arch-agent-core': {
      label: 'Live Agents',
      value: `${agents.length}`,
      subLabel: 'Active Sessions',
      subValue: `${tasks.filter((t) => ['Running', 'Queued', 'Retrying'].includes(t.status)).length}`,
    },
    'arch-agent-management': {
      label: 'Active Fleet',
      value: `${agents.filter((a) => a.status === 'Active').length} / ${agents.length}`,
      subLabel: 'Model Routes',
      subValue: `${routes.length}`,
    },
    'arch-skills-tools': {
      label: 'MCP Tools',
      value: `${tools.length}`,
      subLabel: 'Mobile SDK Plugins',
      subValue: `${MOBILE_APP_INTEGRATIONS.length}`,
    },
    'arch-integrations': {
      label: 'MCP Connectors',
      value: `${tools.length}`,
      subLabel: 'A2A Pipelines',
      subValue: `${workflows.length}`,
    },
    'arch-automation': {
      label: 'Workflows',
      value: `${workflows.length}`,
      subLabel: 'Tasks Tracked',
      subValue: `${tasks.length}`,
    },
    'arch-channels': {
      label: 'Active Channels',
      value: '3 / 6',
      subLabel: 'Dispatch Events',
      subValue: `${activity.length}`,
    },
    'arch-security': {
      label: 'Role Scopes',
      value: `${tools.length * 6}`,
      subLabel: 'Security Agents',
      subValue: `${agents.filter((a) => a.role === 'Security').length}`,
    },
    'arch-monitoring': {
      label: 'Eval Suites',
      value: `${evals.length}`,
      subLabel: 'Audit Events',
      subValue: `${activity.length}`,
    },
    'arch-storage': {
      label: 'Synced Records',
      value: `${agents.length + tasks.length + workflows.length + tools.length + applications.length}`,
      subLabel: 'Collections',
      subValue: '7',
    },
    'arch-development': {
      label: 'Builders',
      value: '3',
      subLabel: 'Release Pipelines',
      subValue: `${workflows.filter((w) => ['Mobile', 'Discovery', 'Engineering'].includes(w.category)).length}`,
    },
  };

  const metric = liveMetricsByLayer[layer.id] ?? {
    label: 'Live Agents',
    value: `${agents.length}`,
    subLabel: 'Live Pipelines',
    subValue: `${workflows.length}`,
  };

  const jumpToCapabilityTarget = (capTarget?: NavSection) => {
    if (!capTarget) return;
    if (layer.id === 'arch-agent-core') {
      if (capTarget === 'agents') return setActiveTab('agents');
      if (capTarget === 'routing') return setActiveTab('models');
      if (capTarget === 'tools') return setActiveTab('memory');
      if (capTarget === 'tasks') return setActiveTab('sessions');
    }
    if (layer.id === 'arch-agent-management') {
      if (capTarget === 'agents') return setActiveTab('agents');
      if (capTarget === 'routing') return setActiveTab('routing');
    }
    if (layer.id === 'arch-skills-tools' && capTarget === 'tools') {
      return setActiveTab('tools');
    }
    if (layer.id === 'arch-integrations') {
      if (capTarget === 'api') return setActiveTab('apis');
      if (capTarget === 'tools') return setActiveTab('mcp');
      if (capTarget === 'workflows') return setActiveTab('a2a');
    }
    if (layer.id === 'arch-automation') {
      if (capTarget === 'workflows') return setActiveTab('workflows');
      if (capTarget === 'tasks') return setActiveTab('tasks');
    }
    if (layer.id === 'arch-security' && capTarget === 'tools') {
      return setActiveTab('access');
    }
    if (layer.id === 'arch-monitoring') {
      if (capTarget === 'logs') return setActiveTab('logs');
      if (capTarget === 'evaluations') return setActiveTab('evals');
      if (capTarget === 'agents') return setActiveTab('diagnostics');
    }
    if (layer.id === 'arch-storage') {
      if (capTarget === 'tools') return setActiveTab('vector');
      if (capTarget === 'workspace') return setActiveTab('workspace');
    }
    if (layer.id === 'arch-development') {
      if (capTarget === 'evaluations') return setActiveTab('testing');
      if (capTarget === 'workflows') return setActiveTab('pipelines');
    }
    onNavigate(capTarget);
  };

  const renderTabBody = () => {
    if (activeTab === 'overview') {
      return (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
          {layer.capabilities.map((cap) => (
            <div
              key={cap.name}
              className="panel-surface rounded-2xl p-4 flex flex-col justify-between gap-3"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <div className="w-7 h-7 rounded-lg bg-sky-500/15 border border-sky-400/25 flex items-center justify-center text-sky-300 shrink-0">
                      {cap.stage === 'Connected' ? (
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      ) : cap.stage === 'Active' ? (
                        <Layers className="w-3.5 h-3.5" />
                      ) : (
                        <Settings2 className="w-3.5 h-3.5" />
                      )}
                    </div>
                    <h2 className="text-sm font-semibold text-white truncate">
                      {cap.name}
                    </h2>
                  </div>
                  <span className={`text-[11px] font-semibold shrink-0 ${STAGE_STYLE[cap.stage]}`}>
                    {cap.stage}
                  </span>
                </div>
                <p className="text-xs text-slate-300 leading-relaxed mt-2.5">
                  {cap.description}
                </p>
              </div>

              {cap.targetSection && cap.targetLabel ? (
                <div className="pt-2 border-t border-white/[0.07]">
                  <button
                    type="button"
                    onClick={() => jumpToCapabilityTarget(cap.targetSection)}
                    className="text-xs font-medium text-sky-300 hover:text-sky-200 inline-flex items-center gap-1"
                  >
                    {cap.targetLabel}
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              ) : (
                <div className="pt-2 border-t border-white/[0.07]">
                  <span className="text-[11px] text-slate-500">
                    Synchronized layer capability
                  </span>
                </div>
              )}
            </div>
          ))}
        </div>
      );
    }

    switch (layer.id) {
      case 'arch-agent-core':
        if (activeTab === 'agents') {
          return (
            <AgentRegistryView
              agents={agents}
              tasks={tasks}
              workflows={workflows}
              onOpenDeploy={onOpenDeployAgent}
              onInspect={onInspectAgent}
              onToggleStatus={onToggleAgentStatus}
              onRunTest={onRunAgentTest}
              onOpenWorkflows={() => onNavigate('arch-automation')}
              onOpenTasks={() => setActiveTab('sessions')}
            />
          );
        }
        if (activeTab === 'models') {
          return (
            <ModelRoutingView
              routes={routes}
              onUpdateRouteModel={onUpdateRouteModel}
              onToggleFallback={onToggleFallback}
            />
          );
        }
        if (activeTab === 'memory') {
          return (
            <MemoryToolsView
              tools={tools}
              onToggleRoleTool={onToggleRoleTool}
              onNavigateSection={onNavigate}
            />
          );
        }
        return (
          <SessionsContextPanel
            agents={agents}
            tasks={tasks}
            onInspectAgent={onInspectAgent}
          />
        );

      case 'arch-agent-management':
        if (activeTab === 'agents') {
          return (
            <AgentRegistryView
              agents={agents}
              tasks={tasks}
              workflows={workflows}
              onOpenDeploy={onOpenDeployAgent}
              onInspect={onInspectAgent}
              onToggleStatus={onToggleAgentStatus}
              onRunTest={onRunAgentTest}
              onOpenWorkflows={() => onNavigate('arch-automation')}
              onOpenTasks={() => onNavigate('arch-agent-core')}
            />
          );
        }
        if (activeTab === 'routing') {
          return (
            <ModelRoutingView
              routes={routes}
              onUpdateRouteModel={onUpdateRouteModel}
              onToggleFallback={onToggleFallback}
            />
          );
        }
        return (
          <AgentTeamsPanel
            agents={agents}
            applications={applications}
            workflows={workflows}
            onInspectAgent={onInspectAgent}
            onNavigate={onNavigate}
          />
        );

      case 'arch-skills-tools':
        if (activeTab === 'tools') {
          return (
            <MemoryToolsView
              tools={tools}
              onToggleRoleTool={onToggleRoleTool}
              onNavigateSection={onNavigate}
            />
          );
        }
        return (
          <PluginsSkillsPanel
            mode={activeTab === 'plugins' ? 'plugins' : 'skills'}
            tools={tools}
            onNavigate={onNavigate}
          />
        );

      case 'arch-integrations':
        if (activeTab === 'apis') {
          return <ApiExplorerView onMutationSuccess={onRefreshApi} />;
        }
        if (activeTab === 'providers') {
          return <ProviderDiscoveryView settings={settings} onRefresh={onRefreshApi} />;
        }
        return (
          <IntegrationsA2APanel
            mode={activeTab === 'mcp' ? 'mcp' : 'a2a'}
            tools={tools}
            workflows={workflows}
          />
        );

      case 'arch-automation':
        if (activeTab === 'workflows') {
          return (
            <WorkflowsView
              workflows={workflows}
              tasks={tasks}
              onTriggerPipeline={onTriggerPipeline}
              onOpenTasksForWorkflow={(workflowName) => {
                setTaskWorkflowFilter(workflowName);
                setActiveTab('tasks');
              }}
            />
          );
        }
        if (activeTab === 'tasks') {
          return (
            <TaskQueueView
              tasks={tasks}
              workflows={workflows}
              initialWorkflowFilter={taskWorkflowFilter}
              onOpenNewTask={onOpenNewTask}
              onUpdateStatus={onUpdateTaskStatus}
              onDeleteTask={onDeleteTask}
            />
          );
        }
        return (
          <SchedulesHooksPanel
            scheduledRuns={scheduledRuns}
            workflows={workflows}
            onTriggerPipeline={onTriggerPipeline}
          />
        );

      case 'arch-channels':
        if (activeTab === 'logs') {
          return (
            <LiveActivityView
              initialActivity={activity}
              agents={agents}
              onNavigate={onNavigate}
              onInspectAgent={onInspectAgent}
              onExportJson={onExportSnapshot}
            />
          );
        }
        return <ChannelsPanel tools={tools} activity={activity} onToast={onToast} />;

      case 'arch-security':
        if (activeTab === 'access') {
          return (
            <MemoryToolsView
              tools={tools}
              onToggleRoleTool={onToggleRoleTool}
              onNavigateSection={onNavigate}
            />
          );
        }
        return (
          <SecurityGuardrailsPanel
            agents={agents}
            tools={tools}
            onNavigate={onNavigate}
          />
        );

      case 'arch-monitoring':
        if (activeTab === 'logs') {
          return (
            <LiveActivityView
              initialActivity={activity}
              agents={agents}
              onNavigate={onNavigate}
              onInspectAgent={onInspectAgent}
              onExportJson={onExportSnapshot}
            />
          );
        }
        if (activeTab === 'evals') {
          return <EvaluationsView evals={evals} />;
        }
        return <DiagnosticsUsagePanel agents={agents} onRunTest={onRunAgentTest} />;

      case 'arch-storage':
        if (activeTab === 'vector') {
          return (
            <MemoryToolsView
              tools={tools}
              onToggleRoleTool={onToggleRoleTool}
              onNavigateSection={onNavigate}
            />
          );
        }
        if (activeTab === 'workspace') {
          return <GoogleWorkspaceView onToast={onToast} />;
        }
        return (
          <StorageBackupsPanel
            agents={agents}
            tasks={tasks}
            workflows={workflows}
            tools={tools}
            routes={routes}
            activity={activity}
            applications={applications}
            onExportSnapshot={onExportSnapshot}
            onNavigate={onNavigate}
          />
        );

      case 'arch-development':
        if (activeTab === 'testing') {
          return <EvaluationsView evals={evals} />;
        }
        if (activeTab === 'pipelines') {
          return (
            <WorkflowsView
              workflows={workflows}
              tasks={tasks}
              onTriggerPipeline={onTriggerPipeline}
              onOpenTasksForWorkflow={() => onNavigate('arch-automation')}
            />
          );
        }
        return (
          <ReleaseReadinessPanel
            workflows={workflows}
            agents={agents}
            onNavigate={onNavigate}
          />
        );

      default:
        return null;
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2.5">
            <span className="inline-flex items-center justify-center px-2 py-0.5 rounded-md bg-sky-500/15 border border-sky-400/30 text-[11px] font-mono font-semibold text-sky-300">
              {layer.number}
            </span>
            <h1 className="text-2xl font-bold tracking-tight text-white">
              {layer.title}
            </h1>
          </div>
          <p className="text-xs sm:text-sm text-sky-200/80 mt-1">
            {layer.subtitle}
          </p>
          <p className="text-xs text-slate-400 mt-1 max-w-3xl">
            {layer.summary}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {layer.quickLinks.map((link) => (
            <button
              key={link.label}
              type="button"
              onClick={() => onNavigate(link.section)}
              className="px-3.5 py-2 rounded-lg text-xs font-medium bg-[#0e1f44] border border-white/15 text-slate-200 hover:bg-white/10 inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              {link.label}
              <ArrowRight className="w-3.5 h-3.5 text-sky-300" />
            </button>
          ))}
        </div>
      </div>

      {/* Live Synchronized KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="kpi-blue rounded-2xl p-4">
          <p className="text-[11px] font-medium text-sky-200/80">Layer Modules</p>
          <p className="text-2xl font-bold text-white mt-1 tabular-nums">
            {layer.capabilities.length}
          </p>
        </div>
        <div className="kpi-emerald rounded-2xl p-4">
          <p className="text-[11px] font-medium text-emerald-200/80">Connected / Active</p>
          <p className="text-2xl font-bold text-white mt-1 tabular-nums">
            {connectedCount + activeCount}
          </p>
        </div>
        <div className="kpi-purple rounded-2xl p-4">
          <p className="text-[11px] font-medium text-violet-200/80">{metric.label}</p>
          <p className="text-2xl font-bold text-white mt-1 tabular-nums">
            {metric.value}
          </p>
        </div>
        <div className="kpi-amber rounded-2xl p-4">
          <p className="text-[11px] font-medium text-amber-200/80">{metric.subLabel}</p>
          <p className="text-2xl font-bold text-white mt-1 tabular-nums">
            {metric.subValue}
          </p>
        </div>
      </div>

      {/* Layer switcher bar */}
      <div className="panel-surface rounded-2xl p-3">
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {PLATFORM_ARCHITECTURE_LAYERS.map((item) => {
            const active = item.id === layer.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className={`px-3 py-1.5 rounded-lg text-[11.5px] font-medium whitespace-nowrap shrink-0 border transition-colors ${
                  active
                    ? 'bg-sky-500/20 border-sky-400/45 text-white'
                    : 'bg-[#07122a] border-white/10 text-slate-400 hover:text-slate-100 hover:bg-white/[0.04]'
                }`}
              >
                <span className="font-mono text-sky-300/90 mr-1.5">{item.number}</span>
                {item.title}
              </button>
            );
          })}
        </div>
      </div>

      {/* Interactive Layer Sub-Navigation Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-white/[0.08] pb-3">
        {layer.tabs.map((tab) => {
          const isCurrent = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors border ${
                isCurrent
                  ? 'bg-sky-500/20 border-sky-400/45 text-white'
                  : 'bg-[#07122a] border-white/10 text-slate-400 hover:text-slate-100 hover:bg-white/[0.04]'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Synchronized Interactive Tab Body */}
      <div>{renderTabBody()}</div>
    </div>
  );
}
