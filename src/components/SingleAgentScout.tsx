import React, { useMemo, useState } from 'react';
import {
  Bot,
  CheckCircle2,
  ExternalLink,
  Globe,
  Layers,
  Link2,
  Loader2,
  Merge,
  Plus,
  Radar,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type {
  AgentRecord,
  ApplicationStatus,
  ProjectApplication,
  WorkflowPipeline,
} from '../types';

export interface SingleAgentScoutSource {
  title: string;
  url: string;
}

export interface ScoutedSingleAgent {
  id: string;
  name: string;
  kind: 'unique' | 'hybrid';
  description: string;
  combinedFrom: string[];
  consolidationStrategy: string;
  workflowName: string;
  suggestedCapabilities: string[];
  estimatedBudgetUsd: number;
  sourceUrls: SingleAgentScoutSource[];
}

interface SingleAgentScoutRunResult {
  searchedAt: string;
  query: string;
  mode: 'mixed' | 'unique' | 'hybrid';
  focus: string;
  searchSummary: string;
  webSources: SingleAgentScoutSource[];
  agents: ScoutedSingleAgent[];
}

interface SingleAgentScoutProps {
  applications: ProjectApplication[];
  agents: AgentRecord[];
  workflows: WorkflowPipeline[];
  onAddAgent: (draft: {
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
    sourceUrls?: SingleAgentScoutSource[];
    applicationType?: 'single' | 'multi' | 'mobile';
  }) => void | Promise<void>;
}

const SCOUT_STORAGE_KEY = 'elfabrix-openclaw-single-agent-scout-v1';

const FOCUS_OPTIONS = [
  'All Domains',
  'Research + Build',
  'Ops + Security',
  'Support + CRM',
  'Data + Digest',
] as const;

function safeExternalUrl(url: string): string | null {
  try {
    const parsed = new URL(url.trim());
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    if (parsed.username || parsed.password) return null;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host.endsWith('.localhost') ||
      host.endsWith('.local') ||
      host === '0.0.0.0' ||
      host === '::1' ||
      /^127\./.test(host) ||
      /^10\./.test(host) ||
      /^192\.168\./.test(host) ||
      /^169\.254\./.test(host) ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host) ||
      /^\[?(fe80:|fc|fd|::)/i.test(host)
    ) {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

function loadSavedScout(): SingleAgentScoutRunResult | null {
  try {
    const raw = localStorage.getItem(SCOUT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SingleAgentScoutRunResult;
    if (!parsed || !Array.isArray(parsed.agents)) return null;
    return parsed;
  } catch {
    return null;
  }
}

function saveScout(result: SingleAgentScoutRunResult | null) {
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

export function SingleAgentScout({
  applications,
  agents,
  workflows,
  onAddAgent,
}: SingleAgentScoutProps) {
  const [query, setQuery] = useState('');
  const [targetUrlsInput, setTargetUrlsInput] = useState('');
  const [mode, setMode] = useState<'mixed' | 'unique' | 'hybrid'>('mixed');
  const [focus, setFocus] = useState<(typeof FOCUS_OPTIONS)[number]>('All Domains');
  const [count, setCount] = useState<number>(3);
  const [autoAdd, setAutoAdd] = useState<boolean>(true);
  const [isSearching, setIsSearching] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [lastRun, setLastRun] = useState<SingleAgentScoutRunResult | null>(() => loadSavedScout());

  const existingNamesSet = useMemo(
    () => new Set(applications.map((a) => a.name.trim().toLowerCase())),
    [applications]
  );

  const pickSingleRuntimeId = (candidate: ScoutedSingleAgent): string[] => {
    if (agents.length === 0) return [];
    const blob = `${candidate.name} ${candidate.description} ${candidate.suggestedCapabilities.join(' ')}`.toLowerCase();
    const matched = agents.find(
      (a) =>
        blob.includes(a.role.toLowerCase()) ||
        blob.includes(a.name.toLowerCase()) ||
        a.tools.some((t) => blob.includes(t.toLowerCase()))
    );
    return [(matched ?? agents[0]).id];
  };

  const buildApplicationSummary = (candidate: ScoutedSingleAgent): string => {
    const note = candidate.consolidationStrategy?.trim();
    if (!note) return candidate.description;
    return `${candidate.description} Integration approach: ${note}`;
  };

  const addScoutedAgentToList = async (candidate: ScoutedSingleAgent) => {
    if (existingNamesSet.has(candidate.name.trim().toLowerCase())) return;
    const defaultWorkflow = workflows[0];
    const targetDate = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)
      .toISOString()
      .slice(0, 10);

    await onAddAgent({
      name: candidate.name,
      owner: 'Agent Discovery Scout',
      status: 'Planning',
      summary: buildApplicationSummary(candidate),
      assignedAgentIds: pickSingleRuntimeId(candidate),
      workflowId: defaultWorkflow?.id ?? '',
      budgetUsd: candidate.estimatedBudgetUsd || 750,
      dueDate: targetDate,
      suggestedBy: 'agent-scout',
      suggestionKind: candidate.kind,
      combinedFrom: candidate.combinedFrom,
      sourceUrls: candidate.sourceUrls,
      applicationType: 'single',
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
      setErrorMsg(
        `Invalid URL: "${invalidUrl}". Please enter public https:// or http:// links only.`
      );
      return;
    }

    setIsSearching(true);
    try {
      const response = await fetch('/api/single-agent/scout-agents', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: query.trim(),
          mode,
          focus: focus === 'All Domains' ? '' : focus,
          count,
          targetUrls: parsedUrls,
          existingNames: applications.map((a) => a.name),
        }),
      });

      const payload = (await response.json()) as SingleAgentScoutRunResult & { error?: string };
      if (!response.ok) {
        throw new Error(payload?.error || 'Failed to search and scrape single-agent projects.');
      }

      const result: SingleAgentScoutRunResult = {
        searchedAt: payload.searchedAt || new Date().toISOString(),
        query: payload.query || query.trim() || 'Autonomous single-agent discovery',
        mode: payload.mode || mode,
        focus: payload.focus || focus,
        searchSummary: payload.searchSummary || '',
        webSources: Array.isArray(payload.webSources) ? payload.webSources : [],
        agents: Array.isArray(payload.agents) ? payload.agents : [],
      };

      setLastRun(result);
      saveScout(result);

      if (autoAdd && result.agents.length > 0) {
        const addedNames = new Set(existingNamesSet);
        let added = 0;
        for (const item of result.agents) {
          const key = item.name.trim().toLowerCase();
          if (!addedNames.has(key)) {
            addedNames.add(key);
            await addScoutedAgentToList(item);
            added += 1;
          }
        }
        setStatusNote(
          `Discovered ${result.agents.length} unified agent concept${result.agents.length === 1 ? '' : 's'} from ${result.webSources.length} live web source${result.webSources.length === 1 ? '' : 's'} and added ${added} to your list.`
        );
      } else {
        setStatusNote(
          `Discovered ${result.agents.length} unified agent concept${result.agents.length === 1 ? '' : 's'} from ${result.webSources.length} live web source${result.webSources.length === 1 ? '' : 's'}. Click "Add to List" on any card to integrate it.`
        );
      }
    } catch (err: any) {
      setErrorMsg(
        err?.message || 'Agent Discovery Scout encountered an error while searching the web.'
      );
    } finally {
      setIsSearching(false);
    }
  };

  const handleClearResults = () => {
    setLastRun(null);
    saveScout(null);
    setStatusNote(null);
    setErrorMsg(null);
  };

  return (
    <section className="panel-surface rounded-2xl p-5 space-y-4 border border-emerald-400/30 shadow-lg shadow-emerald-950/20">
      {/* Dedicated Single-Agent Discovery Scout Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3.5 border-b border-white/[0.08]">
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-emerald-500/25 via-teal-500/20 to-cyan-500/25 border border-emerald-400/45 flex items-center justify-center shrink-0">
            <Radar className="w-5 h-5 text-emerald-300" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm sm:text-base font-bold text-white">
                Agent Discovery Scout
              </h2>
              <span className="font-mono text-[10.5px] px-2 py-0.5 rounded bg-emerald-500/15 border border-emerald-400/35 text-emerald-200">
                agent-scout
              </span>
              <span className="text-[11px] font-medium text-cyan-300 inline-flex items-center gap-1">
                <Globe className="w-3 h-3" /> Live Web Search &amp; Scrape
              </span>
              <span className="text-[11px] font-medium text-violet-300 inline-flex items-center gap-1">
                <Merge className="w-3 h-3" /> Multi-Agent → 1 Agent
              </span>
            </div>
            <p className="text-xs text-slate-300/90 mt-1 max-w-3xl leading-relaxed">
              Separate discovery agent that searches and scrapes the live web for unique autonomous agent projects or hybrid combinations of multiple multi-agent apps designed to be integrated as <strong className="text-white">one Agent</strong>, writes a full description for each, and adds them directly to your list.
            </p>
          </div>
        </div>

        <label className="inline-flex items-center gap-2 text-xs text-slate-100 bg-[#07122a] border border-emerald-400/25 px-3 py-2 rounded-lg cursor-pointer select-none shrink-0">
          <input
            type="checkbox"
            checked={autoAdd}
            onChange={(e) => setAutoAdd(e.target.checked)}
            className="accent-emerald-400 rounded"
          />
          Auto-add to List
        </label>
      </div>

      {/* Discovery Form */}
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
              placeholder="e.g. unified DevSecOps guardian, research-to-PR solo agent, autonomous ops..."
              className="w-full h-9 px-3 rounded-lg bg-[#07122a] border border-white/15 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-400"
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
                className="w-full h-9 pl-8 pr-3 rounded-lg bg-[#07122a] border border-white/15 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-400"
              />
            </div>
          </div>
          <div className="lg:col-span-2">
            <label className="block text-[11px] font-medium text-slate-300 mb-1">
              Discoveries
            </label>
            <select
              value={count}
              onChange={(e) => setCount(Number(e.target.value))}
              className="w-full h-9 px-2.5 rounded-lg bg-[#07122a] border border-white/15 text-xs text-white focus:outline-none focus:border-emerald-400"
            >
              <option value={2}>2 agents</option>
              <option value={3}>3 agents</option>
              <option value={4}>4 agents</option>
            </select>
          </div>
        </div>

        {/* Mode & Focus Row */}
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'mixed', label: 'Mixed (Unique + Hybrid → 1)' },
                  { id: 'unique', label: 'Unique Single Agents' },
                  { id: 'hybrid', label: 'Hybrid → 1 Agent' },
                ] as const
              ).map((option) => (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => setMode(option.id)}
                  className={`px-3 py-1.5 rounded-lg text-[11.5px] font-medium border transition-colors ${
                    mode === option.id
                      ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-100'
                      : 'bg-[#07122a]/70 border-white/10 text-slate-400 hover:text-slate-100'
                  }`}
                >
                  {option.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1.5">
              <span className="text-[11px] text-slate-400">Lens:</span>
              <select
                value={focus}
                onChange={(e) => setFocus(e.target.value as (typeof FOCUS_OPTIONS)[number])}
                aria-label="Integration lens"
                className="h-8 px-2.5 rounded-lg bg-[#07122a] border border-white/12 text-[11.5px] text-slate-200 focus:outline-none focus:border-emerald-400"
              >
                {FOCUS_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {lastRun && (
              <button
                type="button"
                onClick={handleClearResults}
                disabled={isSearching}
                className="px-3 py-1.5 rounded-lg text-xs font-medium border border-white/15 text-slate-300 hover:text-rose-200 hover:border-rose-400/40 inline-flex items-center gap-1.5 disabled:opacity-45"
              >
                <Trash2 className="w-3.5 h-3.5" /> Clear Results
              </button>
            )}
            <button
              type="submit"
              disabled={isSearching}
              className="px-4 py-2 rounded-lg text-xs font-semibold bg-gradient-to-r from-emerald-400 to-cyan-400 text-slate-950 hover:brightness-110 disabled:opacity-55 inline-flex items-center gap-2 whitespace-nowrap shadow-lg shadow-emerald-500/15"
            >
              {isSearching ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  Searching &amp; Scraping Web…
                </>
              ) : (
                <>
                  <Sparkles className="w-3.5 h-3.5" />
                  Search, Scrape &amp; Discover Agents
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

      {/* Discovered Unified Agent Proposals */}
      {lastRun && lastRun.agents.length > 0 && (
        <div className="space-y-3 pt-3 border-t border-white/[0.08]">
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
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#07122a] border border-white/10 text-cyan-300 hover:border-cyan-400/50 hover:text-cyan-200 max-w-[210px] truncate"
                    title={src.title}
                  >
                    <ExternalLink className="w-2.5 h-2.5 shrink-0" />
                    <span className="truncate">{src.title}</span>
                  </a>
                );
              })}
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
            {lastRun.agents.map((item) => {
              const isAdded = existingNamesSet.has(item.name.trim().toLowerCase());
              return (
                <article
                  key={item.id}
                  className="rounded-xl p-4 bg-[#07122a]/85 border border-white/[0.09] flex flex-col gap-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5 mb-1">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10.5px] font-semibold border ${
                            item.kind === 'hybrid'
                              ? 'bg-violet-500/15 border-violet-400/40 text-violet-200'
                              : 'bg-emerald-500/15 border-emerald-400/40 text-emerald-200'
                          }`}
                        >
                          {item.kind === 'hybrid' ? (
                            <>
                              <Layers className="w-3 h-3" /> Hybrid → 1 Agent
                            </>
                          ) : (
                            <>
                              <Bot className="w-3 h-3" /> Unique Agent
                            </>
                          )}
                        </span>
                        <span className="text-[10.5px] font-mono text-slate-400">
                          Est. ${item.estimatedBudgetUsd.toLocaleString()}/mo
                        </span>
                      </div>
                      <h4 className="text-sm font-semibold text-white">{item.name}</h4>
                    </div>

                    {isAdded ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-emerald-500/15 border border-emerald-400/35 text-emerald-300 whitespace-nowrap shrink-0">
                        <CheckCircle2 className="w-3 h-3" /> Added
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => addScoutedAgentToList(item)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-emerald-500/20 border border-emerald-400/45 text-emerald-200 hover:bg-emerald-500/30 whitespace-nowrap shrink-0"
                      >
                        <Plus className="w-3 h-3" /> Add to List
                      </button>
                    )}
                  </div>

                  {/* Description Block */}
                  <div className="rounded-lg bg-white/[0.025] border border-white/[0.06] p-2.5 space-y-1.5">
                    <p className="text-[10.5px] font-semibold uppercase tracking-wide text-emerald-300">
                      Description
                    </p>
                    <p className="text-xs text-slate-200 leading-relaxed">{item.description}</p>
                    {item.consolidationStrategy && (
                      <p className="text-[11px] text-cyan-200/90 pt-1 border-t border-white/[0.06]">
                        <span className="font-semibold text-cyan-300">Single-Agent Integration:</span>{' '}
                        {item.consolidationStrategy}
                      </p>
                    )}
                  </div>

                  {item.kind === 'hybrid' && item.combinedFrom.length > 0 && (
                    <p className="text-[11px] text-violet-200/90">
                      <span className="font-semibold text-violet-300">Unifies into 1 Agent:</span>{' '}
                      {item.combinedFrom.join(' + ')}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
                    <span className="truncate">
                      Loop: <strong className="text-slate-200">{item.workflowName}</strong>
                    </span>
                    {item.suggestedCapabilities.length > 0 && (
                      <span className="truncate">
                        Skills: {item.suggestedCapabilities.slice(0, 3).join(', ')}
                      </span>
                    )}
                  </div>

                  {item.sourceUrls.length > 0 && (
                    <div className="flex flex-wrap items-center gap-2 pt-1.5 border-t border-white/[0.06] text-[10.5px]">
                      {item.sourceUrls.map((s) => {
                        const href = safeExternalUrl(s.url);
                        if (!href) return null;
                        return (
                          <a
                            key={href}
                            href={href}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-cyan-300 hover:text-cyan-200 underline decoration-cyan-400/40"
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
