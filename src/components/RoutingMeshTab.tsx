import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  GitBranch,
  Lock,
  Network,
  Route,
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
  requiresApproval?: boolean;
}

const MESH_EDGES: MeshEdge[] = [
  {
    id: 'main-director',
    from: 'main-agent',
    to: 'office-director',
    channel: 'Accepted Spec Handoff',
    artifact: 'accepted_instructions.md',
    policy: 'Central intake → planning hub',
  },
  {
    id: 'director-researcher',
    from: 'office-director',
    to: 'office-researcher',
    channel: 'sessions_spawn / sessions_send',
    artifact: '02_research.md, 02_integrations.json',
    policy: 'Read-only web & context7 MCP',
  },
  {
    id: 'director-architect',
    from: 'office-director',
    to: 'office-architect',
    channel: 'sessions_spawn / sessions_send',
    artifact: '03_design.md',
    policy: 'No exec · Mermaid & contracts',
  },
  {
    id: 'director-builder',
    from: 'office-director',
    to: 'office-builder',
    channel: 'sessions_spawn / sessions_send',
    artifact: 'workspace/product/, 04_build_notes.md',
    policy: 'Sandboxed exec · mock API tests',
  },
  {
    id: 'director-assessor',
    from: 'office-director',
    to: 'office-assessor',
    channel: 'sessions_spawn / sessions_send',
    artifact: '05_assessment.md, 05_verdict.json',
    policy: 'Independent QA · AC1–AC8 evidence',
  },
  {
    id: 'director-publisher',
    from: 'office-director',
    to: 'office-publisher',
    channel: 'sessions_spawn / sessions_send',
    artifact: '06_handover.md, ZIP package',
    policy: 'No message tool · human gate #8',
    requiresApproval: true,
  },
];

const MODEL_CHOICES = [
  'Gemini 2.5 Pro',
  'Gemini 2.5 Flash',
  'Claude 3.7 Sonnet',
  'GPT-4.1',
  'DeepSeek R1',
  'Llama 3.3 70B',
];

const ACCENT_RING: Record<OpenClawSpecialist['accent'], string> = {
  blue: 'border-sky-400/45 bg-sky-500/12',
  cyan: 'border-cyan-400/45 bg-cyan-500/12',
  violet: 'border-violet-400/45 bg-violet-500/12',
  emerald: 'border-emerald-400/45 bg-emerald-500/12',
  amber: 'border-amber-400/45 bg-amber-500/12',
  rose: 'border-rose-400/45 bg-rose-500/12',
};

