import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AppWindow,
  ArrowLeft,
  ArrowUpRight,
  BatteryCharging,
  Bot,
  CalendarClock,
  Download,
  Gauge,
  HardDrive,
  LayoutDashboard,
  Moon,
  Network,
  PlugZap,
  ShieldCheck,
  Stethoscope,
  Sun,
  Wrench,
  X,
} from 'lucide-react';
import {
  DEFAULT_LAPTOP_SCHEDULES,
  findAllowlistAction,
  type LaptopActivityLog,
  type LaptopCommandResult,
  type LaptopNavId,
  type LaptopRepairTicket,
  type LaptopScheduleItem,
  type LaptopTelemetrySnapshot,
} from '../data/laptopManagerData';
import type { NavSection } from '../types';
import { downloadJson } from '../utils/export';
import { DiagnosticsFixView } from './commandCenter/DiagnosticsFixView';
import { FixerAgentPanel } from './laptop/FixerAgentPanel';
import {
  LaptopAutomationPanel,
  LaptopCommandCenterPanel,
  LaptopFixRepairPanel,
  LaptopSettingsPanel,
} from './laptop/LaptopFixCommandPanels';
import {
  LaptopDomainModulePanel,
  LaptopOverviewPanel,
  LaptopProcessesPanel,
  LaptopStorageFilesPanel,
  type FileEntry,
  type TelemetryPoint,
} from './laptop/LaptopOpsPanels';

interface ElFabriXLaptopManagerViewProps {
  initialTab?: LaptopNavId;
  onNavigate?: (section: NavSection) => void;
  onBackToCommandCenter: () => void;
}

const NAV_GROUPS: Array<{
  title: string;
  items: Array<{ id: LaptopNavId; label: string; icon: React.ComponentType<{ className?: string }> }>;
}> = [
  {
    title: 'Platform & Cloud',
    items: [
      { id: 'diagnostics', label: 'Platform Diagnostics', icon: Stethoscope },
      { id: 'automation', label: 'Automation & Scheduling', icon: CalendarClock },
    ],
  },
  {
    title: 'Host & Device Management',
    items: [
      { id: 'overview', label: 'Device Overview', icon: LayoutDashboard },
      { id: 'system-monitor', label: 'System Monitor', icon: Activity },
      { id: 'performance', label: 'Performance Optimizer', icon: Gauge },
      { id: 'storage', label: 'Storage Manager', icon: HardDrive },
      { id: 'applications', label: 'Application Manager', icon: AppWindow },
      { id: 'security', label: 'Security Center', icon: ShieldCheck },
      { id: 'battery', label: 'Battery Manager', icon: BatteryCharging },
      { id: 'network', label: 'Network Manager', icon: Network },
      { id: 'windows', label: 'Windows Manager', icon: AppWindow },
    ],
  },
  {
    title: 'Recovery & Host Agent',
    items: [
      { id: 'fixer', label: 'Fixer Agent', icon: Wrench },
      { id: 'fix-repair', label: 'AI Fix & Repair', icon: ShieldCheck },
      { id: 'command-center', label: 'AI Command Center', icon: Bot },
      { id: 'settings', label: 'Host Agent Setup', icon: PlugZap },
    ],
  },
];

