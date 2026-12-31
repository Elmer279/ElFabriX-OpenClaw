import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ExternalLink,
  Flag,
  Globe2,
  MapPin,
  Newspaper,
  RefreshCw,
} from 'lucide-react';

export interface LiveNewsItem {
  title: string;
  link: string;
  source: string;
  publishedAt: string;
}

export interface LiveNewsSection {
  items: LiveNewsItem[];
  error?: string;
}

export interface LiveNewsPayload {
  updatedAt: string;
  source: string;
  world: LiveNewsSection;
  national: LiveNewsSection;
  region3: LiveNewsSection;
}

interface NewsUpdateViewProps {
  onBack: () => void;
  onToast?: (message: string) => void;
}

type NewsTab = 'all' | 'world' | 'national' | 'region3';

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
          {items.map((item, idx) => (
            <li key={`${item.link}-${idx}`}>
              <a
                href={item.link}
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
                    <span className="font-mono shrink-0">{formatRelativeTime(item.publishedAt)}</span>
                  </div>
                </div>
                <ExternalLink className="w-3.5 h-3.5 text-slate-500 group-hover:text-cyan-300 shrink-0 mt-0.5" />
              </a>
            </li>
          ))}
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

  useEffect(() => {
    void loadNews(false, false);
    const timer = window.setInterval(() => void loadNews(true, false), 5 * 60 * 1000);
    return () => window.clearInterval(timer);
  }, [loadNews]);

  const showWorld = tab === 'all' || tab === 'world';
  const showNational = tab === 'all' || tab === 'national';
  const showRegion3 = tab === 'all' || tab === 'region3';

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
            <span>Refresh</span>
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-6 py-5">
        <div className="max-w-7xl mx-auto space-y-4">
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
              Showing strictly the top 5 live headlines per section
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
