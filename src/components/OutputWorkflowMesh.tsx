import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  GitBranch,
  Lock,
  Network,
  Pause,
  Play,
  Send,
  UserCheck,
} from 'lucide-react';
import type { WorkflowGate } from '../data/openClawSpecData';
import { ELFABRIX_LOGO_SRC } from './OpenClawArt';
import { SPECIALIST_AVATARS } from './specialistAvatars';

interface OutputWorkflowMeshProps {
  gates: WorkflowGate[];
  onSelectArtifactByStage?: (stage: number) => void;
  onOpenIntakeEnhance?: () => void;
  onOpenGatesTab: () => void;
}

interface WorkflowNode {
  stage: number;
  label: string;
  agentId: string;
  roleTitle: string;
  artifact: string;
  x: number;
  y: number;
  color: string;
  kind: 'main' | 'specialist' | 'human';
}

// 2-row serpentine workflow layout inside 980 x 500 viewBox:
// Row 1 (left -> right): Stage 1 -> Stage 2 -> Stage 3 -> Stage 4 -> Stage 5
// Row 2 (right -> left): Stage 6 -> Stage 7 -> Stage 8 -> Stage 9 -> Stage 10
const WORKFLOW_NODES: WorkflowNode[] = [
  { stage: 1, label: 'Intake & Enhance', agentId: 'main-agent', roleTitle: 'Main Agent', artifact: 'accepted_spec.md', x: 100, y: 120, color: '#38bdf8', kind: 'main' },
  { stage: 2, label: 'Plan & AC Matrix', agentId: 'office-director', roleTitle: 'Office Director', artifact: '01_plan.md', x: 295, y: 120, color: '#38bdf8', kind: 'specialist' },
  { stage: 3, label: 'Research & APIs', agentId: 'office-researcher', roleTitle: 'Researcher', artifact: '02_research.md', x: 490, y: 120, color: '#22d3ee', kind: 'specialist' },
  { stage: 4, label: 'Design & Schema', agentId: 'office-architect', roleTitle: 'Architect', artifact: '03_design.md', x: 685, y: 120, color: '#a78bfa', kind: 'specialist' },
  { stage: 5, label: 'Build & Unit Tests', agentId: 'office-builder', roleTitle: 'Developer', artifact: '04_build_notes.md', x: 880, y: 120, color: '#34d399', kind: 'specialist' },

  { stage: 6, label: 'QA & AC1–AC8', agentId: 'office-assessor', roleTitle: 'Assessor', artifact: '05_verdict.json', x: 880, y: 368, color: '#fbbf24', kind: 'specialist' },
  { stage: 7, label: 'Handover & ZIP', agentId: 'office-publisher', roleTitle: 'Release Officer', artifact: '06_handover.md', x: 685, y: 368, color: '#fb7185', kind: 'specialist' },
  { stage: 8, label: 'Human Approval', agentId: 'human-gate', roleTitle: 'Authorized User', artifact: 'release_approval', x: 490, y: 368, color: '#f59e0b', kind: 'human' },
  { stage: 9, label: 'Deploy & Verify', agentId: 'office-deployer', roleTitle: 'Deployer', artifact: '07_deploy_manifest.json', x: 295, y: 368, color: '#fb923c', kind: 'specialist' },
  { stage: 10, label: 'Final Output', agentId: 'main-agent', roleTitle: 'Main Agent', artifact: 'final_output.zip', x: 100, y: 368, color: '#10b981', kind: 'main' },
];

interface WorkflowEdge {
  id: string;
  fromStage: number;
  toStage: number;
  path: string;
  color: string;
  label?: string;
}

const WORKFLOW_EDGES: WorkflowEdge[] = [
  // Endpoints tucked cleanly behind node cards (zero detached pixel gaps)
  { id: 's1-s2', fromStage: 1, toStage: 2, path: 'M 100 120 L 295 120', color: '#38bdf8' },
  { id: 's2-s3', fromStage: 2, toStage: 3, path: 'M 295 120 L 490 120', color: '#22d3ee' },
  { id: 's3-s4', fromStage: 3, toStage: 4, path: 'M 490 120 L 685 120', color: '#a78bfa' },
  { id: 's4-s5', fromStage: 4, toStage: 5, path: 'M 685 120 L 880 120', color: '#34d399' },
  // Serpentine connector down from Stage 5 to Stage 6
  { id: 's5-s6', fromStage: 5, toStage: 6, path: 'M 880 120 L 880 368', color: '#fbbf24' },
  // Row 2 right-to-left
  { id: 's6-s7', fromStage: 6, toStage: 7, path: 'M 880 368 L 685 368', color: '#fb7185' },
  { id: 's7-s8', fromStage: 7, toStage: 8, path: 'M 685 368 L 490 368', color: '#f59e0b' },
  { id: 's8-s9', fromStage: 8, toStage: 9, path: 'M 490 368 L 295 368', color: '#fb923c' },
  { id: 's9-s10', fromStage: 9, toStage: 10, path: 'M 295 368 L 100 368', color: '#10b981' },
  // Continuous supervisory feedback arc curving cleanly into Stage 2 (Office Director) center
  { id: 'hub-return', fromStage: 10, toStage: 2, path: 'M 100 368 C 100 222, 295 256, 295 120', color: '#38bdf8' },
];

