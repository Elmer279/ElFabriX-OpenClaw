import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ClipboardCheck,
  Copy,
  Download,
  FileCode2,
  Lock,
  PackageCheck,
} from 'lucide-react';
import {
  DEFAULT_RAW_INPUT,
  OPENCLAW_SPECIALISTS,
  type AcceptanceCriterion,
  type GeneratedProjectBlueprint,
  type OptionalIntegration,
  type WorkflowGate,
} from '../data/openClawSpecData';
import type { SuggestedIntegrationItem } from '../data/integrationSuggestions';
import { downloadJson } from '../utils/export';
import { OutputWorkflowMesh } from './OutputWorkflowMesh';
import { SpecInputEnhancer } from './SpecInputEnhancer';

interface OutputTabProps {
  acceptedInput: string;
  onAcceptedInput: (text: string) => void;
  onSyncIntegration?: (item: SuggestedIntegrationItem) => void;
  integrations: OptionalIntegration[];
  gates: WorkflowGate[];
  acs: AcceptanceCriterion[];
  blueprint?: GeneratedProjectBlueprint | null;
  onBlueprintGenerated?: (bp: GeneratedProjectBlueprint) => void;
  onResetBlueprint?: () => void;
  onNavigateTab: (tab: 'input' | 'routing' | 'gates' | 'quality' | 'memory' | 'appendix' | 'projects') => void;
}

interface DeliverableArtifact {
  id: string;
  path: string;
  title: string;
  ownerId: string;
  ownerName: string;
  stage: number;
  category: 'Plan' | 'Research' | 'Architecture' | 'Build' | 'QA Verdict' | 'Handover' | 'Deploy';
  summary: string;
  status: 'Verified' | 'Ready' | 'In Progress' | 'Awaiting Approval' | 'Pending';
  content: string;
}

const STATUS_STYLE: Record<DeliverableArtifact['status'], string> = {
  Verified: 'text-emerald-300 bg-emerald-500/15 border-emerald-400/35',
  Ready: 'text-sky-300 bg-sky-500/15 border-sky-400/35',
  'In Progress': 'text-cyan-300 bg-cyan-500/15 border-cyan-400/35',
  'Awaiting Approval': 'text-amber-300 bg-amber-500/15 border-amber-400/35',
  Pending: 'text-slate-400 bg-white/[0.04] border-white/10',
};

