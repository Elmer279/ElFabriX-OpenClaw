import { Document, HeadingLevel, Packer, Paragraph, TextRun } from 'docx';
import { jsPDF } from 'jspdf';
import JSZip from 'jszip';
import {
  INITIAL_MEMORY_LAYERS,
  OPENCLAW_SPECIALISTS,
  type AcceptanceCriterion,
  type GeneratedProjectBlueprint,
  type OpenClawSpecialist,
  type OptionalIntegration,
  type WorkflowGate,
} from '../data/openClawSpecData';

export const AUTO_ZIP_THRESHOLD_OPTIONS = [
  { label: '25 KB', bytes: 25 * 1024 },
  { label: '50 KB', bytes: 50 * 1024 },
  { label: '100 KB', bytes: 100 * 1024 },
  { label: 'Always ZIP', bytes: 1 },
] as const;

export type ExportFormat = 'pdf' | 'docx' | 'html' | 'json' | 'md' | 'ts' | 'py' | 'zip';

export interface OutputDestination {
  outputPath: string;
  hostingUrl: string;
  repoBranch: string;
  runtime: string;
  placementNotes: string;
}

export interface ReleasePayload {
  exportedAt: string;
  projectName: string;
  target: 'local' | 'staging' | 'production';
  targetLabel: string;
  version: string;
  releaseNote: string;
  deployAddress: string;
  destination: OutputDestination;
  acceptedUserInput: string;
  originalUserInput: string;
  gate8Approved: boolean;
  safeguards: {
    runTestsFirst: boolean;
    backupBeforeDeploy: boolean;
    keepTelegramMocked: boolean;
  };
  integrations: OptionalIntegration[];
  gates: WorkflowGate[];
  acs: AcceptanceCriterion[];
  envTemplate: string;
  runCommands: string;
  rollbackCommand: string;
  blueprint?: GeneratedProjectBlueprint | null;
}

export interface AddressValidation {
  valid: boolean;
  normalized: string;
  protocol: 'https' | 'http' | 'ssh' | 'git' | 's3' | 'path' | 'invalid';
  hint: string;
}

