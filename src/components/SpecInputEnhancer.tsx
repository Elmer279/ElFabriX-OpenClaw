import React, { useMemo, useState } from 'react';
import {
  Check,
  GitCompare,
  History,
  Loader2,
  Pencil,
  RefreshCw,
  RotateCcw,
  Save,
  Sparkles,
} from 'lucide-react';
import {
  DEFAULT_RAW_INPUT,
  type GeneratedProjectBlueprint,
} from '../data/openClawSpecData';
import type { SuggestedIntegrationItem } from '../data/integrationSuggestions';
import { InputIntegrationAdvisor } from './InputIntegrationAdvisor';

export interface InputVersion {
  id: string;
  label: string;
  timestamp: string;
  accepted: boolean;
  original: string;
  enhanced: string;
}

const SPELLING_FIXES: Array<[RegExp, string]> = [
  [/\bparamterized\b/gi, 'parameterized'],
  [/\brequirments\b/gi, 'requirements'],
  [/\bintegartions\b/gi, 'integrations'],
  [/\bdocumntation\b/gi, 'documentation'],
  [/\barchitechture\b/gi, 'architecture'],
  [/\bverfied\b/gi, 'verified'],
  [/\bapprove?s?\b/gi, 'approves'],
  [/\bsql\b/g, 'SQL'],
  [/\bcsv\b/g, 'CSV'],
  [/\bapi\b/g, 'API'],
  [/\bac1\b/gi, 'AC1'],
  [/\bac8\b/gi, 'AC8'],
  [/\btelegram\b/gi, 'Telegram'],
  [/\bpython\b/gi, 'Python'],
];

export function standardizeUserInput(raw: string): string {
  const cleanedLines = raw
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      let next = line.replace(/\s+/g, ' ');
      SPELLING_FIXES.forEach(([pattern, replacement]) => {
        next = next.replace(pattern, replacement);
      });
      next = next.charAt(0).toUpperCase() + next.slice(1);
      if (!/[.!?]$/.test(next)) next += '.';
      return next;
    });

  const requirements = cleanedLines.map((line, i) => `${i + 1}. ${line}`).join('\n');

  return [
    'Title: OpenClaw Inquiry Desk Reference Implementation',
    '',
    'Executive Summary:',
    'Build a permission-bounded, testable Inquiry Desk application orchestrated through the OpenClaw multi-agent system (Main Agent + seven OpenClaw specialist agents: office-director, office-researcher, office-architect, office-builder, office-assessor, office-publisher, office-deployer) with preserved requirements and mandatory Gate #8 human release approval.',
    '',
    'Standardized Requirements:',
    requirements || '1. Define project objectives, scope, deliverables, and constraints.',
    '',
    'Technical Specifications (OpenClaw Context):',
    '- Orchestration runtime: OpenClaw CLI (openclaw agent --agent <id>; python3 office/office.py).',
    '- Primary product runtime: Python 3.10+ standard library (csv, sqlite3, unittest).',
    '- Database schema: inquiries(id PRIMARY KEY, received_at, name, contact, message, category, draft, status, sent_at).',
    '- Editable configuration: rules.json and templates.json separated from code.',
    '- Sender contract: OutboxSender (default) and TelegramSender (approval-gated, mocked in tests).',
    '- Workspace artifacts: workspace/01_plan.md through 06_handover.md, 07_deploy_manifest.json, MEMORY.md, and OpenClaw_Agent_Specs.md.',
    '',
    'Acceptance Criteria & Guardrails:',
    '- AC1–AC8 mapped to automated unittest checks using an isolated temporary SQLite database.',
    '- Mandatory OpenClaw Gate #8 human approval before any real Telegram dispatch, deployment, or release.',
    '- Preserve known defects, official URLs, and evidence logs inside OpenClaw workspace artifacts.',
    '',
    'AI Recommendations (Clearly Labeled — Optional):',
    '- [Recommended] Add daily encrypted SQLite backups and checksum verification.',
    '- [Optional] Evaluate read-only web review screen and email intake connector after v1 sign-off.',
  ].join('\n');
}

function computeChangedLines(original: string, enhanced: string) {
  const origSet = new Set(
    original
      .split('\n')
      .map((l) => l.trim().toLowerCase())
      .filter(Boolean)
  );
  return enhanced.split('\n').map((line) => {
    const trimmed = line.trim();
    if (!trimmed) return { line, status: 'blank' as const };
    const isExact = origSet.has(trimmed.toLowerCase());
    const isRecommendation = trimmed.startsWith('- [');
    return {
      line,
      status: isRecommendation
        ? ('recommended' as const)
        : isExact
        ? ('same' as const)
        : ('added' as const),
    };
  });
}

