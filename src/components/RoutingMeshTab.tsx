import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  GitBranch,
  Lock,
  Network,
  Pause,
  Play,
  Route,
  Send,
  ShieldCheck,
  Zap,
} from 'lucide-react';
import { OPENCLAW_SPECIALISTS, type OpenClawSpecialist } from '../data/openClawSpecData';
import type { ModelRoute } from '../types';

interface RoutingMeshTabProps {
  routes: ModelRoute[];
  onUpdateRouteModel: (id: string, model: string) => void;
  onToggleFallback: (id: string) => void;
  onInspectSpecialist?: (specialist: OpenClawSpecialist) => void;
}

interface MeshEdge {
  id: string;
  from: string;
  to: string;
  channel: string;
  artifact: string;
  policy: string;
  color: string;
  glow: string;
  path: string;
  returnPath: string;
  durationSec: number;
  requiresApproval?: boolean;
}

type FlowSpeed = 'calm' | 'live' | 'burst';

const SPEED_CONFIG: Record<FlowSpeed, { label: string; dash: string; returnDash: string; packetScale: number }> = {
  calm: { label: 'Calm', dash: '2.6s', returnDash: '3.8s', packetScale: 1.55 },
  live: { label: 'Live', dash: '1.4s', returnDash: '2.2s', packetScale: 1 },
  burst: { label: 'Burst', dash: '0.7s', returnDash: '1.15s', packetScale: 0.56 },
};

const MESH_EDGES: MeshEdge[] = [
  {
    id: 'main-director',
    from: 'main-agent',
    to: 'office-director',
    channel: 'Accepted Spec Handoff',
    artifact: 'accepted_instructions.md',
    policy: 'Central intake → planning hub',
    color: '#38bdf8',
    glow: 'rgba(56, 189, 248, 0.72)',
    path: 'M 480 96 C 480 128, 480 142, 480 174',
    returnPath: 'M 498 174 C 498 142, 498 128, 498 96',
    durationSec: 2.1,
  },
  {
    id: 'director-researcher',
    from: 'office-director',
    to: 'office-researcher',
    channel: 'sessions_spawn / sessions_send',
    artifact: '02_research.md, 02_integrations.json',
    policy: 'Read-only web & context7 MCP',
    color: '#22d3ee',
    glow: 'rgba(34, 211, 238, 0.72)',
    path: 'M 412 246 C 340 296, 152 280, 108 356',
    returnPath: 'M 122 356 C 170 292, 354 306, 424 246',
    durationSec: 2.7,
  },
  {
    id: 'director-architect',
    from: 'office-director',
    to: 'office-architect',
    channel: 'sessions_spawn / sessions_send',
    artifact: '03_design.md',
    policy: 'No exec · Mermaid & contracts',
    color: '#a78bfa',
    glow: 'rgba(167, 139, 250, 0.72)',
    path: 'M 442 250 C 392 300, 318 302, 294 356',
    returnPath: 'M 308 356 C 330 310, 404 308, 452 250',
    durationSec: 2.35,
  },
  {
    id: 'director-builder',
    from: 'office-director',
    to: 'office-builder',
    channel: 'sessions_spawn / sessions_send',
    artifact: 'workspace/product/, 04_build_notes.md',
    policy: 'Sandboxed exec · mock API tests',
    color: '#34d399',
    glow: 'rgba(52, 211, 153, 0.72)',
    path: 'M 480 254 C 480 292, 480 318, 480 356',
    returnPath: 'M 492 356 C 492 318, 492 292, 492 254',
    durationSec: 2.0,
  },
  {
    id: 'director-assessor',
    from: 'office-director',
    to: 'office-assessor',
    channel: 'sessions_spawn / sessions_send',
    artifact: '05_assessment.md, 05_verdict.json',
    policy: 'Independent QA · AC1–AC8 evidence',
    color: '#fbbf24',
    glow: 'rgba(251, 191, 36, 0.72)',
    path: 'M 518 250 C 568 300, 642 302, 666 356',
    returnPath: 'M 652 356 C 630 310, 556 308, 508 250',
    durationSec: 2.45,
  },
  {
    id: 'director-publisher',
    from: 'office-director',
    to: 'office-publisher',
    channel: 'sessions_spawn / sessions_send',
    artifact: '06_handover.md, ZIP package',
    policy: 'No message tool · human gate #8',
    color: '#fb7185',
    glow: 'rgba(251, 113, 133, 0.72)',
    path: 'M 548 246 C 620 296, 808 280, 852 356',
    returnPath: 'M 838 356 C 790 292, 606 306, 536 246',
    durationSec: 2.85,
    requiresApproval: true,
  },
];