const STATUS_BADGE: Record<WorkflowGate['status'], { text: string; stroke: string }> = {
  Completed: { text: '#6ee7b7', stroke: '#10b981' },
  'In Progress': { text: '#7dd3fc', stroke: '#38bdf8' },
  'Awaiting Approval': { text: '#fcd34d', stroke: '#f59e0b' },
  Pending: { text: '#94a3b8', stroke: 'rgba(148, 178, 232, 0.28)' },
};

export function OutputWorkflowMesh({
  gates,
  onSelectArtifactByStage,
  onOpenIntakeEnhance,
  onOpenGatesTab,
}: OutputWorkflowMeshProps) {
  const [selectedStage, setSelectedStage] = useState<number>(2);
  const [isPlaying, setIsPlaying] = useState(true);
  const [runningWave, setRunningWave] = useState(false);
  const waveTimerRef = useRef<number | null>(null);

  const gateByStage = useMemo(() => {
    const map = new Map<number, WorkflowGate>();
    gates.forEach((g) => map.set(g.stage, g));
    return map;
  }, [gates]);

  const selectedNode = useMemo(
    () => WORKFLOW_NODES.find((n) => n.stage === selectedStage) ?? WORKFLOW_NODES[0],
    [selectedStage]
  );
  const selectedGate = gateByStage.get(selectedStage);
  const selectedAvatar =
    selectedNode.kind === 'specialist' ? SPECIALIST_AVATARS[selectedNode.agentId] : null;

  const completedCount = gates.filter((g) => g.status === 'Completed').length;

  useEffect(() => {
    return () => {
      if (waveTimerRef.current !== null) {
        window.clearInterval(waveTimerRef.current);
      }
    };
  }, []);

  const handleSelectStage = (stage: number) => {
    setSelectedStage(stage);
    onSelectArtifactByStage?.(stage);
  };

  const handleRunWorkflowWave = () => {
    if (waveTimerRef.current !== null) {
      window.clearInterval(waveTimerRef.current);
    }
    setIsPlaying(true);
    setRunningWave(true);
    setSelectedStage(1);
    onSelectArtifactByStage?.(1);

    let step = 1;
    waveTimerRef.current = window.setInterval(() => {
      step += 1;
      if (step > 10) {
        if (waveTimerRef.current !== null) {
          window.clearInterval(waveTimerRef.current);
          waveTimerRef.current = null;
        }
        window.setTimeout(() => setRunningWave(false), 750);
        return;
      }
      setSelectedStage(step);
      onSelectArtifactByStage?.(step);
    }, 820);
  };

  return (
    <div className="panel-surface rounded-2xl p-4 sm:p-5 space-y-4">
      {/* Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <h3 className="text-sm sm:text-base font-semibold text-white flex items-center gap-2">
            <Network className="w-4 h-4 text-sky-400" />
            Agent &amp; Workflow Routing Mesh
          </h3>
          <p className="text-xs text-slate-400 mt-0.5">
            End-to-end 10-stage delivery pipeline across Main Agent, all seven 3D specialists, and Human Gate #8
            <span aria-hidden="true" className="mx-1.5 text-slate-600">·</span>
            <span className="tabular-nums text-emerald-300">{completedCount} / {gates.length} stages completed</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setIsPlaying((v) => !v)}
            className="px-3 py-1.5 rounded-lg text-xs font-medium bg-[#07122a] border border-white/15 text-slate-200 hover:border-sky-400/50 inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
          >
            {isPlaying ? <Pause className="w-3.5 h-3.5 text-sky-300" /> : <Play className="w-3.5 h-3.5 text-emerald-300" />}
            {isPlaying ? 'Pause' : 'Play'}
          </button>
          <button
            type="button"
            onClick={handleRunWorkflowWave}
            disabled={runningWave}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-all ${
              runningWave
                ? 'bg-sky-500/30 border border-sky-400/50 text-sky-100 cursor-wait'
                : 'bg-gradient-to-r from-blue-600 to-sky-500 text-white hover:brightness-110'
            }`}
          >
            <Send className="w-3.5 h-3.5" />
            {runningWave ? `Tracing Stage ${selectedStage}/10` : 'Trace Workflow'}
          </button>
        </div>
      </div>

      {/* Mesh + Active Stage Details */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-stretch">
        <div
          className="xl:col-span-9 rounded-xl overflow-hidden border border-white/[0.08] bg-[#061026]/95 mesh-grid-bg"
          style={
            {
              '--mesh-speed': '1.35s',
              '--mesh-return-speed': '2.4s',
            } as React.CSSProperties
          }
        >
          <svg
            viewBox="0 0 980 486"
            className="w-full h-auto block select-none"
            role="img"
            aria-label="Ten-stage end-to-end OpenClaw agent and workflow routing mesh with animated connections"
          >
            <defs>
              <filter id="wf-glow" x="-60%" y="-60%" width="220%" height="220%">
                <feGaussianBlur stdDeviation="4.5" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>

              {WORKFLOW_NODES.map((n) => (
                <clipPath key={`wf-clip-${n.stage}`} id={`wf-clip-${n.stage}`}>
                  <rect x={n.x - 62} y={n.y - 80} width="124" height="160" rx="13" />
                </clipPath>
              ))}
            </defs>

            {/* Row direction subtle captions */}
            <text x="490" y="22" textAnchor="middle" fill="rgba(148, 178, 232, 0.55)" fontSize="10" fontFamily="JetBrains Mono, monospace">
              stages 1 → 5 · intake, planning, research, design &amp; build
            </text>
            <text x="520" y="472" textAnchor="middle" fill="rgba(148, 178, 232, 0.55)" fontSize="10" fontFamily="JetBrains Mono, monospace">
              stages 6 → 10 · qa verdict, handover, human gate, deploy &amp; verified output
            </text>

            {/* Continuous base rails */}
            {WORKFLOW_EDGES.map((edge) => {
              const isFeedback = edge.id === 'hub-return';
              const active =
                edge.fromStage === selectedStage ||
                edge.toStage === selectedStage;
              return (
                <path
                  key={`wf-rail-${edge.id}`}
                  d={edge.path}
                  fill="none"
                  stroke={edge.color}
                  strokeOpacity={isFeedback ? 0.28 : active ? 0.56 : 0.32}
                  strokeWidth={isFeedback ? 2.2 : active ? 3.8 : 2.6}
                  strokeLinecap="round"
                />
              );
            })}

            {/* Continuous animated flowing dashes */}
            {WORKFLOW_EDGES.map((edge) => {
              const isFeedback = edge.id === 'hub-return';
              const active =
                edge.fromStage === selectedStage ||
                edge.toStage === selectedStage;
              return (
                <path
                  key={`wf-dash-${edge.id}`}
                  d={edge.path}
                  fill="none"
                  stroke={edge.color}
                  strokeWidth={isFeedback ? 2.0 : active ? 2.8 : 2.0}
                  strokeOpacity={isFeedback ? 0.72 : active ? 0.98 : 0.68}
                  strokeLinecap="round"
                  filter={active || isFeedback ? 'url(#wf-glow)' : undefined}
                  className={`${isFeedback ? 'mesh-flow-dash-reverse' : 'mesh-flow-dash'} ${
                    !isPlaying ? 'mesh-flow-paused' : ''
                  }`}
                />
              );
            })}

            {/* Travelling glowing data packets */}
            {isPlaying &&
              WORKFLOW_EDGES.map((edge, idx) => {
                const isFeedback = edge.id === 'hub-return';
                const dur = isFeedback ? '3.4s' : '1.9s';
                return (
                  <g key={`wf-pkt-${edge.id}`}>
                    <circle r={isFeedback ? 3 : 4.2} fill={edge.color} filter="url(#wf-glow)">
                      <animateMotion
                        dur={dur}
                        repeatCount="indefinite"
                        begin={`${(idx * 0.28).toFixed(2)}s`}
                        path={edge.path}
                      />
                    </circle>
                    <circle r={isFeedback ? 1.3 : 1.9} fill="#ffffff">
                      <animateMotion
                        dur={dur}
                        repeatCount="indefinite"
                        begin={`${(idx * 0.28).toFixed(2)}s`}
                        path={edge.path}
                      />
                    </circle>
                  </g>
                );
              })}

            {/* Workflow Nodes (All 7 Pixar 3D Specialists + Main Agent + Human Gate) */}
            {WORKFLOW_NODES.map((node) => {
              const gate = gateByStage.get(node.stage);
              const status = gate?.status ?? 'Pending';
              const badge = STATUS_BADGE[status];
              const isSelected = node.stage === selectedStage;
              const isWaveHit = runningWave && node.stage === selectedStage;
              const avatar = node.kind === 'specialist' ? SPECIALIST_AVATARS[node.agentId] : null;
              const rx = node.x - 62;
              const ry = node.y - 80;

              return (
                <g
                  key={node.stage}
                  onClick={() => handleSelectStage(node.stage)}
                  className="cursor-pointer mesh-char-wrap"
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') handleSelectStage(node.stage);
                  }}
                >
                  {/* Pedestal glow for selected/active node */}
                  {(isSelected || status === 'Completed') && (
                    <ellipse
                      cx={node.x}
                      cy={ry + 161}
                      rx="48"
                      ry="7"
                      fill={isSelected ? node.color : badge.stroke}
                      opacity={isSelected ? 0.55 : 0.22}
                      filter="url(#wf-glow)"
                      className={`mesh-pedestal-pulse ${!isPlaying ? 'mesh-flow-paused' : ''}`}
                    />
                  )}

                  {/* Card Frame */}
                  <rect
                    x={rx}
                    y={ry}
                    width="124"
                    height="160"
                    rx="13"
                    fill="#07122a"
                    stroke={isSelected ? node.color : badge.stroke}
                    strokeWidth={isSelected ? '2.4' : '1.4'}
                    filter={isSelected ? 'url(#wf-glow)' : undefined}
                  />

                  {/* Visual Body */}
                  <g clipPath={`url(#wf-clip-${node.stage})`}>
                    {avatar && (
                      <image
                        href={avatar.img}
                        x={rx}
                        y={ry + 6}
                        width="124"
                        height="114"
                        preserveAspectRatio="xMidYMid meet"
                        className={`mesh-char-img ${
                          isWaveHit
                            ? 'mesh-char-dispatch'
                            : isPlaying
                            ? 'mesh-char-idle'
                            : ''
                        }`}
                        style={
                          {
                            '--char-dur': avatar.charDur,
                            '--char-delay': avatar.charDelay,
                          } as React.CSSProperties
                        }
                      />
                    )}

                    {node.kind === 'main' && (
                      <g>
                        <rect x={rx} y={ry} width="124" height="114" fill="rgba(10, 28, 66, 0.7)" />
                        <image
                          href={ELFABRIX_LOGO_SRC}
                          x={node.x - 34}
                          y={ry + 24}
                          width="68"
                          height="68"
                          preserveAspectRatio="xMidYMid meet"
                          className={`mesh-char-img ${isWaveHit ? 'mesh-char-dispatch' : ''}`}
                        />
                      </g>
                    )}

                    {node.kind === 'human' && (
                      <g>
                        <rect x={rx} y={ry} width="124" height="114" fill="rgba(48, 30, 8, 0.55)" />
                        <circle
                          cx={node.x}
                          cy={ry + 58}
                          r="28"
                          fill="rgba(245, 158, 11, 0.16)"
                          stroke="rgba(251, 191, 36, 0.65)"
                          strokeWidth="1.5"
                        />
                        <text
                          x={node.x}
                          y={ry + 63}
                          textAnchor="middle"
                          fill="#fcd34d"
                          fontSize="12"
                          fontWeight="700"
                          fontFamily="JetBrains Mono, monospace"
                        >
                          GATE #8
                        </text>
                      </g>
                    )}

                    {/* Bottom label scrim */}
                    <rect x={rx} y={ry + 114} width="124" height="46" fill="rgba(5, 13, 33, 0.88)" />
                  </g>

                  {/* Top stage badge */}
                  <rect
                    x={rx + 8}
                    y={ry + 8}
                    width="32"
                    height="16"
                    rx="4"
                    fill="rgba(5, 13, 33, 0.88)"
                    stroke={node.color}
                    strokeWidth="0.9"
                  />
                  <text
                    x={rx + 24}
                    y={ry + 19.5}
                    textAnchor="middle"
                    fill={node.color}
                    fontSize="9"
                    fontWeight="700"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    S{node.stage}
                  </text>

                  {/* Status dot top right */}
                  <circle
                    cx={rx + 110}
                    cy={ry + 16}
                    r="4"
                    fill={badge.stroke}
                  />

                  {/* Labels */}
                  <text
                    x={node.x}
                    y={ry + 132}
                    textAnchor="middle"
                    fill="#ffffff"
                    fontSize="10.8"
                    fontWeight="600"
                    fontFamily="Plus Jakarta Sans, sans-serif"
                  >
                    {node.label}
                  </text>
                  <text
                    x={node.x}
                    y={ry + 148}
                    textAnchor="middle"
                    fill={badge.text}
                    fontSize="8.8"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {node.roleTitle}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        {/* Selected Stage Spotlight */}
        <div
          key={selectedStage}
          className="xl:col-span-3 rounded-xl bg-[#07122a]/90 border border-white/10 p-4 flex flex-col justify-between gap-3 mesh-inspector-in"
        >
          <div className="space-y-3">
            <div>
              <p className="text-[11px] font-medium text-sky-300">
                Stage {selectedNode.stage} of 10
              </p>
              <h4 className="text-sm font-semibold text-white mt-0.5 flex items-center gap-1.5">
                <GitBranch className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                {selectedNode.label}
              </h4>
              <p className="text-[11px] text-slate-400 mt-0.5">
                {selectedNode.roleTitle}
                <span aria-hidden="true" className="mx-1.5 text-slate-600">·</span>
                <span className="font-mono text-slate-300">{selectedNode.agentId}</span>
              </p>
            </div>

            {selectedAvatar && (
              <div
                className="rounded-lg overflow-hidden border bg-[#060f24] flex items-center justify-center p-1.5"
                style={{ borderColor: `${selectedAvatar.color}48` }}
              >
                <img
                  src={selectedAvatar.img}
                  alt={selectedAvatar.alt}
                  referrerPolicy="no-referrer"
                  className={`w-full max-w-[156px] aspect-[3/4] object-contain ${
                    isPlaying ? 'mesh-inspector-char' : ''
                  }`}
                />
              </div>
            )}

            {selectedNode.kind === 'main' && (
              <div className="rounded-lg border border-sky-400/30 bg-[#060f24] flex flex-col items-center justify-center py-6 gap-2">
                <img
                  src={ELFABRIX_LOGO_SRC}
                  alt="OpenClaw Main Agent emblem"
                  referrerPolicy="no-referrer"
                  className="w-16 h-16 object-contain logo-wing-img"
                />
                <span className="text-[11px] text-sky-200 font-medium">OpenClaw Orchestrator</span>
              </div>
            )}

            {selectedNode.kind === 'human' && (
              <div className="rounded-lg border border-amber-400/35 bg-amber-500/[0.08] flex flex-col items-center justify-center py-6 gap-2 text-center px-3">
                <UserCheck className="w-8 h-8 text-amber-300" />
                <span className="text-xs font-semibold text-amber-200">Mandatory Human Approval</span>
                <span className="text-[11px] text-amber-100/80">
                  Required before ZIP release or real external sends.
                </span>
              </div>
            )}

            <div className="space-y-1.5 text-[11.5px] pt-2 border-t border-white/[0.08]">
              <p className="text-slate-400 flex items-center justify-between gap-2">
                <span>Status</span>
                <span
                  className="font-semibold inline-flex items-center gap-1"
                  style={{ color: STATUS_BADGE[selectedGate?.status ?? 'Pending'].text }}
                >
                  {selectedGate?.status === 'Completed' && <CheckCircle2 className="w-3 h-3" />}
                  {selectedGate?.status === 'Awaiting Approval' && <Lock className="w-3 h-3" />}
                  {selectedGate?.status ?? 'Pending'}
                </span>
              </p>
              <p className="text-slate-400 flex items-center justify-between gap-2">
                <span>Output</span>
                <span className="font-mono text-[10.5px] text-sky-200 truncate">
                  {selectedNode.artifact}
                </span>
              </p>
              {selectedGate && (
                <p className="text-slate-300 text-[11px] leading-relaxed pt-1">
                  {selectedGate.summary}
                </p>
              )}
            </div>
          </div>

          <div className="space-y-2">
            {selectedStage === 1 && onOpenIntakeEnhance && (
              <button
                type="button"
                onClick={onOpenIntakeEnhance}
                className="w-full px-3 py-2 rounded-lg text-xs font-semibold bg-gradient-to-r from-blue-600 to-sky-500 text-white hover:brightness-110 inline-flex items-center justify-center gap-1.5 transition-all"
              >
                Open Intake &amp; Enhance
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={onOpenGatesTab}
              className="w-full px-3 py-2 rounded-lg text-xs font-semibold bg-[#0d1f45] border border-sky-400/35 text-sky-200 hover:bg-[#132d63] inline-flex items-center justify-center gap-1.5 transition-colors"
            >
              Manage Live Staging
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
