import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpRight,
  Bot,
  CheckCircle2,
  FolderKanban,
  GitBranch,
  Loader2,
  Pause,
  Play,
  Plus,
  Rocket,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  Undo2,
} from 'lucide-react';
import {
  AGENTIC_LOOP_STEPS,
  INITIAL_OPTIONAL_INTEGRATIONS,
  OPENCLAW_SPECIALISTS,
} from '../data/openClawSpecData';
import type {
  AgentRecord,
  ApplicationStatus,
  ModelRoute,
  ProjectApplication,
  WorkflowPipeline,
} from '../types';

interface ProjectApplicationsViewProps {
  applications: ProjectApplication[];
  agents: AgentRecord[];
  workflows: WorkflowPipeline[];
  routes?: ModelRoute[];
  onUpdateRouteModel?: (id: string, model: string) => void;
  onToggleFallback?: (id: string) => void;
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
    openClawIntegrations?: string[];
    openClawSpecialists?: string[];
    gate8Approved?: boolean;
  }) => void | Promise<void>;
  onToggleStatus: (id: string) => void;
  onLaunch: (id: string) => void;
  onDelete: (id: string) => void;
  onOpenWorkflows: () => void;
  onToggleDeployToPortfolio?: (id: string) => void;
  onOpenPortfolioApp?: (id: string) => void;
}

const APP_STATUS_STYLE: Record<ApplicationStatus, string> = {
  Active: 'text-emerald-300',
  Staging: 'text-sky-300',
  Planning: 'text-violet-300',
  Paused: 'text-amber-300',
};

