import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CalendarClock,
  ChevronDown,
  ChevronUp,
  Clock,
  ExternalLink,
  Flag,
  Globe2,
  MapPin,
  Newspaper,
  Radar,
  RefreshCw,
  Search,
  Send,
  X,
} from 'lucide-react';
import maritesAvatar from '../assets/images/marites_news_agent_avatar_1798697271229.jpg';

export interface LiveNewsItem {
  title: string;
  link: string;
  source: string;
  publishedAt: string;
  within48h?: boolean;
}

export interface LiveNewsSection {
  items: LiveNewsItem[];
  error?: string;
}

export interface LiveNewsPayload {
  updatedAt: string;
  source: string;
  windowHours?: number;
  world: LiveNewsSection;
  national: LiveNewsSection;
  region3: LiveNewsSection;
}

type MaritesScope = 'all' | 'world' | 'national' | 'region3';

interface MaritesCitation {
  title: string;
  url: string;
}

interface MaritesDailyBrief {
  dateKey: string;
  generatedAt: string;
  scope: MaritesScope;
  windowLabel: string;
  model: string;
  summaryText: string;
  citations: MaritesCitation[];
}

interface MaritesStatePayload {
  agent?: {
    id: string;
    name: string;
    role: string;
    coverage: string[];
    freshnessWindow: string;
  };
  todayKey: string;
  hasTodayBrief: boolean;
  configured: boolean;
  running: boolean;
  scheduleLabel: string;
  lastError: string | null;
  brief: MaritesDailyBrief | null;
}

interface MaritesAskResult {
  query: string;
  scope: MaritesScope;
  answeredAt: string;
  answerText: string;
  citations: MaritesCitation[];
}

interface NewsUpdateViewProps {
  onBack: () => void;
  onToast?: (message: string) => void;
}

type NewsTab = 'all' | 'world' | 'national' | 'region3';

const SCOPE_LABELS: Record<MaritesScope, string> = {
  all: 'All Regions',
  world: 'World',
  national: 'National PH',
  region3: 'Region 3',
};

function isSafeHttpUrl(url: string): boolean {
  return /^https?:\/\//i.test(url);
}

function getHostname(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./i, '');
  } catch {
    return 'Source';
  }
}

function formatRelativeTime(iso: string): string {
  if (!iso) return 'Live';
  const ts = new Date(iso).getTime();
  if (Number.isNaN(ts)) return 'Live';
  const diffMin = Math.max(0, Math.floor((Date.now() - ts) / 60000));
  if (diffMin < 1) return 'Just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `${diffDay}d ago`;
  return new Date(ts).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function renderInlineBold(text: string): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  const regex = /\*\*(.+?)\*\*/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let key = 0;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }
    nodes.push(
      <strong key={`b-${key++}`} className="font-semibold text-white">
        {match[1]}
      </strong>
    );
    lastIndex = match.index + match[0].length;
  }
  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }
  return nodes;
}

function SafeMarkdownContent({ text }: { text: string }) {
  const lines = text.split(/\r?\n/);
  const blocks: React.ReactNode[] = [];
  let listItems: Array<{ ordered: boolean; content: string }> = [];
  let listKey = 0;

  const flushList = () => {
    if (listItems.length === 0) return;
    const ordered = listItems[0].ordered;
    const items = listItems;
    listItems = [];

    if (ordered) {
      blocks.push(
        <ol key={`ol-${listKey++}`} className="space-y-1.5 pl-1">
          {items.map((item, idx) => (
            <li key={idx} className="flex items-start gap-2 text-xs text-slate-200 leading-relaxed">
              <span className="text-[10.5px] font-mono font-bold text-cyan-300/90 tabular-nums pt-0.5 shrink-0 w-5">
                {String(idx + 1).padStart(2, '0')}
              </span>
              <span className="min-w-0 flex-1">{renderInlineBold(item.content)}</span>
            </li>
          ))}
        </ol>
      );
    } else {
      blocks.push(
        <ul key={`ul-${listKey++}`} className="space-y-1 pl-4 list-disc marker:text-cyan-400/70">
          {items.map((item, idx) => (
            <li key={idx} className="text-xs text-slate-200 leading-relaxed">
              {renderInlineBold(item.content)}
            </li>
          ))}
        </ul>
      );
    }
  };

  lines.forEach((rawLine, idx) => {
    const line = rawLine.trim();
    if (!line) {
      flushList();
      return;
    }

    const headingMatch = line.match(/^#{1,4}\s+(.*)$/);
    if (headingMatch) {
      flushList();
      blocks.push(
        <h3
          key={`h-${idx}`}
          className="text-xs font-bold uppercase tracking-wide text-cyan-200 pt-2 first:pt-0 pb-1 border-b border-white/[0.07]"
        >
          {renderInlineBold(headingMatch[1])}
        </h3>
      );
      return;
    }

    const orderedMatch = line.match(/^\d+[.)]\s+(.*)$/);
    if (orderedMatch) {
      if (listItems.length > 0 && !listItems[0].ordered) flushList();
      listItems.push({ ordered: true, content: orderedMatch[1] });
      return;
    }

    const bulletMatch = line.match(/^[-*•]\s+(.*)$/);
    if (bulletMatch) {
      if (listItems.length > 0 && listItems[0].ordered) flushList();
      listItems.push({ ordered: false, content: bulletMatch[1] });
      return;
    }

    flushList();
    blocks.push(
      <p key={`p-${idx}`} className="text-xs text-slate-200 leading-relaxed">
        {renderInlineBold(line)}
      </p>
    );
  });

  flushList();

  return <div className="space-y-2">{blocks}</div>;
}

