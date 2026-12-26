import React, { useMemo, useState } from 'react';
import {
  Bot,
  Calendar,
  CheckCircle2,
  Database,
  Download,
  FolderKanban,
  GitBranch,
  Pause,
  Play,
  Plus,
  Search,
  ShieldCheck,
  X,
  Trash2,
} from 'lucide-react';
import {
  DEFAULT_AGENTIC_SKILL_IDS,
  DEFAULT_SINGLE_AGENT_CONFIG,
  SINGLE_AGENT_ACS,
  SINGLE_AGENT_CAPABILITY_MODULES,
  SINGLE_AGENT_CORE_OBJECTIVES,
  SINGLE_AGENT_DIRECTIVES,
  SINGLE_AGENT_GATES,
  SINGLE_AGENT_INTEGRATIONS,
  SINGLE_AGENT_MEMORY_LAYERS,
  SINGLE_AGENT_PROFILE,
  type SingleAgentAC,
  type SingleAgentCapability,
  type SingleAgentConfig,
  type SingleAgentGate,
  type SingleAgentIntegration,
  type SingleAgentMemoryLayer,
  type SingleAgentSuggestedIntegration,
} from '../data/singleAgentSpecData';
import type {
  AgentRecord,
  ApplicationStatus,
  ModelRoute,
  ProjectApplication,
  WorkflowPipeline,
} from '../types';
import { downloadCsv } from '../utils/export';
import { HeroBannerBackdrop } from './OpenClawArt';
import { SingleAgentDeployerTab } from './SingleAgentDeployerTab';
import { SingleAgentInputTab } from './SingleAgentInputTab';
import { SingleAgentLoopTab } from './SingleAgentLoopTab';
import { SingleAgentOutputTab } from './SingleAgentOutputTab';
import { SingleAgentStagingTab } from './SingleAgentStagingTab';

interface AgentProjectApplicationViewProps {
  applications: ProjectApplication[];
  agents: AgentRecord[];
  workflows: WorkflowPipeline[];
  routes: ModelRoute[];
  onUpdateRouteModel: (id: string, model: string) => void;
  onToggleFallback: (id: string) => void;
  onCreate: (draft: {
    name: string;
    owner: string;
    status: ApplicationStatus;
    summary: string;
    assignedAgentIds: string[];
    workflowId: string;
    budgetUsd: number;
    dueDate: string;
  }) => void;
  onToggleStatus: (id: string) => void;
  onLaunch: (id: string) => void;
  onDelete: (id: string) => void;
  onOpenWorkflows: () => void;
}

type WorkspaceTab =
  | 'input'
  | 'routing'
  | 'gates'
  | 'quality'
  | 'output'
  | 'spec'
  | 'deployer'
  | 'projects';

const APP_STATUS_STYLE: Record<ApplicationStatus, string> = {
  Active: 'text-emerald-300',
  Staging: 'text-sky-300',
  Planning: 'text-violet-300',
  Paused: 'text-amber-300',
};

const APP_BAR_GRADIENT: Record<ApplicationStatus, string> = {
  Active: 'from-emerald-400 to-teal-500',
  Staging: 'from-sky-400 to-blue-500',
  Planning: 'from-violet-400 to-indigo-500',
  Paused: 'from-amber-400 to-orange-500',
};

const STORAGE_KEY = 'elfabrix-single-autonomous-agent-workspace-v1';

interface CachedSingleAgentState {
  config?: SingleAgentConfig;
  acceptedInput?: string;
  deploymentInstructions?: string;
  integrations?: SingleAgentIntegration[];
  gates?: SingleAgentGate[];
  acs?: SingleAgentAC[];
  memory?: SingleAgentMemoryLayer[];
}

function loadSingleAgentWorkspace(): CachedSingleAgentState | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as CachedSingleAgentState;
  } catch {
    return null;
  }
}

