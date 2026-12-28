import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Bot,
  Calendar,
  CheckCircle2,
  Download,
  Pause,
  Play,
  RefreshCw,
  Route,
  Search,
} from 'lucide-react';
import type { ActivityEvent, AgentRecord, NavSection } from '../../types';

interface LiveActivityViewProps {
  initialActivity: ActivityEvent[];
  agents: AgentRecord[];
  onNavigate: (section: NavSection) => void;
  onInspectAgent: (agent: AgentRecord) => void;
  onExportJson?: () => void;
}

const KIND_META: Record<
  ActivityEvent['kind'],
  { label: string; severity: 'Info' | 'Success' | 'Warning'; badgeClass: string; icon: React.ComponentType<{ className?: string }> }
> = {
  deploy: {
    label: 'Agent Lifecycle',
    severity: 'Success',
    badgeClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-400/30',
    icon: Bot,
  },
  complete: {
    label: 'Execution',
    severity: 'Success',
    badgeClass: 'bg-sky-500/15 text-sky-300 border-sky-400/30',
    icon: CheckCircle2,
  },
  route: {
    label: 'Routing',
    severity: 'Info',
    badgeClass: 'bg-violet-500/15 text-violet-300 border-violet-400/30',
    icon: Route,
  },
  schedule: {
    label: 'Schedule',
    severity: 'Info',
    badgeClass: 'bg-amber-500/15 text-amber-300 border-amber-400/30',
    icon: Calendar,
  },
  alert: {
    label: 'Alert',
    severity: 'Warning',
    badgeClass: 'bg-rose-500/15 text-rose-300 border-rose-400/30',
    icon: AlertTriangle,
  },
};