export function validateDeployAddress(raw: string): AddressValidation {
  const value = raw.trim();
  if (!value) {
    return {
      valid: false,
      normalized: '',
      protocol: 'invalid',
      hint: 'Enter a deployment URL, SSH target, Git remote, S3 bucket, or server folder path.',
    };
  }
  if (/^https:\/\//i.test(value)) {
    try {
      const u = new URL(value);
      return {
        valid: Boolean(u.hostname),
        normalized: u.toString(),
        protocol: 'https',
        hint: `HTTPS endpoint ready (${u.hostname})`,
      };
    } catch {
      return { valid: false, normalized: value, protocol: 'invalid', hint: 'Malformed HTTPS URL.' };
    }
  }
  if (/^http:\/\//i.test(value)) {
    try {
      const u = new URL(value);
      return {
        valid: Boolean(u.hostname),
        normalized: u.toString(),
        protocol: 'http',
        hint:
          u.hostname === 'localhost' || u.hostname === '127.0.0.1'
            ? 'Local HTTP endpoint ready.'
            : 'Plain HTTP detected — prefer HTTPS for staging/production.',
      };
    } catch {
      return { valid: false, normalized: value, protocol: 'invalid', hint: 'Malformed HTTP URL.' };
    }
  }
  if (/^ssh:\/\//i.test(value) || /^[a-z0-9._-]+@[a-z0-9.-]+:/i.test(value)) {
    if (/^git@/i.test(value) || value.endsWith('.git')) {
      return { valid: true, normalized: value, protocol: 'git', hint: 'Git remote deployment target ready.' };
    }
    return { valid: true, normalized: value, protocol: 'ssh', hint: 'SSH server target ready.' };
  }
  if (/^s3:\/\//i.test(value)) {
    return { valid: true, normalized: value, protocol: 's3', hint: 'Object storage bucket target ready.' };
  }
  if (value.startsWith('/') || value.startsWith('./') || value.startsWith('../')) {
    return { valid: true, normalized: value, protocol: 'path', hint: 'Filesystem deployment directory ready.' };
  }
  if (/^[a-z0-9.-]+\.[a-z]{2,}(\/.*)?$/i.test(value)) {
    return {
      valid: true,
      normalized: `https://${value}`,
      protocol: 'https',
      hint: `Normalized to https://${value}`,
    };
  }
  return {
    valid: false,
    normalized: value,
    protocol: 'invalid',
    hint: 'Use https://, ssh://, git@, s3://, or a valid folder path (/var/www/...).',
  };
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function sanitizeSlug(input: string): string {
  return (
    input
      .toLowerCase()
      .replace(/[^a-z0-9._-]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'release'
  );
}

export function buildPlacementGuide(p: ReleasePayload): string {
  return [
    `${p.projectName} — Output Placement Guide`,
    `Version: ${p.version} (${p.targetLabel})`,
    `Exported: ${p.exportedAt}`,
    '',
    '1. DEPLOYMENT ADDRESS (EXPORT TARGET)',
    `   Address: ${p.deployAddress || 'Not specified'}`,
    '',
    '2. USERS INPUT — WHERE TO PLACE THE FINISHED PRODUCT / OUTPUT',
    `   Destination Path: ${p.destination.outputPath || 'Not specified'}`,
    `   Live Hosting URL: ${p.destination.hostingUrl || 'Not specified'}`,
    `   Repo / Branch:    ${p.destination.repoBranch || 'Not specified'}`,
    `   Target Runtime:   ${p.destination.runtime || 'Not specified'}`,
    `   Placement Notes:  ${p.destination.placementNotes || 'None provided'}`,
    '',
    '3. RECOMMENDED DEPLOYMENT ORDER',
    '   a) Copy release files and workspace/ into the Destination Path above.',
    '   b) Confirm openclaw.json and OpenClaw_Agent_Specs.md match the seven specialist agents.',
    '   c) Populate .env from .env.example on the host (never commit secrets).',
    '   d) Run pre-deploy AC1–AC8 checks (python3 -m unittest discover -v) and backup snapshot.',
    '   e) Launch via OpenClaw CLI (python3 office/office.py; openclaw agent --agent office-deployer).',
    '   f) Publish or upload the bundle to the Deployment Address after Gate #8 approval.',
    '   g) Verify health endpoint at the Live Hosting URL.',
  ].join('\n');
}

const OPENCLAW_RUNTIME_CONTEXT = {
  framework: 'OpenClaw Multi-Agent System',
  orchestrator: 'main-agent',
  specialists: [
    'office-director',
    'office-researcher',
    'office-architect',
    'office-builder',
    'office-assessor',
    'office-publisher',
    'office-deployer',
  ],
  specReference: 'OpenClaw_Agent_Specs.md',
  memoryFile: 'MEMORY.md',
  configFile: 'openclaw.json',
  cliEntry: 'python3 office/office.py',
  workspaceArtifacts: [
    'workspace/01_plan.md',
    'workspace/02_research.md',
    'workspace/03_design.md',
    'workspace/04_build_notes.md',
    'workspace/05_assessment.md',
    'workspace/06_handover.md',
    'workspace/07_deploy_manifest.json',
  ],
};

export function generateJsonString(p: ReleasePayload): string {
  return JSON.stringify(
    {
      openclawRuntime: OPENCLAW_RUNTIME_CONTEXT,
      exportedAt: p.exportedAt,
      projectName: p.projectName,
      target: p.target,
      targetLabel: p.targetLabel,
      version: p.version,
      releaseNote: p.releaseNote,
      exportAddress: p.deployAddress,
      outputDestination: p.destination,
      gate8Approved: p.gate8Approved,
      safeguards: p.safeguards,
      userInput: {
        acceptedEnhanced: p.acceptedUserInput || null,
        originalRaw: p.originalUserInput || null,
      },
      enabledIntegrations: p.integrations
        .filter((i) => i.enabled)
        .map((i) => ({ id: i.id, name: i.name, category: i.category, priority: i.priority })),
      stages: p.gates.map((g) => ({
        stage: g.stage,
        title: g.title,
        owner: g.owner,
        status: g.status,
        expectedOutput: g.expectedOutput,
      })),
      acceptanceCriteria: p.acs.map((ac) => ({
        id: ac.id,
        category: ac.category,
        requirement: ac.requirement,
        verdict: ac.verdict,
      })),
      commands: {
        deploy: p.runCommands,
        rollback: p.rollbackCommand,
      },
      envTemplate: p.envTemplate,
    },
    null,
    2
  );
}

export function generateMarkdownString(p: ReleasePayload): string {
  const completedGates = p.gates.filter((g) => g.status === 'Completed').length;
  const passedAcs = p.acs.filter((a) => a.verdict === 'Pass').length;
  const enabled = p.integrations.filter((i) => i.enabled);

  return [
    `# ${p.projectName} — OpenClaw Deployment Package (${p.version})`,
    '',
    `- **OpenClaw Runtime:** ${OPENCLAW_RUNTIME_CONTEXT.framework} (\`${OPENCLAW_RUNTIME_CONTEXT.cliEntry}\`)`,
    `- **OpenClaw Specialists:** ${OPENCLAW_RUNTIME_CONTEXT.specialists.map((s) => `\`${s}\``).join(', ')}`,
    `- **Spec & Memory:** \`${OPENCLAW_RUNTIME_CONTEXT.specReference}\` · \`${OPENCLAW_RUNTIME_CONTEXT.memoryFile}\``,
    `- **Environment:** ${p.targetLabel} (\`${p.target}\`)`,
    `- **Exported At:** ${p.exportedAt}`,
    `- **Gate #8 Approved:** ${p.gate8Approved ? 'Yes' : 'No (Production locked)'}`,
    `- **Export Address:** \`${p.deployAddress || 'Not specified'}\``,
    `- **Release Note:** ${p.releaseNote}`,
    '',
    '## Users Input — Output Destination',
    `- **Output Path / Folder:** \`${p.destination.outputPath || 'Not specified'}\``,
    `- **Live Hosting URL:** ${p.destination.hostingUrl || 'Not specified'}`,
    `- **Repository / Branch:** \`${p.destination.repoBranch || 'Not specified'}\``,
    `- **Target Runtime:** ${p.destination.runtime || 'Not specified'}`,
    `- **Placement Notes:** ${p.destination.placementNotes || 'None'}`,
    '',
    '## Project User Input',
    '### Accepted Enhanced Input',
    p.acceptedUserInput ? p.acceptedUserInput : '_No accepted enhanced input yet._',
    '',
    '### Original Raw Input',
    p.originalUserInput ? p.originalUserInput : '_None recorded._',
    '',
    '## Readiness Snapshot',
    `- Completed Stages: ${completedGates} / ${p.gates.length}`,
    `- Passing Acceptance Criteria: ${passedAcs} / ${p.acs.length}`,
    `- Enabled Integrations: ${enabled.length} / ${p.integrations.length}`,
    '',
    '## Enabled Integrations',
    ...(enabled.length > 0
      ? enabled.map((i) => `- **${i.name}** (${i.category} · ${i.priority}) — ${i.description}`)
      : ['- _None enabled._']),
    '',
    '## Live Staging Gates (1–10)',
    ...p.gates.map(
      (g) => `- **Stage ${g.stage}: ${g.title}** — ${g.status} (\`${g.owner}\`) · Output: \`${g.expectedOutput}\``
    ),
    '',
    '## QA Matrix (AC1–AC8)',
    ...p.acs.map((a) => `- **${a.id} (${a.category}):** ${a.verdict} — ${a.requirement}`),
    '',
    '## Deployment Commands',
    '```bash',
    p.runCommands,
    '```',
    '',
    '## Rollback Command',
    '```bash',
    p.rollbackCommand,
    '```',
    '',
    '## .env.example',
    '```env',
    p.envTemplate,
    '```',
  ].join('\n');
}

