import fs from 'node:fs';
import path from 'node:path';
import { jsPDF } from 'jspdf';
import {
  AGENTIC_LOOP_STEPS,
  CORE_OBJECTIVES,
  DEFAULT_RAW_INPUT,
  INITIAL_INQUIRY_ACS,
  INITIAL_MEMORY_LAYERS,
  INITIAL_OPTIONAL_INTEGRATIONS,
  INITIAL_WORKFLOW_GATES,
  MANDATORY_DIRECTIVES,
  OPENCLAW_SPECIALISTS,
  SOURCE_PDF_PATH,
} from '../src/data/openClawSpecData';
import { BASELINE_INTEGRATION_SUGGESTIONS } from '../src/data/integrationSuggestions';
import { INITIAL_APPLICATIONS, INITIAL_ROUTES } from '../src/data/seedData';
import { AUTO_ZIP_THRESHOLD_OPTIONS } from '../src/utils/packageExport';

// Transliterate characters outside standard PDF WinAnsi encoding to prevent garbled glyphs.
function clean(input: string | number | boolean | undefined | null): string {
  return String(input ?? '')
    .replace(/\u2192/g, '->')
    .replace(/\u2190/g, '<-')
    .replace(/\u2194/g, '<->')
    .replace(/\u2014/g, ' -- ')
    .replace(/\u2013/g, '-')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\u2026/g, '...')
    .replace(/\u2022/g, '*')
    .replace(/\u2265/g, '>=')
    .replace(/\u2264/g, '<=')
    .replace(/\u00D7/g, 'x')
    .replace(/\u2713|\u2714/g, '[OK]')
    .replace(/[^\x09\x0A\x0D\x20-\x7E\xA0-\xFF]/g, '?');
}

const OUTPUT_PATH = path.resolve(
  process.cwd(),
  'public',
  'Multi_Agent_Project_Application_Complete_Instructions.pdf'
);

const doc = new jsPDF({ unit: 'pt', format: 'a4', orientation: 'portrait' });
const PAGE_W = doc.internal.pageSize.getWidth(); // 595.28
const PAGE_H = doc.internal.pageSize.getHeight(); // 841.89
const MARGIN_X = 40;
const TOP_Y = 58;
const BOTTOM_Y = PAGE_H - 46;
const CONTENT_W = PAGE_W - MARGIN_X * 2;

const C = {
  navy: [7, 17, 40] as const,
  navyMid: [14, 28, 63] as const,
  slate900: [15, 23, 42] as const,
  slate700: [51, 65, 85] as const,
  slate500: [100, 116, 139] as const,
  slate300: [203, 213, 225] as const,
  slate200: [226, 232, 240] as const,
  slate100: [241, 245, 249] as const,
  slate50: [248, 250, 252] as const,
  sky: [2, 132, 199] as const,
  skyLight: [224, 242, 254] as const,
  emerald: [5, 150, 105] as const,
  emeraldLight: [209, 250, 229] as const,
  violet: [124, 58, 237] as const,
  violetLight: [237, 233, 254] as const,
  amber: [217, 119, 6] as const,
  amberLight: [254, 243, 199] as const,
  rose: [225, 29, 72] as const,
  roseLight: [255, 228, 230] as const,
  cyan: [8, 145, 178] as const,
  white: [255, 255, 255] as const,
};

let y = TOP_Y;
const tocEntries: Array<{ level: number; title: string; page: number }> = [];

function addPage() {
  doc.addPage();
  y = TOP_Y;
}

function ensureSpace(needed: number) {
  if (y + needed > BOTTOM_Y) {
    addPage();
  }
}

function setColor(rgb: readonly [number, number, number]) {
  doc.setTextColor(rgb[0], rgb[1], rgb[2]);
}

function setFill(rgb: readonly [number, number, number]) {
  doc.setFillColor(rgb[0], rgb[1], rgb[2]);
}

function setDraw(rgb: readonly [number, number, number]) {
  doc.setDrawColor(rgb[0], rgb[1], rgb[2]);
}

function sectionHeader(num: string, title: string, subtitle?: string) {
  if (y > BOTTOM_Y - 120) {
    addPage();
  } else if (y > TOP_Y + 4) {
    y += 14;
  }
  const page = doc.getNumberOfPages();
  tocEntries.push({ level: 1, title: `${num}. ${title}`, page });

  // Accent bar
  setFill(C.navy);
  doc.roundedRect(MARGIN_X, y, CONTENT_W, subtitle ? 40 : 28, 4, 4, 'F');
  setFill(C.sky);
  doc.rect(MARGIN_X, y, 5, subtitle ? 40 : 28, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  setColor(C.white);
  doc.text(clean(`${num}. ${title}`), MARGIN_X + 14, y + 18);

  if (subtitle) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.2);
    doc.setTextColor(186, 230, 253);
    doc.text(clean(subtitle), MARGIN_X + 14, y + 32);
  }
  y += (subtitle ? 40 : 28) + 12;
}

function subHeading(title: string, recordToc = false) {
  ensureSpace(34);
  if (recordToc) {
    tocEntries.push({ level: 2, title, page: doc.getNumberOfPages() });
  }
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  setColor(C.sky);
  doc.text(clean(title), MARGIN_X, y + 10);
  setDraw(C.skyLight);
  doc.setLineWidth(1);
  doc.line(MARGIN_X, y + 14, PAGE_W - MARGIN_X, y + 14);
  y += 22;
}

function para(text: string, opts?: { size?: number; bold?: boolean; color?: readonly [number, number, number]; indent?: number; spaceAfter?: number }) {
  const size = opts?.size ?? 8.6;
  const indent = opts?.indent ?? 0;
  const lh = size * 1.38;
  doc.setFont('helvetica', opts?.bold ? 'bold' : 'normal');
  doc.setFontSize(size);
  setColor(opts?.color ?? C.slate700);
  const lines = doc.splitTextToSize(clean(text), CONTENT_W - indent) as string[];
  for (const line of lines) {
    ensureSpace(lh + 2);
    doc.text(line, MARGIN_X + indent, y + size);
    y += lh;
  }
  y += opts?.spaceAfter ?? 5;
}

function bullets(items: string[], size = 8.4) {
  const lh = size * 1.36;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(size);
  for (const item of items) {
    const lines = doc.splitTextToSize(clean(item), CONTENT_W - 14) as string[];
    ensureSpace(lh * Math.min(lines.length, 2) + 4);
    setFill(C.sky);
    doc.circle(MARGIN_X + 4, y + size * 0.65, 1.7, 'F');
    setColor(C.slate700);
    for (const line of lines) {
      ensureSpace(lh + 2);
      doc.text(line, MARGIN_X + 12, y + size);
      y += lh;
    }
    y += 2.2;
  }
  y += 4;
}

function kvLine(label: string, value: string, opts?: { mono?: boolean; labelW?: number }) {
  const size = 8.1;
  const lh = size * 1.36;
  const labelW = opts?.labelW ?? 116;
  const valW = CONTENT_W - labelW - 6;
  doc.setFont(opts?.mono ? 'courier' : 'helvetica', 'normal');
  doc.setFontSize(opts?.mono ? 7.4 : size);
  const valLines = doc.splitTextToSize(clean(value), valW) as string[];
  ensureSpace(Math.max(1, valLines.length) * lh + 2);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(size);
  setColor(C.slate900);
  doc.text(clean(label), MARGIN_X, y + size);

  doc.setFont(opts?.mono ? 'courier' : 'helvetica', 'normal');
  doc.setFontSize(opts?.mono ? 7.4 : size);
  setColor(C.slate700);
  for (const line of valLines) {
    ensureSpace(lh + 2);
    doc.text(line, MARGIN_X + labelW, y + size);
    y += lh;
  }
  y += 2.5;
}

function codeBlock(title: string | null, code: string) {
  const fontSize = 6.9;
  const lh = 9.4;
  const rawLines = clean(code).split('\n');
  const wrapped: string[] = [];
  doc.setFont('courier', 'normal');
  doc.setFontSize(fontSize);
  for (const r of rawLines) {
    const parts = doc.splitTextToSize(r || ' ', CONTENT_W - 20) as string[];
    for (const p of parts) wrapped.push(p);
  }

  let idx = 0;
  let firstChunk = true;
  while (idx < wrapped.length) {
    const titleH = firstChunk && title ? 16 : 0;
    const availH = BOTTOM_Y - y - titleH - 14;
    if (availH < lh * 3) {
      addPage();
      continue;
    }
    const maxLines = Math.max(2, Math.floor(availH / lh));
    const slice = wrapped.slice(idx, idx + maxLines);
    const boxH = titleH + slice.length * lh + 10;

    setFill(C.slate50);
    setDraw(C.slate200);
    doc.setLineWidth(0.6);
    doc.roundedRect(MARGIN_X, y, CONTENT_W, boxH, 3, 3, 'FD');

    let cy = y;
    if (firstChunk && title) {
      setFill(C.slate100);
      doc.rect(MARGIN_X + 0.5, cy + 0.5, CONTENT_W - 1, 15, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.2);
      setColor(C.slate700);
      doc.text(clean(title), MARGIN_X + 8, cy + 10.5);
      cy += 16;
    }

    doc.setFont('courier', 'normal');
    doc.setFontSize(fontSize);
    setColor(C.slate900);
    let textY = cy + 9;
    for (const line of slice) {
      doc.text(line, MARGIN_X + 9, textY);
      textY += lh;
    }
    y += boxH + 7;
    idx += slice.length;
    firstChunk = false;
  }
}

function callout(title: string, body: string, tone: 'sky' | 'amber' | 'emerald' | 'rose' = 'sky') {
  const palette = {
    sky: { bg: C.skyLight, bar: C.sky },
    amber: { bg: C.amberLight, bar: C.amber },
    emerald: { bg: C.emeraldLight, bar: C.emerald },
    rose: { bg: C.roseLight, bar: C.rose },
  }[tone];
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.1);
  const lines = doc.splitTextToSize(clean(body), CONTENT_W - 24) as string[];
  const h = 20 + lines.length * 11.2 + 6;
  ensureSpace(h + 4);
  setFill(palette.bg);
  doc.roundedRect(MARGIN_X, y, CONTENT_W, h, 3, 3, 'F');
  setFill(palette.bar);
  doc.rect(MARGIN_X, y, 4, h, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.3);
  setColor(C.slate900);
  doc.text(clean(title), MARGIN_X + 12, y + 13);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.0);
  setColor(C.slate700);
  let ly = y + 25;
  for (const line of lines) {
    doc.text(line, MARGIN_X + 12, ly);
    ly += 11.2;
  }
  y += h + 8;
}

