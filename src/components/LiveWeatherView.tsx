import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  Cloud,
  CloudDrizzle,
  CloudLightning,
  CloudRain,
  CloudSun,
  Droplets,
  ExternalLink,
  LocateFixed,
  MapPin,
  MessageSquare,
  Radar,
  RefreshCw,
  Search,
  Send,
  ShieldAlert,
  Sun,
  Thermometer,
  Umbrella,
  Wind,
  Wrench,
  X,
} from 'lucide-react';
import mayweatherAvatar from '../assets/images/mayweather_agent_avatar_1798697515256.jpg';

interface LiveWeatherPayload {
  location: string;
  queryCity: string;
  coordinates: { lat: number; lon: number };
  timezone: string;
  source: string;
  updatedAt: string;
  current: {
    tempC: number;
    feelsLikeC: number;
    humidity: number;
    windKph: number;
    precipitationMm: number;
    isDay: boolean;
    code: number;
    condition: string;
  };
  daily: Array<{
    date: string;
    code: number;
    condition: string;
    maxC: number;
    minC: number;
    rainChance: number;
    uvMax?: number | null;
    sunrise?: string;
    sunset?: string;
  }>;
}

type MayWeatherFocus = 'overview' | 'advisories' | 'commute' | 'outlook';
type MayWeatherAlertLevel = 'normal' | 'caution' | 'alert';

interface MayWeatherCitation {
  title: string;
  url: string;
}

interface MayWeatherToolStep {
  tool: string;
  summary: string;
  timestamp: string;
}

interface MayWeatherBrief {
  location: string;
  focus: MayWeatherFocus;
  generatedAt: string;
  alertLevel: MayWeatherAlertLevel;
  summaryText: string;
  model: string;
  toolTrace: MayWeatherToolStep[];
  citations: MayWeatherCitation[];
}

interface MayWeatherStatePayload {
  agent?: {
    id: string;
    name: string;
    role: string;
    capabilities: string[];
  };
  configured: boolean;
  running: boolean;
  lastError: string | null;
  brief: MayWeatherBrief | null;
}

interface MayWeatherAskResult {
  query: string;
  location: string;
  alertLevel: MayWeatherAlertLevel;
  answeredAt: string;
  answerText: string;
  toolTrace: MayWeatherToolStep[];
  citations: MayWeatherCitation[];
}

const FOCUS_LABELS: Record<MayWeatherFocus, string> = {
  overview: 'Overview',
  advisories: 'Advisories',
  commute: 'Commute',
  outlook: '5-Day Outlook',
};

const QUICK_ASK_SAMPLES = [
  'Do I need an umbrella today?',
  'Any PAGASA or storm alerts nearby?',
  'Compare Tarlac City vs Baguio weather',
];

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
  if (!iso) return 'Just now';
  const ts = new Date(iso).getTime();
  if (Number.isNaN(ts)) return 'Just now';
  const diffMin = Math.max(0, Math.floor((Date.now() - ts) / 60000));
  if (diffMin < 1) return 'Just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  return `${diffDay}d ago`;
}

function renderInlineBold(text: string): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  const regex = /\*\*(.+?)\*\*/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let key = 0;
  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) nodes.push(text.slice(lastIndex, match.index));
    nodes.push(
      <strong key={`b-${key++}`} className="font-semibold text-white">
        {match[1]}
      </strong>
    );
    lastIndex = match.index + match[0].length;
  }
  if (lastIndex < text.length) nodes.push(text.slice(lastIndex));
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
              <span className="text-[10.5px] font-mono font-bold text-sky-300/90 tabular-nums pt-0.5 shrink-0 w-5">
                {String(idx + 1).padStart(2, '0')}
              </span>
              <span className="min-w-0 flex-1">{renderInlineBold(item.content)}</span>
            </li>
          ))}
        </ol>
      );
    } else {
      blocks.push(
        <ul key={`ul-${listKey++}`} className="space-y-1 pl-4 list-disc marker:text-sky-400/75">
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
          className="text-xs font-bold uppercase tracking-wide text-sky-200 pt-2 first:pt-0 pb-1 border-b border-white/[0.07]"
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

function AlertBadge({ level }: { level: MayWeatherAlertLevel }) {
  if (level === 'alert') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-rose-500/20 border border-rose-400/45 text-[10px] font-mono font-semibold text-rose-200">
        <ShieldAlert className="w-3 h-3" />
        Advisory Alert
      </span>
    );
  }
  if (level === 'caution') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-500/15 border border-amber-400/40 text-[10px] font-mono font-semibold text-amber-200">
        <AlertTriangle className="w-3 h-3" />
        Watch
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-500/15 border border-emerald-400/35 text-[10px] font-mono font-semibold text-emerald-200">
      Clear
    </span>
  );
}