export function generateHtmlString(p: ReleasePayload): string {
  const completedGates = p.gates.filter((g) => g.status === 'Completed').length;
  const passedAcs = p.acs.filter((a) => a.verdict === 'Pass').length;
  const enabled = p.integrations.filter((i) => i.enabled);

  const gatesRows = p.gates
    .map(
      (g) => `
      <tr>
        <td>${g.stage}</td>
        <td><strong>${escapeHtml(g.title)}</strong><div class="muted">${escapeHtml(g.expectedOutput)}</div></td>
        <td><code>${escapeHtml(g.owner)}</code></td>
        <td><span class="status">${escapeHtml(g.status)}</span></td>
      </tr>`
    )
    .join('');

  const acRows = p.acs
    .map(
      (a) => `
      <tr>
        <td><code>${escapeHtml(a.id)}</code></td>
        <td><strong>${escapeHtml(a.category)}</strong></td>
        <td>${escapeHtml(a.requirement)}</td>
        <td><span class="status">${escapeHtml(a.verdict)}</span></td>
      </tr>`
    )
    .join('');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(p.projectName)} — Release ${escapeHtml(p.version)}</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; background: #07122a; color: #e2e8f0; margin: 0; padding: 32px; line-height: 1.5; }
    .container { max-width: 960px; margin: 0 auto; background: #0c1b3a; border: 1px solid rgba(56,189,248,0.28); border-radius: 16px; padding: 32px; }
    h1 { margin: 0 0 6px; font-size: 24px; color: #fff; }
    h2 { margin: 28px 0 10px; font-size: 16px; color: #7dd3fc; border-bottom: 1px solid rgba(255,255,255,0.1); padding-bottom: 6px; }
    .muted { color: #94a3b8; font-size: 12px; }
    .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 12px; margin-top: 16px; }
    .card { background: #07122a; border: 1px solid rgba(255,255,255,0.1); border-radius: 10px; padding: 12px; font-size: 13px; }
    .label { color: #94a3b8; font-size: 11px; text-transform: uppercase; letter-spacing: 0.04em; margin-bottom: 4px; }
    code, pre { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
    pre { background: #050d21; border: 1px solid rgba(255,255,255,0.1); border-radius: 10px; padding: 14px; overflow-x: auto; font-size: 12px; white-space: pre-wrap; }
    table { width: 100%; border-collapse: collapse; font-size: 13px; }
    th, td { text-align: left; padding: 8px 10px; border-bottom: 1px solid rgba(255,255,255,0.08); vertical-align: top; }
    th { color: #94a3b8; font-weight: 600; font-size: 12px; text-align: center; }
    .status { font-weight: 600; color: #38bdf8; }
  </style>
</head>
<body>
  <div class="container">
    <h1>${escapeHtml(p.projectName)} — Release ${escapeHtml(p.version)}</h1>
    <div class="muted">${escapeHtml(OPENCLAW_RUNTIME_CONTEXT.framework)} · ${escapeHtml(p.targetLabel)} · Exported ${escapeHtml(p.exportedAt)} · Gate #8: ${p.gate8Approved ? 'Approved' : 'Pending'}</div>

    <div class="grid">
      <div class="card"><div class="label">OpenClaw Runtime</div><code>${escapeHtml(OPENCLAW_RUNTIME_CONTEXT.cliEntry)}</code></div>
      <div class="card"><div class="label">Export Deployment Address</div><code>${escapeHtml(p.deployAddress || 'Not specified')}</code></div>
      <div class="card"><div class="label">Output Destination Path</div><code>${escapeHtml(p.destination.outputPath || 'Not specified')}</code></div>
      <div class="card"><div class="label">Hosting URL</div><div>${escapeHtml(p.destination.hostingUrl || 'Not specified')}</div></div>
      <div class="card"><div class="label">Readiness</div><div>${completedGates}/${p.gates.length} gates · ${passedAcs}/${p.acs.length} ACs · ${enabled.length} integrations</div></div>
    </div>

    <h2>Users Input — Where to Place Finished Output</h2>
    <div class="card">
      <div><strong>Repository / Branch:</strong> <code>${escapeHtml(p.destination.repoBranch || 'Not specified')}</code></div>
      <div><strong>Runtime:</strong> ${escapeHtml(p.destination.runtime || 'Not specified')}</div>
      <div style="margin-top:6px"><strong>Placement Notes:</strong> ${escapeHtml(p.destination.placementNotes || 'None provided')}</div>
    </div>

    <h2>Project User Input</h2>
    <pre>${escapeHtml(p.acceptedUserInput || p.originalUserInput || 'No user input recorded.')}</pre>

    <h2>Live Staging Gates (1–10)</h2>
    <table><thead><tr><th>#</th><th>Stage</th><th>Owner</th><th>Status</th></tr></thead><tbody>${gatesRows}</tbody></table>

    <h2>QA Acceptance Criteria (AC1–AC8)</h2>
    <table><thead><tr><th>ID</th><th>Category</th><th>Requirement</th><th>Verdict</th></tr></thead><tbody>${acRows}</tbody></table>

    <h2>Deployment Commands</h2>
    <pre>${escapeHtml(p.runCommands)}</pre>

    <h2>Rollback Command</h2>
    <pre>${escapeHtml(p.rollbackCommand)}</pre>

    <h2>.env.example</h2>
    <pre>${escapeHtml(p.envTemplate)}</pre>
  </div>
</body>
</html>`;
}

export function generateTypeScriptString(p: ReleasePayload): string {
  const configObj = {
    openclawRuntime: OPENCLAW_RUNTIME_CONTEXT,
    projectName: p.projectName,
    version: p.version,
    environment: p.target,
    exportedAt: p.exportedAt,
    deployAddress: p.deployAddress,
    destination: p.destination,
    gate8Approved: p.gate8Approved,
    safeguards: p.safeguards,
    enabledIntegrations: p.integrations.filter((i) => i.enabled).map((i) => i.id),
    completedGates: p.gates.filter((g) => g.status === 'Completed').map((g) => g.stage),
    passedAcs: p.acs.filter((a) => a.verdict === 'Pass').map((a) => a.id),
  };

  return `// Auto-generated OpenClaw deployment configuration for ${p.projectName}
export interface OpenClawReleaseConfig {
  openclawRuntime: {
    framework: string;
    orchestrator: string;
    specialists: string[];
    specReference: string;
    memoryFile: string;
    configFile: string;
    cliEntry: string;
    workspaceArtifacts: string[];
  };
  projectName: string;
  version: string;
  environment: 'local' | 'staging' | 'production';
  exportedAt: string;
  deployAddress: string;
  destination: {
    outputPath: string;
    hostingUrl: string;
    repoBranch: string;
    runtime: string;
    placementNotes: string;
  };
  gate8Approved: boolean;
  safeguards: {
    runTestsFirst: boolean;
    backupBeforeDeploy: boolean;
    keepTelegramMocked: boolean;
  };
  enabledIntegrations: string[];
  completedGates: number[];
  passedAcs: string[];
}

export const releaseConfig: OpenClawReleaseConfig = ${JSON.stringify(configObj, null, 2)};

export default releaseConfig;
`;
}

export function generatePythonScriptString(p: ReleasePayload): string {
  return `#!/usr/bin/env python3
"""OpenClaw deployment helper for ${p.projectName} (${p.version})."""
import json
import os
from pathlib import Path

RELEASE = {
    "openclaw_framework": ${JSON.stringify(OPENCLAW_RUNTIME_CONTEXT.framework)},
    "openclaw_specialists": ${JSON.stringify(OPENCLAW_RUNTIME_CONTEXT.specialists)},
    "openclaw_cli": ${JSON.stringify(OPENCLAW_RUNTIME_CONTEXT.cliEntry)},
    "spec_reference": ${JSON.stringify(OPENCLAW_RUNTIME_CONTEXT.specReference)},
    "memory_file": ${JSON.stringify(OPENCLAW_RUNTIME_CONTEXT.memoryFile)},
    "project": ${JSON.stringify(p.projectName)},
    "version": ${JSON.stringify(p.version)},
    "environment": ${JSON.stringify(p.target)},
    "deploy_address": ${JSON.stringify(p.deployAddress)},
    "output_path": ${JSON.stringify(p.destination.outputPath)},
    "hosting_url": ${JSON.stringify(p.destination.hostingUrl)},
    "repo_branch": ${JSON.stringify(p.destination.repoBranch)},
    "runtime": ${JSON.stringify(p.destination.runtime)},
    "gate8_approved": ${p.gate8Approved ? 'True' : 'False'},
    "keep_telegram_mocked": ${p.safeguards.keepTelegramMocked ? 'True' : 'False'},
}

def main() -> None:
    dest = Path(RELEASE["output_path"] or "./dist/inquiry-desk")
    dest.mkdir(parents=True, exist_ok=True)
    manifest_path = dest / "release_manifest.json"
    manifest_path.write_text(json.dumps(RELEASE, indent=2), encoding="utf-8")
    print(f"Prepared release {RELEASE['version']} at {manifest_path}")
    print(f"Target deploy address: {RELEASE['deploy_address']}")
    if RELEASE["environment"] == "production" and not RELEASE["gate8_approved"]:
        raise SystemExit("Blocked: Gate #8 human release approval is required.")
    print("Verify .env values before starting service:", os.getenv("APP_ENV", RELEASE["environment"]))

if __name__ == "__main__":
    main()
`;
}

export function generatePdfBlob(p: ReleasePayload): Blob {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const margin = 44;
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const maxWidth = pageWidth - margin * 2;
  let y = 52;

  const ensureSpace = (needed = 24) => {
    if (y + needed > pageHeight - 48) {
      doc.addPage();
      y = 48;
    }
  };

  const addHeading = (title: string) => {
    ensureSpace(32);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(14, 116, 144);
    doc.text(title, margin, y);
    y += 6;
    doc.setDrawColor(186, 230, 253);
    doc.setLineWidth(0.7);
    doc.line(margin, y, pageWidth - margin, y);
    y += 14;
  };

  const addText = (text: string, opts?: { mono?: boolean; size?: number; bold?: boolean }) => {
    doc.setFont(opts?.mono ? 'courier' : 'helvetica', opts?.bold ? 'bold' : 'normal');
    doc.setFontSize(opts?.size ?? 9.5);
    doc.setTextColor(30, 41, 59);
    const lines = doc.splitTextToSize(text || '—', maxWidth) as string[];
    for (const line of lines) {
      ensureSpace(14);
      doc.text(line, margin, y);
      y += opts?.size ? opts.size + 3.5 : 13;
    }
    y += 4;
  };

  // Header
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.setTextColor(15, 23, 42);
  doc.text(`${p.projectName}`, margin, y);
  y += 20;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(71, 85, 105);
  doc.text(
    `Release ${p.version} · ${p.targetLabel} · Gate #8: ${p.gate8Approved ? 'Approved' : 'Pending'} · ${p.exportedAt}`,
    margin,
    y
  );
  y += 22;

  addHeading('1. Export Deployment Address');
  addText(`Address: ${p.deployAddress || 'Not specified'}`, { mono: true });
  addText(`Release Note: ${p.releaseNote}`);

  addHeading('2. Users Input — Output Destination');
  addText(`Output Path: ${p.destination.outputPath || 'Not specified'}`, { mono: true });
  addText(`Hosting URL: ${p.destination.hostingUrl || 'Not specified'}`);
  addText(`Repository / Branch: ${p.destination.repoBranch || 'Not specified'}`, { mono: true });
  addText(`Runtime: ${p.destination.runtime || 'Not specified'}`);
  addText(`Placement Notes: ${p.destination.placementNotes || 'None'}`);

  addHeading('3. Project User Input');
  addText(p.acceptedUserInput || p.originalUserInput || 'No user input recorded.');

  addHeading('4. Live Staging Gates (1–10)');
  for (const g of p.gates) {
    addText(`Stage ${g.stage}: ${g.title} [${g.status}] (${g.owner}) — ${g.expectedOutput}`);
  }

  addHeading('5. QA Acceptance Criteria (AC1–AC8)');
  for (const a of p.acs) {
    addText(`${a.id} (${a.category}) [${a.verdict}]: ${a.requirement}`);
  }

  addHeading('6. Enabled Integrations');
  const enabled = p.integrations.filter((i) => i.enabled);
  if (enabled.length === 0) {
    addText('No optional integrations currently enabled.');
  } else {
    for (const i of enabled) {
      addText(`• ${i.name} (${i.category} · ${i.priority}): ${i.description}`);
    }
  }

  addHeading('7. Deployment Commands & Rollback');
  addText(p.runCommands, { mono: true, size: 8.5 });
  addText(`Rollback:\n${p.rollbackCommand}`, { mono: true, size: 8.5 });

  addHeading('8. .env.example');
  addText(p.envTemplate, { mono: true, size: 8.5 });

  // Footer page numbers
  const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(148, 163, 184);
    doc.text(`${p.projectName} · ${p.version} · Page ${i} of ${pages}`, margin, pageHeight - 24);
  }

  return doc.output('blob');
}

export async function generateWordBlob(p: ReleasePayload): Promise<Blob> {
  const makeBullets = (items: string[]) =>
    items.map(
      (line) =>
        new Paragraph({
          text: line,
          bullet: { level: 0 },
          spacing: { after: 60 },
        })
    );

  const enabled = p.integrations.filter((i) => i.enabled);

  const doc = new Document({
    sections: [
      {
        children: [
          new Paragraph({
            text: `${p.projectName} — Release ${p.version}`,
            heading: HeadingLevel.TITLE,
          }),
          new Paragraph({
            children: [
              new TextRun({
                text: `${p.targetLabel} · Exported ${p.exportedAt} · Gate #8: ${
                  p.gate8Approved ? 'Approved' : 'Pending'
                }`,
                italics: true,
              }),
            ],
            spacing: { after: 200 },
          }),

          new Paragraph({ text: '1. Export Deployment Address', heading: HeadingLevel.HEADING_1 }),
          new Paragraph({ text: `Address: ${p.deployAddress || 'Not specified'}`, spacing: { after: 80 } }),
          new Paragraph({ text: `Release Note: ${p.releaseNote}`, spacing: { after: 160 } }),

          new Paragraph({ text: '2. Users Input — Output Destination', heading: HeadingLevel.HEADING_1 }),
          ...makeBullets([
            `Output Path / Folder: ${p.destination.outputPath || 'Not specified'}`,
            `Hosting URL: ${p.destination.hostingUrl || 'Not specified'}`,
            `Repository / Branch: ${p.destination.repoBranch || 'Not specified'}`,
            `Target Runtime: ${p.destination.runtime || 'Not specified'}`,
            `Placement Notes: ${p.destination.placementNotes || 'None'}`,
          ]),

          new Paragraph({ text: '3. Project User Input', heading: HeadingLevel.HEADING_1 }),
          new Paragraph({
            text: p.acceptedUserInput || p.originalUserInput || 'No user input recorded.',
            spacing: { after: 160 },
          }),

          new Paragraph({ text: '4. Live Staging Gates (1–10)', heading: HeadingLevel.HEADING_1 }),
          ...makeBullets(
            p.gates.map(
              (g) => `Stage ${g.stage}: ${g.title} [${g.status}] (${g.owner}) — ${g.expectedOutput}`
            )
          ),

          new Paragraph({ text: '5. QA Acceptance Criteria (AC1–AC8)', heading: HeadingLevel.HEADING_1 }),
          ...makeBullets(p.acs.map((a) => `${a.id} (${a.category}) [${a.verdict}]: ${a.requirement}`)),

          new Paragraph({ text: '6. Enabled Integrations', heading: HeadingLevel.HEADING_1 }),
          ...makeBullets(
            enabled.length > 0
              ? enabled.map((i) => `${i.name} (${i.category} · ${i.priority}) — ${i.description}`)
              : ['No optional integrations enabled.']
          ),

          new Paragraph({ text: '7. Deployment Commands', heading: HeadingLevel.HEADING_1 }),
          new Paragraph({
            children: [new TextRun({ text: p.runCommands, font: 'Courier New', size: 18 })],
            spacing: { after: 140 },
          }),

          new Paragraph({ text: '8. Rollback Command', heading: HeadingLevel.HEADING_1 }),
          new Paragraph({
            children: [new TextRun({ text: p.rollbackCommand, font: 'Courier New', size: 18 })],
            spacing: { after: 140 },
          }),

          new Paragraph({ text: '9. .env.example', heading: HeadingLevel.HEADING_1 }),
          new Paragraph({
            children: [new TextRun({ text: p.envTemplate, font: 'Courier New', size: 18 })],
          }),
        ],
      },
    ],
  });

  return Packer.toBlob(doc);
}

export function downloadBlob(filename: string, blob: Blob): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export async function generateFormatBlob(
  format: Exclude<ExportFormat, 'zip'>,
  payload: ReleasePayload
): Promise<{ filename: string; blob: Blob }> {
  const slug = sanitizeSlug(`${payload.projectName}-${payload.target}-${payload.version}`);
  switch (format) {
    case 'pdf':
      return { filename: `${slug}.pdf`, blob: generatePdfBlob(payload) };
    case 'docx':
      return { filename: `${slug}.docx`, blob: await generateWordBlob(payload) };
    case 'html':
      return {
        filename: `${slug}.html`,
        blob: new Blob([generateHtmlString(payload)], { type: 'text/html;charset=utf-8' }),
      };
    case 'json':
      return {
        filename: `${slug}.json`,
        blob: new Blob([generateJsonString(payload)], { type: 'application/json;charset=utf-8' }),
      };
    case 'md':
      return {
        filename: `${slug}.md`,
        blob: new Blob([generateMarkdownString(payload)], { type: 'text/markdown;charset=utf-8' }),
      };
    case 'ts':
      return {
        filename: `${slug}.config.ts`,
        blob: new Blob([generateTypeScriptString(payload)], {
          type: 'text/typescript;charset=utf-8',
        }),
      };
    case 'py':
      return {
        filename: `deploy_${sanitizeSlug(payload.version)}.py`,
        blob: new Blob([generatePythonScriptString(payload)], {
          type: 'text/x-python;charset=utf-8',
        }),
      };
  }
}

export async function downloadWithAutoZip(
  format: Exclude<ExportFormat, 'zip'>,
  payload: ReleasePayload,
  autoZipThresholdBytes: number
): Promise<{ filename: string; sizeBytes: number; zipped: boolean }> {
  const { filename, blob } = await generateFormatBlob(format, payload);
  if (blob.size >= autoZipThresholdBytes) {
    const folderName = sanitizeSlug(`${payload.projectName}-${payload.target}-${payload.version}`);
    const zip = new JSZip();
    const folder = zip.folder(folderName) ?? zip;
    folder.file(filename, blob);
    folder.file('README_PLACEMENT.txt', buildPlacementGuide(payload));
    folder.file('manifest.json', generateJsonString(payload));
    const zipBlob = await zip.generateAsync({
      type: 'blob',
      compression: 'DEFLATE',
      compressionOptions: { level: 6 },
    });
    const zipName = `${folderName}-${format}.zip`;
    downloadBlob(zipName, zipBlob);
    return { filename: zipName, sizeBytes: zipBlob.size, zipped: true };
  }
  downloadBlob(filename, blob);
  return { filename, sizeBytes: blob.size, zipped: false };
}

function buildOpenClawConfigJson(p: ReleasePayload): string {
  return JSON.stringify(
    {
      schema: 'openclaw/v1',
      project: p.projectName,
      version: p.version,
      exportedAt: p.exportedAt,
      target: p.target,
      gate8HumanApprovalRequired: true,
      gate8Approved: p.gate8Approved,
      orchestrator: {
        id: 'main-agent',
        dispatchTarget: 'office-director',
        memoryFile: 'MEMORY.md',
        specsFile: 'OpenClaw_Agent_Specs.md',
      },
      agents: OPENCLAW_SPECIALISTS.map((sp) => ({
        id: sp.agentId,
        name: sp.name,
        skill: `skills/${sp.agentId}/SKILL.md`,
        output: sp.output,
        mcp: sp.mcp,
        permissions: sp.permissions,
        modelSettings: sp.modelSettings,
      })),
      enabledIntegrations: p.integrations
        .filter((i) => i.enabled)
        .map((i) => ({ id: i.id, name: i.name, category: i.category, priority: i.priority })),
      safeguards: p.safeguards,
    },
    null,
    2
  );
}

function buildOpenClawAgentSpecsMd(blueprint?: GeneratedProjectBlueprint | null): string {
  const sections = OPENCLAW_SPECIALISTS.map((sp) => {
    const firstAssignment = blueprint?.specialistAssignments?.[sp.agentId] || sp.firstAssignment;
    return [
      `## ${sp.name} (\`${sp.agentId}\`)`,
      `- **Soul:** ${sp.soul}`,
      `- **Job description:** ${sp.jobDescription}`,
      `- **Model & settings:** ${sp.modelSettings}`,
      `- **Tools:** ${sp.tools}`,
      `- **Skills:** ${sp.skills}`,
      `- **Memory:** ${sp.memory}`,
      `- **MCP:** ${sp.mcp}`,
      `- **Plugins:** ${sp.plugins}`,
      `- **Integrations:** ${sp.integrations}`,
      `- **CLI:** ${sp.cli}`,
      `- **Connectors:** ${sp.connectors}`,
      `- **API:** ${sp.api}`,
      `- **Permissions:** ${sp.permissions}`,
      `- **Output:** ${sp.output}`,
      `- **Success measure:** ${sp.successMeasure}`,
      `- **Never:** ${sp.never}`,
      `- **First assignment:** ${firstAssignment}`,
    ].join('\n');
  });
  const header = blueprint
    ? [`# OpenClaw_Agent_Specs.md`, '', `Project: ${blueprint.projectTitle} (Adapted from OpenClaw Multi-Agent reference structure)`, `Total specialists: ${OPENCLAW_SPECIALISTS.length}`]
    : ['# OpenClaw_Agent_Specs.md', '', `Total specialists: ${OPENCLAW_SPECIALISTS.length}`];
  return [...header, '', ...sections].join('\n\n');
}

function buildMemoryMd(p: ReleasePayload): string {
  return [
    '# MEMORY.md',
    '',
    `Project: ${p.projectName} (${p.version})`,
    `Target: ${p.targetLabel}`,
    `Gate #8 Approved: ${p.gate8Approved ? 'Yes' : 'Pending Human Approval'}`,
    '',
    ...INITIAL_MEMORY_LAYERS.flatMap((layer) => [
      `## ${layer.name} (\`${layer.filePath}\`)`,
      `Scope: ${layer.scope} | Retention: ${layer.retention}`,
      layer.summary,
      ...layer.entries.map((e) => `- [${e.verified ? 'Verified' : 'Draft'}] **${e.title}** (${e.date}): ${e.detail}`),
      '',
    ]),
  ].join('\n');
}

function buildSpecialistSkillMd(sp: OpenClawSpecialist, blueprint?: GeneratedProjectBlueprint | null): string {
  const firstAssignment = blueprint?.specialistAssignments?.[sp.agentId] || sp.firstAssignment;
  return [
    '---',
    `name: ${sp.agentId}`,
    `description: "${sp.name} — ${sp.jobDescription.replace(/"/g, "'")}"`,
    '---',
    '',
    `# ${sp.name} (\`${sp.agentId}\`)`,
    '',
    `## Soul`,
    sp.soul,
    '',
    `## Job Description`,
    sp.jobDescription,
    '',
    `## Configuration & Permissions`,
    `- **Tools:** ${sp.tools}`,
    `- **MCP:** ${sp.mcp}`,
    `- **CLI:** ${sp.cli}`,
    `- **Permissions:** ${sp.permissions}`,
    `- **Expected Output:** ${sp.output}`,
    `- **Success Measure:** ${sp.successMeasure}`,
    '',
    `## Hard Restrictions (Never)`,
    sp.never,
    '',
    `## First Assignment${blueprint ? ` (${blueprint.projectTitle})` : ''}`,
    firstAssignment,
    '',
  ].join('\n');
}

function buildWorkspaceFiles(p: ReleasePayload): Array<{ path: string; content: string }> {
  const bp = p.blueprint;
  const enabled = p.integrations.filter((i) => i.enabled);
  const passedAcs = p.acs.filter((a) => a.verdict === 'Pass').length;
  const completedGates = p.gates.filter((g) => g.status === 'Completed').length;

  return [
    {
      path: 'workspace/01_plan.md',
      content:
        bp?.artifacts?.planMd?.trim() ||
        [
          '# workspace/01_plan.md',
          '',
          `Owner: \`office-director\` | Completed Gates: ${completedGates}/${p.gates.length}`,
          '',
          '## Accepted Requirements',
          p.acceptedUserInput || p.originalUserInput || 'No accepted brief provided.',
          '',
          '## Acceptance Criteria',
          ...p.acs.map((a) => `- **${a.id}** (${a.category}) [${a.verdict}]: ${a.requirement}`),
        ].join('\n'),
    },
    {
      path: 'workspace/02_research.md',
      content:
        bp?.artifacts?.researchMd?.trim() ||
        [
          '# workspace/02_research.md',
          '',
          'Owner: `office-researcher`',
          '',
          '## Enabled Integrations',
          ...(enabled.length > 0
            ? enabled.map((i) => `- **${i.name}** (${i.category} · ${i.pricing}): ${i.purpose} — Security: ${i.securityNotes}`)
            : ['- None enabled.']),
        ].join('\n'),
    },
    {
      path: 'workspace/03_design.md',
      content:
        bp?.artifacts?.designMd?.trim() ||
        [
          '# workspace/03_design.md',
          '',
          'Owner: `office-architect`',
          '',
          '## Reference Data Model',
          '`inquiries(id PRIMARY KEY, received_at, name, contact, message, category, draft, status, sent_at)`',
          '',
          '## Workflow State Machine',
          '`new -> drafted -> approved -> sent`',
          '',
          '## Contracts',
          '- `rules.json` — editable classification rules',
          '- `templates.json` — editable draft reply templates',
          '- `Sender` interface — `OutboxSender` (default) / `TelegramSender` (approval-gated)',
        ].join('\n'),
    },
    {
      path: 'workspace/04_build_notes.md',
      content:
        bp?.artifacts?.buildNotesMd?.trim() ||
        [
          '# workspace/04_build_notes.md',
          '',
          'Owner: `office-builder`',
          '',
          '## Package Layout',
          '`inquiry_desk/{__main__,cli,store,importer,classify,drafts,sender,report}.py`',
          '',
          '## Build Safeguards',
          '- Parameterized SQLite queries only',
          '- Telegram Bot API mocked during automated tests',
          '- Isolated temporary database per test run',
          '- Secrets excluded from source control (`.env.example` only)',
        ].join('\n'),
    },
    {
      path: 'workspace/05_assessment.md',
      content:
        bp?.artifacts?.assessmentMd?.trim() ||
        [
          '# workspace/05_assessment.md',
          '',
          `Owner: \`office-assessor\` | Passed ACs: ${passedAcs}/${p.acs.length}`,
          '',
          ...p.acs.map((a) => `- **${a.id}** [${a.verdict} · ${a.label}] (${a.owner}): ${a.evidence}`),
        ].join('\n'),
    },
    {
      path: 'workspace/06_handover.md',
      content:
        bp?.artifacts?.handoverMd?.trim() ||
        [
          '# workspace/06_handover.md',
          '',
          `Owner: \`office-publisher\` | Gate #8: ${p.gate8Approved ? 'Approved' : 'Pending Human Approval'}`,
          '',
          '## Operator Handover Checklist',
          '1. Populate `.env` from `.env.example` on the host only.',
          '2. Verify `python3 -m unittest discover -v` passes.',
          '3. Import sample CSV into SQLite store and review drafts.',
          '4. Approve selected drafts before any live Telegram send.',
          '5. Verify daily SQLite backup and `rollback.sh` command.',
        ].join('\n'),
    },
    {
      path: 'workspace/07_deploy_manifest.json',
      content: JSON.stringify(
        {
          owner: 'office-deployer',
          project: p.projectName,
          version: p.version,
          target: p.target,
          deployAddress: p.deployAddress,
          destination: p.destination,
          gate8Approved: p.gate8Approved,
          qaPassed: `${passedAcs}/${p.acs.length}`,
          completedGates: `${completedGates}/${p.gates.length}`,
          safeguards: p.safeguards,
          deploymentNote: bp?.artifacts?.deployManifestNote ?? 'Standard OpenClaw Gate #8 gated deployment manifest.',
          rollbackCommand: p.rollbackCommand,
          exportedAt: p.exportedAt,
        },
        null,
        2
      ),
    },
  ];
}

export async function downloadFullProjectZip(
  payload: ReleasePayload
): Promise<{ filename: string; sizeBytes: number; fileCount: number }> {
  const folderName = sanitizeSlug(`${payload.projectName}-${payload.target}-${payload.version}`);
  const zip = new JSZip();
  const folder = zip.folder(folderName) ?? zip;

  const pdfBlob = generatePdfBlob(payload);
  const docxBlob = await generateWordBlob(payload);

  // Release dossier & deployment helpers
  folder.file('index.html', generateHtmlString(payload));
  folder.file('manifest.json', generateJsonString(payload));
  folder.file('release-report.pdf', pdfBlob);
  folder.file('release-document.docx', docxBlob);
  folder.file('README.md', generateMarkdownString(payload));
  folder.file('release.config.ts', generateTypeScriptString(payload));
  folder.file('deploy_release.py', generatePythonScriptString(payload));
  folder.file('.env.example', payload.envTemplate);
  folder.file('rollback.sh', `#!/usr/bin/env bash\nset -euo pipefail\n${payload.rollbackCommand}\n`);
  folder.file('README_PLACEMENT.txt', buildPlacementGuide(payload));

  // Standard OpenClaw runtime configuration, specs, memory, workspace artifacts & per-agent skills
  folder.file('openclaw.json', buildOpenClawConfigJson(payload));
  folder.file('OpenClaw_Agent_Specs.md', buildOpenClawAgentSpecsMd(payload.blueprint));
  folder.file('MEMORY.md', buildMemoryMd(payload));
  buildWorkspaceFiles(payload).forEach((wf) => folder.file(wf.path, wf.content));
  OPENCLAW_SPECIALISTS.forEach((sp) => {
    folder.file(`skills/${sp.agentId}/SKILL.md`, buildSpecialistSkillMd(sp, payload.blueprint));
  });

  const fileCount = Object.values(zip.files).filter((f) => !f.dir).length;
  const zipBlob = await zip.generateAsync({
    type: 'blob',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  });
  const zipName = `${folderName}-bundle.zip`;
  downloadBlob(zipName, zipBlob);
  return { filename: zipName, sizeBytes: zipBlob.size, fileCount };
}
