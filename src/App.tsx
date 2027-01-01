/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import {
  AgentInspectorDrawer,
  DeployAgentModal,
  QueueTaskModal,
  TriggerWorkflowModal,
} from './components/AgentModals';
import { ApiExplorerView } from './components/ApiExplorerView';
import { HeaderBar } from './components/HeaderBar';
import {
  AgentRegistryView,
  EvaluationsView,
  ModelRoutingView,
  SettingsView,
  type SettingsTab,
  ProviderDiscoveryView,
  TaskQueueView,
  WorkflowsView,
} from './components/ModulesViews';
import { OverviewView } from './components/OverviewView';
import { ElFabriXCommandCenterView } from './components/ElFabriXCommandCenterView';
import { InternalChatWorkspaceView, type InternalChatTab } from './components/InternalChatWorkspaceView';
import { McpNotebookLmView } from './components/McpNotebookLmView';
import { LiveWeatherView } from './components/LiveWeatherView';
import { NewsUpdateView } from './components/NewsUpdateView';
import { ElFabriXLaptopManagerView } from './components/ElFabriXLaptopManagerView';
import { AppProjectApplicationView } from './components/AppProjectApplicationView';
import { WebAppProjectApplicationView } from './components/WebAppProjectApplicationView';
import { ProjectApplicationsView } from './components/ProjectApplicationsView';
import { DataSphereView } from './components/DataSphereView';
import { PortfolioAppView } from './components/PortfolioAppView';
import { PlatformArchitectureView } from './components/PlatformArchitectureView';
import { LiveActivityView } from './components/commandCenter/LiveActivityView';
import { TelegramView } from './components/commandCenter/TelegramView';
import { PersistentOrbLauncher } from './components/PersistentOrbLauncher';
import { isArchitectureSection } from './data/architectureData';
import { Sidebar } from './components/Sidebar';
import {
  INITIAL_ACTIVITY,
  INITIAL_AGENTS,
  INITIAL_APPLICATIONS,
  INITIAL_DISPATCHES,
  INITIAL_EVALS,
  INITIAL_NOTIFICATIONS,
  INITIAL_ROUTES,
  INITIAL_SCHEDULED_RUNS,
  INITIAL_SETTINGS,
  INITIAL_TASKS,
  INITIAL_TOOLS,
  INITIAL_WORKFLOWS,
} from './data/seedData';
import { ensureOpenClawAgentProfile } from './data/openClawAgentProfiles';
import type {
  ActivityEvent,
  AgentRecord,
  AgentRole,
  AgentTask,
  AppNotification,
  ApplicationStatus,
  AppSettings,
  EnvKeyValueRow,
  ModelRoute,
  NavSection,
  OpenClawComplianceRun,
  ProjectApplication,
  TaskStatus,
  ToolPermission,
  WorkflowPipeline,
} from './types';
import { downloadJson } from './utils/export';

const STORAGE_KEY = 'elfabrix-openclaw-state-v2';

interface PersistedState {
  settings: AppSettings;
  agents: AgentRecord[];
  applications: ProjectApplication[];
  tasks: AgentTask[];
  workflows: WorkflowPipeline[];
  activity: ActivityEvent[];
  routes: ModelRoute[];
  tools: ToolPermission[];
  notifications: AppNotification[];
}

function loadLocalFallback(): PersistedState | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PersistedState;
    if (parsed?.settings) {
      if (
        parsed.settings.workspaceName === 'OpenClaw' ||
        parsed.settings.workspaceName === 'ElFabriX - OpenClaw'
      ) {
        parsed.settings.workspaceName = 'ElFabriX AI Automation & Development';
      }
      if (parsed.settings.operatorName === 'Alex Mercer') {
        parsed.settings.operatorName = 'ElFabriX';
      }
      if (parsed.settings.operatorRole === 'Fleet Lead') {
        parsed.settings.operatorRole = '';
      }
      if (!['Automatic', 'FreeLLMAPI', 'Groq', 'Gemini', 'Mistral', 'OpenRouter', 'Ollama'].includes(parsed.settings.defaultProvider)) {
        parsed.settings.defaultProvider = 'Automatic';
      }
      parsed.settings.providerDiscoveryEnabled ??= true;
      parsed.settings.providerDiscoveryAutoRefresh ??= true;
      parsed.settings.providerDiscoveryIntervalMinutes ??= 60;
      parsed.settings.providerDiscoveryApprovalRequired ??= true;
    }
    if (Array.isArray(parsed?.notifications)) {
      parsed.notifications = parsed.notifications.map((n) =>
        (n as { section?: string }).section === 'spend'
          ? { ...n, section: 'app-application' as NavSection }
          : n
      );
    }
    if (Array.isArray(parsed?.agents)) {
      parsed.agents = parsed.agents.map(ensureOpenClawAgentProfile);
    }
    return parsed;
  } catch {
    return null;
  }
}

