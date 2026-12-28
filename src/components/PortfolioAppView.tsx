import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Bot,
  Calendar,
  CheckCircle2,
  FolderKanban,
  GitBranch,
  Loader2,
  Pause,
  Play,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  XCircle,
} from 'lucide-react';
import { AGENTIC_LOOP_STEPS, OPENCLAW_SPECIALISTS } from '../data/openClawSpecData';
import type {
  AgentRecord,
  ApplicationStatus,
  OpenClawComplianceRun,
  ProjectApplication,
} from '../types';

interface PortfolioAppViewProps {
  application: ProjectApplication;
  agents: AgentRecord[];
  onBack: () => void;
  onLaunch: (id: string) => void;
  onToggleStatus: (id: string) => void;
  onRemoveFromPortfolio: (id: string) => void;
  onDelete: (id: string) => void;
  onOpenWorkflows: () => void;
  onToggleGate8Approval?: (id: string) => void;
  onAgenticRunComplete?: (id: string, run: OpenClawComplianceRun) => void;
  sectionLabel?: string;
  backLabel?: string;
  removeLabel?: string;
}

const STATUS_STYLE: Record<ApplicationStatus, string> = {
  Active: 'text-emerald-300',
  Staging: 'text-sky-300',
  Planning: 'text-violet-300',
  Paused: 'text-amber-300',
};

const BAR_GRADIENT: Record<ApplicationStatus, string> = {
  Active: 'from-emerald-400 to-teal-500',
  Staging: 'from-sky-400 to-blue-500',
  Planning: 'from-violet-400 to-indigo-500',
  Paused: 'from-amber-400 to-orange-500',
};

