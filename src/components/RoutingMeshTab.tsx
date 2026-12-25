import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Building2,
  Camera,
  Clock,
  Cpu,
  Lock,
  Pause,
  Play,
  Route,
  Send,
  ShieldCheck,
  Zap,
} from 'lucide-react';
import { OPENCLAW_SPECIALISTS, type OpenClawSpecialist } from '../data/openClawSpecData';
import type { ModelRoute } from '../types';
import { SPECIALIST_AVATARS } from './specialistAvatars';
import officeWithRequesterImg from '../assets/images/iso_office_req_back_release_1798220484619.jpg';

interface RoutingMeshTabProps {
  routes: ModelRoute[];
  onUpdateRouteModel: (id: string, model: string) => void;
  onToggleFallback: (id: string) => void;
  onInspectSpecialist?: (specialist: OpenClawSpecialist) => void;
}

interface ExtraSpecDetails {
  soul: string;
  jobDescription: string;
  modelSettings: string;
  tools: string;
  skills: string;
  memory: string;
  mcp: string;
  plugins: string;
  integrations: string;
  cli: string;
  connectors: string;
  api: string;
  permissions: string;
  output: string;
  successMeasure: string;
  never: string;
  firstAssignment: string;
}

interface OfficeStation {
  agentId: string;
  roleTitle: string;
  zoneName: string;
  statusLabel: string;
  statusTone: 'sky' | 'emerald' | 'amber' | 'cyan' | 'violet' | 'rose';
  taskJob: string;
  taskAnimationLabel: string;
  inputSchema: string;
  outputSchema: string;
  routingRule: string;
  parameters: string;
  routeWorkload?: string;
  // Exact hit-zone positioned directly over each working character
  leftPct: number;
  topPct: number;
  hitWidthPct: number;
  hitHeightPct: number;
  // Floor-plane anchor (1000 x 562.5 viewBox) strictly along clear oak wooden floor aisles
  floorX: number;
  floorY: number;
  isMain?: boolean;
  isRequester?: boolean;
  requiresApproval?: boolean;
  popoverSide?: 'top' | 'bottom' | 'left' | 'right';
  extraSpec?: ExtraSpecDetails;
}

interface FloorEdge {
  id: string;
  from: string;
  to: string;
  color: string;
  path: string;
  returnPath: string;
  baseDurationSec: number;
}

type FlowSpeed = 'calm' | 'live' | 'burst';
type CameraMode = 'wide' | 'tilt' | 'focus';

// Deliberately smooth, continuous, graceful flow animations
const SPEED_CONFIG: Record<FlowSpeed, { label: string; dash: string; returnDash: string; hubDash: string; hubReturnDash: string; packetScale: number }> = {
  calm: { label: 'Calm', dash: '6.8s', returnDash: '9.4s', hubDash: '11.0s', hubReturnDash: '15.0s', packetScale: 1.55 },
  live: { label: 'Live', dash: '4.2s', returnDash: '6.0s', hubDash: '6.8s', hubReturnDash: '9.6s', packetScale: 1 },
  burst: { label: 'Fast', dash: '2.2s', returnDash: '3.2s', hubDash: '3.6s', hubReturnDash: '5.2s', packetScale: 0.56 },
};

const REQUESTER_SPEC: ExtraSpecDetails = {
  soul: 'Domain stakeholder framing business goals, user journeys, constraints, and rough requirements on the whiteboard.',
  jobDescription:
    'Submit original raw project briefs, clarify ambiguities, approve enhanced requirements, toggle optional integrations, and authorize Gate #8 release.',
  modelSettings: 'Human actor (no LLM call — zero token cost)',
  tools: 'Whiteboard marker, project notebook, attachment uploader, approval toggle',
  skills: 'Requirements framing & acceptance sign-off',
  memory: 'Preserved verbatim as immutable original_input_v1 snapshot',
  mcp: 'None',
  plugins: 'None',
  integrations: 'Optional integration consent controls',
  cli: 'None (web workspace UI intake)',
  connectors: 'Human approval channel (UI or bound Telegram)',
  api: 'POST /api/input (workspace intake)',
  permissions: 'Authoritative owner of raw input, opt-in integrations, and final release Gate #8',
  output: 'raw_user_brief.md + accepted_instructions.md (after Main Agent enhancement review)',
  successMeasure: 'Goals, constraints, and non-goals clearly accepted before dispatch.',
  never: 'Allow original raw user input to be silently overwritten without version history.',
  firstAssignment:
    'Sketch the Inquiry Desk request on the whiteboard: CSV import, rule-based classification, template drafts, SQLite storage, mocked Telegram in tests, and human approval before live sends.',
};

const MAIN_AGENT_SPEC: ExtraSpecDetails = {
  soul: 'Central orchestrating interface. Standardizes vague prompts without losing intent, routes work cleanly, and reports verified outcomes honestly.',
  jobDescription:
    'Capture immutable raw user input; generate AI-enhanced technical instructions with visible diffs; dispatch accepted instructions to office-director; consolidate final verified report.',
  modelSettings: 'Default enhanced-writing model, structured diff mode, temperature 0.2',
  tools: 'Input enhancer, diff generator, version history store, final report synthesizer',
  skills: 'main-agent-intake, spec-standardization, final-consolidation',
  memory: 'Versioned input snapshots, accepted instructions, and final verified summary',
  mcp: 'None (routes specialist research through office-director)',
  plugins: 'Version diff tracker',
  integrations: 'Model Routing policy sync (/api/routes)',
  cli: 'Internal engine entrypoint',
  connectors: 'Workspace UI ↔ office-director dispatch channel',
  api: 'GET /api/routes, PATCH /api/routes/:id',
  permissions: 'Reads all verified artifacts; dispatches exclusively to office-director',
  output: 'accepted_instructions.md & Final Verified Project Overview',
  successMeasure: '100% traceability between original input, enhanced spec, and final verdict.',
  never: 'Claim unverified work is tested or bypass human approval at Gate #8.',
  firstAssignment:
    'Enhance the Inquiry Desk brief, highlight added technical checks and edge cases, obtain user acceptance, and hand off to office-director.',
};

