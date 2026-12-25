import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  CheckCircle2,
  Clock,
  Lock,
  Pause,
  Play,
  Radio,
  ShieldCheck,
} from 'lucide-react';
import type { WorkflowGate } from '../data/openClawSpecData';

interface LiveStagingTabProps {
  gates: WorkflowGate[];
  onAdvanceGate: (stage: number) => void;
}

export function LiveStagingTab({ gates, onAdvanceGate }: LiveStagingTabProps) {
  const [liveMotion, setLiveMotion] = useState(true);
  const [focusedStage, setFocusedStage] = useState<number | null>(null);
  const [pulseTick, setPulseTick] = useState(0);
  const [lastUpdated, setLastUpdated] = useState(() =>
    new Date().toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    })
  );
  const [recentStage, setRecentStage] = useState<number | null>(null);

  useEffect(() => {
    if (!liveMotion) return;
    const id = window.setInterval(() => {
      setPulseTick((prev) => (prev + 1) % 1000);
      setLastUpdated(
        new Date().toLocaleTimeString('en-US', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        })
      );
    }, 1800);
    return () => window.clearInterval(id);
  }, [liveMotion]);

  const completedCount = useMemo(
    () => gates.filter((g) => g.status === 'Completed').length,
    [gates]
  );

  const activeGate = useMemo(
    () =>
      gates.find((g) => g.status === 'Awaiting Approval') ??
      gates.find((g) => g.status === 'In Progress') ??
      gates.find((g) => g.status === 'Pending') ??
      gates[gates.length - 1],
    [gates]
  );

  const progressPct = Math.round((completedCount / Math.max(1, gates.length)) * 100);
  const activeStageIndex = Math.max(
    0,
    gates.findIndex((g) => g.stage === activeGate?.stage)
  );
  // Active scanning signal bounces along completed -> active segment
  const totalSegments = Math.max(1, gates.length - 1);
  const filledRailPct =
    completedCount === gates.length
      ? 100
      : Math.min(100, Math.round((activeStageIndex / totalSegments) * 100));

  const handleAdvance = (stage: number) => {
    onAdvanceGate(stage);
    setRecentStage(stage);
    setLastUpdated(
      new Date().toLocaleTimeString('en-US', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      })
    );
    window.setTimeout(() => {
      setRecentStage((curr) => (curr === stage ? null : curr));
    }, 2400);
  };

  return (
    <div className="space-y-4">
      {/* Live Animated Pipeline Overview */}
      <section className="panel-surface rounded-2xl p-5 space-y-5 overflow-hidden">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="text-base font-semibold text-white">
                Live Staging — Workflow and Acceptance Gates (Stages 1–9)
              </h2>
              <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-emerald-300">
                <span
                  className={`w-2 h-2 rounded-full bg-emerald-400 ${
                    liveMotion ? 'staging-live-dot' : 'opacity-60'
                  }`}
                />
                {liveMotion ? 'Live' : 'Paused'}
              </span>
            </div>
            <p className="text-xs text-slate-400">
              No stage starts without its inputs. Failed acceptance criteria block completion. No agent may approve its own restricted work.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <div className="text-right tabular-nums">
              <p className="text-xs font-semibold text-white">
                {completedCount} / {gates.length} Completed ({progressPct}%)
              </p>
              <p className="text-[10.5px] font-mono text-slate-400">
                Synced {lastUpdated}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setLiveMotion((v) => !v)}
              className="px-3 py-1.5 rounded-lg text-xs font-medium bg-[#07122a] border border-white/15 text-slate-200 hover:border-sky-400/50 inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              {liveMotion ? (
                <>
                  <Pause className="w-3.5 h-3.5 text-sky-300" />
                  Pause Motion
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5 text-emerald-300" />
                  Resume Motion
                </>
              )}
            </button>
          </div>
        </div>

        {/* Continuous Progress Bar */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[11px] text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <Activity className="w-3.5 h-3.5 text-sky-400" />
              Active stage:{' '}
              <strong className="text-slate-100">
                {activeGate
                  ? `Stage ${activeGate.stage} · ${activeGate.title}`
                  : 'All stages completed'}
              </strong>
            </span>
            <span className="font-mono text-sky-300 tabular-nums">
              {activeGate?.owner ?? 'release-officer'}
            </span>
          </div>
          <div
            className={`h-2 rounded-full bg-white/[0.08] overflow-hidden ${
              liveMotion ? 'staging-shimmer-track' : 'staging-shimmer-track staging-shimmer-paused'
            }`}
          >
            <div
              className="h-full rounded-full bg-gradient-to-r from-emerald-400 via-sky-400 to-blue-500 transition-all duration-700 ease-out"
              style={{ width: `${Math.max(4, progressPct)}%` }}
            />
          </div>
        </div>

        {/* Animated Stage Rail (Stages 1–9) */}
        <div className="overflow-x-auto pb-1">
          <div className="relative min-w-[740px] px-5 pt-3 pb-2">
            {/* Background SVG conduit rail */}
            <svg
              aria-hidden="true"
              className="absolute left-5 right-5 top-[34px] w-[calc(100%-2.5rem)] h-6 pointer-events-none"
              viewBox="0 0 1000 24"
              preserveAspectRatio="none"
            >
              <defs>
                <linearGradient id="stagingRailGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#34d399" />
                  <stop offset="55%" stopColor="#38bdf8" />
                  <stop offset="100%" stopColor="#f59e0b" />
                </linearGradient>
              </defs>
              {/* Base dormant rail */}
              <line
                x1="0"
                y1="12"
                x2="1000"
                y2="12"
                stroke="rgba(148,178,232,0.18)"
                strokeWidth="3"
                strokeLinecap="round"
              />
              {/* Completed / active glowing rail */}
              <line
                x1="0"
                y1="12"
                x2={filledRailPct * 10}
                y2="12"
                stroke="url(#stagingRailGrad)"
                strokeWidth="3.5"
                strokeLinecap="round"
                style={{ transition: 'all 650ms cubic-bezier(0.16, 1, 0.3, 1)' }}
              />
              {/* Flowing live packet dashes across full rail */}
              <line
                x1="0"
                y1="12"
                x2="1000"
                y2="12"
                stroke="rgba(125,211,252,0.55)"
                strokeWidth="2"
                className={
                  liveMotion
                    ? 'staging-flow-dash-slow'
                    : 'staging-flow-dash-slow staging-flow-paused'
                }
              />
              {/* Faster glowing stream on completed -> active path */}
              <line
                x1="0"
                y1="12"
                x2={Math.max(80, filledRailPct * 10)}
                y2="12"
                stroke="rgba(186,230,253,0.95)"
                strokeWidth="2.5"
                className={
                  liveMotion ? 'staging-flow-dash' : 'staging-flow-dash staging-flow-paused'
                }
              />
              {/* Traveling light pulse packet */}
              {liveMotion && (
                <circle r="4.5" cy="12" fill="#e0f2fe">
                  <animate
                    attributeName="cx"
                    from="0"
                    to="1000"
                    dur="4.8s"
                    repeatCount="indefinite"
                  />
                  <animate
                    attributeName="opacity"
                    values="0;1;1;0"
                    keyTimes="0;0.1;0.9;1"
                    dur="4.8s"
                    repeatCount="indefinite"
                  />
                </circle>
              )}
            </svg>

            {/* Stage Nodes */}
            <div className="relative z-10 grid grid-cols-9 gap-2">
              {gates.map((gate) => {
                const isCompleted = gate.status === 'Completed';
                const isAwaiting = gate.status === 'Awaiting Approval';
                const isInProgress = gate.status === 'In Progress';
                const isFocused = focusedStage === gate.stage;
                const isRecent = recentStage === gate.stage;

                return (
                  <button
                    key={gate.stage}
                    type="button"
                    onClick={() =>
                      setFocusedStage((prev) => (prev === gate.stage ? null : gate.stage))
                    }
                    className="flex flex-col items-center text-center group focus:outline-none"
                    title={`Stage ${gate.stage}: ${gate.title} (${gate.status})`}
                  >
                    <div className="relative">
                      {(isInProgress || isAwaiting || isRecent) && liveMotion && (
                        <span
                          aria-hidden="true"
                          className={`absolute inset-0 rounded-full staging-node-halo ${
                            isAwaiting
                              ? 'bg-amber-400/45'
                              : isRecent
                              ? 'bg-emerald-400/50'
                              : 'bg-sky-400/45'
                          }`}
                        />
                      )}
                      <div
                        className={`relative w-11 h-11 rounded-full border-2 flex items-center justify-center font-mono text-xs font-bold transition-all duration-300 ${
                          isCompleted
                            ? 'bg-emerald-950 border-emerald-400 text-emerald-200 shadow-[0_0_16px_rgba(52,211,153,0.3)]'
                            : isAwaiting
                            ? `bg-amber-950 border-amber-400 text-amber-200 ${
                                liveMotion ? 'staging-gate-beacon' : ''
                              }`
                            : isInProgress
                            ? 'bg-sky-950 border-sky-400 text-sky-100 shadow-[0_0_18px_rgba(56,189,248,0.42)]'
                            : 'bg-[#07122a] border-white/15 text-slate-400 group-hover:border-sky-400/50'
                        } ${isFocused ? 'scale-110 ring-2 ring-sky-300/60' : ''}`}
                      >
                        {isCompleted ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-300" />
                        ) : isAwaiting ? (
                          <Lock className="w-4 h-4 text-amber-300" />
                        ) : (
                          gate.stage
                        )}
                      </div>
                    </div>
                    <span
                      className={`mt-2 text-[10.5px] font-medium leading-tight max-w-[78px] line-clamp-2 transition-colors ${
                        isCompleted
                          ? 'text-emerald-200'
                          : isAwaiting
                          ? 'text-amber-200'
                          : isInProgress
                          ? 'text-sky-200'
                          : 'text-slate-400 group-hover:text-slate-200'
                      }`}
                    >
                      {gate.title}
                    </span>
                    <span className="mt-0.5 text-[9.5px] font-mono text-slate-500">
                      {gate.owner.replace('office-', '').replace('-officer', '')}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Live Telemetry Strip (minimal, factual stage readout) */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-3 border-t border-white/[0.08] text-xs">
          <div className="flex items-center gap-2 text-slate-300">
            <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0" />
            <span className="tabular-nums">
              <strong className="text-white">{completedCount}</strong> passed gates
            </span>
          </div>
          <div className="flex items-center gap-2 text-slate-300">
            <Radio
              className={`w-4 h-4 text-sky-300 shrink-0 ${
                liveMotion ? 'staging-live-dot' : ''
              }`}
            />
            <span className="tabular-nums">
              <strong className="text-white">
                {gates.filter((g) => g.status === 'In Progress').length}
              </strong>{' '}
              in progress
            </span>
          </div>
          <div className="flex items-center gap-2 text-slate-300">
            <Lock className="w-4 h-4 text-amber-300 shrink-0" />
            <span className="tabular-nums">
              <strong className="text-white">
                {gates.filter((g) => g.status === 'Awaiting Approval').length}
              </strong>{' '}
              awaiting approval
            </span>
          </div>
          <div className="flex items-center gap-2 text-slate-300">
            <Clock className="w-4 h-4 text-slate-400 shrink-0" />
            <span className="tabular-nums font-mono text-[11px]">
              Pulse #{pulseTick + 1} · {liveMotion ? 'active' : 'paused'}
            </span>
          </div>
        </div>
      </section>

      {/* Detailed Interactive Stage Gate List */}
      <section className="panel-surface rounded-2xl p-5">
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-white/[0.07]">
          <h3 className="text-sm font-semibold text-white flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-sky-400" />
            Stage-by-Stage Gate Verification
          </h3>
          {focusedStage !== null && (
            <button
              type="button"
              onClick={() => setFocusedStage(null)}
              className="text-[11px] font-medium text-sky-300 hover:text-sky-200"
            >
              Show all focus
            </button>
          )}
        </div>

        <div className="divide-y divide-white/[0.07]">
          {gates.map((gate) => {
            const prevComplete =
              gate.stage === 1 ||
              gates.find((g) => g.stage === gate.stage - 1)?.status === 'Completed';
            const isCompleted = gate.status === 'Completed';
            const isAwaiting = gate.status === 'Awaiting Approval';
            const isInProgress = gate.status === 'In Progress';
            const isFocused = focusedStage === gate.stage;
            const isRecent = recentStage === gate.stage;

            return (
              <div
                key={gate.stage}
                className={`py-4 px-3 -mx-3 rounded-xl flex flex-col md:flex-row md:items-center justify-between gap-4 transition-all duration-300 ${
                  isFocused
                    ? 'bg-sky-500/12 ring-1 ring-sky-400/40'
                    : isRecent
                    ? 'bg-emerald-500/10'
                    : isAwaiting
                    ? 'bg-amber-500/[0.05] mesh-gate-sweep'
                    : 'hover:bg-white/[0.025]'
                }`}
              >
                <div className="flex items-start gap-3.5 min-w-0 flex-1">
                  <div className="relative shrink-0">
                    {(isInProgress || isAwaiting) && liveMotion && (
                      <span
                        aria-hidden="true"
                        className={`absolute inset-0 rounded-xl staging-node-halo ${
                          isAwaiting ? 'bg-amber-400/35' : 'bg-sky-400/35'
                        }`}
                      />
                    )}
                    <div
                      className={`relative w-10 h-10 rounded-xl border flex items-center justify-center font-mono text-sm font-bold ${
                        isCompleted
                          ? 'bg-emerald-500/20 border-emerald-400/45 text-emerald-300'
                          : isAwaiting
                          ? 'bg-amber-500/20 border-amber-400/45 text-amber-300'
                          : isInProgress
                          ? 'bg-sky-500/20 border-sky-400/45 text-sky-300'
                          : 'bg-[#07122a] border-white/10 text-slate-400'
                      }`}
                    >
                      {isCompleted ? <CheckCircle2 className="w-4 h-4" /> : gate.stage}
                    </div>
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-semibold text-white text-sm">{gate.title}</span>
                      <span className="font-mono text-sky-300">{gate.owner}</span>
                      {gate.requiresHumanApproval && (
                        <span className="inline-flex items-center gap-1 text-amber-300 font-medium">
                          <Lock className="w-3 h-3" /> Human Approval Required
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-300 mt-1">{gate.summary}</p>
                    <p className="text-[11px] text-slate-400 mt-1">
                      Output:{' '}
                      <span className="font-mono text-slate-200">{gate.expectedOutput}</span>
                    </p>

                    {(isInProgress || isAwaiting) && (
                      <div
                        className={`mt-2.5 h-1.5 w-full max-w-sm rounded-full bg-white/[0.08] overflow-hidden ${
                          liveMotion
                            ? 'staging-shimmer-track'
                            : 'staging-shimmer-track staging-shimmer-paused'
                        }`}
                      >
                        <div
                          className={`h-full rounded-full transition-all duration-700 ${
                            isAwaiting
                              ? 'w-4/5 bg-gradient-to-r from-amber-500 to-yellow-300'
                              : 'w-3/5 bg-gradient-to-r from-sky-500 to-cyan-300'
                          }`}
                        />
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <span
                    className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
                      isCompleted
                        ? 'text-emerald-300'
                        : isAwaiting
                        ? 'text-amber-300'
                        : isInProgress
                        ? 'text-sky-300'
                        : 'text-slate-400'
                    }`}
                  >
                    {(isInProgress || isAwaiting) && (
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          isAwaiting ? 'bg-amber-400' : 'bg-sky-400'
                        } ${liveMotion ? 'staging-live-dot' : ''}`}
                      />
                    )}
                    {gate.status}
                  </span>

                  {!isCompleted && (
                    <button
                      type="button"
                      disabled={!prevComplete}
                      onClick={() => handleAdvance(gate.stage)}
                      className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold border transition-colors disabled:opacity-40 whitespace-nowrap ${
                        isAwaiting
                          ? 'bg-amber-500/20 border-amber-400/50 text-amber-100 hover:bg-amber-500/30'
                          : 'bg-sky-500/20 border-sky-400/40 text-sky-200 hover:bg-sky-500/30'
                      }`}
                    >
                      {gate.requiresHumanApproval ? 'Approve Release' : 'Mark Complete'}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
