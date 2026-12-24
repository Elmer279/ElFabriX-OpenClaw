import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Bot,
  Calendar,
  CheckCircle2,
  Database,
  Download,
  ExternalLink,
  FileText,
  FolderKanban,
  GitBranch,
  Lock,
  Pause,
  Play,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import {
  AGENTIC_LOOP_STEPS,
  CORE_OBJECTIVES,
  INITIAL_INQUIRY_ACS,
  INITIAL_MEMORY_LAYERS,
  INITIAL_OPTIONAL_INTEGRATIONS,
  INITIAL_WORKFLOW_GATES,
  MANDATORY_DIRECTIVES,
  OPENCLAW_SPECIALISTS,
  SOURCE_PDF_PATH,
  type AcceptanceCriterion,
  type MemoryLayer,
  type OpenClawSpecialist,
  type OptionalIntegration,
  type WorkflowGate,
} from '../data/openClawSpecData';
import type {
  AgentRecord,
  ApplicationStatus,
  ProjectApplication,
  WorkflowPipeline,
} from '../types';
import { downloadCsv } from '../utils/export';
import { HeroBannerBackdrop } from './OpenClawArt';
import { SpecInputEnhancer } from './SpecInputEnhancer';

interface ProjectApplicationsViewProps {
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
  }) => void;
  onToggleStatus: (id: string) => void;
  onLaunch: (id: string) => void;
  onDelete: (id: string) => void;
  onOpenWorkflows: () => void;
}

type WorkspaceTab =
  | 'input'
  | 'overview'
  | 'integrations'
  | 'agents'
  | 'gates'
  | 'quality'
  | 'memory'
  | 'appendix'
  | 'projects';

const ACCENT_STYLES: Record<OpenClawSpecialist['accent'], { ring: string; label: string }> = {
  blue: { ring: 'border-sky-400/35 bg-sky-500/12', label: 'text-sky-300' },
  cyan: { ring: 'border-cyan-400/35 bg-cyan-500/12', label: 'text-cyan-300' },
  violet: { ring: 'border-violet-400/35 bg-violet-500/12', label: 'text-violet-300' },
  emerald: { ring: 'border-emerald-400/35 bg-emerald-500/12', label: 'text-emerald-300' },
  amber: { ring: 'border-amber-400/35 bg-amber-500/12', label: 'text-amber-300' },
  rose: { ring: 'border-rose-400/35 bg-rose-500/12', label: 'text-rose-300' },
};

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

const SPEC_STORAGE_KEY = 'elfabrix-openclaw-spec-workspace-v1';