// Hover hotspots mapped directly to each figure inside iso_office_with_requester_wb_1798218125605.jpg
const OFFICE_STATIONS: OfficeStation[] = [
  {
    agentId: 'requester',
    roleTitle: 'Requester (User Input)',
    zoneName: 'East Whiteboard Corner (Behind Release Officer)',
    statusLabel: 'Active · Writing Brief',
    statusTone: 'cyan',
    taskJob: 'Framing Project Input on Whiteboard',
    taskAnimationLabel: 'Whiteboard marker sketching request lines & flow arrows',
    inputSchema: '{ rawBrief: string, goals: string[], constraints: string[], attachments?: File[] }',
    outputSchema: '{ originalSnapshot: string, acceptedEnhancement: boolean, enabledIntegrations: string[] }',
    routingRule: 'Submits raw input strictly to main-agent; retains sole sign-off authority at Gate #8.',
    parameters: 'actor: human · immutable_v1: true · approval_scope: release + live_send',
    leftPct: 72.5,
    topPct: 35.3,
    hitWidthPct: 9.8,
    hitHeightPct: 14.6,
    floorX: 696,
    floorY: 248,
    isRequester: true,
    requiresApproval: true,
    popoverSide: 'left',
    extraSpec: REQUESTER_SPEC,
  },
  {
    agentId: 'main-agent',
    roleTitle: 'Main Agent',
    zoneName: 'Wall Command Screen',
    statusLabel: 'Active · Standardizing',
    statusTone: 'sky',
    taskJob: 'Intake · Enhance · Final Report',
    taskAnimationLabel: 'Live wall waveform telemetry & enhancement scanline',
    inputSchema: '{ rawBrief: string, versionHistory: InputVersion[], stageOutputs: ArtifactMap }',
    outputSchema: '{ acceptedInstructionsMd: string, diffSummary: string[], finalOverview: VerifiedSummary }',
    routingRule: 'Receives requester input → dispatches accepted spec to office-director only.',
    parameters: 'temperature: 0.2 · diff_mode: strict · fallback: auto · hub: central_ui',
    routeWorkload: 'Executive Writing & Summaries',
    leftPct: 58.0,
    topPct: 23.6,
    hitWidthPct: 9.2,
    hitHeightPct: 11.5,
    floorX: 582,
    floorY: 196,
    isMain: true,
    popoverSide: 'bottom',
    extraSpec: MAIN_AGENT_SPEC,
  },
  {
    agentId: 'office-director',
    roleTitle: 'Office Director',
    zoneName: 'Center Desk Island',
    statusLabel: 'Active · Orchestrating',
    statusTone: 'sky',
    taskJob: 'Planning AC1–AC8 & Routing',
    taskAnimationLabel: 'Holographic tablet bars pulsing & routing dispatch ripple',
    inputSchema: '{ acceptedInstructionsMd: string, optionalIntegrations: IntegrationConfig[] }',
    outputSchema: '{ planMd: "workspace/01_plan.md", acMap: Record<AC1..AC8, TestRef>, stageQueue: Stage[] }',
    routingRule: 'ONLY agent permitted to spawn or message the 5 downstream specialist agents.',
    parameters: 'thinking: high · tools: sessions_spawn/yield/send · mcp: denied · browser: off',
    routeWorkload: 'Orchestration & Planning',
    leftPct: 54.6,
    topPct: 42.3,
    hitWidthPct: 8.6,
    hitHeightPct: 16.5,
    floorX: 530,
    floorY: 294,
    popoverSide: 'left',
  },
  {
    agentId: 'office-researcher',
    roleTitle: 'Researcher',
    zoneName: 'North Research Desk',
    statusLabel: 'Active · Scanning Docs',
    statusTone: 'cyan',
    taskJob: 'Verifying APIs & MCP Docs',
    taskAnimationLabel: 'Laptop radar scanline sweeping official docs & index blips',
    inputSchema: '{ researchQuestions: string[], candidateIntegrations: string[], mcpTarget: "context7" }',
    outputSchema: '{ researchMd: "workspace/02_research.md", integrationsJson: "02_integrations.json" }',
    routingRule: 'Receives tasks from office-director only; direct peer-to-peer messaging denied.',
    parameters: 'browser: read-only · mcp: context7 · robots_txt: obey · p2p_send: denied',
    routeWorkload: 'High-Volume Classification',
    leftPct: 48.2,
    topPct: 28.1,
    hitWidthPct: 7.5,
    hitHeightPct: 13.5,
    floorX: 482,
    floorY: 202,
    popoverSide: 'bottom',
  },
  {
    agentId: 'office-architect',
    roleTitle: 'Workflow & Integration Architect',
    zoneName: 'West Studio Desk',
    statusLabel: 'Active · Drafting Schema',
    statusTone: 'violet',
    taskJob: 'Designing Schema & Contracts',
    taskAnimationLabel: 'Floating isometric wireframe nodes & blueprint connector draft',
    inputSchema: '{ planMd: string, verifiedResearch: IntegrationsJson }',
    outputSchema: '{ designMd: "workspace/03_design.md", schema: "inquiries(...)", senderContract: Interface }',
    routingRule: 'No exec or MCP allowed; delivers contracts back to office-director.',
    parameters: 'thinking: high · exec: denied · browser: off · mcp: denied · diagram: mermaid',
    routeWorkload: 'Orchestration & Planning',
    leftPct: 31.0,
    topPct: 45.9,
    hitWidthPct: 8.5,
    hitHeightPct: 16,
    floorX: 332,
    floorY: 318,
    popoverSide: 'right',
  },
  {
    agentId: 'office-builder',
    roleTitle: 'Developer',
    zoneName: 'South-West Build Desk',
    statusLabel: 'Active · Encoding & Testing',
    statusTone: 'emerald',
    taskJob: 'Coding SQLite & Unit Tests',
    taskAnimationLabel: 'Code typing lines & blinking terminal cursor on monitor',
    inputSchema: '{ designMd: string, acSpecs: AcceptanceCriterion[], rulesJson: object, templatesJson: object }',
    outputSchema: '{ productDir: "workspace/product/", buildNotesMd: "04_build_notes.md", unittestExit: 0 }',
    routingRule: 'Sandboxed exec for python3/git; Telegram API mocked during all tests.',
    parameters: 'exec: sandboxed · sql: parameterized · secrets: forbidden · telegram_live: blocked',
    routeWorkload: 'Code Generation & Patching',
    leftPct: 45.4,
    topPct: 64.7,
    hitWidthPct: 8.6,
    hitHeightPct: 16.5,
    floorX: 462,
    floorY: 396,
    popoverSide: 'top',
  },
  {
    agentId: 'office-assessor',
    roleTitle: 'Assessor',
    zoneName: 'South-East QA Desk',
    statusLabel: 'Active · Verifying AC1–AC8',
    statusTone: 'amber',
    taskJob: 'Testing Edge Cases & QA',
    taskAnimationLabel: 'Sequential amber checklist checkmarks & QA scan bar',
    inputSchema: '{ productDir: string, buildNotesMd: string, edgeCaseMatrix: EdgeCase[] }',
    outputSchema: '{ assessmentMd: "05_assessment.md", verdictJson: "05_verdict.json" }',
    routingRule: 'Independent QA gatekeeper; may edit product code only, never weaken tests.',
    parameters: 'thinking: high · mcp: context7 · browser: on · mock_only: true · strict_verdict: on',
    routeWorkload: 'Security & Formal Reasoning',
    leftPct: 67.8,
    topPct: 62.2,
    hitWidthPct: 8.6,
    hitHeightPct: 16.5,
    floorX: 668,
    floorY: 398,
    popoverSide: 'top',
  },
  {
    agentId: 'office-publisher',
    roleTitle: 'Release Officer',
    zoneName: 'East Lounge & Release Station',
    statusLabel: 'Awaiting Gate #8',
    statusTone: 'rose',
    taskJob: 'Handover ZIP & Gate #8',
    taskAnimationLabel: 'Gate #8 release shield pulse & package integrity ring',
    inputSchema: '{ assessmentMd: string, verdictJson: "PASS", productDir: string }',
    outputSchema: '{ handoverMd: "workspace/06_handover.md", releaseZip: "archive.zip" }',
    routingRule: 'No message tool allowed; holds final ZIP package for explicit human approval.',
    parameters: 'message_tool: denied · mcp: denied · browser: off · human_gate: #8_mandatory',
    routeWorkload: 'Executive Writing & Summaries',
    leftPct: 73.4,
    topPct: 49.0,
    hitWidthPct: 8.6,
    hitHeightPct: 12.2,
    floorX: 702,
    floorY: 300,
    requiresApproval: true,
    popoverSide: 'left',
  },
];

// Continuous floor hub ellipse hugging the oak-floor perimeter of the Office Director's desk island
const DIRECTOR_HUB = {
  cx: 516,
  cy: 268,
  rx: 92,
  ry: 48,
  path: 'M 424 268 A 92 48 0 1 0 608 268 A 92 48 0 1 0 424 268',
  returnPath: 'M 608 268 A 92 48 0 1 0 424 268 A 92 48 0 1 0 608 268',
};

