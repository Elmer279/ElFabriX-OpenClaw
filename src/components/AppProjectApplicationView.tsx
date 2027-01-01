import React, { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Calendar,
  Check,
  CheckCircle2,
  Copy,
  Database,
  Download,
  Folder,
  FolderKanban,
  GitBranch,
  KeyRound,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Search,
  ShieldCheck,
  Smartphone,
  Trash2,
  X,
} from 'lucide-react';
import {
  DEFAULT_MOBILE_APP_CONFIG,
  DEFAULT_MOBILE_SKILL_IDS,
  MOBILE_APP_ACS,
  MOBILE_APP_CORE_OBJECTIVES,
  MOBILE_APP_DEFAULT_RAW_INPUT,
  MOBILE_APP_DIRECTIVES,
  MOBILE_APP_GATES,
  MOBILE_APP_INTEGRATIONS,
  MOBILE_APP_MEMORY_LAYERS,
  MOBILE_APP_MODULES,
  buildDynamicMobileProfile,
  mergeMobileIntegrations,
  type MobileAppAC,
  type MobileAppConfig,
  type MobileAppGate,
  type MobileAppIntegration,
  type MobileAppMemoryLayer,
  type MobileAppModule,
  type MobileSuggestedIntegration,
} from '../data/mobileAppSpecData';
import type {
  AgentRecord,
  ApplicationStatus,
  ModelRoute,
  ProjectApplication,
  WorkflowPipeline,
} from '../types';
import { downloadCsv } from '../utils/export';
import { CalendarDatePicker } from './CalendarDatePicker';
import { HeroBannerBackdrop } from './OpenClawArt';
import { MobileAppDeployerTab, type DeployAgentMessage } from './MobileAppDeployerTab';
import { MobileAppInputTab } from './MobileAppInputTab';
import { MobileAppLoopTab } from './MobileAppLoopTab';
import { MobileAppOutputTab } from './MobileAppOutputTab';
import { MobileAppStagingTab } from './MobileAppStagingTab';
import { MobileStoreReviewAgent } from './MobileStoreReviewAgent';

interface AppProjectApplicationViewProps {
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
    applicationType?: 'single' | 'multi' | 'mobile' | 'webapp';
    deployedToAppProjects?: boolean;
  }) => void;
  onToggleStatus: (id: string) => void;
  onLaunch: (id: string) => void;
  onDelete: (id: string) => void;
  onOpenWorkflows: () => void;
  onToggleDeployToAppProject?: (id: string) => void;
  onOpenAppProject?: (id: string) => void;
}

type WorkspaceTab =
  | 'input'
  | 'routing'
  | 'gates'
  | 'quality'
  | 'output'
  | 'spec'
  | 'deployer'
  | 'projects'
  | 'review-agent';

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

const STORAGE_KEY = 'elfabrix-mobile-app-workspace-v1';

interface CachedMobileState {
  config?: MobileAppConfig;
  rawInput?: string;
  acceptedInput?: string;
  appDomain?: string;
  deployMessages?: DeployAgentMessage[];
  integrations?: MobileAppIntegration[];
  gates?: MobileAppGate[];
  acs?: MobileAppAC[];
  memory?: MobileAppMemoryLayer[];
}

function loadMobileWorkspace(): CachedMobileState | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as CachedMobileState;
  } catch {
    return null;
  }
}

