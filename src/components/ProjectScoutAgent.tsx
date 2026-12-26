import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Compass,
  ExternalLink,
  Globe,
  Layers,
  Link2,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type { AgentRecord, ApplicationStatus, ProjectApplication, WorkflowPipeline } from '../types';

export interface ScoutSource {
  title: string;
  url: string;
}

export interface ScoutedProject {
  id: string;
  name: string;
  kind: 'unique' | 'hybrid';
  description: string;
  combinedFrom: string[];
  workflowName: string;
  suggestedAgents: string[];
  estimatedBudgetUsd: number;
  sourceUrls: ScoutSource[];
}

interface ScoutRunResult {
  searchedAt: string;
  query: string;
  mode: 'mixed' | 'unique' | 'hybrid';
  searchSummary: string;
  webSources: ScoutSource[];
  projects: ScoutedProject[];
}

interface ProjectScoutAgentProps {
  applications: ProjectApplication[];
  agents: AgentRecord[];
  workflows: WorkflowPipeline[];
  onAddProject: (draft: {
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
    sourceUrls?: ScoutSource[];
  }) => void | Promise<void>;
}

const SCOUT_STORAGE_KEY = 'elfabrix-openclaw-project-scout-v1';

function safeExternalUrl(url: string): string | null {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:'
      ? parsed.toString()
      : null;
  } catch {
    return null;
  }
}