export function AgentProjectApplicationView({
  applications,
  agents,
  workflows,
  routes,
  onUpdateRouteModel,
  onToggleFallback,
  onCreate,
  onToggleStatus,
  onLaunch,
  onDelete,
  onOpenWorkflows,
}: AgentProjectApplicationViewProps) {
  const cached = useMemo(() => loadSingleAgentWorkspace(), []);

  const [tab, setTab] = useState<WorkspaceTab>('input');
  const [specSubTab, setSpecSubTab] = useState<'memory' | 'specification' | 'integrations'>('memory');

  const [config, setConfig] = useState<SingleAgentConfig>(() => ({
    ...DEFAULT_SINGLE_AGENT_CONFIG,
    ...(cached?.config ?? {}),
    enabledSkills: cached?.config?.enabledSkills?.length
      ? cached.config.enabledSkills
      : DEFAULT_AGENTIC_SKILL_IDS,
  }));
  const [acceptedInput, setAcceptedInput] = useState(cached?.acceptedInput ?? '');
  const [deploymentInstructions, setDeploymentInstructions] = useState(
    cached?.deploymentInstructions ?? ''
  );
  const [integrations, setIntegrations] = useState<SingleAgentIntegration[]>(
    cached?.integrations ?? SINGLE_AGENT_INTEGRATIONS
  );
  const [gates, setGates] = useState<SingleAgentGate[]>(cached?.gates ?? SINGLE_AGENT_GATES);
  const [acs, setAcs] = useState<SingleAgentAC[]>(cached?.acs ?? SINGLE_AGENT_ACS);
  const [memoryLayers, setMemoryLayers] = useState<SingleAgentMemoryLayer[]>(
    cached?.memory ?? SINGLE_AGENT_MEMORY_LAYERS
  );

  // Drawers & search
  const [selectedModule, setSelectedModule] = useState<SingleAgentCapability | null>(null);
  const [moduleSearch, setModuleSearch] = useState('');
  const [newMemoryLayerId, setNewMemoryLayerId] = useState(SINGLE_AGENT_MEMORY_LAYERS[0].id);
  const [newMemoryTitle, setNewMemoryTitle] = useState('');
  const [newMemoryDetail, setNewMemoryDetail] = useState('');

  // Portfolio Applications tab state (Single Autonomous Agent focus)
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'All' | ApplicationStatus>('All');
  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState('');
  const [owner, setOwner] = useState('Autonomous Agent');
  const [status, setStatus] = useState<ApplicationStatus>('Planning');
  const [summary, setSummary] = useState('');
  const [workflowId, setWorkflowId] = useState(workflows[0]?.id ?? '');
  const [budgetUsd, setBudgetUsd] = useState(500);
  const [dueDate, setDueDate] = useState('30 Jan 2027');
  const [primaryAgentId, setPrimaryAgentId] = useState<string>(agents[0]?.id ?? '');

  const persistWorkspace = (patch: Partial<CachedSingleAgentState>) => {
    try {
      const next: CachedSingleAgentState = {
        config,
        acceptedInput,
        deploymentInstructions,
        integrations,
        gates,
        acs,
        memory: memoryLayers,
        ...patch,
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors
    }
  };

  const handleUpdateConfig = (patch: Partial<SingleAgentConfig>) => {
    const next = { ...config, ...patch };
    setConfig(next);
    persistWorkspace({ config: next });
  };

  const handleSyncIntegration = (item: SingleAgentSuggestedIntegration) => {
    const existing = integrations.find((ig) => ig.id === item.id);
    if (existing) {
      const next = integrations.map((ig) =>
        ig.id === existing.id ? { ...ig, enabled: !ig.enabled } : ig
      );
      setIntegrations(next);
      persistWorkspace({ integrations: next });
      return;
    }

    const added: SingleAgentIntegration = {
      id: item.id,
      name: item.name,
      category: item.category,
      description: item.description,
      purpose: item.explanation,
      recommendedUse: item.functionality,
      targetModules: item.targetModules,
      technicalRequirements: item.setupHint,
      compatibility: 'Unverified',
      pricing: 'Freemium',
      priority: item.priority,
      securityNotes: item.setupHint,
      configuration: 'Synced from A. Agent Brief advisor.',
      availability: 'Optional',
      enabled: true,
    };
    const next = [...integrations, added];
    setIntegrations(next);
    persistWorkspace({ integrations: next });
  };

  const toggleIntegration = (id: string) => {
    const next = integrations.map((ig) => (ig.id === id ? { ...ig, enabled: !ig.enabled } : ig));
    setIntegrations(next);
    persistWorkspace({ integrations: next });
  };

  const advanceGate = (stage: number) => {
    const next: SingleAgentGate[] = gates.map((g) => {
      if (g.stage === stage) return { ...g, status: 'Completed' };
      if (g.stage === stage + 1 && g.status === 'Pending') {
        return {
          ...g,
          status: g.requiresHumanApproval ? 'Awaiting Approval' : 'In Progress',
        };
      }
      return g;
    });
    setGates(next);
    persistWorkspace({ gates: next });
  };

  const cycleAcVerdict = (id: string) => {
    const order: SingleAgentAC['verdict'][] = ['Pending', 'Pass', 'Blocked'];
    const labelMap: Record<SingleAgentAC['verdict'], SingleAgentAC['label']> = {
      Pending: 'Proposed',
      Pass: 'Verified',
      Blocked: 'Implemented',
    };
    const next = acs.map((ac) => {
      if (ac.id !== id) return ac;
      const verdict = order[(order.indexOf(ac.verdict) + 1) % order.length];
      return { ...ac, verdict, label: labelMap[verdict] };
    });
    setAcs(next);
    persistWorkspace({ acs: next });
  };

  const addMemoryEntry = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMemoryTitle.trim() || !newMemoryDetail.trim()) return;
    const entry = {
      id: `sam-${Date.now()}`,
      title: newMemoryTitle.trim(),
      detail: newMemoryDetail.trim(),
      verified: true,
      date: new Date().toISOString().slice(0, 10),
    };
    const next = memoryLayers.map((layer) =>
      layer.id === newMemoryLayerId ? { ...layer, entries: [entry, ...layer.entries] } : layer
    );
    setMemoryLayers(next);
    persistWorkspace({ memory: next });
    setNewMemoryTitle('');
    setNewMemoryDetail('');
  };

  const enabledIntegrationIds = useMemo(
    () => integrations.filter((i) => i.enabled).map((i) => i.id),
    [integrations]
  );

  const filteredModules = useMemo(() => {
    const q = moduleSearch.trim().toLowerCase();
    if (!q) return SINGLE_AGENT_CAPABILITY_MODULES;
    return SINGLE_AGENT_CAPABILITY_MODULES.filter(
      (m) =>
        m.name.toLowerCase().includes(q) ||
        m.moduleId.toLowerCase().includes(q) ||
        m.description.toLowerCase().includes(q) ||
        m.tools.toLowerCase().includes(q)
    );
  }, [moduleSearch]);

  const filteredApps = useMemo(() => {
    const q = search.trim().toLowerCase();
    return applications.filter((app) => {
      if (statusFilter !== 'All' && app.status !== statusFilter) return false;
      if (
        q &&
        !app.name.toLowerCase().includes(q) &&
        !app.code.toLowerCase().includes(q) &&
        !app.owner.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [applications, search, statusFilter]);

  const agentNameById = useMemo(() => {
    const map = new Map<string, string>();
    agents.forEach((a) => map.set(a.id, a.name));
    return map;
  }, [agents]);

  const completedGates = gates.filter((g) => g.status === 'Completed').length;
  const passedAcs = acs.filter((a) => a.verdict === 'Pass').length;

  const tabs: { id: WorkspaceTab; label: string }[] = [
    { id: 'input', label: 'A. Agent Brief' },
    { id: 'routing', label: 'B. Autonomy Loop' },
    { id: 'gates', label: 'C. Autonomous Staging' },
    { id: 'quality', label: 'D. QA & AC1–AC8' },
    { id: 'output', label: 'E. Agent Output' },
    { id: 'spec', label: 'F. Agent Spec' },
    { id: 'deployer', label: 'G. Deploy Agent' },
    { id: 'projects', label: `H. Applications (${applications.length})` },
  ];

  const handleProjectSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const chosenId = primaryAgentId || agents[0]?.id;
    onCreate({
      name: name.trim(),
      owner: owner.trim() || config.agentName,
      status,
      summary:
        summary.trim() ||
        `Single autonomous agent (${config.autonomyMode}, max ${config.maxIterations} steps, $${config.maxCostUsd.toFixed(2)} cap) operating with zero sub-agent spawning.`,
      assignedAgentIds: chosenId ? [chosenId] : [],
      workflowId: workflowId || workflows[0]?.id || '',
      budgetUsd: Math.max(100, budgetUsd),
      dueDate: dueDate.trim() || 'TBD',
    });
    setName('');
    setSummary('');
    setCreateOpen(false);
  };

  return (
    <div className="space-y-4">
      {/* Hero Banner */}
      <div className="relative rounded-2xl overflow-hidden border border-sky-400/28 shadow-xl p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <HeroBannerBackdrop />
        <div className="relative z-10 max-w-2xl">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
            Agent Project Application
          </h1>
          <p className="text-xs sm:text-[13px] text-slate-200/90 mt-1.5 leading-relaxed">
            Single, Autonomous &amp; Agentic Agent Studio — 6 interactive Agentic Input Skills · Self-contained Perceive→Deliver loop · Guardrailed tool use · Persistent SQLite memory · Standalone deployable bundle.
          </p>
        </div>

        <div className="relative z-10 flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setTab('output')}
            className="px-4 py-2 rounded-lg text-xs font-semibold bg-[#0e1f44] border border-sky-400/35 text-sky-100 hover:bg-[#132d63] inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            Export Agent Bundle
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('projects');
              setCreateOpen(true);
            }}
            className="px-4 py-2 rounded-lg text-xs font-semibold bg-gradient-to-r from-blue-600 to-sky-500 text-white hover:brightness-110 inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            New Autonomous Agent
          </button>
        </div>
      </div>

      {/* Navigation Bar (A–H) */}
      <div className="panel-surface rounded-2xl p-1.5 overflow-x-auto">
        <div className="flex items-center gap-1 min-w-max">
          {tabs.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`px-3.5 py-2 rounded-xl text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                tab === item.id
                  ? 'nav-active-pill text-white font-semibold'
                  : 'text-slate-300 hover:text-white hover:bg-white/[0.06]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {/* TAB A: Agent Brief */}
      {tab === 'input' && (
        <SingleAgentInputTab
          config={config}
          onUpdateConfig={handleUpdateConfig}
          acceptedText={acceptedInput}
          onAccepted={(text) => {
            setAcceptedInput(text);
            persistWorkspace({ acceptedInput: text });
          }}
          enabledIntegrationIds={enabledIntegrationIds}
          onSyncIntegration={handleSyncIntegration}
        />
      )}

      {/* TAB B: Autonomy Loop & Model Routing */}
      {tab === 'routing' && (
        <SingleAgentLoopTab
          config={config}
          routes={routes}
          onUpdateRouteModel={onUpdateRouteModel}
          onToggleFallback={onToggleFallback}
          onInspectModule={setSelectedModule}
        />
      )}

      {/* TAB C: Autonomous Staging (7 Gates) */}
      {tab === 'gates' && (
        <SingleAgentStagingTab gates={gates} onAdvanceGate={advanceGate} />
      )}

      {/* TAB D: QA & AC1–AC8 */}
      {tab === 'quality' && (
        <div className="space-y-4">
          <div className="panel-surface rounded-2xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-white">
                Single Autonomous Agent — AC1–AC8 Safety &amp; QA Matrix
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Verifies goal decomposition, default-deny tool schemas, loop/cost caps, sandboxing, persistent memory, approval escalation, retry recovery, and standalone output bundling. Click any verdict to toggle.
              </p>
            </div>
            <span className="text-xs font-mono text-emerald-300 shrink-0 tabular-nums">
              {passedAcs} / {acs.length} Pass
            </span>
          </div>

          <div className="panel-surface rounded-2xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-white/[0.08] text-slate-400 font-medium">
                    <th className="px-5 py-3">AC</th>
                    <th className="px-4 py-3">Category</th>
                    <th className="px-4 py-3">Requirement &amp; Autonomy Edge Cases</th>
                    <th className="px-4 py-3">Module</th>
                    <th className="px-4 py-3">Stage</th>
                    <th className="px-5 py-3 text-right">Verdict</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {acs.map((ac) => (
                    <tr key={ac.id} className="hover:bg-white/[0.03]">
                      <td className="px-5 py-3 font-mono font-bold text-sky-300 whitespace-nowrap">
                        {ac.id}
                      </td>
                      <td className="px-4 py-3 font-semibold text-white whitespace-nowrap">
                        {ac.category}
                      </td>
                      <td className="px-4 py-3 max-w-md">
                        <p className="text-slate-100">{ac.requirement}</p>
                        <p className="text-[11px] text-slate-400 mt-0.5">
                          Tests: {ac.testCoverage}
                        </p>
                        <p className="text-[11px] font-mono text-sky-300/80 mt-0.5">
                          {ac.evidence}
                        </p>
                      </td>
                      <td className="px-4 py-3 font-mono text-slate-300 whitespace-nowrap">
                        {ac.module}
                      </td>
                      <td className="px-4 py-3 text-slate-300 whitespace-nowrap">{ac.label}</td>
                      <td className="px-5 py-3 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => cycleAcVerdict(ac.id)}
                          className={`px-3 py-1 rounded-lg text-xs font-semibold border transition-colors ${
                            ac.verdict === 'Pass'
                              ? 'bg-emerald-500/20 border-emerald-400/45 text-emerald-200'
                              : ac.verdict === 'Blocked'
                              ? 'bg-rose-500/20 border-rose-400/45 text-rose-200'
                              : 'bg-[#07122a] border-white/15 text-slate-300 hover:text-white'
                          }`}
                        >
                          {ac.verdict}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB E: Agent Output */}
      {tab === 'output' && (
        <SingleAgentOutputTab
          config={config}
          acceptedInput={acceptedInput}
          integrations={integrations}
          gates={gates}
          acs={acs}
          onNavigateTab={(target) => setTab(target)}
        />
      )}

      {/* TAB F: Agent Specification */}
      {tab === 'spec' && (
        <div className="space-y-4">
          <div className="panel-surface rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-white">
                Single Autonomous Agent Specification
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Persistent memory architecture, mandatory autonomy directives, tool integrations, and complete runtime declaration for <span className="font-mono text-sky-300">{config.agentId}</span>.
              </p>
            </div>

            <div className="flex items-center gap-1 p-1 rounded-xl bg-[#07122a] border border-white/10 shrink-0">
              {[
                { id: 'memory' as const, label: 'Memory' },
                { id: 'specification' as const, label: 'Full Spec & Modules' },
                { id: 'integrations' as const, label: `Integrations (${enabledIntegrationIds.length})` },
              ].map((sub) => (
                <button
                  key={sub.id}
                  type="button"
                  onClick={() => setSpecSubTab(sub.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                    specSubTab === sub.id
                      ? 'nav-active-pill text-white font-semibold'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {sub.label}
                </button>
              ))}
            </div>
          </div>

          {specSubTab === 'memory' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {memoryLayers.map((layer) => (
                  <section key={layer.id} className="panel-surface rounded-2xl p-5 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2 text-xs text-sky-300 font-medium">
                          <Database className="w-3.5 h-3.5" />
                          <span className="font-mono">{layer.filePath}</span>
                        </div>
                        <h3 className="text-base font-bold text-white mt-1">{layer.name}</h3>
                        <p className="text-xs text-slate-400 mt-0.5">{layer.summary}</p>
                      </div>
                      <span className="text-[10.5px] text-slate-400 text-right shrink-0">
                        {layer.retention}
                      </span>
                    </div>

                    <div className="divide-y divide-white/[0.06]">
                      {layer.entries.map((entry) => (
                        <div key={entry.id} className="py-2.5 text-xs">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-slate-100">{entry.title}</span>
                            <span className="text-[10.5px] text-slate-400 tabular-nums shrink-0">
                              {entry.verified ? 'Verified' : 'Draft'} · {entry.date}
                            </span>
                          </div>
                          <p className="text-slate-400 mt-0.5">{entry.detail}</p>
                        </div>
                      ))}
                    </div>
                  </section>
                ))}
              </div>

              <form onSubmit={addMemoryEntry} className="panel-surface rounded-2xl p-5 space-y-3">
                <h3 className="text-sm font-semibold text-white">Add Verified Memory Record</h3>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <select
                    value={newMemoryLayerId}
                    onChange={(e) => setNewMemoryLayerId(e.target.value)}
                    className="px-3 py-2 rounded-lg bg-[#07122a] border border-white/15 text-xs text-white focus:outline-none focus:border-sky-400"
                  >
                    {memoryLayers.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.name}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    required
                    value={newMemoryTitle}
                    onChange={(e) => setNewMemoryTitle(e.target.value)}
                    placeholder="Record title"
                    className="px-3 py-2 rounded-lg bg-[#07122a] border border-white/15 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
                  />
                  <input
                    type="text"
                    required
                    value={newMemoryDetail}
                    onChange={(e) => setNewMemoryDetail(e.target.value)}
                    placeholder="Fact, rule, or decision rationale"
                    className="px-3 py-2 rounded-lg bg-[#07122a] border border-white/15 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
                  />
                </div>
                <div className="flex justify-end">
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-lg text-xs font-semibold bg-gradient-to-r from-blue-600 to-sky-500 text-white hover:brightness-110"
                  >
                    Save Memory Record
                  </button>
                </div>
              </form>
            </div>
          )}

          {specSubTab === 'specification' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <section className="panel-surface rounded-2xl p-5 space-y-3">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-emerald-300" />
                    <h3 className="text-base font-semibold text-white">
                      Mandatory Autonomy Directives
                    </h3>
                  </div>
                  <ul className="space-y-2 text-xs text-slate-200">
                    {SINGLE_AGENT_DIRECTIVES.map((item, i) => (
                      <li key={i} className="flex items-start gap-2">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-300 shrink-0 mt-0.5" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </section>

                <section className="panel-surface rounded-2xl p-5 space-y-3">
                  <h3 className="text-base font-semibold text-white">Core Objectives &amp; Readiness</h3>
                  <ul className="space-y-1.5 text-xs text-slate-300">
                    {SINGLE_AGENT_CORE_OBJECTIVES.map((obj, i) => (
                      <li key={i} className="flex items-start gap-2">
                        <span className="font-mono text-sky-300 shrink-0">0{i + 1}.</span>
                        <span>{obj}</span>
                      </li>
                    ))}
                  </ul>
                  <div className="pt-3 border-t border-white/[0.08] grid grid-cols-3 gap-2 text-xs tabular-nums">
                    <div>
                      <p className="text-slate-400">Gates</p>
                      <p className="font-bold text-white">{completedGates} / {gates.length}</p>
                    </div>
                    <div>
                      <p className="text-slate-400">AC Pass</p>
                      <p className="font-bold text-emerald-300">{passedAcs} / {acs.length}</p>
                    </div>
                    <div>
                      <p className="text-slate-400">Capabilities</p>
                      <p className="font-bold text-sky-300">{enabledIntegrationIds.length}</p>
                    </div>
                  </div>
                </section>
              </div>

              {/* Complete Single Autonomous Agent Declaration */}
              <article className="panel-surface rounded-2xl p-5 space-y-3">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h3 className="text-lg font-bold text-white">
                    {config.agentName}{' '}
                    <span className="font-mono text-sm text-sky-300 font-medium">
                      ({config.agentId})
                    </span>
                  </h3>
                  <span className="font-mono text-[11px] text-emerald-300">
                    {SINGLE_AGENT_PROFILE.architecture}
                  </span>
                </div>
                <p className="text-xs text-slate-200 leading-relaxed">
                  <strong className="text-slate-400">Soul:</strong> {SINGLE_AGENT_PROFILE.soul}
                </p>
                <p className="text-xs text-slate-200 leading-relaxed">
                  <strong className="text-slate-400">Job description:</strong> {SINGLE_AGENT_PROFILE.jobDescription}
                </p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-2 text-[11.5px] pt-3 border-t border-white/[0.07]">
                  <div><strong className="text-slate-400">Model &amp; settings:</strong> <span className="text-slate-200">{SINGLE_AGENT_PROFILE.modelSettings}</span></div>
                  <div><strong className="text-slate-400">Tools:</strong> <span className="font-mono text-sky-200">{SINGLE_AGENT_PROFILE.tools}</span></div>
                  <div><strong className="text-slate-400">Skills:</strong> <span className="font-mono text-slate-200">{SINGLE_AGENT_PROFILE.skills}</span></div>
                  <div><strong className="text-slate-400">Memory:</strong> <span className="text-slate-200">{SINGLE_AGENT_PROFILE.memory}</span></div>
                  <div><strong className="text-slate-400">MCP:</strong> <span className="text-slate-200">{SINGLE_AGENT_PROFILE.mcp}</span></div>
                  <div><strong className="text-slate-400">CLI:</strong> <span className="font-mono text-slate-200">{SINGLE_AGENT_PROFILE.cli}</span></div>
                  <div><strong className="text-slate-400">Connectors:</strong> <span className="text-slate-200">{SINGLE_AGENT_PROFILE.connectors}</span></div>
                  <div><strong className="text-slate-400">Permissions:</strong> <span className="text-amber-200">{SINGLE_AGENT_PROFILE.permissions}</span></div>
                  <div><strong className="text-slate-400">Output bundle:</strong> <span className="text-emerald-200">{SINGLE_AGENT_PROFILE.output}</span></div>
                  <div><strong className="text-slate-400">Success measure:</strong> <span className="text-emerald-200">{SINGLE_AGENT_PROFILE.successMeasure}</span></div>
                  <div className="md:col-span-2"><strong className="text-slate-400">Never:</strong> <span className="text-rose-200">{SINGLE_AGENT_PROFILE.never}</span></div>
                  <div className="md:col-span-2"><strong className="text-slate-400">First assignment:</strong> <span className="text-slate-200">{SINGLE_AGENT_PROFILE.firstAssignment}</span></div>
                </div>
              </article>

              {/* Searchable Internal Capability Modules */}
              <section className="panel-surface rounded-2xl p-5 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <h3 className="text-base font-semibold text-white">
                    Internal Capability Modules (6)
                  </h3>
                  <div className="relative w-full sm:w-64">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="search"
                      value={moduleSearch}
                      onChange={(e) => setModuleSearch(e.target.value)}
                      placeholder="Filter modules, tools..."
                      className="w-full h-9 pl-9 pr-3 rounded-lg bg-[#07122a] border border-white/15 text-xs text-white placeholder:text-slate-400 focus:outline-none focus:border-sky-400"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {filteredModules.map((mod) => (
                    <div
                      key={mod.id}
                      className="rounded-xl bg-[#07122a] border border-white/[0.08] p-4 space-y-1.5 text-xs"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-white">{mod.name}</span>
                        <span className="font-mono text-[11px] text-sky-300">{mod.moduleId}</span>
                      </div>
                      <p className="text-slate-300">{mod.description}</p>
                      <p className="text-[11px] font-mono text-sky-200/80">Tools: {mod.tools}</p>
                      <p className="text-[11px] text-amber-200/90">Guardrail: {mod.guardrail}</p>
                    </div>
                  ))}
                </div>
              </section>
            </div>
          )}

          {specSubTab === 'integrations' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {integrations.map((ig) => (
                <section key={ig.id} className="panel-surface rounded-2xl p-5 flex flex-col justify-between gap-3">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-mono text-sky-300">{ig.category}</span>
                      <span className="text-[10.5px] text-slate-400">
                        {ig.compatibility} · {ig.pricing} · {ig.priority}
                      </span>
                    </div>
                    <h3 className="text-sm font-bold text-white">{ig.name}</h3>
                    <p className="text-xs text-slate-300">{ig.description}</p>
                    <p className="text-[11px] text-slate-400">Security: {ig.securityNotes}</p>
                    <p className="text-[11px] font-mono text-sky-200/80">
                      Modules: {ig.targetModules.join(', ')}
                    </p>
                  </div>
                  <div className="flex items-center justify-between pt-3 border-t border-white/[0.07]">
                    <span className="text-[11px] text-slate-400">{ig.availability}</span>
                    <button
                      type="button"
                      onClick={() => toggleIntegration(ig.id)}
                      className={`px-3 py-1 rounded-lg text-xs font-semibold border transition-colors ${
                        ig.enabled
                          ? 'bg-emerald-500/20 border-emerald-400/45 text-emerald-200'
                          : 'bg-[#07122a] border-white/15 text-slate-300 hover:text-white'
                      }`}
                    >
                      {ig.enabled ? 'Enabled' : 'Disabled'}
                    </button>
                  </div>
                </section>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB G: Deploy Agent */}
      {tab === 'deployer' && (
        <SingleAgentDeployerTab
          config={config}
          gates={gates}
          deploymentInstructions={deploymentInstructions}
          onUpdateDeploymentInstructions={(text) => {
            setDeploymentInstructions(text);
            persistWorkspace({ deploymentInstructions: text });
          }}
          onApproveGate6={() => advanceGate(6)}
          onNavigateTab={(target) => setTab(target)}
        />
      )}

      {/* TAB H: Portfolio Single Autonomous Agent Applications */}
      {tab === 'projects' && (
        <div className="space-y-4">
          <div className="panel-surface rounded-2xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-sm">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search autonomous agent applications..."
                className="w-full h-9 pl-9 pr-3 rounded-lg bg-[#07122a] border border-white/15 text-xs text-white placeholder:text-slate-400 focus:outline-none focus:border-sky-400"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1 p-1 rounded-xl bg-[#07122a] border border-white/10">
                {(['All', 'Active', 'Staging', 'Planning', 'Paused'] as const).map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setStatusFilter(s)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-medium whitespace-nowrap ${
                      statusFilter === s
                        ? 'bg-sky-500/25 text-white border border-sky-400/35'
                        : 'text-slate-400 hover:text-slate-100'
                    }`}
                  >
                    {s}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() =>
                  downloadCsv(
                    'single-autonomous-agent-applications.csv',
                    applications.map((a) => ({
                      Code: a.code,
                      Name: a.name,
                      Owner: a.owner,
                      Status: a.status,
                      Workflow: a.workflowName,
                      CompletionPct: a.completionPct,
                    }))
                  )
                }
                className="px-3 py-1.5 rounded-lg text-xs font-medium bg-[#0e1f44] border border-white/15 text-slate-200 hover:bg-white/10 inline-flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" /> CSV
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {filteredApps.map((app) => {
              const primaryName =
                agentNameById.get(app.assignedAgentIds[0]) ?? config.agentName;
              return (
                <section key={app.id} className="panel-surface rounded-2xl p-5 flex flex-col gap-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-[11.5px] text-slate-400">
                        <span className="font-mono text-sky-300">{app.code}</span>
                        <span>·</span>
                        <span>{app.owner}</span>
                        <span>·</span>
                        <span className={`font-semibold ${APP_STATUS_STYLE[app.status]}`}>
                          {app.status}
                        </span>
                      </div>
                      <h3 className="text-lg font-bold text-white mt-1 truncate">{app.name}</h3>
                      <p className="text-xs text-slate-400 mt-1 leading-relaxed">{app.summary}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onLaunch(app.id)}
                      disabled={app.status === 'Paused'}
                      className="px-3.5 py-2 rounded-lg text-xs font-semibold bg-gradient-to-r from-emerald-500 to-teal-500 text-slate-950 hover:brightness-110 disabled:opacity-45 whitespace-nowrap shrink-0 inline-flex items-center gap-1.5"
                    >
                      <Play className="w-3.5 h-3.5" /> Run Agent
                    </button>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs tabular-nums">
                      <span className="text-slate-300 font-medium">Autonomous Readiness</span>
                      <span className="text-white font-semibold">
                        {app.completionPct}% ({app.tasksCompleted} / {app.totalTasks})
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-white/[0.08] overflow-hidden">
                      <div
                        className={`h-full rounded-full bg-gradient-to-r ${APP_BAR_GRADIENT[app.status]}`}
                        style={{ width: `${app.completionPct}%` }}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                    <div className="flex items-center gap-2 text-slate-300 truncate">
                      <Bot className="w-3.5 h-3.5 text-sky-300 shrink-0" />
                      <span className="truncate">Primary: {primaryName}</span>
                    </div>
                    <button
                      type="button"
                      onClick={onOpenWorkflows}
                      className="flex items-center gap-2 text-slate-300 hover:text-sky-200 truncate"
                    >
                      <GitBranch className="w-3.5 h-3.5 text-violet-300 shrink-0" />
                      <span className="truncate">{app.workflowName}</span>
                    </button>
                    <div className="flex items-center gap-2 text-slate-400 tabular-nums">
                      <Calendar className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                      <span>Target: {app.dueDate}</span>
                    </div>
                    <div className="text-slate-300 tabular-nums">
                      ${app.spentUsd.toLocaleString()} / ${app.budgetUsd.toLocaleString()}
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-3 border-t border-white/[0.07] text-[11.5px]">
                    <span className="text-slate-400">Last run: {app.lastRun}</span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onToggleStatus(app.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-white/15 text-slate-200 hover:bg-white/10"
                      >
                        {app.status === 'Paused' ? (
                          <>
                            <Play className="w-3 h-3" /> Activate
                          </>
                        ) : (
                          <>
                            <Pause className="w-3 h-3" /> Pause
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => onDelete(app.id)}
                        aria-label={`Remove ${app.name}`}
                        className="p-1.5 rounded-md text-slate-400 hover:text-rose-300 hover:bg-rose-500/15"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </section>
              );
            })}
          </div>
        </div>
      )}

      {/* Capability Module Inspector Drawer */}
      {selectedModule && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/65 backdrop-blur-xs">
          <div
            className="flex-1"
            onClick={() => setSelectedModule(null)}
            aria-hidden="true"
          />
          <aside className="w-full max-w-md bg-[#0a1632] border-l border-sky-400/25 h-full flex flex-col shadow-2xl">
            <div className="flex items-start justify-between px-6 py-5 border-b border-white/[0.08]">
              <div>
                <p className="font-mono text-xs text-sky-300">{selectedModule.moduleId}</p>
                <h2 className="text-xl font-bold text-white mt-0.5">{selectedModule.name}</h2>
                <p className="text-xs text-slate-400 mt-0.5">{selectedModule.role}</p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedModule(null)}
                aria-label="Close module inspector"
                className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/10"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto px-6 py-5 space-y-3 text-xs leading-relaxed">
              {[
                ['Description', selectedModule.description],
                ['Model & Settings', selectedModule.modelSettings],
                ['Tools', selectedModule.tools],
                ['Memory Access', selectedModule.memoryAccess],
                ['Inputs', selectedModule.inputs],
                ['Outputs', selectedModule.outputs],
                ['Safety Guardrail', selectedModule.guardrail],
                ['Failure Path', selectedModule.failurePath],
              ].map(([label, val]) => (
                <div
                  key={label}
                  className="p-3 rounded-xl bg-[#07122a] border border-white/[0.07]"
                >
                  <p className="text-[11px] font-semibold text-sky-300 mb-0.5">{label}</p>
                  <p className="text-slate-100">{val}</p>
                </div>
              ))}
            </div>
          </aside>
        </div>
      )}

      {/* New Single Autonomous Agent Modal */}
      {createOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-xs">
          <div
            role="dialog"
            aria-modal="true"
            className="w-full max-w-xl rounded-2xl bg-[#0b1836] border border-sky-400/30 shadow-2xl overflow-hidden"
          >
            <div className="flex items-center justify-between px-6 py-4 border-b border-white/[0.08]">
              <div className="flex items-center gap-2.5">
                <FolderKanban className="w-5 h-5 text-sky-300" />
                <h2 className="text-base font-semibold text-white">
                  New Single Autonomous Agent Application
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                aria-label="Close modal"
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleProjectSubmit} className="p-6 space-y-4 max-h-[80vh] overflow-y-auto">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Agent Application Name
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Solo Research & Digest Agent"
                    className="w-full px-3 py-2 rounded-lg bg-[#07122a] border border-white/15 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">Owner</label>
                  <input
                    type="text"
                    value={owner}
                    onChange={(e) => setOwner(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-[#07122a] border border-white/15 text-sm text-white focus:outline-none focus:border-sky-400"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as ApplicationStatus)}
                  className="px-3 py-2 rounded-lg bg-[#07122a] border border-white/15 text-sm text-white focus:outline-none focus:border-sky-400"
                >
                  <option value="Planning">Planning</option>
                  <option value="Staging">Staging</option>
                  <option value="Active">Active</option>
                </select>
                <input
                  type="number"
                  min={100}
                  step={50}
                  value={budgetUsd}
                  onChange={(e) => setBudgetUsd(Number(e.target.value))}
                  className="px-3 py-2 rounded-lg bg-[#07122a] border border-white/15 text-sm text-white tabular-nums focus:outline-none focus:border-sky-400"
                />
                <input
                  type="text"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className="px-3 py-2 rounded-lg bg-[#07122a] border border-white/15 text-sm text-white focus:outline-none focus:border-sky-400"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Primary Autonomous Agent Runtime (Single Agent)
                </label>
                <select
                  value={primaryAgentId}
                  onChange={(e) => setPrimaryAgentId(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-[#07122a] border border-white/15 text-sm text-white focus:outline-none focus:border-sky-400"
                >
                  {agents.map((ag) => (
                    <option key={ag.id} value={ag.id}>
                      {ag.name} · {ag.role} ({ag.model})
                    </option>
                  ))}
                </select>
              </div>
              <select
                value={workflowId}
                onChange={(e) => setWorkflowId(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[#07122a] border border-white/15 text-sm text-white focus:outline-none focus:border-sky-400"
              >
                {workflows.map((wf) => (
                  <option key={wf.id} value={wf.id}>
                    {wf.name} ({wf.category})
                  </option>
                ))}
              </select>
              <textarea
                rows={3}
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                placeholder="Autonomous agent objective, boundaries, and expected deliverable..."
                className="w-full px-3 py-2 rounded-lg bg-[#07122a] border border-white/15 text-xs text-slate-100 focus:outline-none focus:border-sky-400"
              />
              <div className="flex justify-end gap-2 pt-2 border-t border-white/[0.08]">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="px-4 py-2 rounded-lg text-xs font-medium text-slate-300 hover:bg-white/10"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg text-xs font-semibold bg-gradient-to-r from-blue-600 to-sky-500 text-white"
                >
                  Create Autonomous Agent
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