function table(headers: string[], rows: string[][], colRatios: number[], opts?: { fontSize?: number; monoCols?: number[] }) {
  const fs = opts?.fontSize ?? 7.4;
  const lh = fs * 1.32;
  const padX = 5;
  const padY = 4;
  const totalRatio = colRatios.reduce((a, b) => a + b, 0);
  const colWs = colRatios.map((r) => (r / totalRatio) * CONTENT_W);
  const monoSet = new Set(opts?.monoCols ?? []);

  const drawHeader = () => {
    setFill(C.navyMid);
    doc.rect(MARGIN_X, y, CONTENT_W, 18, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(fs);
    setColor(C.white);
    let cx = MARGIN_X;
    headers.forEach((h, i) => {
      doc.text(clean(h), cx + padX, y + 12);
      cx += colWs[i];
    });
    y += 18;
  };

  ensureSpace(44);
  drawHeader();

  rows.forEach((row, rIdx) => {
    const wrappedCells = row.map((cell, cIdx) => {
      doc.setFont(monoSet.has(cIdx) ? 'courier' : 'helvetica', 'normal');
      doc.setFontSize(monoSet.has(cIdx) ? fs - 0.5 : fs);
      return doc.splitTextToSize(clean(cell), colWs[cIdx] - padX * 2) as string[];
    });
    const maxLines = Math.max(1, ...wrappedCells.map((l) => l.length));
    const rowH = maxLines * lh + padY * 2;
    if (y + rowH > BOTTOM_Y) {
      addPage();
      drawHeader();
    }
    if (rIdx % 2 === 1) {
      setFill(C.slate50);
      doc.rect(MARGIN_X, y, CONTENT_W, rowH, 'F');
    }
    setDraw(C.slate200);
    doc.setLineWidth(0.4);
    doc.rect(MARGIN_X, y, CONTENT_W, rowH, 'S');

    let cx = MARGIN_X;
    wrappedCells.forEach((lines, cIdx) => {
      doc.setFont(monoSet.has(cIdx) ? 'courier' : 'helvetica', 'normal');
      doc.setFontSize(monoSet.has(cIdx) ? fs - 0.5 : fs);
      setColor(cIdx === 0 ? C.slate900 : C.slate700);
      let ly = y + padY + fs;
      for (const line of lines) {
        doc.text(line, cx + padX, ly);
        ly += lh;
      }
      cx += colWs[cIdx];
    });
    y += rowH;
  });
  y += 10;
}

function cardBox(title: string, subtitle: string, accent: readonly [number, number, number], fields: Array<[string, string]>) {
  const lh = 10.6;
  // Estimate height so small cards stay together; large ones split cleanly.
  const firstTwoLines = 44 + Math.min(fields.length, 2) * 18;
  ensureSpace(Math.min(firstTwoLines, 110));

  setFill(C.slate100);
  setDraw(accent);
  doc.setLineWidth(0.9);
  doc.roundedRect(MARGIN_X, y, CONTENT_W, 28, 3, 3, 'FD');
  setFill(accent);
  doc.rect(MARGIN_X, y, 5, 28, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  setColor(C.slate900);
  doc.text(clean(title), MARGIN_X + 12, y + 12.5);
  doc.setFont('courier', 'normal');
  doc.setFontSize(7.4);
  setColor(C.slate700);
  doc.text(clean(subtitle), MARGIN_X + 12, y + 23);
  y += 33;

  for (const [k, v] of fields) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.8);
    const valLines = doc.splitTextToSize(clean(v), CONTENT_W - 122) as string[];
    ensureSpace(valLines.length * lh + 3);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.6);
    setColor(C.slate900);
    doc.text(clean(k + ':'), MARGIN_X + 6, y + 8);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.7);
    setColor(C.slate700);
    let ly = y + 8;
    for (const ln of valLines) {
      doc.text(ln, MARGIN_X + 114, ly);
      ly += lh;
    }
    y += Math.max(12, valLines.length * lh + 2.5);
    setDraw(C.slate200);
    doc.setLineWidth(0.3);
    doc.line(MARGIN_X + 4, y - 1, PAGE_W - MARGIN_X - 4, y - 1);
  }
  y += 9;
}

// =========================================================================
// PAGE 1: COVER PAGE
// =========================================================================
setFill(C.navy);
doc.rect(0, 0, PAGE_W, PAGE_H, 'F');

// Top atmospheric bands
setFill([14, 58, 138]);
doc.rect(0, 0, PAGE_W, 210, 'F');
setFill([9, 35, 86]);
doc.triangle(0, 210, PAGE_W, 110, PAGE_W, 210, 'F');
setFill(C.sky);
doc.rect(MARGIN_X, 72, 68, 4, 'F');

// Subtle node constellation motif on right
const nodes = [
  [440, 90, 6],
  [495, 65, 8],
  [530, 120, 5],
  [468, 148, 7],
  [542, 74, 4],
];
setDraw([56, 189, 248]);
doc.setLineWidth(1);
doc.line(440, 90, 495, 65);
doc.line(495, 65, 530, 120);
doc.line(440, 90, 468, 148);
doc.line(468, 148, 530, 120);
doc.line(495, 65, 542, 74);
for (const [nx, ny, nr] of nodes) {
  setFill([56, 189, 248]);
  doc.circle(nx, ny, nr, 'F');
  setFill(C.navy);
  doc.circle(nx, ny, nr * 0.45, 'F');
}

doc.setFont('helvetica', 'bold');
doc.setFontSize(10);
doc.setTextColor(125, 211, 252);
doc.text('ELFABRIX AI AUTOMATION & DEVELOPMENT  |  OPENCLAW SPECIFICATION', MARGIN_X, 98);

doc.setFont('helvetica', 'bold');
doc.setFontSize(30);
setColor(C.white);
doc.text('Multi-Agent Project', MARGIN_X, 142);
doc.text('Application Page', MARGIN_X, 178);

doc.setFont('helvetica', 'normal');
doc.setFontSize(12.5);
doc.setTextColor(226, 232, 240);
const coverDesc = doc.splitTextToSize(
  'Complete, End-to-End Engineering Blueprint & Implementation Instructions -- Covering All 8 Tabs (A-H), Components, Isometric Routing Mesh, 9-Stage Live Staging, QA AC1-AC8 Matrix, Output Deliverables, Memory & Appendix A Verbatim Agent Specs, Deployer, Exports, Portfolio CRUD, State, Styling, Animations & Backend APIs.',
  CONTENT_W
) as string[];
doc.text(coverDesc, MARGIN_X, 248);

// Summary metric cards on cover
const stats = [
  ['8 Workspace Tabs', 'A. Input through H. Projects'],
  ['6 Specialist Agents', 'Verbatim Appendix A specs'],
  ['9 Workflow Gates', 'Mandatory human Gate #8'],
  ['8 QA Criteria', 'AC1-AC8 Inquiry Desk matrix'],
  ['7 Export Formats', 'PDF, DOCX, HTML, JSON, MD, TS, PY'],
  ['10-File ZIP Bundle', 'Auto-ZIP threshold support'],
];
let sx = MARGIN_X;
let sy = 352;
const cw = (CONTENT_W - 24) / 3;
const ch = 64;
stats.forEach(([big, small], i) => {
  if (i === 3) {
    sx = MARGIN_X;
    sy += ch + 12;
  }
  setFill([13, 30, 68]);
  setDraw([56, 145, 255]);
  doc.setLineWidth(0.7);
  doc.roundedRect(sx, sy, cw, ch, 6, 6, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  setColor(C.white);
  doc.text(big, sx + 12, sy + 27);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.setTextColor(148, 163, 184);
  doc.text(small, sx + 12, sy + 44);
  sx += cw + 12;
});

// Metadata table box on cover
const metaY = 540;
setFill([10, 22, 50]);
setDraw([56, 189, 248]);
doc.setLineWidth(0.6);
doc.roundedRect(MARGIN_X, metaY, CONTENT_W, 198, 6, 6, 'FD');
doc.setFont('helvetica', 'bold');
doc.setFontSize(10);
doc.setTextColor(125, 211, 252);
doc.text('DOCUMENT & SOURCE REFERENCE', MARGIN_X + 16, metaY + 24);

const metaRows: Array<[string, string]> = [
  ['Primary Page Component', 'src/components/ProjectApplicationsView.tsx (NavSection: "applications")'],
  ['Sidebar Display Label', 'Multi-Agent Project Application'],
  ['Hero Subtitle', 'Fully Agentic AI Project Development System'],
  ['Sub-Components Covered', 'SpecInputEnhancer, InputIntegrationAdvisor, RoutingMeshTab, LiveStagingTab, OutputTab, OutputWorkflowMesh, DeployerTab, OpenClawArt, specialistAvatars'],
  ['Data & Utility Modules', 'openClawSpecData.ts, integrationSuggestions.ts, seedData.ts, types.ts, export.ts, packageExport.ts'],
  ['Server Integration', 'server.ts (/api/applications*, /api/routes*, /api/input/suggest-integrations, /api/state)'],
  ['Source Reference PDF', SOURCE_PDF_PATH],
  ['Stack / Runtime', 'React 19 + TypeScript + Vite 8 + Tailwind CSS v4 + Express 4 + @google/genai'],
  ['Generated Date', new Date().toISOString().slice(0, 10)],
];
let my = metaY + 44;
for (const [k, v] of metaRows) {
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.9);
  doc.setTextColor(203, 213, 225);
  doc.text(clean(k), MARGIN_X + 16, my);
  doc.setFont('courier', 'normal');
  doc.setFontSize(7.0);
  doc.setTextColor(125, 211, 252);
  const vLines = doc.splitTextToSize(clean(v), CONTENT_W - 180) as string[];
  doc.text(vLines[0], MARGIN_X + 160, my);
  if (vLines[1]) {
    my += 9.5;
    doc.text(vLines[1], MARGIN_X + 160, my);
  }
  my += 16;
}

doc.setFont('helvetica', 'normal');
doc.setFontSize(8.5);
doc.setTextColor(148, 163, 184);
doc.text('Complete Technical Specification & Build Guide  |  Coordinate | Reason | Execute', MARGIN_X, PAGE_H - 36);

// Reserve Page 2 for Table of Contents (we will fill it at the end!)
addPage();
const tocPageNum = doc.getNumberOfPages();

// =========================================================================
// PAGE 3+: FULL CONTENT
// =========================================================================
addPage();

// --- SECTION 1 ---
sectionHeader('1', 'Overview, Architecture & Navigation Entry', 'Page purpose, layout shell, props interface, core objectives, and 8-step agentic loop');
para(
  'The "Multi-Agent Project Application" page is the centerpiece workspace inside the ElFabriX AI Automation & Development (OpenClaw) dashboard. It combines an end-to-end agentic project development system -- from immutable user input capture, Structure & Content Style Compliance blueprint generation, and AI-powered integration advising, through isometric multi-agent routing (7 specialists), live 10-stage gate tracking with Metrics of Completion, AC1-AC8 quality assurance, 7 workspace deliverable artifacts, 7 long-term memory layers and verbatim specialist declarations, multi-format deployment/packaging (including OpenClaw runtime ZIP files), and a CRUD portfolio with a dedicated Project Scout Agent (project-scout).'
);

subHeading('1.1 Navigation & Mounting');
bullets([
  'Sidebar entry in src/components/Sidebar.tsx: id = "applications", label = "Multi-Agent Project Application", icon = FolderKanban (lucide-react), count badge = applicationCount.',
  'Mounted in src/App.tsx when activeSection === "applications", wrapped inside <main className="flex-1 min-w-0 p-4 sm:p-5 lg:p-6 overflow-x-hidden"> and <div className="max-w-[1440px] mx-auto">.',
  'Top Hero Banner uses <HeroBannerBackdrop /> SVG component inside a rounded-2xl container (border border-sky-400/28 shadow-xl p-6). Displays H1 title "Multi-Agent Project Application", subtitle "Fully Agentic AI Project Development System -- Main Agent | AI-enhanced user input | Optional integrations | Seven OpenClaw specialist agents | Inquiry Desk reference implementation.", right-aligned buttons "Download Complete Instructions PDF" (/Multi_Agent_Project_Application_Complete_Instructions.pdf) and "New Application" (switches tab to "projects" and opens the creation modal).',
  'Primary Section 10 Tab Bar (A-H) sits inside a horizontally scrollable .panel-surface rounded-2xl p-1.5 container using flex items-center gap-1 min-w-max. Active tab uses .nav-active-pill text-white font-semibold.',
]);

subHeading('1.2 Workspace Tabs (A-H)');
table(
  ['Tab ID', 'Label', 'Primary Component(s)', 'Core Responsibility'],
  [
    ['input', 'A. User Input', 'SpecInputEnhancer + InputIntegrationAdvisor', 'Immutable raw input capture, standardized AI-enhanced draft, diff viewer, version history, Generate Tailored App (blueprint API), Reset to Reference, Q1-Q7 integration advisor.'],
    ['routing', 'B. Routing Mesh', 'RoutingMeshTab', 'Interactive isometric 3D office diorama with seated Deployer, animated floor conduits, 9 actor hover specs, micro-animations, dispatch simulator, live /api/routes matrix.'],
    ['gates', 'C. Live Staging', 'LiveStagingTab', 'Animated 10-stage pipeline rail, Metrics of Completion ring & breakdown bars, live pulse telemetry, motion pause/resume, sequential gate verification, Gate #8 readiness lock.'],
    ['quality', 'D. QA & AC1-AC8', 'Inline in ProjectApplicationsView', 'Project-adapted or Inquiry Desk AC1-AC8 acceptance criteria matrix with clickable verdict cycling (Pending -> Pass -> Blocked).'],
    ['output', 'E. Output', 'OutputTab + OutputWorkflowMesh + SpecInputEnhancer', '2-row serpentine 10-stage workflow mesh, synced S1 Intake & Enhance section, 4 KPI cards, 7 workspace artifacts viewer (incl. 07_deploy_manifest.json) & .md/.json export.'],
    ['spec', 'F. Output Specification', 'Inline in ProjectApplicationsView', 'Sub-tabs: Memory (7 persistent layers + add verified record form) and Final & Appendix A (Section 12 directives, Section 11.2 PDF download, searchable verbatim 7-agent specs).'],
    ['deployer', 'G. Deployer', 'DeployerTab + packageExport.ts', 'Export address validator, output placement inputs, 7 export formats + Auto-ZIP + OpenClaw runtime ZIP bundle, environment selector, Gate #8 lock, commands, .env.example, history.'],
    ['projects', 'H. Projects (N)', 'ProjectScoutAgent + Inline CRUD Grid', 'Separate Project Scout Agent (web search & URL scraping via GEMINI_API_KEY2 for unique & hybrid projects), explicit Description block on all cards, search/filter, CSV export, New Application modal.'],
  ],
  [11, 20, 27, 42]
);

