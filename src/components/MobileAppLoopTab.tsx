import React, { useEffect, useState } from 'react';
import {
  Activity,
  CheckCircle2,
  Play,
  RotateCcw,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import {
  MOBILE_APP_MODULES,
  MOBILE_BUILD_LOOP_STEPS,
  type MobileAppConfig,
  type MobileAppIntegration,
  type MobileAppModule,
} from '../data/mobileAppSpecData';
import type { ModelRoute } from '../types';

interface MobileAppLoopTabProps {
  config: MobileAppConfig;
  integrations: MobileAppIntegration[];
  routes: ModelRoute[];
  onUpdateRouteModel: (id: string, model: string) => void;
  onToggleFallback: (id: string) => void;
  onInspectModule: (mod: MobileAppModule) => void;
}

const ACCENT_COLORS: Record<MobileAppModule['accent'], string> = {
  blue: '#60a5fa',
  cyan: '#22d3ee',
  violet: '#a78bfa',
  emerald: '#34d399',
  amber: '#fbbf24',
  rose: '#fb7185',
};

const MODEL_CHOICES = [
  'gemini-helium',
  'gemini-4-neon',
  'gemini-4-carbon',
  'gemini-3.5-flash-lite',
  'claude-sonnet-4',
  'gpt-4.1',
];

export function MobileAppLoopTab({
  config,
  integrations,
  routes,
  onUpdateRouteModel,
  onToggleFallback,
  onInspectModule,
}: MobileAppLoopTabProps) {
  const [simRunning, setSimRunning] = useState(false);
  const [activeStepIdx, setActiveStepIdx] = useState(0);
  const [traceLog, setTraceLog] = useState<string[]>([
    `[${config.bundleId}] Ready to simulate Android API ${config.minAndroidApi}+ & iOS ${config.minIosVersion}+ build cycle.`,
  ]);

  useEffect(() => {
    if (simRunning) return;
    setTraceLog([
      `[${config.bundleId}] Ready to simulate Android API ${config.minAndroidApi}+ & iOS ${config.minIosVersion}+ build cycle (${integrations.filter((i) => i.enabled).length} SDKs active).`,
    ]);
  }, [config.bundleId, config.minAndroidApi, config.minIosVersion, integrations, simRunning]);

  useEffect(() => {
    if (!simRunning) return;
    const step = MOBILE_BUILD_LOOP_STEPS[activeStepIdx];
    const timer = window.setTimeout(() => {
      setTraceLog((prev) => [
        `Stage ${step.step}/8 · ${step.label}: ${step.desc}`,
        ...prev.slice(0, 7),
      ]);
      if (activeStepIdx < MOBILE_BUILD_LOOP_STEPS.length - 1) {
        setActiveStepIdx((i) => i + 1);
      } else {
        setSimRunning(false);
        setTraceLog((prev) => [
          `[${config.bundleId}] Build cycle complete — AAB & IPA staged; paused at Gate #6 before store submission.`,
          ...prev.slice(0, 7),
        ]);
      }
    }, 650);
    return () => window.clearTimeout(timer);
  }, [simRunning, activeStepIdx, config.bundleId]);

  const activeStep = MOBILE_BUILD_LOOP_STEPS[activeStepIdx];
  const activeModuleIds = new Set<string>(activeStep.moduleIds);

  return (
    <div className="space-y-4">
      <div className="panel-surface rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-white">
            Android &amp; Apple App Build &amp; Release Loop
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            One unified agentic workflow taking your mobile brief through UX, architecture, native APIs, device testing, store compliance, and signed Play Store / App Store delivery.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500/12 border border-emerald-400/30 text-[11px] font-medium text-emerald-200">
            <ShieldCheck className="w-3.5 h-3.5" />
            {config.techStack}
          </span>
          <button
            type="button"
            disabled={simRunning}
            onClick={() => {
              setActiveStepIdx(0);
              setTraceLog([`[${config.bundleId}] Starting simulated dual-platform build cycle...`]);
              setSimRunning(true);
            }}
            className="px-4 py-2 rounded-lg text-xs font-semibold bg-gradient-to-r from-blue-600 to-sky-500 text-white hover:brightness-110 disabled:opacity-50 inline-flex items-center gap-1.5"
          >
            <Play className="w-3.5 h-3.5" />
            {simRunning ? `Step ${activeStep.step}/8...` : 'Simulate Build Cycle'}
          </button>
          <button
            type="button"
            onClick={() => {
              setSimRunning(false);
              setActiveStepIdx(0);
              setTraceLog([`[${config.bundleId}] Trace reset. Ready for next build simulation.`]);
            }}
            className="px-3 py-2 rounded-lg text-xs font-medium bg-[#0e1f44] border border-white/15 text-slate-200 hover:bg-white/10 inline-flex items-center gap-1"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Reset
          </button>
        </div>
      </div>

      {/* Main Visual + Live Build Trace */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <div className="xl:col-span-2 panel-surface rounded-2xl p-5 flex flex-col gap-4">
          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-300 font-medium inline-flex items-center gap-1.5">
              <Smartphone className="w-4 h-4 text-sky-300" />
              Dual-Platform Release Topology (Android + iOS)
            </span>
            <span className="font-mono text-sky-300">{config.releaseTrack}</span>
          </div>

          <div className="rounded-xl bg-[#050d20] border border-sky-400/20 p-3 overflow-x-auto">
            <svg
              viewBox="0 0 820 340"
              className="w-full min-w-[620px] h-auto select-none"
              role="img"
              aria-label="Android and Apple app build and release loop diagram"
            >
              <defs>
                <radialGradient id="maCoreGlow" cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.32" />
                  <stop offset="70%" stopColor="#0284c7" stopOpacity="0.08" />
                  <stop offset="100%" stopColor="#0284c7" stopOpacity="0" />
                </radialGradient>
              </defs>

              <circle cx="410" cy="170" r="145" fill="url(#maCoreGlow)" />

              {/* Left: Product Brief */}
              <line x1="128" y1="170" x2="262" y2="170" stroke="#38bdf8" strokeWidth="2.5" strokeDasharray="6 6" />
              <g transform="translate(26, 122)">
                <rect width="102" height="96" rx="14" fill="#0b1a3a" stroke="#38bdf8" strokeOpacity="0.5" strokeWidth="1.5" />
                <circle cx="51" cy="34" r="16" fill="#0284c7" fillOpacity="0.25" stroke="#7dd3fc" />
                <text x="51" y="39" textAnchor="middle" fill="#e0f2fe" fontSize="11" fontWeight="700">APP</text>
                <text x="51" y="68" textAnchor="middle" fill="#f8fafc" fontSize="11.5" fontWeight="700">App Brief</text>
                <text x="51" y="83" textAnchor="middle" fill="#94a3b8" fontSize="9.5">6 Skills Applied</text>
              </g>

              {/* Right: Dual Store Output */}
              <line x1="558" y1="126" x2="684" y2="108" stroke="#34d399" strokeWidth="2.2" strokeDasharray="6 6" />
              <line x1="558" y1="214" x2="684" y2="232" stroke="#60a5fa" strokeWidth="2.2" strokeDasharray="6 6" />

              <g transform="translate(684, 64)">
                <rect width="112" height="84" rx="14" fill="#06211c" stroke="#34d399" strokeOpacity="0.55" strokeWidth="1.5" />
                <text x="56" y="30" textAnchor="middle" fill="#6ee7b7" fontSize="10.5" fontWeight="700">ANDROID</text>
                <text x="56" y="49" textAnchor="middle" fill="#ffffff" fontSize="11.5" fontWeight="700">Google Play</text>
                <text x="56" y="66" textAnchor="middle" fill="#94a3b8" fontSize="9" fontFamily="monospace">AAB · API {config.minAndroidApi}+</text>
              </g>

              <g transform="translate(684, 192)">
                <rect width="112" height="84" rx="14" fill="#0b1a3a" stroke="#60a5fa" strokeOpacity="0.55" strokeWidth="1.5" />
                <text x="56" y="30" textAnchor="middle" fill="#93c5fd" fontSize="10.5" fontWeight="700">APPLE iOS</text>
                <text x="56" y="49" textAnchor="middle" fill="#ffffff" fontSize="11.5" fontWeight="700">App Store</text>
                <text x="56" y="66" textAnchor="middle" fill="#94a3b8" fontSize="9" fontFamily="monospace">IPA · iOS {config.minIosVersion}+</text>
              </g>

              {/* Outer Loop Ring */}
              <circle cx="410" cy="170" r="134" fill="none" stroke="#1e3a8a" strokeWidth="2" />
              <circle cx="410" cy="170" r="134" fill="none" stroke="#38bdf8" strokeWidth="2.5" strokeDasharray="16 14" opacity="0.65" />

              {MOBILE_BUILD_LOOP_STEPS.map((st, idx) => {
                const angle = ((idx * 45) - 90) * (Math.PI / 180);
                const cx = 410 + Math.cos(angle) * 134;
                const cy = 170 + Math.sin(angle) * 134;
                const isActive = idx === activeStepIdx;
                const isPast = simRunning && idx < activeStepIdx;
                return (
                  <g
                    key={st.key}
                    onClick={() => {
                      if (!simRunning) setActiveStepIdx(idx);
                    }}
                    className="cursor-pointer"
                  >
                    <circle
                      cx={cx}
                      cy={cy}
                      r={isActive ? 23 : 18}
                      fill={isActive ? '#0284c7' : isPast ? '#065f46' : '#0a1836'}
                      stroke={isActive ? '#bae6fd' : isPast ? '#34d399' : '#38bdf8'}
                      strokeOpacity={isActive ? 1 : 0.45}
                      strokeWidth={isActive ? 2.5 : 1.4}
                    />
                    <text x={cx} y={cy - 2} textAnchor="middle" fill="#ffffff" fontSize="9" fontWeight="700">
                      {st.step}
                    </text>
                    <text x={cx} y={cy + 8} textAnchor="middle" fill="#e2e8f0" fontSize="6.9" fontWeight="600">
                      {st.label}
                    </text>
                  </g>
                );
              })}

              {/* Center Mobile App Core */}
              <circle cx="410" cy="170" r="76" fill="#0a193b" stroke="#38bdf8" strokeWidth="2.2" />
              <circle cx="410" cy="170" r="66" fill="none" stroke="#38bdf8" strokeOpacity="0.25" strokeDasharray="4 4" />
              <text x="410" y="150" textAnchor="middle" fill="#38bdf8" fontSize="9.5" fontWeight="700">
                ANDROID &amp; APPLE
              </text>
              <text x="410" y="168" textAnchor="middle" fill="#ffffff" fontSize="13.5" fontWeight="800">
                APP CORE
              </text>
              <text x="410" y="186" textAnchor="middle" fill="#94a3b8" fontSize="8.5" fontFamily="monospace">
                {config.bundleId.slice(0, 22)}
              </text>
              <text x="410" y="204" textAnchor="middle" fill="#34d399" fontSize="9" fontWeight="600">
                Step {activeStep.step}: {activeStep.label}
              </text>

              <text x="410" y="330" textAnchor="middle" fill="#64748b" fontSize="10">
                Click any step (1–8) to inspect · Gate #6 required before Google Play / App Store Production submit
              </text>
            </svg>
          </div>

          <div className="rounded-xl bg-[#07122a] border border-white/[0.08] p-3.5 flex items-start gap-3">
            <Activity className="w-4 h-4 text-sky-300 shrink-0 mt-0.5" />
            <div className="text-xs">
              <p className="font-semibold text-white">
                Step {activeStep.step} — {activeStep.label}
              </p>
              <p className="text-slate-300 mt-0.5">{activeStep.desc}</p>
            </div>
          </div>
        </div>

        <aside className="panel-surface rounded-2xl p-5 flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-white inline-flex items-center gap-1.5">
              <Smartphone className="w-4 h-4 text-sky-300" />
              Build &amp; Release Trace
            </h3>
            <span className="text-[11px] font-mono text-slate-400">Preview</span>
          </div>
          <div className="flex-1 rounded-xl bg-[#07122a] border border-white/[0.08] p-3 space-y-2 max-h-[300px] overflow-y-auto font-mono text-[11px]">
            {traceLog.map((line, i) => (
              <div
                key={i}
                className={`p-2 rounded-lg border ${
                  i === 0
                    ? 'bg-sky-500/10 border-sky-400/35 text-sky-100'
                    : 'bg-white/[0.02] border-white/[0.05] text-slate-400'
                }`}
              >
                {line}
              </div>
            ))}
          </div>
          <div className="rounded-xl bg-[#07122a] border border-emerald-400/20 p-3 text-[11.5px] text-slate-300 space-y-1">
            <p className="font-semibold text-emerald-300 inline-flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5" /> Dual-Store Safety Baseline
            </p>
            <p>Android: <strong className="text-white">API {config.minAndroidApi}+ (AAB)</strong></p>
            <p>Apple iOS: <strong className="text-white">iOS {config.minIosVersion}+ (IPA)</strong></p>
            <p>Active SDKs: <strong className="text-sky-300">{integrations.filter((i) => i.enabled).length} / {integrations.length}</strong></p>
            <p className="text-slate-400">Production submission locked at Gate #6.</p>
          </div>
        </aside>
      </div>

      {/* 6 Internal Mobile App Architecture Modules */}
      <section className="panel-surface rounded-2xl p-5 space-y-3">
        <div>
          <h3 className="text-sm font-semibold text-white">
            Core Mobile App Architecture Modules (6)
          </h3>
          <p className="text-xs text-slate-400 mt-0.5">
            Active module(s) highlight for the selected build step. Each card shows how many enabled SDK integrations bind to it.
          </p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
          {MOBILE_APP_MODULES.map((mod) => {
            const isActiveMod = activeModuleIds.has(mod.moduleId);
            const boundActive = integrations.filter(
              (ig) => ig.enabled && ig.targetModules.includes(mod.moduleId)
            ).length;
            return (
              <button
                key={mod.id}
                type="button"
                onClick={() => onInspectModule(mod)}
                className={`text-left rounded-xl border p-4 transition-all space-y-2 ${
                  isActiveMod
                    ? 'bg-sky-500/10 border-sky-400/55 ring-1 ring-sky-400/35'
                    : 'bg-[#07122a] border-white/[0.08] hover:border-sky-400/45'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[11px]" style={{ color: ACCENT_COLORS[mod.accent] }}>
                    {mod.moduleId}
                  </span>
                  <span className="text-[10.5px] font-mono text-emerald-300/90">
                    {boundActive} SDK{boundActive === 1 ? '' : 's'} on
                  </span>
                </div>
                <h4 className="text-sm font-bold text-white">{mod.name}</h4>
                <p className="text-[11.5px] text-slate-400 leading-relaxed">{mod.description}</p>
                <p className="text-[10.5px] text-amber-200/90">Guardrail: {mod.guardrail}</p>
              </button>
            );
          })}
        </div>
      </section>

      {/* Live Model Routing Table */}
      <section className="panel-surface rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-white/[0.08]">
          <h3 className="text-sm font-semibold text-white">
            Primary &amp; Fallback Model Routing
          </h3>
          <p className="text-xs text-slate-400 mt-0.5">
            Configures the models driving app code generation, UX review, and store-compliance auditing.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-white/[0.08] text-slate-400 font-medium">
                <th className="px-5 py-3 text-center">Workload</th>
                <th className="px-4 py-3 text-center">Primary Model</th>
                <th className="px-4 py-3 text-center">Fallback Model</th>
                <th className="px-4 py-3 text-center">Max Latency</th>
                <th className="px-5 py-3 text-center">Auto-Fallback</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06]">
              {routes.map((route) => (
                <tr key={route.id} className="hover:bg-white/[0.03]">
                  <td className="px-5 py-3 font-medium text-white">{route.workload}</td>
                  <td className="px-4 py-3">
                    <select
                      value={route.primaryModel}
                      onChange={(e) => onUpdateRouteModel(route.id, e.target.value)}
                      className="px-2.5 py-1.5 rounded-lg bg-[#07122a] border border-white/15 text-xs text-sky-200 focus:outline-none focus:border-sky-400"
                    >
                      {[route.primaryModel, ...MODEL_CHOICES.filter((m) => m !== route.primaryModel)].map(
                        (m) => (
                          <option key={m} value={m}>
                            {m}
                          </option>
                        )
                      )}
                    </select>
                  </td>
                  <td className="px-4 py-3 font-mono text-slate-300">{route.fallbackModel}</td>
                  <td className="px-4 py-3 text-slate-400 tabular-nums">{route.maxLatencyMs}ms</td>
                  <td className="px-5 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => onToggleFallback(route.id)}
                      className={`px-3 py-1 rounded-lg text-[11px] font-semibold border transition-colors ${
                        route.autoFallback
                          ? 'bg-emerald-500/20 border-emerald-400/40 text-emerald-200'
                          : 'bg-[#07122a] border-white/15 text-slate-400'
                      }`}
                    >
                      {route.autoFallback ? 'Enabled' : 'Manual'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