// Exact anchor coordinates on the floor plane & hub ellipse perimeter (zero detached gaps)
const HUB_JUNCTIONS: { id: string; x: number; y: number; color: string }[] = [
  { id: 'j-req', x: 696, y: 248, color: '#0ea5e9' },
  { id: 'j-main', x: 582, y: 196, color: '#0284c7' },
  { id: 'j-hub-main', x: 573, y: 230, color: '#0284c7' },
  { id: 'j-hub-res', x: 476, y: 225, color: '#0891b2' },
  { id: 'j-res', x: 482, y: 198, color: '#0891b2' },
  { id: 'j-hub-arch', x: 428, y: 283, color: '#7c3aed' },
  { id: 'j-arch', x: 344, y: 318, color: '#7c3aed' },
  { id: 'j-hub-build', x: 479, y: 312, color: '#059669' },
  { id: 'j-build', x: 462, y: 392, color: '#059669' },
  { id: 'j-hub-qa', x: 559, y: 310, color: '#d97706' },
  { id: 'j-qa', x: 656, y: 392, color: '#d97706' },
  { id: 'j-hub-pub', x: 604, y: 281, color: '#e11d48' },
  { id: 'j-pub', x: 698, y: 298, color: '#e11d48' },
];

// Isometric floor conduits strictly along clear wooden floor aisles, seamlessly anchored to DIRECTOR_HUB perimeter
const FLOOR_EDGES: FloorEdge[] = [
  {
    id: 'requester-main',
    from: 'requester',
    to: 'main-agent',
    color: '#0ea5e9',
    path: 'M 696 248 C 668 258, 636 254, 616 236 C 600 220, 594 206, 582 196',
    returnPath: 'M 582 196 C 594 206, 600 220, 616 236 C 636 254, 668 258, 696 248',
    baseDurationSec: 4.9,
  },
  {
    id: 'main-director',
    from: 'main-agent',
    to: 'office-director',
    color: '#0284c7',
    path: 'M 582 196 C 594 206, 588 219, 573 230',
    returnPath: 'M 573 230 C 588 219, 594 206, 582 196',
    baseDurationSec: 3.4,
  },
  {
    id: 'director-researcher',
    from: 'office-director',
    to: 'office-researcher',
    color: '#0891b2',
    path: 'M 476 225 C 465 215, 468 202, 482 198',
    returnPath: 'M 482 198 C 468 202, 465 215, 476 225',
    baseDurationSec: 3.6,
  },
  {
    id: 'director-architect',
    from: 'office-director',
    to: 'office-architect',
    color: '#7c3aed',
    path: 'M 428 283 C 394 294, 368 308, 344 318',
    returnPath: 'M 344 318 C 368 308, 394 294, 428 283',
    baseDurationSec: 4.8,
  },
  {
    id: 'director-builder',
    from: 'office-director',
    to: 'office-builder',
    color: '#059669',
    path: 'M 479 312 C 476 338, 474 366, 462 392',
    returnPath: 'M 462 392 C 474 366, 476 338, 479 312',
    baseDurationSec: 4.6,
  },
  {
    id: 'director-assessor',
    from: 'office-director',
    to: 'office-assessor',
    color: '#d97706',
    path: 'M 559 310 C 588 336, 620 364, 656 392',
    returnPath: 'M 656 392 C 620 364, 588 336, 559 310',
    baseDurationSec: 5.2,
  },
  {
    id: 'director-publisher',
    from: 'office-director',
    to: 'office-publisher',
    color: '#e11d48',
    path: 'M 604 281 C 636 286, 668 292, 698 298',
    returnPath: 'M 698 298 C 668 292, 636 286, 604 281',
    baseDurationSec: 4.4,
  },
];

// Subtle floor-level denied P2P lines along open oak plank borders
const DENIED_P2P_PATHS = [
  { id: 'd1', path: 'M 412 232 L 368 298', mx: 390, my: 265 },
  { id: 'd2', path: 'M 332 346 L 418 394', mx: 375, my: 370 },
  { id: 'd3', path: 'M 526 392 L 584 396', mx: 555, my: 394 },
  { id: 'd4', path: 'M 684 358 L 698 318', mx: 691, my: 338 },
];