interface SpecInputEnhancerProps {
  onAccepted: (acceptedText: string) => void;
  acceptedText: string;
  onSyncIntegration?: (item: SuggestedIntegrationItem) => void;
  enabledIntegrationNames?: string[];
  activeBlueprint?: GeneratedProjectBlueprint | null;
  onBlueprintGenerated?: (blueprint: GeneratedProjectBlueprint) => void;
  onResetBlueprint?: () => void;
}

const INPUT_STORAGE_KEY = 'elfabrix-openclaw-input-versions-v1';

export function SpecInputEnhancer({
  onAccepted,
  acceptedText,
  onSyncIntegration,
  enabledIntegrationNames = [],
  activeBlueprint = null,
  onBlueprintGenerated,
  onResetBlueprint,
}: SpecInputEnhancerProps) {
  const initialEnhanced = useMemo(
    () => acceptedText || standardizeUserInput(DEFAULT_RAW_INPUT),
    [acceptedText]
  );

  const [originalInput, setOriginalInput] = useState(DEFAULT_RAW_INPUT);
  const [enhancedDraft, setEnhancedDraft] = useState(initialEnhanced);
  const [isEditingEnhanced, setIsEditingEnhanced] = useState(false);
  const [showCompare, setShowCompare] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);
  const [noticeTone, setNoticeTone] = useState<'info' | 'error'>('info');
  const [generating, setGenerating] = useState(false);

  const [versions, setVersions] = useState<InputVersion[]>(() => {
    try {
      const saved = localStorage.getItem(INPUT_STORAGE_KEY);
      if (saved) return JSON.parse(saved) as InputVersion[];
    } catch {
      // Ignore parse failures
    }
    return [
      {
        id: 'ver-1',
        label: 'v1.0 · Initial Baseline',
        timestamp: '2026-12-24 12:30',
        accepted: true,
        original: DEFAULT_RAW_INPUT,
        enhanced: standardizeUserInput(DEFAULT_RAW_INPUT),
      },
    ];
  });

  const persistVersions = (next: InputVersion[]) => {
    setVersions(next);
    try {
      localStorage.setItem(INPUT_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore quota failures
    }
  };

  const flash = (msg: string, tone: 'info' | 'error' = 'info') => {
    setNoticeTone(tone);
    setNotice(msg);
    window.setTimeout(() => setNotice(null), 4200);
  };

  const diffLines = useMemo(
    () => computeChangedLines(originalInput, enhancedDraft),
    [originalInput, enhancedDraft]
  );

  const handleRegenerate = () => {
    const regenerated = standardizeUserInput(originalInput);
    setEnhancedDraft(regenerated);
    setIsEditingEnhanced(false);
    setShowCompare(true);
    flash('Regenerated standardized instructions from Original User Input.');
  };

  const handleGenerateTailoredApplication = async () => {
    const trimmed = originalInput.trim();
    if (trimmed.length < 10) {
      flash('Enter at least 10 characters describing your project first.', 'error');
      return;
    }
    setGenerating(true);
    try {
      const resp = await fetch('/api/multi-agent/generate-blueprint', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          rawInput: trimmed,
          enabledIntegrations: enabledIntegrationNames,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data?.error || 'Could not generate tailored application.');
      }
      const bp = data as GeneratedProjectBlueprint;
      setEnhancedDraft(bp.enhancedSpec);
      setIsEditingEnhanced(false);
      setShowCompare(true);

      const nextVer: InputVersion = {
        id: `ver-${Date.now()}`,
        label: `v1.${versions.length} · AI Tailored (${bp.projectTitle})`,
        timestamp: new Date().toLocaleString('en-US', {
          month: 'short',
          day: '2-digit',
          hour: '2-digit',
          minute: '2-digit',
        }),
        accepted: true,
        original: originalInput,
        enhanced: bp.enhancedSpec,
      };
      persistVersions([nextVer, ...versions]);
      onAccepted(bp.enhancedSpec);
      onBlueprintGenerated?.(bp);
      flash(
        `Generated "${bp.projectTitle}" following the OpenClaw Multi-Agent reference structure across all 7 specialists, AC1–AC8, Output artifacts, and Deployer.`
      );
    } catch (err) {
      flash(
        err instanceof Error ? err.message : 'Failed to generate tailored application.',
        'error'
      );
    } finally {
      setGenerating(false);
    }
  };

  const handleRestoreOriginal = () => {
    setEnhancedDraft(originalInput);
    setIsEditingEnhanced(false);
    flash('Restored draft text to match Original User Input verbatim.');
  };

  const handleSaveVersion = (accepted = false) => {
    const nextVer: InputVersion = {
      id: `ver-${Date.now()}`,
      label: `v1.${versions.length} · ${accepted ? 'Accepted' : 'Saved Draft'}`,
      timestamp: new Date().toLocaleString('en-US', {
        month: 'short',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      }),
      accepted,
      original: originalInput,
      enhanced: enhancedDraft,
    };
    persistVersions([nextVer, ...versions]);
    if (accepted) {
      onAccepted(enhancedDraft);
      flash('Accepted enhanced instructions as the primary operational reference.');
    } else {
      flash(`Saved snapshot ${nextVer.label}.`);
    }
  };

  const handleApplyIncludedToDraft = (items: SuggestedIntegrationItem[]) => {
    const markerHeader = 'User-Approved Integrations (from A. User Input Advisor):';
    const baseText = enhancedDraft.split(`\n\n${markerHeader}`)[0].trimEnd();
    const lines = items.map(
      (item) => `- [Included · ${item.priority}] ${item.name} — ${item.functionality}`
    );
    const updated = `${baseText}\n\n${markerHeader}\n${lines.join('\n')}`;
    setEnhancedDraft(updated);
    setIsEditingEnhanced(false);
    setShowCompare(true);
    flash(`Merged ${items.length} approved integration${items.length === 1 ? '' : 's'} into AI-Enhanced Instructions.`);
  };

  return (
    <div className="space-y-4">
      {/* Control Action Bar */}
      <div className="panel-surface rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-white">
            Main Agent: Intelligent User Input (Section 2)
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Original input is preserved verbatim with provenance. Edit, compare, and accept enhanced instructions before downstream planning.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setIsEditingEnhanced((v) => !v)}
            className="px-3 py-1.5 rounded-lg text-xs font-medium bg-[#0e1f44] border border-white/15 text-slate-200 hover:bg-white/10 inline-flex items-center gap-1.5"
          >
            <Pencil className="w-3.5 h-3.5" />
            {isEditingEnhanced ? 'Preview Diff' : 'Edit'}
          </button>
          <button
            type="button"
            onClick={handleRegenerate}
            className="px-3 py-1.5 rounded-lg text-xs font-medium bg-[#0e1f44] border border-white/15 text-slate-200 hover:bg-white/10 inline-flex items-center gap-1.5"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Regenerate
          </button>
          <button
            type="button"
            onClick={() => setShowCompare((v) => !v)}
            className="px-3 py-1.5 rounded-lg text-xs font-medium bg-[#0e1f44] border border-white/15 text-slate-200 hover:bg-white/10 inline-flex items-center gap-1.5"
          >
            <GitCompare className="w-3.5 h-3.5" />
            {showCompare ? 'Hide Compare' : 'Compare'}
          </button>
          <button
            type="button"
            onClick={handleRestoreOriginal}
            className="px-3 py-1.5 rounded-lg text-xs font-medium bg-[#0e1f44] border border-white/15 text-slate-200 hover:bg-white/10 inline-flex items-center gap-1.5"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Restore Original
          </button>
          <button
            type="button"
            onClick={() => handleSaveVersion(false)}
            className="px-3 py-1.5 rounded-lg text-xs font-medium bg-[#0e1f44] border border-white/15 text-slate-200 hover:bg-white/10 inline-flex items-center gap-1.5"
          >
            <Save className="w-3.5 h-3.5" />
            Save Version
          </button>
          <button
            type="button"
            onClick={handleGenerateTailoredApplication}
            disabled={generating}
            className="px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-gradient-to-r from-blue-600 to-sky-500 text-white hover:brightness-110 disabled:opacity-55 inline-flex items-center gap-1.5"
          >
            {generating ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Sparkles className="w-3.5 h-3.5" />
            )}
            {generating ? 'Generating…' : 'Generate Tailored App'}
          </button>
          <button
            type="button"
            onClick={() => handleSaveVersion(true)}
            className="px-4 py-1.5 rounded-lg text-xs font-semibold bg-gradient-to-r from-emerald-500 to-teal-500 text-slate-950 hover:brightness-110 inline-flex items-center gap-1.5"
          >
            <Check className="w-3.5 h-3.5" />
            Accept
          </button>
        </div>
      </div>

      {activeBlueprint && (
        <div className="px-4 py-2.5 rounded-xl bg-emerald-500/10 border border-emerald-400/35 text-xs flex flex-wrap items-center justify-between gap-2">
          <div className="text-emerald-100">
            <strong className="text-white">Active Project:</strong> {activeBlueprint.projectTitle}
            <span className="mx-2 text-emerald-400/60">·</span>
            <span className="font-mono text-[11px] text-emerald-200">{activeBlueprint.primaryRuntime}</span>
            <span className="mx-2 text-emerald-400/60">·</span>
            <span className="text-emerald-200/90">Reference structure applied end-to-end</span>
          </div>
          {onResetBlueprint && (
            <button
              type="button"
              onClick={() => {
                onResetBlueprint();
                setOriginalInput(DEFAULT_RAW_INPUT);
                setEnhancedDraft(standardizeUserInput(DEFAULT_RAW_INPUT));
                flash('Reset workspace to the Inquiry Desk reference baseline.');
              }}
              className="px-2.5 py-1 rounded-md border border-white/15 bg-[#07122a] text-slate-200 hover:bg-white/10 text-[11px] font-medium"
            >
              Reset to Reference
            </button>
          )}
        </div>
      )}

      {notice && (
        <div
          className={`px-4 py-2.5 rounded-xl border text-xs ${
            noticeTone === 'error'
              ? 'bg-rose-500/15 border-rose-400/35 text-rose-100'
              : 'bg-sky-500/15 border-sky-400/35 text-sky-100'
          }`}
        >
          {notice}
        </div>
      )}

      {/* Side-by-Side Original vs Enhanced */}
      <div className={`grid grid-cols-1 ${showCompare ? 'lg:grid-cols-2' : ''} gap-4`}>
        {/* Original User Input */}
        <section className="panel-surface rounded-2xl p-5 flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-white">Original User Input</h3>
            <span className="text-[11px] font-medium text-amber-300">
              Authoritative Source
            </span>
          </div>
          <textarea
            rows={14}
            value={originalInput}
            onChange={(e) => setOriginalInput(e.target.value)}
            aria-label="Original User Input"
            className="w-full flex-1 px-3.5 py-3 rounded-xl bg-[#07122a] border border-white/15 text-xs leading-relaxed text-slate-100 font-mono focus:outline-none focus:border-amber-400"
          />
          <p className="text-[11px] text-slate-400">
            Stored with revision history and provenance. Downstream edits never overwrite this capture.
          </p>
        </section>

        {/* AI-Enhanced Instructions */}
        <section className="panel-surface rounded-2xl p-5 flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-white inline-flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-sky-300" />
              AI-Enhanced Instructions
            </h3>
            <span className="text-[11px] font-medium text-emerald-300">
              {isEditingEnhanced ? 'Editing Draft' : 'Highlighted Diff'}
            </span>
          </div>

          {isEditingEnhanced ? (
            <textarea
              rows={14}
              value={enhancedDraft}
              onChange={(e) => setEnhancedDraft(e.target.value)}
              aria-label="AI-Enhanced Instructions"
              className="w-full flex-1 px-3.5 py-3 rounded-xl bg-[#07122a] border border-sky-400/40 text-xs leading-relaxed text-slate-100 font-mono focus:outline-none focus:border-sky-300"
            />
          ) : (
            <div className="flex-1 min-h-[272px] max-h-[340px] overflow-y-auto px-3.5 py-3 rounded-xl bg-[#07122a] border border-white/15 space-y-1 text-xs font-mono leading-relaxed">
              {diffLines.map((entry, idx) => (
                <div
                  key={idx}
                  className={
                    entry.status === 'blank'
                      ? 'h-2'
                      : entry.status === 'recommended'
                      ? 'px-2 py-0.5 rounded bg-violet-500/15 text-violet-200'
                      : entry.status === 'added'
                      ? 'px-2 py-0.5 rounded bg-sky-500/10 text-sky-100'
                      : 'px-2 py-0.5 text-slate-300'
                  }
                >
                  {entry.line}
                </div>
              ))}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-sky-500/35" /> Standardized text
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-violet-500/40" /> Clearly labeled AI recommendation
            </span>
          </div>
        </section>
      </div>

      {/* Agentic AI Integration Advisor (Question-Style Enhancements) */}
      <InputIntegrationAdvisor
        rawInput={originalInput}
        enhancedDraft={enhancedDraft}
        onApplyIncludedToDraft={handleApplyIncludedToDraft}
        onSyncIntegration={onSyncIntegration}
      />

      {/* Revision History */}
      <section className="panel-surface rounded-2xl p-5">
        <div className="flex items-center gap-2 mb-3">
          <History className="w-4 h-4 text-sky-300" />
          <h3 className="text-sm font-semibold text-white">Version History</h3>
        </div>

        <div className="divide-y divide-white/[0.06]">
          {versions.map((ver) => (
            <div
              key={ver.id}
              className="py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs"
            >
              <div>
                <span className="font-semibold text-white">{ver.label}</span>
                <span className="text-slate-500 mx-2">·</span>
                <span className="text-slate-400 tabular-nums">{ver.timestamp}</span>
                {ver.accepted && (
                  <>
                    <span className="text-slate-500 mx-2">·</span>
                    <span className="text-emerald-300 font-medium">Primary Reference</span>
                  </>
                )}
              </div>
              <button
                type="button"
                onClick={() => {
                  setOriginalInput(ver.original);
                  setEnhancedDraft(ver.enhanced);
                  setIsEditingEnhanced(false);
                  flash(`Loaded ${ver.label}.`);
                }}
                className="px-3 py-1 rounded-md border border-white/15 text-slate-200 hover:bg-white/10"
              >
                Load Version
              </button>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