export function PortfolioAppView({
  application,
  agents,
  onBack,
  onLaunch,
  onToggleStatus,
  onRemoveFromPortfolio,
  onDelete,
  onOpenWorkflows,
  onToggleGate8Approval,
  onAgenticRunComplete,
  sectionLabel = 'PORTFOLIO',
  backLabel = 'Back to Multi-Agent Project Application',
  removeLabel = 'Remove from Portfolio',
}: PortfolioAppViewProps) {
  const [runningLoop, setRunningLoop] = useState(false);
  const [loopError, setLoopError] = useState<string | null>(null);

  const assignedAgents = application.assignedAgentIds
    .map((id) => agents.find((a) => a.id === id))
    .filter((a): a is AgentRecord => Boolean(a));

  const activeIntegrations = application.openClawIntegrations ?? [];
  const lastRun = application.lastAgenticRun;

  const handleRunAgenticLoop = async () => {
    if (runningLoop) return;
    setRunningLoop(true);
    setLoopError(null);

    try {
      const res = await fetch('/api/applications/agentic-plan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          applicationId: application.id,
          name: application.name,
          summary: application.summary,
          workflowName: application.workflowName,
          integrations: activeIntegrations,
          specialists:
            application.openClawSpecialists && application.openClawSpecialists.length > 0
              ? application.openClawSpecialists
              : OPENCLAW_SPECIALISTS.map((s) => s.agentId),
          gate8Approved: Boolean(application.gate8Approved),
        }),
      });

      const data = (await res.json()) as OpenClawComplianceRun & { error?: string };
      if (!res.ok || !Array.isArray(data.loopSteps)) {
        setLoopError(data.error || 'Could not run the OpenClaw agentic loop right now.');
        return;
      }

      onAgenticRunComplete?.(application.id, data);
    } catch {
      setLoopError('Could not reach the OpenClaw agentic runner service.');
    } finally {
      setRunningLoop(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <section className="panel-surface rounded-2xl p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1.5 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-sky-300 hover:text-sky-200 transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>{backLabel}</span>
          </button>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <span className="inline-flex items-center gap-1.5 text-xs font-mono text-sky-300">
              <FolderKanban className="w-3.5 h-3.5" />
              {application.code}
            </span>
            <span className="text-slate-600">·</span>
            <span className="text-xs font-mono text-emerald-300">{sectionLabel}</span>
            <span className="text-slate-600">·</span>
            <span className={`text-xs font-semibold ${STATUS_STYLE[application.status]}`}>
              {application.status}
            </span>
            <span className="text-slate-600">·</span>
            <span
              className={`inline-flex items-center gap-1 text-xs font-medium ${
                application.gate8Approved ? 'text-emerald-300' : 'text-amber-300'
              }`}
            >
              {application.gate8Approved ? (
                <ShieldCheck className="w-3.5 h-3.5" />
              ) : (
                <ShieldAlert className="w-3.5 h-3.5" />
              )}
              {application.gate8Approved ? 'Gate #8 Approved' : 'Awaiting Gate #8'}
            </span>
          </div>

          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
            {application.name}
          </h1>
          <p className="text-xs sm:text-sm text-slate-300 max-w-2xl leading-relaxed">
            {application.summary}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void handleRunAgenticLoop()}
            disabled={runningLoop}
            className="px-4 py-2 rounded-lg text-xs font-semibold bg-gradient-to-r from-sky-500 to-blue-600 text-white hover:brightness-110 disabled:opacity-50 inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            {runningLoop ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                Running Loop…
              </>
            ) : (
              <>
                <Sparkles className="w-3.5 h-3.5" />
                Run Agentic Loop
              </>
            )}
          </button>
          <button
            type="button"
            onClick={() => onLaunch(application.id)}
            disabled={application.status === 'Paused'}
            className="px-4 py-2 rounded-lg text-xs font-semibold bg-gradient-to-r from-emerald-500 to-teal-500 text-slate-950 hover:brightness-110 disabled:opacity-45 inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Play className="w-3.5 h-3.5" />
            Launch Run
          </button>
          <button
            type="button"
            onClick={() => onToggleStatus(application.id)}
            className="px-3.5 py-2 rounded-lg text-xs font-medium bg-[#0e1f44] border border-white/15 text-slate-100 hover:bg-white/10 inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            {application.status === 'Paused' ? (
              <>
                <Play className="w-3.5 h-3.5" /> Activate
              </>
            ) : (
              <>
                <Pause className="w-3.5 h-3.5" /> Pause
              </>
            )}
          </button>
        </div>
      </section>

      {loopError && (
        <div
          role="alert"
          className="rounded-xl border border-rose-400/40 bg-rose-500/10 px-4 py-3 text-xs text-rose-200 flex items-center gap-2"
        >
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{loopError}</span>
        </div>
      )}

      {/* Progress & Key Details */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="panel-surface rounded-2xl p-4">
          <p className="text-xs text-slate-400">Owner</p>
          <p className="text-base font-bold text-white mt-1 truncate">{application.owner}</p>
        </div>
        <div className="panel-surface rounded-2xl p-4">
          <p className="text-xs text-slate-400">Progress</p>
          <p className="text-base font-bold text-white mt-1 tabular-nums">
            {application.completionPct}% ({application.tasksCompleted}/{application.totalTasks})
          </p>
        </div>
        <div className="panel-surface rounded-2xl p-4">
          <p className="text-xs text-slate-400">Target Date</p>
          <p className="text-base font-bold text-white mt-1 inline-flex items-center gap-1.5">
            <Calendar className="w-4 h-4 text-amber-300 shrink-0" />
            <span>{application.dueDate}</span>
          </p>
        </div>
        <div className="panel-surface rounded-2xl p-4">
          <p className="text-xs text-slate-400">Last Run</p>
          <p className="text-base font-bold text-sky-300 mt-1">{application.lastRun}</p>
        </div>
      </div>

      {/* Delivery Bar */}
      <section className="panel-surface rounded-2xl p-5 space-y-2">
        <div className="flex items-center justify-between text-xs">
          <span className="font-semibold text-white">Delivery Progress</span>
          <span className="font-mono text-slate-300 tabular-nums">
            {application.completionPct}%
          </span>
        </div>
        <div className="h-2.5 rounded-full bg-white/[0.08] overflow-hidden">
          <div
            className={`h-full rounded-full bg-gradient-to-r ${BAR_GRADIENT[application.status]}`}
            style={{ width: `${application.completionPct}%` }}
          />
        </div>
      </section>

      {/* OpenClaw Standards, Gate #8 & Integrations */}
      <section className="panel-surface rounded-2xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-0.5">
            <h2 className="text-sm font-semibold text-white flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-300" />
              OpenClaw Compliance &amp; Gate #8
            </h2>
            <p className="text-xs text-slate-400">
              Main Agent + {OPENCLAW_SPECIALISTS.length} specialists · {AGENTIC_LOOP_STEPS.join(' → ')}
            </p>
          </div>

          {onToggleGate8Approval && (
            <button
              type="button"
              onClick={() => onToggleGate8Approval(application.id)}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold border inline-flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                application.gate8Approved
                  ? 'bg-emerald-500/15 border-emerald-400/45 text-emerald-200 hover:bg-emerald-500/25'
                  : 'bg-amber-500/15 border-amber-400/45 text-amber-200 hover:bg-amber-500/25'
              }`}
            >
              {application.gate8Approved ? (
                <>
                  <ShieldCheck className="w-3.5 h-3.5" />
                  Gate #8 Approved
                  {application.gate8ApprovedAt ? ` · ${application.gate8ApprovedAt}` : ''}
                </>
              ) : (
                <>
                  <ShieldAlert className="w-3.5 h-3.5" />
                  Approve Gate #8 Release
                </>
              )}
            </button>
          )}
        </div>

        <div className="space-y-1.5">
          <p className="text-[11px] font-medium text-slate-400">Active OpenClaw Integrations</p>
          {activeIntegrations.length === 0 ? (
            <p className="text-xs text-slate-400">
              Standard OpenClaw safe defaults active (no optional external integrations enabled).
            </p>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {activeIntegrations.map((name) => (
                <span
                  key={name}
                  className="px-2.5 py-1 rounded-md text-[11px] font-medium bg-emerald-500/10 border border-emerald-400/30 text-emerald-200"
                >
                  {name}
                </span>
              ))}
            </div>
          )}
        </div>

        {lastRun ? (
          <div className="space-y-4 pt-3 border-t border-white/[0.07]">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
              <span>
                Last agentic loop executed at <span className="text-sky-300 font-mono">{lastRun.ranAt}</span>
              </span>
              <span className="font-mono text-slate-400">Model: {lastRun.model}</span>
            </div>

            {/* 8-Step Agentic Loop */}
            <div className="space-y-2">
              <h3 className="text-xs font-semibold text-white">
                8-Step Agentic Loop
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {lastRun.loopSteps.map((item, idx) => (
                  <div
                    key={`${item.step}-${idx}`}
                    className="rounded-xl bg-[#07122a]/75 border border-white/[0.07] p-3 space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="font-semibold text-sky-300">
                        {idx + 1}. {item.step}
                      </span>
                      <span className="inline-flex items-center gap-1 text-emerald-300 font-medium">
                        <CheckCircle2 className="w-3 h-3" />
                        {item.status}
                      </span>
                    </div>
                    <p className="text-[11px] font-mono text-slate-400">{item.owner}</p>
                    <p className="text-xs text-slate-200 leading-relaxed">{item.output}</p>
                  </div>
                ))}
              </div>
            </div>

            {/* 7 Specialist Deliverables */}
            {lastRun.specialistAssignments.length > 0 && (
              <div className="space-y-2">
                <h3 className="text-xs font-semibold text-white">
                  OpenClaw Specialist Deliverables ({lastRun.specialistAssignments.length})
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                  {lastRun.specialistAssignments.map((spec) => (
                    <div
                      key={spec.agentId}
                      className="rounded-xl bg-[#07122a]/60 border border-white/[0.06] px-3 py-2.5 text-xs space-y-0.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-white">{spec.name}</span>
                        <span className="font-mono text-[10px] text-sky-300">{spec.agentId}</span>
                      </div>
                      <p className="text-slate-300 leading-relaxed">{spec.deliverable}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Compliance Checklist */}
            {lastRun.complianceChecks.length > 0 && (
              <div className="space-y-2">
                <h3 className="text-xs font-semibold text-white">
                  Compliance Verification
                </h3>
                <div className="divide-y divide-white/[0.06] rounded-xl bg-[#07122a]/60 border border-white/[0.06]">
                  {lastRun.complianceChecks.map((check, idx) => (
                    <div
                      key={`${check.rule}-${idx}`}
                      className="px-3.5 py-2.5 flex items-start gap-2.5 text-xs"
                    >
                      {check.passed ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0 mt-0.5" />
                      ) : (
                        <AlertCircle className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
                      )}
                      <div className="space-y-0.5 min-w-0">
                        <p className="font-semibold text-white">{check.rule}</p>
                        <p className="text-slate-300 leading-relaxed">{check.note}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Memory Entry & Rollback Plan */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
              <div className="rounded-xl bg-[#07122a]/70 border border-white/[0.07] p-3.5 space-y-1">
                <p className="text-[11px] font-mono text-sky-300">MEMORY.md Entry</p>
                <p className="text-xs text-slate-200 leading-relaxed">{lastRun.memoryEntry}</p>
              </div>
              <div className="rounded-xl bg-[#07122a]/70 border border-white/[0.07] p-3.5 space-y-1">
                <p className="text-[11px] font-mono text-amber-300 inline-flex items-center gap-1">
                  <RotateCcw className="w-3 h-3" />
                  Rollback Plan
                </p>
                <p className="text-xs text-slate-200 leading-relaxed">{lastRun.rollbackPlan}</p>
              </div>
            </div>
          </div>
        ) : (
          <div className="rounded-xl bg-[#07122a]/60 border border-white/[0.06] px-4 py-3 text-xs text-slate-400">
            Click <span className="text-sky-300 font-semibold">Run Agentic Loop</span> to execute the 8-step OpenClaw verification across all 7 specialists and record a <span className="font-mono text-slate-300">MEMORY.md</span> entry and rollback plan.
          </div>
        )}
      </section>

      {/* Assigned Agents & Workflow */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <section className="panel-surface rounded-2xl p-5 space-y-3">
          <h2 className="text-sm font-semibold text-white flex items-center gap-2">
            <Bot className="w-4 h-4 text-sky-300" />
            Assigned Agents ({assignedAgents.length})
          </h2>
          {assignedAgents.length === 0 ? (
            <p className="text-xs text-slate-400">No agents assigned yet.</p>
          ) : (
            <div className="divide-y divide-white/[0.06]">
              {assignedAgents.map((agent) => (
                <div
                  key={agent.id}
                  className="py-2.5 flex items-center justify-between gap-2 text-xs"
                >
                  <div>
                    <p className="font-semibold text-white">{agent.name}</p>
                    <p className="text-[11px] text-slate-400">
                      {agent.role} · {agent.model}
                    </p>
                  </div>
                  <span className="font-mono text-[11px] text-emerald-300">
                    {agent.status}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="panel-surface rounded-2xl p-5 space-y-3">
          <h2 className="text-sm font-semibold text-white flex items-center gap-2">
            <GitBranch className="w-4 h-4 text-violet-300" />
            Pipeline &amp; Actions
          </h2>
          <div className="rounded-xl bg-[#07122a]/70 border border-white/[0.07] p-3.5 text-xs space-y-1">
            <p className="text-slate-400">Workflow Pipeline</p>
            <button
              type="button"
              onClick={onOpenWorkflows}
              className="font-semibold text-sky-300 hover:underline text-left"
            >
              {application.workflowName}
            </button>
            <p className="font-mono text-[11px] text-slate-400 pt-1">
              Endpoint: {application.apiEndpoint}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-2">
            <button
              type="button"
              onClick={() => onRemoveFromPortfolio(application.id)}
              className="px-3 py-2 rounded-lg text-xs font-medium bg-[#0e1f44] border border-white/15 text-slate-200 hover:border-amber-400/45 hover:text-amber-200 inline-flex items-center gap-1.5"
            >
              <XCircle className="w-3.5 h-3.5" />
              {removeLabel}
            </button>
            <button
              type="button"
              onClick={() => onDelete(application.id)}
              className="px-3 py-2 rounded-lg text-xs font-medium bg-rose-500/10 border border-rose-400/35 text-rose-200 hover:bg-rose-500/20 inline-flex items-center gap-1.5"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Delete Application
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