const DISPATCH_SEQUENCE = [
  'requester',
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

const STATUS_DOT_COLOR: Record<OfficeStation['statusTone'], string> = {
  sky: 'bg-sky-400',
  cyan: 'bg-cyan-400',
  violet: 'bg-violet-400',
  emerald: 'bg-emerald-400',
  amber: 'bg-amber-400',
  rose: 'bg-rose-400',
};

export function RoutingMeshTab({
  routes,
  onUpdateRouteModel,
  onToggleFallback,
  onInspectSpecialist,
}: RoutingMeshTabProps) {
  const [selectedNodeId, setSelectedNodeId] = useState<string>('office-director');
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);
  const [showReturnPaths, setShowReturnPaths] = useState(true);
  const [showDeniedP2P, setShowDeniedP2P] = useState(false);
  const [isPlaying, setIsPlaying] = useState(true);
  const [flowSpeed, setFlowSpeed] = useState<FlowSpeed>('live');
  const [cameraMode, setCameraMode] = useState<CameraMode>('wide');
  const [tilt, setTilt] = useState({ rx: 2.5, ry: 0 });
  const [dispatching, setDispatching] = useState(false);
  const [dispatchStepIndex, setDispatchStepIndex] = useState<number>(-1);
  const dispatchTimerRef = useRef<number | null>(null);
  const hoverCloseTimerRef = useRef<number | null>(null);

  const focusNodeId =
    hoveredNodeId ??
    (dispatching && dispatchStepIndex >= 0 ? DISPATCH_SEQUENCE[dispatchStepIndex] : selectedNodeId);

  const selectedStation = useMemo(
    () => OFFICE_STATIONS.find((s) => s.agentId === selectedNodeId) ?? OFFICE_STATIONS[2],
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

  const scheduleHoverClose = () => {
    if (hoverCloseTimerRef.current !== null) {
      window.clearTimeout(hoverCloseTimerRef.current);
    }
    hoverCloseTimerRef.current = window.setTimeout(() => {
      setHoveredNodeId(null);
      hoverCloseTimerRef.current = null;
    }, 180);
  };

  const openHover = (agentId: string) => {
    if (hoverCloseTimerRef.current !== null) {
      window.clearTimeout(hoverCloseTimerRef.current);
      hoverCloseTimerRef.current = null;
    }
    setHoveredNodeId(agentId);
  };

  useEffect(() => {
    return () => {
      if (dispatchTimerRef.current !== null) {
        window.clearInterval(dispatchTimerRef.current);
      }
      if (hoverCloseTimerRef.current !== null) {
        window.clearTimeout(hoverCloseTimerRef.current);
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
        }, 1200);
        return;
      }
      setDispatchStepIndex(step);
      setSelectedNodeId(DISPATCH_SEQUENCE[step]);
    }, 1500);
  };

  const handleStagePointerMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (cameraMode !== 'tilt') return;
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    setTilt({ rx: -(ny * 4.5) + 1.2, ry: nx * 6 });
  };

  const handleStagePointerLeave = () => {
    if (cameraMode === 'tilt') {
      setTilt({ rx: 2.5, ry: 0 });
    }
  };

  const stageTransform = useMemo(() => {
    if (cameraMode === 'wide') return 'rotateX(0deg) rotateY(0deg) scale(1)';
    if (cameraMode === 'tilt') {
      return `rotateX(${tilt.rx.toFixed(2)}deg) rotateY(${tilt.ry.toFixed(2)}deg) scale(1.01)`;
    }
    const tx = (50 - selectedStation.leftPct) * 0.34;
    const ty = (50 - selectedStation.topPct) * 0.34;
    return `rotateX(1.5deg) translate(${tx.toFixed(1)}%, ${ty.toFixed(1)}%) scale(1.18)`;
  }, [cameraMode, selectedStation, tilt.rx, tilt.ry]);

  const isEdgeHighlighted = (edge: FloorEdge) => {
    if (focusNodeId === 'office-director') return true;
    return edge.from === focusNodeId || edge.to === focusNodeId;
  };

  const stationAccent = (agentId: string) => {
    if (agentId === 'requester') return '#0ea5e9';
    if (agentId === 'main-agent') return '#0284c7';
    return SPECIALIST_AVATARS[agentId]?.color ?? '#38bdf8';
  };

  const handleStationClick = (station: OfficeStation) => {
    setSelectedNodeId(station.agentId);
    if (onInspectSpecialist && !station.isMain && !station.isRequester) {
      const specialist = OPENCLAW_SPECIALISTS.find((s) => s.agentId === station.agentId);
      if (specialist) onInspectSpecialist(specialist);
    }
  };

  const animPausedClass = !isPlaying ? 'mesh-flow-paused' : '';

  const hoveredStation = hoveredNodeId
    ? OFFICE_STATIONS.find((s) => s.agentId === hoveredNodeId) ?? null
    : null;

  const hoveredSpecialist = hoveredStation
    ? OPENCLAW_SPECIALISTS.find((s) => s.agentId === hoveredStation.agentId) ?? null
    : null;

  const hoveredSpecData: ExtraSpecDetails | null = hoveredSpecialist ?? hoveredStation?.extraSpec ?? null;

  const hoveredRoute = hoveredStation?.routeWorkload
    ? routes.find((r) => r.workload === hoveredStation.routeWorkload) ?? null
    : null;

  // Smart stage-clamped popover placement so the full spec card never clips off-screen
  const getPopoverStyle = (station: OfficeStation): React.CSSProperties => {
    const style: React.CSSProperties = {
      position: 'absolute',
      zIndex: 60,
    };

    if (station.popoverSide === 'right') {
      style.left = `min(calc(${station.leftPct + station.hitWidthPct / 2}% + 10px), calc(100% - 404px))`;
      style.top = `clamp(12px, calc(${station.topPct}% - 180px), calc(100% - 392px))`;
    } else if (station.popoverSide === 'left') {
      style.right = `min(calc(${100 - (station.leftPct - station.hitWidthPct / 2)}% + 10px), calc(100% - 404px))`;
      style.top = `clamp(12px, calc(${station.topPct}% - 180px), calc(100% - 392px))`;
    } else if (station.popoverSide === 'bottom') {
      style.left = `clamp(12px, calc(${station.leftPct}% - 195px), calc(100% - 404px))`;
      style.top = `min(calc(${station.topPct + station.hitHeightPct / 2}% + 8px), calc(100% - 392px))`;
    } else {
      style.left = `clamp(12px, calc(${station.leftPct}% - 195px), calc(100% - 404px))`;
      style.bottom = `min(calc(${100 - (station.topPct - station.hitHeightPct / 2)}% + 8px), calc(100% - 392px))`;
    }

    return style;
  };

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="panel-surface rounded-2xl p-5 flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-white flex items-center gap-2">
            <Building2 className="w-4 h-4 text-sky-400" />
            Routing Mesh
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Hover the requester or any seated agent to read full specifications, routing rules, and live SLA metrics
            <span aria-hidden="true" className="mx-1.5 text-slate-600">·</span>
            <span className="tabular-nums text-slate-300">{fallbackEnabledCount} / {routes.length} auto-fallbacks active</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="flex items-center gap-0.5 p-1 rounded-lg bg-[#07122a] border border-white/10">
            <Camera className="w-3.5 h-3.5 text-slate-400 mx-1.5 shrink-0" />
            {(
              [
                ['wide', 'Wide'],
                ['tilt', '3D Tilt'],
                ['focus', 'Focus'],
              ] as [CameraMode, string][]
            ).map(([mode, label]) => (
              <button
                key={mode}
                type="button"
                onClick={() => setCameraMode(mode)}
                className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap ${
                  cameraMode === mode ? 'bg-sky-500/25 text-sky-200' : 'text-slate-400 hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-0.5 p-1 rounded-lg bg-[#07122a] border border-white/10">
            {(['calm', 'live', 'burst'] as FlowSpeed[]).map((spd) => (
              <button
                key={spd}
                type="button"
                onClick={() => setFlowSpeed(spd)}
                className={`px-2 py-1 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap ${
                  flowSpeed === spd ? 'bg-sky-500/25 text-sky-200' : 'text-slate-400 hover:text-white'
                }`}
              >
                {SPEED_CONFIG[spd].label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setIsPlaying((p) => !p)}
            className="px-2.5 py-1.5 rounded-lg text-xs font-medium bg-[#07122a] border border-white/15 text-slate-200 hover:border-sky-400/50 inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
          >
            {isPlaying ? <Pause className="w-3.5 h-3.5 text-sky-300" /> : <Play className="w-3.5 h-3.5 text-emerald-300" />}
            {isPlaying ? 'Pause' : 'Play'}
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
            {dispatching ? `Dispatching ${dispatchStepIndex + 1}/${DISPATCH_SEQUENCE.length}` : 'Simulate Dispatch'}
          </button>
        </div>
      </div>

      {/* Full-Width Isometric 3D Office with Requester at Whiteboard, Seated Agents, Task Animations & Slow Floor Conduits */}
      <div className="panel-surface rounded-2xl p-3 sm:p-4 space-y-3">
        <div
          className="office-stage-perspective relative rounded-xl overflow-hidden border border-white/15 bg-white shadow-inner"
          onMouseMove={handleStagePointerMove}
          onMouseLeave={() => {
            handleStagePointerLeave();
            scheduleHoverClose();
          }}
          style={
            {
              '--mesh-speed': speedCfg.dash,
              '--mesh-return-speed': speedCfg.returnDash,
              '--mesh-hub-speed': speedCfg.hubDash,
              '--mesh-hub-return-speed': speedCfg.hubReturnDash,
            } as React.CSSProperties
          }
        >
          <div
            className="office-stage-plane relative w-full aspect-video"
            style={{ transform: stageTransform }}
          >
            {/* Isometric 3D Office with Requester Writing on Whiteboard + 6 Seated Specialist Agents */}
            <img
              src={officeWithRequesterImg}
              alt="Isometric 3D office diorama showing the Requester writing user input on the whiteboard and OpenClaw specialist agents seated working at their stations"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover block select-none pointer-events-none"
            />

            {/* Slow Floor Conduits + Task-Specific Micro-Animations SVG Layer */}
            <svg
              viewBox="0 0 1000 562.5"
              className="absolute inset-0 w-full h-full pointer-events-none z-10"
              aria-hidden="true"
            >
              <defs>
                <filter id="floor-line-glow" x="-60%" y="-60%" width="220%" height="220%">
                  <feGaussianBlur stdDeviation="2.5" result="blur" />
                  <feMerge>
                    <feMergeNode in="blur" />
                    <feMergeNode in="SourceGraphic" />
                  </feMerge>
                </filter>
                <filter id="task-micro-glow" x="-80%" y="-80%" width="260%" height="260%">
                  <feGaussianBlur stdDeviation="1.8" result="blur" />
                  <feMerge>
                    <feMergeNode in="blur" />
                    <feMergeNode in="SourceGraphic" />
                  </feMerge>
                </filter>
              </defs>

              {/* 1A. Continuous Floor Hub Bus Ring Surrounding the Office Director's Desk Island */}
              <g>
                <ellipse
                  cx={DIRECTOR_HUB.cx}
                  cy={DIRECTOR_HUB.cy}
                  rx={DIRECTOR_HUB.rx}
                  ry={DIRECTOR_HUB.ry}
                  fill="none"
                  stroke="rgba(15, 23, 42, 0.28)"
                  strokeWidth="6.5"
                />
                <ellipse
                  cx={DIRECTOR_HUB.cx}
                  cy={DIRECTOR_HUB.cy}
                  rx={DIRECTOR_HUB.rx}
                  ry={DIRECTOR_HUB.ry}
                  fill="none"
                  stroke="#0284c7"
                  strokeOpacity="0.34"
                  strokeWidth="2.8"
                />
                <ellipse
                  cx={DIRECTOR_HUB.cx}
                  cy={DIRECTOR_HUB.cy}
                  rx={DIRECTOR_HUB.rx}
                  ry={DIRECTOR_HUB.ry}
                  fill="none"
                  stroke="#38bdf8"
                  strokeOpacity="0.92"
                  strokeWidth="2.6"
                  strokeLinecap="round"
                  filter="url(#floor-line-glow)"
                  className={`mesh-hub-dash ${animPausedClass}`}
                />
                {showReturnPaths && (
                  <ellipse
                    cx={DIRECTOR_HUB.cx}
                    cy={DIRECTOR_HUB.cy}
                    rx={DIRECTOR_HUB.rx - 5}
                    ry={DIRECTOR_HUB.ry - 3.5}
                    fill="none"
                    stroke="#7dd3fc"
                    strokeOpacity="0.52"
                    strokeWidth="1.2"
                    strokeLinecap="round"
                    className={`mesh-hub-dash-reverse ${animPausedClass}`}
                  />
                )}
              </g>

              {/* 1B. Continuous Animated Floor Conduits Anchored Cleanly to the Hub Ring */}
              {FLOOR_EDGES.map((edge) => {
                const highlighted = isEdgeHighlighted(edge);
                return (
                  <g key={edge.id}>
                    <path
                      d={edge.path}
                      fill="none"
                      stroke="rgba(15, 23, 42, 0.28)"
                      strokeWidth={highlighted ? 5.5 : 3.5}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                    {/* Continuous translucent rail guaranteeing zero visual breaks */}
                    <path
                      d={edge.path}
                      fill="none"
                      stroke={edge.color}
                      strokeOpacity={highlighted ? 0.34 : 0.16}
                      strokeWidth={highlighted ? 2.8 : 1.6}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                    <path
                      d={edge.path}
                      fill="none"
                      stroke={edge.color}
                      strokeOpacity={highlighted ? 0.94 : 0.48}
                      strokeWidth={highlighted ? 2.6 : 1.6}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      filter={highlighted ? 'url(#floor-line-glow)' : undefined}
                      className={`mesh-flow-dash ${animPausedClass}`}
                    />
                    {showReturnPaths && (
                      <path
                        d={edge.returnPath}
                        fill="none"
                        stroke={edge.color}
                        strokeOpacity={highlighted ? 0.56 : 0.22}
                        strokeWidth={highlighted ? 1.4 : 0.95}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        className={`mesh-flow-dash-reverse ${animPausedClass}`}
                      />
                    )}
                  </g>
                );
              })}

              {/* 1C. Floor Anchor Junction Dots (seals every line cleanly into the hub & agents) */}
              {HUB_JUNCTIONS.map((j) => (
                <g key={j.id}>
                  <circle cx={j.x} cy={j.y} r="4.2" fill="#0f172a" stroke={j.color} strokeWidth="1.6" />
                  <circle cx={j.x} cy={j.y} r="1.7" fill="#ffffff" />
                </g>
              ))}

              {showDeniedP2P &&
                DENIED_P2P_PATHS.map((seg) => (
                  <g key={seg.id}>
                    <path
                      d={seg.path}
                      fill="none"
                      stroke="rgba(225, 29, 72, 0.58)"
                      strokeWidth="1.6"
                      className={`mesh-flow-denied ${animPausedClass}`}
                    />
                    <circle cx={seg.mx} cy={seg.my} r="7.5" fill="#0f172a" stroke="#fb7185" strokeWidth="1.2" />
                    <line x1={seg.mx - 2.6} y1={seg.my - 2.6} x2={seg.mx + 2.6} y2={seg.my + 2.6} stroke="#fda4af" strokeWidth="1.4" strokeLinecap="round" />
                    <line x1={seg.mx + 2.6} y1={seg.my - 2.6} x2={seg.mx - 2.6} y2={seg.my + 2.6} stroke="#fda4af" strokeWidth="1.4" strokeLinecap="round" />
                  </g>
                ))}

              {/* Subtle flat elliptical floor highlight strictly on hover or active dispatch */}
              {OFFICE_STATIONS.map((st) => {
                const color = stationAccent(st.agentId);
                const isHov = hoveredNodeId === st.agentId;
                const isDisp = dispatching && DISPATCH_SEQUENCE[dispatchStepIndex] === st.agentId;
                if (!isHov && !isDisp) return null;
                return (
                  <ellipse
                    key={`floor-hl-${st.agentId}`}
                    cx={st.floorX}
                    cy={st.floorY}
                    rx="38"
                    ry="16"
                    fill={color}
                    fillOpacity="0.18"
                    stroke={color}
                    strokeOpacity="0.88"
                    strokeWidth="2"
                    filter="url(#floor-line-glow)"
                    className="mesh-hub-ring"
                  />
                );
              })}

              {/* 2. Smooth Continuous Travelling Light Pulses Gliding Around the Hub & Conduits */}
              {isPlaying && (
                <g>
                  {/* Twin orbiting light pulses circling the Office Director's floor hub ring */}
                  {[0, 0.5].map((offset, idx) => {
                    const orbitDur = `${(9.2 * speedCfg.packetScale).toFixed(2)}s`;
                    return (
                      <g key={`hub-orb-${idx}`}>
                        <circle r="4.6" fill="#38bdf8" filter="url(#floor-line-glow)">
                          <animateMotion
                            dur={orbitDur}
                            repeatCount="indefinite"
                            begin={`${(offset * 9.2 * speedCfg.packetScale).toFixed(2)}s`}
                            path={DIRECTOR_HUB.path}
                          />
                        </circle>
                        <circle r="2.0" fill="#ffffff">
                          <animateMotion
                            dur={orbitDur}
                            repeatCount="indefinite"
                            begin={`${(offset * 9.2 * speedCfg.packetScale).toFixed(2)}s`}
                            path={DIRECTOR_HUB.path}
                          />
                        </circle>
                      </g>
                    );
                  })}

                  {FLOOR_EDGES.map((edge, idx) => {
                    const highlighted = isEdgeHighlighted(edge);
                    const dur = `${(edge.baseDurationSec * speedCfg.packetScale).toFixed(2)}s`;
                    const retDur = `${(edge.baseDurationSec * 1.28 * speedCfg.packetScale).toFixed(2)}s`;
                    return (
                      <g key={`pkt-${edge.id}`} opacity={highlighted ? 0.98 : 0.42}>
                        <circle r={highlighted ? 4.8 : 3.2} fill={edge.color} filter="url(#floor-line-glow)">
                          <animateMotion
                            dur={dur}
                            repeatCount="indefinite"
                            begin={`${(idx * 0.72).toFixed(2)}s`}
                            path={edge.path}
                          />
                        </circle>
                        <circle r={highlighted ? 2.1 : 1.4} fill="#ffffff">
                          <animateMotion
                            dur={dur}
                            repeatCount="indefinite"
                            begin={`${(idx * 0.72).toFixed(2)}s`}
                            path={edge.path}
                          />
                        </circle>
                        {showReturnPaths && (
                          <circle r={highlighted ? 2.7 : 1.7} fill="#ffffff" stroke={edge.color} strokeWidth="1.1">
                            <animateMotion
                              dur={retDur}
                              repeatCount="indefinite"
                              begin={`${(idx * 0.95 + 1.8).toFixed(2)}s`}
                              path={edge.returnPath}
                            />
                          </circle>
                        )}
                      </g>
                    );
                  })}
                </g>
              )}

              {/* 3. TASK-SPECIFIC LIVE MICRO-ANIMATIONS ON EACH ACTOR'S PROP/SCREEN/WHITEBOARD */}

              {/* (a) Requester: actively writing project brief lines & sketch arrows on whiteboard (behind Release Officer) */}
              <g transform="translate(720 183) skewY(-4)">
                <path
                  d="M 2 4 L 28 4"
                  fill="none"
                  stroke="#0284c7"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  className={`task-write-stroke ${animPausedClass}`}
                  style={{ '--task-dur': '4.2s', '--task-delay': '0s' } as React.CSSProperties}
                />
                <path
                  d="M 2 11 L 32 11"
                  fill="none"
                  stroke="#0f172a"
                  strokeWidth="1.4"
                  strokeLinecap="round"
                  className={`task-write-stroke ${animPausedClass}`}
                  style={{ '--task-dur': '4.6s', '--task-delay': '0.5s' } as React.CSSProperties}
                />
                <path
                  d="M 2 18 L 24 18"
                  fill="none"
                  stroke="#0ea5e9"
                  strokeWidth="1.4"
                  strokeLinecap="round"
                  className={`task-write-stroke ${animPausedClass}`}
                  style={{ '--task-dur': '4.8s', '--task-delay': '1.0s' } as React.CSSProperties}
                />
                <path
                  d="M 3 26 Q 16 21 30 26"
                  fill="none"
                  stroke="#0369a1"
                  strokeWidth="1.4"
                  strokeLinecap="round"
                  className={`task-write-stroke ${animPausedClass}`}
                  style={{ '--task-dur': '5.0s', '--task-delay': '1.5s' } as React.CSSProperties}
                />
                {/* Moving glowing marker tip */}
                <circle
                  cx="8"
                  cy="7"
                  r="2.4"
                  fill="#38bdf8"
                  filter="url(#task-micro-glow)"
                  className={`task-marker-tip ${animPausedClass}`}
                />
              </g>

              {/* (b) Main Agent: Wall Command Display live telemetry waveform bars */}
              <g transform="translate(550 116) skewY(12)">
                {[0, 1, 2, 3, 4, 5, 6].map((barIdx) => {
                  const x = 6 + barIdx * 7.5;
                  const heights = [10, 16, 12, 20, 14, 18, 9];
                  const h = heights[barIdx];
                  return (
                    <rect
                      key={`ma-bar-${barIdx}`}
                      x={x}
                      y={24 - h}
                      width="3.6"
                      height={h}
                      rx="1.2"
                      fill={barIdx % 2 === 0 ? '#38bdf8' : '#7dd3fc'}
                      fillOpacity="0.88"
                      className={`task-bar-pulse ${animPausedClass}`}
                      style={
                        {
                          '--task-dur': `${1.4 + (barIdx % 3) * 0.45}s`,
                          '--task-delay': `${(barIdx * 0.18).toFixed(2)}s`,
                        } as React.CSSProperties
                      }
                    />
                  );
                })}
                <line
                  x1="2"
                  y1="12"
                  x2="58"
                  y2="12"
                  stroke="#bae6fd"
                  strokeOpacity="0.55"
                  strokeWidth="1"
                  className={`task-radar-line ${animPausedClass}`}
                />
              </g>

              {/* (c) Researcher: North desk laptop doc-scanning radar sweep + indexing blips */}
              <g transform="translate(476 164)">
                <rect
                  x="0"
                  y="0"
                  width="18"
                  height="12"
                  rx="2"
                  fill="#083344"
                  fillOpacity="0.52"
                  stroke="#22d3ee"
                  strokeOpacity="0.7"
                  strokeWidth="0.9"
                />
                <line
                  x1="1"
                  y1="6"
                  x2="17"
                  y2="6"
                  stroke="#67e8f9"
                  strokeWidth="1.4"
                  filter="url(#task-micro-glow)"
                  className={`task-radar-line ${animPausedClass}`}
                />
                <circle
                  cx="5"
                  cy="4"
                  r="1.3"
                  fill="#a5f3fc"
                  className={`task-radar-blip ${animPausedClass}`}
                  style={{ '--task-delay': '0.1s' } as React.CSSProperties}
                />
                <circle
                  cx="12"
                  cy="8"
                  r="1.3"
                  fill="#22d3ee"
                  className={`task-radar-blip ${animPausedClass}`}
                  style={{ '--task-delay': '0.9s' } as React.CSSProperties}
                />
                <circle
                  cx="9"
                  cy="5.5"
                  r="1.2"
                  fill="#67e8f9"
                  className={`task-radar-blip ${animPausedClass}`}
                  style={{ '--task-delay': '1.6s' } as React.CSSProperties}
                />
              </g>

              {/* (d) Office Director: Center desk glowing cyan tablet holographic bars & routing pulse */}
              <g transform="translate(524 218)">
                <circle
                  cx="11"
                  cy="14"
                  r="10"
                  fill="none"
                  stroke="#38bdf8"
                  strokeWidth="1.2"
                  className={`task-dispatch-ripple ${animPausedClass}`}
                  style={{ '--task-delay': '0s' } as React.CSSProperties}
                />
                <circle
                  cx="11"
                  cy="14"
                  r="10"
                  fill="none"
                  stroke="#7dd3fc"
                  strokeWidth="1"
                  className={`task-dispatch-ripple ${animPausedClass}`}
                  style={{ '--task-delay': '1.4s' } as React.CSSProperties}
                />
                {[0, 1, 2, 3].map((idx) => (
                  <rect
                    key={`dir-bar-${idx}`}
                    x={3 + idx * 4.5}
                    y={10 - (idx % 2) * 3}
                    width="2.6"
                    height={9 + (idx % 2) * 3}
                    rx="1"
                    fill="#38bdf8"
                    filter="url(#task-micro-glow)"
                    className={`task-bar-pulse ${animPausedClass}`}
                    style={
                      {
                        '--task-dur': `${1.5 + idx * 0.28}s`,
                        '--task-delay': `${(idx * 0.2).toFixed(2)}s`,
                      } as React.CSSProperties
                    }
                  />
                ))}
              </g>

              {/* (e) Architect: West studio desk floating violet wireframe schema nodes */}
              <g transform="translate(278 248)">
                <g
                  className={`task-wireframe-node ${animPausedClass}`}
                  style={{ '--task-delay': '0s' } as React.CSSProperties}
                >
                  <line x1="7" y1="15" x2="21" y2="7" stroke="#a78bfa" strokeWidth="1.1" strokeOpacity="0.85" />
                  <line x1="21" y1="7" x2="34" y2="15" stroke="#c4b5fd" strokeWidth="1.1" strokeOpacity="0.85" />
                  <line x1="7" y1="15" x2="20" y2="23" stroke="#8b5cf6" strokeWidth="1.1" strokeOpacity="0.8" />
                  <line x1="20" y1="23" x2="34" y2="15" stroke="#a78bfa" strokeWidth="1.1" strokeOpacity="0.8" />
                  <rect x="3" y="12" width="7" height="6" rx="1.2" fill="#4c1d95" stroke="#c4b5fd" strokeWidth="1" />
                  <rect x="17" y="3" width="8" height="6" rx="1.2" fill="#5b21b6" stroke="#ddd6fe" strokeWidth="1" />
                  <rect x="30" y="12" width="7" height="6" rx="1.2" fill="#4c1d95" stroke="#c4b5fd" strokeWidth="1" />
                  <rect x="16" y="20" width="8" height="6" rx="1.2" fill="#6d28d9" stroke="#e9d5ff" strokeWidth="1" />
                </g>
              </g>

              {/* (f) Developer: South-West desk dark code monitor with typing syntax lines & cursor */}
              <g transform="translate(459 354) skewY(-18)">
                <rect x="0" y="0" width="24" height="17" rx="2" fill="#052e16" fillOpacity="0.72" stroke="#10b981" strokeWidth="0.9" />
                <rect
                  x="2.5"
                  y="3"
                  width="14"
                  height="1.8"
                  rx="0.8"
                  fill="#34d399"
                  className={`task-code-line ${animPausedClass}`}
                  style={{ '--task-dur': '2.4s', '--task-delay': '0s' } as React.CSSProperties}
                />
                <rect
                  x="4.5"
                  y="6.4"
                  width="16"
                  height="1.8"
                  rx="0.8"
                  fill="#6ee7b7"
                  className={`task-code-line ${animPausedClass}`}
                  style={{ '--task-dur': '2.9s', '--task-delay': '0.4s' } as React.CSSProperties}
                />
                <rect
                  x="4.5"
                  y="9.8"
                  width="11"
                  height="1.8"
                  rx="0.8"
                  fill="#10b981"
                  className={`task-code-line ${animPausedClass}`}
                  style={{ '--task-dur': '2.6s', '--task-delay': '0.8s' } as React.CSSProperties}
                />
                <rect
                  x="2.5"
                  y="13.2"
                  width="9"
                  height="1.8"
                  rx="0.8"
                  fill="#a7f3d0"
                  className={`task-code-line ${animPausedClass}`}
                  style={{ '--task-dur': '2.2s', '--task-delay': '1.2s' } as React.CSSProperties}
                />
                <rect
                  x="13"
                  y="12.9"
                  width="2.2"
                  height="2.5"
                  fill="#ecfdf5"
                  className={`task-code-cursor ${animPausedClass}`}
                />
              </g>

              {/* (g) Assessor: South-East desk clipboard sequential amber checkmarks + scan line */}
              <g transform="translate(669 361) skewY(16)">
                <rect x="0" y="0" width="22" height="24" rx="2.2" fill="#451a03" fillOpacity="0.45" stroke="#fbbf24" strokeOpacity="0.85" strokeWidth="1" />
                {[0, 1, 2].map((row) => {
                  const y = 5 + row * 6.5;
                  return (
                    <g key={`qa-row-${row}`}>
                      <path
                        d={`M 3.5 ${y} L 5.6 ${y + 2} L 9.2 ${y - 1.8}`}
                        fill="none"
                        stroke="#fde68a"
                        strokeWidth="1.6"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        className={`task-qa-tick ${animPausedClass}`}
                        style={{ '--task-delay': `${(row * 0.9).toFixed(2)}s` } as React.CSSProperties}
                      />
                      <line x1="11.5" y1={y} x2="18.5" y2={y} stroke="#fcd34d" strokeOpacity="0.65" strokeWidth="1.2" strokeLinecap="round" />
                    </g>
                  );
                })}
                <line
                  x1="1.5"
                  y1="10"
                  x2="20.5"
                  y2="10"
                  stroke="#fbbf24"
                  strokeOpacity="0.7"
                  strokeWidth="1"
                  className={`task-radar-line ${animPausedClass}`}
                />
              </g>

              {/* (h) Release Officer: East lounge briefcase Gate #8 pulsing shield & integrity ring */}
              <g transform="translate(700 245)">
                <circle
                  cx="16"
                  cy="16"
                  r="13"
                  fill="#e11d48"
                  fillOpacity="0.16"
                  stroke="#fb7185"
                  strokeWidth="1.3"
                  filter="url(#task-micro-glow)"
                  className={`task-shield-halo ${animPausedClass}`}
                />
                <path
                  d="M 16 7 L 23 10 L 22 17 C 21.5 20.6 19 23.2 16 24.5 C 13 23.2 10.5 20.6 10 17 L 9 10 Z"
                  fill="#4c0519"
                  fillOpacity="0.82"
                  stroke="#fda4af"
                  strokeWidth="1.2"
                  strokeLinejoin="round"
                />
                <rect x="13.5" y="15" width="5" height="4.2" rx="0.8" fill="#fbbf24" />
                <path
                  d="M 14.3 15 V 13.6 A 1.7 1.7 0 0 1 17.7 13.6 V 15"
                  fill="none"
                  stroke="#fde68a"
                  strokeWidth="1.1"
                  strokeLinecap="round"
                />
              </g>
            </svg>

            {/* Transparent Interactive Hover Hit-Zones (NO Circles, Text ONLY on Hover) */}
            {OFFICE_STATIONS.map((station) => {
              const isHovered = hoveredNodeId === station.agentId;
              return (
                <button
                  key={station.agentId}
                  type="button"
                  onClick={() => handleStationClick(station)}
                  onMouseEnter={() => openHover(station.agentId)}
                  onMouseLeave={scheduleHoverClose}
                  onFocus={() => openHover(station.agentId)}
                  onBlur={scheduleHoverClose}
                  aria-label={`${station.roleTitle} — ${station.taskJob}`}
                  className="absolute -translate-x-1/2 -translate-y-1/2 cursor-pointer bg-transparent border-0 rounded-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
                  style={{
                    left: `${station.leftPct}%`,
                    top: `${station.topPct}%`,
                    width: `${station.hitWidthPct}%`,
                    height: `${station.hitHeightPct}%`,
                    zIndex: isHovered ? 45 : 25,
                  }}
                />
              );
            })}

            {/* Full Specifications Hover Popover Card (Interactive & Scrollable while Hovered) */}
            {hoveredStation && hoveredSpecData && (
              <div
                onMouseEnter={() => openHover(hoveredStation.agentId)}
                onMouseLeave={scheduleHoverClose}
                style={{
                  ...getPopoverStyle(hoveredStation),
                  borderColor: `${stationAccent(hoveredStation.agentId)}c0`,
                  boxShadow: `0 20px 44px rgba(2, 6, 20, 0.72), 0 0 26px ${stationAccent(hoveredStation.agentId)}40`,
                }}
                className="w-[340px] sm:w-[390px] max-h-[380px] overflow-y-auto rounded-xl bg-[#06122c]/96 backdrop-blur-md border p-4 pointer-events-auto mesh-inspector-in text-[11px] leading-relaxed space-y-3"
              >
                {/* Header & Live Status */}
                <div className="flex items-start justify-between gap-2 pb-2.5 border-b border-white/10">
                  <div>
                    <p className="text-sm font-bold text-white flex items-center gap-1.5">
                      {hoveredStation.requiresApproval && (
                        <Lock className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                      )}
                      {hoveredStation.roleTitle}
                    </p>
                    <p className="text-[10.5px] font-mono text-slate-400 mt-0.5">
                      {hoveredStation.agentId} · {hoveredStation.zoneName}
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1.5 text-[10.5px] font-medium text-slate-200 shrink-0">
                    <span className={`w-2 h-2 rounded-full ${STATUS_DOT_COLOR[hoveredStation.statusTone]}`} />
                    {hoveredStation.statusLabel}
                  </span>
                </div>

                {/* Live Task & Animation */}
                <div>
                  <p className="text-xs font-semibold" style={{ color: stationAccent(hoveredStation.agentId) }}>
                    {hoveredStation.taskJob}
                  </p>
                  <p className="text-[10.5px] text-slate-400 mt-0.5 flex items-center gap-1">
                    <Activity className="w-3 h-3 text-slate-500 shrink-0" />
                    {hoveredStation.taskAnimationLabel}
                  </p>
                </div>

                {/* Live Model Routing, Latency/SLA & Cost */}
                {hoveredRoute && (
                  <div className="rounded-lg bg-[#0a1a3d]/90 border border-white/10 p-2.5 space-y-1.5">
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-sky-300 flex items-center gap-1">
                      <Cpu className="w-3 h-3" />
                      Live Model &amp; SLA ({hoveredRoute.workload})
                    </p>
                    <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-[10.5px] tabular-nums">
                      <div>
                        <span className="text-slate-400">Primary:</span>{' '}
                        <span className="text-white font-medium">{hoveredRoute.primaryModel}</span>
                      </div>
                      <div>
                        <span className="text-slate-400">Fallback:</span>{' '}
                        <span className="text-slate-200">{hoveredRoute.fallbackModel}</span>
                      </div>
                      <div className="flex items-center gap-1">
                        <Clock className="w-3 h-3 text-sky-300 shrink-0" />
                        <span className="text-slate-400">SLA:</span>{' '}
                        <span className="text-white">{hoveredRoute.maxLatencyMs.toLocaleString()} ms</span>
                      </div>
                      <div>
                        <span className="text-slate-400">Cost / 1M:</span>{' '}
                        <span className="text-white">${hoveredRoute.costPer1MTokens.toFixed(2)}</span>
                      </div>
                      <div>
                        <span className="text-slate-400">Traffic:</span>{' '}
                        <span className="text-sky-300 font-semibold">{hoveredRoute.trafficShare}%</span>
                      </div>
                      <div>
                        <span className="text-slate-400">Auto-Fallback:</span>{' '}
                        <span className={hoveredRoute.autoFallback ? 'text-emerald-300 font-medium' : 'text-slate-400'}>
                          {hoveredRoute.autoFallback ? 'Enabled' : 'Disabled'}
                        </span>
                      </div>
                    </div>
                  </div>
                )}

                {/* Routing Rules, Schemas & Parameters */}
                <div className="rounded-lg bg-[#091734]/90 border border-white/10 p-2.5 space-y-1.5 text-[10.5px]">
                  <p>
                    <span className="text-sky-300 font-semibold">Input schema: </span>
                    <span className="font-mono text-slate-200 break-words">{hoveredStation.inputSchema}</span>
                  </p>
                  <p>
                    <span className="text-emerald-300 font-semibold">Output schema: </span>
                    <span className="font-mono text-slate-200 break-words">{hoveredStation.outputSchema}</span>
                  </p>
                  <p>
                    <span className="text-amber-300 font-semibold">Routing rules: </span>
                    <span className="text-slate-200">{hoveredStation.routingRule}</span>
                  </p>
                  <p>
                    <span className="text-violet-300 font-semibold">Parameters: </span>
                    <span className="font-mono text-slate-300 break-words">{hoveredStation.parameters}</span>
                  </p>
                </div>

                {/* Complete Appendix A Verbatim Specification */}
                <div className="pt-2 border-t border-white/10 space-y-1.5 text-[10.5px]">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    Full Agent Specification
                  </p>
                  {[
                    ['Soul', hoveredSpecData.soul, 'text-slate-100'],
                    ['Job description', hoveredSpecData.jobDescription, 'text-slate-100'],
                    ['Model & settings', hoveredSpecData.modelSettings, 'text-sky-200'],
                    ['Tools', hoveredSpecData.tools, 'font-mono text-sky-200'],
                    ['Skills', hoveredSpecData.skills, 'font-mono text-slate-200'],
                    ['Memory', hoveredSpecData.memory, 'text-slate-200'],
                    ['MCP', hoveredSpecData.mcp, 'text-slate-200'],
                    ['Plugins', hoveredSpecData.plugins, 'text-slate-200'],
                    ['Integrations', hoveredSpecData.integrations, 'text-slate-200'],
                    ['CLI', hoveredSpecData.cli, 'font-mono text-slate-200'],
                    ['Connectors', hoveredSpecData.connectors, 'text-slate-200'],
                    ['API', hoveredSpecData.api, 'text-slate-200'],
                    ['Permissions', hoveredSpecData.permissions, 'text-amber-200'],
                    ['Output', hoveredSpecData.output, 'font-mono text-emerald-300'],
                    ['Success measure', hoveredSpecData.successMeasure, 'text-emerald-200'],
                    ['Never', hoveredSpecData.never, 'text-rose-200'],
                    ['First assignment', hoveredSpecData.firstAssignment, 'text-slate-200'],
                  ].map(([label, val, valClass]) => (
                    <div key={label} className="pb-1 border-b border-white/[0.05] last:border-b-0">
                      <span className="font-semibold text-slate-400">{label}: </span>
                      <span className={valClass}>{val}</span>
                    </div>
                  ))}
                </div>

                {!hoveredStation.isMain && !hoveredStation.isRequester && onInspectSpecialist && (
                  <button
                    type="button"
                    onClick={() => {
                      const sp = OPENCLAW_SPECIALISTS.find((s) => s.agentId === hoveredStation.agentId);
                      if (sp) onInspectSpecialist(sp);
                    }}
                    className="w-full py-1.5 rounded-lg bg-sky-500/20 border border-sky-400/40 text-sky-200 text-[11px] font-semibold hover:bg-sky-500/30 transition-colors"
                  >
                    Open Full Specification Drawer
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Minimal Toggle Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowReturnPaths((v) => !v)}
              className={`px-2.5 py-1 rounded-lg border font-medium transition-colors ${
                showReturnPaths
                  ? 'bg-emerald-500/15 border-emerald-400/35 text-emerald-200'
                  : 'bg-[#07122a] border-white/10 text-slate-400'
              }`}
            >
              {showReturnPaths ? 'Return Signals On' : 'Return Signals Off'}
            </button>
            <button
              type="button"
              onClick={() => setShowDeniedP2P((v) => !v)}
              className={`px-2.5 py-1 rounded-lg border font-medium transition-colors ${
                showDeniedP2P
                  ? 'bg-rose-500/15 border-rose-400/35 text-rose-200'
                  : 'bg-[#07122a] border-white/10 text-slate-400'
              }`}
            >
              {showDeniedP2P ? 'Denied P2P Shown' : 'Show Denied P2P'}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-slate-300">
            <span className="inline-flex items-center gap-1.5 text-rose-200">
              <ShieldCheck className="w-3.5 h-3.5 text-rose-300" />
              Direct P2P denied
            </span>
            <span className="inline-flex items-center gap-1.5 text-amber-200">
              <Lock className="w-3.5 h-3.5 text-amber-300" />
              Gate #8 approval required
            </span>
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