function CitationStrip({ citations }: { citations: MaritesCitation[] }) {
  const valid = citations.filter((c) => isSafeHttpUrl(c.url));
  if (valid.length === 0) return null;

  return (
    <div className="pt-2.5 border-t border-white/[0.08] space-y-1.5">
      <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
        Verified Web Sources ({valid.length})
      </div>
      <div className="flex flex-wrap gap-1.5">
        {valid.map((cite, idx) => (
          <a
            key={`${cite.url}-${idx}`}
            href={cite.url}
            target="_blank"
            rel="noopener noreferrer"
            title={cite.title}
            className="inline-flex items-center gap-1 max-w-[240px] px-2 py-1 rounded-md bg-[#050c1d]/80 border border-white/[0.09] hover:border-cyan-400/50 text-[10.5px] text-sky-200 hover:text-white transition-colors"
          >
            <span className="truncate">{cite.title || getHostname(cite.url)}</span>
            <ExternalLink className="w-2.5 h-2.5 shrink-0 text-slate-400" />
          </a>
        ))}
      </div>
    </div>
  );
}

interface NewsColumnProps {
  title: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
  accentClass: string;
  badgeClass: string;
  section?: LiveNewsSection;
  loading: boolean;
}

function NewsColumn({
  title,
  subtitle,
  icon: Icon,
  accentClass,
  badgeClass,
  section,
  loading,
}: NewsColumnProps) {
  const items = (section?.items ?? []).slice(0, 5);

  return (
    <section className="rounded-2xl bg-[#071636]/80 border border-white/[0.08] p-4 flex flex-col gap-3 min-w-0">
      <div className="flex items-start justify-between gap-2 pb-2.5 border-b border-white/[0.08]">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 ${accentClass}`}>
            <Icon className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm font-bold text-white leading-tight truncate">{title}</h2>
            <p className="text-[11px] text-slate-400 truncate mt-0.5">{subtitle}</p>
          </div>
        </div>
        <span className={`px-2 py-0.5 rounded-md border text-[10px] font-mono font-semibold shrink-0 ${badgeClass}`}>
          Top 5
        </span>
      </div>

      {loading && items.length === 0 ? (
        <div className="space-y-2.5">
          {[1, 2, 3, 4, 5].map((n) => (
            <div
              key={n}
              className="h-16 rounded-xl bg-white/[0.04] border border-white/[0.05] animate-pulse"
            />
          ))}
        </div>
      ) : section?.error && items.length === 0 ? (
        <div className="rounded-xl p-4 bg-rose-500/10 border border-rose-400/30 text-xs text-rose-200 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{section.error}</span>
        </div>
      ) : items.length === 0 ? (
        <p className="text-xs text-slate-400 py-6 text-center">No live headlines available.</p>
      ) : (
        <ol className="space-y-2">
          {items.map((item, idx) => {
            const safeLink = isSafeHttpUrl(item.link) ? item.link : '#';
            return (
              <li key={`${item.link}-${idx}`}>
                <a
                  href={safeLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group flex items-start gap-2.5 p-2.5 rounded-xl bg-[#050c1d]/75 border border-white/[0.07] hover:border-cyan-400/45 hover:bg-[#081a3d] transition-colors"
                >
                  <span className="text-[11px] font-mono font-bold text-cyan-300/90 tabular-nums pt-0.5 shrink-0 w-5">
                    {String(idx + 1).padStart(2, '0')}
                  </span>
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="text-xs font-medium text-slate-100 group-hover:text-white leading-snug line-clamp-3">
                      {item.title}
                    </p>
                    <div className="flex items-center justify-between gap-2 text-[10px] text-slate-400">
                      <span className="truncate font-medium text-sky-300/90">{item.source}</span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {item.within48h && (
                          <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 border border-emerald-400/30 text-emerald-300 font-mono text-[9px] font-semibold">
                            ≤48h
                          </span>
                        )}
                        <span className="font-mono">{formatRelativeTime(item.publishedAt)}</span>
                      </div>
                    </div>
                  </div>
                  <ExternalLink className="w-3.5 h-3.5 text-slate-500 group-hover:text-cyan-300 shrink-0 mt-0.5" />
                </a>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}

export function NewsUpdateView({ onBack, onToast }: NewsUpdateViewProps) {
  const [news, setNews] = useState<LiveNewsPayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<NewsTab>('all');

  // Marites daily 48-hour web search agent state
  const [marites, setMarites] = useState<MaritesStatePayload | null>(null);
  const [maritesScope, setMaritesScope] = useState<MaritesScope>('all');
  const [maritesScanning, setMaritesScanning] = useState(false);
  const [maritesError, setMaritesError] = useState<string | null>(null);
  const [briefExpanded, setBriefExpanded] = useState(true);

  const [askOpen, setAskOpen] = useState(false);
  const [askQuery, setAskQuery] = useState('');
  const [askLoading, setAskLoading] = useState(false);
  const [askError, setAskError] = useState<string | null>(null);
  const [askResult, setAskResult] = useState<MaritesAskResult | null>(null);

  const loadNews = useCallback(
    async (forceRefresh = false, showNotice = false) => {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch(`/api/news/live${forceRefresh ? '?refresh=1' : ''}`);
        const data = (await res.json().catch(() => ({}))) as LiveNewsPayload & { error?: string };
        if (!res.ok) {
          throw new Error(data.error || `HTTP ${res.status}`);
        }
        setNews(data);
        if (showNotice) {
          onToast?.('Live news headlines refreshed.');
        }
      } catch (err: any) {
        setError(err?.message || 'Unable to load live news updates.');
      } finally {
        setLoading(false);
      }
    },
    [onToast]
  );

  const loadMaritesState = useCallback(async () => {
    try {
      const res = await fetch('/api/news/marites');
      if (!res.ok) return;
      const data = (await res.json()) as MaritesStatePayload;
      setMarites(data);
    } catch {
      // silent retry on next poll
    }
  }, []);

  const handleRunMarites = useCallback(async () => {
    setMaritesScanning(true);
    setMaritesError(null);
    try {
      const res = await fetch('/api/news/marites/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ force: true, scope: maritesScope }),
      });
      const data = (await res.json().catch(() => ({}))) as MaritesStatePayload & { error?: string };
      if (!res.ok) {
        throw new Error(data.error || `HTTP ${res.status}`);
      }
      setMarites((prev) => ({
        agent: prev?.agent,
        ...data,
      }));
      setBriefExpanded(true);
      onToast?.(`Marites completed her 48-hour live scan (${SCOPE_LABELS[maritesScope]}).`);
    } catch (err: any) {
      setMaritesError(err?.message || 'Unable to run Marites web search.');
    } finally {
      setMaritesScanning(false);
    }
  }, [maritesScope, onToast]);

  const handleAskMarites = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      const trimmed = askQuery.trim();
      if (!trimmed) return;
      setAskLoading(true);
      setAskError(null);
      try {
        const res = await fetch('/api/news/marites/ask', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ query: trimmed, scope: maritesScope }),
        });
        const data = (await res.json().catch(() => ({}))) as MaritesAskResult & { error?: string };
        if (!res.ok) {
          throw new Error(data.error || `HTTP ${res.status}`);
        }
        setAskResult(data);
        setAskQuery('');
      } catch (err: any) {
        setAskError(err?.message || 'Marites could not complete your search.');
      } finally {
        setAskLoading(false);
      }
    },
    [askQuery, maritesScope]
  );

  useEffect(() => {
    void loadNews(false, false);
    void loadMaritesState();
    const newsTimer = window.setInterval(() => void loadNews(true, false), 5 * 60 * 1000);
    const maritesTimer = window.setInterval(() => void loadMaritesState(), 60 * 1000);
    return () => {
      window.clearInterval(newsTimer);
      window.clearInterval(maritesTimer);
    };
  }, [loadNews, loadMaritesState]);

  const showWorld = tab === 'all' || tab === 'world';
  const showNational = tab === 'all' || tab === 'national';
  const showRegion3 = tab === 'all' || tab === 'region3';

  const isScanning = maritesScanning || Boolean(marites?.running);
  const syncedToday = Boolean(marites?.hasTodayBrief);
  const statusLabel = isScanning
    ? 'Scanning web…'
    : syncedToday
    ? 'Synced Today'
    : marites?.configured === false
    ? 'Setup Needed'
    : 'Ready';

  const statusDotClass = isScanning
    ? 'bg-amber-400 animate-pulse'
    : syncedToday
    ? 'bg-emerald-400'
    : marites?.configured === false
    ? 'bg-rose-400'
    : 'bg-cyan-400';

  const effectiveError = maritesError || marites?.lastError || null;

  return (
    <div className="h-full w-full flex flex-col bg-[#050c1d] text-slate-100 overflow-hidden">
      {/* Header */}
      <header className="shrink-0 flex flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-3 border-b border-white/[0.08] bg-[#071128]/90">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-white/[0.05] border border-white/10 text-slate-200 hover:border-cyan-400/50 hover:text-white shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Command Center</span>
          </button>
          <div className="flex items-center gap-2 min-w-0">
            <Newspaper className="w-5 h-5 text-cyan-300 shrink-0" />
            <h1 className="text-sm sm:text-base font-bold text-white truncate">
              News Update
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {news && (
            <span className="hidden sm:inline text-[11px] font-mono text-slate-400">
              Updated {new Date(news.updatedAt).toLocaleTimeString()} · {news.source}
            </span>
          )}
          <button
            type="button"
            onClick={() => void loadNews(true, true)}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-cyan-500/20 border border-cyan-400/35 text-cyan-200 hover:bg-cyan-500/30 disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh Feeds</span>
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-6 py-5">
        <div className="max-w-7xl mx-auto space-y-5">
          {/* Marites — Daily Live 48-Hour Web Search Agent */}
          <section className="rounded-2xl bg-gradient-to-br from-[#081b40]/95 via-[#071636]/90 to-[#06122c]/95 border border-cyan-400/30 shadow-[0_0_28px_rgba(34,211,238,0.08)] overflow-hidden">
            {/* Agent Header Bar */}
            <div className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="relative shrink-0">
                  <img
                    src={maritesAvatar}
                    alt="Marites live news scout agent"
                    className="w-14 h-14 rounded-full object-cover border-2 border-cyan-400/55 shadow-[0_0_18px_rgba(34,211,238,0.28)]"
                  />
                  <span
                    className={`absolute bottom-0.5 right-0.5 w-3.5 h-3.5 rounded-full border-2 border-[#071636] ${statusDotClass}`}
                    title={statusLabel}
                  />
                </div>
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-base font-bold text-white tracking-tight">Marites</h2>
                    <span className="text-[11px] font-medium text-cyan-200/90">
                      Live 48-Hour Web News Scout
                    </span>
                    <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-white/[0.06] border border-white/10 text-[10px] font-mono text-slate-200">
                      <span className={`w-1.5 h-1.5 rounded-full ${statusDotClass}`} />
                      {statusLabel}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-400">
                    <span className="inline-flex items-center gap-1">
                      <CalendarClock className="w-3.5 h-3.5 text-cyan-300/80" />
                      {marites?.scheduleLabel || 'Daily Auto-Search · Every Day (Asia/Manila)'}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5 text-emerald-300/80" />
                      Window: Live &amp; last 48 hours
                    </span>
                    {marites?.brief?.generatedAt && (
                      <span className="font-mono text-slate-300/90">
                        Last scan: {formatRelativeTime(marites.brief.generatedAt)}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Scope Selector & Primary Actions */}
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <div className="inline-flex items-center p-0.5 rounded-lg bg-[#050c1d]/80 border border-white/10">
                  {(['all', 'world', 'national', 'region3'] as const).map((sc) => {
                    const active = maritesScope === sc;
                    return (
                      <button
                        key={sc}
                        type="button"
                        onClick={() => setMaritesScope(sc)}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors ${
                          active
                            ? 'bg-cyan-500/25 text-cyan-100 border border-cyan-400/40'
                            : 'text-slate-400 hover:text-slate-200 border border-transparent'
                        }`}
                      >
                        {SCOPE_LABELS[sc]}
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={() => setAskOpen((prev) => !prev)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                    askOpen
                      ? 'bg-sky-500/20 border-sky-400/50 text-sky-100'
                      : 'bg-white/[0.05] border-white/15 text-slate-200 hover:border-cyan-400/45'
                  }`}
                >
                  <Search className="w-3.5 h-3.5" />
                  <span>Ask Marites</span>
                </button>

                <button
                  type="button"
                  onClick={() => void handleRunMarites()}
                  disabled={isScanning || marites?.configured === false}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-cyan-500/25 border border-cyan-400/55 text-cyan-100 hover:bg-cyan-500/35 disabled:opacity-50 transition-colors"
                >
                  <Radar className={`w-3.5 h-3.5 ${isScanning ? 'animate-spin' : ''}`} />
                  <span>{isScanning ? 'Scanning…' : 'Run Daily Scan'}</span>
                </button>
              </div>
            </div>

            {/* Alerts */}
            {marites?.configured === false && (
              <div className="mx-4 mb-3 rounded-xl px-3.5 py-2.5 bg-amber-500/10 border border-amber-400/35 text-xs text-amber-200 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>
                  Marites live web search is waiting for the server search key configuration. The live RSS headlines below continue updating normally.
                </span>
              </div>
            )}
            {effectiveError && (
              <div className="mx-4 mb-3 rounded-xl px-3.5 py-2.5 bg-rose-500/10 border border-rose-400/35 text-xs text-rose-200 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span className="truncate">{effectiveError}</span>
                </div>
                {maritesError && (
                  <button
                    type="button"
                    onClick={() => setMaritesError(null)}
                    className="text-rose-200/80 hover:text-white shrink-0"
                    aria-label="Dismiss error"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            )}

            {/* Collapsible Ask Marites Web Search Bar */}
            {askOpen && (
              <div className="px-4 pb-4 pt-1 border-t border-white/[0.07] space-y-3 bg-[#050c1d]/40">
                <form onSubmit={handleAskMarites} className="flex flex-col sm:flex-row gap-2 pt-2">
                  <div className="relative flex-1 min-w-0">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={askQuery}
                      onChange={(e) => setAskQuery(e.target.value)}
                      placeholder={`Ask Marites for live updates within 48h (${SCOPE_LABELS[maritesScope]})…`}
                      maxLength={300}
                      className="w-full pl-9 pr-3 py-2 rounded-lg bg-[#040b1b] border border-white/15 focus:border-cyan-400/60 focus:outline-none text-xs text-white placeholder:text-slate-500"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={askLoading || !askQuery.trim() || marites?.configured === false}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-sky-500/25 border border-sky-400/45 text-sky-100 hover:bg-sky-500/35 disabled:opacity-50 shrink-0"
                  >
                    <Send className={`w-3.5 h-3.5 ${askLoading ? 'animate-pulse' : ''}`} />
                    <span>{askLoading ? 'Searching…' : 'Search Live'}</span>
                  </button>
                </form>

                {askError && (
                  <div className="rounded-lg px-3 py-2 bg-rose-500/10 border border-rose-400/30 text-xs text-rose-200 flex items-center gap-2">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    <span>{askError}</span>
                  </div>
                )}

                {askResult && (
                  <div className="rounded-xl p-3.5 bg-[#061533]/90 border border-sky-400/30 space-y-2.5">
                    <div className="flex items-start justify-between gap-2 pb-2 border-b border-white/[0.08]">
                      <div className="min-w-0">
                        <div className="text-[11px] font-semibold text-sky-200 truncate">
                          “{askResult.query}”
                        </div>
                        <div className="text-[10px] font-mono text-slate-400 mt-0.5">
                          {SCOPE_LABELS[askResult.scope]} · Answered {formatRelativeTime(askResult.answeredAt)} · 48h web search
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setAskResult(null)}
                        className="text-slate-400 hover:text-white p-1 shrink-0"
                        aria-label="Clear answer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <SafeMarkdownContent text={askResult.answerText} />
                    <CitationStrip citations={askResult.citations} />
                  </div>
                )}
              </div>
            )}

            {/* Daily 48-Hour Live Brief Body */}
            <div className="border-t border-white/[0.08]">
              {marites?.brief ? (
                <div>
                  <button
                    type="button"
                    onClick={() => setBriefExpanded((v) => !v)}
                    className="w-full px-4 py-2.5 flex items-center justify-between gap-2 hover:bg-white/[0.03] transition-colors text-left"
                  >
                    <div className="flex flex-wrap items-center gap-2 min-w-0 text-xs">
                      <span className="font-semibold text-white">Daily 48-Hour Live Brief</span>
                      <span className="font-mono text-[10.5px] px-1.5 py-0.5 rounded bg-cyan-500/15 border border-cyan-400/30 text-cyan-200">
                        {marites.brief.dateKey}
                      </span>
                      <span className="text-[11px] text-slate-400">
                        {SCOPE_LABELS[marites.brief.scope]} · {marites.brief.citations.length} source{marites.brief.citations.length === 1 ? '' : 's'}
                      </span>
                    </div>
                    {briefExpanded ? (
                      <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                    )}
                  </button>

                  {briefExpanded && (
                    <div className="px-4 pb-4 pt-1 space-y-3 max-h-[380px] overflow-y-auto">
                      <SafeMarkdownContent text={marites.brief.summaryText} />
                      <CitationStrip citations={marites.brief.citations} />
                    </div>
                  )}
                </div>
              ) : (
                <div className="px-4 py-3.5 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
                  <span>
                    {isScanning
                      ? 'Marites is scanning the web for live stories from the past 48 hours…'
                      : 'No daily web briefing yet. Click Run Daily Scan to gather verified live updates across World, National PH, and Region 3.'}
                  </span>
                </div>
              )}
            </div>
          </section>

          {/* Category Filter Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'all', label: 'All Headlines (15)' },
                  { id: 'world', label: 'World News (5)' },
                  { id: 'national', label: 'National · Philippines (5)' },
                  { id: 'region3', label: 'Region 3 & Central Luzon (5)' },
                ] as const
              ).map((item) => {
                const active = tab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setTab(item.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                      active
                        ? 'bg-cyan-500/20 border-cyan-400/50 text-cyan-200'
                        : 'bg-[#071636]/70 border-white/10 text-slate-300 hover:border-white/25'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
            <span className="text-[11px] text-slate-400">
              Top 5 live RSS headlines per section · prioritized within {news?.windowHours ?? 48}h
            </span>
          </div>

          {error && (
            <div className="rounded-xl px-4 py-3 text-xs border bg-rose-500/10 border-rose-400/35 text-rose-200 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* 3-Column Live News Grid */}
          <div
            className={`grid gap-4 items-start ${
              tab === 'all' ? 'grid-cols-1 lg:grid-cols-3' : 'grid-cols-1 max-w-3xl'
            }`}
          >
            {showWorld && (
              <NewsColumn
                title="World News"
                subtitle="Top 5 live international headlines"
                icon={Globe2}
                accentClass="bg-sky-500/20 border-sky-400/40 text-sky-300"
                badgeClass="bg-sky-500/15 border-sky-400/35 text-sky-200"
                section={news?.world}
                loading={loading}
              />
            )}
            {showNational && (
              <NewsColumn
                title="National (Philippines)"
                subtitle="Top 5 live Philippine headlines"
                icon={Flag}
                accentClass="bg-amber-500/20 border-amber-400/40 text-amber-300"
                badgeClass="bg-amber-500/15 border-amber-400/35 text-amber-200"
                section={news?.national}
                loading={loading}
              />
            )}
            {showRegion3 && (
              <NewsColumn
                title="Region 3 & Central Luzon"
                subtitle="Tarlac, Pampanga, Bulacan, Bataan, Zambales, Nueva Ecija"
                icon={MapPin}
                accentClass="bg-emerald-500/20 border-emerald-400/40 text-emerald-300"
                badgeClass="bg-emerald-500/15 border-emerald-400/35 text-emerald-200"
                section={news?.region3}
                loading={loading}
              />
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
