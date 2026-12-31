import React, { useEffect, useMemo, useState } from 'react';
import {
  Briefcase,
  Calendar,
  ChevronDown,
  ChevronUp,
  CloudSun,
  CornerDownLeft,
  DollarSign,
  HelpCircle,
  Megaphone,
  MessageSquare,
  Newspaper,
  NotebookPen,
  Server,
  Terminal,
} from 'lucide-react';
import type { CalendarEventRecord, WorkspaceNoteRecord } from '../services/firebaseDb';
import type { HeadAgentId, HeadAgentState } from '../data/elfabrixCommandData';
import type { LiveNewsPayload } from './NewsUpdateView';

export type PromptCategory =
  | 'message'
  | 'query'
  | 'command'
  | 'weather'
  | 'news'
  | 'calendar'
  | 'notes'
  | 'admin'
  | 'finance'
  | 'marketing'
  | 'it';

export interface QuickPromptItem {
  id: string;
  category: PromptCategory;
  text: string;
  isLive?: boolean;
  targetAgent?: HeadAgentId;
}

const LOCAL_CALENDAR_KEY = 'elfabrix-internal-calendar-v1';
const LOCAL_NOTES_KEY = 'elfabrix-internal-notes-v1';
const WEATHER_CITY_KEY = 'elfabrix_weather_city';