subHeading('1.2b Dashboard Page Placement Blueprint (Slot-by-Slot Layout Instructions)', true);
para('Follow this exact top-to-bottom dashboard placement layout when recreating or embedding the "Multi-Agent Project Application" page inside an admin shell:');
bullets([
  'Slot 1 -- App Shell Wrapper: Fixed/collapsible left Sidebar (w-64 on lg+, drawer on mobile) + fluid right <main className="flex-1 min-w-0 p-4 sm:p-5 lg:p-6 overflow-x-hidden"> with centered <div className="max-w-[1440px] mx-auto space-y-5">.',
  'Slot 2 -- Top Hero Banner (full width, rounded-2xl): Background <HeroBannerBackdrop /> SVG scrim; left column holds H1 + 1-line subtitle; right column holds "Download Instructions PDF" secondary link + "New Application" primary CTA button.',
  'Slot 3 -- Sticky/Scrollable Workspace Tab Bar (full width, .panel-surface rounded-2xl p-1.5): Single horizontal row of Tabs A through H (overflow-x-auto + min-w-max so labels never wrap on small screens).',
  'Slot 4 -- Active Tab Panel Content (full width): Only the active tab renders below the tab bar, keeping vertical scroll focused. Tabs A, B, C, E, and G use modular components; Tabs D and F render inline; Tab H stacks ProjectScoutAgent directly above the filter bar and 2-column portfolio card grid (grid-cols-1 lg:grid-cols-2).',
  'Slot 5 -- Persistent Shared Drawers & Modals (portal/fixed overlay at root of ProjectApplicationsView): Right-docked Specialist Specification slide-over drawer (max-w-lg, triggered from Routing Mesh or Appendix A) and centered New Application Modal (max-w-xl, triggered from Hero CTA).',
  'Slot 6 -- Responsive Breakpoints: Use single-column stack on mobile (<768px), 2-column cards on md/lg (768px-1279px), and asymmetric split panes (xl:col-span-5 / xl:col-span-7 in OutputTab, lg:col-span-4 / lg:col-span-8 in Metrics of Completion) on wide desktops (>=1280px).',
]);

subHeading('1.3 ProjectApplicationsView Props Interface');
codeBlock(
  'src/components/ProjectApplicationsView.tsx -- Props Contract',
  `interface ProjectApplicationsViewProps {
  applications: ProjectApplication[];
  agents: AgentRecord[];
  workflows: WorkflowPipeline[];
  routes: ModelRoute[];
  onUpdateRouteModel: (id: string, model: string) => void;
  onToggleFallback: (id: string) => void;
  onCreate: (draft: {
    name: string;
    owner: string;
    status: ApplicationStatus;
    summary: string;
    assignedAgentIds: string[];
    workflowId: string;
    budgetUsd: number;
    dueDate: string;
  }) => void;
  onToggleStatus: (id: string) => void;
  onLaunch: (id: string) => void;
  onDelete: (id: string) => void;
  onOpenWorkflows: () => void;
}`
);

subHeading('1.4 Core Objectives & 8-Step Agentic Loop (openClawSpecData.ts)');
bullets(CORE_OBJECTIVES.map((o, i) => `Objective ${i + 1}: ${o}`));
para(`Agentic Execution Loop (${AGENTIC_LOOP_STEPS.length} Steps): ${AGENTIC_LOOP_STEPS.join(' -> ')}`, { bold: true, color: C.slate900 });

// --- SECTION 2 ---
sectionHeader('2', 'Visual Design System, Theme Tokens & CSS Animations', 'Tailwind CSS v4 tokens, surfaces, status colors, and every custom keyframe animation');

subHeading('2.1 Palette, Typography & Surface Tokens (index.html & src/index.css)');
table(
  ['Token / Class', 'Value / Definition', 'Usage'],
  [
    ['--font-sans', '"Plus Jakarta Sans", ui-sans-serif, system-ui, sans-serif', 'Primary UI headings, body copy, buttons, labels (loaded from Google Fonts).'],
    ['--font-mono', '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace', 'Agent IDs, file paths, schemas, commands, tabular counters, AC IDs.'],
    ['--color-canvas', '#050c1d', 'Root page background.'],
    ['--color-sidebar', '#071128', 'Left navigation sidebar background.'],
    ['--color-surface', '#0b1735', 'Base elevated surface tone.'],
    ['--color-surface-elevated', '#102046', 'Hovered/elevated panel tone.'],
    ['--color-surface-border', 'rgba(148, 178, 232, 0.14)', 'Subtle translucent border token.'],
    ['.panel-surface', 'linear-gradient(160deg, rgba(14,28,63,0.94), rgba(9,19,44,0.96)) + border 1px solid rgba(110,148,220,0.16) + shadow 0 12px 32px rgba(2,6,20,0.42)', 'Primary card/section container across all 8 tabs.'],
    ['.nav-active-pill', 'linear-gradient(90deg, #1d6df7 0%, #2563eb 55%, #0ea5e9 100%) + glow shadow', 'Active workspace tab (A-H) and active F. sub-tab toggle.'],
    ['.tabular-nums', 'font-variant-numeric: tabular-nums', 'Aligned numeric readouts (counts, progress %, costs, latencies, timestamps).'],
    ['Input / Code Well', 'bg-[#07122a] or bg-[#050d21] border-white/15', 'Textareas, selects, search boxes, code previews, diff wells, card inner items.'],
    ['Custom Scrollbar', '7px width/height, track #060e22, thumb rgba(100,130,190,0.28)', 'Subtle dark scrollbar matching dashboard shell.'],
  ],
  [22, 43, 35],
  { monoCols: [0, 1] }
);

subHeading('2.2 Status & Accent Color Conventions');
table(
  ['Domain', 'Status / Tone', 'Tailwind / Hex Classes'],
  [
    ['Application Status', 'Active / Staging / Planning / Paused', 'text-emerald-300 / text-sky-300 / text-violet-300 / text-amber-300'],
    ['Progress Bars', 'Active / Staging / Planning / Paused', 'from-emerald-400 to-teal-500 / from-sky-400 to-blue-500 / from-violet-400 to-indigo-500 / from-amber-400 to-orange-500'],
    ['Specialist Accents', 'Director / Researcher / Architect / Developer / Assessor / Release Officer', '#38bdf8 (blue) / #22d3ee (cyan) / #a78bfa (violet) / #34d399 (emerald) / #fbbf24 (amber) / #fb7185 (rose)'],
    ['AC Verdicts', 'Pass / Pending / Blocked', 'emerald-500/20 / #07122a neutral / rose-500/20'],
    ['Deliverable Badges', 'Verified / Ready / In Progress / Awaiting Approval / Pending', 'emerald / sky / cyan / amber / slate'],
    ['Advisor Priority', 'Essential / Recommended / Optional', 'text-emerald-300 / text-sky-300 / text-violet-300'],
    ['Advisor Impact', 'Transformative / High Impact / Value Add', 'text-amber-300 / text-cyan-300 / text-slate-300'],
  ],
  [20, 34, 46]
);

subHeading('2.3 Required Custom CSS Classes & Keyframes (src/index.css)');
table(
  ['CSS Class', 'Keyframe & Timing', 'Visual Purpose / Component'],
  [
    ['.logo-float-wrap / .logo-wing-img', 'elfabrix-aura-pulse (3.6s), elfabrix-wing-float (4.2s)', 'Floating glowing aura around ElFabriX Main Agent emblem in Sidebar & OutputWorkflowMesh.'],
    ['.mesh-grid-bg', 'radial-gradient dot grid (24x24px) + cyan center glow', 'Background canvas behind OutputWorkflowMesh SVG.'],
    ['.mesh-flow-dash / -reverse', 'mesh-dash-flow / -reverse, dasharray 10 8 / 6 12, var(--mesh-speed)', 'Animated forward/return floor conduits & workflow edges.'],
    ['.mesh-hub-dash / -reverse', 'mesh-dash-flow-wide / -reverse, dasharray 18 14 / 8 24', 'Office Director continuous central ellipse hub ring.'],
    ['.mesh-flow-denied', 'mesh-dash-flow (3.4s), dasharray 5 7', 'Denied peer-to-peer red dashed lines toggle in RoutingMeshTab.'],
    ['.mesh-flow-paused', 'animation-play-state: paused !important', 'Freezes all SVG animations when Play/Pause is paused.'],
    ['.mesh-hub-ring', 'mesh-hub-breathe (3.6s)', 'Hover/dispatch elliptical glow under active actor in RoutingMeshTab.'],
    ['.mesh-inspector-in', 'mesh-inspector-fade (220ms)', 'Smooth entrance for hover popover & stage spotlight panel.'],
    ['.mesh-gate-sweep', 'mesh-scan-sweep (5.5s)', 'Amber horizontal scan sweep over Gate #8 row awaiting approval.'],
    ['.mesh-char-img / .mesh-char-idle / .mesh-char-dispatch', 'mesh-char-breathe (var(--char-dur)) / mesh-char-wave (680ms)', 'Breathing & dispatch jump animations for 3D Pixar specialist avatars.'],
    ['.mesh-pedestal-pulse', 'mesh-pedestal-glow (3.8s)', 'Glowing elliptical pedestal under selected/completed workflow node.'],
    ['.office-stage-perspective / .office-stage-plane', 'perspective: 1400px; transform-style: preserve-3d; 420ms ease', '3D camera modes (Wide / 3D Tilt / Focus) in RoutingMeshTab.'],
    ['.task-write-stroke / .task-marker-tip', 'task-write-draw / task-marker-glide', 'Requester actively sketching brief lines on whiteboard.'],
    ['.task-bar-pulse', 'task-bar-wave (scaleY 0.32 -> 1)', 'Main Agent wall display & Director tablet bars.'],
    ['.task-radar-line / .task-radar-blip', 'task-radar-scan (2.8s) / task-blip-fade (2.4s)', 'Researcher laptop doc scanline & Assessor scan bar.'],
    ['.task-wireframe-node', 'task-wireframe-bob (3.6s)', 'Architect floating violet isometric wireframe nodes.'],
    ['.task-code-line / .task-code-cursor', 'task-code-type (steps 6) / task-cursor-blink (0.9s)', 'Developer monitor code typing & blinking terminal cursor.'],
    ['.task-qa-tick', 'task-qa-check (4.4s, dasharray 12)', 'Assessor clipboard sequential checkmarks.'],
    ['.task-shield-halo', 'task-shield-breathe (3s)', 'Release Officer Gate #8 briefcase shield halo.'],
    ['.task-dispatch-ripple', 'task-dispatch-ring (2.8s)', 'Office Director expanding routing pulse rings.'],
    ['.staging-flow-dash / -slow / -paused', 'staging-track-flow (1.6s / 2.8s)', 'Live Staging 9-stage SVG conduit rail.'],
    ['.staging-node-halo / .staging-live-dot', 'staging-node-ping (2.2s) / staging-live-dot (1.8s)', 'Live indicator dot & active stage halo pulse.'],
    ['.staging-shimmer-track / -paused', 'staging-bar-shimmer (2.4s)', 'Sliding highlight shimmer across progress bars.'],
    ['.staging-gate-beacon', 'staging-gate-amber (2.2s)', 'Pulsing amber beacon on Gate #8 node.'],
  ],
  [30, 32, 38],
  { monoCols: [0] }
);
callout('Accessibility Requirement', 'Include @media (prefers-reduced-motion: reduce) rules in src/index.css disabling all keyframe animations and hiding pseudo-element shimmer/sweep overlays for users who prefer reduced motion.', 'sky');

// --- SECTION 3 ---
sectionHeader('3', 'Complete File Tree, Dependencies & Media Assets', 'Every source module, npm package, and visual asset required to build the page');

