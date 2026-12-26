import React, { useEffect, useState } from 'react';
import {
  BookOpen,
  Download,
  FileText,
  Loader2,
  X,
} from 'lucide-react';
import {
  INITIAL_INQUIRY_ACS,
  INITIAL_MEMORY_LAYERS,
  INITIAL_WORKFLOW_GATES,
  MANDATORY_DIRECTIVES,
  OPENCLAW_SPECIALISTS,
} from '../data/openClawSpecData';

export const INSTRUCTIONS_PDF_FILENAME =
  'Multi_Agent_Project_Application_Complete_Instructions.pdf';

export async function fetchInstructionsPdfBlob(): Promise<Blob> {
  const candidates = [
    '/api/instructions-pdf?download=1',
    `/${INSTRUCTIONS_PDF_FILENAME}`,
  ];
  let lastError = 'Unable to load the PDF file.';
  for (const url of candidates) {
    try {
      const res = await fetch(url, { cache: 'no-store' });
      if (res.ok) {
        const buffer = await res.arrayBuffer();
        const header = new TextDecoder('ascii').decode(buffer.slice(0, 5));
        if (header.startsWith('%PDF-')) {
          return new Blob([buffer], { type: 'application/pdf' });
        }
        lastError = 'Server did not return a valid PDF document.';
      } else {
        lastError = `Request failed (${res.status}).`;
      }
    } catch (err: any) {
      lastError = err?.message || lastError;
    }
  }
  throw new Error(lastError);
}

export async function triggerInstructionsPdfDownload(): Promise<void> {
  const blob = await fetchInstructionsPdfBlob();
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = INSTRUCTIONS_PDF_FILENAME;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
}

interface InstructionsPdfModalProps {
  open: boolean;
  onClose: () => void;
}