function readLocalArray<T>(key: string): T[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

export const QUICK_PROMPTS: QuickPromptItem[] = [
  {
    id: 'msg-1',
    category: 'message',
    text: 'Good afternoon ElFabriX, give me a quick status briefing.',
  },
  {
    id: 'msg-2',
    category: 'message',
    text: 'Send a summary update to Telegram.',
  },
  {
    id: 'msg-3',
    category: 'message',
    text: 'Draft a follow-up message for our partner.',
  },
  {
    id: 'msg-4',
    category: 'message',
    text: 'Notify the team that deployment review is starting.',
  },
  {
    id: 'qry-1',
    category: 'query',
    text: 'Summarize IT server health and recent errors.',
  },
  {
    id: 'qry-2',
    category: 'query',
    text: 'Which agents are currently active or idle?',
  },
  {
    id: 'qry-3',
    category: 'query',
    text: 'What are my pending approvals and deadlines today?',
  },
  {
    id: 'qry-4',
    category: 'query',
    text: 'Check the latest live weather update for my location.',
  },
  {
    id: 'cmd-1',
    category: 'command',
    text: 'Start the morning multi-agent briefing workflow.',
  },
  {
    id: 'cmd-2',
    category: 'command',
    text: 'List all active project applications and progress.',
  },
  {
    id: 'cmd-3',
    category: 'command',
    text: 'Run system diagnostics and report any warnings.',
  },
  {
    id: 'cmd-4',
    category: 'command',
    text: 'Prepare a release readiness checklist for review.',
  },
  {
    id: 'wth-1',
    category: 'weather',
    text: 'Get the current weather and temperature for my live location.',
  },
  {
    id: 'wth-2',
    category: 'weather',
    text: 'Show today’s hourly weather forecast and rain chance.',
  },
  {
    id: 'wth-3',
    category: 'weather',
    text: 'Summarize the 7-day weather outlook and UV index.',
  },
  {
    id: 'wth-4',
    category: 'weather',
    text: 'Check humidity, wind speed, and sunrise/sunset times.',
  },
  {
    id: 'wth-5',
    category: 'weather',
    text: 'Ask MayWeather for a live weather briefing and rain advisory.',
  },
  {
    id: 'cal-1',
    category: 'calendar',
    text: 'Show all meetings, events, and deadlines scheduled today.',
  },
  {
    id: 'cal-2',
    category: 'calendar',
    text: 'Schedule a team review meeting tomorrow at 9:00 AM.',
  },
  {
    id: 'cal-3',
    category: 'calendar',
    text: 'List my upcoming calendar reminders for this week.',
  },
  {
    id: 'cal-4',
    category: 'calendar',
    text: 'Find free time slots on my calendar this afternoon.',
  },
  {
    id: 'nte-1',
    category: 'notes',
    text: 'Show all my pinned notes and recent action items.',
  },
  {
    id: 'nte-2',
    category: 'notes',
    text: 'Create a new note summarizing today’s key decisions.',
  },
  {
    id: 'nte-3',
    category: 'notes',
    text: 'Search my notes for pending tasks and follow-ups.',
  },
  {
    id: 'nte-4',
    category: 'notes',
    text: 'Add a quick note: review deployment logs and backups.',
  },
  {
    id: 'nws-1',
    category: 'news',
    text: 'Give me the Top 5 live World News updates today.',
  },
  {
    id: 'nws-2',
    category: 'news',
    text: 'Summarize the Top 5 National (Philippines) headlines.',
  },
  {
    id: 'nws-3',
    category: 'news',
    text: 'Check the Top 5 local news from Region 3 and Central Luzon.',
  },
  {
    id: 'nws-4',
    category: 'news',
    text: 'Brief me on the biggest breaking story across World, PH, and Tarlac.',
  },
  {
    id: 'nws-5',
    category: 'news',
    text: 'Ask Marites for today’s live 48-hour news briefing.',
  },
];

const CATEGORY_META: Record<
  PromptCategory,
  {
    label: string;
    short: string;
    icon: React.ComponentType<{ className?: string }>;
    darkBadge: string;
    lightBadge: string;
  }
> = {
  message: {
    label: 'Messages',
    short: 'MSG',
    icon: MessageSquare,
    darkBadge: 'text-sky-300 bg-sky-500/15 border-sky-400/30',
    lightBadge: 'text-sky-700 bg-sky-50 border-sky-200',
  },
  query: {
    label: 'Queries',
    short: 'QRY',
    icon: HelpCircle,
    darkBadge: 'text-amber-300 bg-amber-500/15 border-amber-400/30',
    lightBadge: 'text-amber-700 bg-amber-50 border-amber-200',
  },
  command: {
    label: 'Commands',
    short: 'CMD',
    icon: Terminal,
    darkBadge: 'text-emerald-300 bg-emerald-500/15 border-emerald-400/30',
    lightBadge: 'text-emerald-700 bg-emerald-50 border-emerald-200',
  },
  weather: {
    label: 'Weather',
    short: 'WTH',
    icon: CloudSun,
    darkBadge: 'text-cyan-300 bg-cyan-500/15 border-cyan-400/30',
    lightBadge: 'text-cyan-700 bg-cyan-50 border-cyan-200',
  },
  news: {
    label: 'News',
    short: 'NWS',
    icon: Newspaper,
    darkBadge: 'text-indigo-300 bg-indigo-500/15 border-indigo-400/30',
    lightBadge: 'text-indigo-700 bg-indigo-50 border-indigo-200',
  },
  calendar: {
    label: 'Calendar',
    short: 'CAL',
    icon: Calendar,
    darkBadge: 'text-orange-300 bg-orange-500/15 border-orange-400/30',
    lightBadge: 'text-orange-700 bg-orange-50 border-orange-200',
  },
  notes: {
    label: 'Notes',
    short: 'NTE',
    icon: NotebookPen,
    darkBadge: 'text-violet-300 bg-violet-500/15 border-violet-400/30',
    lightBadge: 'text-violet-700 bg-violet-50 border-violet-200',
  },
  admin: {
    label: 'Admin',
    short: 'ADM',
    icon: Briefcase,
    darkBadge: 'text-sky-300 bg-sky-500/15 border-sky-400/30',
    lightBadge: 'text-sky-700 bg-sky-50 border-sky-200',
  },
  finance: {
    label: 'Finance',
    short: 'FIN',
    icon: DollarSign,
    darkBadge: 'text-emerald-300 bg-emerald-500/15 border-emerald-400/30',
    lightBadge: 'text-emerald-700 bg-emerald-50 border-emerald-200',
  },
  marketing: {
    label: 'Marketing',
    short: 'MKT',
    icon: Megaphone,
    darkBadge: 'text-amber-300 bg-amber-500/15 border-amber-400/30',
    lightBadge: 'text-amber-700 bg-amber-50 border-amber-200',
  },
  it: {
    label: 'IT',
    short: 'IT',
    icon: Server,
    darkBadge: 'text-cyan-300 bg-cyan-500/15 border-cyan-400/30',
    lightBadge: 'text-cyan-700 bg-cyan-50 border-cyan-200',
  },
};

export const HEAD_AGENT_PROMPTS: QuickPromptItem[] = [
  {
    id: 'ha-adm-1',
    category: 'admin',
    targetAgent: 'admin',
    text: 'Admin Agent: Draft the daily morning briefing and inbox triage summary.',
  },
  {
    id: 'ha-adm-2',
    category: 'admin',
    targetAgent: 'admin',
    text: 'Admin Agent: Review today’s calendar events, docs, and pending files.',
  },
  {
    id: 'ha-adm-3',
    category: 'admin',
    targetAgent: 'admin',
    text: 'Admin Agent: Draft a polite email reply for partner follow-up.',
  },
  {
    id: 'ha-fin-1',
    category: 'finance',
    targetAgent: 'finance',
    text: 'Finance Agent: Review upcoming software subscription renewals.',
  },
  {
    id: 'ha-fin-2',
    category: 'finance',
    targetAgent: 'finance',
    text: 'Finance Agent: Summarize open invoices and monthly expenses report.',
  },
  {
    id: 'ha-fin-3',
    category: 'finance',
    targetAgent: 'finance',
    text: 'Finance Agent: Flag any unusual charges or due approvals before payment.',
  },
  {
    id: 'ha-mkt-1',
    category: 'marketing',
    targetAgent: 'marketing',
    text: 'Marketing Agent: Prepare the Facebook Page content calendar draft.',
  },
  {
    id: 'ha-mkt-2',
    category: 'marketing',
    targetAgent: 'marketing',
    text: 'Marketing Agent: Draft customer inquiry replies for my approval.',
  },
  {
    id: 'ha-mkt-3',
    category: 'marketing',
    targetAgent: 'marketing',
    text: 'Marketing Agent: Summarize engagement ideas and upcoming post drafts.',
  },
  {
    id: 'ha-it-1',
    category: 'it',
    targetAgent: 'it',
    text: 'IT Agent: Run a Hostinger server audit and backup schedule check.',
  },
  {
    id: 'ha-it-2',
    category: 'it',
    targetAgent: 'it',
    text: 'IT Agent: Check dev repository health, deployments, and server uptime.',
  },
  {
    id: 'ha-it-3',
    category: 'it',
    targetAgent: 'it',
    text: 'IT Agent: Report any config changes requiring my approval.',
  },
];

export interface WeatherSummaryLite {
  location: string;
  tempC: number;
  condition: string;
}

interface OrbPromptLibraryProps {
  onSelect: (text: string, targetAgent?: HeadAgentId) => void;
  isDark?: boolean;
  defaultOpen?: boolean;
  compact?: boolean;
  title?: string;
  weatherSummary?: WeatherSummaryLite | null;
  mode?: 'orb' | 'head-agents';
  headAgents?: HeadAgentState[];
}

export function OrbPromptLibrary({
  onSelect,
  isDark = true,
  defaultOpen = false,
  compact = false,
  title = 'Quick Messages, Queries & Commands',
  weatherSummary,
  mode = 'orb',
  headAgents,
}: OrbPromptLibraryProps) {
  const [open, setOpen] = useState(defaultOpen);
  const [filter, setFilter] = useState<'all' | PromptCategory>('all');
  const [lastPickedId, setLastPickedId] = useState<string | null>(null);
  const [localWeather, setLocalWeather] = useState<WeatherSummaryLite | null>(null);
  const [liveNews, setLiveNews] = useState<LiveNewsPayload | null>(null);
  const [calendarItems, setCalendarItems] = useState<CalendarEventRecord[]>([]);
  const [noteItems, setNoteItems] = useState<WorkspaceNoteRecord[]>([]);

  const syncLocalWorkspaceContent = () => {
    const events = readLocalArray<CalendarEventRecord>(LOCAL_CALENDAR_KEY)
      .filter((ev) => ev && ev.title && !ev.completed)
      .slice(0, 6);
    const notes = readLocalArray<WorkspaceNoteRecord>(LOCAL_NOTES_KEY)
      .filter((n) => n && (n.title || n.content))
      .sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)))
      .slice(0, 6);
    setCalendarItems(events);
    setNoteItems(notes);
  };

  useEffect(() => {
    if (!open || mode !== 'orb') return;
    syncLocalWorkspaceContent();

    const onStorage = (e: StorageEvent) => {
      if (!e.key || e.key === LOCAL_CALENDAR_KEY || e.key === LOCAL_NOTES_KEY) {
        syncLocalWorkspaceContent();
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [open, mode]);

  useEffect(() => {
    if (!open || mode !== 'orb' || weatherSummary) return;
    let cancelled = false;
    const DEFAULT_WEATHER_CITY = 'Tarlac City, Philippines';
    const loadWeather = async () => {
      try {
        let city = DEFAULT_WEATHER_CITY;
        try {
          const locationOn = window.localStorage.getItem('elfabrix_weather_autosync') === 'true';
          if (locationOn) {
            city = window.localStorage.getItem(WEATHER_CITY_KEY)?.trim() || DEFAULT_WEATHER_CITY;
          }
        } catch {
          // ignore storage errors
        }
        const res = await fetch(`/api/weather/live?city=${encodeURIComponent(city)}`);
        if (!res.ok) return;
        const data = (await res.json()) as {
          location?: string;
          current?: { tempC?: number; condition?: string };
        };
        if (!cancelled && data.current) {
          setLocalWeather({
            location: (data.location || city).split(',')[0],
            tempC: Number(data.current.tempC ?? 0),
            condition: data.current.condition || 'Live',
          });
        }
      } catch {
        // leave empty when offline
      }
    };
    const onWeatherUpdated = (e: Event) => {
      const detail = (e as CustomEvent<WeatherSummaryLite>).detail;
      if (detail && typeof detail.location === 'string') {
        setLocalWeather({
          location: detail.location,
          tempC: Number(detail.tempC ?? 0),
          condition: detail.condition || 'Live',
        });
      } else {
        void loadWeather();
      }
    };
    void loadWeather();
    window.addEventListener('elfabrix-weather-updated', onWeatherUpdated);
    return () => {
      cancelled = true;
      window.removeEventListener('elfabrix-weather-updated', onWeatherUpdated);
    };
  }, [open, mode, weatherSummary]);

  useEffect(() => {
    if (!open || mode !== 'orb' || liveNews) return;
    let cancelled = false;
    const loadNews = async () => {
      try {
        const res = await fetch('/api/news/live');
        if (!res.ok) return;
        const data = (await res.json()) as LiveNewsPayload;
        if (!cancelled && data) {
          setLiveNews(data);
        }
      } catch {
        // leave empty when offline
      }
    };
    void loadNews();
    return () => {
      cancelled = true;
    };
  }, [open, mode, liveNews]);

  const effectiveWeather = weatherSummary ?? localWeather;

  const allItems = useMemo<QuickPromptItem[]>(() => {
    if (mode === 'head-agents') {
      const liveAgentItems: QuickPromptItem[] = (headAgents ?? []).map((agent) => ({
        id: `live-ha-${agent.id}`,
        category: agent.id,
        targetAgent: agent.id,
        isLive: true,
        text: `${agent.name}: Update status on “${agent.currentTask}” (${agent.progress}%).`,
      }));
      return [...liveAgentItems, ...HEAD_AGENT_PROMPTS];
    }

    const liveItems: QuickPromptItem[] = [];

    if (effectiveWeather) {
      liveItems.push({
        id: 'live-weather',
        category: 'weather',
        isLive: true,
        text: `Weather in ${effectiveWeather.location}: ${effectiveWeather.tempC}°C, ${effectiveWeather.condition}. Give advice & forecast.`,
      });
    }

    for (const ev of calendarItems) {
      const when = [ev.date, ev.time].filter(Boolean).join(' ');
      liveItems.push({
        id: `live-cal-${ev.id}`,
        category: 'calendar',
        isLive: true,
        text: `Calendar (${ev.category}): ${ev.title}${when ? ` — ${when}` : ''}.`,
      });
    }

    for (const note of noteItems) {
      const titleText = note.title?.trim() || 'Untitled note';
      const snippet = (note.content ?? '').replace(/\s+/g, ' ').trim().slice(0, 72);
      liveItems.push({
        id: `live-note-${note.id}`,
        category: 'notes',
        isLive: true,
        text: `Note “${titleText}”${snippet ? `: ${snippet}${note.content.length > 72 ? '…' : ''}` : ''}`,
      });
    }

    if (liveNews) {
      const worldTop = (liveNews.world?.items ?? []).slice(0, 2);
      const nationalTop = (liveNews.national?.items ?? []).slice(0, 2);
      const region3Top = (liveNews.region3?.items ?? []).slice(0, 2);
      for (const item of worldTop) {
        liveItems.push({
          id: `live-nws-w-${item.link}`,
          category: 'news',
          isLive: true,
          text: `World News: ${item.title} (${item.source})`,
        });
      }
      for (const item of nationalTop) {
        liveItems.push({
          id: `live-nws-ph-${item.link}`,
          category: 'news',
          isLive: true,
          text: `PH National: ${item.title} (${item.source})`,
        });
      }
      for (const item of region3Top) {
        liveItems.push({
          id: `live-nws-r3-${item.link}`,
          category: 'news',
          isLive: true,
          text: `Region 3: ${item.title} (${item.source})`,
        });
      }
    }

    return [...liveItems, ...QUICK_PROMPTS];
  }, [mode, headAgents, effectiveWeather, liveNews, calendarItems, noteItems]);

  const visibleItems =
    filter === 'all' ? allItems : allItems.filter((item) => item.category === filter);

  const handlePick = (item: QuickPromptItem) => {
    onSelect(item.text, item.targetAgent);
    setLastPickedId(item.id);
    window.setTimeout(() => {
      setLastPickedId((prev) => (prev === item.id ? null : prev));
    }, 1200);
  };

  const shellClass = isDark
    ? 'bg-[#041332]/75 border border-cyan-400/25 text-slate-200'
    : 'bg-slate-50 border border-slate-200 text-slate-800';

  const subtleBorder = isDark ? 'border-cyan-400/15' : 'border-slate-200';

  return (
    <div className={`w-full rounded-xl overflow-hidden ${shellClass}`}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className={`w-full flex items-center justify-between gap-2 px-3 ${
          compact ? 'py-1.5' : 'py-2'
        } text-left transition-colors ${
          isDark ? 'hover:bg-white/[0.04]' : 'hover:bg-slate-100'
        }`}
      >
        <div className="flex items-center gap-1.5 min-w-0">
          <MessageSquare
            className={`w-3.5 h-3.5 shrink-0 ${isDark ? 'text-cyan-300' : 'text-cyan-600'}`}
          />
          <span
            className={`font-semibold truncate ${compact ? 'text-[10.5px]' : 'text-[11px]'}`}
          >
            {title}
          </span>
          <span
            className={`text-[9.5px] font-mono px-1.5 py-0.5 rounded border shrink-0 ${
              isDark
                ? 'text-cyan-300/90 bg-cyan-500/10 border-cyan-400/25'
                : 'text-cyan-700 bg-cyan-50 border-cyan-200'
            }`}
          >
            {allItems.length}
          </span>
        </div>
        {open ? (
          <ChevronUp className={`w-3.5 h-3.5 shrink-0 ${isDark ? 'text-slate-400' : 'text-slate-500'}`} />
        ) : (
          <ChevronDown className={`w-3.5 h-3.5 shrink-0 ${isDark ? 'text-slate-400' : 'text-slate-500'}`} />
        )}
      </button>

      {open && (
        <div className={`border-t ${subtleBorder} px-2.5 py-2 space-y-2`}>
          {/* Category Filter Tabs */}
          <div className="flex flex-wrap items-center gap-1">
            {(mode === 'head-agents'
              ? ([
                  { id: 'all', label: 'All Head Agents' },
                  { id: 'admin', label: 'Admin' },
                  { id: 'finance', label: 'Finance' },
                  { id: 'marketing', label: 'Marketing' },
                  { id: 'it', label: 'IT' },
                ] as const)
              : ([
                  { id: 'all', label: 'All' },
                  { id: 'message', label: 'Messages' },
                  { id: 'query', label: 'Queries' },
                  { id: 'command', label: 'Commands' },
                  { id: 'weather', label: 'Weather' },
                  { id: 'news', label: 'News' },
                  { id: 'calendar', label: 'Calendar' },
                  { id: 'notes', label: 'Notes' },
                ] as const)
            ).map((tab) => {
              const active = filter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilter(tab.id)}
                  className={`px-2 py-0.5 rounded-md text-[10px] font-medium border transition-colors ${
                    active
                      ? isDark
                        ? 'bg-cyan-500/20 border-cyan-400/50 text-cyan-200'
                        : 'bg-cyan-50 border-cyan-500 text-cyan-800'
                      : isDark
                      ? 'bg-transparent border-white/10 text-slate-400 hover:text-slate-200'
                      : 'bg-white border-slate-200 text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* Clickable Live Content & Prompt Rows */}
          <div
            className={`space-y-1 ${compact ? 'max-h-[188px]' : 'max-h-[228px]'} overflow-y-auto pr-0.5`}
          >
            {visibleItems.map((item) => {
              const meta = CATEGORY_META[item.category];
              const Icon = meta.icon;
              const picked = lastPickedId === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handlePick(item)}
                  title="Click to insert into message box"
                  className={`w-full flex items-center gap-2 px-2 py-1.5 rounded-lg border text-left transition-colors ${
                    picked
                      ? isDark
                        ? 'bg-cyan-500/18 border-cyan-400/50 text-white'
                        : 'bg-cyan-50 border-cyan-400 text-cyan-950'
                      : isDark
                      ? 'bg-[#030e24]/80 border-white/[0.06] hover:border-cyan-400/40 hover:bg-[#06183a] text-slate-200'
                      : 'bg-white border-slate-200/80 hover:border-cyan-400 hover:bg-cyan-50/40 text-slate-700'
                  }`}
                >
                  <span
                    className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[9px] font-mono font-semibold shrink-0 ${
                      isDark ? meta.darkBadge : meta.lightBadge
                    }`}
                  >
                    <Icon className="w-2.5 h-2.5" />
                    {meta.short}
                  </span>
                  <span className="flex-1 text-[10.5px] leading-snug truncate">
                    {item.text}
                  </span>
                  {item.isLive && (
                    <span
                      className={`text-[8.5px] font-mono uppercase px-1 rounded shrink-0 ${
                        isDark ? 'bg-emerald-500/15 text-emerald-300' : 'bg-emerald-50 text-emerald-700'
                      }`}
                    >
                      Live
                    </span>
                  )}
                  <CornerDownLeft
                    className={`w-3 h-3 shrink-0 ${
                      picked
                        ? isDark
                          ? 'text-cyan-300'
                          : 'text-cyan-600'
                        : isDark
                        ? 'text-slate-500'
                        : 'text-slate-400'
                    }`}
                  />
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