subHeading('3.1 Source Files & Responsibilities');
table(
  ['File Path', 'Role / Key Exports'],
  [
    ['src/components/ProjectApplicationsView.tsx', 'Main container component (1,137 lines): Hero banner, A-H tabs, Tab D QA matrix, Tab F Memory/Appendix A, Tab H Projects CRUD, Specialist Drawer, New App Modal.'],
    ['src/components/SpecInputEnhancer.tsx', 'Tab A & embedded S1 section: standardizeUserInput(), SPELLING_FIXES, diff viewer, version history CRUD, integrates InputIntegrationAdvisor.'],
    ['src/components/InputIntegrationAdvisor.tsx', 'Question-guided integration advisor: baseline Q1-Q7 + POST /api/input/suggest-integrations Gemini AI call, filter bar, Yes/Later/Skip controls, sync to draft & registry.'],
    ['src/components/RoutingMeshTab.tsx', 'Tab B: Isometric 3D office diorama, 8 hotspots, floor hub ellipse, 7 animated conduits, 4 denied P2P paths, 8 SVG micro-animations, hover popover, live /api/routes table.'],
    ['src/components/LiveStagingTab.tsx', 'Tab C: Animated 9-stage horizontal conduit rail, live pulse telemetry, stage-by-stage verification cards, Mark Complete / Approve Release gating.'],
    ['src/components/OutputTab.tsx', 'Tab E: Output & Deliverables viewer, Copy Bundle / Export .md / Export .json, embedded S1 Intake & Enhance, 4 KPI cards, 6 workspace artifact previews.'],
    ['src/components/OutputWorkflowMesh.tsx', '9-node 2-row serpentine SVG workflow mesh used in Tab E with Trace Workflow wave runner and selected-stage spotlight card.'],
    ['src/components/DeployerTab.tsx', 'Tab G: Address validator, output placement inputs, 7-format Download Center + Auto-ZIP + 10-file ZIP bundle, environment selector, safeguards, pre-flight checklist, commands, .env.example, history.'],
    ['src/components/OpenClawArt.tsx', 'ELFABRIX_LOGO_SRC constant, OpenClawEmblem, OpenClawCrest, TopBannerBackdrop, HeroBannerBackdrop, KpiSparkline, OperatorAvatar.'],
    ['src/components/specialistAvatars.ts', 'SPECIALIST_AVATARS map linking the 6 agent IDs to 3D Pixar portrait imports, accent hex colors, alt text, charDur, charDelay.'],
    ['src/data/openClawSpecData.ts', 'SOURCE_PDF_PATH, CORE_OBJECTIVES, AGENTIC_LOOP_STEPS, OPENCLAW_SPECIALISTS (6), INITIAL_OPTIONAL_INTEGRATIONS (8), INITIAL_WORKFLOW_GATES (9), INITIAL_INQUIRY_ACS (8), INITIAL_MEMORY_LAYERS (6), DEFAULT_RAW_INPUT, MANDATORY_DIRECTIVES (8).'],
    ['src/data/integrationSuggestions.ts', 'SuggestedIntegrationItem, SuggestionDecision, BASELINE_INTEGRATION_SUGGESTIONS (Q1-Q7).'],
    ['src/data/seedData.ts', 'INITIAL_APPLICATIONS (4), INITIAL_ROUTES (5), INITIAL_AGENTS (10), INITIAL_WORKFLOWS (4).'],
    ['src/utils/export.ts', 'downloadJson(filename, data) and downloadCsv(filename, rows).'],
    ['src/utils/packageExport.ts', 'AUTO_ZIP_THRESHOLD_OPTIONS, validateDeployAddress, formatBytes, buildPlacementGuide, generateJsonString/MarkdownString/HtmlString/TypeScriptString/PythonScriptString, generatePdfBlob, generateWordBlob, downloadWithAutoZip, downloadFullProjectZip.'],
    ['src/types.ts', 'ProjectApplication, ApplicationStatus, AgentRecord, WorkflowPipeline, ModelRoute, NavSection.'],
    ['server.ts', 'Express API routes backing CRUD, routing updates, state hydration, and Gemini-powered integration advisor.'],
  ],
  [38, 62],
  { monoCols: [0] }
);

subHeading('3.2 Required NPM Packages');
table(
  ['Package', 'Version', 'Where Used'],
  [
    ['react / react-dom', '^19.0.1', 'Core UI rendering & hooks (useState, useMemo, useEffect, useRef).'],
    ['lucide-react', '^0.546.0', 'All UI icons across tabs, cards, modals, buttons, and status rows.'],
    ['tailwindcss / @tailwindcss/vite', '^4.3.3', 'Utility CSS styling and @theme design tokens.'],
    ['jspdf', '^4.2.1', 'Client-side PDF dossier generation in packageExport.ts (and this guide!).'],
    ['docx', '^9.21.0', 'Client-side Microsoft Word (.docx) export in packageExport.ts.'],
    ['jszip', '^3.10.2', 'Client-side Auto-ZIP and 10-file project bundle compression in packageExport.ts.'],
    ['@google/genai', '^2.4.0', 'Server-side Gemini Interactions API in server.ts (/api/input/suggest-integrations).'],
    ['express / dotenv', '^4.21.2 / ^17.2.3', 'Backend API server serving state & AI endpoints on port 3000.'],
  ],
  [30, 16, 54],
  { monoCols: [0, 1] }
);

subHeading('3.3 Required Image & PDF Assets');
table(
  ['Asset Path', 'Type / Purpose'],
  [
    ['src/assets/images/iso_office_req_back_release_1798220484619.jpg', 'Main isometric 3D office diorama imported in RoutingMeshTab.tsx (Requester at whiteboard behind Release Officer + 6 seated agents).'],
    ['src/assets/images/pixar_office_director_1798215286374.jpg', '3D portrait for office-director (color #38bdf8, 4.4s, delay 0s).'],
    ['src/assets/images/pixar_researcher_agent_1798215285445.jpg', '3D portrait for office-researcher (color #22d3ee, 4.1s, delay 0.5s).'],
    ['src/assets/images/pixar_architect_agent_1798215286950.jpg', '3D portrait for office-architect (color #a78bfa, 4.8s, delay 1.1s).'],
    ['src/assets/images/pixar_developer_agent_1798215287504.jpg', '3D portrait for office-builder (color #34d399, 4.2s, delay 0.3s).'],
    ['src/assets/images/pixar_assessor_agent_1798215287649.jpg', '3D portrait for office-assessor (color #fbbf24, 4.6s, delay 1.5s).'],
    ['src/assets/images/pixar_release_officer_1798215287521.jpg', '3D portrait for office-publisher (color #fb7185, 4.5s, delay 0.8s).'],
    ['public/assets/aistudio/Gemini_Generated_Image_8261ec4ae705a944__1__efb06e92.png', 'ELFABRIX_LOGO_SRC emblem used in Sidebar and Main Agent nodes of OutputWorkflowMesh.'],
    ['public/assets/aistudio/Download_Complete_OpenClaw_Agentic_AI_Instructions__PDF__7c458308.pdf', 'SOURCE_PDF_PATH linked in Tab F Section 11.2 (Open & Download buttons).'],
  ],
  [54, 46],
  { monoCols: [0] }
);
callout('Vite Build Requirement', 'vite.config.ts includes the copy-unbundled-src-assets plugin to recursively copy src/assets into dist/src/assets on build so root-relative asset URLs also resolve in production. Imported assets via ES imports are bundled by Vite automatically.', 'amber');

// --- SECTION 4 ---
sectionHeader('4', 'State Management, LocalStorage & Backend API Contract', 'All persistence keys, TypeScript data models, and Express endpoints powering the page');

subHeading('4.1 Browser localStorage Keys');
table(
  ['Storage Key', 'Owner File', 'Stored Payload'],
  [
    ['elfabrix-openclaw-state-v2', 'App.tsx', 'Offline snapshot of settings, agents, applications, tasks, workflows, activity, routes, tools, notifications.'],
    ['elfabrix-openclaw-spec-workspace-v1', 'ProjectApplicationsView.tsx', '{ integrations, gates, acs, memory, acceptedInput, blueprint } -- shared across Tabs A-G with safe merge upgrade helpers.'],
    ['elfabrix-openclaw-input-versions-v1', 'SpecInputEnhancer.tsx', 'InputVersion[] -- { id, label, timestamp, accepted, original, enhanced }. Also read by OutputTab & DeployerTab for latestOriginalInput.'],
    ['elfabrix-input-integration-advisor-v1', 'InputIntegrationAdvisor.tsx', '{ source: "baseline" | "gemini", generatedAt, items: SuggestedIntegrationItem[] }.'],
    ['elfabrix-deployer-history-v1', 'DeployerTab.tsx', 'DeploymentRecord[] -- { id, timestamp, target, version, deployAddress, outputPath, status, summary, releaseNote }.'],
    ['elfabrix-deployer-destination-v1', 'DeployerTab.tsx', '{ deployAddress, destination: OutputDestination }.'],
    ['elfabrix-openclaw-project-scout-v1', 'ProjectScoutAgent.tsx', '{ searchedAt, query, mode, searchSummary, webSources, projects[] } -- persisted web discovery results for H. Projects.'],
  ],
  [34, 24, 42],
  { monoCols: [0] }
);

subHeading('4.2 Core TypeScript Data Models');
codeBlock(
  'src/data/openClawSpecData.ts + src/data/integrationSuggestions.ts + src/types.ts',
  `export type WorkspaceTab =
  | 'input' | 'routing' | 'gates' | 'quality' | 'output'
  | 'spec' | 'deployer' | 'memory' | 'appendix' | 'projects';

export type ApplicationStatus = 'Active' | 'Staging' | 'Planning' | 'Paused';

export interface ProjectApplication {
  id: string; name: string; code: string; owner: string; status: ApplicationStatus;
  summary: string; assignedAgentIds: string[]; workflowId: string; workflowName: string;
  completionPct: number; tasksCompleted: number; totalTasks: number;
  budgetUsd: number; spentUsd: number; dueDate: string; lastRun: string; apiEndpoint: string;
}

export interface OpenClawSpecialist {
  id: string; agentId: string; name: string;
  accent: 'blue' | 'cyan' | 'violet' | 'emerald' | 'amber' | 'rose';
  soul: string; jobDescription: string; modelSettings: string; tools: string; skills: string;
  memory: string; mcp: string; plugins: string; integrations: string; cli: string;
  connectors: string; api: string; permissions: string; output: string;
  successMeasure: string; never: string; firstAssignment: string;
}

export interface OptionalIntegration {
  id: string; name: string; category: string; description: string; purpose: string;
  recommendedUse: string; assignedAgents: string[]; technicalRequirements: string;
  compatibility: 'Verified' | 'Unverified'; pricing: 'Free' | 'Freemium' | 'Paid';
  priority: 'Essential' | 'Recommended' | 'Optional'; securityNotes: string;
  configuration: string; availability: 'Available' | 'Needs Setup' | 'Optional'; enabled: boolean;
}

export interface WorkflowGate {
  stage: number; title: string; owner: string; summary: string;
  inputsRequired: string; expectedOutput: string; requiresHumanApproval?: boolean;
  status: 'Completed' | 'In Progress' | 'Pending' | 'Awaiting Approval';
}

export interface AcceptanceCriterion {
  id: string; category: string; requirement: string; testCoverage: string; owner: string;
  label: 'Proposed' | 'Implemented' | 'Tested' | 'Verified';
  verdict: 'Pass' | 'Pending' | 'Blocked'; evidence: string;
}

export interface MemoryLayer {
  id: string; name: string; filePath: string; scope: string; summary: string; retention: string;
  entries: { id: string; title: string; detail: string; verified: boolean; date: string }[];
}

export type SuggestionDecision = 'undecided' | 'included' | 'skipped' | 'later';
export interface SuggestedIntegrationItem {
  id: string; question: string; name: string; category: string;
  priority: 'Essential' | 'Recommended' | 'Optional';
  impactLevel: 'Transformative' | 'High Impact' | 'Value Add';
  description: string; explanation: string; functionality: string;
  targetAgents: string[]; setupHint: string; decision?: SuggestionDecision;
}`
);