function AgentTraceAndSources({
  toolTrace,
  citations,
}: {
  toolTrace: MayWeatherToolStep[];
  citations: MayWeatherCitation[];
}) {
  const validCitations = citations.filter((c) => isSafeHttpUrl(c.url));
  if (toolTrace.length === 0 && validCitations.length === 0) return null;

  return (
    <div className="pt-2.5 border-t border-white/[0.08] space-y-2">
      {toolTrace.length > 0 && (
        <div className="space-y-1">
          <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400 inline-flex items-center gap-1">
            <Wrench className="w-3 h-3 text-sky-300/80" />
            Agent Tool Steps ({toolTrace.length})
          </div>
          <div className="flex flex-wrap gap-1.5">
            {toolTrace.map((step, idx) => (
              <span
                key={`${step.tool}-${idx}`}
                className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-[#050c1d]/85 border border-sky-400/20 text-[10px] text-slate-300"
              >
                <span className="font-mono text-sky-300/90">
                  {step.tool === 'google_search' ? 'web_search' : 'live_weather'}
                </span>
                <span className="text-slate-400 max-w-[260px] truncate">{step.summary}</span>
              </span>
            ))}
          </div>
        </div>
      )}

      {validCitations.length > 0 && (
        <div className="space-y-1">
          <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
            Verified Advisory Sources ({validCitations.length})
          </div>
          <div className="flex flex-wrap gap-1.5">
            {validCitations.map((cite, idx) => (
              <a
                key={`${cite.url}-${idx}`}
                href={cite.url}
                target="_blank"
                rel="noopener noreferrer"
                title={cite.title}
                className="inline-flex items-center gap-1 max-w-[240px] px-2 py-1 rounded-md bg-[#050c1d]/80 border border-white/[0.09] hover:border-sky-400/50 text-[10.5px] text-sky-200 hover:text-white transition-colors"
              >
                <span className="truncate">{cite.title || getHostname(cite.url)}</span>
                <ExternalLink className="w-2.5 h-2.5 shrink-0 text-slate-400" />
              </a>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

interface LiveWeatherViewProps {
  onBack: () => void;
  onToast?: (message: string) => void;
}

const STORAGE_KEY = 'elfabrix_weather_city';
const AUTOSYNC_STORAGE_KEY = 'elfabrix_weather_autosync';
const DEFAULT_LOCATION = 'Tarlac City, Philippines';
const MIN_MOVE_KM = 1.0;

function emitWeatherUpdated(data: LiveWeatherPayload) {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent('elfabrix-weather-updated', {
      detail: {
        location: (data.location || DEFAULT_LOCATION).split(',')[0],
        fullLocation: data.location || DEFAULT_LOCATION,
        tempC: Number(data.current?.tempC ?? 0),
        condition: data.current?.condition || 'Live',
      },
    })
  );
}

type LocationSyncSource = 'gps' | 'ip' | 'manual';

function distanceKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const r = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return 2 * r * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function formatCoords(lat: number, lon: number): string {
  const latDir = lat >= 0 ? 'N' : 'S';
  const lonDir = lon >= 0 ? 'E' : 'W';
  return `${Math.abs(lat).toFixed(4)}°${latDir}, ${Math.abs(lon).toFixed(4)}°${lonDir}`;
}

function WeatherIcon({ code, className }: { code: number; className?: string }) {
  if (code === 0 || code === 1) return <Sun className={className} />;
  if (code === 2) return <CloudSun className={className} />;
  if (code >= 95) return <CloudLightning className={className} />;
  if (code >= 61 && code <= 82) return <CloudRain className={className} />;
  if (code >= 51 && code <= 55) return <CloudDrizzle className={className} />;
  return <Cloud className={className} />;
}

function formatDayLabel(isoDate: string, idx: number): string {
  if (idx === 0) return 'Today';
  const d = new Date(`${isoDate}T00:00:00`);
  if (Number.isNaN(d.getTime())) return isoDate;
  return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
}

export function LiveWeatherView({ onBack, onToast }: LiveWeatherViewProps) {
  const [autoSync, setAutoSync] = useState<boolean>(() => {
    try {
      const saved = window.localStorage.getItem(AUTOSYNC_STORAGE_KEY);
      return saved === 'true';
    } catch {
      return false;
    }
  });
  const [city, setCity] = useState<string>(() => {
    try {
      const locationOn = window.localStorage.getItem(AUTOSYNC_STORAGE_KEY) === 'true';
      if (!locationOn) {
        return DEFAULT_LOCATION;
      }
      return window.localStorage.getItem(STORAGE_KEY)?.trim() || DEFAULT_LOCATION;
    } catch {
      return DEFAULT_LOCATION;
    }
  });
  const [searchInput, setSearchInput] = useState(city);
  const [weather, setWeather] = useState<LiveWeatherPayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [locating, setLocating] = useState(false);
  const [syncSource, setSyncSource] = useState<LocationSyncSource>('manual');
  const [syncHint, setSyncHint] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const lastCoordsRef = useRef<{ lat: number; lon: number } | null>(null);
  const cityRef = useRef(city);
  cityRef.current = city;

  // MayWeather agentic weather intelligence state
  const [mwState, setMwState] = useState<MayWeatherStatePayload | null>(null);
  const [mwFocus, setMwFocus] = useState<MayWeatherFocus>('overview');
  const [mwRunning, setMwRunning] = useState(false);
  const [mwError, setMwError] = useState<string | null>(null);
  const [mwBriefExpanded, setMwBriefExpanded] = useState(true);

  const [mwAskOpen, setMwAskOpen] = useState(false);
  const [mwAskQuery, setMwAskQuery] = useState('');
  const [mwAskLoading, setMwAskLoading] = useState(false);
  const [mwAskError, setMwAskError] = useState<string | null>(null);
  const [mwAskResult, setMwAskResult] = useState<MayWeatherAskResult | null>(null);

  const persistAutoSync = useCallback((next: boolean) => {
    setAutoSync(next);
    try {
      window.localStorage.setItem(AUTOSYNC_STORAGE_KEY, String(next));
    } catch {
      // ignore storage quota
    }
  }, []);

  const loadWeatherByCity = useCallback(
    async (targetCity: string, options?: { showNotice?: boolean; source?: LocationSyncSource }) => {
      const cleaned = targetCity.trim() || DEFAULT_LOCATION;
      setLoading(true);
      setError(null);
      try {
        const res = await fetch(`/api/weather/live?city=${encodeURIComponent(cleaned)}`);
        const data = (await res.json().catch(() => ({}))) as LiveWeatherPayload & {
          error?: string;
        };
        if (!res.ok) {
          throw new Error(data.error || `HTTP ${res.status}`);
        }
        setWeather(data);
        const savedLabel = data.queryCity || cleaned;
        setCity(savedLabel);
        setSearchInput(savedLabel);
        setSyncSource(options?.source ?? 'manual');
        lastCoordsRef.current = null;
        try {
          window.localStorage.setItem(STORAGE_KEY, savedLabel);
        } catch {
          // ignore storage quota
        }
        emitWeatherUpdated(data);
        if (options?.showNotice) {
          onToast?.(`Weather updated for ${data.location}.`);
        }
      } catch (err: any) {
        setError(err?.message || 'Unable to load live weather.');
      } finally {
        setLoading(false);
      }
    },
    [onToast]
  );

  const loadWeatherByCoords = useCallback(
    async (
      lat: number,
      lon: number,
      options?: { source?: LocationSyncSource; label?: string; showNotice?: boolean }
    ) => {
      setLoading(true);
      setError(null);
      try {
        const params = new URLSearchParams({
          lat: String(lat),
          lon: String(lon),
          ...(options?.label ? { label: options.label } : {}),
        });
        const res = await fetch(`/api/weather/live?${params.toString()}`);
        const data = (await res.json().catch(() => ({}))) as LiveWeatherPayload & {
          error?: string;
        };
        if (!res.ok) {
          throw new Error(data.error || `HTTP ${res.status}`);
        }
        setWeather(data);
        const resolvedCity = data.queryCity || data.location;
        setCity(resolvedCity);
        setSearchInput(resolvedCity);
        setSyncSource(options?.source ?? 'gps');
        lastCoordsRef.current = { lat, lon };
        try {
          window.localStorage.setItem(STORAGE_KEY, resolvedCity);
        } catch {
          // ignore storage quota
        }
        emitWeatherUpdated(data);
        if (options?.showNotice) {
          onToast?.(`Location synchronized: ${data.location}`);
        }
      } catch (err: any) {
        setError(err?.message || 'Unable to load live weather for your location.');
      } finally {
        setLoading(false);
      }
    },
    [onToast]
  );

  const resolveIpLocation = useCallback(
    async (showNotice = false): Promise<boolean> => {
      try {
        const res = await fetch(
          'https://api.bigdatacloud.net/data/reverse-geocode-client?localityLanguage=en'
        );
        if (!res.ok) return false;
        const geo = (await res.json()) as {
          latitude?: number;
          longitude?: number;
          city?: string;
          locality?: string;
          principalSubdivision?: string;
          countryName?: string;
        };
        const label = [geo.city || geo.locality, geo.principalSubdivision, geo.countryName]
          .filter(Boolean)
          .filter((v, idx, arr) => arr.indexOf(v) === idx)
          .join(', ');
        if (typeof geo.latitude === 'number' && typeof geo.longitude === 'number') {
          setSyncHint('Synced using approximate IP location (browser GPS unavailable).');
          await loadWeatherByCoords(geo.latitude, geo.longitude, {
            source: 'ip',
            label,
            showNotice,
          });
          return true;
        }
        const cityFallback = geo.city || geo.locality;
        if (cityFallback) {
          setSyncHint('Synced using approximate IP location (browser GPS unavailable).');
          await loadWeatherByCity(cityFallback, { source: 'ip', showNotice });
          return true;
        }
        return false;
      } catch {
        return false;
      }
    },
    [loadWeatherByCity, loadWeatherByCoords]
  );

  const syncCurrentLocation = useCallback(
    async (showNotice = false) => {
      setLocating(true);
      setSyncHint(null);
      try {
        if (typeof navigator !== 'undefined' && navigator.geolocation) {
          const position = await new Promise<GeolocationPosition>((resolve, reject) => {
            navigator.geolocation.getCurrentPosition(resolve, reject, {
              enableHighAccuracy: false,
              timeout: 8000,
              maximumAge: 5 * 60 * 1000,
            });
          }).catch(() => null);

          if (position) {
            setSyncHint(null);
            await loadWeatherByCoords(
              position.coords.latitude,
              position.coords.longitude,
              { source: 'gps', showNotice }
            );
            return;
          }
        }

        const ipOk = await resolveIpLocation(showNotice);
        if (!ipOk) {
          setSyncHint(`Auto-location unavailable — showing default (${DEFAULT_LOCATION}).`);
          await loadWeatherByCity(DEFAULT_LOCATION, { source: 'manual', showNotice });
        }
      } finally {
        setLocating(false);
      }
    },
    [loadWeatherByCity, loadWeatherByCoords, resolveIpLocation]
  );

  // Initial load on mount: use live GPS/IP if Turn On Location is ON, otherwise default to Tarlac City, Philippines
  useEffect(() => {
    if (autoSync) {
      void syncCurrentLocation(false);
    } else {
      void loadWeatherByCity(DEFAULT_LOCATION, { source: 'manual' });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Periodic 10-minute weather refresh
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (autoSync) {
        if (lastCoordsRef.current) {
          void loadWeatherByCoords(lastCoordsRef.current.lat, lastCoordsRef.current.lon, {
            source: syncSource === 'ip' ? 'ip' : 'gps',
          });
        } else {
          void syncCurrentLocation(false);
        }
      } else {
        void loadWeatherByCity(cityRef.current, { source: 'manual' });
      }
    }, 10 * 60 * 1000);

    return () => window.clearInterval(timer);
  }, [autoSync, syncSource, loadWeatherByCity, loadWeatherByCoords, syncCurrentLocation]);

  // Continuously watch device movement while Auto-Sync is enabled
  useEffect(() => {
    if (!autoSync || typeof navigator === 'undefined' || !navigator.geolocation) {
      return;
    }
    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        const nextLat = pos.coords.latitude;
        const nextLon = pos.coords.longitude;
        const prev = lastCoordsRef.current;
        if (prev && distanceKm(prev.lat, prev.lon, nextLat, nextLon) < MIN_MOVE_KM) {
          return;
        }
        setSyncHint(null);
        void loadWeatherByCoords(nextLat, nextLon, { source: 'gps' });
      },
      () => {
        // Silent — initial sync already handles IP fallback cleanly
      },
      { enableHighAccuracy: false, maximumAge: 60_000, timeout: 15_000 }
    );
    return () => navigator.geolocation.clearWatch(watchId);
  }, [autoSync, loadWeatherByCoords]);

  // Re-sync automatically when returning to the tab while Auto-Sync is enabled
  useEffect(() => {
    if (!autoSync) return;
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void syncCurrentLocation(false);
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [autoSync, syncCurrentLocation]);

  const handleRefresh = () => {
    if (autoSync) {
      void syncCurrentLocation(true);
    } else if (lastCoordsRef.current) {
      void loadWeatherByCoords(lastCoordsRef.current.lat, lastCoordsRef.current.lon, {
        source: syncSource,
        showNotice: true,
      });
    } else {
      void loadWeatherByCity(city, { source: 'manual', showNotice: true });
    }
  };

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchInput.trim()) return;
    persistAutoSync(false);
    setSyncHint(null);
    void loadWeatherByCity(searchInput.trim(), { source: 'manual', showNotice: true });
  };

  const handleToggleAutoSync = () => {
    const next = !autoSync;
    persistAutoSync(next);
    if (next) {
      setSyncHint(null);
      void syncCurrentLocation(true);
    } else {
      setSyncHint(`Turn On Location is OFF — using default (${DEFAULT_LOCATION}).`);
      setSearchInput(DEFAULT_LOCATION);
      void loadWeatherByCity(DEFAULT_LOCATION, { source: 'manual', showNotice: true });
    }
  };

  const loadMayWeatherState = useCallback(async () => {
    try {
      const res = await fetch('/api/weather/mayweather');
      if (!res.ok) return;
      const data = (await res.json()) as MayWeatherStatePayload;
      setMwState(data);
    } catch {
      // silent retry
    }
  }, []);

  useEffect(() => {
    void loadMayWeatherState();
  }, [loadMayWeatherState]);

  const buildActiveLocationBody = useCallback(() => {
    if (lastCoordsRef.current) {
      return {
        lat: lastCoordsRef.current.lat,
        lon: lastCoordsRef.current.lon,
        label: weather?.location || cityRef.current,
        city: weather?.queryCity || cityRef.current,
      };
    }
    return {
      city: weather?.queryCity || cityRef.current || DEFAULT_LOCATION,
      label: weather?.location || cityRef.current || DEFAULT_LOCATION,
    };
  }, [weather]);

  const handleRunMayWeatherBrief = useCallback(async () => {
    setMwRunning(true);
    setMwError(null);
    try {
      const res = await fetch('/api/weather/mayweather/brief', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...buildActiveLocationBody(),
          focus: mwFocus,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as MayWeatherStatePayload & { error?: string };
      if (!res.ok) {
        throw new Error(data.error || `HTTP ${res.status}`);
      }
      setMwState((prev) => ({ agent: prev?.agent, ...data }));
      setMwBriefExpanded(true);
      onToast?.(`MayWeather live ${FOCUS_LABELS[mwFocus].toLowerCase()} brief ready.`);
    } catch (err: any) {
      setMwError(err?.message || 'Unable to run MayWeather analysis.');
    } finally {
      setMwRunning(false);
    }
  }, [buildActiveLocationBody, mwFocus, onToast]);

  const submitMayWeatherQuestion = useCallback(
    async (question: string) => {
      const trimmed = question.trim();
      if (!trimmed) return;
      setMwAskLoading(true);
      setMwAskError(null);
      try {
        const res = await fetch('/api/weather/mayweather/ask', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            query: trimmed,
            ...buildActiveLocationBody(),
          }),
        });
        const data = (await res.json().catch(() => ({}))) as MayWeatherAskResult & { error?: string };
        if (!res.ok) {
          throw new Error(data.error || `HTTP ${res.status}`);
        }
        setMwAskResult(data);
        setMwAskQuery('');
      } catch (err: any) {
        setMwAskError(err?.message || 'MayWeather could not answer your question.');
      } finally {
        setMwAskLoading(false);
      }
    },
    [buildActiveLocationBody]
  );

  const handleAskMayWeatherSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void submitMayWeatherQuestion(mwAskQuery);
  };

  const quickCities = ['Tarlac City', 'Manila', 'Quezon City', 'Cebu', 'Davao', 'Singapore', 'Tokyo'];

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
            <CloudSun className="w-5 h-5 text-sky-300 shrink-0" />
            <h1 className="text-sm sm:text-base font-bold text-white truncate">
              Live Weather Update
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {weather && (
            <span className="hidden sm:inline text-[11px] font-mono text-slate-400">
              Updated {new Date(weather.updatedAt).toLocaleTimeString()}
            </span>
          )}
          <button
            type="button"
            onClick={handleRefresh}
            disabled={loading || locating}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-sky-500/20 border border-sky-400/35 text-sky-200 hover:bg-sky-500/30 disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading || locating ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-6 py-6">
        <div className="max-w-4xl mx-auto space-y-5">
          {/* City Search & Auto-Sync Location */}
          <section className="rounded-2xl bg-[#071636]/80 border border-cyan-400/20 p-4 space-y-3">
            <form onSubmit={handleSearch} className="flex flex-col sm:flex-row gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Search city (default: Tarlac City, Philippines)…"
                  className="w-full h-10 pl-9 pr-3 rounded-xl bg-[#050c1d] border border-white/15 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
                />
              </div>
              <button
                type="submit"
                disabled={loading || !searchInput.trim()}
                className="h-10 px-5 rounded-xl text-xs font-semibold bg-cyan-500 text-slate-950 hover:bg-cyan-400 disabled:opacity-50 shrink-0"
              >
                Check Weather
              </button>
              <button
                type="button"
                onClick={() => {
                  persistAutoSync(true);
                  void syncCurrentLocation(true);
                }}
                disabled={locating}
                className="h-10 px-4 rounded-xl text-xs font-semibold bg-sky-500/20 border border-sky-400/40 text-sky-200 hover:bg-sky-500/30 disabled:opacity-50 inline-flex items-center justify-center gap-1.5 shrink-0"
              >
                <LocateFixed className={`w-3.5 h-3.5 ${locating ? 'animate-pulse' : ''}`} />
                <span>{locating ? 'Locating…' : 'Sync Location'}</span>
              </button>
            </form>

            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-1.5">
                {quickCities.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => {
                      persistAutoSync(false);
                      setSyncHint(null);
                      setSearchInput(c);
                      void loadWeatherByCity(c, { source: 'manual', showNotice: true });
                    }}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border transition-colors ${
                      !autoSync && city.toLowerCase() === c.toLowerCase()
                        ? 'bg-sky-500/25 border-sky-400/50 text-sky-200'
                        : 'bg-white/[0.04] border-white/10 text-slate-300 hover:border-white/25'
                    }`}
                  >
                    {c}
                  </button>
                ))}
              </div>

              <button
                type="button"
                role="switch"
                aria-checked={autoSync}
                onClick={handleToggleAutoSync}
                className={`inline-flex items-center gap-2 px-2.5 py-1 rounded-lg border text-[11.5px] font-semibold transition-colors shrink-0 ${
                  autoSync
                    ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
                    : 'bg-white/[0.04] border-white/15 text-slate-300 hover:border-cyan-400/40'
                }`}
              >
                <span
                  className={`relative inline-flex h-4 w-7 items-center rounded-full transition-colors ${
                    autoSync ? 'bg-emerald-400' : 'bg-slate-600'
                  }`}
                >
                  <span
                    className={`inline-block h-3 w-3 transform rounded-full bg-slate-950 transition-transform ${
                      autoSync ? 'translate-x-3.5' : 'translate-x-0.5'
                    }`}
                  />
                </span>
                <span>Turn On Location</span>
                <span
                  className={`text-[9.5px] font-mono uppercase px-1 rounded ${
                    autoSync ? 'bg-emerald-400/25 text-emerald-100' : 'bg-white/10 text-slate-400'
                  }`}
                >
                  {autoSync ? 'ON' : 'OFF'}
                </span>
              </button>
            </div>

            {syncHint && (
              <p className="text-[11px] text-slate-400">{syncHint}</p>
            )}
          </section>

          {error && (
            <div className="rounded-xl px-4 py-3 text-xs border bg-rose-500/10 border-rose-400/35 text-rose-200 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* MayWeather — Agentic Live Weather Intelligence */}
          <section className="rounded-2xl bg-gradient-to-br from-[#082147]/95 via-[#071636]/90 to-[#06122c]/95 border border-sky-400/35 shadow-[0_0_28px_rgba(56,189,248,0.09)] overflow-hidden">
            {/* Agent Header Bar */}
            <div className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="relative shrink-0">
                  <img
                    src={mayweatherAvatar}
                    alt="MayWeather live weather intelligence agent"
                    className="w-14 h-14 rounded-full object-cover border-2 border-sky-400/60 shadow-[0_0_18px_rgba(56,189,248,0.3)]"
                  />
                  <span
                    className={`absolute bottom-0.5 right-0.5 w-3.5 h-3.5 rounded-full border-2 border-[#071636] ${
                      mwRunning || mwState?.running
                        ? 'bg-amber-400 animate-pulse'
                        : mwState?.configured === false
                        ? 'bg-rose-400'
                        : 'bg-emerald-400'
                    }`}
                  />
                </div>
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-base font-bold text-white tracking-tight">MayWeather</h2>
                    <span className="text-[11px] font-medium text-sky-200/90">
                      Agentic Live Weather Intelligence
                    </span>
                    {mwState?.brief?.alertLevel && (
                      <AlertBadge level={mwState.brief.alertLevel} />
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-400">
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5 text-sky-300/80" />
                      Active target: {weather?.location || city}
                    </span>
                    <span className="text-slate-500">·</span>
                    <span>Tools: Live Telemetry + Advisory Web Search</span>
                    {mwState?.brief?.generatedAt && (
                      <span className="font-mono text-slate-300/90">
                        · {formatRelativeTime(mwState.brief.generatedAt)}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <div className="inline-flex items-center p-0.5 rounded-lg bg-[#050c1d]/80 border border-white/10">
                  {(['overview', 'advisories', 'commute', 'outlook'] as const).map((fc) => {
                    const active = mwFocus === fc;
                    return (
                      <button
                        key={fc}
                        type="button"
                        onClick={() => setMwFocus(fc)}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors ${
                          active
                            ? 'bg-sky-500/25 text-sky-100 border border-sky-400/45'
                            : 'text-slate-400 hover:text-slate-200 border border-transparent'
                        }`}
                      >
                        {FOCUS_LABELS[fc]}
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={() => setMwAskOpen((prev) => !prev)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                    mwAskOpen
                      ? 'bg-cyan-500/20 border-cyan-400/50 text-cyan-100'
                      : 'bg-white/[0.05] border-white/15 text-slate-200 hover:border-sky-400/45'
                  }`}
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                  <span>Ask MayWeather</span>
                </button>

                <button
                  type="button"
                  onClick={() => void handleRunMayWeatherBrief()}
                  disabled={mwRunning || Boolean(mwState?.running) || mwState?.configured === false}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-sky-500/25 border border-sky-400/55 text-sky-100 hover:bg-sky-500/35 disabled:opacity-50 transition-colors"
                >
                  <Radar className={`w-3.5 h-3.5 ${mwRunning || mwState?.running ? 'animate-spin' : ''}`} />
                  <span>{mwRunning || mwState?.running ? 'Analyzing…' : 'Run Live Brief'}</span>
                </button>
              </div>
            </div>

            {/* Config or Error Banners */}
            {mwState?.configured === false && (
              <div className="mx-4 mb-3 rounded-xl px-3.5 py-2.5 bg-amber-500/10 border border-amber-400/35 text-xs text-amber-200 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>
                  MayWeather is waiting for the server intelligence key configuration. Live Open-Meteo telemetry below continues updating normally.
                </span>
              </div>
            )}
            {(mwError || mwState?.lastError) && (
              <div className="mx-4 mb-3 rounded-xl px-3.5 py-2.5 bg-rose-500/10 border border-rose-400/35 text-xs text-rose-200 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span className="truncate">{mwError || mwState?.lastError}</span>
                </div>
                {mwError && (
                  <button
                    type="button"
                    onClick={() => setMwError(null)}
                    className="text-rose-200/80 hover:text-white shrink-0"
                    aria-label="Dismiss error"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            )}

            {/* Collapsible Ask MayWeather Panel */}
            {mwAskOpen && (
              <div className="px-4 pb-4 pt-2 border-t border-white/[0.07] space-y-2.5 bg-[#050c1d]/40">
                <form onSubmit={handleAskMayWeatherSubmit} className="flex flex-col sm:flex-row gap-2">
                  <div className="relative flex-1 min-w-0">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={mwAskQuery}
                      onChange={(e) => setMwAskQuery(e.target.value)}
                      placeholder="Ask MayWeather about rain, storms, heat index, or compare cities…"
                      maxLength={300}
                      className="w-full pl-9 pr-3 py-2 rounded-lg bg-[#040b1b] border border-white/15 focus:border-sky-400/60 focus:outline-none text-xs text-white placeholder:text-slate-500"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={mwAskLoading || !mwAskQuery.trim() || mwState?.configured === false}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-cyan-500/25 border border-cyan-400/45 text-cyan-100 hover:bg-cyan-500/35 disabled:opacity-50 shrink-0"
                  >
                    <Send className={`w-3.5 h-3.5 ${mwAskLoading ? 'animate-pulse' : ''}`} />
                    <span>{mwAskLoading ? 'Checking…' : 'Ask Agent'}</span>
                  </button>
                </form>

                <div className="flex flex-wrap gap-1.5">
                  {QUICK_ASK_SAMPLES.map((sample) => (
                    <button
                      key={sample}
                      type="button"
                      disabled={mwAskLoading || mwState?.configured === false}
                      onClick={() => void submitMayWeatherQuestion(sample)}
                      className="px-2.5 py-1 rounded-md bg-white/[0.04] border border-white/10 hover:border-sky-400/45 text-[10.5px] text-slate-300 hover:text-white transition-colors disabled:opacity-50"
                    >
                      {sample}
                    </button>
                  ))}
                </div>

                {mwAskError && (
                  <div className="rounded-lg px-3 py-2 bg-rose-500/10 border border-rose-400/30 text-xs text-rose-200 flex items-center gap-2">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    <span>{mwAskError}</span>
                  </div>
                )}

                {mwAskResult && (
                  <div className="rounded-xl p-3.5 bg-[#061533]/90 border border-sky-400/30 space-y-2.5">
                    <div className="flex items-start justify-between gap-2 pb-2 border-b border-white/[0.08]">
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-[11px] font-semibold text-sky-200 truncate">
                            “{mwAskResult.query}”
                          </span>
                          <AlertBadge level={mwAskResult.alertLevel} />
                        </div>
                        <div className="text-[10px] font-mono text-slate-400">
                          {mwAskResult.location} · Answered {formatRelativeTime(mwAskResult.answeredAt)}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setMwAskResult(null)}
                        className="text-slate-400 hover:text-white p-1 shrink-0"
                        aria-label="Clear answer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <SafeMarkdownContent text={mwAskResult.answerText} />
                    <AgentTraceAndSources
                      toolTrace={mwAskResult.toolTrace}
                      citations={mwAskResult.citations}
                    />
                  </div>
                )}
              </div>
            )}

            {/* Latest Live Weather Briefing */}
            <div className="border-t border-white/[0.08]">
              {mwState?.brief ? (
                <div>
                  <button
                    type="button"
                    onClick={() => setMwBriefExpanded((v) => !v)}
                    className="w-full px-4 py-2.5 flex items-center justify-between gap-2 hover:bg-white/[0.03] transition-colors text-left"
                  >
                    <div className="flex flex-wrap items-center gap-2 min-w-0 text-xs">
                      <span className="font-semibold text-white">Live Weather Briefing</span>
                      <span className="font-mono text-[10.5px] px-1.5 py-0.5 rounded bg-sky-500/15 border border-sky-400/30 text-sky-200">
                        {FOCUS_LABELS[mwState.brief.focus]}
                      </span>
                      <span className="text-[11px] text-slate-400 truncate">
                        {mwState.brief.location} · {mwState.brief.toolTrace.length} tool call{mwState.brief.toolTrace.length === 1 ? '' : 's'}
                      </span>
                    </div>
                    {mwBriefExpanded ? (
                      <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                    )}
                  </button>

                  {mwBriefExpanded && (
                    <div className="px-4 pb-4 pt-1 space-y-3 max-h-[340px] overflow-y-auto">
                      <SafeMarkdownContent text={mwState.brief.summaryText} />
                      <AgentTraceAndSources
                        toolTrace={mwState.brief.toolTrace}
                        citations={mwState.brief.citations}
                      />
                    </div>
                  )}
                </div>
              ) : (
                <div className="px-4 py-3 text-xs text-slate-400">
                  {mwRunning || mwState?.running
                    ? 'MayWeather is querying live telemetry and checking weather advisories…'
                    : 'Click Run Live Brief to generate an agentic weather advisory and next-12-hours plan for your active location.'}
                </div>
              )}
            </div>
          </section>

          {/* Current Weather Hero Card */}
          {weather ? (
            <>
              <section className="rounded-2xl bg-gradient-to-br from-[#0b2350] via-[#07183b] to-[#051129] border border-sky-400/30 p-6 flex flex-col md:flex-row md:items-center justify-between gap-6">
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-sky-300">
                    <span className="inline-flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5" />
                      <span>{weather.location}</span>
                    </span>
                    <span className="text-[10.5px] font-mono text-cyan-200/85">
                      {autoSync && syncSource === 'gps'
                        ? '· GPS location (override active)'
                        : autoSync && syncSource === 'ip'
                        ? '· IP location (override active)'
                        : weather.location.toLowerCase().includes('tarlac')
                        ? '· Default location (Turn On Location is OFF)'
                        : '· Manual city selection'}
                    </span>
                  </div>
                  <div className="flex items-center gap-4">
                    <span className="text-5xl sm:text-6xl font-bold text-white tabular-nums tracking-tight">
                      {weather.current.tempC}°C
                    </span>
                    <WeatherIcon
                      code={weather.current.code}
                      className="w-12 h-12 sm:w-14 sm:h-14 text-amber-300"
                    />
                  </div>
                  <p className="text-sm font-semibold text-slate-100">
                    {weather.current.condition}
                  </p>
                  <p className="text-[11px] font-mono text-slate-400">
                    {formatCoords(weather.coordinates.lat, weather.coordinates.lon)} · {weather.timezone} · {weather.source}
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-3 w-full md:w-auto md:min-w-[300px]">
                  <div className="rounded-xl bg-[#050c1d]/70 border border-white/[0.08] p-3.5">
                    <p className="text-[11px] text-slate-400 inline-flex items-center gap-1">
                      <Thermometer className="w-3.5 h-3.5 text-amber-300" /> Feels Like
                    </p>
                    <p className="text-lg font-bold text-white tabular-nums mt-1">
                      {weather.current.feelsLikeC}°C
                    </p>
                  </div>
                  <div className="rounded-xl bg-[#050c1d]/70 border border-white/[0.08] p-3.5">
                    <p className="text-[11px] text-slate-400 inline-flex items-center gap-1">
                      <Droplets className="w-3.5 h-3.5 text-sky-300" /> Humidity
                    </p>
                    <p className="text-lg font-bold text-white tabular-nums mt-1">
                      {weather.current.humidity}%
                    </p>
                  </div>
                  <div className="rounded-xl bg-[#050c1d]/70 border border-white/[0.08] p-3.5">
                    <p className="text-[11px] text-slate-400 inline-flex items-center gap-1">
                      <Wind className="w-3.5 h-3.5 text-cyan-300" /> Wind Speed
                    </p>
                    <p className="text-lg font-bold text-white tabular-nums mt-1">
                      {weather.current.windKph} km/h
                    </p>
                  </div>
                  <div className="rounded-xl bg-[#050c1d]/70 border border-white/[0.08] p-3.5">
                    <p className="text-[11px] text-slate-400 inline-flex items-center gap-1">
                      <Umbrella className="w-3.5 h-3.5 text-indigo-300" /> Rain (Now)
                    </p>
                    <p className="text-lg font-bold text-white tabular-nums mt-1">
                      {weather.current.precipitationMm} mm
                    </p>
                  </div>
                </div>
              </section>

              {/* 5-Day Forecast */}
              <section className="rounded-2xl bg-[#071636]/80 border border-white/[0.08] p-5 space-y-3">
                <h2 className="text-sm font-semibold text-white">5-Day Forecast</h2>
                <div className="grid grid-cols-1 sm:grid-cols-5 gap-2.5">
                  {weather.daily.map((day, idx) => (
                    <div
                      key={day.date}
                      className="rounded-xl bg-[#050c1d]/75 border border-white/[0.08] p-3.5 flex sm:flex-col items-center justify-between gap-2 text-center"
                    >
                      <p className="text-xs font-semibold text-slate-200">
                        {formatDayLabel(day.date, idx)}
                      </p>
                      <WeatherIcon code={day.code} className="w-7 h-7 text-sky-300" />
                      <p className="text-[11px] text-slate-400 line-clamp-1">{day.condition}</p>
                      <div className="flex items-center gap-1.5 text-xs font-mono tabular-nums">
                        <span className="text-white font-semibold">{day.maxC}°</span>
                        <span className="text-slate-500">/</span>
                        <span className="text-slate-400">{day.minC}°</span>
                      </div>
                      <p className="text-[10.5px] font-mono text-sky-300/90">
                        Rain {day.rainChance}%
                      </p>
                    </div>
                  ))}
                </div>
              </section>
            </>
          ) : loading ? (
            <div className="rounded-2xl bg-[#071636]/60 border border-white/[0.08] p-12 text-center text-xs text-slate-400">
              Loading live weather update…
            </div>
          ) : null}
        </div>
      </main>
    </div>
  );
}
