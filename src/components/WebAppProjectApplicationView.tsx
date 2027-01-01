import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowUpRight,
  Bot,
  Check,
  CheckCircle2,
  Database,
  Download,
  ExternalLink,
  FileCode2,
  GitBranch,
  Globe,
  Layers,
  Layout,
  Loader2,
  Monitor,
  Palette,
  Pause,
  Play,
  Plus,
  Rocket,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  INITIAL_OPTIONAL_INTEGRATIONS,
  OPENCLAW_SPECIALISTS,
} from '../data/openClawSpecData';
import type {
  AgentRecord,
  ApplicationStatus,
  ProjectApplication,
  WorkflowPipeline,
} from '../types';
import { downloadJson } from '../utils/export';
import { CalendarDatePicker } from './CalendarDatePicker';
import { HeroBannerBackdrop } from './OpenClawArt';
import { WebAppGitHubHostingerPanel } from './WebAppGitHubHostingerPanel';
import {
  ALL_WEBAPP_FEATURES,
  DEFAULT_ENABLED_MCP_IDS,
  MODERN_ESSENTIAL_FEATURES,
  WEBAPP_MCP_CATALOG,
  buildMcpConfigJson,
  collectMcpEnvKeys,
  type WebAppMcpServer,
} from '../data/webAppMcpData';
import { WebAppMcpHub } from './WebAppMcpHub';
import {
  WebAppSuggestedIntegrations,
  getSuggestedWebAppIntegrations,
} from './WebAppSuggestedIntegrations';

export interface WebAppBlueprint {
  tagline: string;
  architectureSummary: string;
  techStack: {
    frontend: string;
    backend: string;
    database: string;
    hosting: string;
  };
  pages: Array<{
    route: string;
    name: string;
    purpose: string;
    components: string[];
  }>;
  dataModel: Array<{
    entity: string;
    fields: string[];
    notes: string;
  }>;
  apiEndpoints: Array<{
    method: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
    path: string;
    purpose: string;
  }>;
  designTokens: {
    primaryColor: string;
    surfaceColor: string;
    fontPairing: string;
    layoutStyle: string;
  };
  mcpPlan?: Array<{
    server: string;
    phase: string;
    usage: string;
  }>;
  modernCapabilities?: string[];
  deploymentChecklist: string[];
  readmeSnippet: string;
  generatedAt?: string;
  model?: string;
}

interface WebAppDraftState {
  name: string;
  brief: string;
  audience: string;
  layoutStyle: string;
  frontendStack: string;
  backendStack: string;
  accentId: string;
  features: string[];
  blueprint: WebAppBlueprint | null;
  deployEnv: 'Preview' | 'Staging' | 'Production';
  customDomain: string;
  githubAutoSave: boolean;
  selectedIntegrationIds: string[];
  enabledMcpIds: string[];
  customMcpServers: WebAppMcpServer[];
}

interface WebAppProjectApplicationViewProps {
  applications: ProjectApplication[];
  agents: AgentRecord[];
  workflows: WorkflowPipeline[];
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
    deployedToPortfolio?: boolean;
    deployedToWebApps?: boolean;
    openClawIntegrations?: string[];
    openClawSpecialists?: string[];
    gate8Approved?: boolean;
  }) => void | Promise<void>;
  onToggleStatus: (id: string) => void;
  onLaunch: (id: string) => void;
  onDelete: (id: string) => void;
  onToggleDeployToPortfolio?: (id: string) => void;
  onToggleDeployToWebApp?: (id: string) => void;
  onToggleGate8Approval?: (id: string) => void;
  onOpenPortfolioApp?: (id: string) => void;
  onOpenWebApp?: (id: string) => void;
  onRefreshState?: () => void | Promise<void>;
}

type StudioStep = 'design' | 'create' | 'deploy';

const STORAGE_KEY = 'elfabrix-webapp-studio-v1';

const LAYOUT_STYLES = [
  'SaaS Dashboard',
  'Marketing Landing',
  'Client Portal',
  'E-Commerce Store',
  'Internal Tool',
];

const FRONTEND_STACKS = [
  'React + Vite + Tailwind',
  'Next.js App Router',
  'Vue 3 + Vite',
  'SvelteKit',
  'Astro',
];

const BACKEND_STACKS = [
  'Express API + SQLite',
  'Firebase Firestore',
  'PostgreSQL + Drizzle',
  'Static / Serverless',
];

const ACCENT_PRESETS = [
  { id: 'sky', label: 'Sky Blue', hex: '#38bdf8', bar: 'bg-sky-400', border: 'border-sky-400/50', text: 'text-sky-300' },
  { id: 'emerald', label: 'Emerald', hex: '#34d399', bar: 'bg-emerald-400', border: 'border-emerald-400/50', text: 'text-emerald-300' },
  { id: 'violet', label: 'Violet', hex: '#a78bfa', bar: 'bg-violet-400', border: 'border-violet-400/50', text: 'text-violet-300' },
  { id: 'amber', label: 'Amber', hex: '#fbbf24', bar: 'bg-amber-400', border: 'border-amber-400/50', text: 'text-amber-300' },
  { id: 'rose', label: 'Rose', hex: '#fb7185', bar: 'bg-rose-400', border: 'border-rose-400/50', text: 'text-rose-300' },
];

const FEATURE_OPTIONS = ALL_WEBAPP_FEATURES;

const METHOD_STYLE: Record<string, string> = {
  GET: 'bg-emerald-500/15 text-emerald-300 border-emerald-400/30',
  POST: 'bg-sky-500/15 text-sky-300 border-sky-400/30',
  PATCH: 'bg-amber-500/15 text-amber-300 border-amber-400/30',
  PUT: 'bg-violet-500/15 text-violet-300 border-violet-400/30',
  DELETE: 'bg-rose-500/15 text-rose-300 border-rose-400/30',
};

const STATUS_STYLE: Record<ApplicationStatus, string> = {
  Active: 'text-emerald-300',
  Staging: 'text-sky-300',
  Planning: 'text-violet-300',
  Paused: 'text-amber-300',
};

const DEFAULT_DRAFT: WebAppDraftState = {
  name: '',
  brief: '',
  audience: 'Teams and small businesses',
  layoutStyle: 'SaaS Dashboard',
  frontendStack: 'React + Vite + Tailwind',
  backendStack: 'Express API + SQLite',
  accentId: 'sky',
  features: [
    'Auth & Roles',
    'Search & Filters',
    'Responsive Mobile UI',
    'REST / JSON API',
    'Design System & Tokens',
    'SEO & OpenGraph / JSON-LD',
    'WCAG AA Accessibility',
  ],
  blueprint: null,
  deployEnv: 'Preview',
  customDomain: '',
  githubAutoSave: true,
  selectedIntegrationIds: ['github-hostinger', 'cloudflare-ssl'],
  enabledMcpIds: DEFAULT_ENABLED_MCP_IDS,
  customMcpServers: [],
};