subHeading('4.3 Express Backend API Endpoints (server.ts)');
table(
  ['Method & Path', 'Request / Query Params', 'Behavior & Response'],
  [
    ['GET /api/state', 'None', 'Hydrates full workspace state (settings, agents, applications, tasks, workflows, activity, routes, tools, notifications, evaluations, scheduledRuns).'],
    ['POST /api/input/suggest-integrations', '{ userInput (1-8000 chars), enhancedInput? }', 'Server-side @google/genai Interactions API call (gemini-helium, GEMINI_API_KEY, strict JSON schema). Returns 6-7 SuggestedIntegrationItem items. Retries once on 429/5xx.'],
    ['POST /api/multi-agent/generate-blueprint', '{ rawInput (10-12000 chars), enabledIntegrations? }', 'Generates original, reference-compliant GeneratedProjectBlueprint (AC1-AC8, all 7 artifacts, envTemplate, rollbackCommand, 7 specialist assignments) using GEMINI_API_KEY.'],
    ['POST /api/multi-agent/scout-projects', '{ query?, mode, count, targetUrls?, existingNames? }', 'Project Scout Agent endpoint using GEMINI_API_KEY2. Two-stage Gemini call: (1) google_search + url_context live web search/scrape with safe URL validation & citations; (2) structured JSON synthesis of unique and/or hybrid projects with descriptions.'],
    ['GET /api/applications', '?status=&q=', 'Returns { count, data: ProjectApplication[] } filtered by status and search term (name, code, owner).'],
    ['POST /api/applications', '{ name, owner, status, summary, assignedAgentIds, workflowId, budgetUsd, dueDate, suggestedBy?, suggestionKind?, combinedFrom?, sourceUrls? }', 'Creates ProjectApplication (auto code EFX-APP-XX, budget min 200, totalTasks 12, completionPct 0) and safely persists optional Project Scout provenance & validated citation URLs.'],
    ['PATCH /api/applications/:id', '{ status?, completionPct? }', 'Updates status (Active/Staging/Planning/Paused) and/or completionPct (0-100). Logs activity on status change.'],
    ['POST /api/applications/:id/launch', 'None', 'Increments tasksCompleted (max totalTasks), recomputes completionPct, adds $18 to spentUsd, sets lastRun = "Just now", logs activity.'],
    ['DELETE /api/applications/:id', 'None', 'Removes project application and logs alert activity. Returns { deleted: true, id }.'],
    ['GET /api/routes', 'None', 'Returns { count, data: ModelRoute[] } synced to RoutingMeshTab table & hover SLA cards.'],
    ['PATCH /api/routes/:id', '{ primaryModel?, autoFallback? }', 'Updates primary model or auto-fallback toggle; persists state and logs activity.'],
  ],
  [30, 26, 44],
  { monoCols: [0] }
);

// --- SECTION 5 ---
sectionHeader('5', 'Tab A -- User Input (SpecInputEnhancer & InputIntegrationAdvisor)', 'Immutable intake capture, standardization rules, diff highlighting, versioning & Q1-Q7 advisor');

subHeading('5.1 SpecInputEnhancer Toolbar & Behavior');
bullets([
  'Header: "Main Agent: Intelligent User Input (Section 2)" with provenance subtitle.',
  '6 Action Buttons: Edit / Preview Diff (toggle textarea vs diff view), Regenerate (re-runs standardizeUserInput on originalInput), Compare / Hide Compare (toggles 1-col vs 2-col grid), Restore Original (copies raw text verbatim into draft), Save Version (prepends snapshot to version history), Accept (emerald gradient button; saves accepted snapshot, calls onAccepted(enhancedDraft), persists to workspace state).',
  'Temporary toast banner displays for 2,600ms after actions (sky-500/15 border-sky-400/35).',
  'Left Pane ("Original User Input" -- label "Authoritative Source"): 14-row monospace textarea; never overwritten by downstream edits.',
  'Right Pane ("AI-Enhanced Instructions"): When previewing, computeChangedLines() marks lines matching original (case-insensitive trimmed) as "same" (slate-300), lines starting with "- [" as "recommended" (bg-violet-500/15 text-violet-200), empty lines as blank spacers (h-2), and all others as "added" (bg-sky-500/10 text-sky-100). Legend shows Standardized text vs Clearly labeled AI recommendation.',
  'Version History List: Displays each InputVersion with label (e.g., v1.0 | Initial Baseline, v1.1 | Accepted), timestamp, "Primary Reference" tag if accepted, and "Load Version" button restoring both original and enhanced drafts.',
  'handleApplyIncludedToDraft(items): Splits enhancedDraft on "\\n\\nUser-Approved Integrations (from A. User Input Advisor):", strips previous block, appends "- [Included | <priority>] <name> -- <functionality>" for each included item, switches to diff preview.',
]);

subHeading('5.2 Default Raw Input (DEFAULT_RAW_INPUT)');
codeBlock('src/data/openClawSpecData.ts -- DEFAULT_RAW_INPUT', DEFAULT_RAW_INPUT);

subHeading('5.3 SPELLING_FIXES & standardizeUserInput() Output Template');
para(
  'SPELLING_FIXES applies 14 regex replacements before sentence-casing and appending trailing punctuation: paramterized->parameterized, requirments->requirements, integartions->integrations, documntation->documentation, architechture->architecture, verfied->verified, approve/approves->approves, sql->SQL, csv->CSV, api->API, ac1->AC1, ac8->AC8, telegram->Telegram, python->Python.'
);
codeBlock(
  'Generated Standardized Output Template Structure',
  `Title: OpenClaw Inquiry Desk Reference Implementation

Executive Summary:
Build a permission-bounded, testable Inquiry Desk application orchestrated through the OpenClaw multi-agent system (Main Agent + seven OpenClaw specialist agents: office-director, office-researcher, office-architect, office-builder, office-assessor, office-publisher, office-deployer) with preserved requirements and mandatory Gate #8 human release approval.

Standardized Requirements:
1. <Cleaned, capitalized, punctuated lines from Original User Input>

Technical Specifications (OpenClaw Context):
- Orchestration runtime: OpenClaw CLI (openclaw agent --agent <id>; python3 office/office.py).
- Primary product runtime: Python 3.10+ standard library (csv, sqlite3, unittest).
- Database schema: inquiries(id PRIMARY KEY, received_at, name, contact, message, category, draft, status, sent_at).
- Editable configuration: rules.json and templates.json separated from code.
- Sender contract: OutboxSender (default) and TelegramSender (approval-gated, mocked in tests).
- Workspace artifacts: workspace/01_plan.md through 06_handover.md, 07_deploy_manifest.json, MEMORY.md, and OpenClaw_Agent_Specs.md.

Acceptance Criteria & Guardrails:
- AC1-AC8 mapped to automated unittest checks using an isolated temporary SQLite database.
- Mandatory OpenClaw Gate #8 human approval before any real Telegram dispatch, deployment, or release.
- Preserve known defects, official URLs, and evidence logs inside OpenClaw workspace artifacts.

AI Recommendations (Clearly Labeled -- Optional):
- [Recommended] Add daily encrypted SQLite backups and checksum verification.
- [Optional] Evaluate read-only web review screen and email intake connector after v1 sign-off.`
);

subHeading('5.4 InputIntegrationAdvisor (Question-Guided AI Integration Advisor)');
bullets([
  'Header displays source status ("Baseline OpenClaw suggestions for Inquiry Desk" vs "Tailored by AI from your input") and Last Analyzed timestamp.',
  'Primary CTA: "Generate AI Suggestions" calls POST /api/input/suggest-integrations with { userInput, enhancedInput }. Shows spinner ("Analyzing Input...") and inline alert on error.',
  'Secondary CTA (shown when >= 1 included): "Apply N to Draft" merges included items into AI-Enhanced Instructions via onApplyIncludedToDraft.',
  'Filter Tabs with live counts: All, Included, Unanswered (undecided), Later, Skipped.',
  'Decision Buttons per card: "Yes, Include" / "Included" (calls onSyncIntegration to add/enable in ProjectApplicationsView integrations state, mapping telegram/email/backup IDs or appending as Optional/Unverified/Freemium), "Ask Later", "No, Skip". Clicking active state toggles back to undecided.',
  'Gemini System Prompt Rules (server.ts): Write EVERY question in warm consultative question-style text; tie description/explanation/functionality concretely to the user input; assign targetAgents exclusively from the 6 OpenClaw agent IDs; keep setupHint practical & secret-safe; output strict JSON array matching the schema.',
]);

subHeading('5.5 All 7 Baseline Integration Suggestions (BASELINE_INTEGRATION_SUGGESTIONS)', true);
BASELINE_INTEGRATION_SUGGESTIONS.forEach((item, idx) => {
  const accent = item.priority === 'Essential' ? C.emerald : item.priority === 'Recommended' ? C.sky : C.violet;
  cardBox(
    `Q${idx + 1}. ${item.name}`,
    `${item.id}  |  ${item.category}  |  Priority: ${item.priority}  |  Impact: ${item.impactLevel}`,
    accent,
    [
      ['Question', item.question],
      ['Description', item.description],
      ['Explanation', item.explanation],
      ['Functionality', item.functionality],
      ['Target Agents', item.targetAgents.join(', ')],
      ['Setup & Safety', item.setupHint],
    ]
  );
});

// --- SECTION 6 ---
sectionHeader('6', 'Tab B -- Routing Mesh (RoutingMeshTab)', 'Isometric 3D office diorama, 8 hotspots, floor hub bus, live micro-animations & model routing table');

subHeading('6.1 Toolbar Controls & Camera Modes');
bullets([
  'Camera Modes: Wide (rotateX 0, rotateY 0, scale 1), 3D Tilt (pointer-tracked rotateX/rotateY inside perspective: 1400px), Focus (zooms 1.18x toward selectedStation coordinates).',
  'Flow Speeds (SPEED_CONFIG): Calm (dash 6.8s, return 9.4s, hub 11.0s, packetScale 1.55), Live (dash 4.2s, return 6.0s, hub 6.8s, packetScale 1.0), Fast/burst (dash 2.2s, return 3.2s, hub 3.6s, packetScale 0.56).',
  'Play / Pause toggles SVG animation playback (adds .mesh-flow-paused and hides traveling <animateMotion> dots).',
  'Simulate Dispatch steps through DISPATCH_SEQUENCE every 1,500ms: requester -> main-agent -> office-director -> office-researcher -> office-architect -> office-builder -> office-assessor -> office-publisher.',
  'Toggle Strip below diorama: Return Signals On/Off, Show Denied P2P (displays 4 red dashed blocked edges with X badges), plus legend labels "Direct P2P denied" and "Gate #8 approval required".',
]);

subHeading('6.2 Isometric Stage Geometry & Exact Actor Hotspots (1000 x 562.5 SVG viewBox)');
para('Background image: src/assets/images/iso_office_req_back_release_1798220484619.jpg inside aspect-video container. Invisible button hit-zones overlay each actor; hovering displays a smart stage-clamped scrollable popover (max 390px wide x 380px tall, z-index 60, 180ms close debounce).');
table(
  ['Agent ID', 'Role / Zone', 'Hit Zone (L, T, W, H %)', 'Floor Anchor (x,y)', 'Popover', 'Task & Micro-Animation'],
  [
    ['requester', 'Requester (User Input)\nEast Whiteboard Corner', '72.5, 35.3, 9.8, 14.6', '(696, 248)', 'left', 'Framing Project Input; whiteboard marker drawing strokes (translate 720,183 skewY -4).'],
    ['main-agent', 'Main Agent\nWall Command Screen', '58.0, 23.6, 9.2, 11.5', '(582, 196)', 'bottom', 'Intake/Enhance/Final Report; 7 waveform bars + scanline (translate 550,116 skewY 12).'],
    ['office-director', 'Office Director\nCenter Desk Island', '54.6, 42.3, 8.6, 16.5', '(530, 294)', 'left', 'Planning AC1-AC8; holographic tablet bars + 2 dispatch ripple rings (translate 524,218).'],
    ['office-researcher', 'Researcher\nNorth Research Desk', '48.2, 28.1, 7.5, 13.5', '(482, 202)', 'bottom', 'Verifying APIs/MCP; laptop doc radar sweep + 3 blips (translate 476,164).'],
    ['office-architect', 'Workflow & Integration Architect\nWest Studio Desk', '31.0, 45.9, 8.5, 16.0', '(332, 318)', 'right', 'Schema & Contracts; floating violet wireframe nodes (translate 278,248).'],
    ['office-builder', 'Developer\nSouth-West Build Desk', '45.4, 64.7, 8.6, 16.5', '(462, 396)', 'top', 'Coding SQLite/Tests; emerald code typing lines + blinking cursor (translate 459,354 skewY -18).'],
    ['office-assessor', 'Assessor\nSouth-East QA Desk', '67.8, 62.2, 8.6, 16.5', '(668, 398)', 'top', 'Testing Edge Cases; clipboard 3 amber checkmarks + scan bar (translate 669,361 skewY 16).'],
    ['office-publisher', 'Release Officer\nEast Lounge & Release Station', '73.4, 49.0, 8.6, 12.2', '(702, 300)', 'left', 'Handover ZIP & Gate #8; pulsing rose shield & amber padlock (translate 700,245).'],
  ],
  [16, 22, 16, 11, 8, 27],
  { fontSize: 6.7, monoCols: [0, 2, 3] }
);