export function RoutingMeshTab({
  routes,
  onUpdateRouteModel,
  onToggleFallback,
  onInspectSpecialist,
}: RoutingMeshTabProps) {
  const [selectedNodeId, setSelectedNodeId] = useState<string>('office-director');
  const [showBlockedLinks, setShowBlockedLinks] = useState(true);

  const director = useMemo(
    () => OPENCLAW_SPECIALISTS.find((s) => s.agentId === 'office-director'),
    []
  );
  const workers = useMemo(
    () => OPENCLAW_SPECIALISTS.filter((s) => s.agentId !== 'office-director'),
    []
  );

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

  const fallbackEnabledCount = routes.filter((r) => r.autoFallback).length;

  return (
    <div className="space-y-4">
      {/* Header panel */}
      <div className="panel-surface rounded-2xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-white flex items-center gap-2">
            <Network className="w-4 h-4 text-sky-400" />
            Routing Mesh
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            All inter-agent delegation routes through <span className="font-mono text-sky-300">office-director</span>. Direct specialist-to-specialist spawning is blocked by policy.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setShowBlockedLinks((v) => !v)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
              showBlockedLinks
                ? 'bg-rose-500/15 border-rose-400/35 text-rose-200'
                : 'bg-[#07122a] border-white/15 text-slate-300 hover:text-white'
            }`}
          >
            {showBlockedLinks ? 'Showing Denied Direct Paths' : 'Show Denied Direct Paths'}
          </button>
          <span className="px-3 py-1.5 rounded-lg text-xs bg-[#07122a] border border-white/10 text-slate-300 tabular-nums">
            {fallbackEnabledCount} / {routes.length} auto-fallbacks active
          </span>
        </div>
      </div>

      {/* Topology Mesh Canvas + Inspector */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        <div className="xl:col-span-8 panel-surface rounded-2xl p-5">
          <div className="flex flex-col items-center">
            {/* Tier 1: Main Agent */}
            <button
              type="button"
              onClick={() => setSelectedNodeId('main-agent')}
              className={`w-full max-w-sm rounded-xl border px-4 py-3 text-left transition-all ${
                selectedNodeId === 'main-agent'
                  ? 'border-sky-400 bg-sky-500/15 shadow-lg shadow-sky-500/10'
                  : 'border-white/12 bg-[#07122a]/85 hover:border-sky-400/45'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-white">Main Agent (Central UI)</span>
                <span className="text-[10.5px] font-mono text-sky-300">intake &amp; report</span>
              </div>
              <p className="text-[11px] text-slate-400 mt-1">
                Preserves original input, enhances instructions, manages optional integrations, and presents final deliverables.
              </p>
            </button>

            {/* Connector */}
            <div className="flex flex-col items-center my-1.5">
              <div className="w-px h-5 bg-gradient-to-b from-sky-400 to-cyan-400" />
              <span className="text-[10px] font-mono text-sky-300/90 px-2 py-0.5 rounded bg-[#07122a] border border-sky-400/25">
                accepted requirements
              </span>
              <div className="w-px h-5 bg-gradient-to-b from-cyan-400 to-sky-400" />
            </div>

            {/* Tier 2: Office Director Hub */}
            {director && (
              <button
                type="button"
                onClick={() => setSelectedNodeId(director.agentId)}
                className={`w-full max-w-md rounded-xl border px-4 py-3.5 text-left transition-all ${
                  selectedNodeId === director.agentId
                    ? 'border-sky-400 bg-sky-500/18 shadow-lg shadow-sky-500/15'
                    : `${ACCENT_RING[director.accent]} hover:border-sky-400`
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <GitBranch className="w-4 h-4 text-sky-300 shrink-0" />
                    <span className="text-sm font-semibold text-white">{director.name}</span>
                  </div>
                  <span className="text-[10.5px] font-mono text-sky-200">{director.agentId}</span>
                </div>
                <p className="text-[11px] text-slate-300 mt-1">
                  Only agent authorized for <span className="font-mono text-sky-200">sessions_spawn</span>, <span className="font-mono text-sky-200">sessions_yield</span>, and <span className="font-mono text-sky-200">sessions_send</span>.
                </p>
              </button>
            )}

            {/* Hub fan-out lines */}
            <div className="w-full max-w-3xl relative my-2">
              <div className="mx-auto w-px h-4 bg-sky-400/60" />
              <div className="hidden sm:block h-px bg-gradient-to-r from-transparent via-sky-400/60 to-transparent w-[84%] mx-auto" />
              <div className="hidden sm:grid grid-cols-5 gap-2.5">
                {workers.map((w) => (
                  <div key={w.agentId} className="flex justify-center">
                    <div
                      className={`w-px h-4 ${
                        selectedNodeId === w.agentId ? 'bg-sky-300' : 'bg-sky-400/45'
                      }`}
                    />
                  </div>
                ))}
              </div>
            </div>

            {/* Tier 3: Specialist Workers */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 w-full">
              {workers.map((worker) => {
                const isSelected = selectedNodeId === worker.agentId;
                const edge = MESH_EDGES.find((e) => e.to === worker.agentId);
                return (
                  <button
                    key={worker.agentId}
                    type="button"
                    onClick={() => setSelectedNodeId(worker.agentId)}
                    className={`rounded-xl border p-3 text-left transition-all flex flex-col justify-between ${
                      isSelected
                        ? 'border-sky-400 bg-sky-500/18 shadow-md shadow-sky-500/15'
                        : `${ACCENT_RING[worker.accent]} hover:border-sky-300/60`
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-xs font-semibold text-white leading-snug">
                          {worker.name}
                        </span>
                        {edge?.requiresApproval && (
                          <Lock className="w-3 h-3 text-amber-300 shrink-0" />
                        )}
                      </div>
                      <p className="text-[10px] font-mono text-slate-300 mt-0.5 truncate">
                        {worker.agentId}
                      </p>
                    </div>
                    <div className="mt-2.5 pt-2 border-t border-white/10">
                      <p className="text-[10px] text-slate-300 line-clamp-2">
                        {worker.output}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Denied peer-to-peer notice */}
            {showBlockedLinks && (
              <div className="mt-4 w-full rounded-xl border border-dashed border-rose-400/35 bg-rose-500/[0.06] px-3.5 py-2.5 flex items-center justify-between gap-2 text-[11px] text-rose-200">
                <span className="flex items-center gap-2">
                  <ShieldCheck className="w-3.5 h-3.5 shrink-0 text-rose-300" />
                  Direct peer-to-peer routes between specialist workers are denied by OpenClaw tool policy.
                </span>
                <span className="font-mono text-[10px] text-rose-300 whitespace-nowrap">DENY P2P</span>
              </div>
            )}

            {/* Gate 8 release bar */}
            <div className="mt-3 w-full rounded-xl border border-amber-400/30 bg-amber-500/[0.08] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <span className="text-amber-200 flex items-center gap-2 font-medium">
                <Lock className="w-3.5 h-3.5 shrink-0 text-amber-300" />
                Stage 8 Human Release Gate blocks external sends &amp; ZIP publishing without explicit approval.
              </span>
              <span className="font-mono text-[10px] text-amber-300">APPROVAL REQUIRED</span>
            </div>
          </div>
        </div>

        {/* Route Inspector Panel */}
        <div className="xl:col-span-4 panel-surface rounded-2xl p-5 flex flex-col justify-between gap-4">
          <div className="space-y-4">
            <div>
              <p className="text-[11px] font-medium text-sky-300 uppercase tracking-wider">
                Selected Route
              </p>
              <h3 className="text-base font-semibold text-white mt-1">
                {activeSpecialist ? activeSpecialist.name : 'Main Agent (Central UI)'}
              </h3>
              <p className="text-[11px] font-mono text-slate-400 mt-0.5">
                {selectedNodeId}
              </p>
            </div>

            {activeEdge && (
              <div className="rounded-xl bg-[#07122a]/90 border border-white/10 p-3.5 space-y-2.5 text-xs">
                <div className="flex items-center gap-2 text-slate-200 font-medium">
                  <span className="font-mono text-sky-300">{activeEdge.from}</span>
                  <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                  <span className="font-mono text-emerald-300">{activeEdge.to}</span>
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
              <div className="space-y-2 text-[12px]">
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
          <span className="text-[11px] text-emerald-300 flex items-center gap-1.5">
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
                <tr key={rt.id} className="hover:bg-white/[0.03]">
                  <td className="px-5 py-3 font-semibold text-white">{rt.workload}</td>
                  <td className="px-4 py-3">
                    <select
                      aria-label={`Primary model for ${rt.workload}`}
                      value={rt.primaryModel}
                      onChange={(e) => onUpdateRouteModel(rt.id, e.target.value)}
                      className="bg-[#07122a] border border-white/15 rounded-lg px-2.5 py-1.5 text-xs text-slate-100 focus:outline-none focus:border-sky-400"
                    >
                      {MODEL_CHOICES.map((m) => (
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
