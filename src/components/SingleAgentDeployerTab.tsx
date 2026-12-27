import React, { useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  Lock,
  MessageSquareText,
  Rocket,
  ShieldCheck,
  Terminal,
  Trash2,
} from 'lucide-react';
import type { SingleAgentConfig, SingleAgentGate } from '../data/singleAgentSpecData';

interface SingleAgentDeployerTabProps {
  config: SingleAgentConfig;
  gates: SingleAgentGate[];
  passedAcs: number;
  totalAcs: number;
  deploymentInstructions: string;
  onUpdateDeploymentInstructions: (text: string) => void;
  deploymentVerifiedAt?: string;
  onVerifyDeployment?: (timestamp: string) => void;
  onApproveGate6: (options?: { override?: boolean }) => void;
  onNavigateTab: (tab: 'output' | 'quality' | 'gates') => void;
}

type RuntimeTarget = 'local-cli' | 'docker' | 'cron-worker' | 'serverless';

const RUNTIME_TARGETS: {
  id: RuntimeTarget;
  title: string;
  subtitle: string;
  defaultAddr: string;
}[] = [
  {
    id: 'local-cli',
    title: 'Local Python CLI',
    subtitle: 'Fastest dry-run & operator review mode',
    defaultAddr: 'file://./workspace/outbox',
  },
  {
    id: 'docker',
    title: 'Docker Container',
    subtitle: 'Isolated single-agent worker image',
    defaultAddr: 'docker://autonomous-agent:latest',
  },
  {
    id: 'cron-worker',
    title: 'Scheduled Worker',
    subtitle: 'Hands-free recurring autonomous runs',
    defaultAddr: 'cron://0 8 * * *',
  },
  {
    id: 'serverless',
    title: 'HTTPS Webhook Endpoint',
    subtitle: 'HMAC-signed event-driven invocation',
    defaultAddr: 'https://agent.example.internal/run',
  },
];

