import React, { useMemo, useState } from 'react';
import {
  Activity,
  AppWindow,
  BatteryCharging,
  Cpu,
  Folder,
  FolderPlus,
  HardDrive,
  MemoryStick,
  MoveRight,
  Network,
  RefreshCw,
  Search,
  ShieldCheck,
  Thermometer,
  Trash2,
  Wifi,
  Wrench,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  formatUptime,
  type LaptopTelemetrySnapshot,
} from '../../data/laptopManagerData';

export interface TelemetryPoint {
  time: string;
  cpu: number;
  ram: number;
  disk: number;
}

export interface FileEntry {
  name: string;
  path: string;
  isDir: boolean;
  sizeMb: number;
  modifiedAt: string;
}

interface SharedPanelProps {
  light: boolean;
  agentConnected: boolean;
  telemetry: LaptopTelemetrySnapshot | null;
  telemetrySource?: 'windows-agent' | 'server-host' | 'none';
  history: TelemetryPoint[];
  runningActionId: string | null;
  onRunAction: (actionId: string, params?: Record<string, unknown>) => void;
  onOpenSettings: () => void;
  fixerConnected?: boolean;
  onOpenFixer?: () => void;
}

export function cardClass(light: boolean): string {
  return light
    ? 'rounded-2xl border border-slate-200 bg-white shadow-sm'
    : 'rounded-2xl border border-white/10 bg-[#0b1836]/90 shadow-lg';
}

export function subCardClass(light: boolean): string {
  return light
    ? 'rounded-xl border border-slate-200 bg-slate-50'
    : 'rounded-xl border border-white/[0.08] bg-[#07122a]/80';
}

export function mutedText(light: boolean): string {
  return light ? 'text-slate-600' : 'text-slate-400';
}

function MetricBar({
  value,
  light,
  accent,
}: {
  value?: number | null;
  light: boolean;
  accent: string;
}) {
  const pct = typeof value === 'number' ? Math.max(0, Math.min(100, value)) : 0;
  return (
    <div
      className={`h-2 w-full rounded-full overflow-hidden ${
        light ? 'bg-slate-200' : 'bg-white/10'
      }`}
    >
      <div
        className={`h-full rounded-full transition-all duration-300 ${accent}`}
        style={{ width: `${typeof value === 'number' ? pct : 0}%` }}
      />
    </div>
  );
}

function EmptyAgentNotice({
  light,
  onOpenSettings,
  fixerConnected = false,
  onOpenFixer,
}: {
  light: boolean;
  onOpenSettings: () => void;
  fixerConnected?: boolean;
  onOpenFixer?: () => void;
}) {
  return (
    <div
      className={`rounded-xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs ${
        light
          ? 'border-amber-300 bg-amber-50 text-amber-900'
          : 'border-amber-400/35 bg-amber-500/10 text-amber-100'
      }`}
    >
      <div className="space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <p className="font-semibold">
            Awaiting Local Windows Agent — No simulated metrics displayed
          </p>
          {fixerConnected && (
            <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-emerald-500/20 text-emerald-300 border border-emerald-400/35">
              Fixer (claw-fix-01) Connected
            </span>
          )}
        </div>
        <p className={light ? 'text-amber-800' : 'text-amber-200/85'}>
          Run <span className="font-mono">laptop_agent.py</span> on your Windows laptop and pair it in <strong>Host Agent Setup</strong> to stream real CPU, RAM, GPU, temperature, battery, security, and repair data to{' '}
          <strong>Fixer</strong>.
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2 shrink-0">
        {fixerConnected && onOpenFixer && (
          <button
            type="button"
            onClick={onOpenFixer}
            className={`px-3 py-2 rounded-lg text-xs font-semibold border ${
              light
                ? 'border-amber-500/50 text-amber-900 hover:bg-amber-100'
                : 'border-amber-400/40 text-amber-200 hover:bg-amber-500/15'
            }`}
          >
            Open Fixer
          </button>
        )}
        <button
          type="button"
          onClick={onOpenSettings}
          className="px-3.5 py-2 rounded-lg text-xs font-semibold bg-amber-500 text-slate-950 hover:bg-amber-400 shrink-0"
        >
          Connect Local Agent
        </button>
      </div>
    </div>
  );
}