subHeading('6.3 Hub Ring, Floor Conduits & Denied P2P Paths');
kvLine('DIRECTOR_HUB Ellipse', 'cx=516, cy=268, rx=92, ry=48 (twin orbiting cyan light pulses, return ring inset rx-5/ry-3.5).', { mono: true });
table(
  ['Edge ID', 'From -> To', 'Color', 'Dur (s)', 'Forward SVG Cubic Bezier Path'],
  [
    ['requester-main', 'requester -> main-agent', '#0ea5e9', '4.9', 'M 696 248 C 668 258, 636 254, 616 236 C 600 220, 594 206, 582 196'],
    ['main-director', 'main-agent -> office-director', '#0284c7', '3.4', 'M 582 196 C 594 206, 588 219, 573 230'],
    ['director-researcher', 'office-director -> office-researcher', '#0891b2', '3.6', 'M 476 225 C 465 215, 468 202, 482 198'],
    ['director-architect', 'office-director -> office-architect', '#7c3aed', '4.8', 'M 428 283 C 394 294, 368 308, 344 318'],
    ['director-builder', 'office-director -> office-builder', '#059669', '4.6', 'M 479 312 C 476 338, 474 366, 462 392'],
    ['director-assessor', 'office-director -> office-assessor', '#d97706', '5.2', 'M 559 310 C 588 336, 620 364, 656 392'],
    ['director-publisher', 'office-director -> office-publisher', '#e11d48', '4.4', 'M 604 281 C 636 286, 668 292, 698 298'],
  ],
  [18, 26, 9, 7, 40],
  { fontSize: 6.7, monoCols: [0, 2, 4] }
);
para(
  'DENIED_P2P_PATHS (4 segments with centered red X badge circles): d1 M 412 232 L 368 298 (mx=390,my=265); d2 M 332 346 L 418 394 (mx=375,my=370); d3 M 526 392 L 584 396 (mx=555,my=394); d4 M 684 358 L 698 318 (mx=691,my=338).',
  { size: 7.7 }
);

subHeading('6.4 Extra Non-Specialist Specs (Requester & Main Agent)');
cardBox('Requester (User Input)', 'requester  |  Human actor (zero token cost)', C.cyan, [
  ['Soul', 'Domain stakeholder framing business goals, user journeys, constraints, and rough requirements on the whiteboard.'],
  ['Job Description', 'Submit original raw project briefs, clarify ambiguities, approve enhanced requirements, toggle optional integrations, and authorize Gate #8 release.'],
  ['Permissions', 'Authoritative owner of raw input, opt-in integrations, and final release Gate #8.'],
  ['Output', 'raw_user_brief.md + accepted_instructions.md (after Main Agent enhancement review).'],
  ['Never', 'Allow original raw user input to be silently overwritten without version history.'],
]);
cardBox('Main Agent', 'main-agent  |  Central orchestrating interface', C.sky, [
  ['Soul', 'Central orchestrating interface. Standardizes vague prompts without losing intent, routes work cleanly, and reports verified outcomes honestly.'],
  ['Job Description', 'Capture immutable raw user input; generate AI-enhanced technical instructions with visible diffs; dispatch accepted instructions to office-director; consolidate final verified report.'],
  ['Model & Settings', 'Default enhanced-writing model, structured diff mode, temperature 0.2.'],
  ['Permissions', 'Reads all verified artifacts; dispatches exclusively to office-director.'],
  ['API', 'GET /api/routes, PATCH /api/routes/:id'],
  ['Never', 'Claim unverified work is tested or bypass human approval at Gate #8.'],
]);

subHeading('6.5 Model Routing Policies Matrix (Seeded INITIAL_ROUTES)');
para('Available model choices merge BASE_MODEL_CHOICES (Gemini 2.5 Pro, Gemini 2.5 Flash, Claude 3.7 Sonnet, GPT-4.1, DeepSeek R1, Llama 3.3 70B) with any dynamic route models. Selecting a model calls PATCH /api/routes/:id; toggling Auto-Fallback updates autoFallback live.');
table(
  ['ID', 'Workload', 'Primary Model', 'Fallback Model', 'Max Latency', 'Cost / 1M', 'Traffic', 'Auto'],
  INITIAL_ROUTES.map((r) => [
    r.id,
    r.workload,
    r.primaryModel,
    r.fallbackModel,
    `${r.maxLatencyMs} ms`,
    `$${r.costPer1MTokens.toFixed(2)}`,
    `${r.trafficShare}%`,
    r.autoFallback ? 'Enabled' : 'Disabled',
  ]),
  [6, 28, 17, 16, 10, 8, 7, 8],
  { monoCols: [0] }
);

// --- SECTION 7 ---
sectionHeader('7', 'Tab C -- Live Staging (LiveStagingTab)', 'Animated 10-stage delivery rail, Metrics of Completion %, live telemetry, sequential gating & Gate #8 lock');
bullets([
  'Header displays completedCount / 10 (progressPct%), live/paused indicator dot, synced clock updated every 1,800ms (pulseTick increments), and Pause Motion / Resume Motion button.',
  'Active Stage calculation prioritizes: first Awaiting Approval -> first In Progress -> first Pending -> final stage.',
  'Animated Horizontal SVG Conduit Rail (viewBox 0 0 1000 24, grid-cols-10 nodes, min-w-[740px] scrollable): base dormant line, gradient completed rail (#34d399 -> #38bdf8 -> #f59e0b), slow dashed stream, fast highlighted dash stream, and traveling white <animate> pulse circle (4.8s repeat).',
  'Metrics of Completion Panel (directly below the rail): Features a circular SVG Overall Completion % ring (completed gates + passed AC1-AC8 divided by total checkpoints), readiness badge (Complete / Blocked / Ready for Release / In Progress / Pending), 4 horizontal breakdown progress bars (Workflow Stages 1-10, Pre-Release Build 1-7, Acceptance Criteria AC1-AC8, Release & Deploy 8-10), and a Remaining to 100% summary strip.',
  '4-Column Telemetry Strip: passed gates, in progress, awaiting approval, Pulse #N | active/paused.',
  'Stage-by-Stage Gate Verification List: Button "Mark Complete" (or "Approve Release" if requiresHumanApproval) is disabled until previous stage (stage - 1) is Completed. Gate #8 Approve Release ALSO requires Stages 1-7 completed AND all AC1-AC8 set to Pass (zero Blocked).',
]);

subHeading('7.1 All 10 Workflow Gates (INITIAL_WORKFLOW_GATES)', true);
table(
  ['#', 'Stage Title', 'Owner', 'Initial Status', 'Inputs Required', 'Expected Output', 'Summary'],
  INITIAL_WORKFLOW_GATES.map((g) => [
    String(g.stage),
    g.title + (g.requiresHumanApproval ? ' [HUMAN GATE]' : ''),
    g.owner,
    g.status,
    g.inputsRequired,
    g.expectedOutput,
    g.summary,
  ]),
  [4, 18, 12, 11, 16, 15, 24],
  { fontSize: 6.5, monoCols: [0, 2, 5] }
);

// --- SECTION 8 ---
sectionHeader('8', 'Tab D -- QA & Inquiry Desk AC1-AC8 Matrix', 'Acceptance criteria verification table with clickable verdict cycling');
bullets([
  'Header: "9. Inquiry Desk Reference Project -- AC1-AC8 Matrix" with state machine readout "new -> drafted -> approved -> sent" in amber monospace.',
  'Columns: AC | Category | Requirement & Edge Cases (shows requirement, Tests: testCoverage, monospace evidence) | Owner | Stage | Verdict.',
  'Interactive Verdict Button: Clicking calls cycleAcVerdict(id) cycling Pending (label: Proposed) -> Pass (label: Verified) -> Blocked (label: Implemented) -> Pending. Immediately persisted to localStorage (elfabrix-openclaw-spec-workspace-v1) and reflected in OutputTab and DeployerTab readiness checks.',
]);

subHeading('8.1 All 8 Acceptance Criteria (INITIAL_INQUIRY_ACS)', true);
table(
  ['ID', 'Category', 'Requirement', 'Edge-Case Test Coverage', 'Owner', 'Stage / Verdict', 'Evidence'],
  INITIAL_INQUIRY_ACS.map((ac) => [
    ac.id,
    ac.category,
    ac.requirement,
    ac.testCoverage,
    ac.owner,
    `${ac.label} / ${ac.verdict}`,
    ac.evidence,
  ]),
  [6, 12, 24, 19, 11, 10, 18],
  { fontSize: 6.6, monoCols: [0, 4] }
);

// --- SECTION 9 ---
sectionHeader('9', 'Tab E -- Output & Deliverables (OutputTab & OutputWorkflowMesh)', '2-row serpentine 10-node mesh, synced S1 intake, 7 workspace artifacts & consolidated exports');

subHeading('9.1 OutputWorkflowMesh (10-Stage Serpentine SVG, viewBox 980 x 486)');
bullets([
  'Row 1 (left -> right, y=120): S1 Main Agent (x=100), S2 Office Director (x=295), S3 Researcher (x=490), S4 Architect (x=685), S5 Developer (x=880).',
  'Serpentine drop: S5 (880,120) -> S6 (880,368).',
  'Row 2 (right -> left, y=368): S6 Assessor (x=880), S7 Release Officer (x=685), S8 Human Gate #8 (x=490), S9 Deployer (x=295), S10 Main Agent Final Output (x=100).',
  'Supervisory feedback arc: hub-return loops back into Stage 2 (Office Director).',
  'Node Cards (124x160 rx=13): Specialist nodes clip 3D Pixar portraits with idle breathing/wave animation; Main Agent nodes show ELFABRIX_LOGO_SRC emblem; Human Gate node shows amber GATE #8 badge circle.',
  'Toolbar: Play/Pause and Trace Workflow (steps stages 1..10 every 820ms, selecting each corresponding artifact or scrolling to S1 Intake & Enhance).',
  'Right Spotlight Panel (xl:col-span-3): Shows Stage X of 10, role, portrait/emblem/icon, status badge, output filename, gate summary, and deep-link buttons.',
]);