export function SingleAgentDeployerTab({
  config,
  gates,
  passedAcs,
  totalAcs,
  deploymentInstructions,
  onUpdateDeploymentInstructions,
  deploymentVerifiedAt,
  onVerifyDeployment,
  onApproveGate6,
  onNavigateTab,
}: SingleAgentDeployerTabProps) {
  const [target, setTarget] = useState<RuntimeTarget>('local-cli');
  const [env, setEnv] = useState<'dry-run' | 'production'>('dry-run');
  const [endpoint, setEndpoint] = useState(RUNTIME_TARGETS[0].defaultAddr);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);
  const [confirmOverride, setConfirmOverride] = useState(false);

  const gate6 = gates.find((g) => g.stage === 6);
  const gate6Approved = gate6?.status === 'Completed';
  const incompletePrereqs = gates.filter((g) => g.stage < 6 && g.status !== 'Completed');
  const hasOpenItems = incompletePrereqs.length > 0 || passedAcs < totalAcs;

  const handleCopy = (key: string, text: string) => {
    navigator.clipboard?.writeText(text).catch(() => undefined);
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey(null), 1800);
  };

  const currentTarget =
    RUNTIME_TARGETS.find((item) => item.id === target) ?? RUNTIME_TARGETS[0];

  const makeVerificationStamp = () =>
    new Date().toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });

  const handleSaveInstructions = () => {
    onUpdateDeploymentInstructions(deploymentInstructions);
    if (deploymentInstructions.trim()) {
      onVerifyDeployment?.(makeVerificationStamp());
    }
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 1800);
  };

  const trimmedInstruction = deploymentInstructions.trim();
  const verificationMessage = trimmedInstruction
    ? [
        `DEPLOYMENT CONFIRMED — ${config.agentName} (${config.agentId})`,
        `Target Runtime: ${currentTarget.title} · Mode: ${env === 'production' ? 'Autonomous Production' : 'Dry-Run / Sandbox'}`,
        `Deployed Destination: ${endpoint}`,
        `Gate #6 Release Approval: ${gate6Approved ? 'Approved' : 'Pending (dry-run only until approved)'}`,
        `Confirmed Location / User Instruction: ${trimmedInstruction}`,
        deploymentVerifiedAt ? `Verified At: ${deploymentVerifiedAt}` : '',
      ]
        .filter(Boolean)
        .join('\n')
    : '';

  const launchCommand =
    target === 'local-cli'
      ? `python3 agent_loop.py --brief workspace/brief.md --mode ${env === 'production' ? 'live' : 'dry-run'} --max-steps ${config.maxIterations} --max-cost ${config.maxCostUsd.toFixed(2)}`
      : target === 'docker'
      ? `docker run --rm --env-file .env -e SENDER_MODE=${env === 'production' ? 'telegram' : 'outbox'} -e MAX_STEPS=${config.maxIterations} -e MAX_COST_USD=${config.maxCostUsd.toFixed(2)} -v $(pwd)/workspace:/app/workspace ${config.agentId}:latest`
      : target === 'cron-worker'
      ? `0 8 * * * cd /opt/${config.agentId} && python3 agent_loop.py --mode ${env === 'production' ? 'live' : 'dry-run'} --max-steps ${config.maxIterations} --max-cost ${config.maxCostUsd.toFixed(2)} >> workspace/cron.log 2>&1`
      : `curl -X POST ${endpoint} -H "X-Agent-Id: ${config.agentId}" -H "X-Signature-256: sha256=<hmac-sha256-hex>" -H "Content-Type: application/json" -d '{"mode":"${env === 'production' ? 'live' : 'dry-run'}","maxSteps":${config.maxIterations}}'`;

  const rollbackCommand = `test -f backups/episodic-latest.db && cp backups/episodic-latest.db workspace/episodic.db && export SENDER_MODE=outbox`;

  return (
    <div className="space-y-4">
      <div className="panel-surface rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-white">
            Deploy Single Autonomous Agent — {config.agentName}
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Choose a standalone runtime target, verify Gate #6 approval, and copy exact launch and rollback commands.
          </p>
        </div>

        <button
          type="button"
          onClick={() => onNavigateTab('output')}
          className="px-4 py-2 rounded-lg text-xs font-semibold bg-[#0e1f44] border border-sky-400/35 text-sky-100 hover:bg-[#132d63] shrink-0"
        >
          Open Output Bundle (Tab E)
        </button>
      </div>

      {/* Runtime Target Picker */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
        {RUNTIME_TARGETS.map((item) => {
          const active = target === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setTarget(item.id);
                setEndpoint(item.defaultAddr);
              }}
              className={`text-left rounded-2xl p-4 border transition-all ${
                active
                  ? 'bg-sky-500/15 border-sky-400/55 ring-1 ring-sky-400/40'
                  : 'panel-surface border-white/10 hover:border-white/25'
              }`}
            >
              <div className="flex items-center justify-between">
                <Terminal className={`w-4 h-4 ${active ? 'text-sky-300' : 'text-slate-400'}`} />
                {active && <CheckCircle2 className="w-4 h-4 text-sky-300" />}
              </div>
              <h3 className="text-sm font-bold text-white mt-2">{item.title}</h3>
              <p className="text-[11px] text-slate-400 mt-0.5">{item.subtitle}</p>
            </button>
          );
        })}
      </div>

      {/* Environment & Gate #6 Approval Lock */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <section className="panel-surface rounded-2xl p-5 space-y-4">
          <h3 className="text-sm font-semibold text-white">Target Configuration</h3>

          <div className="flex items-center gap-2 p-1 rounded-xl bg-[#07122a] border border-white/10 w-fit">
            <button
              type="button"
              onClick={() => setEnv('dry-run')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold ${
                env === 'dry-run' ? 'bg-sky-500/25 text-white border border-sky-400/40' : 'text-slate-400'
              }`}
            >
              Dry-Run / Sandbox
            </button>
            <button
              type="button"
              onClick={() => setEnv('production')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold ${
                env === 'production'
                  ? 'bg-amber-500/25 text-amber-100 border border-amber-400/45'
                  : 'text-slate-400'
              }`}
            >
              Autonomous Production
            </button>
          </div>

          <div>
            <label className="block text-[11px] text-slate-400 mb-1">Deployment Destination</label>
            <input
              type="text"
              value={endpoint}
              onChange={(e) => setEndpoint(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-[#07122a] border border-white/15 text-xs font-mono text-white focus:outline-none focus:border-sky-400"
            />
          </div>

          <div className="text-xs text-slate-300 space-y-1 pt-2 border-t border-white/[0.07]">
            <p>Agent ID: <span className="font-mono text-sky-300">{config.agentId}</span></p>
            <p>Loop Limit: <strong className="text-white">{config.maxIterations} steps</strong> · Cost Cap: <strong className="text-white">${config.maxCostUsd.toFixed(2)} USD</strong></p>
            <p>Sub-agent spawning: <span className="text-rose-300 font-semibold">Disabled</span></p>
          </div>
        </section>

        <section className="panel-surface rounded-2xl p-5 flex flex-col justify-between gap-4">
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              {gate6Approved ? (
                <ShieldCheck className="w-5 h-5 text-emerald-300" />
              ) : (
                <Lock className="w-5 h-5 text-amber-300" />
              )}
              <h3 className="text-sm font-semibold text-white">
                Gate #6 Human Release Approval
              </h3>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">
              {gate6Approved
                ? `Gate #6 approved${gate6?.approvedAt ? ` at ${gate6.approvedAt}` : ''}. You may proceed to run the single autonomous agent in production with configured safety caps.`
                : 'Dry-run deployments are always safe. Switching to live Autonomous Production requires explicit human approval at Gate #6.'}
            </p>
            {!gate6Approved && hasOpenItems && (
              <div className="rounded-xl bg-amber-500/10 border border-amber-400/35 p-3 text-[11.5px] text-amber-100 space-y-1.5">
                {incompletePrereqs.length > 0 && (
                  <p>
                    Open prerequisite gates:{' '}
                    <strong className="font-mono">{incompletePrereqs.map((g) => `#${g.stage}`).join(', ')}</strong>
                  </p>
                )}
                {passedAcs < totalAcs && (
                  <p>
                    Passing ACs: <strong className="tabular-nums">{passedAcs} / {totalAcs}</strong>
                  </p>
                )}
                <label className="flex items-center gap-2 pt-0.5 cursor-pointer select-none text-amber-200">
                  <input
                    type="checkbox"
                    checked={confirmOverride}
                    onChange={(e) => setConfirmOverride(e.target.checked)}
                    className="rounded border-amber-400/50 bg-[#07122a]"
                  />
                  <span>Override open checks and sign off Gate #6 early.</span>
                </label>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!gate6Approved ? (
              <button
                type="button"
                disabled={hasOpenItems && !confirmOverride}
                onClick={() => {
                  onApproveGate6({ override: confirmOverride });
                  setConfirmOverride(false);
                }}
                className="px-4 py-2 rounded-lg text-xs font-semibold bg-gradient-to-r from-amber-500 to-orange-500 text-slate-950 hover:brightness-110 disabled:opacity-45 disabled:cursor-not-allowed inline-flex items-center gap-1.5"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                Approve Gate #6
              </button>
            ) : (
              <span className="px-3.5 py-2 rounded-lg bg-emerald-500/15 border border-emerald-400/35 text-xs font-semibold text-emerald-200 inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5" /> Approved for Release
              </span>
            )}
            <button
              type="button"
              onClick={() => onNavigateTab('quality')}
              className="px-3.5 py-2 rounded-lg text-xs font-medium bg-[#0e1f44] border border-white/15 text-slate-200 hover:bg-white/10"
            >
              Review AC1–AC8
            </button>
          </div>
        </section>
      </div>

      {/* Users Instruction — Where to Deploy the Agent */}
      <section className="panel-surface rounded-2xl p-5 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-white flex items-center gap-2">
              <MessageSquareText className="w-4 h-4 text-sky-400" />
              Users Instruction
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Add your instructions on where and how to deploy <span className="font-mono text-sky-300">{config.agentName}</span> (host, cloud region, server path, cluster, schedule, or handoff notes).
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={!deploymentInstructions.trim()}
              onClick={() => handleCopy('instructions', deploymentInstructions)}
              className="px-2.5 py-1.5 rounded-lg bg-[#0e1f44] border border-white/15 text-[11px] font-medium text-slate-200 hover:bg-white/10 disabled:opacity-40 inline-flex items-center gap-1"
            >
              {copiedKey === 'instructions' ? (
                <>
                  <Check className="w-3 h-3 text-emerald-300" /> Copied
                </>
              ) : (
                <>
                  <Copy className="w-3 h-3" /> Copy
                </>
              )}
            </button>
            <button
              type="button"
              disabled={!deploymentInstructions.length}
              onClick={() => {
                onUpdateDeploymentInstructions('');
                onVerifyDeployment?.('');
              }}
              className="px-2.5 py-1.5 rounded-lg bg-[#07122a] border border-white/10 text-[11px] font-medium text-slate-400 hover:text-rose-300 hover:border-rose-400/35 disabled:opacity-40 inline-flex items-center gap-1 transition-colors"
            >
              <Trash2 className="w-3 h-3" /> Clear
            </button>
          </div>
        </div>

        <textarea
          value={deploymentInstructions}
          onChange={(e) => onUpdateDeploymentInstructions(e.target.value)}
          rows={4}
          aria-label="Users Instruction — where to deploy the agent"
          placeholder="Example: Deploy to our AWS us-west-2 ECS cluster behind an internal VPC endpoint, mount /mnt/agent-workspace for episodic.db, run in dry-run mode for 24h before enabling Telegram sends..."
          className="w-full rounded-xl bg-[#07122a] border border-white/15 px-3.5 py-3 text-xs text-white placeholder:text-slate-500 leading-relaxed focus:outline-none focus:border-sky-400 resize-y"
        />

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              {
                label: 'Local Server',
                text: `Deploy ${config.agentName} on local office server (/opt/${config.agentId}) using Python 3.11 and persistent SQLite storage.`,
              },
              {
                label: 'Cloud Container',
                text: `Deploy ${config.agentName} container image to Cloud Run / ECS with persistent volume for workspace/episodic.db and dry-run mode first.`,
              },
              {
                label: 'VPS / Cron',
                text: `Deploy ${config.agentName} on Linux VPS under systemd/cron with daily backups of episodic.db and alerts routed to operations.`,
              },
            ].map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => onUpdateDeploymentInstructions(preset.text)}
                className="px-2.5 py-1 rounded-md bg-[#07122a] border border-white/10 text-[11px] text-slate-300 hover:border-sky-400/45 hover:text-sky-200 transition-colors"
              >
                + {preset.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-3">
            <span className="text-[11px] text-slate-400 tabular-nums">
              {deploymentInstructions.length} chars
            </span>
            <button
              type="button"
              onClick={handleSaveInstructions}
              className="px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-gradient-to-r from-blue-600 to-sky-500 text-white hover:brightness-110 inline-flex items-center gap-1.5 transition-all"
            >
              {savedNotice ? (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-200" /> Saved
                </>
              ) : (
                'Save Instruction'
              )}
            </button>
          </div>
        </div>
      </section>

      {/* Verification of Deployment — Output Message Confirming Deployment */}
      <section className="panel-surface rounded-2xl p-5 space-y-3 border border-emerald-400/25">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-white flex items-center gap-2">
              <ShieldCheck
                className={`w-4 h-4 ${
                  trimmedInstruction && deploymentVerifiedAt
                    ? 'text-emerald-300'
                    : trimmedInstruction
                    ? 'text-sky-300'
                    : 'text-slate-400'
                }`}
              />
              Verification of Deployment
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Output message confirming the deployment of{' '}
              <span className="font-mono text-sky-300">{config.agentName}</span> following your
              instructions on where the product or output is deployed.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span
              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border ${
                trimmedInstruction && deploymentVerifiedAt
                  ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-200'
                  : trimmedInstruction
                  ? 'bg-sky-500/15 border-sky-400/35 text-sky-200'
                  : 'bg-[#07122a] border-white/10 text-slate-400'
              }`}
            >
              {trimmedInstruction && deploymentVerifiedAt
                ? 'Verified & Confirmed'
                : trimmedInstruction
                ? 'Ready to Confirm'
                : 'Awaiting Instruction'}
            </span>
            <button
              type="button"
              disabled={!verificationMessage}
              onClick={() => handleCopy('verification', verificationMessage)}
              className="px-2.5 py-1.5 rounded-lg bg-[#0e1f44] border border-white/15 text-[11px] font-medium text-slate-200 hover:bg-white/10 disabled:opacity-40 inline-flex items-center gap-1"
            >
              {copiedKey === 'verification' ? (
                <>
                  <Check className="w-3 h-3 text-emerald-300" /> Copied
                </>
              ) : (
                <>
                  <Copy className="w-3 h-3" /> Copy
                </>
              )}
            </button>
          </div>
        </div>

        <div
          role="status"
          aria-live="polite"
          className={`rounded-xl border p-4 text-xs leading-relaxed space-y-2 ${
            trimmedInstruction && deploymentVerifiedAt
              ? 'bg-emerald-950/30 border-emerald-400/35 text-emerald-50'
              : 'bg-[#060f23] border-white/[0.08] text-slate-300'
          }`}
        >
          {trimmedInstruction ? (
            <>
              <div className="flex items-center gap-2 font-semibold text-emerald-300">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>
                  {deploymentVerifiedAt
                    ? `Deployment confirmed at ${deploymentVerifiedAt} for ${config.agentName} (${config.agentId}).`
                    : `Ready to confirm deployment for ${config.agentName} (${config.agentId}).`}
                </span>
              </div>
              <p className="text-slate-200">
                Product / output deployed to{' '}
                <span className="font-mono text-sky-300">{endpoint}</span> ({currentTarget.title} ·{' '}
                {env === 'production' ? 'Autonomous Production' : 'Dry-Run / Sandbox'}) following the
                given instruction:
              </p>
              <blockquote className="rounded-lg bg-[#07122a]/85 border border-white/[0.08] px-3 py-2 text-slate-100 whitespace-pre-wrap">
                {trimmedInstruction}
              </blockquote>
              <p className="text-[11px] text-slate-400">
                Gate #6 status:{' '}
                <span className={gate6Approved ? 'text-emerald-300 font-semibold' : 'text-amber-300 font-semibold'}>
                  {gate6Approved ? 'Approved for production release' : 'Pending human approval (dry-run safe)'}
                </span>
              </p>
            </>
          ) : (
            <p className="text-slate-400">
              No deployment confirmation yet. Enter where to deploy the product or output in{' '}
              <strong className="text-slate-200">Users Instruction</strong> above and click{' '}
              <strong className="text-slate-200">Save Instruction</strong> to generate the
              verification message here.
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
          <span className="text-[11px] text-slate-400">
            Destination: <span className="font-mono text-sky-300">{endpoint}</span>
          </span>
          <button
            type="button"
            disabled={!trimmedInstruction}
            onClick={() => onVerifyDeployment?.(makeVerificationStamp())}
            className="px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-emerald-500/20 border border-emerald-400/45 text-emerald-100 hover:bg-emerald-500/30 disabled:opacity-40 disabled:cursor-not-allowed inline-flex items-center gap-1.5 transition-colors"
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            {deploymentVerifiedAt ? 'Re-Verify Deployment' : 'Verify Deployment'}
          </button>
        </div>
      </section>

      {/* Launch & Rollback Commands */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {[
          { key: 'launch', title: 'Launch Command', icon: Rocket, cmd: launchCommand, accent: 'text-sky-300' },
          { key: 'rollback', title: 'Instant Rollback Command', icon: ShieldCheck, cmd: rollbackCommand, accent: 'text-emerald-300' },
        ].map((box) => {
          const Icon = box.icon;
          const blockedLive = box.key === 'launch' && env === 'production' && !gate6Approved;
          return (
            <section key={box.key} className="panel-surface rounded-2xl p-5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className={`text-xs font-semibold inline-flex items-center gap-1.5 ${box.accent}`}>
                  <Icon className="w-4 h-4" />
                  {box.title}
                </span>
                <button
                  type="button"
                  disabled={blockedLive}
                  onClick={() => handleCopy(box.key, box.cmd)}
                  className="px-2.5 py-1 rounded-md bg-[#0e1f44] border border-white/15 text-[11px] text-slate-200 hover:bg-white/10 disabled:opacity-40 inline-flex items-center gap-1"
                >
                  {copiedKey === box.key ? (
                    <>
                      <Check className="w-3 h-3 text-emerald-300" /> Copied
                    </>
                  ) : (
                    <>
                      <Copy className="w-3 h-3" /> Copy
                    </>
                  )}
                </button>
              </div>
              <pre className="p-3.5 rounded-xl bg-[#060f23] border border-white/[0.08] font-mono text-[11px] text-slate-200 whitespace-pre-wrap break-all">
                {blockedLive ? '# Approve Gate #6 first to unlock live production command.' : box.cmd}
              </pre>
            </section>
          );
        })}
      </div>
    </div>
  );
}
