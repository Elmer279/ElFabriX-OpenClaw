import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  Download,
  Lock,
  Rocket,
  RotateCcw,
  Server,
  ShieldCheck,
  Terminal,
} from 'lucide-react';
import type {
  AcceptanceCriterion,
  OptionalIntegration,
  WorkflowGate,
} from '../data/openClawSpecData';
import { downloadJson } from '../utils/export';

interface DeployerTabProps {
  acceptedInput: string;
  integrations: OptionalIntegration[];
  gates: WorkflowGate[];
  acs: AcceptanceCriterion[];
  onApproveGate8: () => void;
  onNavigateTab: (tab: 'input' | 'gates' | 'quality' | 'output') => void;
}

type DeployTarget = 'local' | 'staging' | 'production';

interface DeploymentRecord {
  id: string;
  timestamp: string;
  target: DeployTarget;
  version: string;
  status: 'Dry-Run Passed' | 'Deployed' | 'Rolled Back';
  summary: string;
  releaseNote: string;
}

const DEPLOYER_STORAGE_KEY = 'elfabrix-deployer-history-v1';

const TARGET_INFO: Record<
  DeployTarget,
  { label: string; endpoint: string; note: string; requiresGate8: boolean }
> = {
  local: {
    label: 'Local Sandbox',
    endpoint: 'localhost · SQLite temp/local DB',
    note: 'Safe developer deployment using OutboxSender and mocked Telegram tests.',
    requiresGate8: false,
  },
  staging: {
    label: 'Staging Environment',
    endpoint: 'staging.internal · Isolated container',
    note: 'Runs AC1–AC8 verification, creates backup snapshots, and keeps live sends mocked.',
    requiresGate8: false,
  },
  production: {
    label: 'Production Release',
    endpoint: 'prod.internal · Release Gate #8',
    note: 'Full customer-facing release package. Strictly gated behind human approval.',
    requiresGate8: true,
  },
};

