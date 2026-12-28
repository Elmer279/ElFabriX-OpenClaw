import React, { useCallback, useEffect, useState } from 'react';
import { Activity, Cpu, Gauge, HardDrive, Network, RefreshCw, Server, Wrench } from 'lucide-react';
import type { NavSection } from '../../types';

interface PerformanceViewProps {
  onNavigate: (section: NavSection) => void;
}

interface HealthResponse {
  status?: string;
  uptime?: number;
  timestamp?: string;
}

interface LaptopStatusResponse {
  allowlistCount: number;
  geminiConfigured: boolean;
  telegramConfigured: boolean;
  counts: {
    logs: number;
    repairs: number;
    pendingApprovals: number;
    activeSchedules: number;
  };
}

export function PerformanceView({ onNavigate }: PerformanceViewProps) {
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [healthError, setHealthError] = useState(false);
  const [laptopStatus, setLaptopStatus] = useState<LaptopStatusResponse | null>(null);
  const [latencyMs, setLatencyMs] = useState<number | null>(null);
  const [lastRefreshed, setLastRefreshed] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const probeMetrics = useCallback(async () => {
    setIsLoading(true);
    setHealthError(false);
    const start = performance.now();
    try {
      const [hRes, lRes] = await Promise.all([
        fetch('/api/health'),
        fetch('/api/laptop-manager/status'),
      ]);
      const elapsed = Math.round(performance.now() - start);
      setLatencyMs(elapsed);

      if (hRes.ok) {
        const hData = (await hRes.json()) as HealthResponse;
        setHealth(hData);
      } else {
        setHealthError(true);
        setHealth(null);
      }

      if (lRes.ok) {
        setLaptopStatus((await lRes.json()) as LaptopStatusResponse);
      } else {
        setLaptopStatus(null);
      }
      setLastRefreshed(new Date().toLocaleTimeString());
    } catch {
      setHealthError(true);
      setHealth(null);
      setLaptopStatus(null);
      setLatencyMs(null);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void probeMetrics();
  }, [probeMetrics]);

  const hostTelemetryCards = [
    { label: 'Host CPU Usage', icon: Cpu, value: 'Unavailable', note: 'Requires local Windows Python agent' },
    { label: 'Host RAM Usage', icon: Server, value: 'Unavailable', note: 'Requires local Windows Python agent' },
    { label: 'Disk & Storage I/O', icon: HardDrive, value: 'Unavailable', note: 'Requires local Windows Python agent' },
    { label: 'Network Bandwidth', icon: Network, value: 'Unavailable', note: 'Requires local Windows Python agent' },
  ];

  return (
    <div className="space-y-4">
      <section className="panel-surface rounded-2xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Gauge className="w-5 h-5 text-cyan-300" />
            <h1 className="text-xl font-bold text-white tracking-tight">Performance &amp; Telemetry</h1>
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-mono bg-emerald-500/15 text-emerald-300 border border-emerald-400/30">
              Verified Sources Only
            </span>
          </div>
          <p className="text-xs text-slate-400">
            Displays real backend health and round-trip latency. Host hardware metrics stay honestly marked Unavailable until a trusted telemetry source is connected.
            {lastRefreshed ? ` · Last probe: ${lastRefreshed}` : ''}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void probeMetrics()}
            disabled={isLoading}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-cyan-500/20 border border-cyan-400/40 text-cyan-100 hover:bg-cyan-500/30 disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            <span>Re-probe Sources</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('efx-mod-i')}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-[#0f2148] border border-white/15 text-slate-100 hover:border-cyan-400/50"
          >
            <Wrench className="w-3.5 h-3.5" />
            <span>Open AI Laptop Manager</span>
          </button>
        </div>
      </section>

      {/* Verified Backend Service Metrics */}
      <section className="space-y-2.5">
        <h2 className="text-sm font-semibold text-white">Verified Backend Service Metrics</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div className="panel-surface rounded-2xl p-4 space-y-1">
            <p className="text-[11px] font-mono uppercase text-slate-400">API Health</p>
            <p className={`text-lg font-bold ${health && !healthError ? 'text-emerald-300' : 'text-rose-300'}`}>
              {health && !healthError ? (health.status || 'Healthy') : 'Unavailable'}
            </p>
            <p className="text-[10.5px] font-mono text-slate-500">Source: GET /api/health</p>
          </div>
          <div className="panel-surface rounded-2xl p-4 space-y-1">
            <p className="text-[11px] font-mono uppercase text-slate-400">API Probe Latency</p>
            <p className="text-lg font-bold text-cyan-300 tabular-nums">
              {latencyMs !== null ? `${latencyMs} ms` : 'Unavailable'}
            </p>
            <p className="text-[10.5px] font-mono text-slate-500">Source: Browser round-trip</p>
          </div>
          <div className="panel-surface rounded-2xl p-4 space-y-1">
            <p className="text-[11px] font-mono uppercase text-slate-400">Allowlisted Ops</p>
            <p className="text-lg font-bold text-white tabular-nums">
              {laptopStatus ? laptopStatus.allowlistCount : 'Unavailable'}
            </p>
            <p className="text-[10.5px] font-mono text-slate-500">Source: /api/laptop-manager/status</p>
          </div>
          <div className="panel-surface rounded-2xl p-4 space-y-1">
            <p className="text-[11px] font-mono uppercase text-slate-400">Audit Events Recorded</p>
            <p className="text-lg font-bold text-white tabular-nums">
              {laptopStatus ? laptopStatus.counts.logs : 'Unavailable'}
            </p>
            <p className="text-[10.5px] font-mono text-slate-500">Source: /api/laptop-manager/status</p>
          </div>
        </div>
      </section>

      {/* Honest Host Hardware Telemetry */}
      <section className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-white">Host Hardware Telemetry</h2>
          <span className="text-[11px] font-mono text-amber-300">
            No simulated numbers — connect local agent for live readings
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {hostTelemetryCards.map((card) => {
            const Icon = card.icon;
            return (
              <div key={card.label} className="panel-surface rounded-2xl p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-mono text-slate-400 uppercase">{card.label}</span>
                  <Icon className="w-4 h-4 text-slate-500" />
                </div>
                <p className="text-base font-semibold text-slate-400">{card.value}</p>
                <p className="text-[11px] text-slate-500">{card.note}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Model / Provider Telemetry Note */}
      <section className="panel-surface rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <p className="text-sm font-semibold text-white flex items-center gap-2">
            <Activity className="w-4 h-4 text-cyan-300" />
            AI Provider &amp; Token Usage Telemetry
          </p>
          <p className="text-xs text-slate-400">
            Gemini API Key: {laptopStatus === null ? 'Unknown' : laptopStatus.geminiConfigured ? 'Configured (server-side)' : 'Needs Key'}.
            Detailed token/billing charts remain hidden until provider billing APIs supply real time-series metrics.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('provider-discovery')}
          className="px-3 py-2 rounded-lg text-xs font-semibold bg-[#0f2148] border border-white/15 text-slate-100 hover:border-cyan-400/50 shrink-0"
        >
          Check Provider Status
        </button>
      </section>
    </div>
  );
}