export function LiveActivityView({
  initialActivity,
  agents,
  onInspectAgent,
  onExportJson,
}: LiveActivityViewProps) {
  const [events, setEvents] = useState<ActivityEvent[]>(initialActivity);
  const [feedPaused, setFeedPaused] = useState(false);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'All' | ActivityEvent['kind']>('All');
  const [connectionState, setConnectionState] = useState<'Connected' | 'Disconnected' | 'Checking'>('Checking');
  const [lastRefreshed, setLastRefreshed] = useState<string | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const fetchActivity = useCallback(async () => {
    setIsRefreshing(true);
    try {
      const res = await fetch('/api/activity');
      if (!res.ok) throw new Error('Activity API unavailable');
      const data = await res.json();
      if (Array.isArray(data)) {
        // Deduplicate by event ID while preserving newest order
        const seen = new Set<string>();
        const normalized: ActivityEvent[] = [];
        for (const item of data as ActivityEvent[]) {
          if (item && typeof item.id === 'string' && !seen.has(item.id)) {
            seen.add(item.id);
            normalized.push(item);
          }
        }
        setEvents(normalized);
        setConnectionState('Connected');
        setLastRefreshed(new Date().toLocaleTimeString());
      } else {
        setConnectionState('Disconnected');
      }
    } catch {
      setConnectionState('Disconnected');
    } finally {
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void fetchActivity();
  }, [fetchActivity]);

  useEffect(() => {
    if (feedPaused) return;
    const id = window.setInterval(() => {
      void fetchActivity();
    }, 15000);
    return () => window.clearInterval(id);
  }, [feedPaused, fetchActivity]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return events.filter((ev) => {
      if (categoryFilter !== 'All' && ev.kind !== categoryFilter) return false;
      if (q) {
        return (
          ev.title.toLowerCase().includes(q) ||
          ev.detail.toLowerCase().includes(q) ||
          ev.id.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [events, search, categoryFilter]);

  const findRelatedAgent = (text: string): AgentRecord | undefined => {
    const lower = text.toLowerCase();
    return agents.find((a) => lower.includes(a.name.toLowerCase()));
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <section className="panel-surface rounded-2xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Activity className="w-5 h-5 text-cyan-300" />
            <h1 className="text-xl font-bold text-white tracking-tight">Activity &amp; Logs</h1>
            <span
              className={`px-2.5 py-0.5 rounded-full text-[11px] font-mono font-semibold border ${
                connectionState === 'Connected'
                  ? 'bg-emerald-500/15 text-emerald-300 border-emerald-400/30'
                  : connectionState === 'Checking'
                  ? 'bg-sky-500/15 text-sky-300 border-sky-400/30'
                  : 'bg-rose-500/15 text-rose-300 border-rose-400/30'
              }`}
            >
              {connectionState === 'Connected'
                ? 'Source: /api/activity · Polling'
                : connectionState === 'Checking'
                ? 'Checking stream…'
                : 'Stream Disconnected (Showing last loaded)'}
            </span>
          </div>
          <p className="text-xs text-slate-400">
            Unified live event stream and chronological audit trail across agents, workflows, routing, and system alerts.
            {lastRefreshed ? ` · Last refreshed: ${lastRefreshed}` : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setFeedPaused((p) => !p)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-[#0f2148] border border-white/15 text-slate-100 hover:border-cyan-400/50 transition-colors"
          >
            {feedPaused ? <Play className="w-3.5 h-3.5 text-emerald-300" /> : <Pause className="w-3.5 h-3.5 text-amber-300" />}
            <span>{feedPaused ? 'Resume Auto-Refresh' : 'Pause Visual Feed'}</span>
          </button>
          <button
            type="button"
            onClick={() => void fetchActivity()}
            disabled={isRefreshing}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-cyan-500/20 border border-cyan-400/40 text-cyan-100 hover:bg-cyan-500/30 disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
            <span>Refresh Now</span>
          </button>
          {onExportJson && (
            <button
              type="button"
              onClick={onExportJson}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-[#0f2148] border border-white/15 text-slate-100 hover:border-cyan-400/50 transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export JSON</span>
            </button>
          )}
        </div>
      </section>

      {/* Filters */}
      <section className="panel-surface rounded-2xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter by event title, detail, or correlation ID..."
            className="w-full h-9 pl-9 pr-3 rounded-lg bg-[#07122a] border border-white/15 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400/70"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {(['All', 'deploy', 'complete', 'route', 'schedule', 'alert'] as const).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-medium border transition-colors ${
                categoryFilter === cat
                  ? 'bg-cyan-500/20 border-cyan-400/50 text-cyan-100'
                  : 'bg-[#07122a]/70 border-white/10 text-slate-400 hover:text-white'
              }`}
            >
              {cat === 'All' ? `All (${events.length})` : KIND_META[cat].label}
            </button>
          ))}
        </div>
      </section>

      {/* Stream List */}
      <section className="panel-surface rounded-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3 border-b border-white/[0.08] text-[11px] font-mono text-slate-400">
          <span>
            Showing {filtered.length} of {events.length} event(s)
            {feedPaused ? ' · Visual feed paused (backend continues recording)' : ''}
          </span>
          <span>Live polling + audit history</span>
        </div>

        {filtered.length === 0 ? (
          <div className="p-10 text-center text-xs text-slate-400">
            No matching activity events found for the current filter.
          </div>
        ) : (
          <div className="divide-y divide-white/[0.06]">
            {filtered.map((ev) => {
              const meta = KIND_META[ev.kind];
              const Icon = meta.icon;
              const matchedAgent = findRelatedAgent(`${ev.title} ${ev.detail}`);
              return (
                <div
                  key={ev.id}
                  className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-white/[0.025] transition-colors"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <div className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 mt-0.5 ${meta.badgeClass}`}>
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-xs font-semibold text-white">{ev.title}</p>
                        <span className={`px-2 py-0.5 rounded text-[10px] font-mono border ${meta.badgeClass}`}>
                          {meta.label}
                        </span>
                        {ev.actor && (
                          <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-sky-500/10 text-sky-300 border border-sky-400/20">
                            {ev.actor}
                          </span>
                        )}
                        <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-white/[0.05] text-slate-400 border border-white/10">
                          ID: {ev.id}
                        </span>
                      </div>
                      <p className="text-xs text-slate-300">{ev.detail}</p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 shrink-0 sm:pl-4">
                    {matchedAgent && (
                      <button
                        type="button"
                        onClick={() => onInspectAgent(matchedAgent)}
                        className="px-2.5 py-1 rounded-md text-[11px] font-medium bg-sky-500/15 border border-sky-400/30 text-sky-200 hover:bg-sky-500/25"
                      >
                        Inspect {matchedAgent.name}
                      </button>
                    )}
                    <span className="text-[11px] font-mono text-slate-400 tabular-nums">
                      {ev.time}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