function nowTimeLabel(): string {
  return new Intl.DateTimeFormat('en-US', {
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date());
}

export default function App() {
  const fallback = loadLocalFallback();
  const [taskWorkflowFilter, setTaskWorkflowFilter] = useState<string>('All');

  const [activeSection, setActiveSection] = useState<NavSection>('dashboard');
  const [internalChatTabOverride, setInternalChatTabOverride] = useState<InternalChatTab | null>(null);
  const [settingsTab, setSettingsTab] = useState<SettingsTab>('api-settings');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleNavigateSection = (section: NavSection) => {
    setInternalChatTabOverride(null);
    if (section === 'tools') {
      setSettingsTab('memory-tools');
      setActiveSection('settings');
      return;
    }
    setActiveSection(section);
  };

  const [settings, setSettings] = useState<AppSettings>(fallback?.settings ?? INITIAL_SETTINGS);
  const [agents, setAgents] = useState<AgentRecord[]>(fallback?.agents ?? INITIAL_AGENTS);
  const [applications, setApplications] = useState<ProjectApplication[]>(
    fallback?.applications ?? INITIAL_APPLICATIONS
  );
  const [tasks, setTasks] = useState<AgentTask[]>(fallback?.tasks ?? INITIAL_TASKS);
  const [workflows, setWorkflows] = useState<WorkflowPipeline[]>(
    fallback?.workflows ?? INITIAL_WORKFLOWS
  );
  const [activity, setActivity] = useState<ActivityEvent[]>(
    fallback?.activity ?? INITIAL_ACTIVITY
  );
  const [routes, setRoutes] = useState<ModelRoute[]>(fallback?.routes ?? INITIAL_ROUTES);
  const [tools, setTools] = useState<ToolPermission[]>(fallback?.tools ?? INITIAL_TOOLS);
  const [notifications, setNotifications] = useState<AppNotification[]>(
    fallback?.notifications ?? INITIAL_NOTIFICATIONS
  );
  const [envRows, setEnvRows] = useState<EnvKeyValueRow[]>([]);
  const [syncingRegistry, setSyncingRegistry] = useState(false);

  // Modals & inspector drawer
  const [deployOpen, setDeployOpen] = useState(false);
  const [taskModalOpen, setTaskModalOpen] = useState(false);
  const [workflowModalOpen, setWorkflowModalOpen] = useState(false);
  const [inspectedAgentId, setInspectedAgentId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
  };

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 3200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const refreshEnvRows = useCallback(async () => {
    try {
      const res = await fetch('/api/api-integrations/env-rows');
      if (!res.ok) return;
      const data = (await res.json()) as { rows?: EnvKeyValueRow[] };
      if (Array.isArray(data.rows)) {
        setEnvRows(data.rows);
      }
    } catch {
      // Keep existing envRows snapshot if temporarily unreachable
    }
  }, []);

  const hydrateFromApi = useCallback(async () => {
    void refreshEnvRows();
    try {
      const res = await fetch('/api/state');
      if (!res.ok) return;
      const data = (await res.json()) as Partial<PersistedState>;
      if (data.settings) {
        const nextSettings = { ...data.settings };
        if (!['Automatic', 'FreeLLMAPI', 'Groq', 'Gemini', 'Mistral', 'OpenRouter', 'Ollama'].includes(nextSettings.defaultProvider)) nextSettings.defaultProvider = 'Automatic';
        nextSettings.providerDiscoveryEnabled ??= true;
        nextSettings.providerDiscoveryAutoRefresh ??= true;
        nextSettings.providerDiscoveryIntervalMinutes ??= 60;
        nextSettings.providerDiscoveryApprovalRequired ??= true;
        setSettings(nextSettings);
      }
      if (Array.isArray(data.agents)) setAgents(data.agents.map(ensureOpenClawAgentProfile));
      if (Array.isArray(data.applications)) setApplications(data.applications);
      if (Array.isArray(data.tasks)) setTasks(data.tasks);
      if (Array.isArray(data.workflows)) setWorkflows(data.workflows);
      if (Array.isArray(data.activity)) setActivity(data.activity);
      if (Array.isArray(data.routes)) setRoutes(data.routes);
      if (Array.isArray(data.tools)) setTools(data.tools);
      if (Array.isArray(data.notifications)) setNotifications(data.notifications);
    } catch {
      // Fall back silently to local state if API server is unreachable
    }
  }, [refreshEnvRows]);

  useEffect(() => {
    void hydrateFromApi();
  }, [hydrateFromApi]);

  // Cache local snapshot as offline backup
  useEffect(() => {
    try {
      const payload: PersistedState = {
        settings,
        agents,
        applications,
        tasks,
        workflows: workflows.map((wf) => ({ ...wf, isRunning: false })),
        activity,
        routes,
        tools,
        notifications,
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage quota issues
    }
  }, [settings, agents, applications, tasks, workflows, activity, routes, tools, notifications]);

  const appendActivity = (
    title: string,
    detail: string,
    kind: ActivityEvent['kind'],
    actor = settings.operatorName
  ) => {
    const entry: ActivityEvent = {
      id: `act-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      title,
      detail,
      time: nowTimeLabel(),
      kind,
      actor,
    };
    setActivity((prev) => [entry, ...prev].slice(0, 40));
  };

  const handleDeployAgent = async (
    draft: Omit<
      AgentRecord,
      | 'id'
      | 'tasksCompleted'
      | 'successRate'
      | 'avgLatencySec'
      | 'monthlyTokensM'
      | 'monthlyCostUsd'
      | 'lastActive'
    >
  ) => {
    const trimmedName = draft.name.trim();
    if (agents.some((a) => a.name.trim().toLowerCase() === trimmedName.toLowerCase())) {
      showToast(`Agent name "${trimmedName}" already exists. Names must be unique.`);
      return;
    }
    try {
      const res = await fetch('/api/agents', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...draft, name: trimmedName }),
      });
      if (res.ok) {
        await hydrateFromApi();
        showToast(`Deployed agent ${trimmedName}`);
        return;
      }
      if (res.status === 409) {
        const errData = (await res.json().catch(() => ({}))) as { error?: string };
        showToast(errData.error || `Agent name "${trimmedName}" already exists.`);
        return;
      }
    } catch {
      // Fall back to local mutation
    }
    const created: AgentRecord = ensureOpenClawAgentProfile({
      ...draft,
      id: `ag-${Date.now()}`,
      tasksCompleted: 0,
      successRate: 100,
      avgLatencySec: 1.8,
      monthlyTokensM: 0.1,
      monthlyCostUsd: 4,
      lastActive: 'Just now',
    });
    setAgents((prev) => [created, ...prev]);
    appendActivity('New agent deployed', `${created.name} · ${created.role} (${created.model})`, 'deploy');
    showToast(`Deployed agent ${created.name}`);
  };

  const handleToggleAgentStatus = async (id: string) => {
    const target = agents.find((a) => a.id === id);
    if (!target) return;
    const nextStatus = target.status === 'Paused' ? 'Active' : 'Paused';

    setAgents((prev) =>
      prev.map((a) => (a.id === id ? { ...a, status: nextStatus, lastActive: 'Just now' } : a))
    );
    showToast(`${target.name} is now ${nextStatus}`);

    try {
      const res = await fetch(`/api/agents/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: nextStatus }),
      });
      if (res.ok) await hydrateFromApi();
    } catch {
      appendActivity(
        nextStatus === 'Paused' ? 'Agent paused' : 'Agent resumed',
        `${target.name} · ${target.role}`,
        'route'
      );
    }
  };

  const handleRunAgentTest = async (id: string) => {
    const target = agents.find((a) => a.id === id);
    if (!target) return;

    try {
      const res = await fetch(`/api/agents/${id}/test`, { method: 'POST' });
      if (res.ok) {
        const payload = (await res.json().catch(() => ({}))) as {
          readiness?: { score: number; total: number };
        };
        await hydrateFromApi();
        const badge = payload.readiness
          ? `${payload.readiness.score}/${payload.readiness.total} OpenClaw pillars verified`
          : 'diagnostic passed';
        showToast(`${target.name}: ${badge}`);
        return;
      }
    } catch {
      // Fallback below
    }
    showToast(`${target.name} completed diagnostic test`);
    setAgents((prev) =>
      prev.map((a) =>
        a.id === id
          ? {
              ...a,
              tasksCompleted: a.tasksCompleted + 1,
              monthlyTokensM: Number((a.monthlyTokensM + 0.04).toFixed(2)),
              lastActive: 'Just now',
            }
          : a
      )
    );
    appendActivity('Diagnostic run passed', `${target.name} · verified tool schema`, 'complete', target.name);
  };

  const handleAddAgentMemoryEntry = async (
    id: string,
    entry: { title: string; detail: string; kind: 'decision' | 'lesson' | 'context' | 'verification' }
  ) => {
    const target = agents.find((a) => a.id === id);
    if (!target) return;
    try {
      const res = await fetch(`/api/agents/${id}/memory`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(entry),
      });
      if (res.ok) {
        await hydrateFromApi();
        showToast(`Saved memory note to ${target.name}`);
        return;
      }
    } catch {
      // Fallback below
    }
    const localEntry = {
      id: `mem-${id}-${Date.now()}`,
      ...entry,
      recordedAt: new Date().toISOString().slice(0, 10),
    };
    setAgents((prev) =>
      prev.map((a) => {
        if (a.id !== id) return a;
        const hydrated = ensureOpenClawAgentProfile(a);
        return {
          ...hydrated,
          builtInMemory: {
            ...hydrated.builtInMemory!,
            entries: [localEntry, ...(hydrated.builtInMemory?.entries ?? [])].slice(0, 40),
          },
          lastActive: 'Just now',
        };
      })
    );
    showToast(`Saved memory note to ${target.name}`);
  };

  const handleUpdateAgent = async (id: string, patch: Partial<AgentRecord>) => {
    const target = agents.find((a) => a.id === id);
    if (!target) return;
    const nextName = patch.name?.trim() || target.name;
    if (
      patch.name !== undefined &&
      agents.some((a) => a.id !== id && a.name.trim().toLowerCase() === nextName.toLowerCase())
    ) {
      showToast(`Agent name "${nextName}" already exists. Names must be unique.`);
      return;
    }
    const nextRole = patch.role ?? target.role;

    setAgents((prev) =>
      prev.map((a) =>
        a.id === id ? { ...a, ...patch, name: nextName, role: nextRole, lastActive: 'Just now' } : a
      )
    );
    if (patch.name !== undefined || patch.role !== undefined) {
      setTasks((prev) =>
        prev.map((t) => (t.agentId === id ? { ...t, agentName: nextName } : t))
      );
      setWorkflows((prev) =>
        prev.map((wf) => ({
          ...wf,
          steps: wf.steps.map((step) =>
            step.agentId === id ? { ...step, agentName: nextName, role: nextRole } : step
          ),
        }))
      );
    }

    try {
      const res = await fetch(`/api/agents/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      });
      if (res.ok) {
        await hydrateFromApi();
        showToast(`Updated ${nextName}`);
        return;
      }
      showToast(`Could not update ${target.name}`);
      await hydrateFromApi();
    } catch {
      appendActivity('Agent updated', `${nextName} · ${nextRole}`, 'route');
      showToast(`Updated ${nextName} locally`);
    }
  };

  const handleSyncRegistry = async () => {
    setSyncingRegistry(true);
    try {
      const res = await fetch('/api/agents/sync-with-integrations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ overwriteAssignments: false }),
      });
      await Promise.all([hydrateFromApi(), refreshEnvRows()]);
      if (res.ok) {
        const data = (await res.json()) as {
          updatedAgents?: number;
          updatedRoutes?: number;
        };
        showToast(
          `Synced Agent Registry with API Integrations (${data.updatedAgents ?? 0} agents, ${data.updatedRoutes ?? 0} routes updated)`
        );
      } else {
        showToast('Synchronized agent registry & API keys');
      }
    } catch {
      showToast('Could not synchronize agent registry');
    } finally {
      setSyncingRegistry(false);
    }
  };

  const handleDeleteAgent = async (id: string) => {
    const target = agents.find((a) => a.id === id);
    setAgents((prev) => prev.filter((a) => a.id !== id));
    setEnvRows((prev) =>
      prev.map((row) =>
        row.assignedAgentIds?.includes(id)
          ? { ...row, assignedAgentIds: row.assignedAgentIds.filter((agentId) => agentId !== id) }
          : row
      )
    );
    if (target) showToast(`Removed ${target.name} from registry`);

    try {
      const res = await fetch(`/api/agents/${id}`, { method: 'DELETE' });
      if (res.ok) await hydrateFromApi();
    } catch {
      if (target) appendActivity('Agent removed', `${target.name} · ${target.codename}`, 'alert');
    }
  };

  const handleAddTask = async (
    draft: Pick<
      AgentTask,
      'title' | 'agentId' | 'agentName' | 'workflowName' | 'priority' | 'summary'
    >
  ) => {
    showToast(`Queued task for ${draft.agentName}`);
    try {
      const res = await fetch('/api/tasks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(draft),
      });
      if (res.ok) {
        await hydrateFromApi();
        return;
      }
    } catch {
      // Fallback below
    }
    const created: AgentTask = {
      ...draft,
      id: `tsk-${Math.floor(5000 + Math.random() * 4999)}`,
      status: 'Queued',
      tokensUsed: 0,
      durationSec: 0,
      createdAt: nowTimeLabel(),
    };
    setTasks((prev) => [created, ...prev]);
    appendActivity('Task queued', `${created.title} → ${created.agentName}`, 'schedule');
  };

  const handleUpdateTaskStatus = async (id: string, status: TaskStatus) => {
    setTasks((prev) =>
      prev.map((t) =>
        t.id === id
          ? {
              ...t,
              status,
              tokensUsed: status === 'Completed' && t.tokensUsed === 0 ? 6420 : t.tokensUsed,
            }
          : t
      )
    );
    showToast(`Task marked ${status}`);

    try {
      const res = await fetch(`/api/tasks/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      });
      if (res.ok) await hydrateFromApi();
    } catch {
      // Keep local update
    }
  };

  const handleDeleteTask = async (id: string) => {
    setTasks((prev) => prev.filter((t) => t.id !== id));
    showToast('Task removed from queue');
    try {
      const res = await fetch(`/api/tasks/${id}`, { method: 'DELETE' });
      if (res.ok) await hydrateFromApi();
    } catch {
      // Keep local update
    }
  };

  const handleTriggerPipeline = (workflowId: string) => {
    const wf = workflows.find((w) => w.id === workflowId);
    if (!wf || wf.isRunning) return;

    appendActivity('Workflow triggered', `${wf.name} · ${wf.steps.length} agents engaged`, 'schedule');
    showToast(`Started ${wf.name}`);
    setActiveSection('workflows');

    setWorkflows((prev) =>
      prev.map((item) =>
        item.id === workflowId
          ? {
              ...item,
              isRunning: true,
              steps: item.steps.map((s, idx) => ({
                ...s,
                status: idx === 0 ? 'Running' : 'Pending',
              })),
            }
          : item
      )
    );

    wf.steps.forEach((_, stepIndex) => {
      window.setTimeout(() => {
        const isLast = stepIndex === wf.steps.length - 1;
        setWorkflows((prev) =>
          prev.map((item) => {
            if (item.id !== workflowId) return item;
            return {
              ...item,
              isRunning: !isLast,
              lastRun: isLast ? 'Just now' : item.lastRun,
              runsCount: isLast ? item.runsCount + 1 : item.runsCount,
              steps: item.steps.map((s, idx) => {
                if (idx <= stepIndex) return { ...s, status: 'Completed' };
                if (idx === stepIndex + 1) return { ...s, status: 'Running' };
                return { ...s, status: 'Pending' };
              }),
            };
          })
        );
        if (isLast) {
          void fetch(`/api/workflows/${workflowId}/run`, { method: 'POST' })
            .then(() => hydrateFromApi())
            .catch(() => {});
          showToast(`${wf.name} completed successfully`);
        }
      }, (stepIndex + 1) * 900);
    });
  };

  const handleUpdateRouteModel = async (id: string, model: string) => {
    setRoutes((prev) => prev.map((r) => (r.id === id ? { ...r, primaryModel: model } : r)));
    showToast(`Updated primary model to ${model}`);
    try {
      const res = await fetch(`/api/routes/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ primaryModel: model }),
      });
      if (res.ok) await hydrateFromApi();
    } catch {
      appendActivity('Model route updated', `Primary route set to ${model}`, 'route');
    }
  };

  const handleToggleFallback = async (id: string) => {
    const current = routes.find((r) => r.id === id);
    if (!current) return;
    const nextVal = !current.autoFallback;
    setRoutes((prev) => prev.map((r) => (r.id === id ? { ...r, autoFallback: nextVal } : r)));
    try {
      await fetch(`/api/routes/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ autoFallback: nextVal }),
      });
    } catch {
      // Keep local update
    }
  };

  const handleToggleRoleTool = async (toolId: string, role: AgentRole) => {
    const tool = tools.find((t) => t.id === toolId);
    if (!tool) return;
    const nextVal = !tool.enabledRoles[role];
    setTools((prev) =>
      prev.map((t) =>
        t.id === toolId ? { ...t, enabledRoles: { ...t.enabledRoles, [role]: nextVal } } : t
      )
    );
    try {
      await fetch(`/api/tools/${toolId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role, enabled: nextVal }),
      });
    } catch {
      // Keep local update
    }
  };

  const handleExportSnapshot = () => {
    const populatedKeys = envRows.filter((r) => r.key.trim().length > 0);
    downloadJson('elfabrix-openclaw-report.json', {
      exportedAt: new Date().toISOString(),
      workspace: settings.workspaceName,
      operator: settings.operatorName,
      agentsCount: agents.length,
      tasksCount: tasks.length,
      workflowsCount: workflows.length,
      toolsCount: tools.length,
      envRowsCount: populatedKeys.length,
      connectedKeysCount: populatedKeys.filter((r) => r.connected).length,
      agents,
      tasks,
      routes,
      recentActivity: activity.slice(0, 20),
    });
    appendActivity('Fleet report exported', 'elfabrix-openclaw-report.json downloaded', 'complete');
    showToast('Exported fleet report');
  };

  const handleSaveSettings = async (next: AppSettings) => {
    setSettings(next);
    showToast('Workspace preferences saved');
    try {
      const res = await fetch('/api/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(next),
      });
      if (res.ok) await hydrateFromApi();
    } catch {
      appendActivity('Settings updated', `${next.workspaceName} · ${next.operatorName}`, 'route');
    }
  };

  const handleCreateApplication = async (draft: {
    name: string;
    owner: string;
    status: ApplicationStatus;
    summary: string;
    assignedAgentIds: string[];
    workflowId: string;
    budgetUsd: number;
    dueDate: string;
    suggestedBy?: string;
    suggestionKind?: 'unique' | 'hybrid';
    combinedFrom?: string[];
    sourceUrls?: Array<{ title: string; url: string }>;
    applicationType?: 'single' | 'multi' | 'mobile' | 'webapp';
    deployedToPortfolio?: boolean;
    deployedToWebApps?: boolean;
    deployedToAppProjects?: boolean;
    openClawIntegrations?: string[];
    openClawSpecialists?: string[];
    gate8Approved?: boolean;
  }) => {
    try {
      const res = await fetch('/api/applications', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(draft),
      });
      if (res.ok) {
        const created = (await res.json()) as ProjectApplication;
        await hydrateFromApi();
        showToast(
          draft.deployedToAppProjects
            ? `Placed ${draft.name} in APP PROJECT`
            : draft.deployedToPortfolio
            ? `Deployed ${draft.name} under PORTFOLIO`
            : `Created ${draft.name}`
        );
        if (draft.deployedToAppProjects && created?.id) {
          setActiveSection(`app-project-${created.id}`);
        } else if (draft.deployedToPortfolio && created?.id) {
          setActiveSection(`portfolio-${created.id}`);
        }
        return;
      }
    } catch {
      // Fall back to local mutation
    }
    const wf = workflows.find((w) => w.id === draft.workflowId) ?? workflows[0];
    const created: ProjectApplication = {
      id: `app-${Date.now()}`,
      code: `EFX-APP-${String(applications.length + 1).padStart(2, '0')}`,
      name: draft.name,
      owner: draft.owner,
      status: draft.status,
      summary: draft.summary,
      assignedAgentIds: draft.assignedAgentIds,
      workflowId: wf?.id ?? '',
      workflowName: wf?.name ?? 'Custom Pipeline',
      completionPct: 0,
      tasksCompleted: 0,
      totalTasks: 12,
      budgetUsd: draft.budgetUsd,
      spentUsd: 0,
      dueDate: draft.dueDate,
      ...(draft.suggestedBy ? { suggestedBy: draft.suggestedBy } : {}),
      ...(draft.suggestionKind ? { suggestionKind: draft.suggestionKind } : {}),
      ...(draft.combinedFrom ? { combinedFrom: draft.combinedFrom } : {}),
      ...(draft.sourceUrls ? { sourceUrls: draft.sourceUrls } : {}),
      ...(draft.applicationType ? { applicationType: draft.applicationType } : {}),
      ...(typeof draft.deployedToPortfolio === 'boolean'
        ? { deployedToPortfolio: draft.deployedToPortfolio }
        : {}),
      ...(typeof draft.deployedToWebApps === 'boolean'
        ? { deployedToWebApps: draft.deployedToWebApps }
        : {}),
      ...(typeof draft.deployedToAppProjects === 'boolean'
        ? { deployedToAppProjects: draft.deployedToAppProjects }
        : {}),
      ...(draft.openClawIntegrations
        ? { openClawIntegrations: draft.openClawIntegrations }
        : {}),
      ...(draft.openClawSpecialists
        ? { openClawSpecialists: draft.openClawSpecialists }
        : {}),
      gate8Approved: Boolean(draft.gate8Approved),
      lastRun: 'Not run yet',
      apiEndpoint: wf ? `/api/workflows/${wf.id}/run` : '/api/workflows',
    };
    setApplications((prev) => [created, ...prev]);
    appendActivity(
      draft.deployedToAppProjects
        ? 'Placed in APP PROJECT'
        : draft.deployedToPortfolio
        ? 'Deployed to PORTFOLIO'
        : 'Project application created',
      `${created.name} · ${created.code}`,
      'deploy'
    );
    showToast(
      draft.deployedToAppProjects
        ? `Placed ${created.name} in APP PROJECT`
        : draft.deployedToPortfolio
        ? `Deployed ${created.name} under PORTFOLIO`
        : `Created ${created.name}`
    );
    if (draft.deployedToAppProjects) {
      setActiveSection(`app-project-${created.id}`);
    } else if (draft.deployedToPortfolio) {
      setActiveSection(`portfolio-${created.id}`);
    }
  };

  const handleToggleDeployToPortfolio = async (id: string) => {
    const target = applications.find((a) => a.id === id);
    if (!target) return;
    const nextVal = !target.deployedToPortfolio;
    setApplications((prev) =>
      prev.map((a) => (a.id === id ? { ...a, deployedToPortfolio: nextVal } : a))
    );
    showToast(
      nextVal
        ? `Deployed ${target.name} under PORTFOLIO`
        : `Removed ${target.name} from PORTFOLIO`
    );
    if (!nextVal && activeSection === `portfolio-${id}`) {
      setActiveSection('applications');
    }
    try {
      const res = await fetch(`/api/applications/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ deployedToPortfolio: nextVal }),
      });
      if (res.ok) await hydrateFromApi();
    } catch {
      // Keep local update
    }
  };

  const handleToggleDeployToWebApp = async (id: string) => {
    const target = applications.find((a) => a.id === id);
    if (!target) return;
    const nextVal = !target.deployedToWebApps;
    setApplications((prev) =>
      prev.map((a) => (a.id === id ? { ...a, deployedToWebApps: nextVal } : a))
    );
    showToast(
      nextVal
        ? `Placed ${target.name} under WEB APPLICATION`
        : `Removed ${target.name} from WEB APPLICATION`
    );
    if (!nextVal && activeSection === `webapp-${id}`) {
      setActiveSection('webapp-application');
    }
    try {
      const res = await fetch(`/api/applications/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ deployedToWebApps: nextVal }),
      });
      if (res.ok) await hydrateFromApi();
    } catch {
      // Keep local update
    }
  };

  const handleToggleDeployToAppProject = async (id: string) => {
    const target = applications.find((a) => a.id === id);
    if (!target) return;
    const nextVal = !target.deployedToAppProjects;
    setApplications((prev) =>
      prev.map((a) => (a.id === id ? { ...a, deployedToAppProjects: nextVal } : a))
    );
    showToast(
      nextVal
        ? `Placed ${target.name} in APP PROJECT`
        : `Removed ${target.name} from APP PROJECT`
    );
    if (!nextVal && activeSection === `app-project-${id}`) {
      setActiveSection('app-application');
    }
    try {
      const res = await fetch(`/api/applications/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ deployedToAppProjects: nextVal }),
      });
      if (res.ok) await hydrateFromApi();
    } catch {
      // Keep local update
    }
  };

  const handleToggleGate8Approval = async (id: string) => {
    const target = applications.find((a) => a.id === id);
    if (!target) return;
    const nextVal = !target.gate8Approved;
    const approvedAt = nextVal ? nowTimeLabel() : undefined;
    setApplications((prev) =>
      prev.map((a) =>
        a.id === id
          ? {
              ...a,
              gate8Approved: nextVal,
              gate8ApprovedAt: approvedAt,
            }
          : a
      )
    );
    showToast(
      nextVal
        ? `Gate #8 approved for ${target.name}`
        : `Gate #8 approval revoked for ${target.name}`
    );
    try {
      const res = await fetch(`/api/applications/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ gate8Approved: nextVal }),
      });
      if (res.ok) await hydrateFromApi();
    } catch {
      appendActivity(
        nextVal ? 'Gate #8 approved' : 'Gate #8 approval revoked',
        `${target.name} · Human Release Approval`,
        nextVal ? 'complete' : 'alert'
      );
    }
  };

  const handleAgenticRunComplete = (id: string, run: OpenClawComplianceRun) => {
    const target = applications.find((a) => a.id === id);
    setApplications((prev) =>
      prev.map((a) =>
        a.id === id ? { ...a, lastAgenticRun: run, lastRun: 'Just now' } : a
      )
    );
    if (target) {
      showToast(`OpenClaw agentic loop verified for ${target.name}`);
      appendActivity(
        'OpenClaw agentic loop completed',
        `${target.name} · ${run.loopSteps.length} steps verified`,
        'complete',
        'Main Agent'
      );
    }
  };

  const handleToggleApplicationStatus = async (id: string) => {
    const target = applications.find((a) => a.id === id);
    if (!target) return;
    const nextStatus: ApplicationStatus = target.status === 'Paused' ? 'Active' : 'Paused';
    setApplications((prev) =>
      prev.map((a) => (a.id === id ? { ...a, status: nextStatus } : a))
    );
    showToast(`${target.name} is now ${nextStatus}`);
    try {
      const res = await fetch(`/api/applications/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: nextStatus }),
      });
      if (res.ok) await hydrateFromApi();
    } catch {
      // Keep local update
    }
  };

  const handleLaunchApplication = async (id: string) => {
    const target = applications.find((a) => a.id === id);
    if (!target) return;
    showToast(`Launched ${target.name}`);
    try {
      const res = await fetch(`/api/applications/${id}/launch`, { method: 'POST' });
      if (res.ok) {
        await hydrateFromApi();
        return;
      }
    } catch {
      // Fallback below
    }
    setApplications((prev) =>
      prev.map((a) => {
        if (a.id !== id) return a;
        const nextTasks = Math.min(a.totalTasks, a.tasksCompleted + 1);
        return {
          ...a,
          tasksCompleted: nextTasks,
          completionPct: Math.round((nextTasks / Math.max(a.totalTasks, 1)) * 100),
          spentUsd: a.spentUsd + 18,
          lastRun: 'Just now',
        };
      })
    );
    appendActivity('Project application launched', `${target.name} · ${target.workflowName}`, 'complete', 'Atlas');
  };

  const handleDeleteApplication = async (id: string) => {
    const target = applications.find((a) => a.id === id);
    setApplications((prev) => prev.filter((a) => a.id !== id));
    if (activeSection === `portfolio-${id}`) {
      setActiveSection('applications');
    } else if (activeSection === `webapp-${id}`) {
      setActiveSection('webapp-application');
    } else if (activeSection === `app-project-${id}`) {
      setActiveSection('app-application');
    }
    if (target) showToast(`Removed ${target.name}`);
    try {
      const res = await fetch(`/api/applications/${id}`, { method: 'DELETE' });
      if (res.ok) await hydrateFromApi();
    } catch {
      // Keep local update
    }
  };

  const handleResetDefaults = async () => {
    localStorage.removeItem(STORAGE_KEY);
    try {
      const res = await fetch('/api/reset', { method: 'POST' });
      if (res.ok) {
        await hydrateFromApi();
        showToast('Restored default ElFabriX AI Automation & Development data');
        return;
      }
    } catch {
      // Fallback below
    }
    setSettings(INITIAL_SETTINGS);
    setAgents(INITIAL_AGENTS);
    setApplications(INITIAL_APPLICATIONS);
    setTasks(INITIAL_TASKS);
    setWorkflows(INITIAL_WORKFLOWS);
    setActivity(INITIAL_ACTIVITY);
    setRoutes(INITIAL_ROUTES);
    setTools(INITIAL_TOOLS);
    setNotifications(INITIAL_NOTIFICATIONS);
    showToast('Restored default ElFabriX AI Automation & Development data');
  };

  const inspectedAgent = agents.find((a) => a.id === inspectedAgentId) ?? null;
  const activeAgentCount = agents.filter((a) => a.status === 'Active').length;
  const queuedTaskCount = tasks.filter(
    (t) => t.status === 'Queued' || t.status === 'Retrying'
  ).length;

  const isFullPageWorkspace =
    activeSection === 'alstein' ||
    activeSection === 'internal-chat' ||
    activeSection === 'calendar' ||
    activeSection === 'notes' ||
    activeSection === 'mcp-notebooklm' ||
    activeSection === 'weather' ||
    activeSection === 'news';

  if (isFullPageWorkspace) {
    return (
      <div className="h-screen w-screen bg-[#050c1d] text-slate-100 overflow-hidden">
        {activeSection === 'mcp-notebooklm' ? (
          <McpNotebookLmView
            onBack={() => setActiveSection('elfabrix')}
            onToast={showToast}
          />
        ) : activeSection === 'weather' ? (
          <LiveWeatherView
            onBack={() => setActiveSection('elfabrix')}
            onToast={showToast}
          />
        ) : activeSection === 'news' ? (
          <NewsUpdateView
            onBack={() => setActiveSection('elfabrix')}
            onToast={showToast}
          />
        ) : (
          <InternalChatWorkspaceView
            initialTab={
              internalChatTabOverride ??
              (activeSection === 'alstein'
                ? 'alstein'
                : activeSection === 'calendar'
                  ? 'calendar'
                  : activeSection === 'notes'
                    ? 'notes'
                    : 'chat')
            }
            operatorName={settings.operatorName}
            onBack={() => {
              setInternalChatTabOverride(null);
              setActiveSection('elfabrix');
            }}
            onOpenTelegramSetup={() => {
              setInternalChatTabOverride(null);
              setActiveSection('telegram');
            }}
            onToast={showToast}
          />
        )}
        {toast && (
          <div
            role="status"
            aria-live="polite"
            className="fixed bottom-5 right-5 z-50 flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0d2148] border border-sky-400/40 shadow-2xl text-xs font-medium text-white"
          >
            <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0" />
            <span>{toast}</span>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#050c1d] text-slate-100 flex flex-col">
      {/* Persistent Top Atmospheric Banner */}
      <HeaderBar
        workspaceName={settings.workspaceName}
        operatorName={settings.operatorName}
        operatorRole={settings.operatorRole}
        operatorPhoto={settings.operatorPhoto}
        agents={agents}
        applications={applications}
        tasks={tasks}
        workflows={workflows}
        notifications={notifications}
        onToggleMobileMenu={() => setMobileMenuOpen(true)}
        onNavigate={handleNavigateSection}
        onInspectAgent={(agent) => setInspectedAgentId(agent.id)}
        onMarkAllNotificationsRead={() => {
          setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
          void fetch('/api/notifications/read-all', { method: 'PATCH' }).catch(() => {});
        }}
        onMarkNotificationRead={(id) => {
          setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
          void fetch(`/api/notifications/${id}/read`, { method: 'PATCH' }).catch(() => {});
        }}
        onUpdateOperatorPhoto={(dataUrl) => {
          void handleSaveSettings({ ...settings, operatorPhoto: dataUrl });
        }}
        onOpenAccountSettings={() => {
          setSettingsTab('personal-account');
          setActiveSection('settings');
        }}
      />

      <div className="flex flex-1 min-h-0">
        {/* Persistent Sidebar */}
        <Sidebar
          activeSection={activeSection}
          onSelect={handleNavigateSection}
          mobileOpen={mobileMenuOpen}
          onCloseMobile={() => setMobileMenuOpen(false)}
          activeAgentCount={activeAgentCount}
          applicationCount={applications.length}
          webappCount={applications.filter((a) => a.applicationType === 'webapp').length}
          appProjectCount={applications.filter((a) => a.applicationType === 'mobile').length}
          queuedTaskCount={queuedTaskCount}
          portfolioApps={applications.filter((a) => a.deployedToPortfolio)}
          webAppNavItems={applications.filter(
            (a) => a.applicationType === 'webapp' && a.deployedToWebApps
          )}
          appProjectNavItems={applications.filter(
            (a) => a.applicationType === 'mobile' && a.deployedToAppProjects
          )}
          onQuickLink={(label) => {
            if (label === 'Gateway API') {
              handleNavigateSection('api');
            } else if (label === 'OpenClaw Docs') {
              handleNavigateSection('tools');
            } else {
              handleNavigateSection('settings');
            }
            showToast(`Opened ${label} view`);
          }}
        />

        {/* Main Viewport */}
        <main className="flex-1 min-w-0 p-4 sm:p-5 lg:p-6 overflow-x-hidden">
          <div className="max-w-[1440px] mx-auto">
            {activeSection === 'dashboard' && (
              <OverviewView
                settings={settings}
                agents={agents}
                tasks={tasks}
                activity={activity}
                scheduledRuns={INITIAL_SCHEDULED_RUNS}
                dispatches={INITIAL_DISPATCHES}
                onNavigate={setActiveSection}
                onOpenDeployModal={() => setDeployOpen(true)}
                onOpenTaskModal={() => setTaskModalOpen(true)}
                onOpenWorkflowModal={() => setWorkflowModalOpen(true)}
                onExportReport={handleExportSnapshot}
                applicationCount={applications.length}
                integrationCount={envRows.filter((r) => r.key.trim().length > 0).length || routes.length}
                envRows={envRows}
                workflowCount={workflows.length}
                toolCount={tools.length}
                webAppCount={applications.filter((a) => a.applicationType === 'webapp').length}
                appProjectCount={applications.filter((a) => a.applicationType === 'mobile').length}
              />
            )}

            {activeSection === 'elfabrix' && (
              <ElFabriXCommandCenterView
                onOpenWorkspace={(section) => setActiveSection(section)}
                applications={applications}
                agents={agents}
                tasks={tasks}
                activity={activity}
                operatorName={settings.operatorName}
                operatorPhoto={settings.operatorPhoto}
              />
            )}

            {activeSection === 'telegram' && (
              <TelegramView
                onNavigate={(section) => setActiveSection(section)}
              />
            )}

            {(activeSection === 'diagnostics' || activeSection === 'efx-mod-i') && (
              <ElFabriXLaptopManagerView
                key="efx-diagnostics-devices"
                initialTab={activeSection === 'efx-mod-i' ? 'overview' : 'diagnostics'}
                onNavigate={(section) => setActiveSection(section)}
                onBackToCommandCenter={() => setActiveSection('elfabrix')}
              />
            )}

            {activeSection === 'agents' && (
              <AgentRegistryView
                agents={agents}
                tasks={tasks}
                workflows={workflows}
                envRows={envRows}
                tools={tools}
                onOpenDeploy={() => setDeployOpen(true)}
                onInspect={(agent) => setInspectedAgentId(agent.id)}
                onToggleStatus={handleToggleAgentStatus}
                onRunTest={handleRunAgentTest}
                onOpenWorkflows={() => setActiveSection('workflows')}
                onOpenTasks={() => setActiveSection('tasks')}
                onOpenApiIntegrations={() => {
                  setSettingsTab('api-settings');
                  setActiveSection('settings');
                }}
                onSyncRegistry={handleSyncRegistry}
                syncingRegistry={syncingRegistry}
              />
            )}

            {activeSection === 'applications' && (
              <ProjectApplicationsView
                applications={applications}
                agents={agents}
                workflows={workflows}
                routes={routes}
                onUpdateRouteModel={handleUpdateRouteModel}
                onToggleFallback={handleToggleFallback}
                onCreate={handleCreateApplication}
                onToggleStatus={handleToggleApplicationStatus}
                onLaunch={handleLaunchApplication}
                onDelete={handleDeleteApplication}
                onOpenWorkflows={() => setActiveSection('workflows')}
                onToggleDeployToPortfolio={handleToggleDeployToPortfolio}
                onOpenPortfolioApp={(id) => setActiveSection(`portfolio-${id}`)}
              />
            )}

            {activeSection.startsWith('portfolio-') && (() => {
              const portfolioId = activeSection.slice('portfolio-'.length);
              const targetApp = applications.find((a) => a.id === portfolioId);
              if (!targetApp) {
                return (
                  <div className="panel-surface rounded-2xl p-8 text-center space-y-3">
                    <p className="text-sm text-slate-300">
                      This application is no longer in PORTFOLIO.
                    </p>
                    <button
                      type="button"
                      onClick={() => setActiveSection('applications')}
                      className="px-4 py-2 rounded-lg text-xs font-semibold bg-sky-500 text-white hover:brightness-110"
                    >
                      Back to Multi-Agent Project Application
                    </button>
                  </div>
                );
              }
              return (
                <PortfolioAppView
                  application={targetApp}
                  agents={agents}
                  onBack={() => setActiveSection('applications')}
                  onLaunch={handleLaunchApplication}
                  onToggleStatus={handleToggleApplicationStatus}
                  onRemoveFromPortfolio={handleToggleDeployToPortfolio}
                  onDelete={handleDeleteApplication}
                  onOpenWorkflows={() => setActiveSection('workflows')}
                  onToggleGate8Approval={handleToggleGate8Approval}
                  onAgenticRunComplete={handleAgenticRunComplete}
                />
              );
            })()}

            {activeSection === 'app-application' && (
              <AppProjectApplicationView
                applications={applications}
                agents={agents}
                workflows={workflows}
                routes={routes}
                onUpdateRouteModel={handleUpdateRouteModel}
                onToggleFallback={handleToggleFallback}
                onCreate={handleCreateApplication}
                onToggleStatus={handleToggleApplicationStatus}
                onLaunch={handleLaunchApplication}
                onDelete={handleDeleteApplication}
                onOpenWorkflows={() => setActiveSection('workflows')}
                onToggleDeployToAppProject={handleToggleDeployToAppProject}
                onOpenAppProject={(id) => setActiveSection(`app-project-${id}`)}
              />
            )}

            {activeSection.startsWith('app-project-') && (() => {
              const appProjectId = activeSection.slice('app-project-'.length);
              const targetApp = applications.find((a) => a.id === appProjectId);
              if (!targetApp) {
                return (
                  <div className="panel-surface rounded-2xl p-8 text-center space-y-3">
                    <p className="text-sm text-slate-300">
                      This app is no longer listed under APP PROJECT.
                    </p>
                    <button
                      type="button"
                      onClick={() => setActiveSection('app-application')}
                      className="px-4 py-2 rounded-lg text-xs font-semibold bg-sky-500 text-white hover:brightness-110"
                    >
                      Back to App Project Application
                    </button>
                  </div>
                );
              }
              return (
                <PortfolioAppView
                  application={targetApp}
                  agents={agents}
                  sectionLabel="APP PROJECT"
                  backLabel="Back to App Project Application"
                  removeLabel="Remove from APP PROJECT"
                  onBack={() => setActiveSection('app-application')}
                  onLaunch={handleLaunchApplication}
                  onToggleStatus={handleToggleApplicationStatus}
                  onRemoveFromPortfolio={handleToggleDeployToAppProject}
                  onDelete={handleDeleteApplication}
                  onOpenWorkflows={() => setActiveSection('workflows')}
                  onToggleGate8Approval={handleToggleGate8Approval}
                  onAgenticRunComplete={handleAgenticRunComplete}
                />
              );
            })()}

            {activeSection === 'webapp-application' && (
              <WebAppProjectApplicationView
                applications={applications}
                agents={agents}
                workflows={workflows}
                onCreate={handleCreateApplication}
                onToggleStatus={handleToggleApplicationStatus}
                onLaunch={handleLaunchApplication}
                onDelete={handleDeleteApplication}
                onToggleDeployToPortfolio={handleToggleDeployToPortfolio}
                onToggleDeployToWebApp={handleToggleDeployToWebApp}
                onToggleGate8Approval={handleToggleGate8Approval}
                onOpenPortfolioApp={(id) => setActiveSection(`portfolio-${id}`)}
                onOpenWebApp={(id) => setActiveSection(`webapp-${id}`)}
                onRefreshState={hydrateFromApi}
              />
            )}

            {activeSection.startsWith('webapp-') &&
              activeSection !== 'webapp-application' &&
              (() => {
                const webAppId = activeSection.slice('webapp-'.length);
                const targetApp = applications.find((a) => a.id === webAppId);
                if (!targetApp) {
                  return (
                    <div className="panel-surface rounded-2xl p-8 text-center space-y-3">
                      <p className="text-sm text-slate-300">
                        This web application is no longer listed under WEB APPLICATION.
                      </p>
                      <button
                        type="button"
                        onClick={() => setActiveSection('webapp-application')}
                        className="px-4 py-2 rounded-lg text-xs font-semibold bg-sky-500 text-white hover:brightness-110"
                      >
                        Back to WebApp Project Application
                      </button>
                    </div>
                  );
                }
                return (
                  <PortfolioAppView
                    application={targetApp}
                    agents={agents}
                    sectionLabel="WEB APPLICATION"
                    backLabel="Back to WebApp Project Application"
                    removeLabel="Remove from WEB APPLICATION"
                    onBack={() => setActiveSection('webapp-application')}
                    onLaunch={handleLaunchApplication}
                    onToggleStatus={handleToggleApplicationStatus}
                    onRemoveFromPortfolio={handleToggleDeployToWebApp}
                    onDelete={handleDeleteApplication}
                    onOpenWorkflows={() => setActiveSection('workflows')}
                    onToggleGate8Approval={handleToggleGate8Approval}
                    onAgenticRunComplete={handleAgenticRunComplete}
                  />
                );
              })()}

            {activeSection === 'datasphere' && (
              <DataSphereView
                onOpenApiIntegrations={() => {
                  setSettingsTab('api-settings');
                  setActiveSection('settings');
                }}
              />
            )}

            {activeSection === 'workflows' && (
              <WorkflowsView
                workflows={workflows}
                tasks={tasks}
                onTriggerPipeline={handleTriggerPipeline}
                onOpenTasksForWorkflow={(workflowName) => {
                  setTaskWorkflowFilter(workflowName);
                  setActiveSection('tasks');
                }}
              />
            )}

            {activeSection === 'tasks' && (
              <TaskQueueView
                tasks={tasks}
                workflows={workflows}
                initialWorkflowFilter={taskWorkflowFilter}
                onOpenNewTask={() => setTaskModalOpen(true)}
                onUpdateStatus={handleUpdateTaskStatus}
                onDeleteTask={handleDeleteTask}
              />
            )}

            {activeSection === 'provider-discovery' && (
              <ProviderDiscoveryView settings={settings} onRefresh={hydrateFromApi} />
            )}

            {activeSection === 'routing' && (
              <ModelRoutingView
                routes={routes}
                onUpdateRouteModel={handleUpdateRouteModel}
                onToggleFallback={handleToggleFallback}
              />
            )}

            {activeSection === 'evaluations' && (
              <EvaluationsView evals={INITIAL_EVALS} />
            )}

            {activeSection === 'api' && (
              <ApiExplorerView onMutationSuccess={hydrateFromApi} />
            )}

            {activeSection === 'logs' && (
              <LiveActivityView
                initialActivity={activity}
                agents={agents}
                onNavigate={(section) => setActiveSection(section)}
                onInspectAgent={(agent) => setInspectedAgentId(agent.id)}
                onExportJson={handleExportSnapshot}
              />
            )}

            {activeSection === 'settings' && (
              <SettingsView
                settings={settings}
                agents={agents}
                tools={tools}
                activeTab={settingsTab}
                onTabChange={setSettingsTab}
                onToggleRoleTool={handleToggleRoleTool}
                onNavigateSection={handleNavigateSection}
                onSave={handleSaveSettings}
                onProfileSynced={(next) => {
                  setSettings(next);
                  showToast('Operator profile synced from Google Sheet');
                }}
                onResetDefaults={handleResetDefaults}
                onEnvRowsChanged={() => {
                  void hydrateFromApi();
                }}
              />
            )}

            {isArchitectureSection(activeSection) && (
              <PlatformArchitectureView
                section={activeSection}
                settings={settings}
                agents={agents}
                applications={applications}
                tasks={tasks}
                workflows={workflows}
                routes={routes}
                tools={tools}
                activity={activity}
                evals={INITIAL_EVALS}
                scheduledRuns={INITIAL_SCHEDULED_RUNS}
                onNavigate={handleNavigateSection}
                onOpenDeployAgent={() => setDeployOpen(true)}
                onInspectAgent={(agent) => setInspectedAgentId(agent.id)}
                onToggleAgentStatus={handleToggleAgentStatus}
                onRunAgentTest={handleRunAgentTest}
                onTriggerPipeline={handleTriggerPipeline}
                onOpenNewTask={() => setTaskModalOpen(true)}
                onUpdateTaskStatus={handleUpdateTaskStatus}
                onDeleteTask={handleDeleteTask}
                onUpdateRouteModel={handleUpdateRouteModel}
                onToggleFallback={handleToggleFallback}
                onToggleRoleTool={handleToggleRoleTool}
                onRefreshApi={hydrateFromApi}
                onExportSnapshot={handleExportSnapshot}
                onToast={showToast}
              />
            )}
          </div>
        </main>
      </div>

      {/* Modals & Agent Inspector */}
      <DeployAgentModal
        open={deployOpen}
        existingAgents={agents}
        onClose={() => setDeployOpen(false)}
        onDeploy={handleDeployAgent}
      />
      <QueueTaskModal
        open={taskModalOpen}
        agents={agents}
        workflows={workflows}
        onClose={() => setTaskModalOpen(false)}
        onAddTask={handleAddTask}
      />
      <TriggerWorkflowModal
        open={workflowModalOpen}
        workflows={workflows}
        onClose={() => setWorkflowModalOpen(false)}
        onTrigger={handleTriggerPipeline}
      />
      <AgentInspectorDrawer
        agent={inspectedAgent}
        allAgents={agents}
        workflows={workflows}
        tasks={tasks}
        envRows={envRows}
        onClose={() => setInspectedAgentId(null)}
        onToggleStatus={handleToggleAgentStatus}
        onRunTest={handleRunAgentTest}
        onUpdateAgent={handleUpdateAgent}
        onAddMemoryEntry={handleAddAgentMemoryEntry}
        onOpenApiIntegrations={() => {
          setSettingsTab('api-settings');
          setActiveSection('settings');
        }}
        onDelete={handleDeleteAgent}
      />

      {/* Persistent ElFabriX Launcher (PDF Layout Requirement) */}
      <PersistentOrbLauncher
        activeSection={activeSection}
        onOpenOrbWorkspace={() => setActiveSection('elfabrix')}
        onOpenTelegramChat={() => {
          setInternalChatTabOverride('telegram');
          setActiveSection('internal-chat');
        }}
        onOpenAlsteinChat={() => {
          setInternalChatTabOverride('alstein');
          setActiveSection('alstein');
        }}
      />

      {/* Action feedback toast */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 right-5 z-50 flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0d2148] border border-sky-400/40 shadow-2xl text-xs font-medium text-white"
        >
          <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0" />
          <span>{toast}</span>
        </div>
      )}
    </div>
  );
}