function loadSpecWorkspace() {
  try {
    const raw = localStorage.getItem(SPEC_STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as {
      integrations?: OptionalIntegration[];
      gates?: WorkflowGate[];
      acs?: AcceptanceCriterion[];
      memory?: MemoryLayer[];
      acceptedInput?: string;
    };
  } catch {
    return null;
  }
}

export function ProjectApplicationsView({
  applications,
  agents,
  workflows,
  onCreate,
  onToggleStatus,
  onLaunch,
  onDelete,
  onOpenWorkflows,
}: ProjectApplicationsViewProps) {
  const cached = useMemo(() => loadSpecWorkspace(), []);

  const [tab, setTab] = useState<WorkspaceTab>('overview');
  const [acceptedInput, setAcceptedInput] = useState(cached?.acceptedInput ?? '');
  const [integrations, setIntegrations] = useState<OptionalIntegration[]>(
    cached?.integrations ?? INITIAL_OPTIONAL_INTEGRATIONS
  );
  const [gates, setGates] = useState<WorkflowGate[]>(cached?.gates ?? INITIAL_WORKFLOW_GATES);
  const [acs, setAcs] = useState<AcceptanceCriterion[]>(cached?.acs ?? INITIAL_INQUIRY_ACS);
  const [memoryLayers, setMemoryLayers] = useState<MemoryLayer[]>(
    cached?.memory ?? INITIAL_MEMORY_LAYERS
  );

  // Drawers & Modals
  const [selectedSpecialist, setSelectedSpecialist] = useState<OpenClawSpecialist | null>(null);
  const [appendixSearch, setAppendixSearch] = useState('');
  const [newMemoryLayerId, setNewMemoryLayerId] = useState(INITIAL_MEMORY_LAYERS[0].id);
  const [newMemoryTitle, setNewMemoryTitle] = useState('');
  const [newMemoryDetail, setNewMemoryDetail] = useState('');

  // Portfolio Projects tab state
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'All' | ApplicationStatus>('All');
  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState('');
  const [owner, setOwner] = useState('ElFabriX');
  const [status, setStatus] = useState<ApplicationStatus>('Planning');
  const [summary, setSummary] = useState('');
  const [workflowId, setWorkflowId] = useState(workflows[0]?.id ?? '');
  const [budgetUsd, setBudgetUsd] = useState(1200);
  const [dueDate, setDueDate] = useState('30 Jan 2027');
  const [selectedAgents, setSelectedAgents] = useState<string[]>(
    agents.slice(0, 3).map((a) => a.id)
  );

  const persistWorkspace = (patch: Partial<NonNullable<ReturnType<typeof loadSpecWorkspace>>>) => {
    try {
      const next = {
        integrations,
        gates,
        acs,
        memory: memoryLayers,
        acceptedInput,
        ...patch,
      };
      localStorage.setItem(SPEC_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors
    }
  };

  const toggleIntegration = (id: string) => {
    const next = integrations.map((item) =>
      item.id === id ? { ...item, enabled: !item.enabled } : item
    );
    setIntegrations(next);
    persistWorkspace({ integrations: next });
  };

  const advanceGate = (stage: number) => {
    const next: WorkflowGate[] = gates.map((g) => {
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
    const order: AcceptanceCriterion['verdict'][] = ['Pending', 'Pass', 'Blocked'];
    const labelMap: Record<AcceptanceCriterion['verdict'], AcceptanceCriterion['label']> = {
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
      id: `mem-${Date.now()}`,
      title: newMemoryTitle.trim(),
      detail: newMemoryDetail.trim(),
      verified: true,
      date: new Date().toISOString().slice(0, 10),
    };
    const next = memoryLayers.map((layer) =>
      layer.id === newMemoryLayerId
        ? { ...layer, entries: [entry, ...layer.entries] }
        : layer
    );
    setMemoryLayers(next);
    persistWorkspace({ memory: next });
    setNewMemoryTitle('');
    setNewMemoryDetail('');
  };

  // Stats
  const enabledIntegrations = integrations.filter((i) => i.enabled).length;
  const completedGates = gates.filter((g) => g.status === 'Completed').length;
  const passedAcs = acs.filter((a) => a.verdict === 'Pass').length;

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

  const filteredAppendix = useMemo(() => {
    const q = appendixSearch.trim().toLowerCase();
    if (!q) return OPENCLAW_SPECIALISTS;
    return OPENCLAW_SPECIALISTS.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.agentId.toLowerCase().includes(q) ||
        s.soul.toLowerCase().includes(q) ||
        s.firstAssignment.toLowerCase().includes(q) ||
        s.tools.toLowerCase().includes(q)
    );
  }, [appendixSearch]);

  const agentNameById = useMemo(() => {
    const map = new Map<string, string>();
    agents.forEach((a) => map.set(a.id, a.name));
    return map;
  }, [agents]);

  const tabs: { id: WorkspaceTab; label: string }[] = [
    { id: 'overview', label: 'B. Overview' },
    { id: 'input', label: 'A. User Input' },
    { id: 'integrations', label: 'C. Integrations' },
    { id: 'agents', label: 'D. Specialist Agents' },
    { id: 'gates', label: 'E. Gates' },
    { id: 'quality', label: 'F. QA & AC1–AC8' },
    { id: 'memory', label: 'G. Memory' },
    { id: 'appendix', label: 'H. Final & Appendix A' },
    { id: 'projects', label: `Projects (${applications.length})` },
  ];

  const handleProjectSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    onCreate({
      name: name.trim(),
      owner: owner.trim() || 'ElFabriX',
      status,
      summary:
        summary.trim() ||
        'Coordinated multi-agent application orchestrated through ElFabriX - OpenClaw.',
      assignedAgentIds:
        selectedAgents.length > 0 ? selectedAgents : agents.slice(0, 1).map((a) => a.id),
      workflowId: workflowId || workflows[0]?.id || '',
      budgetUsd: Math.max(200, budgetUsd),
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
          <p className="text-xs font-medium text-sky-200/90">
            Complete Implementation Instructions · Sections 1–12 &amp; Appendix A
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white mt-1">
            Multi-Agent Project Application
          </h1>
          <p className="text-xs sm:text-[13px] text-slate-200/90 mt-1.5 leading-relaxed">
            Fully Agentic AI Project Development System — Main Agent · AI-enhanced user input · Optional integrations · Six OpenClaw specialist agents · Inquiry Desk reference implementation.
          </p>
        </div>

        <div className="relative z-10 flex flex-wrap items-center gap-2 shrink-0">
          <a
            href={SOURCE_PDF_PATH}
            target="_blank"
            rel="noopener noreferrer"
            className="px-3.5 py-2 rounded-lg text-xs font-semibold bg-[#081533]/85 border border-sky-300/35 text-sky-100 hover:bg-[#0e2452] inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <FileText className="w-3.5 h-3.5" />
            Source PDF
            <ExternalLink className="w-3 h-3 opacity-80" />
          </a>
          <button
            type="button"
            onClick={() => {
              setTab('projects');
              setCreateOpen(true);
            }}
            className="px-4 py-2 rounded-lg text-xs font-semibold bg-gradient-to-r from-blue-600 to-sky-500 text-white hover:brightness-110 inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            New Application
          </button>
        </div>
      </div>

      {/* 4 Signature KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <button
          type="button"
          onClick={() => setTab('agents')}
          className="kpi-blue rounded-2xl p-4 text-left hover:-translate-y-0.5 transition-transform"
        >
          <p className="text-[11.5px] font-medium text-slate-200/90">OpenClaw Specialists</p>
          <p className="text-2xl font-bold text-white tabular-nums mt-1">
            {OPENCLAW_SPECIALISTS.length}
          </p>
          <p className="text-[11px] text-sky-200/80 mt-0.5">Distinct workspaces &amp; policies</p>
        </button>

        <button
          type="button"
          onClick={() => setTab('gates')}
          className="kpi-emerald rounded-2xl p-4 text-left hover:-translate-y-0.5 transition-transform"
        >
          <p className="text-[11.5px] font-medium text-slate-200/90">Acceptance Gates</p>
          <p className="text-2xl font-bold text-white tabular-nums mt-1">
            {completedGates} / {gates.length}
          </p>
          <p className="text-[11px] text-emerald-200/80 mt-0.5">Stages completed (human gate #8)</p>
        </button>

        <button
          type="button"
          onClick={() => setTab('integrations')}
          className="kpi-purple rounded-2xl p-4 text-left hover:-translate-y-0.5 transition-transform"
        >
          <p className="text-[11.5px] font-medium text-slate-200/90">Optional Integrations</p>
          <p className="text-2xl font-bold text-white tabular-nums mt-1">
            {enabledIntegrations} / {integrations.length}
          </p>
          <p className="text-[11px] text-violet-200/80 mt-0.5">Enabled with cost transparency</p>
        </button>

        <button
          type="button"
          onClick={() => setTab('quality')}
          className="kpi-amber rounded-2xl p-4 text-left hover:-translate-y-0.5 transition-transform"
        >
          <p className="text-[11.5px] font-medium text-slate-200/90">Inquiry Desk AC1–AC8</p>
          <p className="text-2xl font-bold text-white tabular-nums mt-1">
            {passedAcs} / {acs.length}
          </p>
          <p className="text-[11px] text-amber-200/80 mt-0.5">Verified acceptance criteria</p>
        </button>
      </div>

      {/* Section 10 Main Agent Dashboard Navigation Bar (A–H + Projects) */}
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

      {/* TAB A: Intelligent User Input */}
      {tab === 'input' && (
        <SpecInputEnhancer
          acceptedText={acceptedInput}
          onAccepted={(text) => {
            setAcceptedInput(text);
            persistWorkspace({ acceptedInput: text });
          }}
        />
      )}

      {/* TAB B: Project Overview (Sections 1, 3, 4, 11.1) */}
      {tab === 'overview' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
            {/* Core System Objective */}
            <section className="xl:col-span-7 panel-surface rounded-2xl p-5 space-y-4">
              <div>
                <h2 className="text-base font-semibold text-white">
                  1. Core System Objective
                </h2>
                <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                  Develop a centralized, user-driven, fully agentic AI development and orchestration platform. The user&apos;s original input is the authoritative requirements source. The system preserves that input, automatically produces a professional standardized version, proposes optional integrations, delegates work to specialized agents, verifies outputs, and prepares release materials under human approval.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {CORE_OBJECTIVES.map((item, i) => (
                  <div
                    key={i}
                    className="p-3 rounded-xl bg-[#07122a] border border-white/[0.08] text-xs text-slate-200 leading-relaxed"
                  >
                    <span className="font-mono text-sky-300 mr-1.5">0{i + 1}.</span>
                    {item}
                  </div>
                ))}
              </div>
            </section>

            {/* Initial Project Description (11.1) */}
            <section className="xl:col-span-5 panel-surface rounded-2xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold text-white">
                  11.1 Initial Project Description
                </h2>
                <span className="text-[11px] font-medium text-sky-300">Auto-Generated</span>
              </div>
              <div className="divide-y divide-white/[0.06] text-xs">
                <div className="py-2 flex justify-between gap-4">
                  <span className="text-slate-400">Title</span>
                  <span className="text-white font-semibold text-right">
                    Inquiry Desk Reference Project
                  </span>
                </div>
                <div className="py-2 flex justify-between gap-4">
                  <span className="text-slate-400">Architecture</span>
                  <span className="text-slate-200 text-right">
                    Main Agent + 6 OpenClaw Specialists
                  </span>
                </div>
                <div className="py-2 flex justify-between gap-4">
                  <span className="text-slate-400">Core Modules</span>
                  <span className="text-slate-200 text-right">
                    Importer · Classifier · Drafts · Store · Sender · Report
                  </span>
                </div>
                <div className="py-2 flex justify-between gap-4">
                  <span className="text-slate-400">States</span>
                  <span className="font-mono text-emerald-300 text-right">
                    new → drafted → approved → sent
                  </span>
                </div>
                <div className="py-2 flex justify-between gap-4">
                  <span className="text-slate-400">Security</span>
                  <span className="text-slate-200 text-right">
                    Parameterized SQL · Human Approval Gate
                  </span>
                </div>
                <div className="py-2 flex justify-between gap-4">
                  <span className="text-slate-400">Deliverables</span>
                  <span className="font-mono text-sky-300 text-right">
                    01_plan → 06_handover.md
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setTab('input')}
                className="w-full py-2 rounded-lg text-xs font-semibold bg-sky-500/18 border border-sky-400/35 text-sky-200 hover:bg-sky-500/28 transition-colors"
              >
                Open User Input &amp; Standardization
              </button>
            </section>
          </div>

          {/* Section 3: Agentic Execution Loop */}
          <section className="panel-surface rounded-2xl p-5 space-y-4">
            <div>
              <h2 className="text-base font-semibold text-white">
                3. Fully Agentic AI Architecture
              </h2>
              <p className="text-xs text-slate-400 mt-1">
                Every task records objective, owner, inputs, plan, dependencies, authorized tools, execution history, memory, outputs, tests, and completion status. Human authorization is mandatory for sensitive actions, paid services, external sends, deployment, and release.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {AGENTIC_LOOP_STEPS.map((step, idx) => (
                <React.Fragment key={step}>
                  <div className="px-3.5 py-2 rounded-xl bg-[#081634] border border-sky-400/25 text-xs font-semibold text-white">
                    <span className="font-mono text-sky-300 mr-1.5">{idx + 1}.</span>
                    {step}
                  </div>
                  {idx < AGENTIC_LOOP_STEPS.length - 1 && (
                    <ArrowRight className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                  )}
                </React.Fragment>
              ))}
            </div>
          </section>

          {/* Quick Preview of the 6 OpenClaw Agents */}
          <section className="panel-surface rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-white">
                4. Central Main Agent &amp; OpenClaw Specialist Structure
              </h2>
              <button
                type="button"
                onClick={() => setTab('agents')}
                className="text-xs font-medium text-sky-300 hover:text-sky-200 inline-flex items-center gap-1"
              >
                Inspect All Specs <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {OPENCLAW_SPECIALISTS.map((sp) => (
                <button
                  key={sp.id}
                  type="button"
                  onClick={() => setSelectedSpecialist(sp)}
                  className="text-left p-4 rounded-xl bg-[#07122a] border border-white/[0.08] hover:border-sky-400/40 transition-colors"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-white">{sp.name}</span>
                    <span className={`font-mono text-[11px] ${ACCENT_STYLES[sp.accent].label}`}>
                      {sp.agentId}
                    </span>
                  </div>
                  <p className="text-[11.5px] text-slate-400 mt-1 line-clamp-2">{sp.soul}</p>
                  <p className="text-[11px] text-sky-300/90 mt-2 font-mono truncate">
                    Output: {sp.output}
                  </p>
                </button>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* TAB C: Optional Integration Recommendations (Section 6) */}
      {tab === 'integrations' && (
        <div className="space-y-4">
          <div className="panel-surface rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-white">
                6. Automatic Optional Integration Recommendations
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Transparent compatibility, pricing, security, and agent assignment. No paid services or external actions activate without user consent.
              </p>
            </div>
            <span className="text-xs font-mono tabular-nums text-emerald-300">
              {enabledIntegrations} of {integrations.length} enabled
            </span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {integrations.map((intg) => (
              <section key={intg.id} className="panel-surface rounded-2xl p-5 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
                      <span className="text-sky-300 font-medium">{intg.category}</span>
                      <span aria-hidden="true">·</span>
                      <span
                        className={
                          intg.compatibility === 'Verified'
                            ? 'text-emerald-300 font-medium'
                            : 'text-amber-300 font-medium'
                        }
                      >
                        {intg.compatibility}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{intg.pricing}</span>
                      <span aria-hidden="true">·</span>
                      <span className="text-violet-300 font-medium">{intg.priority}</span>
                    </div>
                    <h3 className="text-base font-bold text-white mt-1">{intg.name}</h3>
                    <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                      {intg.description}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => toggleIntegration(intg.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold border whitespace-nowrap shrink-0 transition-colors ${
                      intg.enabled
                        ? 'bg-emerald-500/20 border-emerald-400/45 text-emerald-200'
                        : 'bg-[#07122a] border-white/15 text-slate-300 hover:text-white'
                    }`}
                  >
                    {intg.enabled ? 'Enabled' : 'Disabled'}
                  </button>
                </div>

                <div className="grid grid-cols-1 gap-1.5 text-xs pt-2 border-t border-white/[0.07]">
                  <p className="text-slate-300">
                    <span className="text-slate-400">Purpose:</span> {intg.purpose}
                  </p>
                  <p className="text-slate-300">
                    <span className="text-slate-400">Recommended use:</span> {intg.recommendedUse}
                  </p>
                  <p className="text-slate-300">
                    <span className="text-slate-400">Agents:</span>{' '}
                    <span className="font-mono text-[11px] text-sky-300">
                      {intg.assignedAgents.join(', ')}
                    </span>
                  </p>
                  <p className="text-slate-300">
                    <span className="text-slate-400">Requirements:</span>{' '}
                    {intg.technicalRequirements}
                  </p>
                  <p className="text-slate-300">
                    <span className="text-slate-400">Security:</span> {intg.securityNotes}
                  </p>
                  <p className="text-slate-300">
                    <span className="text-slate-400">Config:</span>{' '}
                    <span className="font-mono text-[11px] text-slate-200">
                      {intg.configuration}
                    </span>
                  </p>
                </div>
              </section>
            ))}
          </div>
        </div>
      )}

      {/* TAB D: 6 OpenClaw Specialist Agents (Section 5 & Appendix A) */}
      {tab === 'agents' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {OPENCLAW_SPECIALISTS.map((sp) => {
            const accent = ACCENT_STYLES[sp.accent];
            return (
              <section key={sp.id} className="panel-surface rounded-2xl p-5 flex flex-col gap-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <span className={`font-mono text-[11.5px] font-semibold ${accent.label}`}>
                      {sp.agentId}
                    </span>
                    <h2 className="text-lg font-bold text-white mt-0.5">{sp.name}</h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedSpecialist(sp)}
                    className={`px-3 py-1.5 rounded-lg border text-xs font-medium whitespace-nowrap ${accent.ring} text-white hover:brightness-110`}
                  >
                    Full Spec
                  </button>
                </div>

                <p className="text-xs text-slate-200 leading-relaxed">{sp.soul}</p>

                <div className="divide-y divide-white/[0.06] text-[11.5px]">
                  <div className="py-2">
                    <span className="text-slate-400">Model: </span>
                    <span className="text-slate-100">{sp.modelSettings}</span>
                  </div>
                  <div className="py-2">
                    <span className="text-slate-400">Tools: </span>
                    <span className="font-mono text-sky-200">{sp.tools}</span>
                  </div>
                  <div className="py-2">
                    <span className="text-slate-400">Permissions: </span>
                    <span className="text-amber-200">{sp.permissions}</span>
                  </div>
                  <div className="py-2">
                    <span className="text-slate-400">Output: </span>
                    <span className="font-mono text-emerald-300">{sp.output}</span>
                  </div>
                  <div className="py-2">
                    <span className="text-slate-400">Never: </span>
                    <span className="text-rose-200">{sp.never}</span>
                  </div>
                </div>
              </section>
            );
          })}
        </div>
      )}

      {/* TAB E: Workflow & Acceptance Gates (Section 8) */}
      {tab === 'gates' && (
        <div className="panel-surface rounded-2xl p-5 space-y-4">
          <div>
            <h2 className="text-base font-semibold text-white">
              8. Workflow and Acceptance Gates (Stages 1–9)
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              No stage starts without its inputs. Failed acceptance criteria block completion. No agent may approve its own restricted work.
            </p>
          </div>

          <div className="divide-y divide-white/[0.07]">
            {gates.map((gate) => {
              const prevComplete =
                gate.stage === 1 || gates.find((g) => g.stage === gate.stage - 1)?.status === 'Completed';
              return (
                <div
                  key={gate.stage}
                  className="py-4 flex flex-col md:flex-row md:items-center justify-between gap-4"
                >
                  <div className="flex items-start gap-3.5 min-w-0">
                    <div
                      className={`w-10 h-10 rounded-xl border flex items-center justify-center font-mono text-sm font-bold shrink-0 ${
                        gate.status === 'Completed'
                          ? 'bg-emerald-500/20 border-emerald-400/45 text-emerald-300'
                          : gate.requiresHumanApproval
                          ? 'bg-amber-500/20 border-amber-400/45 text-amber-300'
                          : gate.status === 'In Progress'
                          ? 'bg-sky-500/20 border-sky-400/45 text-sky-300'
                          : 'bg-[#07122a] border-white/10 text-slate-400'
                      }`}
                    >
                      {gate.stage}
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-semibold text-white text-sm">{gate.title}</span>
                        <span className="font-mono text-sky-300">{gate.owner}</span>
                        {gate.requiresHumanApproval && (
                          <span className="inline-flex items-center gap-1 text-amber-300 font-medium">
                            <Lock className="w-3 h-3" /> Human Approval Required
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-300 mt-1">{gate.summary}</p>
                      <p className="text-[11px] text-slate-400 mt-1">
                        Output: <span className="font-mono text-slate-200">{gate.expectedOutput}</span>
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <span
                      className={`text-xs font-semibold ${
                        gate.status === 'Completed'
                          ? 'text-emerald-300'
                          : gate.status === 'Awaiting Approval'
                          ? 'text-amber-300'
                          : gate.status === 'In Progress'
                          ? 'text-sky-300'
                          : 'text-slate-400'
                      }`}
                    >
                      {gate.status}
                    </span>

                    {gate.status !== 'Completed' && (
                      <button
                        type="button"
                        disabled={!prevComplete}
                        onClick={() => advanceGate(gate.stage)}
                        className="px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-sky-500/20 border border-sky-400/40 text-sky-200 hover:bg-sky-500/30 disabled:opacity-40 whitespace-nowrap"
                      >
                        {gate.requiresHumanApproval ? 'Approve Release' : 'Mark Complete'}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB F: Quality Assurance & Inquiry Desk AC1–AC8 (Section 9) */}
      {tab === 'quality' && (
        <div className="space-y-4">
          <div className="panel-surface rounded-2xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-white">
                9. Inquiry Desk Reference Project — AC1–AC8 Matrix
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Proposed coverage mapped by office-director: CSV importer, classifier, template drafts, SQLite store, approval enforcement, sender, and reporting. Click any verdict to toggle.
              </p>
            </div>
            <span className="text-xs font-mono text-amber-300 shrink-0">
              new → drafted → approved → sent
            </span>
          </div>

          <div className="panel-surface rounded-2xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-white/[0.08] text-slate-400 font-medium">
                    <th className="px-5 py-3">AC</th>
                    <th className="px-4 py-3">Category</th>
                    <th className="px-4 py-3">Requirement &amp; Edge Cases</th>
                    <th className="px-4 py-3">Owner</th>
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
                        {ac.owner}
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

      {/* TAB G: Memory & Knowledge Management (Section 7) */}
      {tab === 'memory' && (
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
                placeholder="Evidence, source URL, or decision rationale"
                className="px-3 py-2 rounded-lg bg-[#07122a] border border-white/15 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
              />
            </div>
            <div className="flex justify-end">
              <button
                type="submit"
                className="px-4 py-2 rounded-lg text-xs font-semibold bg-gradient-to-r from-blue-600 to-sky-500 text-white hover:brightness-110"
              >
                Save Record
              </button>
            </div>
          </form>
        </div>
      )}

      {/* TAB H: Final Overview (11.2), Mandatory Directive (12), & Verbatim Appendix A */}
      {tab === 'appendix' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Section 12 Mandatory Implementation Directive */}
            <section className="panel-surface rounded-2xl p-5 space-y-3">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-300" />
                <h2 className="text-base font-semibold text-white">
                  12. Mandatory Implementation Directive
                </h2>
              </div>
              <ul className="space-y-2 text-xs text-slate-200">
                {MANDATORY_DIRECTIVES.map((item, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-300 shrink-0 mt-0.5" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </section>

            {/* Section 11.2 Final Project Overview + PDF Download */}
            <section className="panel-surface rounded-2xl p-5 flex flex-col justify-between gap-4">
              <div className="space-y-2">
                <h2 className="text-base font-semibold text-white">
                  11.2 Final Project Description &amp; Source PDF
                </h2>
                <p className="text-xs text-slate-300 leading-relaxed">
                  Final descriptions must be generated strictly from verified artifacts — distinguishing <strong className="text-white">proposed</strong>, <strong className="text-white">pending</strong>, <strong className="text-white">implemented</strong>, <strong className="text-white">tested</strong>, and <strong className="text-white">verified</strong> items.
                </p>
                <div className="pt-2 text-xs text-slate-300 space-y-1 tabular-nums">
                  <p>Completed Gates: {completedGates} / {gates.length}</p>
                  <p>Verified ACs: {passedAcs} / {acs.length}</p>
                  <p>Enabled Integrations: {enabledIntegrations} / {integrations.length}</p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-white/[0.08]">
                <a
                  href={SOURCE_PDF_PATH}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-4 py-2 rounded-lg text-xs font-semibold bg-gradient-to-r from-blue-600 to-sky-500 text-white hover:brightness-110 inline-flex items-center gap-1.5"
                >
                  <FileText className="w-3.5 h-3.5" />
                  Open Full 10-Page PDF
                </a>
                <a
                  href={SOURCE_PDF_PATH}
                  download
                  className="px-3.5 py-2 rounded-lg text-xs font-medium bg-[#0e1f44] border border-white/15 text-slate-200 hover:bg-white/10 inline-flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download PDF
                </a>
              </div>
            </section>
          </div>

          {/* Complete Appendix A Searchable Archive */}
          <section className="panel-surface rounded-2xl p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-white">
                  Appendix A. Complete OpenClaw Agent Specifications
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Reproduces OpenClaw_Agent_Specs.md declarations verbatim for all six specialists.
                </p>
              </div>
              <div className="relative w-full sm:w-64">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={appendixSearch}
                  onChange={(e) => setAppendixSearch(e.target.value)}
                  placeholder="Search specs, tools, CLI..."
                  className="w-full h-9 pl-9 pr-3 rounded-lg bg-[#07122a] border border-white/15 text-xs text-white placeholder:text-slate-400 focus:outline-none focus:border-sky-400"
                />
              </div>
            </div>

            <div className="space-y-4">
              {filteredAppendix.map((sp) => (
                <article
                  key={sp.id}
                  className="rounded-xl bg-[#07122a] border border-white/[0.09] p-5 space-y-3"
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <h3 className="text-base font-bold text-white">
                      {sp.name}{' '}
                      <span className="font-mono text-sm text-sky-300 font-medium">
                        ({sp.agentId})
                      </span>
                    </h3>
                    <span className="font-mono text-[11px] text-emerald-300">{sp.output}</span>
                  </div>
                  <p className="text-xs text-slate-200 leading-relaxed">
                    <strong className="text-slate-400">Soul:</strong> {sp.soul}
                  </p>
                  <p className="text-xs text-slate-200 leading-relaxed">
                    <strong className="text-slate-400">Job description:</strong> {sp.jobDescription}
                  </p>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-1.5 text-[11.5px] pt-2 border-t border-white/[0.06]">
                    <div><strong className="text-slate-400">Model &amp; settings:</strong> <span className="text-slate-200">{sp.modelSettings}</span></div>
                    <div><strong className="text-slate-400">Tools:</strong> <span className="font-mono text-sky-200">{sp.tools}</span></div>
                    <div><strong className="text-slate-400">Skills:</strong> <span className="font-mono text-slate-200">{sp.skills}</span></div>
                    <div><strong className="text-slate-400">Memory:</strong> <span className="text-slate-200">{sp.memory}</span></div>
                    <div><strong className="text-slate-400">MCP:</strong> <span className="text-slate-200">{sp.mcp}</span></div>
                    <div><strong className="text-slate-400">Plugins:</strong> <span className="text-slate-200">{sp.plugins}</span></div>
                    <div><strong className="text-slate-400">Integrations:</strong> <span className="text-slate-200">{sp.integrations}</span></div>
                    <div><strong className="text-slate-400">CLI:</strong> <span className="font-mono text-slate-200">{sp.cli}</span></div>
                    <div><strong className="text-slate-400">Connectors:</strong> <span className="text-slate-200">{sp.connectors}</span></div>
                    <div><strong className="text-slate-400">API:</strong> <span className="text-slate-200">{sp.api}</span></div>
                    <div><strong className="text-slate-400">Permissions:</strong> <span className="text-amber-200">{sp.permissions}</span></div>
                    <div><strong className="text-slate-400">Success measure:</strong> <span className="text-emerald-200">{sp.successMeasure}</span></div>
                    <div className="md:col-span-2"><strong className="text-slate-400">Never:</strong> <span className="text-rose-200">{sp.never}</span></div>
                    <div className="md:col-span-2"><strong className="text-slate-400">First assignment:</strong> <span className="text-slate-200">{sp.firstAssignment}</span></div>
                  </div>
                </article>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* TAB: Portfolio Multi-Agent Project Applications */}
      {tab === 'projects' && (
        <div className="space-y-4">
          <div className="panel-surface rounded-2xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-sm">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search project applications..."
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
                    'elfabrix-project-applications.csv',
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
              const teamNames = app.assignedAgentIds
                .map((id) => agentNameById.get(id))
                .filter(Boolean)
                .join(' · ');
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
                      <Play className="w-3.5 h-3.5" /> Launch Run
                    </button>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs tabular-nums">
                      <span className="text-slate-300 font-medium">Delivery Progress</span>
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
                      <span className="truncate">{teamNames || 'No agents'}</span>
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

      {/* Specialist Verbatim Specification Drawer */}
      {selectedSpecialist && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/65 backdrop-blur-xs">
          <div
            className="flex-1"
            onClick={() => setSelectedSpecialist(null)}
            aria-hidden="true"
          />
          <aside className="w-full max-w-lg bg-[#0a1632] border-l border-sky-400/25 h-full flex flex-col shadow-2xl">
            <div className="flex items-start justify-between px-6 py-5 border-b border-white/[0.08]">
              <div>
                <p className="font-mono text-xs text-sky-300">{selectedSpecialist.agentId}</p>
                <h2 className="text-xl font-bold text-white mt-0.5">{selectedSpecialist.name}</h2>
              </div>
              <button
                type="button"
                onClick={() => setSelectedSpecialist(null)}
                aria-label="Close specification"
                className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/10"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto px-6 py-5 space-y-3 text-xs leading-relaxed">
              {[
                ['Soul', selectedSpecialist.soul],
                ['Job description', selectedSpecialist.jobDescription],
                ['Model and settings', selectedSpecialist.modelSettings],
                ['Tools', selectedSpecialist.tools],
                ['Skills', selectedSpecialist.skills],
                ['Memory', selectedSpecialist.memory],
                ['MCP', selectedSpecialist.mcp],
                ['Plugins', selectedSpecialist.plugins],
                ['Integrations', selectedSpecialist.integrations],
                ['CLI', selectedSpecialist.cli],
                ['Connectors', selectedSpecialist.connectors],
                ['API', selectedSpecialist.api],
                ['Permissions', selectedSpecialist.permissions],
                ['Output', selectedSpecialist.output],
                ['Success measure', selectedSpecialist.successMeasure],
                ['Never', selectedSpecialist.never],
                ['First assignment', selectedSpecialist.firstAssignment],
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

      {/* New Application Modal */}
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
                  New Multi-Agent Project Application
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
                    Application Name
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. SupportDesk Copilot"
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
                  min={200}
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
              <div className="flex flex-wrap gap-2">
                {agents.map((ag) => (
                  <button
                    key={ag.id}
                    type="button"
                    onClick={() =>
                      setSelectedAgents((prev) =>
                        prev.includes(ag.id) ? prev.filter((x) => x !== ag.id) : [...prev, ag.id]
                      )
                    }
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border ${
                      selectedAgents.includes(ag.id)
                        ? 'bg-sky-500/20 border-sky-400/50 text-sky-200'
                        : 'bg-[#07122a] border-white/10 text-slate-400'
                    }`}
                  >
                    {ag.name} · {ag.role}
                  </button>
                ))}
              </div>
              <textarea
                rows={3}
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                placeholder="Application objective..."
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
                  Create Application
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