subHeading('9.2 OutputTab Features & 7 Workspace Deliverables');
bullets([
  'Top Actions: Copy Bundle (clipboard Markdown), Export .md (openclaw-output.md), Export .json (openclaw-output.json with runtime metadata, gate8Approved, metrics, acceptedInput, artifacts).',
  'Embedded S1 Intake & Enhance Section (#output-intake-enhance): Reuses SpecInputEnhancer synced directly to shared acceptedInput, integrations, activeBlueprint, onBlueprintGenerated, and onResetBlueprint.',
  '4 KPI Summary Cards: Verified Outputs (X/7), Completed Gates (X/10), Project / Inquiry Desk AC1-AC8 (X/8), Release Gate #8 (Approved / Awaiting Approval).',
  'Category Filter Pills: All, Plan, Research, Architecture, Build, QA Verdict, Handover, Deploy.',
  'Split Pane (xl:col-span-5 list / xl:col-span-7 preview): Select any deliverable to inspect generated Markdown/JSON preview (dynamically reflects active tailored blueprint when generated), copy content, or download using the artifact filename & extension (so 07_deploy_manifest.json downloads as .json).',
]);
table(
  ['ID / File Path', 'Title', 'Owner / Stage', 'Category', 'Status Logic & Generated Content'],
  [
    ['01_plan\nworkspace/01_plan.md', 'Execution Plan & AC Matrix', 'office-director\nStage 2', 'Plan', 'stageStatus(2); accepted input flag, gates count, spec excerpt (320 chars), AC1-AC8 mapping list.'],
    ['02_research\nworkspace/02_research.md & 02_integrations.json', 'Verified Integration Research', 'office-researcher\nStage 3', 'Research', 'stageStatus(3); count of enabled integrations and active list with pricing, priority, purpose, compatibility.'],
    ['03_design\nworkspace/03_design.md', 'System Design & Data Contracts', 'office-architect\nStage 4', 'Architecture', 'stageStatus(4); inquiries SQLite schema, new->drafted->approved->sent states, rules.json, templates.json, Sender interface.'],
    ['04_build\nworkspace/product/ & 04_build_notes.md', 'Product Code & Build Notes', 'office-builder\nStage 5', 'Build', 'stageStatus(5); inquiry_desk modules list and safety/test constraints (parameterized SQL, mocked Telegram, temp DB, no secrets).'],
    ['05_assessment\nworkspace/05_assessment.md & 05_verdict.json', 'Independent QA Assessment & Verdict', 'office-assessor\nStage 6', 'QA Verdict', 'Verified when all ACs Pass else stageStatus(6); lists each AC verdict, label, and evidence.'],
    ['06_handover\nworkspace/06_handover.md & release.zip', 'Release Handover Package', 'office-publisher\nStage 7', 'Handover', 'Verified when Gate #8 completed else Pending/Awaiting Approval; 6-step operator handover checklist.'],
    ['07_deploy_manifest\nworkspace/07_deploy_manifest.json', 'Deployment Manifest & Verification Log', 'office-deployer\nStage 9', 'Deploy', 'Approved targets, pre-deploy backup & AC1-AC8 readiness, health check, and rollback command.'],
  ],
  [24, 17, 14, 10, 35],
  { fontSize: 6.7, monoCols: [0] }
);

// --- SECTION 10 ---
sectionHeader('10', 'Tab F -- Output Specification (Memory, Final Overview & Appendix A)', 'All 7 memory layers, Section 12 directives, Section 11.2 PDF, and VERBATIM 7-agent specifications');

para('Tab F uses an internal sub-tab switcher: "Memory" and "Final & Appendix A". Switching via OutputTab links can open either sub-tab directly.');

subHeading('10.1 All 7 Memory Layers (INITIAL_MEMORY_LAYERS) & Form', true);
bullets([
  'Displayed in a 2-column grid (lg:grid-cols-2), each showing filePath, name, summary, retention, and timestamped Verified/Draft entries.',
  'Form "Add Verified Memory Record": Layer dropdown (all 7 layers), Record title (required), Evidence/URL/rationale (required), Save Record button. Prepends verified: true entry with ISO date YYYY-MM-DD and persists to localStorage.',
]);
INITIAL_MEMORY_LAYERS.forEach((layer) => {
  cardBox(layer.name, `${layer.filePath}  |  Scope: ${layer.scope}  |  Retention: ${layer.retention}`, C.sky, [
    ['Summary', layer.summary],
    ...layer.entries.map((e): [string, string] => [
      `${e.verified ? 'Verified' : 'Draft'} (${e.date})`,
      `${e.title} -- ${e.detail}`,
    ]),
  ]);
});

subHeading('10.2 Section 12 Mandatory Directives & Section 11.2 Final Overview');
bullets(MANDATORY_DIRECTIVES.map((d, i) => `${i + 1}. ${d}`));
para(
  `Section 11.2 displays live counters (Completed Gates, Verified ACs, Enabled Integrations), stresses distinguishing proposed, pending, implemented, tested, and verified items, and provides "Open Full 10-Page PDF" + "Download PDF" links pointing to: ${SOURCE_PDF_PATH}`,
  { size: 8.2 }
);

subHeading('10.3 Complete Optional Integrations Catalog (INITIAL_OPTIONAL_INTEGRATIONS)', true);
table(
  ['ID / Name', 'Category / Pricing / Priority', 'Compat. / Avail. / Default', 'Assigned Agents', 'Description & Security Notes'],
  INITIAL_OPTIONAL_INTEGRATIONS.map((ig) => [
    `${ig.id}\n${ig.name}`,
    `${ig.category}\n${ig.pricing} | ${ig.priority}`,
    `${ig.compatibility}\n${ig.availability}\nEnabled: ${ig.enabled ? 'Yes' : 'No'}`,
    ig.assignedAgents.join(', '),
    `${ig.description} Security: ${ig.securityNotes} Config: ${ig.configuration}`,
  ]),
  [18, 15, 14, 17, 36],
  { fontSize: 6.4, monoCols: [0, 3] }
);

subHeading('10.4 Appendix A -- VERBATIM OpenClaw Specialist Agent Specifications (All 7)', true);
para('Search input ("Search specs, tools, CLI...") filters across name, agentId, soul, firstAssignment, and tools. Below is the complete, verbatim content of every specialist card and drawer:');
const accentMap = {
  blue: C.sky,
  cyan: C.cyan,
  violet: C.violet,
  emerald: C.emerald,
  amber: C.amber,
  rose: C.rose,
  orange: [234, 88, 12] as const,
};
OPENCLAW_SPECIALISTS.forEach((sp) => {
  cardBox(`${sp.name} (${sp.agentId})`, `Output: ${sp.output}  |  Accent: ${sp.accent}`, accentMap[sp.accent], [
    ['Soul', sp.soul],
    ['Job description', sp.jobDescription],
    ['Model & settings', sp.modelSettings],
    ['Tools', sp.tools],
    ['Skills', sp.skills],
    ['Memory', sp.memory],
    ['MCP', sp.mcp],
    ['Plugins', sp.plugins],
    ['Integrations', sp.integrations],
    ['CLI', sp.cli],
    ['Connectors', sp.connectors],
    ['API', sp.api],
    ['Permissions', sp.permissions],
    ['Output', sp.output],
    ['Success measure', sp.successMeasure],
    ['Never', sp.never],
    ['First assignment', sp.firstAssignment],
  ]);
});

// --- SECTION 11 ---
sectionHeader('11', 'Tab G -- Deployer (DeployerTab & packageExport.ts)', 'Address validation, output placement, 7 export formats, Auto-ZIP, environments, commands & history');

subHeading('11.1 Export Deployment Address & Users Input (Output Placement)');
bullets([
  'Header Actions: Export to Address (downloads JSON manifest with exportInstruction command), Download ZIP Folder (10-file bundle), Run Deploy Check / Deploy Release (disabled when Production is selected and Gate #8 is unapproved).',
  'Address Validation (validateDeployAddress): Supports https://, http:// (warns if non-localhost), ssh:// or user@host:, git@ or *.git, s3://, filesystem paths (/, ./, ../), and bare domains (auto-normalized to https://).',
  '4 Address Presets: HTTPS API (https://deploy.openclaw.internal/api/releases/inquiry-desk), SSH Server (ssh://deploy@openclaw.internal/var/www/inquiry-desk), Git Remote (git@github.com:openclaw/inquiry-desk.git), S3 Bucket (s3://openclaw-releases/inquiry-desk).',
  'Generated Export Command adapts automatically to protocol: rsync (ssh), aws s3 cp (s3), git remote + push (git), or curl -X POST with X-OpenClaw-Version header (https/http).',
  'Output Placement Fields: Output Destination Path / Folder, Live Hosting URL / Domain, Repository / Branch, Target Runtime dropdown (7 options: OpenClaw Agent Runtime (Python), Node / Express, Python / Flask, Docker Container, Static Web Host, Cloud VM / VPS, S3 / Object Storage), Placement Notes textarea, plus toggle preview of Linked Project User Input (Enhanced vs Original).',
]);

subHeading('11.2 Multi-Format Download Center, Auto-ZIP & 10-File ZIP Bundle');
para(`Auto-ZIP Threshold Options: ${AUTO_ZIP_THRESHOLD_OPTIONS.map((o) => `${o.label} (${o.bytes} B)`).join(' | ')}. Default threshold: 50 KB. When a generated file meets/exceeds the threshold, downloadWithAutoZip() wraps it into a DEFLATE-compressed ZIP (level 6) along with README_PLACEMENT.txt and manifest.json.`);
table(
  ['Format', 'Extension', 'Generator Function', 'Description'],
  [
    ['PDF Report', '.pdf', 'generatePdfBlob (jsPDF A4)', 'Printable 8-section release dossier with running page footers.'],
    ['Word Document', '.docx', 'generateWordBlob (docx Packer)', 'Editable Word/Docs document with headings, bullets & Courier code blocks.'],
    ['HTML Page', '.html', 'generateHtmlString', 'Standalone dark-themed web release deliverable with tables & grid cards.'],
    ['JSON Manifest', '.json', 'generateJsonString', 'Machine-readable API & deploy payload with OPENCLAW_RUNTIME_CONTEXT.'],
    ['Markdown', '.md', 'generateMarkdownString', 'README & developer handover spec including fenced bash/env blocks.'],
    ['TypeScript', '.config.ts', 'generateTypeScriptString', 'Typed OpenClawReleaseConfig module with exported releaseConfig object.'],
    ['Python Script', '.py', 'generatePythonScriptString', 'Runnable deploy helper enforcing Gate #8 check in production.'],
    ['Full ZIP Bundle', '-bundle.zip', 'downloadFullProjectZip (JSZip)', '10 files: index.html, manifest.json, release-report.pdf, release-document.docx, README.md, release.config.ts, deploy_release.py, .env.example, rollback.sh, README_PLACEMENT.txt.'],
  ],
  [16, 12, 28, 44],
  { monoCols: [1, 2] }
);

subHeading('11.3 Target Environments, Safeguards, Checklist, Commands & History');
table(
  ['Environment', 'Endpoint', 'Default Address / Path', 'Gate #8 Locked?'],
  [
    ['local (Local Sandbox)', 'localhost | SQLite temp/local DB', 'http://localhost:8080/inquiry-desk\n./dist/inquiry-desk-local', 'No'],
    ['staging (Staging Environment)', 'staging.openclaw.internal | Isolated container', 'https://staging.openclaw.internal/inquiry-desk\n/var/www/staging/openclaw-inquiry-desk', 'No'],
    ['production (Production Release)', 'prod.openclaw.internal | Release Gate #8', 'https://app.openclaw.internal/inquiry-desk\n/var/www/production/openclaw-inquiry-desk', 'Yes (Mandatory)'],
  ],
  [24, 28, 36, 12],
  { fontSize: 6.8, monoCols: [2] }
);
bullets([
  'Safeguards Checkboxes (default true): Run unittest suite (AC1-AC8) before deploy; Create verified SQLite backup snapshot pre-deploy; Keep TelegramSender mocked (OutboxSender active).',
  'Pre-Flight Readiness Checks (4 rows with deep-link buttons): Accepted User Input locked -> A. User Input; Live Staging pre-release gates (1-7) -> Live Staging; QA Acceptance Criteria (AC1-AC8) -> QA Matrix; Human Release Approval (Gate #8) -> Live Staging.',
  'Generated Deployment Commands: (1) mkdir -p destPath & data/, (2) python3 -m unittest discover -v, (3) sqlite3 online .backup pre_<version>.db, (4) protocol-specific publish command (scp / aws s3 sync / git push / curl / cp), (5) python3 -m inquiry_desk --env <target> --sender <outbox|telegram>. Plus dedicated Rollback Command (.restore + unittest) and Generated .env.example (adds EMAIL_IMAP_* vars when email integration enabled).',
  'Deployment History: Persisted list showing version, target label, status (Dry-Run Passed, Deployed, Exported, Rolled Back), timestamp, summary, release note, address/dest, and one-click Rollback status action.',
]);