export function InstructionsPdfModal({ open, onClose }: InstructionsPdfModalProps) {
  const [viewMode, setViewMode] = useState<'guide' | 'pdf'>('guide');
  const [pdfBlobUrl, setPdfBlobUrl] = useState<string | null>(null);
  const [loadingPdf, setLoadingPdf] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open || viewMode !== 'pdf' || pdfBlobUrl) return;
    let cancelled = false;
    setLoadingPdf(true);
    setErrorMsg(null);
    fetchInstructionsPdfBlob()
      .then((blob) => {
        if (cancelled) return;
        const url = URL.createObjectURL(blob);
        setPdfBlobUrl(url);
      })
      .catch((err: any) => {
        if (!cancelled) {
          setErrorMsg(err?.message || 'Failed to load PDF preview.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingPdf(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, viewMode, pdfBlobUrl]);

  useEffect(() => {
    return () => {
      if (pdfBlobUrl) URL.revokeObjectURL(pdfBlobUrl);
    };
  }, [pdfBlobUrl]);

  if (!open) return null;

  const handleDownload = async () => {
    setDownloading(true);
    setErrorMsg(null);
    try {
      await triggerInstructionsPdfDownload();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not download the PDF.');
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-slate-950/80 backdrop-blur-xs">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Multi-Agent Project Application Complete Instructions"
        className="w-full max-w-5xl h-[88vh] rounded-2xl bg-[#0a1632] border border-sky-400/30 shadow-2xl flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-white/[0.08] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <FileText className="w-5 h-5 text-sky-300 shrink-0" />
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-semibold text-white truncate">
                Multi-Agent Project Application — Complete Instructions
              </h2>
              <p className="text-[11px] text-slate-400 truncate">
                24-page PDF blueprint · Dashboard placement guide · Tabs A–H · 7 OpenClaw specialists · Project Scout Agent
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 p-0.5 rounded-lg bg-[#07122a] border border-white/10">
              <button
                type="button"
                onClick={() => setViewMode('guide')}
                className={`px-2.5 py-1 rounded-md text-xs font-medium inline-flex items-center gap-1 ${
                  viewMode === 'guide'
                    ? 'bg-sky-500/25 text-white'
                    : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                <BookOpen className="w-3.5 h-3.5" /> Read Guide
              </button>
              <button
                type="button"
                onClick={() => setViewMode('pdf')}
                className={`px-2.5 py-1 rounded-md text-xs font-medium inline-flex items-center gap-1 ${
                  viewMode === 'pdf'
                    ? 'bg-sky-500/25 text-white'
                    : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                <FileText className="w-3.5 h-3.5" /> PDF Viewer
              </button>
            </div>

            <button
              type="button"
              onClick={handleDownload}
              disabled={downloading}
              className="px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-gradient-to-r from-blue-600 to-sky-500 text-white hover:brightness-110 disabled:opacity-55 inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              {downloading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Download className="w-3.5 h-3.5" />
              )}
              {downloading ? 'Downloading…' : 'Download PDF'}
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close instructions viewer"
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {errorMsg && (
          <div className="mx-5 mt-3 rounded-lg px-3.5 py-2 bg-rose-500/10 border border-rose-400/35 text-xs text-rose-200">
            {errorMsg} — Use the <strong>Read Guide</strong> tab to inspect all instructions directly.
          </div>
        )}

        {/* Body */}
        {viewMode === 'pdf' ? (
          <div className="flex-1 min-h-0 p-4 flex flex-col gap-2">
            {loadingPdf ? (
              <div className="flex-1 flex flex-col items-center justify-center gap-2 text-slate-300 text-xs">
                <Loader2 className="w-6 h-6 text-sky-400 animate-spin" />
                Loading 24-page PDF preview…
              </div>
            ) : pdfBlobUrl ? (
              <object
                data={pdfBlobUrl}
                type="application/pdf"
                className="w-full h-full rounded-xl border border-white/10 bg-white"
              >
                <div className="w-full h-full rounded-xl bg-[#07122a] border border-white/10 flex flex-col items-center justify-center gap-3 p-6 text-center">
                  <FileText className="w-8 h-8 text-sky-300" />
                  <p className="text-sm text-white font-semibold">
                    Your browser blocked inline PDF rendering.
                  </p>
                  <p className="text-xs text-slate-400 max-w-md">
                    Click <strong>Download PDF</strong> above to save the 24-page file directly, or switch to <strong>Read Guide</strong> to view the entire specification right here.
                  </p>
                </div>
              </object>
            ) : null}
          </div>
        ) : (
          <div className="flex-1 min-h-0 overflow-y-auto px-5 py-5 space-y-5 text-xs text-slate-200 leading-relaxed">
            {/* Slot-by-Slot Dashboard Placement Blueprint */}
            <section className="rounded-xl bg-[#07122a] border border-sky-400/25 p-4 space-y-2.5">
              <h3 className="text-sm font-semibold text-sky-200">
                1. Dashboard Page Placement Blueprint (How to Place All Content)
              </h3>
              <ul className="space-y-1.5 list-disc pl-5 text-slate-300">
                <li>
                  <strong className="text-white">Slot 1 — App Shell:</strong> Left Sidebar (<code className="text-sky-300">w-64</code> on desktop, drawer on mobile) + fluid right <code className="text-sky-300">&lt;main&gt;</code> with centered <code className="text-sky-300">max-w-[1440px] mx-auto space-y-5</code>.
                </li>
                <li>
                  <strong className="text-white">Slot 2 — Top Hero Banner:</strong> Full-width <code className="text-sky-300">rounded-2xl</code> banner with <code className="text-sky-300">HeroBannerBackdrop</code> SVG, H1 title + subtitle on left, <strong>Page Instructions PDF</strong> + <strong>New Application</strong> buttons on right.
                </li>
                <li>
                  <strong className="text-white">Slot 3 — Tab Bar (A–H):</strong> Single scrollable horizontal row inside <code className="text-sky-300">.panel-surface rounded-2xl p-1.5</code> with <code className="text-sky-300">min-w-max</code> so labels never wrap.
                </li>
                <li>
                  <strong className="text-white">Slot 4 — Active Tab Body:</strong> Only the active tab mounts below the bar. Tab H stacks <strong>Project Scout Agent</strong> directly above the filter bar and 2-column project card grid (<code className="text-sky-300">grid-cols-1 lg:grid-cols-2</code>).
                </li>
                <li>
                  <strong className="text-white">Slot 5 — Shared Overlays:</strong> Right-docked Specialist Specification drawer (<code className="text-sky-300">max-w-lg</code>) and centered New Application Modal (<code className="text-sky-300">max-w-xl</code>).
                </li>
                <li>
                  <strong className="text-white">Slot 6 — Responsive Grids:</strong> 1 column on mobile (&lt;768px), 2 columns on tablet/laptop, and asymmetric split panes (<code className="text-sky-300">lg:col-span-4 / lg:col-span-8</code> in Metrics of Completion; <code className="text-sky-300">xl:col-span-5 / xl:col-span-7</code> in OutputTab) on desktop.
                </li>
              </ul>
            </section>

            {/* Tabs A–H */}
            <section className="rounded-xl bg-[#07122a] border border-white/10 p-4 space-y-2.5">
              <h3 className="text-sm font-semibold text-white">
                2. Workspace Tabs (A–H) &amp; Core Features
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {[
                  ['A. User Input', 'Immutable raw brief, standardized draft, diff viewer, version history, Generate Tailored App (blueprint API), Reset to Reference, and Q1–Q7 Integration Advisor.'],
                  ['B. Routing Mesh', 'Interactive isometric 3D office diorama with seated Deployer, animated floor bus, 9 actor hover specs, dispatch simulator, and live /api/routes matrix.'],
                  ['C. Live Staging', 'Animated 10-stage rail, Metrics of Completion ring & breakdown bars (Stages 1–10, Pre-Release 1–7, AC1–AC8, Release 8–10), telemetry strip, and Gate #8 lock.'],
                  ['D. QA & AC1–AC8', 'Acceptance criteria verification table with clickable verdict cycling (Pending → Pass → Blocked) synced to Live Staging, Output, and Deployer.'],
                  ['E. Output', '2-row serpentine 10-node mesh, synced S1 Intake & Enhance, 4 KPI cards, and 7 workspace artifacts including workspace/07_deploy_manifest.json.'],
                  ['F. Output Specification', 'Memory sub-tab (7 persistent layers + add verified record form) and Final & Appendix A sub-tab (directives, PDF links, searchable 7-agent specs).'],
                  ['G. Deployer', 'Address validator, output placement inputs, 7 export formats + Auto-ZIP + OpenClaw runtime ZIP bundle, Gate #8 lock, commands, .env.example, and history.'],
                  ['H. Projects', 'Dedicated Project Scout Agent (project-scout using GEMINI_API_KEY2) for web search/scraping unique & hybrid projects, explicit Description blocks, CRUD grid, CSV export, and modal.'],
                ].map(([title, desc]) => (
                  <div key={title} className="p-3 rounded-lg bg-white/[0.03] border border-white/[0.06]">
                    <p className="font-semibold text-sky-300">{title}</p>
                    <p className="text-slate-300 mt-1">{desc}</p>
                  </div>
                ))}
              </div>
            </section>

            {/* 7 OpenClaw Specialists */}
            <section className="rounded-xl bg-[#07122a] border border-white/10 p-4 space-y-2.5">
              <h3 className="text-sm font-semibold text-white">
                3. All {OPENCLAW_SPECIALISTS.length} OpenClaw Specialist Agents
              </h3>
              <div className="space-y-2">
                {OPENCLAW_SPECIALISTS.map((sp) => (
                  <div key={sp.agentId} className="p-3 rounded-lg bg-white/[0.025] border border-white/[0.06]">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-white">{sp.name}</span>
                      <code className="text-[11px] text-sky-300">{sp.agentId}</code>
                      <span className="text-[11px] text-slate-400">Output: {sp.output}</span>
                    </div>
                    <p className="text-slate-300 mt-1">{sp.jobDescription}</p>
                  </div>
                ))}
              </div>
            </section>

            {/* 10 Workflow Gates & AC1–AC8 */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <section className="rounded-xl bg-[#07122a] border border-white/10 p-4 space-y-2">
                <h3 className="text-sm font-semibold text-white">
                  4. Workflow Gates ({INITIAL_WORKFLOW_GATES.length} Stages)
                </h3>
                <ol className="space-y-1.5 text-slate-300">
                  {INITIAL_WORKFLOW_GATES.map((g) => (
                    <li key={g.stage} className="flex items-start gap-2">
                      <span className="font-mono text-sky-300 shrink-0">S{g.stage}</span>
                      <span>
                        <strong className="text-white">{g.title}</strong> ({g.owner})
                        {g.requiresHumanApproval ? ' — Human Approval Gate' : ''}
                      </span>
                    </li>
                  ))}
                </ol>
              </section>

              <section className="rounded-xl bg-[#07122a] border border-white/10 p-4 space-y-2">
                <h3 className="text-sm font-semibold text-white">
                  5. Acceptance Criteria (AC1–AC{INITIAL_INQUIRY_ACS.length})
                </h3>
                <ul className="space-y-1.5 text-slate-300">
                  {INITIAL_INQUIRY_ACS.map((ac) => (
                    <li key={ac.id}>
                      <code className="text-emerald-300 mr-1.5">{ac.id}</code>
                      <strong className="text-white">{ac.category}:</strong> {ac.requirement}
                    </li>
                  ))}
                </ul>
              </section>
            </div>

            {/* Memory Layers, API & Env Secrets */}
            <section className="rounded-xl bg-[#07122a] border border-white/10 p-4 space-y-2.5">
              <h3 className="text-sm font-semibold text-white">
                6. Memory Layers ({INITIAL_MEMORY_LAYERS.length}), Backend API &amp; Secrets
              </h3>
              <ul className="grid grid-cols-1 md:grid-cols-2 gap-1.5 text-slate-300">
                {INITIAL_MEMORY_LAYERS.map((m) => (
                  <li key={m.id}>
                    <code className="text-sky-300">{m.filePath}</code> — {m.name} ({m.retention})
                  </li>
                ))}
              </ul>
              <div className="pt-2 border-t border-white/[0.06] space-y-1 text-slate-300">
                <p><code className="text-amber-300">GEMINI_API_KEY</code> — Integration Advisor &amp; Blueprint Generator (<code className="text-sky-300">/api/multi-agent/generate-blueprint</code>).</p>
                <p><code className="text-cyan-300">GEMINI_API_KEY2</code> — Project Scout Agent (<code className="text-sky-300">/api/multi-agent/scout-projects</code> with <code className="text-sky-300">google_search</code> + <code className="text-sky-300">url_context</code>).</p>
                <p><code className="text-emerald-300">GET /api/instructions-pdf</code> — Serves the 24-page PDF inline or as download (<code className="text-sky-300">?download=1</code>).</p>
              </div>
            </section>

            {/* Mandatory Directives */}
            <section className="rounded-xl bg-[#07122a] border border-rose-400/25 p-4 space-y-2">
              <h3 className="text-sm font-semibold text-rose-200">
                7. Mandatory Directives &amp; Security Guardrails
              </h3>
              <ul className="list-disc pl-5 space-y-1 text-slate-300">
                {MANDATORY_DIRECTIVES.map((d, i) => (
                  <li key={i}>{d}</li>
                ))}
              </ul>
            </section>
          </div>
        )}
      </div>
    </div>
  );
}