// Node anchor coordinates inside 960 x 470 viewBox
const WORKER_POSITIONS: Record<string, { x: number; y: number; color: string; short: string }> = {
  'office-researcher': { x: 108, y: 400, color: '#22d3ee', short: 'Researcher' },
  'office-architect': { x: 294, y: 400, color: '#a78bfa', short: 'Architect' },
  'office-builder': { x: 480, y: 400, color: '#34d399', short: 'Developer' },
  'office-assessor': { x: 666, y: 400, color: '#fbbf24', short: 'Assessor' },
  'office-publisher': { x: 852, y: 400, color: '#fb7185', short: 'Release Officer' },
};

const DENIED_P2P_PATHS = [
  { id: 'p2p-1', path: 'M 192 400 L 210 400', mx: 201, my: 400 },
  { id: 'p2p-2', path: 'M 378 400 L 396 400', mx: 387, my: 400 },
  { id: 'p2p-3', path: 'M 564 400 L 582 400', mx: 573, my: 400 },
  { id: 'p2p-4', path: 'M 750 400 L 768 400', mx: 759, my: 400 },
];

const DISPATCH_SEQUENCE = [
  'main-agent',
  'office-director',
  'office-researcher',
  'office-architect',
  'office-builder',
  'office-assessor',
  'office-publisher',
];

const BASE_MODEL_CHOICES = [
  'Gemini 2.5 Pro',
  'Gemini 2.5 Flash',
  'Claude 3.7 Sonnet',
  'GPT-4.1',
  'DeepSeek R1',
  'Llama 3.3 70B',
];