export function LaptopOverviewPanel({
  light,
  agentConnected,
  telemetry,
  telemetrySource = 'none',
  history,
  runningActionId,
  onRunAction,
  onOpenSettings,
  fixerConnected = false,
  onOpenFixer,
}: SharedPanelProps) {
  const isServerHost = !agentConnected && telemetrySource === 'server-host' && Boolean(telemetry);
  const fmtPct = (v?: number | null) => (typeof v === 'number' ? `${v.toFixed(1)}%` : '—');
  const fmtTemp = (v?: number | null) => (typeof v === 'number' ? `${v.toFixed(1)} °C` : '—');
  const healthLabel =
    agentConnected || isServerHost ? telemetry?.overallHealthLabel || 'Unknown' : 'Loading';

  const metrics = [
    {
      label: 'CPU Usage',
      value: fmtPct(telemetry?.cpuPercent),
      sub: telemetry?.cpuCores
        ? `${telemetry.cpuCores} logical cores${isServerHost ? ' · Live host' : ''}`
        : 'Live CPU reading',
      bar: telemetry?.cpuPercent,
      accent: 'bg-sky-400',
      icon: Cpu,
    },
    {
      label: 'RAM Usage',
      value: fmtPct(telemetry?.ramPercent),
      sub:
        telemetry?.ramUsedGb != null && telemetry?.ramTotalGb != null
          ? `${telemetry.ramUsedGb} / ${telemetry.ramTotalGb} GB`
          : 'Working set memory',
      bar: telemetry?.ramPercent,
      accent: 'bg-violet-400',
      icon: MemoryStick,
    },
    {
      label: 'GPU Usage',
      value: telemetry?.gpuPercent != null ? fmtPct(telemetry.gpuPercent) : isServerHost ? 'N/A' : '—',
      sub:
        telemetry?.gpuName ||
        (agentConnected
          ? 'Not reported by driver'
          : isServerHost
          ? 'Laptop agent only'
          : 'When supported'),
      bar: telemetry?.gpuPercent,
      accent: 'bg-cyan-400',
      icon: Activity,
    },
    {
      label: 'CPU / GPU Temp',
      value:
        telemetry?.cpuTempC != null || telemetry?.gpuTempC != null
          ? `${fmtTemp(telemetry?.cpuTempC)} / ${fmtTemp(telemetry?.gpuTempC)}`
          : isServerHost
          ? 'N/A'
          : '—',
      sub: agentConnected
        ? 'WMI / NVIDIA thermal zone'
        : isServerHost
        ? 'Laptop agent only'
        : 'When supported',
      bar: telemetry?.cpuTempC ?? telemetry?.gpuTempC,
      accent: 'bg-amber-400',
      icon: Thermometer,
    },
    {
      label: 'Disk Usage',
      value: fmtPct(telemetry?.diskPercent),
      sub:
        telemetry?.diskUsedGb != null && telemetry?.diskTotalGb != null
          ? `${telemetry.diskUsedGb} / ${telemetry.diskTotalGb} GB`
          : 'Primary OS drive',
      bar: telemetry?.diskPercent,
      accent: 'bg-emerald-400',
      icon: HardDrive,
    },
    {
      label: 'Available Storage',
      value: telemetry?.diskFreeGb != null ? `${telemetry.diskFreeGb} GB` : '—',
      sub: 'Free usable headroom',
      bar:
        telemetry?.diskFreeGb != null && telemetry?.diskTotalGb
          ? (telemetry.diskFreeGb / telemetry.diskTotalGb) * 100
          : null,
      accent: 'bg-teal-400',
      icon: HardDrive,
    },
    {
      label: 'Battery Percentage',
      value:
        telemetry?.batteryPercent != null
          ? fmtPct(telemetry.batteryPercent)
          : isServerHost
          ? 'AC / Cloud'
          : '—',
      sub:
        telemetry?.batteryCharging == null
          ? isServerHost
            ? 'No battery sensor on host'
            : 'AC / battery state'
          : telemetry.batteryCharging
          ? 'Charging (AC plugged)'
          : 'On battery',
      bar: telemetry?.batteryPercent,
      accent: 'bg-lime-400',
      icon: BatteryCharging,
    },
    {
      label: 'Battery Health',
      value:
        telemetry?.batteryHealthPercent != null
          ? fmtPct(telemetry.batteryHealthPercent)
          : isServerHost
          ? 'N/A'
          : '—',
      sub: isServerHost ? 'Laptop agent only' : 'Full-charge vs design',
      bar: telemetry?.batteryHealthPercent,
      accent: 'bg-emerald-400',
      icon: BatteryCharging,
    },
    {
      label: 'Internet Connectivity',
      value:
        telemetry?.internetConnected == null
          ? '—'
          : telemetry.internetConnected
          ? 'Online'
          : 'Offline',
      sub:
        telemetry?.latencyMs != null
          ? `${telemetry.latencyMs} ms · DNS ${telemetry.dnsStatus || '—'}`
          : 'Latency & DNS probe',
      bar: telemetry?.internetConnected ? 100 : telemetry?.internetConnected === false ? 8 : null,
      accent: telemetry?.internetConnected ? 'bg-emerald-400' : 'bg-rose-400',
      icon: Wifi,
    },
    {
      label: isServerHost ? 'Host OS' : 'Windows Version',
      value: telemetry?.osName || '—',
      sub: telemetry?.osVersion || 'OS platform info',
      bar: null,
      accent: 'bg-sky-400',
      icon: AppWindow,
    },
    {
      label: 'System Uptime',
      value: formatUptime(telemetry?.uptimeSeconds),
      sub: telemetry?.hostname || 'Since last boot',
      bar: null,
      accent: 'bg-sky-400',
      icon: Activity,
    },
    {
      label: 'Overall System Health',
      value:
        telemetry?.overallHealthScore != null
          ? `${telemetry.overallHealthScore}/100`
          : healthLabel,
      sub: isServerHost ? `${healthLabel} · App host` : healthLabel,
      bar: telemetry?.overallHealthScore,
      accent:
        healthLabel === 'Healthy'
          ? 'bg-emerald-400'
          : healthLabel === 'Attention'
          ? 'bg-amber-400'
          : 'bg-rose-400',
      icon: ShieldCheck,
    },
  ];

  return (
    <div className="space-y-4">
      {!agentConnected && isServerHost ? (
        <div
          className={`rounded-xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs ${
            light
              ? 'border-sky-300 bg-sky-50 text-sky-900'
              : 'border-sky-400/30 bg-sky-500/10 text-sky-100'
          }`}
        >
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <p className="font-semibold">
                Live Server Host Telemetry Active{telemetry?.hostname ? ` (${telemetry.hostname})` : ''}
              </p>
              {fixerConnected && (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-emerald-500/20 text-emerald-300 border border-emerald-400/35">
                  Fixer (claw-fix-01) Connected
                </span>
              )}
            </div>
            <p className={light ? 'text-sky-800' : 'text-sky-200/85'}>
              Showing real CPU, RAM, disk, uptime, and connectivity from the app server. Pair the optional Windows agent for your laptop&apos;s GPU, temperatures, battery, and local repairs with <strong>Fixer</strong>.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {fixerConnected && onOpenFixer && (
              <button
                type="button"
                onClick={onOpenFixer}
                className={`px-3 py-2 rounded-lg text-xs font-semibold border ${
                  light
                    ? 'border-sky-400/50 text-sky-900 hover:bg-sky-100'
                    : 'border-sky-400/40 text-sky-200 hover:bg-sky-500/15'
                }`}
              >
                Open Fixer
              </button>
            )}
            <button
              type="button"
              onClick={onOpenSettings}
              className="px-3.5 py-2 rounded-lg text-xs font-semibold bg-sky-500 text-slate-950 hover:bg-sky-400 shrink-0"
            >
              Connect Local Agent
            </button>
          </div>
        </div>
      ) : !agentConnected ? (
        <EmptyAgentNotice
          light={light}
          onOpenSettings={onOpenSettings}
          fixerConnected={fixerConnected}
          onOpenFixer={onOpenFixer}
        />
      ) : null}

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
        {metrics.map((m) => {
          const Icon = m.icon;
          return (
            <div key={m.label} className={`${cardClass(light)} p-4 space-y-2`}>
              <div className="flex items-center justify-between gap-2">
                <span className={`text-[11px] font-medium ${mutedText(light)}`}>{m.label}</span>
                <Icon className="w-4 h-4 text-sky-400 shrink-0" />
              </div>
              <p className="text-xl font-bold tabular-nums truncate">{m.value}</p>
              {m.bar !== null && <MetricBar value={m.bar} light={light} accent={m.accent} />}
              <p className={`text-[11px] truncate ${mutedText(light)}`}>{m.sub}</p>
            </div>
          );
        })}
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <div className={`${cardClass(light)} p-5 xl:col-span-2 space-y-3`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold">Real-Time Resource Trend</h3>
              <p className={`text-xs ${mutedText(light)}`}>
                Populated strictly from live polled snapshots ({history.length} samples).
              </p>
            </div>
            <button
              type="button"
              disabled={!agentConnected || runningActionId === 'sys_health_snapshot'}
              onClick={() => onRunAction('sys_health_snapshot')}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-sky-500 text-slate-950 hover:bg-sky-400 disabled:opacity-45 inline-flex items-center gap-1.5"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${runningActionId === 'sys_health_snapshot' ? 'animate-spin' : ''}`} />
              Sample Now
            </button>
          </div>
          <div className="h-56 w-full">
            {history.length === 0 ? (
              <div className={`h-full flex items-center justify-center text-xs rounded-xl border border-dashed ${light ? 'border-slate-300 text-slate-500' : 'border-white/15 text-slate-400'}`}>
                Connect your Local Windows Agent to chart live CPU, RAM, and Disk telemetry.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={history}>
                  <CartesianGrid strokeDasharray="3 3" stroke={light ? '#e2e8f0' : 'rgba(255,255,255,0.08)'} />
                  <XAxis dataKey="time" tick={{ fontSize: 11, fill: light ? '#475569' : '#94a3b8' }} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: light ? '#475569' : '#94a3b8' }} />
                  <Tooltip />
                  <Area type="monotone" dataKey="cpu" name="CPU %" stroke="#38bdf8" fill="#38bdf8" fillOpacity={0.2} />
                  <Area type="monotone" dataKey="ram" name="RAM %" stroke="#a78bfa" fill="#a78bfa" fillOpacity={0.18} />
                  <Area type="monotone" dataKey="disk" name="Disk %" stroke="#34d399" fill="#34d399" fillOpacity={0.12} />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        <div className={`${cardClass(light)} p-5 space-y-3`}>
          <h3 className="text-sm font-semibold">Detected Issues &amp; Quick Diagnostics</h3>
          {telemetry?.detectedIssues && telemetry.detectedIssues.length > 0 ? (
            <div className="space-y-2">
              {telemetry.detectedIssues.map((issue) => (
                <div key={issue.id} className={`${subCardClass(light)} p-3 space-y-1 text-xs`}>
                  <p className="font-semibold">{issue.title}</p>
                  <p className={mutedText(light)}>{issue.rootCause}</p>
                  <button
                    type="button"
                    onClick={() => onRunAction(issue.recommendedActionId)}
                    className="text-sky-400 hover:underline font-medium inline-flex items-center gap-1 pt-0.5"
                  >
                    <Wrench className="w-3 h-3" />
                    Run {issue.recommendedActionId}
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <p className={`text-xs ${mutedText(light)}`}>
              {agentConnected
                ? 'No critical threshold issues detected in the latest telemetry snapshot.'
                : 'Live diagnostics run automatically once the Windows local agent is paired.'}
            </p>
          )}
          <div className="grid grid-cols-2 gap-2 pt-2">
            {[
              { id: 'proc_top_consumers', label: 'Process Audit' },
              { id: 'net_diagnostics', label: 'Network Check' },
              { id: 'security_audit', label: 'Security Scan' },
              { id: 'battery_report', label: 'Battery Report' },
            ].map((btn) => (
              <button
                key={btn.id}
                type="button"
                disabled={!agentConnected || Boolean(runningActionId)}
                onClick={() => onRunAction(btn.id)}
                className={`px-2.5 py-2 rounded-lg text-[11px] font-medium border disabled:opacity-45 ${
                  light
                    ? 'border-slate-300 hover:bg-slate-100'
                    : 'border-white/15 hover:bg-white/10'
                }`}
              >
                {btn.label}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export function LaptopProcessesPanel({
  mode,
  light,
  agentConnected,
  telemetry,
  runningActionId,
  onRunAction,
  onOpenSettings,
  fixerConnected = false,
  onOpenFixer,
}: SharedPanelProps & { mode: 'system-monitor' | 'performance' }) {
  const [query, setQuery] = useState('');
  const processes = useMemo(() => {
    const list = telemetry?.processes ?? [];
    const q = query.trim().toLowerCase();
    return q ? list.filter((p) => p.name.toLowerCase().includes(q) || String(p.pid).includes(q)) : list;
  }, [telemetry?.processes, query]);

  return (
    <div className="space-y-4">
      {!agentConnected && (
        <EmptyAgentNotice
          light={light}
          onOpenSettings={onOpenSettings}
          fixerConnected={fixerConnected}
          onOpenFixer={onOpenFixer}
        />
      )}

      <div className={`${cardClass(light)} p-5 space-y-4`}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold">
              {mode === 'performance'
                ? 'Performance Optimizer & Startup Audit'
                : 'Active Process Monitor'}
            </h3>
            <p className={`text-xs ${mutedText(light)}`}>
              {mode === 'performance'
                ? 'Identify memory-heavy background apps and startup entries. Process termination requires approval.'
                : 'Live CPU and working-set RAM utilization from psutil.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Filter process or PID..."
                className={`h-9 pl-8 pr-3 rounded-lg border text-xs w-48 focus:outline-none focus:border-sky-400 ${
                  light ? 'bg-white border-slate-300' : 'bg-[#07122a] border-white/15 text-white'
                }`}
              />
            </div>
            <button
              type="button"
              disabled={!agentConnected || Boolean(runningActionId)}
              onClick={() => onRunAction('proc_top_consumers')}
              className="px-3 py-2 rounded-lg text-xs font-semibold bg-sky-500 text-slate-950 disabled:opacity-45"
            >
              Refresh Processes
            </button>
            {mode === 'performance' && (
              <button
                type="button"
                disabled={!agentConnected || Boolean(runningActionId)}
                onClick={() => onRunAction('startup_audit')}
                className={`px-3 py-2 rounded-lg text-xs font-semibold border disabled:opacity-45 ${
                  light ? 'border-slate-300' : 'border-white/15 hover:bg-white/10'
                }`}
              >
                Audit Startup Apps
              </button>
            )}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className={light ? 'text-slate-600 border-b border-slate-200' : 'text-slate-400 border-b border-white/10'}>
              <tr>
                <th className="py-2.5 px-3 text-center">PID</th>
                <th className="py-2.5 px-3 text-center">Process</th>
                <th className="py-2.5 px-3 text-center">CPU %</th>
                <th className="py-2.5 px-3 text-center">RAM (MB)</th>
                <th className="py-2.5 px-3 text-center">RAM %</th>
                <th className="py-2.5 px-3 text-center">Status</th>
                <th className="py-2.5 px-3 text-center">Action</th>
              </tr>
            </thead>
            <tbody className={`divide-y ${light ? 'divide-slate-100' : 'divide-white/[0.06]'}`}>
              {processes.length === 0 ? (
                <tr>
                  <td colSpan={7} className={`py-8 text-center ${mutedText(light)}`}>
                    {agentConnected ? 'No matching processes.' : 'Connect Local Windows Agent to inspect live processes.'}
                  </td>
                </tr>
              ) : (
                processes.map((proc) => (
                  <tr key={proc.pid}>
                    <td className="py-2.5 px-3 font-mono tabular-nums">{proc.pid}</td>
                    <td className="py-2.5 px-3 font-medium">{proc.name}</td>
                    <td className="py-2.5 px-3 tabular-nums">{proc.cpuPercent}%</td>
                    <td className="py-2.5 px-3 tabular-nums">{proc.memoryMb} MB</td>
                    <td className="py-2.5 px-3 tabular-nums">{proc.memoryPercent}%</td>
                    <td className="py-2.5 px-3">{proc.status}</td>
                    <td className="py-2.5 px-3 text-right">
                      <button
                        type="button"
                        onClick={() => onRunAction('app_terminate', { pid: proc.pid, name: proc.name })}
                        className="px-2.5 py-1 rounded-md text-[11px] font-medium border border-rose-400/40 text-rose-400 hover:bg-rose-500/10"
                      >
                        Close (Approval)
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export function LaptopStorageFilesPanel({
  light,
  agentConnected,
  telemetry,
  runningActionId,
  onRunAction,
  onOpenSettings,
  fixerConnected = false,
  onOpenFixer,
  approvedDirs,
  onListFiles,
  onCreateFolder,
  onMoveFile,
}: SharedPanelProps & {
  approvedDirs: string[];
  onListFiles: (dirPath: string) => Promise<FileEntry[]>;
  onCreateFolder: (parentPath: string, folderName: string) => Promise<void>;
  onMoveFile: (sourcePath: string, destDir: string) => Promise<void>;
}) {
  const [activeDir, setActiveDir] = useState(approvedDirs[0] || '');
  const [files, setFiles] = useState<FileEntry[]>([]);
  const [fileQuery, setFileQuery] = useState('');
  const [newFolderName, setNewFolderName] = useState('');
  const [moveDest, setMoveDest] = useState('');
  const [fileMsg, setFileMsg] = useState<string | null>(null);

  const loadDir = async (dir: string) => {
    setActiveDir(dir);
    setFileMsg(null);
    const list = await onListFiles(dir);
    setFiles(list);
  };

  const filteredFiles = useMemo(() => {
    const q = fileQuery.trim().toLowerCase();
    return q ? files.filter((f) => f.name.toLowerCase().includes(q)) : files;
  }, [files, fileQuery]);

  return (
    <div className="space-y-4">
      {!agentConnected && (
        <EmptyAgentNotice
          light={light}
          onOpenSettings={onOpenSettings}
          fixerConnected={fixerConnected}
          onOpenFixer={onOpenFixer}
        />
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className={`${cardClass(light)} p-5 space-y-3`}>
          <h3 className="text-sm font-semibold">Storage Health &amp; Safe Cleanup</h3>
          <p className="text-2xl font-bold tabular-nums">
            {telemetry?.diskFreeGb != null ? `${telemetry.diskFreeGb} GB free` : '—'}
          </p>
          <MetricBar value={telemetry?.diskPercent} light={light} accent="bg-emerald-400" />
          <p className={`text-xs ${mutedText(light)}`}>
            {telemetry?.diskUsedGb != null && telemetry?.diskTotalGb != null
              ? `${telemetry.diskUsedGb} GB used of ${telemetry.diskTotalGb} GB`
              : 'Connect Local Agent for real drive utilization.'}
          </p>
          <div className="space-y-2 pt-2">
            <button
              type="button"
              disabled={!agentConnected || Boolean(runningActionId)}
              onClick={() => onRunAction('temp_cleanup_safe')}
              className="w-full py-2 rounded-lg text-xs font-semibold bg-emerald-500 text-slate-950 hover:bg-emerald-400 disabled:opacity-45 inline-flex items-center justify-center gap-1.5"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Clean Approved Temp Files
            </button>
            <button
              type="button"
              disabled={!agentConnected || Boolean(runningActionId)}
              onClick={() => onRunAction('storage_scan_large')}
              className={`w-full py-2 rounded-lg text-xs font-semibold border disabled:opacity-45 ${
                light ? 'border-slate-300' : 'border-white/15 hover:bg-white/10'
              }`}
            >
              Scan Large &amp; Duplicate Files
            </button>
            <button
              type="button"
              disabled={!agentConnected || Boolean(runningActionId)}
              onClick={() => onRunAction('chkdsk_scan')}
              className={`w-full py-2 rounded-lg text-xs font-semibold border disabled:opacity-45 ${
                light ? 'border-amber-400 text-amber-800' : 'border-amber-400/40 text-amber-200'
              }`}
            >
              Online CHKDSK /scan (Approval)
            </button>
          </div>
        </div>

        <div className={`${cardClass(light)} p-5 lg:col-span-2 space-y-3`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold">Authorized File Manager</h3>
              <p className={`text-xs ${mutedText(light)}`}>
                Confined strictly to approved folders ({approvedDirs.join(', ')}).
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {approvedDirs.map((dir) => (
                <button
                  key={dir}
                  type="button"
                  disabled={!agentConnected}
                  onClick={() => void loadDir(dir)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-medium border disabled:opacity-45 ${
                    activeDir === dir
                      ? 'bg-sky-500/20 border-sky-400 text-sky-400'
                      : light
                      ? 'border-slate-300'
                      : 'border-white/15'
                  }`}
                >
                  {dir}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
            <input
              type="search"
              value={fileQuery}
              onChange={(e) => setFileQuery(e.target.value)}
              placeholder="Search files..."
              className={`h-9 px-3 rounded-lg border text-xs focus:outline-none focus:border-sky-400 ${
                light ? 'bg-white border-slate-300' : 'bg-[#07122a] border-white/15 text-white'
              }`}
            />
            <div className="flex gap-1.5">
              <input
                type="text"
                value={newFolderName}
                onChange={(e) => setNewFolderName(e.target.value)}
                placeholder="New folder name"
                className={`flex-1 h-9 px-3 rounded-lg border text-xs focus:outline-none focus:border-sky-400 ${
                  light ? 'bg-white border-slate-300' : 'bg-[#07122a] border-white/15 text-white'
                }`}
              />
              <button
                type="button"
                disabled={!agentConnected || !newFolderName.trim() || !activeDir}
                onClick={() => {
                  void onCreateFolder(activeDir, newFolderName.trim()).then(() => {
                    setNewFolderName('');
                    setFileMsg('Folder created.');
                    void loadDir(activeDir);
                  });
                }}
                className="px-2.5 rounded-lg bg-sky-500 text-slate-950 disabled:opacity-40"
                aria-label="Create folder"
              >
                <FolderPlus className="w-4 h-4" />
              </button>
            </div>
            <input
              type="text"
              value={moveDest}
              onChange={(e) => setMoveDest(e.target.value)}
              placeholder="Move target folder path"
              className={`h-9 px-3 rounded-lg border text-xs focus:outline-none focus:border-sky-400 ${
                light ? 'bg-white border-slate-300' : 'bg-[#07122a] border-white/15 text-white'
              }`}
            />
          </div>

          {fileMsg && <p className="text-xs text-emerald-400">{fileMsg}</p>}

          <div className="max-h-64 overflow-y-auto divide-y divide-white/[0.06] text-xs">
            {filteredFiles.length === 0 ? (
              <p className={`py-8 text-center ${mutedText(light)}`}>
                {agentConnected
                  ? 'Select an approved folder above to list files.'
                  : 'Local Windows Agent required for authorized file operations.'}
              </p>
            ) : (
              filteredFiles.map((f) => (
                <div key={f.path} className="py-2 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <Folder className={`w-3.5 h-3.5 shrink-0 ${f.isDir ? 'text-amber-400' : 'text-sky-400'}`} />
                    <span className="truncate font-medium">{f.name}</span>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className={`tabular-nums ${mutedText(light)}`}>
                      {f.isDir ? 'Folder' : `${f.sizeMb} MB`}
                    </span>
                    {!f.isDir && moveDest.trim() && (
                      <button
                        type="button"
                        onClick={() => void onMoveFile(f.path, moveDest.trim()).then(() => loadDir(activeDir))}
                        className="text-sky-400 hover:underline inline-flex items-center gap-1"
                      >
                        <MoveRight className="w-3 h-3" /> Move
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export function LaptopDomainModulePanel({
  moduleKey,
  light,
  agentConnected,
  telemetry,
  runningActionId,
  onRunAction,
  onOpenSettings,
  fixerConnected = false,
  onOpenFixer,
}: SharedPanelProps & {
  moduleKey: 'applications' | 'security' | 'battery' | 'network' | 'windows';
}) {
  const configs = {
    applications: {
      title: 'Application Manager',
      subtitle: 'Installed software inventory, outdated version checks (winget), and crash monitoring.',
      actions: [
        { id: 'apps_inventory', label: 'Inventory & Outdated Apps (winget)' },
        { id: 'event_log_scan', label: 'Detect Application Crashes' },
      ],
      facts: [
        { label: 'Tracked Processes', value: telemetry?.processes ? String(telemetry.processes.length) : '—' },
        { label: 'Installed Apps', value: telemetry?.installedApps ? String(telemetry.installedApps.length) : 'Run inventory' },
      ],
    },
    security: {
      title: 'Security Center',
      subtitle: 'Windows Defender protection, Firewall profiles, suspicious process alerts, and safe quick scans.',
      actions: [
        { id: 'security_audit', label: 'Audit Defender & Firewall' },
        { id: 'defender_quick_scan', label: 'Run Defender Quick Scan (Approval)' },
      ],
      facts: [
        {
          label: 'Windows Defender',
          value:
            telemetry?.defenderEnabled == null
              ? '—'
              : telemetry.defenderEnabled
              ? 'Active'
              : 'Disabled',
        },
        {
          label: 'Firewall Status',
          value:
            telemetry?.firewallEnabled == null
              ? '—'
              : telemetry.firewallEnabled
              ? 'Enabled'
              : 'Check Profiles',
        },
        {
          label: 'Active Alerts',
          value: telemetry?.securityAlerts ? String(telemetry.securityAlerts.length) : '—',
        },
      ],
    },
    battery: {
      title: 'Battery Manager',
      subtitle: 'Charge state, battery wear health, power consumption, and official Windows battery report.',
      actions: [{ id: 'battery_report', label: 'Generate Battery Report (powercfg)' }],
      facts: [
        { label: 'Battery Level', value: telemetry?.batteryPercent != null ? `${telemetry.batteryPercent}%` : '—' },
        { label: 'Battery Health', value: telemetry?.batteryHealthPercent != null ? `${telemetry.batteryHealthPercent}%` : '—' },
        {
          label: 'Power Source',
          value:
            telemetry?.batteryCharging == null
              ? '—'
              : telemetry.batteryCharging
              ? 'AC Charging'
              : 'Battery',
        },
      ],
    },
    network: {
      title: 'Network Manager',
      subtitle: 'Internet reachability, Wi-Fi SSID, latency, DNS diagnostics, and approved stack repairs.',
      actions: [
        { id: 'net_diagnostics', label: 'Run Network & DNS Diagnostics' },
        { id: 'dns_flush', label: 'Flush DNS Cache (Approval)' },
        { id: 'net_reset_winsock', label: 'Reset Winsock Stack (Approval)' },
      ],
      facts: [
        {
          label: 'Connectivity',
          value:
            telemetry?.internetConnected == null
              ? '—'
              : telemetry.internetConnected
              ? 'Connected'
              : 'Offline',
        },
        { label: 'Wi-Fi SSID', value: telemetry?.wifiSsid || '—' },
        { label: 'Latency', value: telemetry?.latencyMs != null ? `${telemetry.latencyMs} ms` : '—' },
        { label: 'DNS Status', value: telemetry?.dnsStatus || '—' },
      ],
    },
    windows: {
      title: 'Windows Manager',
      subtitle: 'Windows updates, driver health, Event Viewer errors, and system integrity checks.',
      actions: [
        { id: 'event_log_scan', label: 'Analyze Event Viewer Errors' },
        { id: 'driver_update_check', label: 'Check Driver Errors' },
        { id: 'windows_update_repair', label: 'Repair Update Services (Approval)' },
        { id: 'dism_restorehealth', label: 'DISM RestoreHealth (Approval)' },
        { id: 'sfc_scannow', label: 'SFC /scannow (Approval)' },
      ],
      facts: [
        { label: 'OS Platform', value: telemetry?.osVersion || '—' },
        { label: 'Uptime', value: formatUptime(telemetry?.uptimeSeconds) },
      ],
    },
  };

  const cfg = configs[moduleKey];

  return (
    <div className="space-y-4">
      {!agentConnected && (
        <EmptyAgentNotice
          light={light}
          onOpenSettings={onOpenSettings}
          fixerConnected={fixerConnected}
          onOpenFixer={onOpenFixer}
        />
      )}

      <div className={`${cardClass(light)} p-5 space-y-4`}>
        <div>
          <h3 className="text-sm font-semibold">{cfg.title}</h3>
          <p className={`text-xs ${mutedText(light)} mt-0.5`}>{cfg.subtitle}</p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {cfg.facts.map((fact) => (
            <div key={fact.label} className={`${subCardClass(light)} p-3.5`}>
              <p className={`text-[11px] ${mutedText(light)}`}>{fact.label}</p>
              <p className="text-sm font-bold mt-0.5 truncate">{fact.value}</p>
            </div>
          ))}
        </div>

        <div className="flex flex-wrap gap-2">
          {cfg.actions.map((action) => (
            <button
              key={action.id}
              type="button"
              disabled={!agentConnected || Boolean(runningActionId)}
              onClick={() => onRunAction(action.id)}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold border disabled:opacity-45 inline-flex items-center gap-1.5 ${
                action.label.includes('Approval')
                  ? light
                    ? 'border-amber-400 bg-amber-50 text-amber-900'
                    : 'border-amber-400/40 bg-amber-500/10 text-amber-200'
                  : 'bg-sky-500 border-sky-400 text-slate-950 hover:bg-sky-400'
              }`}
            >
              <Network className="w-3.5 h-3.5" />
              {action.label}
            </button>
          ))}
        </div>

        {moduleKey === 'security' && telemetry?.securityAlerts && telemetry.securityAlerts.length > 0 && (
          <div className="space-y-2 pt-2">
            {telemetry.securityAlerts.map((alert) => (
              <div
                key={alert.id}
                className="rounded-xl border border-rose-400/40 bg-rose-500/10 p-3 text-xs text-rose-200"
              >
                <p className="font-semibold">{alert.title}</p>
                <p className="mt-0.5 opacity-90">{alert.detail}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