function downloadMarkdown(filename: string, content: string) {
  const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

export function OutputTab({
  acceptedInput,
  onAcceptedInput,
  onSyncIntegration,
  integrations,
  gates,
  acs,
  blueprint = null,
  onBlueprintGenerated,
  onResetBlueprint,
  onNavigateTab,
}: OutputTabProps) {
  const [selectedId, setSelectedId] = useState<string>('01_plan');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [categoryFilter, setCategoryFilter] = useState<'All' | DeliverableArtifact['category']>('All');
  const [intakeFocused, setIntakeFocused] = useState(false);
  const intakeSectionRef = React.useRef<HTMLElement | null>(null);

  const focusIntakeEnhance = () => {
    setIntakeFocused(true);
    intakeSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    window.setTimeout(() => setIntakeFocused(false), 2000);
  };

  const latestOriginalInput = useMemo(() => {
    try {
      const saved = localStorage.getItem('elfabrix-openclaw-input-versions-v1');
      if (saved) {
        const versions = JSON.parse(saved) as { accepted?: boolean; original?: string }[];
        if (Array.isArray(versions) && versions.length > 0) {
          const acceptedVer = versions.find((v) => v.accepted && v.original);
          if (acceptedVer?.original) return acceptedVer.original;
          if (versions[0]?.original) return versions[0].original;
        }
      }
    } catch {
      // Ignore storage errors
    }
    return DEFAULT_RAW_INPUT;
  }, [acceptedInput]);

  const hasAcceptedInput = acceptedInput.trim().length > 0;

  const enabledIntegrations = useMemo(
    () => integrations.filter((i) => i.enabled),
    [integrations]
  );
  const completedGates = useMemo(
    () => gates.filter((g) => g.status === 'Completed').length,
    [gates]
  );
  const passedAcs = useMemo(
    () => acs.filter((a) => a.verdict === 'Pass').length,
    [acs]
  );
  const gate8Completed = useMemo(
    () => gates.some((g) => g.stage === 8 && g.status === 'Completed'),
    [gates]
  );

  const stageStatus = (stage: number): DeliverableArtifact['status'] => {
    const gate = gates.find((g) => g.stage === stage);
    if (!gate) return 'Pending';
    if (gate.status === 'Completed') return 'Verified';
    if (gate.status === 'Awaiting Approval') return 'Awaiting Approval';
    if (gate.status === 'In Progress') return 'In Progress';
    return 'Pending';
  };

  const artifacts: DeliverableArtifact[] = useMemo(() => {
    const specLine = acceptedInput.trim()
      ? acceptedInput.trim().slice(0, 320) + (acceptedInput.trim().length > 320 ? '…' : '')
      : 'No accepted specification yet. Accept enhanced instructions in A. User Input or S1 Intake & Enhance.';

    return [
      {
        id: '01_plan',
        path: 'workspace/01_plan.md',
        title: 'Execution Plan & AC Matrix',
        ownerId: 'office-director',
        ownerName: 'Office Director',
        stage: 2,
        category: 'Plan',
        summary: blueprint
          ? `OpenClaw Office Director plan for ${blueprint.projectTitle}: stage routing, AC1–AC8 checks, approval list, and blocker escalation paths.`
          : 'OpenClaw Office Director plan: stage routing, Inquiry Desk AC1–AC8 checks, approval list, and blocker escalation paths.',
        status: stageStatus(2),
        content:
          blueprint?.artifacts?.planMd?.trim() ||
          [
            '# workspace/01_plan.md',
            '',
            `Accepted Input: ${acceptedInput.trim() ? 'Yes' : 'Pending'}`,
            `Gates Completed: ${completedGates} / ${gates.length}`,
            '',
            '## Accepted Requirements Excerpt',
            specLine,
            '',
            '## Acceptance Criteria Mapping',
            ...acs.map((ac) => `- ${ac.id} (${ac.category}): ${ac.verdict} — ${ac.requirement}`),
          ].join('\n'),
      },
      {
        id: '02_research',
        path: 'workspace/02_research.md & 02_integrations.json',
        title: 'Verified Integration Research',
        ownerId: 'office-researcher',
        ownerName: 'Researcher',
        stage: 3,
        category: 'Research',
        summary: 'Evidence-based comparison of optional integrations, official docs, pricing categories, and security notes.',
        status: stageStatus(3),
        content:
          blueprint?.artifacts?.researchMd?.trim() ||
          [
            '# workspace/02_research.md',
            '',
            `Enabled Optional Integrations: ${enabledIntegrations.length} / ${integrations.length}`,
            '',
            '## Active Integrations',
            ...enabledIntegrations.map(
              (i) => `- ${i.name} [${i.pricing} · ${i.priority}] — ${i.purpose} (${i.compatibility})`
            ),
            ...(enabledIntegrations.length === 0 ? ['- None enabled.'] : []),
          ].join('\n'),
      },
      {
        id: '03_design',
        path: 'workspace/03_design.md',
        title: 'System Design & Data Contracts',
        ownerId: 'office-architect',
        ownerName: 'Workflow & Integration Architect',
        stage: 4,
        category: 'Architecture',
        summary: blueprint
          ? `${blueprint.projectTitle} schema, state transitions (${blueprint.workflowStates}), and component contracts.`
          : 'Inquiry Desk SQLite schema, state transitions (new → drafted → approved → sent), and Sender interfaces.',
        status: stageStatus(4),
        content:
          blueprint?.artifacts?.designMd?.trim() ||
          [
            '# workspace/03_design.md',
            '',
            '## Reference Schema',
            'inquiries(id PRIMARY KEY, received_at, name, contact, message, category, draft, status, sent_at)',
            '',
            '## State Transitions',
            'new -> drafted -> approved -> sent',
            '',
            '## Editable Data & Contracts',
            '- rules.json (configurable classification rules)',
            '- templates.json (draft response templates)',
            '- Sender interface: OutboxSender, TelegramSender',
          ].join('\n'),
      },
      {
        id: '04_build',
        path: 'workspace/product/ & 04_build_notes.md',
        title: 'Product Code & Build Notes',
        ownerId: 'office-builder',
        ownerName: 'Developer',
        stage: 5,
        category: 'Build',
        summary: blueprint
          ? `Implementation plan for ${blueprint.packageLayout} (${blueprint.primaryRuntime}) with tests, README, and .env.example.`
          : 'Implementation of inquiry_desk package with parameterized SQL, mocked Telegram tests, README, and .env.example.',
        status: stageStatus(5),
        content:
          blueprint?.artifacts?.buildNotesMd?.trim() ||
          [
            '# workspace/04_build_notes.md',
            '',
            '## Package Modules',
            'inquiry_desk/{__main__,cli,store,importer,classify,drafts,sender,report}.py',
            '',
            '## Safety & Test Constraints',
            '- Parameterized SQLite queries only',
            '- Telegram Bot API mocked in unit tests',
            '- Temporary database used per test run',
            '- No secrets committed in source files',
          ].join('\n'),
      },
      {
        id: '05_assessment',
        path: 'workspace/05_assessment.md & 05_verdict.json',
        title: 'Independent QA Assessment & Verdict',
        ownerId: 'office-assessor',
        ownerName: 'Assessor',
        stage: 6,
        category: 'QA Verdict',
        summary: 'Evidence-backed pass/fail report across edge cases and AC1–AC8 regression tests.',
        status: passedAcs === acs.length && acs.length > 0 ? 'Verified' : stageStatus(6),
        content:
          blueprint?.artifacts?.assessmentMd?.trim() ||
          [
            '# workspace/05_assessment.md',
            '',
            `Verified ACs: ${passedAcs} / ${acs.length}`,
            '',
            '## Criteria Verdicts',
            ...acs.map((ac) => `- ${ac.id}: ${ac.verdict} (${ac.label}) — ${ac.evidence}`),
          ].join('\n'),
      },
      {
        id: '06_handover',
        path: 'workspace/06_handover.md & release.zip',
        title: 'Release Handover Package',
        ownerId: 'office-publisher',
        ownerName: 'Release Officer',
        stage: 7,
        category: 'Handover',
        summary: 'Install, run, test, backup, and rollback instructions prepared for Gate #8 human release approval.',
        status: gate8Completed ? 'Verified' : stageStatus(7) === 'Pending' ? 'Pending' : 'Awaiting Approval',
        content:
          blueprint?.artifacts?.handoverMd?.trim() ||
          [
            '# workspace/06_handover.md',
            '',
            `Gate #8 Human Release Approval: ${gate8Completed ? 'Approved' : 'Pending Approval'}`,
            '',
            '## Operator Handover Checklist',
            '1. Import sample_inquiries.csv into SQLite store',
            '2. Review generated draft responses',
            '3. Approve selected inquiries before outbox/Telegram send',
            '4. Run summary report and confirm audit counts',
            '5. Enable Telegram Bot token only via runtime environment',
            '6. Schedule daily SQLite database backup',
          ].join('\n'),
      },
      {
        id: '07_deploy_manifest',
        path: 'workspace/07_deploy_manifest.json',
        title: 'Deployment Manifest & Verification Log',
        ownerId: 'office-deployer',
        ownerName: 'Deployer',
        stage: 9,
        category: 'Deploy',
        summary: 'Approved deployment targets, pre-deploy backup & AC1–AC8 checks, manifest record, health check, and rollback command.',
        status: stageStatus(9),
        content: JSON.stringify(
          {
            artifact: 'workspace/07_deploy_manifest.json',
            project: blueprint?.projectTitle ?? 'OpenClaw Multi-Agent Inquiry Desk',
            owner: 'office-deployer',
            stage: 9,
            gate8Approved: gate8Completed,
            preReleaseGatesCompleted: `${gates.filter((g) => g.stage < 8 && g.status === 'Completed').length} / 7`,
            qaPassed: `${passedAcs} / ${acs.length}`,
            deploymentNote:
              blueprint?.artifacts?.deployManifestNote ??
              'Pre-deploy checks, backup snapshot, and Gate #8 human approval required prior to Production release.',
            safeguards: {
              runTestsFirst: true,
              backupBeforeDeploy: true,
              keepExternalSendsMockedUntilApproved: !gate8Completed,
            },
            rollbackCommand:
              blueprint?.rollbackCommand ??
              'cp ./data/inquiries.db.bak ./data/inquiries.db && python3 -m unittest discover -v',
            status: gate8Completed ? stageStatus(9) : 'Blocked — Awaiting Gate #8',
          },
          null,
          2
        ),
      },
    ];
  }, [acceptedInput, acs, blueprint, completedGates, enabledIntegrations, gate8Completed, gates, integrations.length, passedAcs]);

  const filteredArtifacts = useMemo(
    () =>
      categoryFilter === 'All'
        ? artifacts
        : artifacts.filter((a) => a.category === categoryFilter),
    [artifacts, categoryFilter]
  );

  const activeArtifact = useMemo(
    () =>
      filteredArtifacts.find((a) => a.id === selectedId) ??
      artifacts.find((a) => a.id === selectedId) ??
      artifacts[0],
    [artifacts, filteredArtifacts, selectedId]
  );

  const verifiedCount = artifacts.filter((a) => a.status === 'Verified').length;

  const consolidatedMarkdown = useMemo(() => {
    return [
      '# OpenClaw Multi-Agent Project Application — Output Package',
      `Runtime: OpenClaw Multi-Agent System (openclaw agent --agent <id>; python3 office/office.py)`,
      `Generated: ${new Date().toISOString()}`,
      `Release Approval (Gate #8): ${gate8Completed ? 'Approved' : 'Pending Human Approval'}`,
      `OpenClaw Specialists: ${OPENCLAW_SPECIALISTS.length}`,
      `Completed Gates: ${completedGates} / ${gates.length}`,
      `Verified ACs: ${passedAcs} / ${acs.length}`,
      `Enabled Integrations: ${enabledIntegrations.length} / ${integrations.length}`,
      '',
      '---',
      '## User Input',
      hasAcceptedInput ? acceptedInput : '(Not yet accepted — showing raw brief below)',
      '',
      '### Original Raw Input',
      latestOriginalInput,
      '',
      ...artifacts.flatMap((a) => [
        `---`,
        `## ${a.title} (${a.path})`,
        `Owner: ${a.ownerName} (\`${a.ownerId}\`) | Stage ${a.stage} | Status: ${a.status}`,
        '',
        a.content,
        '',
      ]),
    ].join('\n');
  }, [acceptedInput, acs.length, artifacts, completedGates, enabledIntegrations.length, gate8Completed, gates.length, hasAcceptedInput, integrations.length, latestOriginalInput, passedAcs]);

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1800);
    } catch {
      // Clipboard unavailable in restricted contexts
    }
  };

  const handleExportJson = () => {
    downloadJson('openclaw-output.json', {
      runtime: 'OpenClaw Multi-Agent System',
      specReference: 'OpenClaw_Agent_Specs.md',
      generatedAt: new Date().toISOString(),
      gate8Approved: gate8Completed,
      metrics: {
        completedGates,
        totalGates: gates.length,
        passedAcs,
        totalAcs: acs.length,
        enabledIntegrations: enabledIntegrations.length,
        totalIntegrations: integrations.length,
      },
      acceptedInput,
      artifacts,
    });
  };

  const categories: ('All' | DeliverableArtifact['category'])[] = [
    'All',
    'Plan',
    'Research',
    'Architecture',
    'Build',
    'QA Verdict',
    'Handover',
    'Deploy',
  ];

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="panel-surface rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-white flex items-center gap-2">
            <PackageCheck className="w-4 h-4 text-sky-400" />
            OpenClaw Output &amp; Deliverables
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Consolidated OpenClaw workspace outputs (workspace/01_plan.md → 07_deploy_manifest.json) generated by the seven OpenClaw specialist agents, synced live with gates, QA verdicts, and integrations.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => handleCopy('bundle', consolidatedMarkdown)}
            className="px-3 py-1.5 rounded-lg text-xs font-medium bg-[#07122a] border border-white/15 text-slate-200 hover:border-sky-400/50 inline-flex items-center gap-1.5"
          >
            {copiedId === 'bundle' ? (
              <ClipboardCheck className="w-3.5 h-3.5 text-emerald-300" />
            ) : (
              <Copy className="w-3.5 h-3.5" />
            )}
            {copiedId === 'bundle' ? 'Copied' : 'Copy Bundle'}
          </button>
          <button
            type="button"
            onClick={() => downloadMarkdown('openclaw-output.md', consolidatedMarkdown)}
            className="px-3 py-1.5 rounded-lg text-xs font-medium bg-[#07122a] border border-sky-400/35 text-sky-200 hover:bg-[#0d224c] inline-flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" />
            Export .md
          </button>
          <button
            type="button"
            onClick={handleExportJson}
            className="px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-gradient-to-r from-blue-600 to-sky-500 text-white hover:brightness-110 inline-flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" />
            Export .json
          </button>
        </div>
      </div>

      {/* Agent & Workflow Routing Mesh (All Agents + 9-Stage Pipeline) */}
      <OutputWorkflowMesh
        gates={gates}
        onSelectArtifactByStage={(stage) => {
          if (stage === 1) {
            focusIntakeEnhance();
            return;
          }
          const match = artifacts.find((a) => a.stage === stage);
          if (match) {
            setCategoryFilter('All');
            setSelectedId(match.id);
          }
        }}
        onOpenIntakeEnhance={focusIntakeEnhance}
        onOpenGatesTab={() => onNavigateTab('gates')}
      />

      {/* Stage 1: Intake & Enhance — Full Main Agent Intelligent User Input (Section 2) */}
      <section
        id="output-intake-enhance"
        ref={intakeSectionRef}
        className={`space-y-3 rounded-2xl transition-all duration-500 scroll-mt-4 ${
          intakeFocused ? 'ring-2 ring-sky-400/70 p-2 -m-2 bg-sky-500/[0.04]' : ''
        }`}
      >
        <div className="panel-surface rounded-2xl px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-xs font-bold text-sky-300">S1</span>
            <h3 className="text-sm sm:text-base font-semibold text-white">
              Intake &amp; Enhance
            </h3>
            <span
              className={`text-[11px] font-medium ${
                hasAcceptedInput ? 'text-emerald-300' : 'text-amber-300'
              }`}
            >
              · {hasAcceptedInput ? 'Accepted Reference' : 'Pending Acceptance'}
            </span>
          </div>
          <p className="text-xs text-slate-400">
            Full Section 2 workspace synced with A. User Input, Integration Advisor (Q1–Q7), and Version History.
          </p>
        </div>

        <SpecInputEnhancer
          acceptedText={acceptedInput}
          onAccepted={onAcceptedInput}
          onSyncIntegration={onSyncIntegration}
          enabledIntegrationNames={enabledIntegrations.map((i) => i.name)}
          activeBlueprint={blueprint}
          onBlueprintGenerated={onBlueprintGenerated}
          onResetBlueprint={onResetBlueprint}
        />
      </section>

      {/* Status Row + Gate 8 Banner */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="panel-surface rounded-xl p-3.5">
          <p className="text-[11px] text-slate-400">Verified Outputs</p>
          <p className="text-lg font-bold text-white tabular-nums mt-0.5">
            {verifiedCount} / {artifacts.length}
          </p>
        </div>
        <div className="panel-surface rounded-xl p-3.5">
          <p className="text-[11px] text-slate-400">Completed Gates</p>
          <p className="text-lg font-bold text-emerald-300 tabular-nums mt-0.5">
            {completedGates} / {gates.length}
          </p>
        </div>
        <div className="panel-surface rounded-xl p-3.5">
          <p className="text-[11px] text-slate-400">
            {blueprint ? `${blueprint.projectTitle} AC1–AC8` : 'Inquiry Desk AC1–AC8'}
          </p>
          <p className="text-lg font-bold text-sky-300 tabular-nums mt-0.5">
            {passedAcs} / {acs.length}
          </p>
        </div>
        <div className="panel-surface rounded-xl p-3.5">
          <p className="text-[11px] text-slate-400">Release Gate #8</p>
          <p
            className={`text-sm font-semibold mt-1 flex items-center gap-1.5 ${
              gate8Completed ? 'text-emerald-300' : 'text-amber-300'
            }`}
          >
            {gate8Completed ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <Lock className="w-4 h-4 shrink-0" />
            )}
            {gate8Completed ? 'Approved' : 'Awaiting Approval'}
          </p>
        </div>
      </div>

      {/* Filter Pills */}
      <div className="flex flex-wrap items-center gap-1.5">
        {categories.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setCategoryFilter(cat)}
            className={`px-3 py-1 rounded-lg text-xs font-medium transition-colors border ${
              categoryFilter === cat
                ? 'bg-sky-500/20 border-sky-400/50 text-sky-200'
                : 'bg-[#07122a]/70 border-white/10 text-slate-400 hover:text-white'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* Artifact List + Preview */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        <div className="xl:col-span-5 space-y-2.5">
          {filteredArtifacts.map((artifact) => {
            const isActive = activeArtifact.id === artifact.id;
            return (
              <button
                key={artifact.id}
                type="button"
                onClick={() => setSelectedId(artifact.id)}
                className={`w-full rounded-xl border p-4 text-left transition-all ${
                  isActive
                    ? 'panel-surface border-sky-400/60 shadow-lg shadow-sky-500/10'
                    : 'panel-surface border-white/10 hover:border-sky-400/35'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-white">{artifact.title}</p>
                    <p className="text-[11px] font-mono text-sky-300 mt-0.5 truncate">
                      {artifact.path}
                    </p>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded text-[10.5px] font-semibold border whitespace-nowrap ${STATUS_STYLE[artifact.status]}`}
                  >
                    {artifact.status}
                  </span>
                </div>
                <p className="text-[11.5px] text-slate-400 mt-2 line-clamp-2">
                  {artifact.summary}
                </p>
                <div className="mt-2.5 flex items-center justify-between text-[10.5px] text-slate-400">
                  <span>
                    {artifact.ownerName} · <span className="font-mono">{artifact.ownerId}</span>
                  </span>
                  <span>Stage {artifact.stage}</span>
                </div>
              </button>
            );
          })}
        </div>

        <div className="xl:col-span-7 panel-surface rounded-2xl p-5 flex flex-col gap-4">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-white/[0.08] pb-3.5">
            <div>
              <div className="flex items-center gap-2">
                <FileCode2 className="w-4 h-4 text-sky-400" />
                <h3 className="text-sm font-semibold text-white">{activeArtifact.title}</h3>
              </div>
              <p className="text-[11px] font-mono text-sky-300 mt-1">{activeArtifact.path}</p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleCopy(activeArtifact.id, activeArtifact.content)}
                className="px-2.5 py-1 rounded-lg text-[11px] font-medium bg-[#07122a] border border-white/15 text-slate-200 hover:border-sky-400/50 inline-flex items-center gap-1"
              >
                {copiedId === activeArtifact.id ? (
                  <ClipboardCheck className="w-3 h-3 text-emerald-300" />
                ) : (
                  <Copy className="w-3 h-3" />
                )}
                {copiedId === activeArtifact.id ? 'Copied' : 'Copy'}
              </button>
              <button
                type="button"
                onClick={() =>
                  downloadMarkdown(
                    activeArtifact.path.split('/').pop() || `${activeArtifact.id}.md`,
                    activeArtifact.content
                  )
                }
                className="px-2.5 py-1 rounded-lg text-[11px] font-medium bg-[#07122a] border border-sky-400/30 text-sky-200 hover:bg-[#0d224c] inline-flex items-center gap-1"
              >
                <Download className="w-3 h-3" />
                Download
              </button>
            </div>
          </div>

          <pre className="rounded-xl bg-[#050d21] border border-white/10 p-4 text-[12px] leading-relaxed text-slate-200 font-mono whitespace-pre-wrap overflow-x-auto max-h-[380px]">
            {activeArtifact.content}
          </pre>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11.5px] text-slate-400">
            <span>
              Source owner: <span className="text-slate-200 font-medium">{activeArtifact.ownerName}</span>
            </span>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => onNavigateTab('gates')}
                className="text-sky-300 hover:text-sky-200 font-medium"
              >
                Open Live Staging
              </button>
              <button
                type="button"
                onClick={() => onNavigateTab('quality')}
                className="text-sky-300 hover:text-sky-200 font-medium"
              >
                Open QA &amp; AC1–AC8
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