export function RoutingMeshTab({
  routes,
  onUpdateRouteModel,
  onToggleFallback,
  onInspectSpecialist,
}: RoutingMeshTabProps) {
  const [selectedNodeId, setSelectedNodeId] = useState<string>('office-director');
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);
  const [showBlockedLinks, setShowBlockedLinks] = useState(true);
  const [showReturnPaths, setShowReturnPaths] = useState(true);
  const [isPlaying, setIsPlaying] = useState(true);
  const [flowSpeed, setFlowSpeed] = useState<FlowSpeed>('live');
  const [dispatching, setDispatching] = useState(false);
  const [dispatchStepIndex, setDispatchStepIndex] = useState<number>(-1);
  const dispatchTimerRef = useRef<number | null>(null);

  const workers = useMemo(
    () => OPENCLAW_SPECIALISTS.filter((s) => s.agentId !== 'office-director'),
    []
  );

  const focusNodeId = hoveredNodeId ?? (dispatching && dispatchStepIndex >= 0 ? DISPATCH_SEQUENCE[dispatchStepIndex] : selectedNodeId);

  const activeEdge = useMemo(
    () =>
      MESH_EDGES.find((e) => e.to === selectedNodeId) ??
      MESH_EDGES.find((e) => e.from === selectedNodeId) ??
      MESH_EDGES[0],
    [selectedNodeId]
  );

  const activeSpecialist = useMemo(
    () => OPENCLAW_SPECIALISTS.find((s) => s.agentId === selectedNodeId) ?? null,
    [selectedNodeId]
  );

  const modelChoices = useMemo(() => {
    const set = new Set(BASE_MODEL_CHOICES);
    routes.forEach((rt) => {
      if (rt.primaryModel) set.add(rt.primaryModel);
    });
    return Array.from(set);
  }, [routes]);

  const fallbackEnabledCount = routes.filter((r) => r.autoFallback).length;
  const speedCfg = SPEED_CONFIG[flowSpeed];

  // Clean up dispatch timer on unmount
  useEffect(() => {
    return () => {
      if (dispatchTimerRef.current !== null) {
        window.clearInterval(dispatchTimerRef.current);
      }
    };
  }, []);

  const triggerDispatchSimulation = () => {
    if (dispatchTimerRef.current !== null) {
      window.clearInterval(dispatchTimerRef.current);
    }
    setIsPlaying(true);
    setDispatching(true);
    setDispatchStepIndex(0);
    setSelectedNodeId(DISPATCH_SEQUENCE[0]);

    let step = 0;
    dispatchTimerRef.current = window.setInterval(() => {
      step += 1;
      if (step >= DISPATCH_SEQUENCE.length) {
        if (dispatchTimerRef.current !== null) {
          window.clearInterval(dispatchTimerRef.current);
          dispatchTimerRef.current = null;
        }
        window.setTimeout(() => {
          setDispatching(false);
          setDispatchStepIndex(-1);
        }, 900);
        return;
      }
      setDispatchStepIndex(step);
      setSelectedNodeId(DISPATCH_SEQUENCE[step]);
    }, 950);
  };

  const isEdgeHighlighted = (edge: MeshEdge) => {
    if (focusNodeId === 'office-director') return true;
    return edge.from === focusNodeId || edge.to === focusNodeId;
  };

  return (
    <div className="space-y-4">
      {/* Header & Motion Controls */}
      <div className="panel-surface rounded-2xl p-5 flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-white flex items-center gap-2">
            <Network className="w-4 h-4 text-sky-400" />
            Routing Mesh
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Animated delegation topology anchored on <span className="font-mono text-sky-300">office-director</span>
            <span aria-hidden="true" className="mx-1.5 text-slate-600">·</span>
            <span className="tabular-nums text-slate-300">{fallbackEnabledCount} / {routes.length} auto-fallbacks active</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {/* Speed segmented control */}
          <div className="flex items-center gap-0.5 p-1 rounded-lg bg-[#07122a] border border-white/10">
            {(['calm', 'live', 'burst'] as FlowSpeed[]).map((spd) => (
              <button
                key={spd}
                type="button"
                onClick={() => setFlowSpeed(spd)}
                className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap ${
                  flowSpeed === spd
                    ? 'bg-sky-500/25 text-sky-200'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {SPEED_CONFIG[spd].label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setIsPlaying((p) => !p)}
            className="px-3 py-1.5 rounded-lg text-xs font-medium bg-[#07122a] border border-white/15 text-slate-200 hover:border-sky-400/50 inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
          >
            {isPlaying ? <Pause className="w-3.5 h-3.5 text-sky-300" /> : <Play className="w-3.5 h-3.5 text-emerald-300" />}
            {isPlaying ? 'Pause Flow' : 'Resume Flow'}
          </button>

          <button
            type="button"
            onClick={() => setShowReturnPaths((v) => !v)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap ${
              showReturnPaths
                ? 'bg-emerald-500/15 border-emerald-400/35 text-emerald-200'
                : 'bg-[#07122a] border-white/15 text-slate-300 hover:text-white'
            }`}
          >
            Return Signals
          </button>

          <button
            type="button"
            onClick={() => setShowBlockedLinks((v) => !v)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap ${
              showBlockedLinks
                ? 'bg-rose-500/15 border-rose-400/35 text-rose-200'
                : 'bg-[#07122a] border-white/15 text-slate-300 hover:text-white'
            }`}
          >
            Denied P2P
          </button>

          <button
            type="button"
            onClick={triggerDispatchSimulation}
            disabled={dispatching}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-all ${
              dispatching
                ? 'bg-sky-500/30 border border-sky-400/50 text-sky-100 cursor-wait'
                : 'bg-gradient-to-r from-blue-600 to-sky-500 text-white hover:brightness-110'
            }`}
          >
            <Send className="w-3.5 h-3.5" />
            {dispatching ? `Dispatching ${dispatchStepIndex + 1}/7` : 'Simulate Dispatch'}
          </button>
        </div>
      </div>

      {/* Interactive SVG Animated Mesh + Inspector */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-stretch">
        <div className="xl:col-span-8 panel-surface rounded-2xl p-4 sm:p-5 flex flex-col justify-between gap-3">
          {/* Canvas frame */}
          <div
            className="relative rounded-xl overflow-hidden border border-white/[0.08] bg-[#061026]/90 mesh-grid-bg"
            style={
              {
                '--mesh-speed': speedCfg.dash,
                '--mesh-return-speed': speedCfg.returnDash,
              } as React.CSSProperties
            }
          >
            <svg
              viewBox="0 0 960 470"
              className="w-full h-auto block select-none"
              role="img"
              aria-label="Animated OpenClaw Routing Mesh showing Main Agent, Office Director hub, and five specialist workers with live packet flows"
            >
              <defs>
                <filter id="mesh-glow-soft" x="-60%" y="-60%" width="220%" height="220%">
                  <feGaussianBlur stdDeviation="4" result="blur" />
                  <feMerge>
                    <feMergeNode in="blur" />
                    <feMergeNode in="SourceGraphic" />
                  </feMerge>
                </filter>

                <filter id="mesh-glow-strong" x="-80%" y="-80%" width="260%" height="260%">
                  <feGaussianBlur stdDeviation="7" result="blur" />
                  <feMerge>
                    <feMergeNode in="blur" />
                    <feMergeNode in="SourceGraphic" />
                  </feMerge>
                </filter>

                <radialGradient id="hub-radial" cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor="rgba(56, 189, 248, 0.32)" />
                  <stop offset="55%" stopColor="rgba(56, 189, 248, 0.08)" />
                  <stop offset="100%" stopColor="rgba(56, 189, 248, 0)" />
                </radialGradient>

                {MESH_EDGES.map((edge) => (
                  <linearGradient
                    key={`grad-${edge.id}`}
                    id={`grad-${edge.id}`}
                    x1="0%"
                    y1="0%"
                    x2="0%"
                    y2="100%"
                  >
                    <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.9" />
                    <stop offset="100%" stopColor={edge.color} stopOpacity="1" />
                  </linearGradient>
                ))}
              </defs>

              {/* Soft ambient aura behind Office Director Hub */}
              <circle
                cx="480"
                cy="212"
                r="118"
                fill="url(#hub-radial)"
                className={`mesh-hub-ring ${!isPlaying ? 'mesh-flow-paused' : ''}`}
              />
              <circle
                cx="480"
                cy="212"
                r="86"
                fill="none"
                stroke="rgba(56, 189, 248, 0.2)"
                strokeWidth="1"
                strokeDasharray="6 14"
                className={`mesh-hub-orbit ${!isPlaying ? 'mesh-flow-paused' : ''}`}
              />

              {/* Layer 1: Base rails */}
              {MESH_EDGES.map((edge) => {
                const highlighted = isEdgeHighlighted(edge);
                return (
                  <path
                    key={`rail-${edge.id}`}
                    d={edge.path}
                    fill="none"
                    stroke={highlighted ? edge.color : 'rgba(148, 178, 232, 0.22)'}
                    strokeOpacity={highlighted ? 0.34 : 0.22}
                    strokeWidth={highlighted ? 3.5 : 1.75}
                    className="transition-all duration-200"
                  />
                );
              })}

              {/* Layer 2: Animated forward flow dashes */}
              {MESH_EDGES.map((edge) => {
                const highlighted = isEdgeHighlighted(edge);
                return (
                  <path
                    key={`dash-${edge.id}`}
                    d={edge.path}
                    fill="none"
                    stroke={`url(#grad-${edge.id})`}
                    strokeWidth={highlighted ? 2.4 : 1.25}
                    strokeOpacity={highlighted ? 0.95 : 0.3}
                    strokeLinecap="round"
                    className={`mesh-flow-dash ${!isPlaying ? 'mesh-flow-paused' : ''}`}
                    style={{ transition: 'stroke-opacity 200ms ease, stroke-width 200ms ease' }}
                  />
                );
              })}

              {/* Layer 3: Return evidence / verdict dashed paths */}
              {showReturnPaths &&
                MESH_EDGES.map((edge) => {
                  const highlighted = isEdgeHighlighted(edge);
                  return (
                    <path
                      key={`ret-${edge.id}`}
                      d={edge.returnPath}
                      fill="none"
                      stroke={edge.color}
                      strokeWidth={highlighted ? 1.3 : 0.85}
                      strokeOpacity={highlighted ? 0.48 : 0.16}
                      strokeLinecap="round"
                      className={`mesh-flow-dash-reverse ${!isPlaying ? 'mesh-flow-paused' : ''}`}
                    />
                  );
                })}

              {/* Layer 4: Travelling glowing packets */}
              {isPlaying &&
                MESH_EDGES.map((edge, idx) => {
                  const highlighted = isEdgeHighlighted(edge);
                  const dur = `${(edge.durationSec * speedCfg.packetScale).toFixed(2)}s`;
                  const returnDur = `${(edge.durationSec * 1.25 * speedCfg.packetScale).toFixed(2)}s`;
                  const packetOpacity = highlighted ? 1 : 0.32;
                  return (
                    <g key={`pkt-${edge.id}`} opacity={packetOpacity}>
                      {/* Primary forward packet */}
                      <circle r={highlighted ? 5 : 3.2} fill={edge.color} filter="url(#mesh-glow-strong)">
                        <animateMotion
                          dur={dur}
                          repeatCount="indefinite"
                          begin={`${(idx * 0.35).toFixed(2)}s`}
                          path={edge.path}
                          rotate="auto"
                        />
                      </circle>
                      <circle r={highlighted ? 2.2 : 1.4} fill="#ffffff">
                        <animateMotion
                          dur={dur}
                          repeatCount="indefinite"
                          begin={`${(idx * 0.35).toFixed(2)}s`}
                          path={edge.path}
                          rotate="auto"
                        />
                      </circle>

                      {/* Return evidence packet */}
                      {showReturnPaths && (
                        <circle
                          r={highlighted ? 2.8 : 1.8}
                          fill="#e2e8f0"
                          opacity={highlighted ? 0.88 : 0.35}
                          filter="url(#mesh-glow-soft)"
                        >
                          <animateMotion
                            dur={returnDur}
                            repeatCount="indefinite"
                            begin={`${(idx * 0.55 + 0.4).toFixed(2)}s`}
                            path={edge.returnPath}
                          />
                        </circle>
                      )}
                    </g>
                  );
                })}

              {/* Layer 5: Denied direct P2P links */}
              {showBlockedLinks &&
                DENIED_P2P_PATHS.map((seg) => (
                  <g key={seg.id}>
                    <path
                      d={seg.path}
                      fill="none"
                      stroke="rgba(251, 113, 133, 0.55)"
                      strokeWidth="1.5"
                      className={`mesh-flow-denied ${!isPlaying ? 'mesh-flow-paused' : ''}`}
                    />
                    <circle
                      cx={seg.mx}
                      cy={seg.my}
                      r="8"
                      fill="#1b0e1e"
                      stroke="rgba(251, 113, 133, 0.72)"
                      strokeWidth="1.2"
                    />
                    <line
                      x1={seg.mx - 3}
                      y1={seg.my - 3}
                      x2={seg.mx + 3}
                      y2={seg.my + 3}
                      stroke="#fda4af"
                      strokeWidth="1.5"
                      strokeLinecap="round"
                    />
                    <line
                      x1={seg.mx + 3}
                      y1={seg.my - 3}
                      x2={seg.mx - 3}
                      y2={seg.my + 3}
                      stroke="#fda4af"
                      strokeWidth="1.5"
                      strokeLinecap="round"
                    />
                  </g>
                ))}

              {/* Connector label pill */}
              <g transform="translate(480, 134)">
                <rect
                  x="-76"
                  y="-11"
                  width="152"
                  height="22"
                  rx="6"
                  fill="#071530"
                  stroke="rgba(56, 189, 248, 0.35)"
                  strokeWidth="1"
                />
                <text
                  textAnchor="middle"
                  dominantBaseline="central"
                  fill="#7dd3fc"
                  fontSize="10"
                  fontFamily="JetBrains Mono, monospace"
                >
                  accepted requirements
                </text>
              </g>

              {/* Node: Main Agent (Tier 1) */}
              <g
                transform="translate(330, 26)"
                onClick={() => setSelectedNodeId('main-agent')}
                onMouseEnter={() => setHoveredNodeId('main-agent')}
                onMouseLeave={() => setHoveredNodeId(null)}
                className="cursor-pointer"
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') setSelectedNodeId('main-agent');
                }}
              >
                <rect
                  width="300"
                  height="70"
                  rx="14"
                  fill={selectedNodeId === 'main-agent' ? 'rgba(14, 42, 86, 0.96)' : 'rgba(9, 22, 50, 0.94)'}
                  stroke={selectedNodeId === 'main-agent' || hoveredNodeId === 'main-agent' ? '#38bdf8' : 'rgba(148, 178, 232, 0.32)'}
                  strokeWidth={selectedNodeId === 'main-agent' ? '2' : '1.2'}
                  filter={selectedNodeId === 'main-agent' ? 'url(#mesh-glow-soft)' : undefined}
                />
                <text x="150" y="29" textAnchor="middle" fill="#ffffff" fontSize="13.5" fontWeight="600" fontFamily="Plus Jakarta Sans, sans-serif">
                  Main Agent (Central UI)
                </text>
                <text x="150" y="49" textAnchor="middle" fill="#93c5fd" fontSize="10.5" fontFamily="JetBrains Mono, monospace">
                  intake · enhance · final report
                </text>
              </g>

              {/* Node: Office Director Hub (Tier 2) */}
              <g
                transform="translate(320, 174)"
                onClick={() => setSelectedNodeId('office-director')}
                onMouseEnter={() => setHoveredNodeId('office-director')}
                onMouseLeave={() => setHoveredNodeId(null)}
                className="cursor-pointer"
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') setSelectedNodeId('office-director');
                }}
              >
                <rect
                  width="320"
                  height="80"
                  rx="16"
                  fill={selectedNodeId === 'office-director' ? 'rgba(14, 52, 108, 0.96)' : 'rgba(10, 34, 74, 0.95)'}
                  stroke={selectedNodeId === 'office-director' || hoveredNodeId === 'office-director' ? '#38bdf8' : 'rgba(56, 189, 248, 0.52)'}
                  strokeWidth={selectedNodeId === 'office-director' ? '2.2' : '1.4'}
                  filter={selectedNodeId === 'office-director' ? 'url(#mesh-glow-strong)' : 'url(#mesh-glow-soft)'}
                />
                <text x="160" y="28" textAnchor="middle" fill="#ffffff" fontSize="15" fontWeight="700" fontFamily="Plus Jakarta Sans, sans-serif">
                  Office Director
                </text>
                <text x="160" y="47" textAnchor="middle" fill="#7dd3fc" fontSize="11" fontFamily="JetBrains Mono, monospace">
                  office-director · central router
                </text>
                <text x="160" y="65" textAnchor="middle" fill="#cbd5e1" fontSize="10" fontFamily="Plus Jakarta Sans, sans-serif">
                  sessions_spawn · sessions_yield · sessions_send
                </text>
              </g>

              {/* Tier 3: 5 Specialist Worker Nodes */}
              {workers.map((worker) => {
                const pos = WORKER_POSITIONS[worker.agentId];
                if (!pos) return null;
                const isSelected = selectedNodeId === worker.agentId;
                const isHovered = hoveredNodeId === worker.agentId;
                const isDispatched = dispatching && DISPATCH_SEQUENCE[dispatchStepIndex] === worker.agentId;
                const edge = MESH_EDGES.find((e) => e.to === worker.agentId);
                return (
                  <g
                    key={worker.agentId}
                    transform={`translate(${pos.x - 82}, ${pos.y - 44})`}
                    onClick={() => setSelectedNodeId(worker.agentId)}
                    onMouseEnter={() => setHoveredNodeId(worker.agentId)}
                    onMouseLeave={() => setHoveredNodeId(null)}
                    className="cursor-pointer"
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') setSelectedNodeId(worker.agentId);
                    }}
                  >
                    <rect
                      width="164"
                      height="88"
                      rx="13"
                      fill={isSelected || isDispatched ? 'rgba(13, 35, 76, 0.98)' : 'rgba(8, 20, 46, 0.94)'}
                      stroke={isSelected || isHovered || isDispatched ? pos.color : 'rgba(148, 178, 232, 0.28)'}
                      strokeWidth={isSelected || isDispatched ? '2.2' : '1.2'}
                      filter={isSelected || isDispatched ? 'url(#mesh-glow-soft)' : undefined}
                    />
                    {/* Top accent hairline bar */}
                    <rect x="20" y="0" width="124" height="2.5" rx="1.25" fill={pos.color} opacity={isSelected || isHovered ? 1 : 0.65} />
                    <text x="82" y="30" textAnchor="middle" fill="#ffffff" fontSize="12.5" fontWeight="600" fontFamily="Plus Jakarta Sans, sans-serif">
                      {pos.short}
                    </text>
                    <text x="82" y="48" textAnchor="middle" fill={pos.color} fontSize="9.8" fontFamily="JetBrains Mono, monospace">
                      {worker.agentId}
                    </text>
                    <text x="82" y="70" textAnchor="middle" fill="#94a3b8" fontSize="9.5" fontFamily="Plus Jakarta Sans, sans-serif">
                      {edge?.requiresApproval ? 'Human Gate #8 Required' : worker.output.split(',')[0].replace('workspace/', '')}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          {/* Policy & Gate bars */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {showBlockedLinks && (
              <div className="rounded-xl border border-rose-400/30 bg-rose-500/[0.06] px-3.5 py-2.5 flex items-center justify-between gap-2 text-[11px] text-rose-200">
                <span className="flex items-center gap-2">
                  <ShieldCheck className="w-3.5 h-3.5 shrink-0 text-rose-300" />
                  Direct peer-to-peer spawning between workers is denied.
                </span>
                <span className="font-mono text-[10px] text-rose-300 whitespace-nowrap">Policy Deny</span>
              </div>
            )}
            <div
              className={`mesh-gate-sweep rounded-xl border border-amber-400/30 bg-amber-500/[0.08] px-3.5 py-2.5 flex items-center justify-between gap-2 text-[11px] ${
                !showBlockedLinks ? 'md:col-span-2' : ''
              }`}
            >
              <span className="text-amber-200 flex items-center gap-2 font-medium">
                <Lock className="w-3.5 h-3.5 shrink-0 text-amber-300" />
                Stage 8 Human Gate blocks releases &amp; external sends.
              </span>
              <span className="font-mono text-[10px] text-amber-300 whitespace-nowrap">Approval Required</span>
            </div>
          </div>
        </div>

        {/* Route Inspector Panel */}
        <div className="xl:col-span-4 panel-surface rounded-2xl p-5 flex flex-col justify-between gap-4">
          <div key={selectedNodeId} className="space-y-4 mesh-inspector-in">
            <div>
              <p className="text-[11px] font-medium text-sky-300">
                Selected Route
                {dispatching && (
                  <span className="text-emerald-300"> · Dispatch Wave {dispatchStepIndex + 1}/7</span>
                )}
              </p>
              <h3 className="text-base font-semibold text-white mt-1 flex items-center gap-2">
                <GitBranch className="w-4 h-4 text-sky-400 shrink-0" />
                {activeSpecialist ? activeSpecialist.name : 'Main Agent (Central UI)'}
              </h3>
              <p className="text-[11px] font-mono text-slate-400 mt-0.5">{selectedNodeId}</p>
            </div>

            {activeEdge && (
              <div className="rounded-xl bg-[#07122a]/90 border border-white/10 p-3.5 space-y-2.5 text-xs">
                <div className="flex flex-wrap items-center gap-2 text-slate-200 font-medium">
                  <span className="font-mono text-sky-300">{activeEdge.from}</span>
                  <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                  <span className="font-mono" style={{ color: activeEdge.color }}>
                    {activeEdge.to}
                  </span>
                </div>
                <div className="grid grid-cols-1 gap-2 pt-2 border-t border-white/[0.08] text-[11.5px]">
                  <div>
                    <span className="text-slate-400">Channel: </span>
                    <span className="text-slate-100">{activeEdge.channel}</span>
                  </div>
                  <div>
                    <span className="text-slate-400">Handoff Output: </span>
                    <span className="font-mono text-sky-200">{activeEdge.artifact}</span>
                  </div>
                  <div>
                    <span className="text-slate-400">Policy: </span>
                    <span className="text-slate-200">{activeEdge.policy}</span>
                  </div>
                </div>
              </div>
            )}

            {activeSpecialist && (
              <div className="space-y-2.5 text-[12px]">
                <p className="text-slate-300 leading-relaxed">{activeSpecialist.jobDescription}</p>
                <div className="rounded-xl bg-[#07122a]/70 border border-white/[0.08] p-3 space-y-1.5 text-[11px]">
                  <p className="text-slate-400">
                    Model: <span className="text-slate-100">{activeSpecialist.modelSettings}</span>
                  </p>
                  <p className="text-slate-400">
                    MCP: <span className="text-slate-100">{activeSpecialist.mcp}</span>
                  </p>
                  <p className="text-slate-400">
                    Permission: <span className="text-slate-100">{activeSpecialist.permissions}</span>
                  </p>
                </div>
              </div>
            )}

            {!activeSpecialist && (
              <p className="text-[12px] text-slate-300 leading-relaxed">
                Preserves the authoritative original input, generates enhanced instructions with diffs, manages optional integrations, and presents verified final deliverables.
              </p>
            )}
          </div>

          <div className="space-y-2">
            {/* Quick legend */}
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[10.5px] text-slate-400 pt-2 border-t border-white/[0.08]">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-0.5 bg-sky-400 inline-block rounded" /> Dispatch
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-0.5 bg-emerald-400/70 inline-block rounded" /> Return Evidence
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-0.5 bg-rose-400/70 inline-block rounded" /> Denied P2P
              </span>
            </div>

            {activeSpecialist && onInspectSpecialist && (
              <button
                type="button"
                onClick={() => onInspectSpecialist(activeSpecialist)}
                className="w-full px-3.5 py-2 rounded-xl text-xs font-semibold bg-gradient-to-r from-blue-600 to-sky-500 text-white hover:brightness-110 transition-all"
              >
                Open Full Agent Spec
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Live Workload Model Routing Matrix */}
      <div className="panel-surface rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-white/[0.08] flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-white flex items-center gap-2">
              <Route className="w-4 h-4 text-sky-400" />
              Model Routing Policies
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Synced live with the Model Routing module and <span className="font-mono text-slate-300">/api/routes</span>.
            </p>
          </div>
          <span className="text-[11px] text-emerald-300 inline-flex items-center gap-1.5">
            <Zap className="w-3.5 h-3.5" />
            Live Sync
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-white/[0.08] text-slate-400 font-medium">
                <th className="px-5 py-3">Workload</th>
                <th className="px-4 py-3">Primary Model</th>
                <th className="px-4 py-3">Fallback</th>
                <th className="px-4 py-3 text-right">Max Latency</th>
                <th className="px-4 py-3 text-right">Cost / 1M</th>
                <th className="px-4 py-3 text-right">Traffic</th>
                <th className="px-5 py-3 text-right">Auto-Fallback</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06]">
              {routes.map((rt) => (
                <tr key={rt.id} className="hover:bg-white/[0.03] transition-colors">
                  <td className="px-5 py-3 font-semibold text-white">{rt.workload}</td>
                  <td className="px-4 py-3">
                    <select
                      aria-label={`Primary model for ${rt.workload}`}
                      value={rt.primaryModel}
                      onChange={(e) => onUpdateRouteModel(rt.id, e.target.value)}
                      className="bg-[#07122a] border border-white/15 rounded-lg px-2.5 py-1.5 text-xs text-slate-100 focus:outline-none focus:border-sky-400"
                    >
                      {modelChoices.map((m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="px-4 py-3 text-slate-300">{rt.fallbackModel}</td>
                  <td className="px-4 py-3 text-right tabular-nums text-slate-200">
                    {rt.maxLatencyMs.toLocaleString()} ms
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums text-slate-200">
                    ${rt.costPer1MTokens.toFixed(2)}
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums text-sky-300 font-semibold">
                    {rt.trafficShare}%
                  </td>
                  <td className="px-5 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => onToggleFallback(rt.id)}
                      className={`px-3 py-1 rounded-lg text-[11px] font-semibold border transition-colors ${
                        rt.autoFallback
                          ? 'bg-emerald-500/20 border-emerald-400/40 text-emerald-200'
                          : 'bg-[#07122a] border-white/15 text-slate-400'
                      }`}
                    >
                      {rt.autoFallback ? 'Enabled' : 'Disabled'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