function loadDraft(): WebAppDraftState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_DRAFT;
    const parsed = JSON.parse(raw) as Partial<WebAppDraftState>;
    return {
      ...DEFAULT_DRAFT,
      ...parsed,
      features: Array.isArray(parsed.features) ? parsed.features : DEFAULT_DRAFT.features,
      selectedIntegrationIds: Array.isArray(parsed.selectedIntegrationIds)
        ? parsed.selectedIntegrationIds
        : DEFAULT_DRAFT.selectedIntegrationIds,
      enabledMcpIds: Array.isArray(parsed.enabledMcpIds)
        ? parsed.enabledMcpIds
        : DEFAULT_DRAFT.enabledMcpIds,
      customMcpServers: Array.isArray(parsed.customMcpServers)
        ? parsed.customMcpServers
        : DEFAULT_DRAFT.customMcpServers,
    };
  } catch {
    return DEFAULT_DRAFT;
  }
}

function toSlug(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
}

function downloadTextFile(filename: string, content: string, mime = 'text/markdown;charset=utf-8') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function WebAppProjectApplicationView({
  applications,
  agents,
  workflows,
  onCreate,
  onToggleStatus,
  onLaunch,
  onDelete,
  onToggleDeployToPortfolio,
  onToggleDeployToWebApp,
  onToggleGate8Approval,
  onOpenPortfolioApp,
  onOpenWebApp,
  onRefreshState,
}: WebAppProjectApplicationViewProps) {
  const [step, setStep] = useState<StudioStep>('design');
  const [draft, setDraft] = useState<WebAppDraftState>(() => loadDraft());
  const [previewViewport, setPreviewViewport] = useState<'desktop' | 'mobile'>('desktop');
  const [generating, setGenerating] = useState(false);
  const [designError, setDesignError] = useState<string | null>(null);

  // Create step state
  const availableWorkflows = useMemo(
    () =>
      workflows.filter(
        (wf) =>
          wf.id !== 'wf-mobile-release' &&
          wf.name.toLowerCase() !== 'mobile app build & store release'
      ),
    [workflows]
  );
  const [owner, setOwner] = useState('Web Team');
  const [status, setStatus] = useState<ApplicationStatus>('Planning');
  const [workflowId, setWorkflowId] = useState(availableWorkflows[0]?.id ?? '');
  const [dueDate, setDueDate] = useState('2027-02-28');
  const [selectedAgents, setSelectedAgents] = useState<string[]>(
    agents.slice(0, 2).map((a) => a.id)
  );
  const [deployToPortfolio, setDeployToPortfolio] = useState(true);
  const [placeInWebApps, setPlaceInWebApps] = useState(true);
  const [creating, setCreating] = useState(false);
  const [checkedDeployItems, setCheckedDeployItems] = useState<Record<number, boolean>>({});

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(draft));
    } catch {
      // Ignore storage quota issues
    }
  }, [draft]);

  const accent = useMemo(
    () => ACCENT_PRESETS.find((p) => p.id === draft.accentId) ?? ACCENT_PRESETS[0],
    [draft.accentId]
  );

  const webApps = useMemo(
    () => applications.filter((a) => a.applicationType === 'webapp'),
    [applications]
  );

  const deployedWebAppCount = useMemo(
    () => webApps.filter((a) => a.deployedToPortfolio).length,
    [webApps]
  );

  const allMcpServers = useMemo(
    () => [...draft.customMcpServers, ...WEBAPP_MCP_CATALOG],
    [draft.customMcpServers]
  );

  const activeMcpServers = useMemo(
    () => allMcpServers.filter((s) => draft.enabledMcpIds.includes(s.id)),
    [allMcpServers, draft.enabledMcpIds]
  );

  const mcpConfigJson = useMemo(
    () => buildMcpConfigJson(allMcpServers, draft.enabledMcpIds),
    [allMcpServers, draft.enabledMcpIds]
  );

  const mcpEnvKeys = useMemo(
    () => collectMcpEnvKeys(allMcpServers, draft.enabledMcpIds),
    [allMcpServers, draft.enabledMcpIds]
  );

  const previewSlug = toSlug(draft.customDomain || draft.name || 'my-webapp') || 'my-webapp';
  const previewPages = useMemo(() => {
    if (draft.blueprint?.pages?.length) {
      return draft.blueprint.pages.slice(0, 5);
    }
    return [
      { route: '/', name: 'Home', purpose: 'Primary entry view', components: ['Header', 'Hero'] },
      { route: '/workspace', name: 'Workspace', purpose: 'Core user actions', components: ['Table', 'Filters'] },
      { route: '/reports', name: 'Reports', purpose: 'Metrics & exports', components: ['Charts'] },
      { route: '/settings', name: 'Settings', purpose: 'Preferences & access', components: ['Form'] },
    ];
  }, [draft.blueprint]);

  const toggleFeature = (feature: string) => {
    setDraft((prev) => ({
      ...prev,
      features: prev.features.includes(feature)
        ? prev.features.filter((f) => f !== feature)
        : [...prev.features, feature],
    }));
  };

  const toggleAgent = (id: string) => {
    setSelectedAgents((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleGenerateBlueprint = async () => {
    if (!draft.name.trim() || !draft.brief.trim() || generating) return;
    setGenerating(true);
    setDesignError(null);
    try {
      const res = await fetch('/api/webapps/design', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: draft.name.trim(),
          brief: draft.brief.trim(),
          audience: draft.audience.trim() || 'General users',
          layoutStyle: draft.layoutStyle,
          frontendStack: draft.frontendStack,
          backendStack: draft.backendStack,
          accentColor: accent.hex,
          features: draft.features,
          mcpServers: activeMcpServers.map((s) => ({
            name: s.name,
            category: s.category,
            transport: s.transport,
            tools: s.tools,
          })),
        }),
      });
      const data = (await res.json()) as WebAppBlueprint & { error?: string };
      if (!res.ok || !Array.isArray(data.pages)) {
        setDesignError(data.error || 'Could not generate a WebApp design blueprint.');
        return;
      }
      setDraft((prev) => ({ ...prev, blueprint: data }));
      setCheckedDeployItems({});
    } catch {
      setDesignError('Could not reach the WebApp design service.');
    } finally {
      setGenerating(false);
    }
  };

  const handleCreateWebApp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.name.trim() || creating) return;
    setCreating(true);
    try {
      const summaryParts = [
        draft.blueprint?.tagline || draft.brief.trim(),
        `Stack: ${draft.frontendStack} + ${draft.backendStack} (${draft.layoutStyle}).`,
      ].filter(Boolean);

      const suggestedNames = getSuggestedWebAppIntegrations({
        name: draft.name,
        brief: draft.brief,
        layoutStyle: draft.layoutStyle,
        frontendStack: draft.frontendStack,
        backendStack: draft.backendStack,
        features: draft.features,
      })
        .filter((item) => draft.selectedIntegrationIds.includes(item.id))
        .map((item) => item.name);

      await onCreate({
        name: draft.name.trim(),
        owner: owner.trim() || 'Web Team',
        status,
        summary: summaryParts.join(' '),
        assignedAgentIds:
          selectedAgents.length > 0 ? selectedAgents : agents.slice(0, 1).map((a) => a.id),
        workflowId: workflowId || availableWorkflows[0]?.id || '',
        budgetUsd: 1200,
        dueDate: dueDate.trim() || 'TBD',
        applicationType: 'webapp',
        deployedToPortfolio: deployToPortfolio,
        deployedToWebApps: placeInWebApps,
        openClawIntegrations: Array.from(
          new Set([
            ...INITIAL_OPTIONAL_INTEGRATIONS.filter((i) => i.enabled).map((i) => i.name),
            ...suggestedNames,
            ...activeMcpServers.map((s) => `MCP: ${s.name}`),
          ])
        ),
        openClawSpecialists: OPENCLAW_SPECIALISTS.map((s) => s.agentId),
        gate8Approved: false,
      });
      setStep('deploy');
    } finally {
      setCreating(false);
    }
  };

  const handleExportSpec = () => {
    const slug = toSlug(draft.name || 'webapp-project');
    downloadJson(`${slug}-design-spec.json`, {
      exportedAt: new Date().toISOString(),
      name: draft.name || 'Untitled WebApp',
      brief: draft.brief,
      audience: draft.audience,
      layoutStyle: draft.layoutStyle,
      frontendStack: draft.frontendStack,
      backendStack: draft.backendStack,
      accentColor: accent.hex,
      features: draft.features,
      suggestedIntegrations: draft.selectedIntegrationIds,
      mcpServers: activeMcpServers.map((s) => ({
        key: s.key,
        name: s.name,
        category: s.category,
        transport: s.transport,
        target: s.target,
        envKeys: s.envKeys,
      })),
      deployEnv: draft.deployEnv,
      targetUrl: `https://${previewSlug}.brightsolutions.website`,
      blueprint: draft.blueprint,
    });
  };

  const handleExportReadme = () => {
    const slug = toSlug(draft.name || 'webapp-project');
    const content = draft.blueprint?.readmeSnippet
      ? draft.blueprint.readmeSnippet
      : `# ${draft.name || 'WebApp Project'}\n\n${draft.brief || 'Web application designed in ElFabriX.'}\n\n## Stack\n- Frontend: ${draft.frontendStack}\n- Backend: ${draft.backendStack}\n- Layout: ${draft.layoutStyle}\n\n## Features\n${draft.features.map((f) => `- ${f}`).join('\n')}\n`;
    downloadTextFile(`${slug}-README.md`, content);
  };

  const handleResetDraft = () => {
    setDraft(DEFAULT_DRAFT);
    setCheckedDeployItems({});
    setDesignError(null);
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
  };

  const agentNameById = useMemo(() => {
    const map = new Map<string, string>();
    agents.forEach((a) => map.set(a.id, a.name));
    return map;
  }, [agents]);

  const checklistItems = draft.blueprint?.deploymentChecklist?.length
    ? draft.blueprint.deploymentChecklist
    : [
        'Configure server-side environment variables (.env.example)',
        'Verify responsive layout across desktop and mobile viewports',
        'Run build and lint checks with zero errors',
        'Confirm Gate #8 human approval before Production deploy',
      ];

  return (
    <div className="space-y-5">
      {/* Hero Banner */}
      <section className="relative rounded-2xl overflow-hidden border border-sky-400/28 shadow-xl p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <HeroBannerBackdrop />
        <div className="relative z-10 max-w-2xl space-y-1.5">
          <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-sky-300">
            <span className="inline-flex items-center gap-1.5">
              <Globe className="w-3.5 h-3.5" />
              <span>WebApp Studio</span>
            </span>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-sky-500/15 text-sky-200 border border-sky-400/30">
              Agent: Vanguard · claw-web-01
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
            WebApp Project Application
          </h1>
          <p className="text-xs sm:text-[13px] text-slate-200/90 leading-relaxed">
            Design, create, and deploy modern web applications with AI-assisted architecture blueprints, live layout preview, and one-click PORTFOLIO deployment.
          </p>
        </div>

        <div className="relative z-10 flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleResetDraft}
            className="px-3.5 py-2 rounded-lg text-xs font-medium bg-[#0e1f44]/85 border border-white/15 text-slate-300 hover:text-white hover:border-rose-400/40 inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset Draft
          </button>
          <button
            type="button"
            onClick={handleExportSpec}
            className="px-3.5 py-2 rounded-lg text-xs font-semibold bg-[#0e1f44] border border-sky-400/35 text-sky-100 hover:bg-[#132d63] inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Export Spec
          </button>
          <div className="rounded-xl bg-[#07122a]/90 border border-white/10 px-3.5 py-1.5 text-center">
            <p className="text-[10px] text-slate-400">WebApps</p>
            <p className="text-sm font-bold text-white tabular-nums">
              {webApps.length} <span className="text-emerald-300 font-normal text-[11px]">({deployedWebAppCount} live)</span>
            </p>
          </div>
        </div>
      </section>

      {/* 3-Step Workflow Tabs */}
      <div className="panel-surface rounded-2xl p-1.5">
        <div className="grid grid-cols-3 gap-1.5">
          {[
            { id: 'design' as const, label: '1. Design', desc: 'Blueprint & preview', icon: Palette },
            { id: 'create' as const, label: '2. Create', desc: 'Configure & register', icon: FileCode2 },
            { id: 'deploy' as const, label: `3. Deploy (${webApps.length})`, desc: 'Release & manage', icon: Rocket },
          ].map((item) => {
            const Icon = item.icon;
            const active = step === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setStep(item.id)}
                className={`flex items-center justify-center sm:justify-start gap-2.5 px-4 py-2.5 rounded-xl text-left transition-colors ${
                  active
                    ? 'nav-active-pill text-white'
                    : 'text-slate-300 hover:text-white hover:bg-white/[0.06]'
                }`}
              >
                <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-white' : 'text-sky-300'}`} />
                <div className="min-w-0">
                  <p className="text-xs font-semibold truncate">{item.label}</p>
                  <p className={`text-[10.5px] hidden sm:block truncate ${active ? 'text-sky-100/90' : 'text-slate-400'}`}>
                    {item.desc}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* STEP 1: DESIGN */}
      {step === 'design' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
            {/* Design Form */}
            <section className="xl:col-span-6 panel-surface rounded-2xl p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-white flex items-center gap-2">
                  <Layout className="w-4 h-4 text-sky-300" />
                  WebApp Design Brief
                </h2>
                {draft.blueprint?.generatedAt && (
                  <span className="text-[11px] font-mono text-emerald-300">
                    Blueprint ready · {draft.blueprint.generatedAt}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-slate-300 mb-1">
                    WebApp Name
                  </label>
                  <input
                    type="text"
                    value={draft.name}
                    onChange={(e) => setDraft((prev) => ({ ...prev, name: e.target.value }))}
                    placeholder="e.g. ClientPulse Portal"
                    className="w-full h-10 px-3 rounded-lg bg-[#07122a] border border-white/15 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-300 mb-1">
                    Target Audience
                  </label>
                  <input
                    type="text"
                    value={draft.audience}
                    onChange={(e) => setDraft((prev) => ({ ...prev, audience: e.target.value }))}
                    placeholder="e.g. Agencies & SMB teams"
                    className="w-full h-10 px-3 rounded-lg bg-[#07122a] border border-white/15 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-300 mb-1">
                  What should this WebApp do?
                </label>
                <textarea
                  rows={3}
                  value={draft.brief}
                  onChange={(e) => setDraft((prev) => ({ ...prev, brief: e.target.value }))}
                  placeholder="Describe the core user flows, pages, and outcomes you want to design and ship..."
                  className="w-full px-3 py-2 rounded-lg bg-[#07122a] border border-white/15 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-400 resize-y"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-slate-300 mb-1">
                    Layout Style
                  </label>
                  <select
                    value={draft.layoutStyle}
                    onChange={(e) => setDraft((prev) => ({ ...prev, layoutStyle: e.target.value }))}
                    className="w-full h-10 px-3 rounded-lg bg-[#07122a] border border-white/15 text-xs text-white focus:outline-none focus:border-sky-400"
                  >
                    {LAYOUT_STYLES.map((style) => (
                      <option key={style} value={style}>
                        {style}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-300 mb-1">
                    Frontend Stack
                  </label>
                  <select
                    value={draft.frontendStack}
                    onChange={(e) => setDraft((prev) => ({ ...prev, frontendStack: e.target.value }))}
                    className="w-full h-10 px-3 rounded-lg bg-[#07122a] border border-white/15 text-xs text-white focus:outline-none focus:border-sky-400"
                  >
                    {FRONTEND_STACKS.map((stack) => (
                      <option key={stack} value={stack}>
                        {stack}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-300 mb-1">
                    Backend &amp; Data
                  </label>
                  <select
                    value={draft.backendStack}
                    onChange={(e) => setDraft((prev) => ({ ...prev, backendStack: e.target.value }))}
                    className="w-full h-10 px-3 rounded-lg bg-[#07122a] border border-white/15 text-xs text-white focus:outline-none focus:border-sky-400"
                  >
                    {BACKEND_STACKS.map((stack) => (
                      <option key={stack} value={stack}>
                        {stack}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Accent Color Presets */}
              <div className="space-y-1.5">
                <p className="text-[11px] font-medium text-slate-300">Primary Theme Accent</p>
                <div className="flex flex-wrap gap-2">
                  {ACCENT_PRESETS.map((preset) => {
                    const active = draft.accentId === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => setDraft((prev) => ({ ...prev, accentId: preset.id }))}
                        className={`px-3 py-1.5 rounded-lg text-xs font-medium border inline-flex items-center gap-2 transition-colors ${
                          active
                            ? `bg-[#0e1f44] ${preset.border} text-white`
                            : 'bg-[#07122a] border-white/10 text-slate-400 hover:text-white'
                        }`}
                      >
                        <span className={`w-2.5 h-2.5 rounded-full ${preset.bar}`} />
                        {preset.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Features */}
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-[11px] font-medium text-slate-300">
                    Modern WebApp Capabilities ({draft.features.length}/{FEATURE_OPTIONS.length})
                  </p>
                  <button
                    type="button"
                    onClick={() =>
                      setDraft((prev) => ({
                        ...prev,
                        features: Array.from(
                          new Set([...prev.features, ...MODERN_ESSENTIAL_FEATURES])
                        ),
                      }))
                    }
                    className="text-[11px] font-medium text-sky-300 hover:text-sky-200 transition-colors"
                  >
                    + Add Modern Essentials
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {FEATURE_OPTIONS.map((feature) => {
                    const active = draft.features.includes(feature);
                    return (
                      <button
                        key={feature}
                        type="button"
                        onClick={() => toggleFeature(feature)}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-medium border transition-colors ${
                          active
                            ? 'bg-sky-500/20 border-sky-400/45 text-sky-200'
                            : 'bg-[#07122a] border-white/10 text-slate-400 hover:text-white'
                        }`}
                      >
                        {feature}
                      </button>
                    );
                  })}
                </div>
              </div>

              {designError && (
                <div
                  role="alert"
                  className="rounded-xl border border-rose-400/40 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200 flex items-center gap-2"
                >
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{designError}</span>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/[0.07]">
                <button
                  type="button"
                  disabled={!draft.name.trim() || !draft.brief.trim() || generating}
                  onClick={() => void handleGenerateBlueprint()}
                  className="px-4 py-2.5 rounded-xl text-xs font-semibold bg-gradient-to-r from-blue-600 to-sky-500 text-white hover:brightness-110 disabled:opacity-45 inline-flex items-center gap-2"
                >
                  {generating ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      Generating Blueprint…
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-3.5 h-3.5" />
                      Generate AI Blueprint
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setStep('create')}
                  className="px-4 py-2.5 rounded-xl text-xs font-semibold bg-[#0e1f44] border border-white/15 text-slate-100 hover:bg-white/10 inline-flex items-center gap-1.5"
                >
                  Continue to Create
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </section>

            {/* Live Visual Wireframe Preview */}
            <section className="xl:col-span-6 panel-surface rounded-2xl p-5 flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-white flex items-center gap-2">
                  <Monitor className="w-4 h-4 text-sky-300" />
                  Interactive Layout Preview
                </h2>
                <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-[#07122a] border border-white/10">
                  <button
                    type="button"
                    onClick={() => setPreviewViewport('desktop')}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-medium inline-flex items-center gap-1 ${
                      previewViewport === 'desktop'
                        ? 'bg-sky-500 text-white'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    <Monitor className="w-3 h-3" /> Desktop
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewViewport('mobile')}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-medium inline-flex items-center gap-1 ${
                      previewViewport === 'mobile'
                        ? 'bg-sky-500 text-white'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    <Smartphone className="w-3 h-3" /> Mobile
                  </button>
                </div>
              </div>

              <div className="flex-1 flex items-center justify-center rounded-xl bg-[#040a18] border border-white/[0.08] p-4 min-h-[360px]">
                <div
                  className={`rounded-xl border border-white/15 bg-[#09152f] shadow-2xl overflow-hidden transition-all ${
                    previewViewport === 'mobile' ? 'w-[280px]' : 'w-full'
                  }`}
                >
                  {/* Mock browser bar */}
                  <div className="flex items-center gap-2 px-3 py-2 bg-[#060f24] border-b border-white/[0.08]">
                    <div className="flex items-center gap-1">
                      <span className="w-2 h-2 rounded-full bg-rose-400/70" />
                      <span className="w-2 h-2 rounded-full bg-amber-400/70" />
                      <span className="w-2 h-2 rounded-full bg-emerald-400/70" />
                    </div>
                    <div className="flex-1 px-2.5 py-0.5 rounded bg-[#0c1c3d] text-[10px] font-mono text-slate-400 truncate">
                      https://{previewSlug}.brightsolutions.website
                    </div>
                  </div>

                  {/* Mock app chrome */}
                  <div className="p-4 space-y-3.5">
                    <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-white/[0.07]">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className={`w-3 h-3 rounded-sm shrink-0 ${accent.bar}`} />
                        <span className="text-xs font-bold text-white truncate">
                          {draft.name.trim() || 'Your WebApp Name'}
                        </span>
                      </div>
                      {previewViewport === 'desktop' && (
                        <div className="flex items-center gap-2 text-[10px] text-slate-400">
                          {previewPages.slice(0, 4).map((p) => (
                            <span key={p.route} className="truncate max-w-[70px]">
                              {p.name}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="rounded-lg bg-[#0d1f42] border border-white/[0.07] p-3.5 space-y-2">
                      <p className={`text-[10px] font-mono uppercase tracking-wider ${accent.text}`}>
                        {draft.layoutStyle}
                      </p>
                      <p className="text-sm font-bold text-white leading-snug">
                        {draft.blueprint?.tagline ||
                          draft.brief.trim() ||
                          'Design your user experience, pages, and API structure here.'}
                      </p>
                      <div className="flex items-center gap-2 pt-1">
                        <span className={`px-2.5 py-1 rounded text-[10px] font-semibold text-slate-950 ${accent.bar}`}>
                          Primary Action
                        </span>
                        <span className="px-2.5 py-1 rounded text-[10px] border border-white/15 text-slate-300">
                          {draft.frontendStack.split(' ')[0]}
                        </span>
                      </div>
                    </div>

                    <div
                      className={`grid gap-2 ${
                        previewViewport === 'mobile' ? 'grid-cols-1' : 'grid-cols-3'
                      }`}
                    >
                      {previewPages.slice(0, 3).map((page) => (
                        <div
                          key={page.route}
                          className="rounded-lg bg-[#07122a] border border-white/[0.07] p-2.5 space-y-1"
                        >
                          <p className="text-[11px] font-semibold text-white truncate">
                            {page.name}
                          </p>
                          <p className="text-[9.5px] font-mono text-slate-400 truncate">
                            {page.route}
                          </p>
                          <p className="text-[10px] text-slate-400 line-clamp-2">
                            {page.purpose}
                          </p>
                        </div>
                      ))}
                    </div>

                    <div className="flex flex-wrap gap-1 pt-1">
                      {draft.features.slice(0, 4).map((feat) => (
                        <span
                          key={feat}
                          className="px-2 py-0.5 rounded bg-white/[0.05] text-[9.5px] text-slate-300"
                        >
                          {feat}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </section>
          </div>

          {/* Generated Blueprint Details */}
          {draft.blueprint && (
            <section className="panel-surface rounded-2xl p-5 sm:p-6 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-white/[0.07] pb-3">
                <div>
                  <h2 className="text-base font-bold text-white flex items-center gap-2">
                    <Layers className="w-4 h-4 text-emerald-300" />
                    Architecture Blueprint
                  </h2>
                  <p className="text-xs text-slate-300 mt-0.5">
                    {draft.blueprint.architectureSummary}
                  </p>
                </div>
                <span className="text-[11px] font-mono text-slate-400 shrink-0">
                  {draft.blueprint.model}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                <div className="rounded-xl bg-[#07122a] border border-white/[0.07] p-3">
                  <p className="text-slate-400">Frontend</p>
                  <p className="font-semibold text-white mt-0.5">{draft.blueprint.techStack.frontend}</p>
                </div>
                <div className="rounded-xl bg-[#07122a] border border-white/[0.07] p-3">
                  <p className="text-slate-400">Backend</p>
                  <p className="font-semibold text-white mt-0.5">{draft.blueprint.techStack.backend}</p>
                </div>
                <div className="rounded-xl bg-[#07122a] border border-white/[0.07] p-3">
                  <p className="text-slate-400">Database</p>
                  <p className="font-semibold text-white mt-0.5">{draft.blueprint.techStack.database}</p>
                </div>
                <div className="rounded-xl bg-[#07122a] border border-white/[0.07] p-3">
                  <p className="text-slate-400">Hosting</p>
                  <p className="font-semibold text-white mt-0.5">{draft.blueprint.techStack.hosting}</p>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {/* Pages & Routes */}
                <div className="space-y-2">
                  <h3 className="text-xs font-semibold text-white">Pages &amp; Routes</h3>
                  <div className="space-y-2">
                    {draft.blueprint.pages.map((page) => (
                      <div
                        key={page.route}
                        className="rounded-xl bg-[#07122a]/75 border border-white/[0.07] p-3 text-xs space-y-1"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-white">{page.name}</span>
                          <span className="font-mono text-[11px] text-sky-300">{page.route}</span>
                        </div>
                        <p className="text-slate-300">{page.purpose}</p>
                        <p className="text-[11px] text-slate-400">
                          Components: {page.components.join(', ')}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Data Model & API */}
                <div className="space-y-4">
                  <div className="space-y-2">
                    <h3 className="text-xs font-semibold text-white flex items-center gap-1.5">
                      <Database className="w-3.5 h-3.5 text-violet-300" />
                      Data Model
                    </h3>
                    <div className="space-y-2">
                      {draft.blueprint.dataModel.map((model) => (
                        <div
                          key={model.entity}
                          className="rounded-xl bg-[#07122a]/75 border border-white/[0.07] p-3 text-xs space-y-1"
                        >
                          <p className="font-semibold font-mono text-violet-300">{model.entity}</p>
                          <p className="text-[11px] font-mono text-slate-300">
                            {model.fields.join(' · ')}
                          </p>
                          <p className="text-[11px] text-slate-400">{model.notes}</p>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <h3 className="text-xs font-semibold text-white">API Endpoints</h3>
                    <div className="divide-y divide-white/[0.06] rounded-xl bg-[#07122a]/75 border border-white/[0.07]">
                      {draft.blueprint.apiEndpoints.map((ep, idx) => (
                        <div
                          key={`${ep.method}-${ep.path}-${idx}`}
                          className="px-3 py-2 flex items-start gap-2 text-xs"
                        >
                          <span
                            className={`px-1.5 py-0.5 rounded border text-[10px] font-mono font-semibold shrink-0 ${
                              METHOD_STYLE[ep.method] ?? METHOD_STYLE.GET
                            }`}
                          >
                            {ep.method}
                          </span>
                          <div className="min-w-0">
                            <p className="font-mono text-slate-100 truncate">{ep.path}</p>
                            <p className="text-[11px] text-slate-400">{ep.purpose}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs pt-2 border-t border-white/[0.07]">
                <div className="rounded-xl bg-[#07122a] border border-white/[0.07] p-3.5 space-y-1">
                  <p className="text-[11px] text-slate-400">Design Tokens</p>
                  <p className="text-slate-200">
                    Accent: <span className="font-mono">{draft.blueprint.designTokens.primaryColor}</span> · Surface:{' '}
                    <span className="font-mono">{draft.blueprint.designTokens.surfaceColor}</span>
                  </p>
                  <p className="text-slate-300">
                    Typography: {draft.blueprint.designTokens.fontPairing}
                  </p>
                </div>
                <div className="rounded-xl bg-[#07122a] border border-white/[0.07] p-3.5 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-[11px] text-slate-400">Project Docs</p>
                    <p className="text-slate-200">Export architecture spec or starter README</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleExportReadme}
                      className="px-3 py-1.5 rounded-lg border border-white/15 text-slate-200 hover:text-white hover:bg-white/10 inline-flex items-center gap-1"
                    >
                      <Download className="w-3.5 h-3.5" />
                      README.md
                    </button>
                  </div>
                </div>
              </div>
              {(draft.blueprint.mcpPlan?.length || draft.blueprint.modernCapabilities?.length) ? (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 text-xs pt-2 border-t border-white/[0.07]">
                  {draft.blueprint.mcpPlan && draft.blueprint.mcpPlan.length > 0 && (
                    <div className="rounded-xl bg-[#07122a] border border-white/[0.07] p-3.5 space-y-2">
                      <p className="text-[11px] font-semibold text-sky-300">
                        MCP Design &amp; Build Execution Plan
                      </p>
                      <div className="space-y-2">
                        {draft.blueprint.mcpPlan.map((stepItem, idx) => (
                          <div key={`${stepItem.server}-${idx}`} className="space-y-0.5">
                            <p className="font-semibold text-white">
                              {stepItem.server}{' '}
                              <span className="font-mono text-[10.5px] font-normal text-sky-300/90">
                                · {stepItem.phase}
                              </span>
                            </p>
                            <p className="text-[11px] text-slate-300">{stepItem.usage}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                  {draft.blueprint.modernCapabilities &&
                    draft.blueprint.modernCapabilities.length > 0 && (
                      <div className="rounded-xl bg-[#07122a] border border-white/[0.07] p-3.5 space-y-2">
                        <p className="text-[11px] font-semibold text-emerald-300">
                          Modern Web Standards Included
                        </p>
                        <ul className="space-y-1.5 text-[11px] text-slate-200">
                          {draft.blueprint.modernCapabilities.map((cap, idx) => (
                            <li key={`${idx}-${cap}`} className="flex items-start gap-2">
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-300 shrink-0 mt-0.5" />
                              <span>{cap}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                </div>
              ) : null}
            </section>
          )}

          {/* MCP Design & Build Hub */}
          <WebAppMcpHub
            name={draft.name}
            brief={draft.brief}
            layoutStyle={draft.layoutStyle}
            frontendStack={draft.frontendStack}
            backendStack={draft.backendStack}
            features={draft.features}
            enabledIds={draft.enabledMcpIds}
            customServers={draft.customMcpServers}
            onChangeEnabledIds={(ids) =>
              setDraft((prev) => ({ ...prev, enabledMcpIds: ids }))
            }
            onAddCustomServer={(server) =>
              setDraft((prev) => ({
                ...prev,
                customMcpServers: [server, ...prev.customMcpServers],
                enabledMcpIds: Array.from(new Set([...prev.enabledMcpIds, server.id])),
              }))
            }
            onRemoveCustomServer={(id) =>
              setDraft((prev) => ({
                ...prev,
                customMcpServers: prev.customMcpServers.filter((s) => s.id !== id),
                enabledMcpIds: prev.enabledMcpIds.filter((item) => item !== id),
              }))
            }
          />

          {/* Suggested Integrations Container */}
          <WebAppSuggestedIntegrations
            name={draft.name}
            brief={draft.brief}
            layoutStyle={draft.layoutStyle}
            frontendStack={draft.frontendStack}
            backendStack={draft.backendStack}
            features={draft.features}
            selectedIds={draft.selectedIntegrationIds}
            onToggle={(id) =>
              setDraft((prev) => ({
                ...prev,
                selectedIntegrationIds: prev.selectedIntegrationIds.includes(id)
                  ? prev.selectedIntegrationIds.filter((item) => item !== id)
                  : [...prev.selectedIntegrationIds, id],
              }))
            }
          />
        </div>
      )}

      {/* STEP 2: CREATE */}
      {step === 'create' && (
        <form onSubmit={handleCreateWebApp} className="panel-surface rounded-2xl p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-white/[0.07] pb-3">
            <div>
              <h2 className="text-base font-semibold text-white flex items-center gap-2">
                <Plus className="w-4 h-4 text-sky-300" />
                Create WebApp Project
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Register this WebApp design in ElFabriX with its stack, agents, workflow, and OpenClaw guardrails.
              </p>
            </div>
            <button
              type="button"
              onClick={handleExportReadme}
              className="px-3 py-1.5 rounded-lg text-xs border border-white/15 bg-[#07122a] text-slate-200 hover:text-white inline-flex items-center gap-1.5 shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              Download README.md
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <div className="md:col-span-2">
              <label className="block text-[11px] font-medium text-slate-300 mb-1">
                WebApp Name
              </label>
              <input
                type="text"
                required
                value={draft.name}
                onChange={(e) => setDraft((prev) => ({ ...prev, name: e.target.value }))}
                placeholder="e.g. ClientPulse Portal"
                className="w-full h-10 px-3 rounded-lg bg-[#07122a] border border-white/15 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-300 mb-1">Owner</label>
              <input
                type="text"
                value={owner}
                onChange={(e) => setOwner(e.target.value)}
                className="w-full h-10 px-3 rounded-lg bg-[#07122a] border border-white/15 text-sm text-white focus:outline-none focus:border-sky-400"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-300 mb-1">Status</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as ApplicationStatus)}
                className="w-full h-10 px-3 rounded-lg bg-[#07122a] border border-white/15 text-sm text-white focus:outline-none focus:border-sky-400"
              >
                <option value="Planning">Planning</option>
                <option value="Staging">Staging</option>
                <option value="Active">Active</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-slate-300 mb-1">
                Workflow Pipeline
              </label>
              <select
                value={workflowId}
                onChange={(e) => setWorkflowId(e.target.value)}
                className="w-full h-10 px-3 rounded-lg bg-[#07122a] border border-white/15 text-xs text-white focus:outline-none focus:border-sky-400"
              >
                {availableWorkflows.map((wf) => (
                  <option key={wf.id} value={wf.id}>
                    {wf.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-300 mb-1">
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
            <label className="block text-[11px] font-medium text-slate-300 mb-1">
              Summary
            </label>
            <textarea
              rows={2}
              value={draft.brief}
              onChange={(e) => setDraft((prev) => ({ ...prev, brief: e.target.value }))}
              placeholder="Short summary of the WebApp..."
              className="w-full px-3 py-2 rounded-lg bg-[#07122a] border border-white/15 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-400 resize-y"
            />
          </div>

          {/* Summary card of chosen design */}
          <div className="rounded-xl bg-[#07122a]/80 border border-white/[0.08] p-4 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div>
              <p className="text-slate-400">Stack</p>
              <p className="font-semibold text-white mt-0.5">
                {draft.frontendStack}
              </p>
              <p className="text-[11px] text-slate-400">{draft.backendStack}</p>
            </div>
            <div>
              <p className="text-slate-400">Design</p>
              <p className="font-semibold text-white mt-0.5">{draft.layoutStyle}</p>
              <p className="text-[11px] text-slate-400 inline-flex items-center gap-1.5 mt-0.5">
                <span className={`w-2 h-2 rounded-full ${accent.bar}`} />
                {accent.label} · {previewPages.length} pages
              </p>
            </div>
            <div>
              <p className="text-slate-400">Target URL</p>
              <p className="font-mono text-sky-300 mt-0.5 truncate">
                https://{previewSlug}.brightsolutions.website
              </p>
              <p className="text-[11px] text-emerald-300/90 mt-0.5">
                {draft.blueprint ? 'AI Blueprint attached' : 'Draft config ready'} ·{' '}
                {activeMcpServers.length} MCP server{activeMcpServers.length === 1 ? '' : 's'}
              </p>
            </div>
          </div>

          <div className="space-y-1.5">
            <p className="text-[11px] font-medium text-slate-300">Assign Build Agents</p>
            <div className="flex flex-wrap gap-2">
              {agents.map((agent) => {
                const active = selectedAgents.includes(agent.id);
                return (
                  <button
                    key={agent.id}
                    type="button"
                    onClick={() => toggleAgent(agent.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                      active
                        ? 'bg-sky-500/20 border-sky-400/50 text-sky-200'
                        : 'bg-[#07122a] border-white/10 text-slate-400 hover:text-white'
                    }`}
                  >
                    {agent.name}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-white/[0.07]">
            <div className="flex flex-col gap-1.5">
              <label className="inline-flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={placeInWebApps}
                  onChange={(e) => setPlaceInWebApps(e.target.checked)}
                  className="accent-sky-400 w-4 h-4"
                />
                <span>
                  Place finished Web Application under{' '}
                  <span className="font-semibold text-sky-300">WEB APPLICATION</span> on the left
                </span>
              </label>
              <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={deployToPortfolio}
                  onChange={(e) => setDeployToPortfolio(e.target.checked)}
                  className="accent-sky-400 w-4 h-4"
                />
                <span>
                  Also list under{' '}
                  <span className="font-semibold text-emerald-300">PORTFOLIO</span>
                </span>
              </label>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setStep('design')}
                className="px-4 py-2.5 rounded-xl text-xs font-medium border border-white/15 bg-[#07122a] text-slate-200 hover:text-white"
              >
                Back to Design
              </button>
              <button
                type="submit"
                disabled={!draft.name.trim() || creating}
                className="px-5 py-2.5 rounded-xl text-xs font-semibold bg-gradient-to-r from-blue-600 to-sky-500 text-white hover:brightness-110 disabled:opacity-45 inline-flex items-center gap-2"
              >
                <Rocket className="w-3.5 h-3.5" />
                {creating ? 'Creating…' : 'Create WebApp Project'}
              </button>
            </div>
          </div>
        </form>
      )}

      {/* STEP 3: DEPLOY */}
      {step === 'deploy' && (
        <div className="space-y-4">
          {/* Deployment Config & Checklist */}
          <section className="panel-surface rounded-2xl p-5 space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-white flex items-center gap-2">
                  <Rocket className="w-4 h-4 text-emerald-300" />
                  Deployment Target &amp; Readiness
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Configure your release environment and confirm pre-deploy checks before promoting to Production.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5 p-1 rounded-xl bg-[#07122a] border border-white/10">
                {(['Preview', 'Staging', 'Production'] as const).map((env) => (
                  <button
                    key={env}
                    type="button"
                    onClick={() => setDraft((prev) => ({ ...prev, deployEnv: env }))}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                      draft.deployEnv === env
                        ? env === 'Production'
                          ? 'bg-emerald-500 text-slate-950 font-semibold'
                          : 'bg-sky-500 text-white font-semibold'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {env}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block text-[11px] font-medium text-slate-300 mb-1">
                  Subdomain / Route Slug
                </label>
                <div className="flex items-center rounded-lg bg-[#07122a] border border-white/15 overflow-hidden">
                  <span className="px-3 text-slate-400 font-mono text-[11px]">https://</span>
                  <input
                    type="text"
                    value={draft.customDomain}
                    onChange={(e) => setDraft((prev) => ({ ...prev, customDomain: e.target.value }))}
                    placeholder={toSlug(draft.name || 'my-webapp')}
                    className="flex-1 h-9 bg-transparent text-xs font-mono text-white placeholder:text-slate-500 focus:outline-none"
                  />
                  <span className="px-3 text-slate-400 font-mono text-[11px]">.brightsolutions.website</span>
                </div>
              </div>
              <div className="rounded-xl bg-[#07122a]/80 border border-white/[0.08] px-3.5 py-2 flex items-center justify-between">
                <div>
                  <p className="text-[11px] text-slate-400">Active Release URL ({draft.deployEnv})</p>
                  <p className="font-mono text-sky-300 mt-0.5 truncate">
                    https://{draft.deployEnv === 'Production' ? previewSlug : `${draft.deployEnv.toLowerCase()}-${previewSlug}`}.brightsolutions.website
                  </p>
                </div>
                <Globe className="w-4 h-4 text-emerald-300 shrink-0" />
              </div>
            </div>

            <div className="space-y-1.5">
              <p className="text-[11px] font-medium text-slate-300">Pre-Deploy Checklist</p>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                {checklistItems.map((item, idx) => {
                  const checked = Boolean(checkedDeployItems[idx]);
                  return (
                    <button
                      key={`${idx}-${item}`}
                      type="button"
                      onClick={() =>
                        setCheckedDeployItems((prev) => ({ ...prev, [idx]: !prev[idx] }))
                      }
                      className={`text-left px-3 py-2 rounded-lg border text-xs flex items-start gap-2 transition-colors ${
                        checked
                          ? 'bg-emerald-500/10 border-emerald-400/35 text-emerald-100'
                          : 'bg-[#07122a]/70 border-white/[0.08] text-slate-300 hover:border-white/20'
                      }`}
                    >
                      <span
                        className={`w-4 h-4 rounded flex items-center justify-center shrink-0 mt-0.5 border ${
                          checked
                            ? 'bg-emerald-500 border-emerald-400 text-slate-950'
                            : 'border-white/20'
                        }`}
                      >
                        {checked && <Check className="w-3 h-3" />}
                      </span>
                      <span>{item}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          <WebAppGitHubHostingerPanel
            webapp={{
              name: draft.name,
              brief: draft.brief,
              audience: draft.audience,
              layoutStyle: draft.layoutStyle,
              frontendStack: draft.frontendStack,
              backendStack: draft.backendStack,
              accentColor: accent.hex,
              features: draft.features,
              blueprint: draft.blueprint,
              mcpConfigJson,
              mcpEnvKeys,
            }}
            activeApp={webApps.find(
              (a) => a.name.trim().toLowerCase() === draft.name.trim().toLowerCase()
            ) ?? webApps[0]}
            autoSaveEnabled={draft.githubAutoSave}
            onAutoSaveChange={(enabled) =>
              setDraft((prev) => ({ ...prev, githubAutoSave: enabled }))
            }
            onLinked={onRefreshState}
          />

          {/* Created WebApps List */}
          <section className="panel-surface rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-white">
                WebApp Projects ({webApps.length})
              </h2>
              <button
                type="button"
                onClick={() => setStep('design')}
                className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-sky-500/15 border border-sky-400/40 text-sky-200 hover:bg-sky-500/25 inline-flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                Design Another WebApp
              </button>
            </div>

            {webApps.length === 0 ? (
              <div className="py-10 text-center space-y-3">
                <p className="text-xs text-slate-400">
                  No WebApp projects created yet. Design one in step 1 and register it in step 2 to deploy it here.
                </p>
                <button
                  type="button"
                  onClick={() => setStep('design')}
                  className="px-4 py-2 rounded-lg text-xs font-semibold bg-gradient-to-r from-blue-600 to-sky-500 text-white hover:brightness-110"
                >
                  Start Designing a WebApp
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
                {webApps.map((app) => {
                  const teamNames = app.assignedAgentIds
                    .map((id) => agentNameById.get(id))
                    .filter(Boolean)
                    .join(', ');

                  return (
                    <article
                      key={app.id}
                      className="rounded-xl bg-[#07122a]/80 border border-white/[0.08] p-4 flex flex-col gap-3"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
                            <span className="font-mono text-sky-300">{app.code}</span>
                            <span>·</span>
                            <span className={`font-semibold ${STATUS_STYLE[app.status]}`}>
                              {app.status}
                            </span>
                            {app.deployedToWebApps && (
                              <span className="inline-flex items-center gap-1 text-sky-300 font-medium">
                                <Globe className="w-3 h-3" />
                                In WEB APPLICATION
                              </span>
                            )}
                            {app.deployedToPortfolio && (
                              <span className="inline-flex items-center gap-1 text-emerald-300 font-medium">
                                <CheckCircle2 className="w-3 h-3" />
                                In PORTFOLIO
                              </span>
                            )}
                          </div>
                          <h3 className="text-base font-bold text-white mt-0.5 truncate">
                            {app.name}
                          </h3>
                        </div>

                        <div className="flex flex-wrap items-center justify-end gap-1.5 shrink-0">
                          {app.deployedToWebApps && onOpenWebApp ? (
                            <button
                              type="button"
                              onClick={() => onOpenWebApp(app.id)}
                              className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-500/15 border border-emerald-400/40 text-emerald-200 hover:bg-emerald-500/25 inline-flex items-center gap-1"
                            >
                              Open
                              <ArrowUpRight className="w-3.5 h-3.5" />
                            </button>
                          ) : (
                            onToggleDeployToWebApp && (
                              <button
                                type="button"
                                onClick={() => onToggleDeployToWebApp(app.id)}
                                className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-sky-500/15 border border-sky-400/40 text-sky-200 hover:bg-sky-500/25 inline-flex items-center gap-1"
                              >
                                <Globe className="w-3 h-3" />
                                Place in WEB APPLICATION
                              </button>
                            )
                          )}
                          {!app.deployedToPortfolio && onToggleDeployToPortfolio && (
                            <button
                              type="button"
                              onClick={() => onToggleDeployToPortfolio(app.id)}
                              title="Also deploy to PORTFOLIO"
                              className="px-2.5 py-1.5 rounded-lg text-xs font-medium bg-[#0e1f44] border border-white/15 text-slate-200 hover:border-emerald-400/40 hover:text-emerald-200 inline-flex items-center gap-1"
                            >
                              <Rocket className="w-3 h-3" />
                              Portfolio
                            </button>
                          )}
                          {app.deployedToPortfolio && onOpenPortfolioApp && !app.deployedToWebApps && (
                            <button
                              type="button"
                              onClick={() => onOpenPortfolioApp(app.id)}
                              className="px-2.5 py-1.5 rounded-lg text-xs font-medium bg-emerald-500/10 border border-emerald-400/35 text-emerald-200 inline-flex items-center gap-1"
                            >
                              Portfolio
                              <ArrowUpRight className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      </div>

                      <p className="text-xs text-slate-300 leading-relaxed line-clamp-2">
                        {app.summary}
                      </p>

                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
                        <span className="inline-flex items-center gap-1 truncate">
                          <Bot className="w-3.5 h-3.5 text-sky-300 shrink-0" />
                          {teamNames || 'No agents'}
                        </span>
                        {onToggleGate8Approval && (
                          <button
                            type="button"
                            onClick={() => onToggleGate8Approval(app.id)}
                            className={`inline-flex items-center gap-1 font-medium hover:underline ${
                              app.gate8Approved ? 'text-emerald-300' : 'text-amber-300'
                            }`}
                          >
                            {app.gate8Approved ? (
                              <ShieldCheck className="w-3.5 h-3.5" />
                            ) : (
                              <ShieldAlert className="w-3.5 h-3.5" />
                            )}
                            {app.gate8Approved ? 'Gate #8 Approved' : 'Approve Gate #8'}
                          </button>
                        )}
                      </div>

                      {(app.githubRepoUrl || app.hostingerDomain) && (
                        <div className="flex flex-wrap items-center gap-3 text-[11px] pt-1">
                          {app.githubRepoUrl && (
                            <a
                              href={app.githubRepoUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-sky-300 hover:text-sky-200 font-mono truncate max-w-full"
                            >
                              <GitBranch className="w-3 h-3 shrink-0" />
                              <span className="truncate">{app.githubRepoFullName || 'GitHub Repo'}</span>
                              <ExternalLink className="w-3 h-3 shrink-0" />
                            </a>
                          )}
                          {app.hostingerDomain && (
                            <span
                              className={`inline-flex items-center gap-1 font-mono ${
                                app.hostingerStatus === 'Deployed'
                                  ? 'text-emerald-300'
                                  : 'text-amber-300'
                              }`}
                            >
                              <Globe className="w-3 h-3 shrink-0" />
                              {app.hostingerDomain}
                              {app.hostingerStatus ? ` (${app.hostingerStatus})` : ''}
                            </span>
                          )}
                        </div>
                      )}

                      <div className="flex items-center justify-between pt-2.5 border-t border-white/[0.06] text-[11px]">
                        <span className="text-slate-400">
                          Owner: {app.owner} · {app.lastRun}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onLaunch(app.id)}
                            disabled={app.status === 'Paused'}
                            className="px-2.5 py-1 rounded-md bg-emerald-500/15 border border-emerald-400/35 text-emerald-200 hover:bg-emerald-500/25 disabled:opacity-40 inline-flex items-center gap-1"
                          >
                            <Play className="w-3 h-3" />
                            Run
                          </button>
                          <button
                            type="button"
                            onClick={() => onToggleStatus(app.id)}
                            className="px-2.5 py-1 rounded-md border border-white/15 text-slate-200 hover:bg-white/10 inline-flex items-center gap-1"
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
                            aria-label={`Delete ${app.name}`}
                            className="p-1.5 rounded-md text-slate-400 hover:text-rose-300 hover:bg-rose-500/15"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