export function AppProjectApplicationView({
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
  onToggleDeployToAppProject,
  onOpenAppProject,
}: AppProjectApplicationViewProps) {
  const cached = useMemo(() => loadMobileWorkspace(), []);

  const [tab, setTab] = useState<WorkspaceTab>('input');
  const [specSubTab, setSpecSubTab] = useState<'memory' | 'specification' | 'integrations'>('memory');

  const [config, setConfig] = useState<MobileAppConfig>(() => ({
    ...DEFAULT_MOBILE_APP_CONFIG,
    ...(cached?.config ?? {}),
    enabledSkills: cached?.config?.enabledSkills?.length
      ? cached.config.enabledSkills
      : DEFAULT_MOBILE_SKILL_IDS,
  }));
  const [rawInput, setRawInput] = useState(cached?.rawInput ?? MOBILE_APP_DEFAULT_RAW_INPUT);
  const [acceptedInput, setAcceptedInput] = useState(cached?.acceptedInput ?? '');
  const [appDomain, setAppDomain] = useState(cached?.appDomain ?? 'app.elfabrix.io');
  const [deployMessages, setDeployMessages] = useState<DeployAgentMessage[]>(
    Array.isArray(cached?.deployMessages) ? cached.deployMessages : []
  );
  const [integrations, setIntegrations] = useState<MobileAppIntegration[]>(() =>
    mergeMobileIntegrations(cached?.integrations)
  );
  const [gates, setGates] = useState<MobileAppGate[]>(cached?.gates ?? MOBILE_APP_GATES);
  const [acs, setAcs] = useState<MobileAppAC[]>(cached?.acs ?? MOBILE_APP_ACS);
  const [memoryLayers, setMemoryLayers] = useState<MobileAppMemoryLayer[]>(
    cached?.memory ?? MOBILE_APP_MEMORY_LAYERS
  );

  const [selectedModule, setSelectedModule] = useState<MobileAppModule | null>(null);
  const [moduleSearch, setModuleSearch] = useState('');
  const [newMemoryLayerId, setNewMemoryLayerId] = useState(MOBILE_APP_MEMORY_LAYERS[0].id);
  const [newMemoryTitle, setNewMemoryTitle] = useState('');
  const [newMemoryDetail, setNewMemoryDetail] = useState('');

  // Native SDKs sub-tab state
  const [sdkSearch, setSdkSearch] = useState('');
  const [sdkCategory, setSdkCategory] = useState('All');
  const [sdkEnabledOnly, setSdkEnabledOnly] = useState(false);
  const [envCopied, setEnvCopied] = useState(false);
  const [showAddSdk, setShowAddSdk] = useState(false);
  const [customSdkName, setCustomSdkName] = useState('');
  const [customSdkCategory, setCustomSdkCategory] = useState('Custom SDK');
  const [customSdkDesc, setCustomSdkDesc] = useState('');
  const [customSdkModule, setCustomSdkModule] = useState('app.design_system');
  const [customSdkEnvKeys, setCustomSdkEnvKeys] = useState('');

  // Reset confirmation
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'All' | ApplicationStatus>('All');
  const [scopeFilter, setScopeFilter] = useState<'all' | 'mobile' | 'other'>('all');
  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState('');
  const [owner, setOwner] = useState('Mobile Team');
  const [status, setStatus] = useState<ApplicationStatus>('Planning');
  const [summary, setSummary] = useState('');
  const [workflowId, setWorkflowId] = useState(workflows[0]?.id ?? '');
  const [budgetUsd, setBudgetUsd] = useState(1500);
  const [dueDate, setDueDate] = useState('2027-02-15');
  const [primaryAgentId, setPrimaryAgentId] = useState<string>(agents[0]?.id ?? '');

  const persistWorkspace = (patch: Partial<CachedMobileState>) => {
    try {
      const next: CachedMobileState = {
        config,
        rawInput,
        acceptedInput,
        appDomain,
        deployMessages,
        integrations,
        gates,
        acs,
        memory: memoryLayers,
        ...patch,
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage quota errors
    }
  };

  const handleUpdateConfig = (patch: Partial<MobileAppConfig>) => {
    const next = { ...config, ...patch };
    setConfig(next);
    persistWorkspace({ config: next });
  };

  const handleSyncIntegration = (item: MobileSuggestedIntegration) => {
    const existing = integrations.find((ig) => ig.id === item.id);
    if (existing) {
      const next = integrations.map((ig) =>
        ig.id === existing.id ? { ...ig, enabled: !ig.enabled } : ig
      );
      setIntegrations(next);
      persistWorkspace({ integrations: next });
      return;
    }

    const added: MobileAppIntegration = {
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
      configuration: 'Synced from A. App Brief advisor.',
      availability: 'Optional',
      enabled: true,
      envKeys: item.envKeys,
      storeDisclosure: item.storeDisclosure,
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

  const handleEnableEssentials = () => {
    const next = integrations.map((ig) =>
      ig.priority === 'Essential' ? { ...ig, enabled: true } : ig
    );
    setIntegrations(next);
    persistWorkspace({ integrations: next });
  };

  const handleDisableOptional = () => {
    const next = integrations.map((ig) =>
      ig.priority === 'Optional' ? { ...ig, enabled: false } : ig
    );
    setIntegrations(next);
    persistWorkspace({ integrations: next });
  };

  const handleAddCustomSdk = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customSdkName.trim() || !customSdkDesc.trim()) return;
    const parsedEnv = customSdkEnvKeys
      .split(',')
      .map((s) => s.trim().toUpperCase().replace(/[^A-Z0-9_]/g, ''))
      .filter(Boolean);
    const created: MobileAppIntegration = {
      id: `ma-custom-${Date.now()}`,
      name: customSdkName.trim(),
      category: customSdkCategory.trim() || 'Custom SDK',
      description: customSdkDesc.trim(),
      purpose: 'Custom mobile integration added in App Spec.',
      recommendedUse: 'Project-specific Android/iOS capability.',
      targetModules: [customSdkModule],
      technicalRequirements: parsedEnv.length > 0 ? `Set ${parsedEnv.join(', ')} in CI secrets.` : 'No env keys specified.',
      compatibility: 'Unverified',
      pricing: 'Free',
      priority: 'Optional',
      securityNotes: 'Verify store privacy disclosures and keep private credentials server-side.',
      configuration: 'Custom SDK entry.',
      availability: 'Needs Setup',
      enabled: true,
      envKeys: parsedEnv.length > 0 ? parsedEnv : undefined,
    };
    const next = [created, ...integrations];
    setIntegrations(next);
    persistWorkspace({ integrations: next });
    setCustomSdkName('');
    setCustomSdkDesc('');
    setCustomSdkEnvKeys('');
    setShowAddSdk(false);
  };

  const handleRemoveCustomSdk = (id: string) => {
    const next = integrations.filter((ig) => ig.id !== id);
    setIntegrations(next);
    persistWorkspace({ integrations: next });
  };

  const advanceGate = (stage: number, options?: { override?: boolean }) => {
    const stamp = new Date().toISOString().slice(0, 16).replace('T', ' ');
    const next: MobileAppGate[] = gates.map((g) => {
      if (g.stage === stage) {
        return {
          ...g,
          status: 'Completed',
          ...(g.requiresHumanApproval || stage === 6
            ? {
                approvedBy: 'Human Reviewer',
                approvedAt: options?.override ? `${stamp} (Early Override)` : stamp,
              }
            : {}),
        };
      }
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

  const resetGates = () => {
    setGates(MOBILE_APP_GATES);
    persistWorkspace({ gates: MOBILE_APP_GATES });
  };

  const handleResetWorkspace = () => {
    setConfig({
      ...DEFAULT_MOBILE_APP_CONFIG,
      enabledSkills: DEFAULT_MOBILE_SKILL_IDS,
    });
    setRawInput(MOBILE_APP_DEFAULT_RAW_INPUT);
    setAcceptedInput('');
    setAppDomain('app.elfabrix.io');
    setDeployMessages([]);
    setIntegrations(MOBILE_APP_INTEGRATIONS);
    setGates(MOBILE_APP_GATES);
    setAcs(MOBILE_APP_ACS);
    setMemoryLayers(MOBILE_APP_MEMORY_LAYERS);
    try {
      localStorage.removeItem(STORAGE_KEY);
      localStorage.removeItem('elfabrix-mobile-deploy-settings-v1');
    } catch {
      // ignore storage errors
    }
    setResetConfirmOpen(false);
  };

  const cycleAcVerdict = (id: string) => {
    const order: MobileAppAC['verdict'][] = ['Pending', 'Pass', 'Blocked'];
    const labelMap: Record<MobileAppAC['verdict'], MobileAppAC['label']> = {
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
      id: `mm-${Date.now()}`,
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

  const enabledIntegrations = useMemo(
    () => integrations.filter((i) => i.enabled),
    [integrations]
  );

  const enabledIntegrationIds = useMemo(
    () => enabledIntegrations.map((i) => i.id),
    [enabledIntegrations]
  );

  const activeEnvKeys = useMemo(() => {
    const keys = new Set<string>();
    enabledIntegrations.forEach((ig) => {
      ig.envKeys?.forEach((k) => keys.add(k));
    });
    return Array.from(keys);
  }, [enabledIntegrations]);

  const activeDisclosureCount = useMemo(
    () => enabledIntegrations.filter((ig) => ig.storeDisclosure).length,
    [enabledIntegrations]
  );

  const sdkCategories = useMemo(() => {
    const cats = new Set<string>(['All']);
    integrations.forEach((ig) => cats.add(ig.category));
    return Array.from(cats);
  }, [integrations]);

  const filteredIntegrations = useMemo(() => {
    const q = sdkSearch.trim().toLowerCase();
    return integrations.filter((ig) => {
      if (sdkEnabledOnly && !ig.enabled) return false;
      if (sdkCategory !== 'All' && ig.category !== sdkCategory) return false;
      if (
        q &&
        !ig.name.toLowerCase().includes(q) &&
        !ig.category.toLowerCase().includes(q) &&
        !ig.description.toLowerCase().includes(q) &&
        !ig.targetModules.some((m) => m.toLowerCase().includes(q)) &&
        !(ig.envKeys?.some((k) => k.toLowerCase().includes(q)) ?? false)
      ) {
        return false;
      }
      return true;
    });
  }, [integrations, sdkSearch, sdkCategory, sdkEnabledOnly]);

  const dynamicProfile = useMemo(() => buildDynamicMobileProfile(config), [config]);

  const filteredModules = useMemo(() => {
    const q = moduleSearch.trim().toLowerCase();
    if (!q) return MOBILE_APP_MODULES;
    return MOBILE_APP_MODULES.filter(
      (m) =>
        m.name.toLowerCase().includes(q) ||
        m.moduleId.toLowerCase().includes(q) ||
        m.description.toLowerCase().includes(q) ||
        m.tools.toLowerCase().includes(q)
    );
  }, [moduleSearch]);

  const mobileAppCount = useMemo(
    () => applications.filter((a) => a.applicationType === 'mobile').length,
    [applications]
  );
  const activeOrStagingCount = useMemo(
    () => applications.filter((a) => a.status === 'Active' || a.status === 'Staging').length,
    [applications]
  );

  const filteredApps = useMemo(() => {
    const q = search.trim().toLowerCase();
    return applications.filter((app) => {
      if (statusFilter !== 'All' && app.status !== statusFilter) return false;
      if (scopeFilter === 'mobile' && app.applicationType !== 'mobile') return false;
      if (scopeFilter === 'other' && app.applicationType === 'mobile') return false;
      if (
        q &&
        !app.name.toLowerCase().includes(q) &&
        !app.code.toLowerCase().includes(q) &&
        !app.owner.toLowerCase().includes(q) &&
        !app.summary.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [applications, search, statusFilter, scopeFilter]);

  const agentNameById = useMemo(() => {
    const map = new Map<string, string>();
    agents.forEach((a) => map.set(a.id, a.name));
    return map;
  }, [agents]);

  const completedGates = gates.filter((g) => g.status === 'Completed').length;
  const passedAcs = acs.filter((a) => a.verdict === 'Pass').length;

  const tabs: { id: WorkspaceTab; label: string }[] = [
    { id: 'input', label: 'A. App Brief' },
    { id: 'routing', label: 'B. Build Loop' },
    { id: 'gates', label: 'C. Store Staging' },
    { id: 'quality', label: 'D. QA & AC1–AC8' },
    { id: 'output', label: 'E. App Output' },
    { id: 'spec', label: 'F. App Spec' },
    { id: 'deployer', label: 'G. Store Deploy' },
    { id: 'projects', label: `H. Apps (${applications.length})` },
    { id: 'review-agent', label: 'I. Review Agent' },
  ];

  const handleProjectSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const chosenId = primaryAgentId || agents[0]?.id;
    onCreate({
      name: name.trim(),
      owner: owner.trim() || config.appName,
      status,
      summary:
        summary.trim() ||
        `Mobile app (${config.platformTarget} · ${config.techStack} · Android API ${config.minAndroidApi}+ & Apple iOS ${config.minIosVersion}+).`,
      assignedAgentIds: chosenId ? [chosenId] : [],
      workflowId: workflowId || workflows[0]?.id || '',
      budgetUsd: Math.max(200, budgetUsd),
      dueDate: dueDate.trim() || 'TBD',
      applicationType: 'mobile',
      deployedToAppProjects: true,
    });
    setName('');
    setSummary('');
    setCreateOpen(false);
  };

  const handleSaveCurrentAppToFolder = () => {
    const chosenId = primaryAgentId || agents[0]?.id;
    const appTitle = config.appName.trim() || 'Completed Mobile App';
    const existingApp = applications.find(
      (a) =>
        a.applicationType === 'mobile' &&
        a.name.trim().toLowerCase() === appTitle.toLowerCase()
    );
    if (existingApp) {
      if (!existingApp.deployedToAppProjects && onToggleDeployToAppProject) {
        onToggleDeployToAppProject(existingApp.id);
      }
      onOpenAppProject?.(existingApp.id);
      return;
    }
    onCreate({
      name: appTitle,
      owner: owner.trim() || 'Mobile Team',
      status: 'Active',
      summary:
        acceptedInput.trim().slice(0, 220) ||
        `Completed mobile app (${config.platformTarget} · ${config.techStack} · Android API ${config.minAndroidApi}+ & Apple iOS ${config.minIosVersion}+).`,
      assignedAgentIds: chosenId ? [chosenId] : [],
      workflowId: workflowId || workflows[0]?.id || '',
      budgetUsd: Math.max(200, budgetUsd),
      dueDate: dueDate.trim() || 'TBD',
      applicationType: 'mobile',
      deployedToAppProjects: true,
    });
  };

  return (
    <div className="space-y-4">
      {/* Hero Banner */}
      <div className="relative rounded-2xl overflow-hidden border border-sky-400/28 shadow-xl p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <HeroBannerBackdrop />
        <div className="relative z-10 max-w-2xl">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
            App Project Application
          </h1>
          <p className="text-xs sm:text-[13px] text-slate-200/90 mt-1.5 leading-relaxed">
            Android &amp; Apple Mobile App Development Studio — 6 Agentic Mobile Skills · Dual-platform build loop · Play Store &amp; App Store compliance · Device QA AC1–AC8 · Store-ready ZIP bundle.
          </p>
        </div>

        <div className="relative z-10 flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setResetConfirmOpen(true)}
            className="px-3.5 py-2 rounded-lg text-xs font-medium bg-[#0e1f44]/85 border border-white/15 text-slate-300 hover:text-white hover:border-rose-400/40 inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset Workspace
          </button>
          <button
            type="button"
            onClick={handleSaveCurrentAppToFolder}
            className="px-4 py-2 rounded-lg text-xs font-semibold bg-amber-500/18 border border-amber-400/40 text-amber-200 hover:bg-amber-500/28 inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
          >
            <Folder className="w-3.5 h-3.5" />
            Save to APP PROJECT
          </button>
          <button
            type="button"
            onClick={() => setTab('output')}
            className="px-4 py-2 rounded-lg text-xs font-semibold bg-[#0e1f44] border border-sky-400/35 text-sky-100 hover:bg-[#132d63] inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            Export App Bundle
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
            New Mobile App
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

      {tab === 'input' && (
        <MobileAppInputTab
          config={config}
          rawInput={rawInput}
          onRawInputChange={(text) => {
            setRawInput(text);
            persistWorkspace({ rawInput: text });
          }}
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

      {tab === 'routing' && (
        <MobileAppLoopTab
          config={config}
          integrations={integrations}
          routes={routes}
          onUpdateRouteModel={onUpdateRouteModel}
          onToggleFallback={onToggleFallback}
          onInspectModule={setSelectedModule}
        />
      )}

      {tab === 'gates' && (
        <MobileAppStagingTab
          gates={gates}
          passedAcs={passedAcs}
          totalAcs={acs.length}
          onAdvanceGate={advanceGate}
          onResetGates={resetGates}
        />
      )}

      {tab === 'quality' && (
        <div className="space-y-4">
          <div className="panel-surface rounded-2xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-white">
                Android &amp; Apple — AC1–AC8 Device QA &amp; Store Matrix
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Covers safe areas, offline sync, native permissions, accessibility, performance, Keychain/Keystore security, error recovery, and Play Store / App Store readiness. Click any verdict to toggle.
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
                    <th className="px-5 py-3 text-center">AC</th>
                    <th className="px-4 py-3 text-center">Category</th>
                    <th className="px-4 py-3 text-center">Requirement &amp; Device Coverage</th>
                    <th className="px-4 py-3 text-center">Module</th>
                    <th className="px-4 py-3 text-center">Stage</th>
                    <th className="px-5 py-3 text-center">Verdict</th>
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
                        <p className="text-[11px] text-slate-400 mt-0.5">Tests: {ac.testCoverage}</p>
                        <p className="text-[11px] font-mono text-sky-300/80 mt-0.5">{ac.evidence}</p>
                      </td>
                      <td className="px-4 py-3 font-mono text-slate-300 whitespace-nowrap">{ac.module}</td>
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

      {tab === 'output' && (
        <MobileAppOutputTab
          config={config}
          acceptedInput={acceptedInput}
          appDomain={appDomain}
          integrations={integrations}
          gates={gates}
          acs={acs}
          onNavigateTab={(target) => setTab(target)}
        />
      )}

      {tab === 'spec' && (
        <div className="space-y-4">
          <div className="panel-surface rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-white">
                Android &amp; Apple App Specification
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Project memory, mandatory store directives, native SDK catalog, and architecture spec for <span className="font-mono text-sky-300">{config.bundleId}</span>.
              </p>
            </div>
            <div className="flex items-center gap-1 p-1 rounded-xl bg-[#07122a] border border-white/10 shrink-0">
              {[
                { id: 'memory' as const, label: 'Memory' },
                { id: 'specification' as const, label: 'Full Spec & Modules' },
                { id: 'integrations' as const, label: `Native SDKs (${enabledIntegrationIds.length}/${integrations.length})` },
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
                <h3 className="text-sm font-semibold text-white">Add Verified App Memory Record</h3>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <select
                    value={newMemoryLayerId}
                    onChange={(e) => setNewMemoryLayerId(e.target.value)}
                    className="px-3 py-2 rounded-lg bg-[#07122a] border border-white/15 text-xs text-white focus:outline-none focus:border-sky-400"
                  >
                    {memoryLayers.map((l) => (
                      <option key={l.id} value={l.id}>{l.name}</option>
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
                    placeholder="Decision, OS constraint, or store requirement"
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
                      Mandatory Android &amp; Apple Directives
                    </h3>
                  </div>
                  <ul className="space-y-2 text-xs text-slate-200">
                    {MOBILE_APP_DIRECTIVES.map((item, i) => (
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
                    {MOBILE_APP_CORE_OBJECTIVES.map((obj, i) => (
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
                      <p className="text-slate-400">Device QA</p>
                      <p className="font-bold text-emerald-300">{passedAcs} / {acs.length}</p>
                    </div>
                    <div>
                      <p className="text-slate-400">Native SDKs</p>
                      <p className="font-bold text-sky-300">{enabledIntegrationIds.length}</p>
                    </div>
                  </div>
                </section>
              </div>

              <article className="panel-surface rounded-2xl p-5 space-y-3">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h3 className="text-lg font-bold text-white">
                    {config.appName}{' '}
                    <span className="font-mono text-sm text-sky-300 font-medium">
                      ({config.bundleId})
                    </span>
                  </h3>
                  <span className="font-mono text-[11px] text-emerald-300">
                    {config.platformTarget} · {config.techStack}
                  </span>
                </div>
                <p className="text-xs text-slate-200 leading-relaxed">
                  <strong className="text-slate-400">Experience Target:</strong> {dynamicProfile.identity}
                </p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-2 text-[11.5px] pt-3 border-t border-white/[0.07]">
                  <div><strong className="text-slate-400">Platforms:</strong> <span className="text-slate-200">{dynamicProfile.platforms}</span></div>
                  <div><strong className="text-slate-400">Permissions:</strong> <span className="text-amber-200">{dynamicProfile.permissions}</span></div>
                  <div><strong className="text-slate-400">Storage:</strong> <span className="text-slate-200">{dynamicProfile.storage}</span></div>
                  <div><strong className="text-slate-400">Push Notifications:</strong> <span className="text-slate-200">{dynamicProfile.notifications}</span></div>
                  <div><strong className="text-slate-400">Accessibility:</strong> <span className="text-slate-200">{dynamicProfile.accessibility}</span></div>
                  <div><strong className="text-slate-400">Signing:</strong> <span className="text-slate-200">{dynamicProfile.signing}</span></div>
                  <div className="md:col-span-2"><strong className="text-slate-400">Store Assets:</strong> <span className="text-slate-200">{dynamicProfile.storeAssets}</span></div>
                  <div className="md:col-span-2"><strong className="text-slate-400">Never:</strong> <span className="text-rose-200">{dynamicProfile.never}</span></div>
                </div>
              </article>

              <section className="panel-surface rounded-2xl p-5 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <h3 className="text-base font-semibold text-white">Mobile Architecture Modules (6)</h3>
                  <div className="relative w-full sm:w-64">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="search"
                      value={moduleSearch}
                      onChange={(e) => setModuleSearch(e.target.value)}
                      placeholder="Filter modules..."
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
                      <p className="text-[11px] font-mono text-sky-200/80">{mod.platformScope}</p>
                      <p className="text-[11px] text-amber-200/90">Guardrail: {mod.guardrail}</p>
                    </div>
                  ))}
                </div>
              </section>
            </div>
          )}

          {specSubTab === 'integrations' && (
            <div className="space-y-4">
              {/* Privacy & Env Readiness Summary Strip */}
              <section className="panel-surface rounded-2xl p-4 space-y-3">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <KeyRound className="w-4 h-4 text-sky-300" />
                      <h3 className="text-sm font-semibold text-white">
                        Privacy &amp; Environment Readiness
                      </h3>
                    </div>
                    <p className="text-xs text-slate-400">
                      <span className="text-emerald-300 font-semibold tabular-nums">
                        {enabledIntegrationIds.length} / {integrations.length}
                      </span>{' '}
                      SDKs active ·{' '}
                      <span className="text-sky-300 font-semibold tabular-nums">
                        {activeDisclosureCount}
                      </span>{' '}
                      store disclosures mapped ·{' '}
                      <span className="text-amber-200 font-semibold tabular-nums">
                        {activeEnvKeys.length}
                      </span>{' '}
                      required <span className="font-mono">.env.example</span> keys
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const snippet = activeEnvKeys.map((k) => `${k}=`).join('\n');
                        navigator.clipboard?.writeText(snippet).catch(() => undefined);
                        setEnvCopied(true);
                        window.setTimeout(() => setEnvCopied(false), 1800);
                      }}
                      disabled={activeEnvKeys.length === 0}
                      className="px-3 py-1.5 rounded-lg text-xs font-medium bg-[#0e1f44] border border-white/15 text-slate-200 hover:bg-white/10 disabled:opacity-40 inline-flex items-center gap-1.5"
                    >
                      {envCopied ? <Check className="w-3.5 h-3.5 text-emerald-300" /> : <Copy className="w-3.5 h-3.5" />}
                      {envCopied ? 'Copied Keys' : 'Copy Env Keys'}
                    </button>
                    <button
                      type="button"
                      onClick={handleEnableEssentials}
                      className="px-3 py-1.5 rounded-lg text-xs font-medium bg-emerald-500/15 border border-emerald-400/35 text-emerald-200 hover:bg-emerald-500/25"
                    >
                      Enable Essentials
                    </button>
                    <button
                      type="button"
                      onClick={handleDisableOptional}
                      className="px-3 py-1.5 rounded-lg text-xs font-medium bg-[#07122a] border border-white/15 text-slate-300 hover:text-white"
                    >
                      Disable Optional
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowAddSdk((v) => !v)}
                      className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-gradient-to-r from-blue-600 to-sky-500 text-white hover:brightness-110 inline-flex items-center gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" /> Add Custom SDK
                    </button>
                  </div>
                </div>
                {activeEnvKeys.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-2 border-t border-white/[0.07]">
                    {activeEnvKeys.map((key) => (
                      <span
                        key={key}
                        className="px-2 py-0.5 rounded-md bg-[#060f23] border border-white/10 font-mono text-[10.5px] text-amber-200"
                      >
                        {key}
                      </span>
                    ))}
                  </div>
                )}
              </section>

              {/* Inline Add Custom Integration Form */}
              {showAddSdk && (
                <form onSubmit={handleAddCustomSdk} className="panel-surface rounded-2xl p-5 space-y-3 border border-sky-400/30">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-white">Add Custom Mobile Integration</h3>
                    <button
                      type="button"
                      onClick={() => setShowAddSdk(false)}
                      className="p-1 rounded-md text-slate-400 hover:text-white"
                      aria-label="Close custom SDK form"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-[11px] text-slate-400 mb-1">Integration Name</label>
                      <input
                        type="text"
                        required
                        value={customSdkName}
                        onChange={(e) => setCustomSdkName(e.target.value)}
                        placeholder="e.g. Stripe Terminal Mobile"
                        className="w-full px-3 py-2 rounded-lg bg-[#07122a] border border-white/15 text-xs text-white focus:outline-none focus:border-sky-400"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-400 mb-1">Category</label>
                      <input
                        type="text"
                        value={customSdkCategory}
                        onChange={(e) => setCustomSdkCategory(e.target.value)}
                        placeholder="e.g. Payments & Hardware"
                        className="w-full px-3 py-2 rounded-lg bg-[#07122a] border border-white/15 text-xs text-white focus:outline-none focus:border-sky-400"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-400 mb-1">Target Module</label>
                      <select
                        value={customSdkModule}
                        onChange={(e) => setCustomSdkModule(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg bg-[#07122a] border border-white/15 text-xs text-white focus:outline-none focus:border-sky-400"
                      >
                        {MOBILE_APP_MODULES.map((m) => (
                          <option key={m.moduleId} value={m.moduleId}>{m.name} ({m.moduleId})</option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] text-slate-400 mb-1">Description</label>
                      <input
                        type="text"
                        required
                        value={customSdkDesc}
                        onChange={(e) => setCustomSdkDesc(e.target.value)}
                        placeholder="What this SDK adds to Android & Apple builds..."
                        className="w-full px-3 py-2 rounded-lg bg-[#07122a] border border-white/15 text-xs text-white focus:outline-none focus:border-sky-400"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-400 mb-1">Env Keys (comma-separated, optional)</label>
                      <input
                        type="text"
                        value={customSdkEnvKeys}
                        onChange={(e) => setCustomSdkEnvKeys(e.target.value)}
                        placeholder="STRIPE_PUBLISHABLE_KEY, TERMINAL_API_URL"
                        className="w-full px-3 py-2 rounded-lg bg-[#07122a] border border-white/15 text-xs font-mono text-white focus:outline-none focus:border-sky-400"
                      />
                    </div>
                  </div>
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowAddSdk(false)}
                      className="px-3 py-1.5 rounded-lg text-xs text-slate-300 hover:bg-white/10"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="px-4 py-1.5 rounded-lg text-xs font-semibold bg-gradient-to-r from-blue-600 to-sky-500 text-white"
                    >
                      Save Custom SDK
                    </button>
                  </div>
                </form>
              )}

              {/* Search & Filter Controls */}
              <div className="panel-surface rounded-2xl p-4 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="relative flex-1 max-w-md">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="search"
                      value={sdkSearch}
                      onChange={(e) => setSdkSearch(e.target.value)}
                      placeholder="Search SDKs, modules, or env keys..."
                      className="w-full h-9 pl-9 pr-3 rounded-lg bg-[#07122a] border border-white/15 text-xs text-white placeholder:text-slate-400 focus:outline-none focus:border-sky-400"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => setSdkEnabledOnly((v) => !v)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap ${
                      sdkEnabledOnly
                        ? 'bg-emerald-500/20 border-emerald-400/45 text-emerald-200'
                        : 'bg-[#07122a] border-white/15 text-slate-300 hover:text-white'
                    }`}
                  >
                    {sdkEnabledOnly ? 'Showing Enabled Only' : 'Show Enabled Only'}
                  </button>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {sdkCategories.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setSdkCategory(cat)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border transition-colors ${
                        sdkCategory === cat
                          ? 'bg-sky-500/25 border-sky-400/45 text-white'
                          : 'bg-[#07122a] border-white/10 text-slate-400 hover:text-slate-100'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              </div>

              {/* SDK Cards Grid */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {filteredIntegrations.map((ig) => {
                  const isCustom = ig.id.startsWith('ma-custom-');
                  return (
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
                        {ig.envKeys && ig.envKeys.length > 0 && (
                          <div className="flex flex-wrap items-center gap-1 pt-1">
                            <span className="text-[10.5px] text-slate-400 mr-1">Env:</span>
                            {ig.envKeys.map((k) => (
                              <span
                                key={k}
                                className="px-1.5 py-0.5 rounded bg-[#060f23] border border-white/10 font-mono text-[10px] text-amber-200"
                              >
                                {k}
                              </span>
                            ))}
                          </div>
                        )}
                        {ig.storeDisclosure && (
                          <div className="rounded-lg bg-[#060f23]/80 border border-white/[0.06] px-2.5 py-2 text-[10.5px] text-slate-300 space-y-0.5 mt-1">
                            <p><strong className="text-emerald-300">Play Data Safety:</strong> {ig.storeDisclosure.dataSafety}</p>
                            <p><strong className="text-sky-300">Apple Privacy:</strong> {ig.storeDisclosure.privacyLabel}</p>
                          </div>
                        )}
                      </div>
                      <div className="flex items-center justify-between pt-3 border-t border-white/[0.07]">
                        <div className="flex items-center gap-2">
                          <span className="text-[11px] text-slate-400">{ig.availability}</span>
                          {isCustom && (
                            <button
                              type="button"
                              onClick={() => handleRemoveCustomSdk(ig.id)}
                              aria-label={`Remove ${ig.name}`}
                              className="p-1 rounded text-slate-400 hover:text-rose-300 hover:bg-rose-500/15"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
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
                  );
                })}
                {filteredIntegrations.length === 0 && (
                  <div className="lg:col-span-2 panel-surface rounded-2xl p-8 text-center text-xs text-slate-400">
                    No SDKs match your current search or filter.
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {tab === 'deployer' && (
        <MobileAppDeployerTab
          config={config}
          integrations={integrations}
          gates={gates}
          passedAcs={passedAcs}
          totalAcs={acs.length}
          appDomain={appDomain}
          onAppDomainChange={(domain) => {
            setAppDomain(domain);
            persistWorkspace({ appDomain: domain });
          }}
          messages={deployMessages}
          onUpdateMessages={(next) => {
            setDeployMessages(next);
            persistWorkspace({ deployMessages: next });
          }}
          onUpdateConfig={handleUpdateConfig}
          onApproveGate6={(options) => advanceGate(6, options)}
          onNavigateTab={(target) => setTab(target)}
        />
      )}

      {tab === 'projects' && (
        <div className="space-y-4">
          {/* 4-Card KPI Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="kpi-blue rounded-2xl p-4">
              <p className="text-[11px] font-medium text-sky-200/80">Total Apps</p>
              <p className="text-2xl font-bold text-white mt-1 tabular-nums">{applications.length}</p>
            </div>
            <div className="kpi-emerald rounded-2xl p-4">
              <p className="text-[11px] font-medium text-emerald-200/80">Mobile Apps</p>
              <p className="text-2xl font-bold text-white mt-1 tabular-nums">{mobileAppCount}</p>
            </div>
            <div className="kpi-purple rounded-2xl p-4">
              <p className="text-[11px] font-medium text-violet-200/80">Active / Staging</p>
              <p className="text-2xl font-bold text-white mt-1 tabular-nums">{activeOrStagingCount}</p>
            </div>
            <div className="kpi-amber rounded-2xl p-4">
              <p className="text-[11px] font-medium text-amber-200/80">Enabled Native SDKs</p>
              <p className="text-2xl font-bold text-white mt-1 tabular-nums">
                {enabledIntegrationIds.length}/{integrations.length}
              </p>
            </div>
          </div>

          <div className="panel-surface rounded-2xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-sm">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search Android & Apple app projects..."
                className="w-full h-9 pl-9 pr-3 rounded-lg bg-[#07122a] border border-white/15 text-xs text-white placeholder:text-slate-400 focus:outline-none focus:border-sky-400"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1 p-1 rounded-xl bg-[#07122a] border border-white/10">
                {([
                  { id: 'all' as const, label: 'All' },
                  { id: 'mobile' as const, label: 'Mobile Apps' },
                  { id: 'other' as const, label: 'Other' },
                ]).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setScopeFilter(opt.id)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-medium whitespace-nowrap ${
                      scopeFilter === opt.id
                        ? 'bg-emerald-500/20 text-emerald-100 border border-emerald-400/35'
                        : 'text-slate-400 hover:text-slate-100'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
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
                    'android-apple-app-projects.csv',
                    applications.map((a) => ({
                      Code: a.code,
                      Name: a.name,
                      Type: a.applicationType ?? 'multi',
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
                agentNameById.get(app.assignedAgentIds[0]) ?? 'App Build Agent';
              return (
                <section key={app.id} className="panel-surface rounded-2xl p-5 flex flex-col gap-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-[11.5px] text-slate-400">
                        <span className="font-mono text-sky-300">{app.code}</span>
                        {app.applicationType === 'mobile' && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-sky-500/18 border border-sky-400/35 text-[10px] font-semibold text-sky-200">
                            <Smartphone className="w-3 h-3" /> Mobile App
                          </span>
                        )}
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
                      <Play className="w-3.5 h-3.5" /> Build App
                    </button>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs tabular-nums">
                      <span className="text-slate-300 font-medium">Release Readiness</span>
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
                      <Smartphone className="w-3.5 h-3.5 text-sky-300 shrink-0" />
                      <span className="truncate">{primaryName}</span>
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
                    <span className="text-slate-400">Last build: {app.lastRun}</span>
                    <div className="flex flex-wrap items-center gap-2">
                      {app.applicationType === 'mobile' &&
                        (app.deployedToAppProjects && onOpenAppProject ? (
                          <button
                            type="button"
                            onClick={() => onOpenAppProject(app.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-amber-500/15 border border-amber-400/40 text-amber-200 hover:bg-amber-500/25"
                          >
                            <Folder className="w-3 h-3" />
                            Open Folder
                            <ArrowUpRight className="w-3 h-3" />
                          </button>
                        ) : (
                          onToggleDeployToAppProject && (
                            <button
                              type="button"
                              onClick={() => onToggleDeployToAppProject(app.id)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-amber-500/15 border border-amber-400/35 text-amber-200 hover:bg-amber-500/25"
                            >
                              <Folder className="w-3 h-3" />
                              Add to APP PROJECT
                            </button>
                          )
                        ))}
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

      {tab === 'review-agent' && (
        <MobileStoreReviewAgent
          config={config}
          appDomain={appDomain}
          acceptedInput={acceptedInput}
          integrations={integrations}
          gates={gates}
          acs={acs}
          onNavigateTab={(target) => setTab(target)}
        />
      )}

      {/* Module Inspector Drawer */}
      {selectedModule && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/65 backdrop-blur-xs">
          <div className="flex-1" onClick={() => setSelectedModule(null)} aria-hidden="true" />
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
                ['Platform Scope', selectedModule.platformScope],
                ['Tools & APIs', selectedModule.tools],
                ['Storage Access', selectedModule.storageAccess],
                ['Inputs', selectedModule.inputs],
                ['Outputs', selectedModule.outputs],
                ['Safety Guardrail', selectedModule.guardrail],
                ['Failure Path', selectedModule.failurePath],
              ].map(([label, val]) => (
                <div key={label} className="p-3 rounded-xl bg-[#07122a] border border-white/[0.07]">
                  <p className="text-[11px] font-semibold text-sky-300 mb-0.5">{label}</p>
                  <p className="text-slate-100">{val}</p>
                </div>
              ))}
            </div>
          </aside>
        </div>
      )}

      {/* New Mobile App Modal */}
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
                  New Android &amp; Apple App Project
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
                  <label className="block text-xs font-medium text-slate-300 mb-1">App Name</label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. FieldPulse iOS & Android"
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
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">Status</label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as ApplicationStatus)}
                    className="w-full px-3 py-2 rounded-lg bg-[#07122a] border border-white/15 text-sm text-white focus:outline-none focus:border-sky-400"
                  >
                    <option value="Planning">Planning</option>
                    <option value="Staging">Staging</option>
                    <option value="Active">Active</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">Budget (USD)</label>
                  <input
                    type="number"
                    min={200}
                    step={50}
                    value={budgetUsd}
                    onChange={(e) => setBudgetUsd(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-lg bg-[#07122a] border border-white/15 text-sm text-white tabular-nums focus:outline-none focus:border-sky-400"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Target Date (Finish Date)
                  </label>
                  <CalendarDatePicker
                    value={dueDate}
                    onChange={setDueDate}
                    ariaLabel="Target Date (Finish Date)"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Build Agent ({config.platformTarget})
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
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Workflow Pipeline</label>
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
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">App Summary</label>
                <textarea
                  rows={3}
                  value={summary}
                  onChange={(e) => setSummary(e.target.value)}
                  placeholder="Mobile app goal, Android & iOS screens, offline behavior, and store release target..."
                  className="w-full px-3 py-2 rounded-lg bg-[#07122a] border border-white/15 text-xs text-slate-100 focus:outline-none focus:border-sky-400"
                />
              </div>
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
                  Create Mobile App
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Reset Workspace Confirmation Modal */}
      {resetConfirmOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-xs">
          <div
            role="dialog"
            aria-modal="true"
            className="w-full max-w-md rounded-2xl bg-[#0b1836] border border-rose-400/35 shadow-2xl overflow-hidden"
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-white/[0.08]">
              <h2 className="text-sm font-semibold text-white">Reset App Project Workspace?</h2>
              <button
                type="button"
                onClick={() => setResetConfirmOpen(false)}
                aria-label="Close reset dialog"
                className="p-1 rounded text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              <p className="text-xs text-slate-300 leading-relaxed">
                This restores the default brief, configuration, all 21 SDK defaults, staging gates, AC1–AC8 verdicts, memory records, and deploy settings in this browser. Saved projects in Tab H are not affected.
              </p>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setResetConfirmOpen(false)}
                  className="px-4 py-2 rounded-lg text-xs font-medium text-slate-300 hover:bg-white/10"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleResetWorkspace}
                  className="px-4 py-2 rounded-lg text-xs font-semibold bg-rose-600 text-white hover:bg-rose-500"
                >
                  Reset Workspace
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