function loadSavedScout(): ScoutRunResult | null {
  try {
    const raw = localStorage.getItem(SCOUT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ScoutRunResult;
    if (!parsed || !Array.isArray(parsed.projects)) return null;
    return parsed;
  } catch {
    return null;
  }
}

function saveScout(result: ScoutRunResult | null) {
  try {
    if (!result) {
      localStorage.removeItem(SCOUT_STORAGE_KEY);
      return;
    }
    localStorage.setItem(SCOUT_STORAGE_KEY, JSON.stringify(result));
  } catch {
    // Ignore storage quota errors
  }
}

export function ProjectScoutAgent({
  applications,
  agents,
  workflows,
  onAddProject,
}: ProjectScoutAgentProps) {
  const [query, setQuery] = useState('');
  const [targetUrlsInput, setTargetUrlsInput] = useState('');
  const [mode, setMode] = useState<'mixed' | 'unique' | 'hybrid'>('mixed');
  const [count, setCount] = useState<number>(3);
  const [autoAdd, setAutoAdd] = useState<boolean>(true);
  const [isSearching, setIsSearching] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [lastRun, setLastRun] = useState<ScoutRunResult | null>(() => loadSavedScout());

  const existingNamesSet = useMemo(
    () => new Set(applications.map((a) => a.name.trim().toLowerCase())),
    [applications]
  );

  const pickAgentIds = (suggested: ScoutedProject): string[] => {
    if (agents.length === 0) return [];
    const keywords = suggested.suggestedAgents.map((s) => s.toLowerCase());
    const matched = agents.filter((a) =>
      keywords.some(
        (kw) =>
          a.name.toLowerCase().includes(kw) ||
          a.role.toLowerCase().includes(kw) ||
          kw.includes(a.role.toLowerCase())
      )
    );
    const chosen = (matched.length > 0 ? matched : agents.slice(0, 3)).slice(0, 4);
    return chosen.map((a) => a.id);
  };

  const addScoutedToPortfolio = async (project: ScoutedProject) => {
    if (existingNamesSet.has(project.name.trim().toLowerCase())) return;
    const defaultWorkflow = workflows[0];
    const targetDate = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)
      .toISOString()
      .slice(0, 10);

    await onAddProject({
      name: project.name,
      owner: 'Project Scout Agent',
      status: 'Planning',
      summary: project.description,
      assignedAgentIds: pickAgentIds(project),
      workflowId: defaultWorkflow?.id ?? '',
      budgetUsd: project.estimatedBudgetUsd || 1400,
      dueDate: targetDate,
      suggestedBy: 'project-scout',
      suggestionKind: project.kind,
      combinedFrom: project.combinedFrom,
      sourceUrls: project.sourceUrls,
    });
  };

  const handleRunScout = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setStatusNote(null);

    const parsedUrls = targetUrlsInput
      .split(/[\s,]+/)
      .map((u) => u.trim())
      .filter(Boolean);

    const invalidUrl = parsedUrls.find((u) => !safeExternalUrl(u));
    if (invalidUrl) {
      setErrorMsg(`Invalid URL: "${invalidUrl}". Please enter full https:// or http:// links.`);
      return;
    }

    setIsSearching(true);
    try {
      const response = await fetch('/api/multi-agent/scout-projects', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: query.trim(),
          mode,
          count,
          targetUrls: parsedUrls,
          existingNames: applications.map((a) => a.name),
        }),
      });

      const payload = (await response.json()) as ScoutRunResult & { error?: string };
      if (!response.ok) {
        throw new Error(payload?.error || 'Failed to search and scrape projects.');
      }

      const result: ScoutRunResult = {
        searchedAt: payload.searchedAt || new Date().toISOString(),
        query: payload.query || query.trim() || 'Open multi-agent project discovery',
        mode: payload.mode || mode,
        searchSummary: payload.searchSummary || '',
        webSources: Array.isArray(payload.webSources) ? payload.webSources : [],
        projects: Array.isArray(payload.projects) ? payload.projects : [],
      };

      setLastRun(result);
      saveScout(result);

      if (autoAdd && result.projects.length > 0) {
        let added = 0;
        for (const p of result.projects) {
          if (!existingNamesSet.has(p.name.trim().toLowerCase())) {
            await addScoutedToPortfolio(p);
            added += 1;
          }
        }
        setStatusNote(
          `Found ${result.projects.length} project suggestion${result.projects.length === 1 ? '' : 's'} from ${result.webSources.length} web source${result.webSources.length === 1 ? '' : 's'} and added ${added} directly to the project list.`
        );
      } else {
        setStatusNote(
          `Found ${result.projects.length} project suggestion${result.projects.length === 1 ? '' : 's'} from ${result.webSources.length} web source${result.webSources.length === 1 ? '' : 's'}. Click "Add to List" on any suggestion to include it.`
        );
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Project Scout encountered an error while searching the web.');
    } finally {
      setIsSearching(false);
    }
  };

  const handleClearSuggestions = () => {
    setLastRun(null);
    saveScout(null);
    setStatusNote(null);
    setErrorMsg(null);
  };

  return (
    <section className="panel-surface rounded-2xl p-5 space-y-4 border border-cyan-400/25">
      {/* Separate Agent Identity Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3.5 border-b border-white/[0.08]">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-cyan-500/25 to-violet-500/25 border border-cyan-400/40 flex items-center justify-center shrink-0">
            <Compass className="w-5 h-5 text-cyan-300" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm sm:text-base font-semibold text-white">
                Project Scout Agent
              </h2>
              <span className="font-mono text-[10.5px] px-2 py-0.5 rounded bg-cyan-500/15 border border-cyan-400/35 text-cyan-200">
                project-scout
              </span>
              <span className="text-[11px] font-medium text-emerald-300 inline-flex items-center gap-1">
                <Globe className="w-3 h-3" /> Live Web Search &amp; Scrape
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              Separate discovery agent that searches and scrapes the live web for unique multi-agent projects or hybrid combinations of multiple multi-agent apps, writes a description for each, and adds them to your list.
            </p>
          </div>
        </div>

        <label className="inline-flex items-center gap-2 text-xs text-slate-200 bg-[#07122a] border border-white/10 px-3 py-1.5 rounded-lg cursor-pointer select-none shrink-0">
          <input
            type="checkbox"
            checked={autoAdd}
            onChange={(e) => setAutoAdd(e.target.checked)}
            className="accent-cyan-400 rounded"
          />
          Auto-add to Project List
        </label>
      </div>

      {/* Search & Scrape Controls */}
      <form onSubmit={handleRunScout} className="space-y-3">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
          <div className="lg:col-span-6">
            <label className="block text-[11px] font-medium text-slate-300 mb-1">
              Search Topic / Domain (optional)
            </label>
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="e.g. healthcare triage, DevSecOps automation, supply chain..."
              className="w-full h-9 px-3 rounded-lg bg-[#07122a] border border-white/15 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
            />
          </div>
          <div className="lg:col-span-4">
            <label className="block text-[11px] font-medium text-slate-300 mb-1">
              Specific URLs to Scrape (optional)
            </label>
            <div className="relative">
              <Link2 className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={targetUrlsInput}
                onChange={(e) => setTargetUrlsInput(e.target.value)}
                placeholder="https://github.com/..., https://..."
                className="w-full h-9 pl-8 pr-3 rounded-lg bg-[#07122a] border border-white/15 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
              />
            </div>
          </div>
          <div className="lg:col-span-2">
            <label className="block text-[11px] font-medium text-slate-300 mb-1">
              Suggestions
            </label>
            <select
              value={count}
              onChange={(e) => setCount(Number(e.target.value))}
              className="w-full h-9 px-2.5 rounded-lg bg-[#07122a] border border-white/15 text-xs text-white focus:outline-none focus:border-cyan-400"
            >
              <option value={2}>2 projects</option>
              <option value={3}>3 projects</option>
              <option value={4}>4 projects</option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'mixed', label: 'Mixed (Unique + Hybrid)' },
                { id: 'unique', label: 'Unique Only' },
                { id: 'hybrid', label: 'Hybrid Combinations' },
              ] as const
            ).map((option) => (
              <button
                key={option.id}
                type="button"
                onClick={() => setMode(option.id)}
                className={`px-3 py-1.5 rounded-lg text-[11.5px] font-medium border transition-colors ${
                  mode === option.id
                    ? 'bg-cyan-500/20 border-cyan-400/50 text-cyan-100'
                    : 'bg-[#07122a]/70 border-white/10 text-slate-400 hover:text-slate-100'
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            {lastRun && (
              <button
                type="button"
                onClick={handleClearSuggestions}
                disabled={isSearching}
                className="px-3 py-1.5 rounded-lg text-xs font-medium border border-white/15 text-slate-300 hover:text-rose-200 hover:border-rose-400/40 inline-flex items-center gap-1.5 disabled:opacity-45"
              >
                <Trash2 className="w-3.5 h-3.5" /> Clear Results
              </button>
            )}
            <button
              type="submit"
              disabled={isSearching}
              className="px-4 py-2 rounded-lg text-xs font-semibold bg-gradient-to-r from-cyan-400 to-sky-500 text-slate-950 hover:brightness-110 disabled:opacity-55 inline-flex items-center gap-2 whitespace-nowrap shadow-lg shadow-cyan-500/15"
            >
              {isSearching ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  Searching &amp; Scraping Web…
                </>
              ) : (
                <>
                  <Sparkles className="w-3.5 h-3.5" />
                  Search, Scrape &amp; Suggest
                </>
              )}
            </button>
          </div>
        </div>
      </form>

      {/* Error / Status Notices */}
      {errorMsg && (
        <div className="rounded-xl px-3.5 py-2.5 bg-rose-500/10 border border-rose-400/35 text-xs text-rose-200">
          {errorMsg}
        </div>
      )}
      {statusNote && (
        <div className="rounded-xl px-3.5 py-2.5 bg-emerald-500/10 border border-emerald-400/35 text-xs text-emerald-200 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-300" />
          <span>{statusNote}</span>
        </div>
      )}

      {/* Discovered Web Results & Suggested Projects */}
      {lastRun && lastRun.projects.length > 0 && (
        <div className="space-y-3 pt-2 border-t border-white/[0.07]">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11.5px]">
            <p className="text-slate-300">{lastRun.searchSummary}</p>
            <span className="font-mono text-slate-400">
              {new Date(lastRun.searchedAt).toLocaleString()}
            </span>
          </div>

          {lastRun.webSources.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
              <span className="text-slate-400 font-medium mr-1">Scraped Sources:</span>
              {lastRun.webSources.slice(0, 8).map((src) => {
                const href = safeExternalUrl(src.url);
                if (!href) return null;
                return (
                  <a
                    key={href}
                    href={href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#07122a] border border-white/10 text-sky-300 hover:border-sky-400/50 hover:text-sky-200 max-w-[200px] truncate"
                    title={src.title}
                  >
                    <ExternalLink className="w-2.5 h-2.5 shrink-0" />
                    <span className="truncate">{src.title}</span>
                  </a>
                );
              })}
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            {lastRun.projects.map((proj) => {
              const isAdded = existingNamesSet.has(proj.name.trim().toLowerCase());
              return (
                <article
                  key={proj.id}
                  className="rounded-xl p-4 bg-[#07122a]/85 border border-white/[0.09] flex flex-col gap-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5 mb-1">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10.5px] font-semibold border ${
                            proj.kind === 'hybrid'
                              ? 'bg-violet-500/15 border-violet-400/40 text-violet-200'
                              : 'bg-cyan-500/15 border-cyan-400/40 text-cyan-200'
                          }`}
                        >
                          {proj.kind === 'hybrid' ? (
                            <>
                              <Layers className="w-3 h-3" /> Hybrid Combo
                            </>
                          ) : (
                            <>
                              <Sparkles className="w-3 h-3" /> Unique
                            </>
                          )}
                        </span>
                        <span className="text-[10.5px] font-mono text-slate-400">
                          Est. ${proj.estimatedBudgetUsd.toLocaleString()}/mo
                        </span>
                      </div>
                      <h4 className="text-sm font-semibold text-white">{proj.name}</h4>
                    </div>

                    {isAdded ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-emerald-500/15 border border-emerald-400/35 text-emerald-300 whitespace-nowrap shrink-0">
                        <CheckCircle2 className="w-3 h-3" /> Added
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => addScoutedToPortfolio(proj)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-sky-500/20 border border-sky-400/45 text-sky-200 hover:bg-sky-500/30 whitespace-nowrap shrink-0"
                      >
                        <Plus className="w-3 h-3" /> Add to List
                      </button>
                    )}
                  </div>

                  {/* Required Description */}
                  <div className="rounded-lg bg-white/[0.025] border border-white/[0.06] p-2.5">
                    <p className="text-[10.5px] font-semibold uppercase tracking-wide text-sky-300 mb-0.5">
                      Description
                    </p>
                    <p className="text-xs text-slate-200 leading-relaxed">{proj.description}</p>
                  </div>

                  {proj.kind === 'hybrid' && proj.combinedFrom.length > 0 && (
                    <p className="text-[11px] text-violet-200/90">
                      <span className="font-semibold text-violet-300">Combines:</span>{' '}
                      {proj.combinedFrom.join(' + ')}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400 pt-1">
                    <span className="truncate">
                      Pipeline: <strong className="text-slate-200">{proj.workflowName}</strong>
                    </span>
                    {proj.suggestedAgents.length > 0 && (
                      <span className="truncate">
                        Agents: {proj.suggestedAgents.slice(0, 3).join(', ')}
                      </span>
                    )}
                  </div>

                  {proj.sourceUrls.length > 0 && (
                    <div className="flex flex-wrap items-center gap-2 pt-1.5 border-t border-white/[0.06] text-[10.5px]">
                      {proj.sourceUrls.map((s) => {
                        const href = safeExternalUrl(s.url);
                        if (!href) return null;
                        return (
                          <a
                            key={href}
                            href={href}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-sky-300 hover:text-sky-200 underline decoration-sky-400/40"
                          >
                            <ExternalLink className="w-2.5 h-2.5 shrink-0" />
                            <span className="truncate max-w-[180px]">{s.title}</span>
                          </a>
                        );
                      })}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
