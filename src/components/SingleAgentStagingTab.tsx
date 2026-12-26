import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Lock,
  RotateCcw,
  ShieldCheck,
} from 'lucide-react';
import type { SingleAgentGate } from '../data/singleAgentSpecData';

interface SingleAgentStagingTabProps {
  gates: SingleAgentGate[];
  passedAcs: number;
  totalAcs: number;
  onAdvanceGate: (stage: number, options?: { override?: boolean }) => void;
  onResetGates: () => void;
}

const STATUS_STYLES: Record<SingleAgentGate['status'], string> = {
  Completed: 'border-emerald-400/45 bg-emerald-500/12 text-emerald-200',
  'In Progress': 'border-sky-400/50 bg-sky-500/15 text-sky-100',
  'Awaiting Approval': 'border-amber-400/50 bg-amber-500/15 text-amber-200',
  Pending: 'border-white/12 bg-[#07122a] text-slate-400',
};

export function SingleAgentStagingTab({
  gates,
  passedAcs,
  totalAcs,
  onAdvanceGate,
  onResetGates,
}: SingleAgentStagingTabProps) {
  const [selectedStage, setSelectedStage] = useState<number>(
    gates.find((g) => g.status === 'In Progress')?.stage ??
      gates.find((g) => g.status !== 'Completed')?.stage ??
      1
  );
  const [confirmOverride, setConfirmOverride] = useState(false);

  const selected = gates.find((g) => g.stage === selectedStage) ?? gates[0];
  const completedCount = gates.filter((g) => g.status === 'Completed').length;
  const pct = Math.round((completedCount / gates.length) * 100);

  const incompletePrereqs = selected
    ? gates.filter((g) => g.stage < selected.stage && g.status !== 'Completed')
    : [];
  const acsIncomplete = Boolean(selected?.requiresHumanApproval && passedAcs < totalAcs);
  const needsOverride = Boolean(
    selected &&
      selected.status !== 'Completed' &&
      (incompletePrereqs.length > 0 || acsIncomplete)
  );
  const gateLocked = selected?.requiresHumanApproval && needsOverride && !confirmOverride;

  return (
    <div className="space-y-4">
      <div className="panel-surface rounded-2xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-white">
            Single-Agent Autonomous Staging Pipeline (7 Gates)
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Progresses one autonomous agent from mission charter to standalone deployable bundle. Gate #6 enforces prerequisite checks and explicit human sign-off before live release.
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <span className="text-xs font-mono text-sky-300 tabular-nums">
            {completedCount} / {gates.length} ({pct}%)
          </span>
          <button
            type="button"
            onClick={() => {
              setConfirmOverride(false);
              onResetGates();
            }}
            className="px-3 py-1.5 rounded-lg text-xs font-medium bg-[#0e1f44] border border-white/15 text-slate-200 hover:bg-white/10 inline-flex items-center gap-1.5"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset Gates
          </button>
        </div>
      </div>

      {/* Progress Bar */}
      <div className="panel-surface rounded-2xl p-5 space-y-4">
        <div className="h-2 rounded-full bg-white/[0.08] overflow-hidden">
          <div
            className="h-full rounded-full bg-gradient-to-r from-blue-500 via-sky-400 to-emerald-400 transition-all duration-500"
            style={{ width: `${pct}%` }}
          />
        </div>

        {/* Interactive 7-Gate Rail */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7 gap-2.5">
          {gates.map((gate) => {
            const isSelected = gate.stage === selectedStage;
            return (
              <button
                key={gate.stage}
                type="button"
                onClick={() => {
                  setSelectedStage(gate.stage);
                  setConfirmOverride(false);
                }}
                className={`text-left rounded-xl border p-3 transition-all flex flex-col justify-between gap-2 ${
                  STATUS_STYLES[gate.status]
                } ${isSelected ? 'ring-2 ring-sky-400/70' : ''}`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[11px] font-bold">Gate #{gate.stage}</span>
                  {gate.status === 'Completed' ? (
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-300" />
                  ) : gate.requiresHumanApproval ? (
                    <Lock className="w-3.5 h-3.5 text-amber-300" />
                  ) : (
                    <Clock className="w-3.5 h-3.5 opacity-70" />
                  )}
                </div>
                <div>
                  <p className="text-[11px] font-semibold text-white leading-snug">{gate.title}</p>
                  <p className="text-[10px] opacity-80 mt-1">{gate.status}</p>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Selected Gate Inspector */}
      {selected && (
        <section className="panel-surface rounded-2xl p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 text-xs">
                <span className="font-mono font-bold text-sky-300">Gate #{selected.stage}</span>
                <span className="text-slate-500">·</span>
                <span className="text-slate-300">{selected.phase}</span>
                {selected.requiresHumanApproval && (
                  <>
                    <span className="text-slate-500">·</span>
                    <span className="inline-flex items-center gap-1 text-amber-300 font-semibold">
                      <ShieldCheck className="w-3.5 h-3.5" /> Human Approval Required
                    </span>
                  </>
                )}
              </div>
              <h3 className="text-xl font-bold text-white mt-1">{selected.title}</h3>
              <p className="text-xs text-slate-300 mt-1.5 leading-relaxed max-w-2xl">
                {selected.summary}
              </p>
              {selected.approvedAt && (
                <p className="text-[11px] font-mono text-emerald-300 mt-2">
                  Signed off by {selected.approvedBy || 'Operator'} at {selected.approvedAt}
                </p>
              )}
            </div>

            {selected.status !== 'Completed' ? (
              <button
                type="button"
                disabled={Boolean(gateLocked || (!selected.requiresHumanApproval && incompletePrereqs.length > 0))}
                onClick={() => {
                  onAdvanceGate(selected.stage, { override: confirmOverride });
                  setConfirmOverride(false);
                }}
                className={`px-4 py-2 rounded-lg text-xs font-semibold shrink-0 inline-flex items-center gap-1.5 disabled:opacity-45 disabled:cursor-not-allowed ${
                  selected.requiresHumanApproval
                    ? 'bg-gradient-to-r from-amber-500 to-orange-500 text-slate-950 hover:brightness-110'
                    : 'bg-gradient-to-r from-emerald-500 to-teal-500 text-slate-950 hover:brightness-110'
                }`}
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                {selected.requiresHumanApproval ? 'Approve Release Gate #6' : `Complete Gate #${selected.stage}`}
              </button>
            ) : (
              <span className="px-3.5 py-2 rounded-lg bg-emerald-500/15 border border-emerald-400/35 text-xs font-semibold text-emerald-200 inline-flex items-center gap-1.5 shrink-0">
                <CheckCircle2 className="w-3.5 h-3.5" /> Completed
              </span>
            )}
          </div>

          {/* Prerequisite / Override Warning */}
          {selected.status !== 'Completed' && (incompletePrereqs.length > 0 || acsIncomplete) && (
            <div className="rounded-xl bg-amber-500/10 border border-amber-400/35 p-3.5 text-xs text-amber-100 space-y-2">
              <div className="flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  {incompletePrereqs.length > 0 && (
                    <p>
                      Prerequisite gate(s) not completed yet:{' '}
                      <strong className="font-mono">
                        {incompletePrereqs.map((g) => `#${g.stage}`).join(', ')}
                      </strong>
                    </p>
                  )}
                  {acsIncomplete && (
                    <p>
                      QA matrix has <strong className="tabular-nums">{passedAcs} / {totalAcs}</strong> passing acceptance criteria.
                    </p>
                  )}
                </div>
              </div>
              {selected.requiresHumanApproval && (
                <label className="flex items-center gap-2 pt-1 cursor-pointer select-none text-[11.5px] text-amber-200">
                  <input
                    type="checkbox"
                    checked={confirmOverride}
                    onChange={(e) => setConfirmOverride(e.target.checked)}
                    className="rounded border-amber-400/50 bg-[#07122a]"
                  />
                  <span>I acknowledge the open items and authorize an early human release override.</span>
                </label>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-3 border-t border-white/[0.08] text-xs">
            <div className="rounded-xl bg-[#07122a] border border-white/[0.07] p-4">
              <p className="text-[11px] font-semibold text-sky-300 mb-1">Inputs Required</p>
              <p className="text-slate-200">{selected.inputsRequired}</p>
            </div>
            <div className="rounded-xl bg-[#07122a] border border-white/[0.07] p-4">
              <p className="text-[11px] font-semibold text-emerald-300 mb-1">Expected Output Artifact</p>
              <p className="font-mono text-slate-200">{selected.expectedOutput}</p>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
