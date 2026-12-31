import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Cloud,
  CloudDrizzle,
  CloudLightning,
  CloudRain,
  CloudSun,
  Droplets,
  MapPin,
  RefreshCw,
  Search,
  Sun,
  Thermometer,
  Umbrella,
  Wind,
} from 'lucide-react';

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
  }>;
}

interface LiveWeatherViewProps {
  onBack: () => void;
  onToast?: (message: string) => void;
}

const STORAGE_KEY = 'elfabrix_weather_city';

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
  const [city, setCity] = useState<string>(() => {
    try {
      return window.localStorage.getItem(STORAGE_KEY)?.trim() || 'Manila';
    } catch {
      return 'Manila';
    }
  });
  const [searchInput, setSearchInput] = useState(city);
  const [weather, setWeather] = useState<LiveWeatherPayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadWeather = useCallback(
    async (targetCity: string, showNotice = false) => {
      const cleaned = targetCity.trim() || 'Manila';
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
        setCity(cleaned);
        try {
          window.localStorage.setItem(STORAGE_KEY, cleaned);
        } catch {
          // ignore storage quota
        }
        if (showNotice) {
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

  useEffect(() => {
    void loadWeather(city);
    const timer = window.setInterval(() => {
      void loadWeather(city);
    }, 10 * 60 * 1000);
    return () => window.clearInterval(timer);
  }, [city, loadWeather]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchInput.trim()) return;
    void loadWeather(searchInput.trim(), true);
  };

  const quickCities = ['Manila', 'Quezon City', 'Cebu', 'Davao', 'Singapore', 'Tokyo'];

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
            onClick={() => void loadWeather(city, true)}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-sky-500/20 border border-sky-400/35 text-sky-200 hover:bg-sky-500/30 disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-6 py-6">
        <div className="max-w-4xl mx-auto space-y-5">
          {/* City Search */}
          <section className="rounded-2xl bg-[#071636]/80 border border-cyan-400/20 p-4 space-y-3">
            <form onSubmit={handleSearch} className="flex flex-col sm:flex-row gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Search city (e.g. Manila, Cebu, Davao, Tokyo)…"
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
            </form>
            <div className="flex flex-wrap items-center gap-1.5">
              {quickCities.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => {
                    setSearchInput(c);
                    void loadWeather(c, true);
                  }}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border transition-colors ${
                    city.toLowerCase() === c.toLowerCase()
                      ? 'bg-sky-500/25 border-sky-400/50 text-sky-200'
                      : 'bg-white/[0.04] border-white/10 text-slate-300 hover:border-white/25'
                  }`}
                >
                  {c}
                </button>
              ))}
            </div>
          </section>

          {error && (
            <div className="rounded-xl px-4 py-3 text-xs border bg-rose-500/10 border-rose-400/35 text-rose-200 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Current Weather Hero Card */}
          {weather ? (
            <>
              <section className="rounded-2xl bg-gradient-to-br from-[#0b2350] via-[#07183b] to-[#051129] border border-sky-400/30 p-6 flex flex-col md:flex-row md:items-center justify-between gap-6">
                <div className="space-y-2">
                  <p className="inline-flex items-center gap-1.5 text-xs font-medium text-sky-300">
                    <MapPin className="w-3.5 h-3.5" />
                    <span>{weather.location}</span>
                  </p>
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
                    {weather.timezone} · Source: {weather.source}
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