export function ElFabriXLaptopManagerView({
  initialTab = 'diagnostics',
  onNavigate,
  onBackToCommandCenter,
}: ElFabriXLaptopManagerViewProps) {
  const [nav, setNav] = useState<LaptopNavId>(initialTab);
  const [light, setLight] = useState(false);

  useEffect(() => {
    setNav(initialTab);
  }, [initialTab]);

  // Local Windows Agent pairing (token kept strictly in memory!)
  const [agentUrl, setAgentUrl] = useState('http://127.0.0.1:8787');
  const [agentToken, setAgentToken] = useState('');
  const [agentConnected, setAgentConnected] = useState(false);
  const [agentStatusMessage, setAgentStatusMessage] = useState<string | null>(null);
  const [approvedDirs, setApprovedDirs] = useState<string[]>(['Downloads', 'Documents', 'Desktop']);
  const [connectedAgentIds, setConnectedAgentIds] = useState<string[]>(['ag-fixer']);
  const fixerConnectedToLocalAgent = connectedAgentIds.includes('ag-fixer');

  // Real telemetry state (starts null — zero simulated data)
  const [telemetry, setTelemetry] = useState<LaptopTelemetrySnapshot | null>(null);
  const [history, setHistory] = useState<TelemetryPoint[]>([]);
  const [hostTelemetry, setHostTelemetry] = useState<LaptopTelemetrySnapshot | null>(null);
  const [hostHistory, setHostHistory] = useState<TelemetryPoint[]>([]);

  // Persisted backend state
  const [logs, setLogs] = useState<LaptopActivityLog[]>([]);
  const [repairs, setRepairs] = useState<LaptopRepairTicket[]>([]);
  const [schedules, setSchedules] = useState<LaptopScheduleItem[]>(DEFAULT_LAPTOP_SCHEDULES);

  // Interactive workflow state
  const [commandResults, setCommandResults] = useState<LaptopCommandResult[]>([]);
  const [commandLoading, setCommandLoading] = useState(false);
  const [runningActionId, setRunningActionId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ kind: 'ok' | 'warn' | 'err'; text: string } | null>(null);
  const [approvalModal, setApprovalModal] = useState<{
    actionId: string;
    label: string;
    commandPreview: string;
    params?: Record<string, unknown>;
    ticket?: LaptopRepairTicket;
    createRestorePoint: boolean;
  } | null>(null);

  const showNotice = useCallback((kind: 'ok' | 'warn' | 'err', text: string) => {
    setNotice({ kind, text });
    window.setTimeout(() => {
      setNotice((prev) => (prev?.text === text ? null : prev));
    }, 4500);
  }, []);

  const loadBackendState = useCallback(async () => {
    try {
      const [statusRes, logsRes, repairsRes, schedRes] = await Promise.all([
        fetch('/api/laptop-manager/status'),
        fetch('/api/laptop-manager/logs'),
        fetch('/api/laptop-manager/repairs'),
        fetch('/api/laptop-manager/schedules'),
      ]);
      if (statusRes.ok) {
        const s = await statusRes.json();
        if (Array.isArray(s.approvedDirs)) setApprovedDirs(s.approvedDirs);
        if (Array.isArray(s.connectedAgentIds)) setConnectedAgentIds(s.connectedAgentIds);
      }
      if (logsRes.ok) {
        const l = await logsRes.json();
        if (Array.isArray(l.logs)) setLogs(l.logs);
      }
      if (repairsRes.ok) {
        const r = await repairsRes.json();
        if (Array.isArray(r.repairs)) setRepairs(r.repairs);
      }
      if (schedRes.ok) {
        const sc = await schedRes.json();
        if (Array.isArray(sc.schedules)) setSchedules(sc.schedules);
      }
    } catch {
      // keep existing state on transient error
    }
  }, []);

  useEffect(() => {
    void loadBackendState();
  }, [loadBackendState]);

  const appendServerLog = useCallback(
    async (entry: {
      kind: LaptopActivityLog['kind'];
      severity: LaptopActivityLog['severity'];
      actor: string;
      action: string;
      detail: string;
      status: LaptopActivityLog['status'];
    }) => {
      try {
        await fetch('/api/laptop-manager/logs', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(entry),
        });
        const res = await fetch('/api/laptop-manager/logs');
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data.logs)) setLogs(data.logs);
        }
      } catch {
        // ignore logging error
      }
    },
    []
  );

  const normalizeAgentBase = useCallback(() => agentUrl.trim().replace(/\/+$/, ''), [agentUrl]);

  const fetchLiveTelemetry = useCallback(async (): Promise<boolean> => {
    const base = normalizeAgentBase();
    const originHint = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000';
    if (!base) {
      setAgentConnected(false);
      setAgentStatusMessage('Enter the Local Agent URL (for example http://127.0.0.1:8787).');
      return false;
    }
    try {
      const parsed = new URL(base);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        throw new Error('Invalid protocol');
      }
    } catch {
      setAgentConnected(false);
      setAgentStatusMessage('Local Agent URL must start with http:// or https://.');
      return false;
    }

    if (!agentToken.trim()) {
      try {
        const healthRes = await fetch(`${base}/health`);
        if (healthRes.ok) {
          const info = (await healthRes.json().catch(() => ({}))) as { hostname?: string };
          setAgentConnected(false);
          setAgentStatusMessage(
            `Local Windows Agent is reachable${info.hostname ? ` (${info.hostname})` : ''}. Paste the session Bearer token printed by laptop_agent.py to complete pairing.`
          );
          return false;
        }
      } catch {
        // fall through to unreachable message
      }
      setAgentConnected(false);
      setAgentStatusMessage(
        `Could not reach Local Windows Agent at ${base}. Start laptop_agent.py on your Windows laptop with LAPTOP_ALLOWED_ORIGIN=${originHint}, then paste the printed Bearer token.`
      );
      return false;
    }

    try {
      const res = await fetch(`${base}/telemetry`, {
        headers: { Authorization: `Bearer ${agentToken.trim()}` },
      });
      if (!res.ok) {
        setAgentConnected(false);
        setAgentStatusMessage(
          res.status === 401
            ? 'Unauthorized: verify the session token printed by laptop_agent.py.'
            : `Agent returned HTTP ${res.status}.`
        );
        return false;
      }
      const snap = (await res.json()) as LaptopTelemetrySnapshot;
      setTelemetry(snap);
      setAgentConnected(true);
      setAgentStatusMessage(
        `Connected to ${snap.hostname || 'Windows Laptop'} · Updated ${new Date(snap.capturedAt).toLocaleTimeString()}`
      );
      if (typeof snap.cpuPercent === 'number' && typeof snap.ramPercent === 'number') {
        const label = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
        setHistory((prev) => [
          ...prev.slice(-19),
          {
            time: label,
            cpu: snap.cpuPercent ?? 0,
            ram: snap.ramPercent ?? 0,
            disk: snap.diskPercent ?? 0,
          },
        ]);
      }
      return true;
    } catch {
      setAgentConnected(false);
      setAgentStatusMessage(
        `Could not reach Local Windows Agent at ${base}. Ensure laptop_agent.py is running with LAPTOP_ALLOWED_ORIGIN=${originHint} and approve any browser Local Network prompt.`
      );
      return false;
    }
  }, [normalizeAgentBase, agentToken]);

  const handleConnectAgent = async () => {
    const ok = await fetchLiveTelemetry();
    if (ok) {
      try {
        const dirRes = await fetch(`${normalizeAgentBase()}/approved-dirs`, {
          headers: { Authorization: `Bearer ${agentToken.trim()}` },
        });
        if (dirRes.ok) {
          const d = await dirRes.json();
          if (Array.isArray(d.approvedDirs) && d.approvedDirs.length > 0) {
            setApprovedDirs(d.approvedDirs);
          }
        }
      } catch {
        // ignore
      }
      await appendServerLog({
        kind: 'telemetry',
        severity: 'success',
        actor: fixerConnectedToLocalAgent ? 'Local Agent Bridge · Fixer' : 'Local Agent Bridge',
        action: fixerConnectedToLocalAgent
          ? 'Connected Windows Local Agent & Fixer (claw-fix-01)'
          : 'Connected to Windows Local Agent',
        detail: `Verified live telemetry stream from ${normalizeAgentBase()}${
          fixerConnectedToLocalAgent ? ' · Fixer bound for diagnostics & repairs.' : ''
        }`,
        status: 'Completed',
      });
      showNotice(
        'ok',
        fixerConnectedToLocalAgent
          ? 'Connected to live Windows laptop telemetry and paired with Fixer.'
          : 'Connected to live Windows laptop telemetry.'
      );
    } else {
      showNotice('err', 'Could not connect to Local Windows Agent.');
    }
  };

  const handleToggleFixerLocalAgent = async () => {
    const nextIds = fixerConnectedToLocalAgent
      ? connectedAgentIds.filter((id) => id !== 'ag-fixer')
      : Array.from(new Set([...connectedAgentIds, 'ag-fixer']));
    setConnectedAgentIds(nextIds);
    try {
      const res = await fetch('/api/laptop-manager/local-agent/agents', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ connectedAgentIds: nextIds }),
      });
      if (!res.ok) {
        setConnectedAgentIds(connectedAgentIds);
        showNotice('err', 'Could not update Fixer Local Agent connection.');
        return;
      }
      await loadBackendState();
      showNotice(
        nextIds.includes('ag-fixer') ? 'ok' : 'warn',
        nextIds.includes('ag-fixer')
          ? 'Fixer (claw-fix-01) is now connected to the Local Agent bridge.'
          : 'Fixer (claw-fix-01) disconnected from the Local Agent bridge.'
      );
    } catch {
      setConnectedAgentIds(connectedAgentIds);
      showNotice('err', 'Could not reach backend to update Local Agent binding.');
    }
  };

  useEffect(() => {
    if (!agentConnected) return;
    const timer = window.setInterval(() => {
      void fetchLiveTelemetry();
    }, 15000);
    return () => window.clearInterval(timer);
  }, [agentConnected, fetchLiveTelemetry]);

  // Poll real live server host telemetry when the optional Windows companion agent is not paired
  const fetchServerHostTelemetry = useCallback(async () => {
    try {
      const res = await fetch('/api/laptop-manager/host-telemetry');
      if (!res.ok) return;
      const snap = (await res.json()) as LaptopTelemetrySnapshot;
      setHostTelemetry(snap);
      if (typeof snap.cpuPercent === 'number' && typeof snap.ramPercent === 'number') {
        const label = new Date().toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        });
        setHostHistory((prev) => [
          ...prev.slice(-19),
          {
            time: label,
            cpu: snap.cpuPercent ?? 0,
            ram: snap.ramPercent ?? 0,
            disk: snap.diskPercent ?? 0,
          },
        ]);
      }
    } catch {
      // keep last live snapshot on transient error
    }
  }, []);

  useEffect(() => {
    if (agentConnected) return;
    void fetchServerHostTelemetry();
    const timer = window.setInterval(() => {
      void fetchServerHostTelemetry();
    }, 15000);
    return () => window.clearInterval(timer);
  }, [agentConnected, fetchServerHostTelemetry]);

  const executeOnAgent = useCallback(
    async (
      actionId: string,
      approved: boolean,
      createRestorePoint: boolean,
      params?: Record<string, unknown>,
      ticket?: LaptopRepairTicket
    ) => {
      if (!agentConnected) {
        showNotice('warn', 'Connect your Local Windows Agent in Settings first.');
        setNav('settings');
        return;
      }

      setRunningActionId(actionId);
      try {
        const res = await fetch(`${normalizeAgentBase()}/execute`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${agentToken.trim()}`,
          },
          body: JSON.stringify({
            actionId,
            approved,
            createRestorePoint,
            params: params ?? {},
          }),
        });
        const data = (await res.json().catch(() => ({}))) as {
          ok?: boolean;
          error?: string;
          output?: string;
          verification?: string;
          restorePointCreated?: boolean;
          data?: Partial<LaptopTelemetrySnapshot>;
        };

        if (!res.ok) {
          showNotice('err', data.error || `Action ${actionId} failed.`);
          if (ticket) {
            await fetch(`/api/laptop-manager/repairs/${ticket.id}`, {
              method: 'PATCH',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                status: 'Failed',
                executionOutput: data.error || `HTTP ${res.status}`,
                verificationResult: 'Verification incomplete — action rejected or failed.',
              }),
            });
            await loadBackendState();
          }
          return;
        }

        if (actionId === 'sys_health_snapshot' && data.data) {
          setTelemetry(data.data as LaptopTelemetrySnapshot);
        } else {
          void fetchLiveTelemetry();
        }

        if (ticket) {
          await fetch(`/api/laptop-manager/repairs/${ticket.id}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              status: data.ok ? 'Verified Fixed' : 'Failed',
              restorePointCreated: Boolean(data.restorePointCreated),
              executionOutput: data.output || '',
              verificationResult: data.verification || '',
            }),
          });
        } else {
          await appendServerLog({
            kind: approved ? 'repair' : 'diagnosis',
            severity: data.ok ? 'success' : 'error',
            actor: 'OpenClaw IT Agent',
            action: `Executed ${actionId}`,
            detail: data.verification || data.output?.slice(0, 220) || 'Completed',
            status: data.ok ? 'Completed' : 'Failed',
          });
        }

        await loadBackendState();
        showNotice(
          data.ok ? 'ok' : 'warn',
          data.verification || `Action ${actionId} finished.`
        );
      } catch {
        showNotice('err', 'Lost connection to Local Windows Agent during execution.');
      } finally {
        setRunningActionId(null);
      }
    },
    [agentConnected, normalizeAgentBase, agentToken, fetchLiveTelemetry, appendServerLog, loadBackendState, showNotice]
  );

  const handleRunAction = (actionId: string, params?: Record<string, unknown>) => {
    const spec = findAllowlistAction(actionId);
    if (!spec) {
      showNotice('err', `Blocked unauthorized action: ${actionId}`);
      return;
    }
    if (spec.riskLevel === 'requires_approval') {
      setApprovalModal({
        actionId: spec.id,
        label: spec.label,
        commandPreview: spec.commandPreview,
        params,
        createRestorePoint: Boolean(spec.supportsRestorePoint),
      });
      return;
    }
    void executeOnAgent(spec.id, false, false, params);
  };

  const handleQueueRepair = async (actionId: string) => {
    const res = await fetch('/api/laptop-manager/repairs', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ actionId }),
    });
    if (res.ok) {
      await loadBackendState();
      setNav('fix-repair');
      showNotice('ok', 'Repair ticket added to queue.');
    } else {
      const err = await res.json().catch(() => ({}));
      showNotice('err', err.error || 'Could not queue repair.');
    }
  };

  const handleApproveRepair = (ticket: LaptopRepairTicket, createRestorePoint: boolean) => {
    setApprovalModal({
      actionId: ticket.actionId,
      label: ticket.title,
      commandPreview: ticket.commandPreview,
      ticket,
      createRestorePoint,
    });
  };

  const handleRejectRepair = async (ticket: LaptopRepairTicket) => {
    await fetch(`/api/laptop-manager/repairs/${ticket.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'Rejected', verificationResult: 'Rejected by user.' }),
    });
    await loadBackendState();
    showNotice('warn', `Rejected repair: ${ticket.title}`);
  };

  const handleSendCommand = async (command: string) => {
    setCommandLoading(true);
    try {
      const res = await fetch('/api/laptop-manager/command', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          command,
          agentConnected,
          telemetry,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showNotice('err', data.error || 'OpenClaw could not process command.');
        return;
      }
      setCommandResults((prev) => [data as LaptopCommandResult, ...prev]);
      await loadBackendState();
    } catch {
      showNotice('err', 'Failed to reach OpenClaw command route.');
    } finally {
      setCommandLoading(false);
    }
  };

  const handleSaveSchedules = async (next: LaptopScheduleItem[]) => {
    setSchedules(next);
    await fetch('/api/laptop-manager/schedules', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ schedules: next }),
    });
    await loadBackendState();
    showNotice('ok', 'Maintenance schedules updated.');
  };

  const handleListFiles = async (dirPath: string): Promise<FileEntry[]> => {
    if (!agentConnected) return [];
    const res = await fetch(`${normalizeAgentBase()}/files/list`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${agentToken.trim()}`,
      },
      body: JSON.stringify({ path: dirPath }),
    });
    if (!res.ok) {
      showNotice('err', 'Folder access denied or unavailable.');
      return [];
    }
    const data = await res.json();
    return Array.isArray(data.items) ? data.items : [];
  };

  const handleCreateFolder = async (parentPath: string, name: string) => {
    if (!agentConnected) return;
    await fetch(`${normalizeAgentBase()}/files/mkdir`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${agentToken.trim()}`,
      },
      body: JSON.stringify({ parentPath, name }),
    });
  };

  const handleMoveFile = async (sourcePath: string, destDir: string) => {
    if (!agentConnected) return;
    const res = await fetch(`${normalizeAgentBase()}/files/move`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${agentToken.trim()}`,
      },
      body: JSON.stringify({ sourcePath, destDir }),
    });
    if (res.ok) showNotice('ok', 'File moved inside approved directory.');
    else showNotice('err', 'Move rejected by path confinement policy.');
  };

  const handleExportReport = () => {
    downloadJson('elfabrix-laptop-health-report.json', {
      generatedAt: new Date().toISOString(),
      agentConnected,
      telemetry,
      repairs,
      schedules,
      recentLogs: logs.slice(0, 50),
    });
  };

  return (
    <div
      className={`rounded-2xl p-4 sm:p-6 space-y-5 transition-colors ${
        light ? 'bg-slate-100 text-slate-900' : 'bg-[#060f24] text-slate-100'
      }`}
    >
      {/* Header */}
      <header
        className={`rounded-2xl border p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 ${
          light ? 'border-slate-200 bg-white shadow-sm' : 'border-sky-400/25 bg-[#0b1836]'
        }`}
      >
        <div className="space-y-1">
          <button
            type="button"
            onClick={onBackToCommandCenter}
            className="text-xs font-medium text-sky-400 hover:underline inline-flex items-center gap-1"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to ElFabriX Command Center
          </button>
          <h1 className="text-2xl font-bold tracking-tight">Diagnostics, Fix &amp; Devices</h1>
          <p className={`text-xs ${light ? 'text-slate-600' : 'text-slate-300'}`}>
            Unified Platform Health, Windows Host Monitoring &amp; Allowlisted Recovery · Operated by{' '}
            <strong className={light ? 'text-slate-900' : 'text-white'}>Yoda</strong> &amp;{' '}
            <strong className={light ? 'text-slate-900' : 'text-white'}>Fixer</strong>
          </p>
          <div className="pt-0.5 flex flex-wrap items-center gap-1.5">
            <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-emerald-500/15 border border-emerald-400/35 text-[10.5px] font-medium text-emerald-300">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
              Operations · IT &amp; Repair Office
              <span className="font-mono opacity-80">· claw-diag-01</span>
            </div>
            <button
              type="button"
              onClick={() => setNav('fixer')}
              className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-amber-500/15 border border-amber-400/35 text-[10.5px] font-medium text-amber-300 hover:bg-amber-500/25"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
              Fixer Agent
              <span className="font-mono opacity-80">· claw-fix-01</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <span
            className={`px-3 py-1.5 rounded-full text-xs font-semibold ${
              agentConnected
                ? 'bg-emerald-500/15 text-emerald-400'
                : hostTelemetry
                ? 'bg-sky-500/15 text-sky-300'
                : 'bg-amber-500/15 text-amber-400'
            }`}
          >
            {agentConnected
              ? 'Host Agent Connected'
              : hostTelemetry
              ? 'Live Server Host'
              : 'Host Agent Connecting'}
          </span>
          <button
            type="button"
            onClick={handleExportReport}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium border inline-flex items-center gap-1.5 ${
              light ? 'border-slate-300 hover:bg-slate-100' : 'border-white/15 hover:bg-white/10'
            }`}
          >
            <Download className="w-3.5 h-3.5" />
            Export Report
          </button>
          <button
            type="button"
            onClick={() => setLight((v) => !v)}
            aria-label="Toggle dark or light theme"
            className={`px-3 py-1.5 rounded-lg text-xs font-medium border inline-flex items-center gap-1.5 ${
              light ? 'border-slate-300 hover:bg-slate-100' : 'border-white/15 hover:bg-white/10'
            }`}
          >
            {light ? <Moon className="w-3.5 h-3.5" /> : <Sun className="w-3.5 h-3.5" />}
            {light ? 'Dark' : 'Light'}
          </button>
        </div>
      </header>

      {notice && (
        <div
          role="status"
          className={`rounded-xl border px-4 py-2.5 text-xs font-medium ${
            notice.kind === 'ok'
              ? 'border-emerald-400/40 bg-emerald-500/10 text-emerald-400'
              : notice.kind === 'warn'
              ? 'border-amber-400/40 bg-amber-500/10 text-amber-400'
              : 'border-rose-400/40 bg-rose-500/10 text-rose-400'
          }`}
        >
          {notice.text}
        </div>
      )}

      {/* Unified single-page navigation */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        <nav
          aria-label="Diagnostics, Fix & Devices Sections"
          className={`xl:col-span-3 rounded-2xl border p-2.5 flex xl:flex-col gap-3 overflow-x-auto ${
            light ? 'border-slate-200 bg-white' : 'border-white/10 bg-[#0b1836]'
          }`}
        >
          {NAV_GROUPS.map((group) => (
            <div key={group.title} className="flex xl:flex-col gap-1 shrink-0">
              <p
                className={`hidden xl:block px-2.5 pt-1 pb-0.5 text-[10px] font-semibold uppercase tracking-wider ${
                  light ? 'text-slate-500' : 'text-slate-400'
                }`}
              >
                {group.title}
              </p>
              {group.items.map((item) => {
                const Icon = item.icon;
                const active = nav === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setNav(item.id)}
                    className={`flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium whitespace-nowrap shrink-0 text-left transition-colors ${
                      active
                        ? 'bg-sky-500 text-slate-950 font-semibold'
                        : light
                        ? 'text-slate-700 hover:bg-slate-100'
                        : 'text-slate-300 hover:bg-white/[0.06] hover:text-white'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>
          ))}

          {onNavigate && (
            <div
              className={`hidden xl:flex flex-col gap-1 pt-2 mt-1 border-t ${
                light ? 'border-slate-200' : 'border-white/10'
              }`}
            >
              <p
                className={`px-2.5 pb-0.5 text-[10px] font-semibold uppercase tracking-wider ${
                  light ? 'text-slate-500' : 'text-slate-400'
                }`}
              >
                Related Pages
              </p>
              <button
                type="button"
                onClick={() => onNavigate('telegram')}
                className={`flex items-center justify-between px-3 py-1.5 rounded-lg text-[11.5px] font-medium transition-colors ${
                  light ? 'text-slate-600 hover:bg-slate-100' : 'text-slate-400 hover:bg-white/[0.05] hover:text-white'
                }`}
              >
                <span>Telegram Alerts</span>
                <ArrowUpRight className="w-3 h-3" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('logs')}
                className={`flex items-center justify-between px-3 py-1.5 rounded-lg text-[11.5px] font-medium transition-colors ${
                  light ? 'text-slate-600 hover:bg-slate-100' : 'text-slate-400 hover:bg-white/[0.05] hover:text-white'
                }`}
              >
                <span>Activity &amp; Logs</span>
                <ArrowUpRight className="w-3 h-3" />
              </button>
            </div>
          )}
        </nav>

        <main className="xl:col-span-9 min-w-0">
          {nav === 'diagnostics' && (
            <DiagnosticsFixView
              embedded
              light={light}
              agentConnected={agentConnected}
              agentHostname={telemetry?.hostname ?? null}
              onOpenTab={(tab) => setNav(tab)}
              onNavigate={(section) => (onNavigate ? onNavigate(section) : onBackToCommandCenter())}
            />
          )}

          {nav === 'overview' && (
            <LaptopOverviewPanel
              light={light}
              agentConnected={agentConnected}
              telemetry={agentConnected ? telemetry : hostTelemetry}
              telemetrySource={
                agentConnected
                  ? 'windows-agent'
                  : hostTelemetry
                  ? 'server-host'
                  : 'none'
              }
              history={agentConnected ? history : hostHistory}
              runningActionId={runningActionId}
              onRunAction={handleRunAction}
              onOpenSettings={() => setNav('settings')}
              fixerConnected={fixerConnectedToLocalAgent}
              onOpenFixer={() => setNav('fixer')}
            />
          )}

          {(nav === 'system-monitor' || nav === 'performance') && (
            <LaptopProcessesPanel
              mode={nav}
              light={light}
              agentConnected={agentConnected}
              telemetry={telemetry}
              history={history}
              runningActionId={runningActionId}
              onRunAction={handleRunAction}
              onOpenSettings={() => setNav('settings')}
              fixerConnected={fixerConnectedToLocalAgent}
              onOpenFixer={() => setNav('fixer')}
            />
          )}

          {nav === 'storage' && (
            <LaptopStorageFilesPanel
              light={light}
              agentConnected={agentConnected}
              telemetry={telemetry}
              history={history}
              runningActionId={runningActionId}
              onRunAction={handleRunAction}
              onOpenSettings={() => setNav('settings')}
              fixerConnected={fixerConnectedToLocalAgent}
              onOpenFixer={() => setNav('fixer')}
              approvedDirs={approvedDirs}
              onListFiles={handleListFiles}
              onCreateFolder={handleCreateFolder}
              onMoveFile={handleMoveFile}
            />
          )}

          {(nav === 'applications' ||
            nav === 'security' ||
            nav === 'battery' ||
            nav === 'network' ||
            nav === 'windows') && (
            <LaptopDomainModulePanel
              moduleKey={nav}
              light={light}
              agentConnected={agentConnected}
              telemetry={telemetry}
              history={history}
              runningActionId={runningActionId}
              onRunAction={handleRunAction}
              onOpenSettings={() => setNav('settings')}
              fixerConnected={fixerConnectedToLocalAgent}
              onOpenFixer={() => setNav('fixer')}
            />
          )}

          {nav === 'fixer' && (
            <FixerAgentPanel
              light={light}
              agentConnected={agentConnected}
              telemetry={telemetry}
              repairs={repairs}
              runningActionId={runningActionId}
              onRunAction={handleRunAction}
              onQueueRepair={(id) => void handleQueueRepair(id)}
              onNavigate={onNavigate}
              onOpenFixRepair={() => setNav('fix-repair')}
            />
          )}

          {nav === 'fix-repair' && (
            <LaptopFixRepairPanel
              light={light}
              agentConnected={agentConnected}
              repairs={repairs}
              runningActionId={runningActionId}
              onQueueRepair={(id) => void handleQueueRepair(id)}
              onApproveRepair={handleApproveRepair}
              onRejectRepair={(ticket) => void handleRejectRepair(ticket)}
              onRunAction={handleRunAction}
              onOpenFixer={() => setNav('fixer')}
            />
          )}

          {nav === 'command-center' && (
            <LaptopCommandCenterPanel
              light={light}
              agentConnected={agentConnected}
              results={commandResults}
              submitting={commandLoading}
              onSendCommand={(cmd) => void handleSendCommand(cmd)}
              onRunAction={handleRunAction}
              onQueueRepair={(id) => void handleQueueRepair(id)}
            />
          )}

          {nav === 'automation' && (
            <LaptopAutomationPanel
              light={light}
              schedules={schedules}
              onSaveSchedules={(next) => void handleSaveSchedules(next)}
            />
          )}

          {nav === 'settings' && (
            <LaptopSettingsPanel
              light={light}
              agentUrl={agentUrl}
              agentToken={agentToken}
              agentConnected={agentConnected}
              agentStatusMessage={agentStatusMessage}
              fixerConnected={fixerConnectedToLocalAgent}
              onToggleFixerConnected={() => void handleToggleFixerLocalAgent()}
              onOpenFixer={() => setNav('fixer')}
              onChangeAgentUrl={setAgentUrl}
              onChangeAgentToken={setAgentToken}
              onConnect={() => void handleConnectAgent()}
              onDisconnect={() => {
                setAgentConnected(false);
                setTelemetry(null);
                setHistory([]);
                setAgentToken('');
                setAgentStatusMessage('Disconnected. In-memory session token cleared.');
              }}
            />
          )}
        </main>
      </div>

      {/* Explicit Approval Modal for Sensitive System Repairs */}
      {approvalModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-xs">
          <div
            role="dialog"
            aria-modal="true"
            className={`w-full max-w-md rounded-2xl border p-5 space-y-4 shadow-2xl ${
              light ? 'bg-white border-slate-300 text-slate-900' : 'bg-[#0b1836] border-amber-400/40 text-white'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold">Approve Sensitive System Action</h2>
              <button
                type="button"
                onClick={() => setApprovalModal(null)}
                aria-label="Close approval modal"
                className="p-1 rounded hover:bg-white/10"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-2 text-xs">
              <p className="font-semibold">{approvalModal.label}</p>
              <p className="font-mono text-[11px] text-amber-400 bg-black/20 rounded-lg p-2.5">
                {approvalModal.commandPreview}
              </p>
              <p className="opacity-80">
                Restore point option: {approvalModal.createRestorePoint ? 'Enabled (Checkpoint-Computer)' : 'Disabled'}.
              </p>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setApprovalModal(null)}
                className="px-4 py-2 rounded-lg text-xs border border-white/15"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const modal = approvalModal;
                  setApprovalModal(null);
                  void executeOnAgent(
                    modal.actionId,
                    true,
                    modal.createRestorePoint,
                    modal.params,
                    modal.ticket
                  );
                }}
                className="px-4 py-2 rounded-lg text-xs font-semibold bg-amber-500 text-slate-950 hover:bg-amber-400"
              >
                Confirm &amp; Execute
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