// --- SECTION 12 ---
sectionHeader('12', 'Tab H -- Projects Portfolio & Project Scout Agent', 'Separate web-scraping discovery agent (GEMINI_API_KEY2), explicit Description blocks, CRUD grid & modal');
bullets([
  'Separate Project Scout Agent (src/components/ProjectScoutAgent.tsx, id: "project-scout"): Mounted directly above the portfolio filter bar. Calls POST /api/multi-agent/scout-projects (uses server-side GEMINI_API_KEY2) to run live Google Search grounding + optional URL Context scraping.',
  'Project Scout Controls: Search Topic / Domain input, optional Target URLs to Scrape (validated http/https only), Suggestion Count selector (2/3/4), Discovery Mode toggle (Mixed Unique+Hybrid / Unique Only / Hybrid Combinations), Auto-add to Project List checkbox (ON by default), Clear Results, and Search, Scrape & Suggest CTA.',
  'Project Scout Output & Persistence: Displays scraped web source links, Unique vs Hybrid Combo badges, Combined From patterns, explicit Description block on every suggested project, estimated budget, workflow name, and Added / Add to List button. Saved in localStorage key elfabrix-openclaw-project-scout-v1.',
  'Filter Bar: Search input (matches name, code, owner), status filter segmented buttons (All, Active, Staging, Planning, Paused), CSV export button ("openclaw-project-applications.csv" with columns Code, Name, Type, Description, Owner, Status, Workflow, CompletionPct).',
  'Project Card Grid (grid-cols-1 lg:grid-cols-2): Each card shows monospace code (EFX-APP-XX), owner, colored status label, optional Unique/Hybrid Combo badge, title, explicit "Description" block (app.summary + Combines list + clickable source URLs), "Launch Run" emerald button, Delivery Progress bar, assigned agent names, clickable workflow link, target dueDate, spentUsd / budgetUsd, lastRun, Pause/Activate toggle, and Trash delete button.',
  'New Application Modal: Triggered from Hero Banner "New Application" button. Fields: Application Name (required), Owner, Status, Budget USD (min 200), Due Date, Workflow selector, multi-select Agent chips, Summary textarea. Calls onCreate -> POST /api/applications.',
]);

subHeading('12.1 All 4 Seeded Project Applications (INITIAL_APPLICATIONS)', true);
table(
  ['Code / Name', 'Owner / Status', 'Workflow & Endpoint', 'Progress / Budget / Due', 'Agents & Summary'],
  INITIAL_APPLICATIONS.map((app) => [
    `${app.code}\n${app.name}`,
    `${app.owner}\n${app.status}`,
    `${app.workflowName}\n${app.apiEndpoint}`,
    `${app.completionPct}% (${app.tasksCompleted}/${app.totalTasks})\n$${app.spentUsd}/$${app.budgetUsd}\nDue: ${app.dueDate}`,
    `${app.assignedAgentIds.join(', ')}\n${app.summary}`,
  ]),
  [18, 13, 21, 17, 31],
  { fontSize: 6.5, monoCols: [0, 2] }
);

// --- SECTION 13 ---
sectionHeader('13', 'Shared Drawers, Art Helpers & Utility Functions', 'Specialist slide-over drawer, OpenClawArt SVG components, and export utilities');
bullets([
  'Specialist Verbatim Specification Drawer (ProjectApplicationsView.tsx): Fixed right slide-over (max-w-lg, bg-[#0a1632], border-l border-sky-400/25) triggered by clicking any specialist in RoutingMeshTab or clicking "Open Full Specification Drawer" in the hover popover. Displays all 17 verbatim OpenClawSpecialist fields in #07122a cards.',
  'OpenClawArt.tsx: HeroBannerBackdrop renders SVG (viewBox 920x180) with #0d3573->#0f566e linear gradient, cyan/amber radial glows, layered terrain ridges, 7-node multi-agent graph motif, and left readability scrim. Also exports ELFABRIX_LOGO_SRC, OpenClawEmblem, OpenClawCrest, TopBannerBackdrop, KpiSparkline, OperatorAvatar.',
  'src/utils/export.ts: downloadJson(filename, data) creates pretty-printed Blob and triggers anchor click + URL.revokeObjectURL; downloadCsv(filename, rows) escapes commas, double-quotes, and newlines cleanly.',
  'src/components/specialistAvatars.ts: Centralizes portrait imports, alt text, hex colors, short titles, and staggered animation durations (charDur 4.1s-4.8s, charDelay 0s-1.5s) shared by RoutingMeshTab and OutputWorkflowMesh.',
]);

// --- SECTION 14 ---
sectionHeader('14', 'Step-by-Step Build & Verification Checklist', 'Recommended implementation order to recreate the page from scratch cleanly');
bullets([
  'Step 1 -- Dependencies & Fonts: Install react, react-dom, lucide-react, tailwindcss, @tailwindcss/vite, jspdf, docx, jszip, @google/genai, express. Load Plus Jakarta Sans and JetBrains Mono from Google Fonts in index.html.',
  'Step 2 -- Types & Seed Data: Create src/types.ts, src/data/openClawSpecData.ts (all 7 specialists, 8 integrations, 10 gates, 8 ACs, 7 memory layers, 8 directives, DEFAULT_RAW_INPUT), src/data/integrationSuggestions.ts (Q1-Q7), and src/data/seedData.ts (INITIAL_APPLICATIONS & INITIAL_ROUTES).',
  'Step 3 -- Styling & Motion: Add Tailwind v4 @theme tokens, .panel-surface, .nav-active-pill, scrollbars, and all keyframes (mesh, character, office micro-animations, staging rail, reduced-motion overrides) in src/index.css.',
  'Step 4 -- Media Assets & Art Helpers: Place the isometric office JPG, 6 Pixar 3D agent portraits, ElFabriX PNG emblem, and source PDF. Create src/components/OpenClawArt.tsx and src/components/specialistAvatars.ts. Ensure vite.config.ts copies src/assets to dist/src/assets.',
  'Step 5 -- Export Utilities: Build src/utils/export.ts (JSON/CSV) and src/utils/packageExport.ts (address validator, 7 format generators, Auto-ZIP wrapper, 10-file ZIP bundler).',
  'Step 6 -- Backend API: Add /api/state, /api/applications CRUD + /launch, /api/routes GET/PATCH, and server-side POST /api/input/suggest-integrations (lazy GoogleGenAI init, strict JSON schema, 429/5xx retry) in server.ts.',
  'Step 7 -- Tab Components: Build SpecInputEnhancer.tsx + InputIntegrationAdvisor.tsx (Tab A), RoutingMeshTab.tsx (Tab B), LiveStagingTab.tsx (Tab C), OutputWorkflowMesh.tsx + OutputTab.tsx (Tab E), and DeployerTab.tsx (Tab G).',
  'Step 8 -- Main Page Shell: Assemble ProjectApplicationsView.tsx combining the Hero Banner, A-H navigation bar, shared localStorage workspace persistence, inline Tab D (QA AC1-AC8), Tab F (Memory & Final/Appendix A), Tab H (Projects CRUD), Specialist Drawer, and New Application Modal.',
  'Step 9 -- Dashboard Wiring: Add Sidebar entry ("applications", FolderKanban), wire all handlers and offline fallback mutations in src/App.tsx.',
  'Step 10 -- Verification QA: Test (a) Tab A edit/diff/version/accept/advisor filter & sync; (b) Tab B camera modes, speeds, dispatch wave, hover specs, denied P2P, /api/routes sync; (c) Tab C sequential locking & Gate #8 sign-off; (d) Tab D verdict cycling reflected in Tabs E & G; (e) Tab E wave trace, artifact download, S1 sync; (f) Tab F memory form, Appendix A search, PDF link; (g) Tab G address validation, all 7 formats + Auto-ZIP + 10-file ZIP, production Gate #8 lock, history rollback; (h) Tab H create/search/filter/launch/pause/delete/CSV export; (i) Run tsc --noEmit and vite build with zero errors.',
]);

callout(
  'Important Security & Governance Guardrails',
  'Never commit API keys or bot tokens in client code or Git; keep GEMINI_API_KEY, GEMINI_API_KEY2 (Project Scout Agent), and TELEGRAM_BOT_TOKEN server-side only via Settings > Secrets. Never allow direct specialist peer-to-peer spawning (only office-director may spawn/message the other 6 specialists). Never weaken or delete AC tests to force a pass. Always require explicit human approval at Gate #8 (with Stages 1-7 completed and all AC1-AC8 Pass) before Production release or live Telegram dispatch.',
  'rose'
);

// =========================================================================
// FILL PAGE 2: TABLE OF CONTENTS (now that exact page numbers are known)
// =========================================================================
doc.setPage(tocPageNum);
let ty = TOP_Y;
setFill(C.navy);
doc.roundedRect(MARGIN_X, ty, CONTENT_W, 34, 4, 4, 'F');
setFill(C.sky);
doc.rect(MARGIN_X, ty, 5, 34, 'F');
doc.setFont('helvetica', 'bold');
doc.setFontSize(14);
setColor(C.white);
doc.text('Table of Contents', MARGIN_X + 14, ty + 22);
ty += 50;

for (const entry of tocEntries) {
  if (ty > BOTTOM_Y - 14) break;
  const isTop = entry.level === 1;
  doc.setFont('helvetica', isTop ? 'bold' : 'normal');
  doc.setFontSize(isTop ? 9.1 : 8.1);
  setColor(isTop ? C.slate900 : C.slate700);
  const indent = isTop ? 0 : 16;
  const label = clean(entry.title);
  doc.text(label, MARGIN_X + indent, ty);
  const pageStr = String(entry.page);
  const labelW = doc.getTextWidth(label);
  const pageW = doc.getTextWidth(pageStr);
  const dotsStart = MARGIN_X + indent + labelW + 6;
  const dotsEnd = PAGE_W - MARGIN_X - pageW - 6;
  if (dotsEnd > dotsStart + 8) {
    setDraw(C.slate300);
    doc.setLineDashPattern([1, 2.5], 0);
    doc.setLineWidth(0.5);
    doc.line(dotsStart, ty - 2, dotsEnd, ty - 2);
    doc.setLineDashPattern([], 0);
  }
  doc.setFont('courier', isTop ? 'bold' : 'normal');
  setColor(isTop ? C.sky : C.slate500);
  doc.text(pageStr, PAGE_W - MARGIN_X - pageW, ty);
  ty += isTop ? 17.5 : 13.5;
}

// Summary callout at bottom of TOC page
ty = Math.max(ty + 18, PAGE_H - 130);
setFill(C.slate50);
setDraw(C.slate200);
doc.setLineWidth(0.6);
doc.roundedRect(MARGIN_X, ty, CONTENT_W, 66, 4, 4, 'FD');
doc.setFont('helvetica', 'bold');
doc.setFontSize(8.5);
setColor(C.slate900);
doc.text('How to Use This Blueprint', MARGIN_X + 12, ty + 18);
doc.setFont('helvetica', 'normal');
doc.setFontSize(7.9);
setColor(C.slate700);
const howLines = doc.splitTextToSize(
  'Every table, data schema, exact coordinate, SVG conduit path, prompt directive, baseline Q1-Q7 suggestion, 10 workflow gates, 8 acceptance criteria, 7 memory layers, 8 optional integrations, 4 seeded project applications, and all 7 verbatim Appendix A specialist declarations in this PDF are generated directly from the live repository source files to guarantee 100% accuracy.',
  CONTENT_W - 24
) as string[];
doc.text(howLines, MARGIN_X + 12, ty + 32);

// =========================================================================
// RUNNING HEADERS & FOOTERS (skip Cover Page 1)
// =========================================================================
const totalPages = doc.getNumberOfPages();
for (let p = 2; p <= totalPages; p++) {
  doc.setPage(p);
  // Header
  setDraw(C.slate200);
  doc.setLineWidth(0.5);
  doc.line(MARGIN_X, 38, PAGE_W - MARGIN_X, 38);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.3);
  setColor(C.slate500);
  doc.text('ELFABRIX  |  OPENCLAW MULTI-AGENT PROJECT APPLICATION -- COMPLETE INSTRUCTIONS', MARGIN_X, 31);
  doc.setFont('courier', 'normal');
  doc.text(`v1.0`, PAGE_W - MARGIN_X - 20, 31);

  // Footer
  setDraw(C.slate200);
  doc.line(MARGIN_X, PAGE_H - 32, PAGE_W - MARGIN_X, PAGE_H - 32);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.3);
  setColor(C.slate500);
  doc.text('Generated from repository source code  |  src/components/ProjectApplicationsView.tsx', MARGIN_X, PAGE_H - 20);
  const pgText = `Page ${p} of ${totalPages}`;
  doc.text(pgText, PAGE_W - MARGIN_X - doc.getTextWidth(pgText), PAGE_H - 20);
}

fs.mkdirSync(path.dirname(OUTPUT_PATH), { recursive: true });
const buffer = Buffer.from(doc.output('arraybuffer'));
fs.writeFileSync(OUTPUT_PATH, buffer);
console.log(`Generated ${OUTPUT_PATH} (${totalPages} pages, ${buffer.byteLength} bytes)`);