function loadHistory(): DeploymentRecord[] {
  try {
    const raw = localStorage.getItem(DEPLOYER_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as DeploymentRecord[];
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // Ignore storage read errors
  }
  return [];
}

export function DeployerTab({
  acceptedInput,
  integrations,
  gates,
  acs,
  onApproveGate8,
  onNavigateTab,
}: DeployerTabProps) {
  const [target, setTarget] = useState<DeployTarget>('staging');
  const [version, setVersion] = useState('v1.0.0-rc1');
  const [releaseNote, setReleaseNote] = useState('');
  const [keepTelegramMocked, setKeepTelegramMocked] = useState(true);
  const [backupBeforeDeploy, setBackupBeforeDeploy] = useState(true);
  const [runTestsFirst, setRunTestsFirst] = useState(true);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [history, setHistory] = useState<DeploymentRecord[]>(loadHistory);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);

  const gate8Approved = gates.some((g) => g.stage === 8 && g.status === 'Completed');
  const completedStagesBeforeGate8 = gates.filter((g) => g.stage < 8 && g.status === 'Completed').length;
  const passedAcs = acs.filter((a) => a.verdict === 'Pass').length;
  const enabledIntegrations = integrations.filter((i) => i.enabled);
  const hasAcceptedInput = acceptedInput.trim().length > 0;

  const targetMeta = TARGET_INFO[target];
  const productionBlocked = targetMeta.requiresGate8 && !gate8Approved;

  const checklist = [
    {
      id: 'input',
      label: 'Accepted User Input locked',
      detail: hasAcceptedInput ? 'Enhanced specification accepted as primary reference' : 'Pending acceptance in A. User Input',
      ok: hasAcceptedInput,
      actionLabel: 'Open A. User Input',
      actionTab: 'input' as const,
    },
    {
      id: 'stages',
      label: 'Live Staging pre-release gates (1–7)',
      detail: `${completedStagesBeforeGate8} / 7 stages completed`,
      ok: completedStagesBeforeGate8 === 7,
      actionLabel: 'Open Live Staging',
      actionTab: 'gates' as const,
    },
    {
      id: 'qa',
      label: 'QA Acceptance Criteria (AC1–AC8)',
      detail: `${passedAcs} / ${acs.length} criteria marked Pass`,
      ok: passedAcs === acs.length && acs.length > 0,
      actionLabel: 'Open QA Matrix',
      actionTab: 'quality' as const,
    },
    {
      id: 'gate8',
      label: 'Human Release Approval (Gate #8)',
      detail: gate8Approved ? 'Approved by authorized operator' : 'Required before Production release or live Telegram send',
      ok: gate8Approved,
      actionLabel: 'Open Live Staging',
      actionTab: 'gates' as const,
    },
  ];

  const envTemplate = useMemo(() => {
    const lines = [
      `# Inquiry Desk Deployment Environment (${targetMeta.label})`,
      `APP_ENV=${target}`,
      `APP_VERSION=${version}`,
      `SQLITE_DB_PATH=./data/inquiry_desk_${target}.db`,
      `SENDER_BACKEND=${keepTelegramMocked ? 'outbox' : 'telegram'}`,
      `TELEGRAM_MOCK_MODE=${keepTelegramMocked ? 'true' : 'false'}`,
      'TELEGRAM_BOT_TOKEN=',
      `BACKUP_ENABLED=${backupBeforeDeploy ? 'true' : 'false'}`,
      'BACKUP_DIR=./backups',
    ];
    if (enabledIntegrations.some((i) => i.id.includes('email'))) {
      lines.push('# Email intake (fill on host only — never commit secrets)');
      lines.push('EMAIL_IMAP_HOST=');
      lines.push('EMAIL_IMAP_USER=');
    }
    return lines.join('\n');
  }, [backupBeforeDeploy, enabledIntegrations, keepTelegramMocked, target, targetMeta.label, version]);

  const runCommands = useMemo(() => {
    const cmds = [
      `# 1. Verify runtime and package layout`,
      `python3 --version`,
    ];
    if (runTestsFirst) {
      cmds.push(`# 2. Run AC1–AC8 automated test suite`);
      cmds.push(`python3 -m unittest discover -v`);
    }
    if (backupBeforeDeploy) {
      cmds.push(`# 3. Create pre-deploy SQLite snapshot`);
      cmds.push(`mkdir -p backups && sqlite3 ./data/inquiry_desk_${target}.db ".backup './backups/pre_${version}.db'"`);
    }
    cmds.push(`# 4. Launch Inquiry Desk (${targetMeta.label})`);
    cmds.push(`python3 -m inquiry_desk --env ${target} --sender ${keepTelegramMocked ? 'outbox' : 'telegram'}`);
    return cmds.join('\n');
  }, [backupBeforeDeploy, keepTelegramMocked, runTestsFirst, target, targetMeta.label, version]);

  const rollbackCommand = `sqlite3 ./data/inquiry_desk_${target}.db ".restore './backups/pre_${version}.db'" && python3 -m unittest discover -v`;

  const saveHistory = (next: DeploymentRecord[]) => {
    setHistory(next);
    try {
      localStorage.setItem(DEPLOYER_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors
    }
  };

  const handleCopy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1800);
    } catch {
      // Ignore clipboard failures
    }
  };

  const handleDeploy = () => {
    if (productionBlocked) return;
    const record: DeploymentRecord = {
      id: `dep-${Date.now()}`,
      timestamp: new Date().toLocaleString('en-US', {
        month: 'short',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      }),
      target,
      version: version.trim() || 'v1.0.0',
      status: target === 'production' ? 'Deployed' : 'Dry-Run Passed',
      summary: `${runTestsFirst ? 'Tests queued · ' : ''}${backupBeforeDeploy ? 'Backup armed · ' : ''}${
        keepTelegramMocked ? 'OutboxSender (mocked Telegram)' : 'TelegramSender enabled'
      }`,
      releaseNote: releaseNote.trim() || 'Standard multi-agent Inquiry Desk release package.',
    };
    saveHistory([record, ...history]);
    setStatusBanner(
      target === 'production'
        ? `Production package ${record.version} recorded with Gate #8 sign-off.`
        : `${targetMeta.label} deployment check (${record.version}) completed.`
    );
    window.setTimeout(() => setStatusBanner(null), 3200);
  };

  const handleRollbackRecord = (id: string) => {
    const next = history.map((rec) =>
      rec.id === id ? { ...rec, status: 'Rolled Back' as const } : rec
    );
    saveHistory(next);
    setStatusBanner('Deployment marked as rolled back.');
    window.setTimeout(() => setStatusBanner(null), 2600);
  };

  const handleExportManifest = () => {
    downloadJson(`elfabrix-deploy-manifest-${target}-${version}.json`, {
      exportedAt: new Date().toISOString(),
      target,
      version,
      gate8Approved,
      safeguards: {
        runTestsFirst,
        backupBeforeDeploy,
        keepTelegramMocked,
      },
      readiness: {
        hasAcceptedInput,
        completedStagesBeforeGate8,
        passedAcs,
        totalAcs: acs.length,
        enabledIntegrations: enabledIntegrations.map((i) => i.name),
      },
      rollbackCommand,
    });
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="panel-surface rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-white flex items-center gap-2">
            <Rocket className="w-4 h-4 text-sky-400" />
            Deployer
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Release packaging, environment configuration, pre-flight gate verification, and rollback controls for the multi-agent application.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleExportManifest}
            className="px-3.5 py-2 rounded-lg text-xs font-medium bg-[#07122a] border border-sky-400/35 text-sky-200 hover:bg-[#0d224c] inline-flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" />
            Export Manifest
          </button>
          <button
            type="button"
            onClick={handleDeploy}
            disabled={productionBlocked}
            className="px-4 py-2 rounded-lg text-xs font-semibold bg-gradient-to-r from-blue-600 to-sky-500 text-white hover:brightness-110 disabled:opacity-40 disabled:cursor-not-allowed inline-flex items-center gap-1.5"
          >
            <Rocket className="w-3.5 h-3.5" />
            {target === 'production' ? 'Deploy Release' : 'Run Deploy Check'}
          </button>
        </div>
      </div>

      {statusBanner && (
        <div className="px-4 py-2.5 rounded-xl bg-emerald-500/15 border border-emerald-400/35 text-xs text-emerald-100">
          {statusBanner}
        </div>
      )}

      {/* Environment Selection & Safeguards */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        <section className="xl:col-span-7 panel-surface rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-white flex items-center gap-2">
              <Server className="w-4 h-4 text-sky-400" />
              Target Environment &amp; Safeguards
            </h3>
            <span className="text-[11px] font-mono text-slate-400">{targetMeta.endpoint}</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {(['local', 'staging', 'production'] as DeployTarget[]).map((env) => {
              const info = TARGET_INFO[env];
              const isSelected = target === env;
              return (
                <button
                  key={env}
                  type="button"
                  onClick={() => setTarget(env)}
                  className={`rounded-xl p-3.5 border text-left transition-all ${
                    isSelected
                      ? 'bg-sky-500/18 border-sky-400/60 text-white'
                      : 'bg-[#07122a] border-white/10 text-slate-300 hover:border-white/25'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-xs font-semibold">{info.label}</span>
                    {info.requiresGate8 && !gate8Approved && (
                      <Lock className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                    )}
                  </div>
                  <p className="text-[10.5px] text-slate-400 mt-1 line-clamp-2">{info.note}</p>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <div>
              <label className="block text-[11px] font-medium text-slate-400 mb-1">
                Release Tag
              </label>
              <input
                type="text"
                value={version}
                onChange={(e) => setVersion(e.target.value)}
                placeholder="v1.0.0"
                className="w-full h-9 px-3 rounded-lg bg-[#07122a] border border-white/15 text-xs font-mono text-white focus:outline-none focus:border-sky-400"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-400 mb-1">
                Release Note
              </label>
              <input
                type="text"
                value={releaseNote}
                onChange={(e) => setReleaseNote(e.target.value)}
                placeholder="Summary of changes in this build..."
                className="w-full h-9 px-3 rounded-lg bg-[#07122a] border border-white/15 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
              />
            </div>
          </div>

          <div className="divide-y divide-white/[0.06] pt-1 text-xs">
            {[
              {
                label: 'Run unittest suite (AC1–AC8) before deploy',
                checked: runTestsFirst,
                toggle: () => setRunTestsFirst((v) => !v),
              },
              {
                label: 'Create verified SQLite backup snapshot pre-deploy',
                checked: backupBeforeDeploy,
                toggle: () => setBackupBeforeDeploy((v) => !v),
              },
              {
                label: 'Keep TelegramSender mocked (OutboxSender active)',
                checked: keepTelegramMocked,
                toggle: () => setKeepTelegramMocked((v) => !v),
              },
            ].map((item) => (
              <label
                key={item.label}
                className="py-2.5 flex items-center justify-between gap-3 cursor-pointer"
              >
                <span className="text-slate-200">{item.label}</span>
                <input
                  type="checkbox"
                  checked={item.checked}
                  onChange={item.toggle}
                  className="w-4 h-4 accent-sky-500 rounded"
                />
              </label>
            ))}
          </div>

          {productionBlocked && (
            <div className="px-4 py-3 rounded-xl bg-amber-500/12 border border-amber-400/35 text-xs text-amber-100 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
                <span>
                  Production release is locked until <strong>Gate #8 (Human Release Approval)</strong> is signed off.
                </span>
              </div>
              <button
                type="button"
                onClick={onApproveGate8}
                className="px-3 py-1.5 rounded-lg bg-amber-500/25 border border-amber-400/50 text-amber-100 font-semibold hover:bg-amber-500/35 whitespace-nowrap"
              >
                Approve Gate #8
              </button>
            </div>
          )}
        </section>

        {/* Pre-Flight Readiness Checklist */}
        <section className="xl:col-span-5 panel-surface rounded-2xl p-5 space-y-3">
          <h3 className="text-sm font-semibold text-white flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-300" />
            Pre-Flight Readiness Checks
          </h3>

          <div className="divide-y divide-white/[0.06]">
            {checklist.map((chk) => (
              <div key={chk.id} className="py-3 flex items-start justify-between gap-3">
                <div className="flex items-start gap-2.5 min-w-0">
                  {chk.ok ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0 mt-0.5" />
                  ) : (
                    <Lock className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
                  )}
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-white">{chk.label}</p>
                    <p className="text-[11px] text-slate-400 mt-0.5">{chk.detail}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigateTab(chk.actionTab)}
                  className="text-[11px] font-medium text-sky-300 hover:text-sky-200 whitespace-nowrap shrink-0"
                >
                  {chk.actionLabel}
                </button>
              </div>
            ))}
          </div>

          <div className="pt-2 border-t border-white/[0.08] text-[11px] text-slate-400 flex items-center justify-between tabular-nums">
            <span>Enabled optional integrations</span>
            <span className="font-mono text-sky-300">
              {enabledIntegrations.length} / {integrations.length}
            </span>
          </div>
        </section>
      </div>

      {/* Generated Commands & .env.example */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <section className="panel-surface rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-white flex items-center gap-2">
              <Terminal className="w-4 h-4 text-sky-400" />
              Deployment Commands &amp; Rollback
            </h3>
            <button
              type="button"
              onClick={() => handleCopy('cmds', runCommands)}
              className="px-2.5 py-1 rounded-lg text-[11px] font-medium bg-[#07122a] border border-white/15 text-slate-200 hover:border-sky-400/50 inline-flex items-center gap-1"
            >
              {copiedKey === 'cmds' ? <ClipboardCheck className="w-3 h-3 text-emerald-300" /> : <Copy className="w-3 h-3" />}
              {copiedKey === 'cmds' ? 'Copied' : 'Copy'}
            </button>
          </div>
          <pre className="rounded-xl bg-[#050d21] border border-white/10 p-4 text-[11.5px] leading-relaxed text-slate-200 font-mono whitespace-pre-wrap overflow-x-auto">
            {runCommands}
          </pre>

          <div className="pt-1 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-medium text-rose-200">Rollback Command</span>
              <button
                type="button"
                onClick={() => handleCopy('rollback', rollbackCommand)}
                className="text-[11px] text-sky-300 hover:text-sky-200 font-medium"
              >
                {copiedKey === 'rollback' ? 'Copied' : 'Copy rollback'}
              </button>
            </div>
            <pre className="rounded-lg bg-[#050d21] border border-rose-400/20 p-2.5 text-[11px] text-rose-100/90 font-mono whitespace-pre-wrap overflow-x-auto">
              {rollbackCommand}
            </pre>
          </div>
        </section>

        <section className="panel-surface rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-white">Generated .env.example</h3>
            <button
              type="button"
              onClick={() => handleCopy('env', envTemplate)}
              className="px-2.5 py-1 rounded-lg text-[11px] font-medium bg-[#07122a] border border-white/15 text-slate-200 hover:border-sky-400/50 inline-flex items-center gap-1"
            >
              {copiedKey === 'env' ? <ClipboardCheck className="w-3 h-3 text-emerald-300" /> : <Copy className="w-3 h-3" />}
              {copiedKey === 'env' ? 'Copied' : 'Copy'}
            </button>
          </div>
          <pre className="rounded-xl bg-[#050d21] border border-white/10 p-4 text-[11.5px] leading-relaxed text-emerald-200/90 font-mono whitespace-pre-wrap overflow-x-auto">
            {envTemplate}
          </pre>
        </section>
      </div>

      {/* Deployment History */}
      <section className="panel-surface rounded-2xl p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-white">Deployment History</h3>
          <span className="text-[11px] text-slate-400 tabular-nums">{history.length} run{history.length === 1 ? '' : 's'}</span>
        </div>

        {history.length === 0 ? (
          <div className="rounded-xl bg-[#07122a] border border-white/[0.08] py-7 text-center text-xs text-slate-400">
            No deployments recorded yet. Select an environment above and click <strong>Run Deploy Check</strong> or <strong>Deploy Release</strong>.
          </div>
        ) : (
          <div className="divide-y divide-white/[0.06]">
            {history.map((rec) => (
              <div
                key={rec.id}
                className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono font-semibold text-sky-300">{rec.version}</span>
                    <span aria-hidden="true" className="text-slate-600">·</span>
                    <span className="text-white font-medium">{TARGET_INFO[rec.target].label}</span>
                    <span aria-hidden="true" className="text-slate-600">·</span>
                    <span
                      className={
                        rec.status === 'Deployed'
                          ? 'text-emerald-300 font-semibold'
                          : rec.status === 'Rolled Back'
                          ? 'text-rose-300 font-semibold'
                          : 'text-sky-200 font-medium'
                      }
                    >
                      {rec.status}
                    </span>
                    <span aria-hidden="true" className="text-slate-600">·</span>
                    <span className="text-slate-400 tabular-nums">{rec.timestamp}</span>
                  </div>
                  <p className="text-[11px] text-slate-400 mt-0.5">{rec.summary} — {rec.releaseNote}</p>
                </div>

                {rec.status !== 'Rolled Back' && (
                  <button
                    type="button"
                    onClick={() => handleRollbackRecord(rec.id)}
                    className="px-2.5 py-1 rounded-lg border border-white/15 text-[11px] text-slate-200 hover:border-rose-400/45 hover:text-rose-200 inline-flex items-center gap-1 shrink-0"
                  >
                    <RotateCcw className="w-3 h-3" />
                    Rollback
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