export function ProjectApplicationsView({
  applications,
  agents,
  workflows,
  onCreate,
  onToggleStatus,
  onLaunch,
  onDelete,
  onOpenWorkflows,
  onToggleDeployToPortfolio,
  onOpenPortfolioApp,
}: ProjectApplicationsViewProps) {
  const [name, setName] = useState('');
  const [owner, setOwner] = useState('ElFabriX');
  const [status, setStatus] = useState<ApplicationStatus>('Active');
  const [summary, setSummary] = useState('');
  const availableWorkflows = useMemo(
    () =>
      workflows.filter(
        (wf) =>
          wf.id !== 'wf-mobile-release' &&
          wf.name.toLowerCase() !== 'mobile app build & store release'
      ),
    [workflows]
  );

  const [workflowId, setWorkflowId] = useState(availableWorkflows[0]?.id ?? '');
  const [dueDate, setDueDate] = useState('30 Jan 2027');
  const [selectedAgents, setSelectedAgents] = useState<string[]>(
    agents.slice(0, 3).map((a) => a.id)
  );
  const [selectedIntegrations, setSelectedIntegrations] = useState<string[]>(() =>
    INITIAL_OPTIONAL_INTEGRATIONS.filter((i) => i.enabled).map((i) => i.name)
  );
  const [deployToPortfolio, setDeployToPortfolio] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  // Automatic description edit & enhancement state
  const [autoEnhance, setAutoEnhance] = useState(true);
  const [enhancing, setEnhancing] = useState(false);
  const [previousSummary, setPreviousSummary] = useState<string | null>(null);
  const [enhanceNotice, setEnhanceNotice] = useState<{
    kind: 'success' | 'error';
    text: string;
  } | null>(null);
  const lastEnhancedRef = useRef<string>('');
  const requestSeqRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);

  const [search, setSearch] = useState('');
  const [filterMode, setFilterMode] = useState<'all' | 'portfolio'>('all');

  const agentNameById = useMemo(() => {
    const map = new Map<string, string>();
    agents.forEach((a) => map.set(a.id, a.name));
    return map;
  }, [agents]);

  const portfolioCount = useMemo(
    () => applications.filter((a) => a.deployedToPortfolio).length,
    [applications]
  );

  const filteredApps = useMemo(() => {
    const q = search.trim().toLowerCase();
    return applications.filter((app) => {
      if (filterMode === 'portfolio' && !app.deployedToPortfolio) return false;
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
  }, [applications, search, filterMode]);

  const toggleAgent = (id: string) => {
    setSelectedAgents((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const toggleIntegration = (integrationName: string) => {
    setSelectedIntegrations((prev) =>
      prev.includes(integrationName)
        ? prev.filter((item) => item !== integrationName)
        : [...prev, integrationName]
    );
  };

  const enhanceDescription = useCallback(
    async (textToEnhance: string, isAuto: boolean) => {
      const trimmed = textToEnhance.trim();
      if (trimmed.length < (isAuto ? 12 : 4)) return;

      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      const seq = ++requestSeqRef.current;

      setEnhancing(true);
      setEnhanceNotice(null);

      try {
        const workflowName =
          workflows.find((w) => w.id === workflowId)?.name ?? '';
        const selectedNames = selectedAgents
          .map((id) => agentNameById.get(id))
          .filter((n): n is string => Boolean(n));

        const res = await fetch('/api/applications/enhance-description', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            description: trimmed,
            name: name.trim(),
            agents: selectedNames,
            workflowName,
          }),
        });

        const data = (await res.json()) as { enhanced?: string; error?: string };
        if (seq !== requestSeqRef.current) return;

        if (!res.ok || !data.enhanced) {
          setEnhanceNotice({
            kind: 'error',
            text: data.error || 'Could not enhance description right now.',
          });
          return;
        }

        const nextText = data.enhanced.trim();
        lastEnhancedRef.current = nextText;
        if (nextText !== trimmed) {
          setPreviousSummary(textToEnhance);
          setSummary(nextText);
          setEnhanceNotice({
            kind: 'success',
            text: isAuto
              ? 'Auto-edited and enhanced'
              : 'Edited and enhanced',
          });
        } else {
          setEnhanceNotice({
            kind: 'success',
            text: 'Description already looks clear',
          });
        }
      } catch (err: any) {
        if (err?.name === 'AbortError' || seq !== requestSeqRef.current) return;
        setEnhanceNotice({
          kind: 'error',
          text: 'Could not reach the enhancement service.',
        });
      } finally {
        if (seq === requestSeqRef.current) {
          setEnhancing(false);
        }
      }
    },
    [workflows, workflowId, selectedAgents, agentNameById, name]
  );

  // Debounced automatic enhancement when user pauses typing
  useEffect(() => {
    if (!autoEnhance) return;
    const trimmed = summary.trim();
    if (trimmed.length < 12) return;
    if (trimmed === lastEnhancedRef.current) return;

    const timer = window.setTimeout(() => {
      void enhanceDescription(summary, true);
    }, 1200);

    return () => window.clearTimeout(timer);
  }, [summary, autoEnhance, enhanceDescription]);

  useEffect(() => {
    return () => abortRef.current?.abort();
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || submitting) return;
    setSubmitting(true);
    try {
      await onCreate({
        name: name.trim(),
        owner: owner.trim() || 'ElFabriX',
        status,
        summary:
          summary.trim() ||
          'Multi-agent project application deployed under PORTFOLIO on this Dashboard.',
        assignedAgentIds:
          selectedAgents.length > 0 ? selectedAgents : agents.slice(0, 1).map((a) => a.id),
        workflowId: workflowId || workflows[0]?.id || '',
        budgetUsd: 1000,
        dueDate: dueDate.trim() || 'TBD',
        applicationType: 'multi',
        deployedToPortfolio: deployToPortfolio,
        openClawIntegrations: selectedIntegrations,
        openClawSpecialists: OPENCLAW_SPECIALISTS.map((s) => s.agentId),
        gate8Approved: false,
      });
      abortRef.current?.abort();
      lastEnhancedRef.current = '';
      setPreviousSummary(null);
      setEnhanceNotice(null);
      setName('');
      setSummary('');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Simple Header */}
      <section className="panel-surface rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold tracking-tight text-white">
            Multi-Agent Project Application
          </h1>
          <p className="text-xs sm:text-sm text-slate-300">
            Create a multi-agent application and deploy it straight under{' '}
            <span className="font-semibold text-sky-300">PORTFOLIO</span> in the sidebar.
          </p>
        </div>

        <div className="flex items-center gap-4 text-xs shrink-0">
          <div className="rounded-xl bg-[#07122a] border border-white/10 px-4 py-2.5 text-center">
            <p className="text-[11px] text-slate-400">Total Apps</p>
            <p className="text-lg font-bold text-white tabular-nums">{applications.length}</p>
          </div>
          <div className="rounded-xl bg-[#07122a] border border-emerald-400/30 px-4 py-2.5 text-center">
            <p className="text-[11px] text-emerald-300">In PORTFOLIO</p>
            <p className="text-lg font-bold text-emerald-300 tabular-nums">{portfolioCount}</p>
          </div>
        </div>
      </section>

      {/* Simple Create & Deploy Form */}
      <form
        onSubmit={handleSubmit}
        className="panel-surface rounded-2xl p-5 sm:p-6 space-y-4"
      >
        <div className="flex items-center gap-2">
          <Plus className="w-4 h-4 text-sky-300" />
          <h2 className="text-sm font-semibold text-white">
            Create New Multi-Agent Application
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <div className="md:col-span-2">
            <label className="block text-[11px] font-medium text-slate-300 mb-1">
              Application Name
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. SupportDesk Agents"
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
              <option value="Active">Active</option>
              <option value="Staging">Staging</option>
              <option value="Planning">Planning</option>
            </select>
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="block text-[11px] font-medium text-slate-300">
              Short Description
            </label>

            <div className="flex flex-wrap items-center gap-2 text-[11px]">
              <label className="inline-flex items-center gap-1.5 text-slate-300 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={autoEnhance}
                  onChange={(e) => setAutoEnhance(e.target.checked)}
                  className="accent-sky-400"
                />
                <span>Auto-enhance</span>
              </label>

              {previousSummary !== null && (
                <button
                  type="button"
                  onClick={() => {
                    abortRef.current?.abort();
                    lastEnhancedRef.current = previousSummary.trim();
                    setSummary(previousSummary);
                    setPreviousSummary(null);
                    setEnhanceNotice(null);
                  }}
                  className="px-2 py-1 rounded-md border border-white/15 bg-[#07122a] text-slate-300 hover:text-white inline-flex items-center gap-1"
                >
                  <Undo2 className="w-3 h-3" />
                  Undo
                </button>
              )}

              <button
                type="button"
                disabled={enhancing || summary.trim().length < 4}
                onClick={() => void enhanceDescription(summary, false)}
                className="px-2.5 py-1 rounded-md border border-sky-400/40 bg-sky-500/15 text-sky-200 hover:bg-sky-500/25 disabled:opacity-40 inline-flex items-center gap-1 font-medium transition-colors"
              >
                {enhancing ? (
                  <>
                    <Loader2 className="w-3 h-3 animate-spin" />
                    Enhancing…
                  </>
                ) : (
                  <>
                    <Sparkles className="w-3 h-3" />
                    Enhance
                  </>
                )}
              </button>
            </div>
          </div>

          <textarea
            rows={2}
            value={summary}
            onChange={(e) => {
              setSummary(e.target.value);
              if (enhanceNotice?.kind === 'success') setEnhanceNotice(null);
            }}
            placeholder="Briefly describe what this multi-agent application does…"
            className="w-full px-3 py-2 rounded-lg bg-[#07122a] border border-white/15 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-400 resize-y"
          />

          <div className="min-h-[16px] text-[11px]">
            {enhancing ? (
              <span className="text-sky-300 inline-flex items-center gap-1">
                <Loader2 className="w-3 h-3 animate-spin" />
                Editing and enhancing your description…
              </span>
            ) : enhanceNotice ? (
              <span
                className={
                  enhanceNotice.kind === 'error'
                    ? 'text-rose-300'
                    : 'text-emerald-300'
                }
              >
                {enhanceNotice.text}
              </span>
            ) : autoEnhance ? (
              <span className="text-slate-500">
                Type a draft and pause briefly — it will be edited and enhanced automatically.
              </span>
            ) : null}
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
              Target Date
            </label>
            <input
              type="text"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              placeholder="e.g. 30 Jan 2027"
              className="w-full h-10 px-3 rounded-lg bg-[#07122a] border border-white/15 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
            />
          </div>
        </div>

        {/* Agent Selection */}
        <div className="space-y-1.5">
          <p className="text-[11px] font-medium text-slate-300">Assign Agents</p>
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

        {/* OpenClaw Standards & Integrations */}
        <div className="rounded-xl bg-[#07122a]/70 border border-white/[0.08] p-3.5 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-white">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-300" />
              <span>OpenClaw Standards &amp; Integrations</span>
            </div>
            <span className="text-[11px] text-slate-400">
              {selectedIntegrations.length} selected · {OPENCLAW_SPECIALISTS.length} specialists · {AGENTIC_LOOP_STEPS.length}-step loop
            </span>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {INITIAL_OPTIONAL_INTEGRATIONS.map((integration) => {
              const active = selectedIntegrations.includes(integration.name);
              return (
                <button
                  key={integration.id}
                  type="button"
                  onClick={() => toggleIntegration(integration.name)}
                  title={`${integration.priority} · ${integration.pricing} · ${integration.compatibility}`}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-medium border transition-colors ${
                    active
                      ? 'bg-emerald-500/15 border-emerald-400/45 text-emerald-200'
                      : 'bg-[#07122a] border-white/10 text-slate-400 hover:text-white'
                  }`}
                >
                  {integration.name}
                </button>
              );
            })}
          </div>

          <p className="text-[11px] text-slate-400">
            Main Agent + 7 Specialists · {AGENTIC_LOOP_STEPS[0]} → {AGENTIC_LOOP_STEPS[AGENTIC_LOOP_STEPS.length - 1]} · Gate #8 Human Approval Enforced · Zero Hardcoded Secrets
          </p>
        </div>

        {/* Deploy Toggle + Submit */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-white/[0.07]">
          <label className="inline-flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
            <input
              type="checkbox"
              checked={deployToPortfolio}
              onChange={(e) => setDeployToPortfolio(e.target.checked)}
              className="accent-sky-400 w-4 h-4"
            />
            <span>
              Deploy immediately under{' '}
              <span className="font-semibold text-sky-300">PORTFOLIO</span> on this Dashboard
            </span>
          </label>

          <button
            type="submit"
            disabled={!name.trim() || submitting}
            className="px-5 py-2.5 rounded-xl text-xs font-semibold bg-gradient-to-r from-blue-600 to-sky-500 text-white hover:brightness-110 disabled:opacity-45 inline-flex items-center justify-center gap-2 whitespace-nowrap"
          >
            <Rocket className="w-3.5 h-3.5" />
            <span>
              {submitting
                ? 'Creating…'
                : deployToPortfolio
                ? 'Create & Deploy to Portfolio'
                : 'Create Application'}
            </span>
          </button>
        </div>
      </form>

      {/* Simple List of Applications */}
      <section className="panel-surface rounded-2xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h2 className="text-sm font-semibold text-white flex items-center gap-2">
            <FolderKanban className="w-4 h-4 text-sky-300" />
            Applications ({filteredApps.length})
          </h2>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search apps..."
                className="h-9 pl-8 pr-3 rounded-lg bg-[#07122a] border border-white/15 text-xs text-white w-44 focus:outline-none focus:border-sky-400"
              />
            </div>

            <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-[#07122a] border border-white/10">
              <button
                type="button"
                onClick={() => setFilterMode('all')}
                className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors ${
                  filterMode === 'all'
                    ? 'bg-sky-500 text-white font-semibold'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                All ({applications.length})
              </button>
              <button
                type="button"
                onClick={() => setFilterMode('portfolio')}
                className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors ${
                  filterMode === 'portfolio'
                    ? 'bg-emerald-500 text-slate-950 font-semibold'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                PORTFOLIO ({portfolioCount})
              </button>
            </div>
          </div>
        </div>

        {filteredApps.length === 0 ? (
          <div className="py-10 text-center text-xs text-slate-400">
            {filterMode === 'portfolio'
              ? 'No applications deployed to PORTFOLIO yet. Create one above or click Deploy on an existing app.'
              : 'No matching applications found.'}
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
            {filteredApps.map((app) => {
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
                        <span className={`font-semibold ${APP_STATUS_STYLE[app.status]}`}>
                          {app.status}
                        </span>
                        {app.deployedToPortfolio && (
                          <span className="inline-flex items-center gap-1 text-emerald-300 font-medium">
                            <CheckCircle2 className="w-3 h-3" />
                            In PORTFOLIO
                          </span>
                        )}
                        <span
                          className={`inline-flex items-center gap-1 font-medium ${
                            app.gate8Approved ? 'text-emerald-300' : 'text-amber-300'
                          }`}
                        >
                          <ShieldCheck className="w-3 h-3" />
                          {app.gate8Approved ? 'Gate #8 Approved' : 'Awaiting Gate #8'}
                        </span>
                      </div>
                      <h3 className="text-base font-bold text-white mt-0.5 truncate">
                        {app.name}
                      </h3>
                    </div>

                    {app.deployedToPortfolio && onOpenPortfolioApp ? (
                      <button
                        type="button"
                        onClick={() => onOpenPortfolioApp(app.id)}
                        className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-500/15 border border-emerald-400/40 text-emerald-200 hover:bg-emerald-500/25 inline-flex items-center gap-1 shrink-0"
                      >
                        Open
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      </button>
                    ) : (
                      onToggleDeployToPortfolio && (
                        <button
                          type="button"
                          onClick={() => onToggleDeployToPortfolio(app.id)}
                          className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-sky-500/15 border border-sky-400/40 text-sky-200 hover:bg-sky-500/25 inline-flex items-center gap-1 shrink-0"
                        >
                          <Rocket className="w-3 h-3" />
                          Deploy
                        </button>
                      )
                    )}
                  </div>

                  <p className="text-xs text-slate-300 leading-relaxed line-clamp-2">
                    {app.summary}
                  </p>

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-400">
                    <span className="inline-flex items-center gap-1 truncate">
                      <Bot className="w-3.5 h-3.5 text-sky-300 shrink-0" />
                      {teamNames || 'No agents'}
                    </span>
                    <button
                      type="button"
                      onClick={onOpenWorkflows}
                      className="inline-flex items-center gap-1 hover:text-sky-200 truncate"
                    >
                      <GitBranch className="w-3.5 h-3.5 text-violet-300 shrink-0" />
                      {app.workflowName}
                    </button>
                    {Array.isArray(app.openClawIntegrations) && app.openClawIntegrations.length > 0 && (
                      <span className="inline-flex items-center gap-1 text-emerald-300/90 shrink-0">
                        <ShieldCheck className="w-3.5 h-3.5" />
                        {app.openClawIntegrations.length} OpenClaw integration{app.openClawIntegrations.length === 1 ? '' : 's'}
                      </span>
                    )}
                  </div>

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
  );
}
