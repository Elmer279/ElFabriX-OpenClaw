import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  GitCompare,
  History,
  Loader2,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Shield,
  Sliders,
  Sparkles,
  Wand2,
} from 'lucide-react';
import {
  AGENTIC_INPUT_SKILLS,
  DEFAULT_AGENTIC_SKILL_IDS,
  SINGLE_AGENT_DEFAULT_RAW_INPUT,
  SINGLE_AGENT_SUGGESTED_INTEGRATIONS,
  runAgenticInputSkills,
  type AgenticInputAnalysis,
  type AgenticInputSkill,
  type SingleAgentConfig,
  type SingleAgentSuggestedIntegration,
} from '../data/singleAgentSpecData';

export interface SingleAgentInputVersion {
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
  [/\bautonmous\b/gi, 'autonomous'],
  [/\bsqlite\b/gi, 'SQLite'],
  [/\bjson\b/gi, 'JSON'],
  [/\bzip\b/gi, 'ZIP'],
  [/\bpython\b/gi, 'Python'],
  [/\btelegram\b/gi, 'Telegram'],
  [/\bac1\b/gi, 'AC1'],
  [/\bac8\b/gi, 'AC8'],
  [/\busd\b/gi, 'USD'],
  [/\bapi\b/gi, 'API'],
];

const SKILL_ACCENT: Record<AgenticInputSkill['accent'], string> = {
  blue: 'text-sky-300 border-sky-400/35 bg-sky-500/12',
  cyan: 'text-cyan-300 border-cyan-400/35 bg-cyan-500/12',
  violet: 'text-violet-300 border-violet-400/35 bg-violet-500/12',
  emerald: 'text-emerald-300 border-emerald-400/35 bg-emerald-500/12',
  amber: 'text-amber-300 border-amber-400/35 bg-amber-500/12',
  rose: 'text-rose-300 border-rose-400/35 bg-rose-500/12',
};

export function standardizeSingleAgentBrief(
  raw: string,
  config: SingleAgentConfig,
  analysis?: AgenticInputAnalysis
): string {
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
  const activeSkills = config.enabledSkills?.length
    ? config.enabledSkills
    : DEFAULT_AGENTIC_SKILL_IDS;

  const sections: string[] = [
    `Title: ${config.agentName} (${config.agentId}) — Single, Autonomous & Agentic Agent`,
    '',
    'Executive Summary:',
    `Build one self-contained, autonomous, and agentic runtime ("${config.agentName}") operating in "${config.autonomyMode}" mode with a hard cap of ${config.maxIterations} loop iterations and $${config.maxCostUsd.toFixed(2)} USD per run — zero peer-to-peer sub-agent spawning.`,
    '',
    'Standardized Mission Requirements:',
    requirements || '1. Define goal, allowed tools, memory persistence, guardrails, and output artifact.',
  ];

  if (analysis) {
    sections.push(
      '',
      `Agentic Input Skills Applied (${activeSkills.length}/${AGENTIC_INPUT_SKILLS.length} · Readiness ${analysis.score.overall}%):`
    );
    if (analysis.objectives.length) {
      sections.push('', 'Decomposed Sub-Goals (Goal & Intent Decomposer):');
      analysis.objectives.forEach((o) => sections.push(`- ${o}`));
    }
    if (analysis.constraints.length) {
      sections.push('', 'Enforceable Guardrails (Constraint & Guardrail Extractor):');
      analysis.constraints.forEach((c) => sections.push(`- ${c}`));
    }
    if (analysis.detectedTools.length) {
      sections.push('', 'Mapped Least-Privilege Tools (Tool & Capability Mapper):');
      analysis.detectedTools.forEach((t) => sections.push(`- ${t}`));
    }
    if (analysis.synthesizedAcs.length) {
      sections.push('', 'Synthesized Verification Checks (AC & Test Synthesizer):');
      analysis.synthesizedAcs.forEach((a) => sections.push(`- ${a}`));
    }
    if (analysis.ambiguities.length) {
      sections.push('', 'Ambiguity Resolutions (Gap Detector):');
      analysis.ambiguities.forEach((g) => sections.push(`- [Resolved] ${g}`));
    }
  }

  sections.push(
    '',
    'Single, Autonomous & Agentic Architecture:',
    '- Loop engine: Perceive -> Plan -> Select Tool -> Execute -> Observe -> Reflect -> Verify -> Deliver.',
    `- Autonomy budget: max ${config.maxIterations} iterations · $${config.maxCostUsd.toFixed(2)} USD cap · 30s per-tool timeout.`,
    `- Approval policy: ${config.approvalPolicy}.`,
    '- Internal modules: core.planner, core.memory, core.tool_router, core.executor, core.self_critic, core.reporter.',
    '- Storage: MEMORY.md (long-term facts), workspace/episodic.db (parameterized SQLite), workspace/state.json, workspace/run_log.md.',
    '- Safe default delivery: OutboxSender (dry-run); external channels locked behind Gate #6 human approval.',
    '',
    'AI Recommendations (Optional Enhancements):',
    '- [Recommended] Enable automated SHA-256 backups of episodic.db and MEMORY.md after each verified run.',
    '- [Optional] Attach Telegram Bot API for remote Gate #6 approval prompts once dry-run checks pass.'
  );

  return sections.join('\n');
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
    const isRec = trimmed.startsWith('- [');
    return {
      line,
      status: isRec ? ('recommended' as const) : isExact ? ('same' as const) : ('added' as const),
    };
  });
}

interface SingleAgentInputTabProps {
  config: SingleAgentConfig;
  rawInput: string;
  onChangeRawInput: (text: string) => void;
  onUpdateConfig: (patch: Partial<SingleAgentConfig>) => void;
  acceptedText: string;
  onAccepted: (text: string) => void;
  enabledIntegrationIds: string[];
  onSyncIntegration: (item: SingleAgentSuggestedIntegration) => void;
  agentCreatedAt?: string;
  onExecuteCreateAgent?: () => void;
  onNavigateTab?: (tab: 'routing' | 'gates') => void;
}

const INPUT_STORAGE_KEY = 'elfabrix-single-agent-input-versions-v1';

function loadVersions(): SingleAgentInputVersion[] {
  try {
    const raw = localStorage.getItem(INPUT_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function SingleAgentInputTab({
  config,
  rawInput,
  onChangeRawInput,
  onUpdateConfig,
  acceptedText,
  onAccepted,
  enabledIntegrationIds,
  onSyncIntegration,
  agentCreatedAt,
  onExecuteCreateAgent,
  onNavigateTab,
}: SingleAgentInputTabProps) {
  const activeSkills = useMemo(
    () => (config.enabledSkills?.length ? config.enabledSkills : DEFAULT_AGENTIC_SKILL_IDS),
    [config.enabledSkills]
  );

  const [analysis, setAnalysis] = useState<AgenticInputAnalysis>(() =>
    runAgenticInputSkills(rawInput, config, activeSkills)
  );
  const [enhancedDraft, setEnhancedDraft] = useState(() => {
    if (acceptedText) return acceptedText;
    const initAnalysis = runAgenticInputSkills(rawInput, config, activeSkills);
    return standardizeSingleAgentBrief(rawInput, config, initAnalysis);
  });

  // Animated agentic skills execution state
  const [pipelineRunning, setPipelineRunning] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);
  const [runningSkillIdx, setRunningSkillIdx] = useState<number>(-1);
  const [completedSkillIds, setCompletedSkillIds] = useState<string[]>(activeSkills);

  const [isEditing, setIsEditing] = useState(false);
  const [showDiff, setShowDiff] = useState(true);
  const [versions, setVersions] = useState<SingleAgentInputVersion[]>(() => loadVersions());
  const [notice, setNotice] = useState<{ text: string; tone: 'success' | 'info' } | null>(null);

  const flashNotice = (text: string, tone: 'success' | 'info' = 'success') => {
    setNotice({ text, tone });
    window.setTimeout(() => setNotice(null), 3600);
  };

  // Keep draft & analysis aligned when user changes core config parameters (unless actively editing)
  useEffect(() => {
    if (pipelineRunning || aiLoading || isEditing) return;
    const nextAnalysis = runAgenticInputSkills(rawInput, config, activeSkills);
    setAnalysis((prev) => (prev.source === 'gemini' ? prev : nextAnalysis));
    if (!acceptedText) {
      setEnhancedDraft(standardizeSingleAgentBrief(rawInput, config, nextAnalysis));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [config.agentName, config.agentId, config.autonomyMode, config.maxIterations, config.maxCostUsd, config.approvalPolicy]);

  // Sequentially execute active agentic skills for visible feedback
  useEffect(() => {
    if (!pipelineRunning) return;
    const orderedIds = AGENTIC_INPUT_SKILLS.map((s) => s.id).filter((id) =>
      activeSkills.includes(id)
    );
    if (orderedIds.length === 0) {
      setPipelineRunning(false);
      return;
    }

    if (runningSkillIdx >= orderedIds.length) {
      const nextAnalysis = runAgenticInputSkills(rawInput, config, activeSkills);
      setAnalysis(nextAnalysis);
      setEnhancedDraft(standardizeSingleAgentBrief(rawInput, config, nextAnalysis));
      setIsEditing(false);
      setPipelineRunning(false);
      setRunningSkillIdx(-1);
      flashNotice(
        `Applied ${orderedIds.length} local heuristic skills — Readiness score ${nextAnalysis.score.overall}%.`
      );
      return;
    }

    const currentId = orderedIds[runningSkillIdx];
    const timer = window.setTimeout(() => {
      setCompletedSkillIds((prev) => (prev.includes(currentId) ? prev : [...prev, currentId]));
      setRunningSkillIdx((idx) => idx + 1);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [pipelineRunning, runningSkillIdx, activeSkills, rawInput, config]);

  const toggleSkill = (id: string) => {
    const exists = activeSkills.includes(id);
    const next = exists
      ? activeSkills.filter((x) => x !== id)
      : [...activeSkills, id];
    if (next.length === 0) {
      flashNotice('Keep at least one agentic skill active.', 'info');
      return;
    }
    onUpdateConfig({ enabledSkills: next });
    const nextAnalysis = runAgenticInputSkills(rawInput, { ...config, enabledSkills: next }, next);
    setAnalysis(nextAnalysis);
    setEnhancedDraft(standardizeSingleAgentBrief(rawInput, { ...config, enabledSkills: next }, nextAnalysis));
    setCompletedSkillIds(next);
  };

  const handleRunAgenticSkills = () => {
    setCompletedSkillIds([]);
    setRunningSkillIdx(0);
    setPipelineRunning(true);
  };

  const handleEnhanceWithAi = async () => {
    if (!rawInput.trim()) {
      flashNotice('Enter a mission brief first before running AI analysis.', 'info');
      return;
    }
    setAiLoading(true);
    try {
      const res = await fetch('/api/single-agent/enhance-brief', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          rawInput,
          config: {
            agentName: config.agentName,
            agentId: config.agentId,
            autonomyMode: config.autonomyMode,
            maxIterations: config.maxIterations,
            maxCostUsd: config.maxCostUsd,
            approvalPolicy: config.approvalPolicy,
          },
          enabledSkills: activeSkills,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        const fallback = runAgenticInputSkills(rawInput, config, activeSkills);
        setAnalysis(fallback);
        setEnhancedDraft(standardizeSingleAgentBrief(rawInput, config, fallback));
        setCompletedSkillIds(activeSkills);
        flashNotice(
          `${data?.error || 'AI unavailable'} Applied local heuristics instead (${fallback.score.overall}%).`,
          'info'
        );
        return;
      }

      const aiFindings = [
        {
          skillId: 'intent-decomposer',
          skillName: 'Goal & Intent Decomposer',
          status: (data.objectives?.length ? 'applied' : 'warning') as 'applied' | 'warning',
          summary: `Gemini decomposed ${data.objectives?.length || 0} ordered sub-goals.`,
          items: data.objectives || [],
        },
        {
          skillId: 'constraint-extractor',
          skillName: 'Constraint & Guardrail Extractor',
          status: 'applied' as const,
          summary: `Extracted ${data.constraints?.length || 0} enforceable guardrails.`,
          items: data.constraints || [],
        },
        {
          skillId: 'ambiguity-resolver',
          skillName: 'Ambiguity & Gap Detector',
          status: (data.ambiguities?.length ? 'warning' : 'applied') as 'applied' | 'warning',
          summary: data.ambiguities?.length
            ? `Identified ${data.ambiguities.length} gap(s) with resolutions.`
            : 'No major ambiguities found.',
          items: data.ambiguities?.length ? data.ambiguities : ['Brief is specific and unambiguous.'],
        },
        {
          skillId: 'tool-skill-mapper',
          skillName: 'Tool & Capability Mapper',
          status: 'applied' as const,
          summary: `Mapped ${data.detectedTools?.length || 0} least-privilege tool(s).`,
          items: data.detectedTools || [],
        },
        {
          skillId: 'acceptance-synthesizer',
          skillName: 'AC & Test Criteria Synthesizer',
          status: 'applied' as const,
          summary: `Synthesized ${data.synthesizedAcs?.length || 0} acceptance criteria (AC1–AC8).`,
          items: data.synthesizedAcs || [],
        },
        {
          skillId: 'self-critique-refiner',
          skillName: 'Self-Critique & Refinement Loop',
          status: (data.score?.overall >= 80 ? 'applied' : 'warning') as 'applied' | 'warning',
          summary: `Gemini readiness score: ${data.score?.overall ?? 0}%.`,
          items: data.critiqueNotes || [],
        },
      ].filter((f) => activeSkills.includes(f.skillId));

      setAnalysis({
        score: data.score,
        findings: aiFindings,
        objectives: data.objectives || [],
        constraints: data.constraints || [],
        ambiguities: data.ambiguities || [],
        detectedTools: data.detectedTools || [],
        synthesizedAcs: data.synthesizedAcs || [],
        critiqueNotes: data.critiqueNotes || [],
        ranAt: data.ranAt || new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
        source: 'gemini',
      });
      setEnhancedDraft(data.enhancedSpec);
      setCompletedSkillIds(activeSkills);
      setIsEditing(false);
      flashNotice(`Enhanced with Gemini AI (${data.model || 'gemini-helium'}) — Readiness ${data.score.overall}%.`);
    } catch {
      const fallback = runAgenticInputSkills(rawInput, config, activeSkills);
      setAnalysis(fallback);
      setEnhancedDraft(standardizeSingleAgentBrief(rawInput, config, fallback));
      setCompletedSkillIds(activeSkills);
      flashNotice(`Could not reach AI endpoint. Applied local heuristics (${fallback.score.overall}%).`, 'info');
    } finally {
      setAiLoading(false);
    }
  };

  const diffRows = useMemo(
    () => computeChangedLines(rawInput, enhancedDraft),
    [rawInput, enhancedDraft]
  );

  const matchedSuggestions = useMemo(() => {
    const hay = `${rawInput}\n${enhancedDraft}`.toLowerCase();
    return SINGLE_AGENT_SUGGESTED_INTEGRATIONS.map((item) => {
      const hits = item.keywords.filter((k) => hay.includes(k)).length;
      return { item, hits };
    })
      .sort((a, b) => b.hits - a.hits)
      .map(({ item }) => item);
  }, [rawInput, enhancedDraft]);

  const persistVersions = (next: SingleAgentInputVersion[]) => {
    setVersions(next);
    try {
      localStorage.setItem(INPUT_STORAGE_KEY, JSON.stringify(next.slice(0, 12)));
    } catch {
      // ignore quota errors
    }
  };

  const handleRegenerate = () => {
    handleRunAgenticSkills();
  };

  const handleAccept = () => {
    onAccepted(enhancedDraft);
    const stamp = new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
    const entry: SingleAgentInputVersion = {
      id: `sav-${Date.now()}`,
      label: `v${versions.length + 1} · ${analysis.score.overall}% ready`,
      timestamp: stamp,
      accepted: true,
      original: rawInput,
      enhanced: enhancedDraft,
    };
    persistVersions([entry, ...versions]);
    flashNotice('Agentic brief accepted and synced to loop, QA, output bundle, and deployer.');
  };

  const handleSaveVersion = () => {
    const stamp = new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
    const entry: SingleAgentInputVersion = {
      id: `sav-${Date.now()}`,
      label: `Draft v${versions.length + 1}`,
      timestamp: stamp,
      accepted: false,
      original: rawInput,
      enhanced: enhancedDraft,
    };
    persistVersions([entry, ...versions]);
    setIsEditing(false);
    flashNotice('Draft version saved to local history.');
  };

  const orderedActiveIds = AGENTIC_INPUT_SKILLS.map((s) => s.id).filter((id) =>
    activeSkills.includes(id)
  );

  return (
    <div className="space-y-4">
      {/* Single, Autonomous & Agentic Parameters */}
      <section className="panel-surface rounded-2xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sliders className="w-4 h-4 text-sky-300" />
            <h2 className="text-base font-semibold text-white">
              Single, Autonomous &amp; Agentic Parameters
            </h2>
          </div>
          <span className="inline-flex items-center gap-1.5 text-[11px] font-mono text-emerald-300">
            <Shield className="w-3.5 h-3.5" />
            1 Runtime · {activeSkills.length} Agentic Skills · Zero Sub-Agent Spawning
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div>
            <label className="block text-[11px] text-slate-400 mb-1">Agent Name</label>
            <input
              type="text"
              value={config.agentName}
              onChange={(e) => {
                const agentName = e.target.value;
                const agentId =
                  agentName
                    .toLowerCase()
                    .replace(/[^a-z0-9]+/g, '-')
                    .replace(/^-|-$/g, '') || 'autonomous-agent';
                onUpdateConfig({ agentName, agentId });
              }}
              className="w-full px-3 py-2 rounded-lg bg-[#07122a] border border-white/15 text-xs text-white focus:outline-none focus:border-sky-400"
            />
          </div>

          <div>
            <label className="block text-[11px] text-slate-400 mb-1">Autonomy Mode</label>
            <select
              value={config.autonomyMode}
              onChange={(e) =>
                onUpdateConfig({
                  autonomyMode: e.target.value as SingleAgentConfig['autonomyMode'],
                })
              }
              className="w-full px-3 py-2 rounded-lg bg-[#07122a] border border-white/15 text-xs text-white focus:outline-none focus:border-sky-400"
            >
              <option value="Guided">Guided</option>
              <option value="Semi-Autonomous">Semi-Autonomous</option>
              <option value="Autonomous w/ Guardrails">Autonomous w/ Guardrails</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] text-slate-400 mb-1">Max Loop Steps</label>
            <input
              type="number"
              min={3}
              max={50}
              value={config.maxIterations}
              onChange={(e) =>
                onUpdateConfig({
                  maxIterations: Math.max(3, Math.min(50, Number(e.target.value) || 3)),
                })
              }
              className="w-full px-3 py-2 rounded-lg bg-[#07122a] border border-white/15 text-xs text-white tabular-nums focus:outline-none focus:border-sky-400"
            />
          </div>

          <div>
            <label className="block text-[11px] text-slate-400 mb-1">Cost Cap (USD / Run)</label>
            <input
              type="number"
              min={0.25}
              max={100}
              step={0.25}
              value={config.maxCostUsd}
              onChange={(e) =>
                onUpdateConfig({ maxCostUsd: Math.max(0.25, Number(e.target.value) || 0.25) })
              }
              className="w-full px-3 py-2 rounded-lg bg-[#07122a] border border-white/15 text-xs text-white tabular-nums focus:outline-none focus:border-sky-400"
            />
          </div>

          <div>
            <label className="block text-[11px] text-slate-400 mb-1">Approval Policy</label>
            <select
              value={config.approvalPolicy}
              onChange={(e) =>
                onUpdateConfig({
                  approvalPolicy: e.target.value as SingleAgentConfig['approvalPolicy'],
                })
              }
              className="w-full px-3 py-2 rounded-lg bg-[#07122a] border border-white/15 text-xs text-white focus:outline-none focus:border-sky-400"
            >
              <option value="Always Ask Before Side Effects">Always Ask Before Side Effects</option>
              <option value="Ask Before High-Risk Actions">Ask Before High-Risk Actions</option>
              <option value="Dry-Run Only">Dry-Run Only</option>
            </select>
          </div>
        </div>
      </section>

      {/* Interactive Agentic Skills Pipeline */}
      <section className="panel-surface rounded-2xl p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Wand2 className="w-4 h-4 text-violet-300" />
              <h2 className="text-base font-semibold text-white">
                Agentic Input Skills Pipeline
              </h2>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              Toggle which agentic reasoning skills run over your raw input brief. Each skill decomposes, audits, maps tools, synthesizes AC checks, and critiques the draft before building the agent.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={pipelineRunning || aiLoading}
              onClick={handleEnhanceWithAi}
              className="px-4 py-2 rounded-lg text-xs font-semibold bg-gradient-to-r from-violet-600 via-blue-600 to-sky-500 text-white hover:brightness-110 disabled:opacity-60 inline-flex items-center gap-1.5"
            >
              {aiLoading ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  Enhancing with AI...
                </>
              ) : (
                <>
                  <Sparkles className="w-3.5 h-3.5" />
                  Enhance with AI
                </>
              )}
            </button>
            <button
              type="button"
              disabled={pipelineRunning || aiLoading}
              onClick={handleRunAgenticSkills}
              className="px-3.5 py-2 rounded-lg text-xs font-semibold bg-[#0e1f44] border border-sky-400/35 text-sky-100 hover:bg-[#132d63] disabled:opacity-60 inline-flex items-center gap-1.5"
            >
              {pipelineRunning ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  Scanning ({Math.min(runningSkillIdx + 1, orderedActiveIds.length)}/{orderedActiveIds.length})...
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5" />
                  Quick Heuristic Scan
                </>
              )}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
          {AGENTIC_INPUT_SKILLS.map((skill) => {
            const enabled = activeSkills.includes(skill.id);
            const activePos = orderedActiveIds.indexOf(skill.id);
            const isRunning = pipelineRunning && runningSkillIdx === activePos;
            const isDone = completedSkillIds.includes(skill.id) && enabled;
            const finding = analysis.findings.find((f) => f.skillId === skill.id);

            return (
              <button
                key={skill.id}
                type="button"
                onClick={() => toggleSkill(skill.id)}
                className={`text-left rounded-xl border p-3.5 transition-all flex flex-col justify-between gap-2 ${
                  enabled
                    ? isRunning
                      ? 'bg-sky-500/15 border-sky-400 ring-1 ring-sky-400/50'
                      : 'bg-[#07122a] border-white/15 hover:border-sky-400/45'
                    : 'bg-[#050c1d] border-white/[0.06] opacity-55 hover:opacity-85'
                }`}
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`text-[10px] font-mono font-semibold px-2 py-0.5 rounded border ${SKILL_ACCENT[skill.accent]}`}
                    >
                      {skill.phase}
                    </span>
                    <span className="inline-flex items-center gap-1 text-[10.5px] font-semibold">
                      {isRunning ? (
                        <span className="text-sky-300 inline-flex items-center gap-1">
                          <Loader2 className="w-3 h-3 animate-spin" /> Running
                        </span>
                      ) : isDone && finding?.status === 'warning' ? (
                        <span className="text-amber-300 inline-flex items-center gap-1">
                          <AlertTriangle className="w-3 h-3" /> Flagged
                        </span>
                      ) : isDone ? (
                        <span className="text-emerald-300 inline-flex items-center gap-1">
                          <CheckCircle2 className="w-3 h-3" /> Applied
                        </span>
                      ) : enabled ? (
                        <span className="text-slate-300">Queued</span>
                      ) : (
                        <span className="text-slate-500">Off</span>
                      )}
                    </span>
                  </div>
                  <h3 className="text-xs font-bold text-white">{skill.name}</h3>
                  <p className="text-[11px] text-slate-400 leading-relaxed">{skill.shortDesc}</p>
                </div>

                {finding && enabled && (
                  <p className="text-[10.5px] text-sky-200/90 pt-1.5 border-t border-white/[0.06]">
                    {finding.summary}
                  </p>
                )}
              </button>
            );
          })}
        </div>

        {/* Agentic Quality Scorecard */}
        <div className="rounded-xl bg-[#07122a] border border-white/[0.08] p-4 grid grid-cols-2 md:grid-cols-5 gap-4 items-center">
          {[
            { label: 'Clarity', value: analysis.score.clarity, bar: 'from-sky-400 to-blue-500' },
            { label: 'Testability', value: analysis.score.testability, bar: 'from-cyan-400 to-teal-500' },
            { label: 'Safety', value: analysis.score.safety, bar: 'from-emerald-400 to-green-500' },
            { label: 'Readiness', value: analysis.score.readiness, bar: 'from-violet-400 to-indigo-500' },
          ].map((metric) => (
            <div key={metric.label} className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-slate-400">{metric.label}</span>
                <span className="font-mono font-bold text-white tabular-nums">{metric.value}%</span>
              </div>
              <div className="h-1.5 rounded-full bg-white/[0.08] overflow-hidden">
                <div
                  className={`h-full rounded-full bg-gradient-to-r ${metric.bar} transition-all duration-300`}
                  style={{ width: `${metric.value}%` }}
                />
              </div>
            </div>
          ))}
          <div className="col-span-2 md:col-span-1 md:text-right border-t md:border-t-0 md:border-l border-white/[0.08] pt-3 md:pt-0 md:pl-4">
            <p className="text-[10.5px] text-slate-400">Overall Agentic Score</p>
            <p className="text-2xl font-bold text-emerald-300 tabular-nums leading-tight">
              {analysis.score.overall}%
            </p>
            <p className="text-[10px] font-mono text-slate-400">
              {analysis.source === 'gemini' ? 'Gemini AI' : 'Local Heuristics'} · {analysis.ranAt}
            </p>
          </div>
        </div>
      </section>

      {notice && (
        <div
          className={`rounded-xl px-4 py-2.5 text-xs flex items-center gap-2 border ${
            notice.tone === 'info'
              ? 'bg-sky-500/15 border-sky-400/35 text-sky-200'
              : 'bg-emerald-500/15 border-emerald-400/35 text-emerald-200'
          }`}
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{notice.text}</span>
        </div>
      )}

      {/* Dual Panel: Raw Input + AI-Enhanced Agentic Spec */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <section className="panel-surface rounded-2xl p-5 flex flex-col gap-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-white">1. Raw Agent Mission Input</h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Preserved verbatim so original intent and revision provenance are never lost.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                onChangeRawInput(SINGLE_AGENT_DEFAULT_RAW_INPUT);
                const nextAnalysis = runAgenticInputSkills(SINGLE_AGENT_DEFAULT_RAW_INPUT, config, activeSkills);
                setAnalysis(nextAnalysis);
                setEnhancedDraft(standardizeSingleAgentBrief(SINGLE_AGENT_DEFAULT_RAW_INPUT, config, nextAnalysis));
                setCompletedSkillIds(activeSkills);
                setIsEditing(false);
                flashNotice('Restored default mission brief and refreshed analysis.', 'info');
              }}
              className="px-2.5 py-1.5 rounded-lg text-[11px] font-medium bg-[#0e1f44] border border-white/15 text-slate-200 hover:bg-white/10 inline-flex items-center gap-1 shrink-0"
            >
              <RotateCcw className="w-3 h-3" /> Reset Sample
            </button>
          </div>

          <textarea
            rows={13}
            value={rawInput}
            onChange={(e) => onChangeRawInput(e.target.value)}
            placeholder="Describe the single, autonomous & agentic AI agent you want to build..."
            className="w-full flex-1 rounded-xl bg-[#07122a] border border-white/15 p-3.5 text-xs font-mono leading-relaxed text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
          />

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <span className="text-[11px] text-slate-400 tabular-nums">
              {rawInput.trim().split(/\s+/).filter(Boolean).length} words · persisted locally
            </span>
            <button
              type="button"
              disabled={pipelineRunning || aiLoading}
              onClick={handleEnhanceWithAi}
              className="px-4 py-2 rounded-lg text-xs font-semibold bg-gradient-to-r from-blue-600 to-sky-500 text-white hover:brightness-110 disabled:opacity-50 inline-flex items-center gap-1.5"
            >
              <Sparkles className="w-3.5 h-3.5" />
              Apply Agentic Skills &amp; Standardize
            </button>
          </div>
        </section>

        <section className="panel-surface rounded-2xl p-5 flex flex-col gap-3">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-white">
                2. Agentic-Enhanced Specification
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Includes decomposed goals, guardrails, mapped tools, ACs, and resolved ambiguities.
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setShowDiff((v) => !v)}
                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-medium border inline-flex items-center gap-1 ${
                  showDiff
                    ? 'bg-sky-500/20 border-sky-400/40 text-sky-200'
                    : 'bg-[#0e1f44] border-white/15 text-slate-300'
                }`}
              >
                <GitCompare className="w-3 h-3" /> Diff
              </button>
              <button
                type="button"
                onClick={() => setIsEditing((v) => !v)}
                className="px-2.5 py-1.5 rounded-lg text-[11px] font-medium bg-[#0e1f44] border border-white/15 text-slate-200 hover:bg-white/10 inline-flex items-center gap-1"
              >
                <Pencil className="w-3 h-3" /> {isEditing ? 'Preview' : 'Edit'}
              </button>
            </div>
          </div>

          {isEditing ? (
            <textarea
              rows={13}
              value={enhancedDraft}
              onChange={(e) => setEnhancedDraft(e.target.value)}
              className="w-full flex-1 rounded-xl bg-[#07122a] border border-sky-400/45 p-3.5 text-xs font-mono leading-relaxed text-slate-100 focus:outline-none"
            />
          ) : (
            <div className="flex-1 max-h-[310px] overflow-y-auto rounded-xl bg-[#07122a] border border-white/15 p-3.5 text-xs font-mono leading-relaxed space-y-0.5">
              {diffRows.map((row, idx) => {
                if (row.status === 'blank') return <div key={idx} className="h-2" />;
                if (!showDiff) {
                  return (
                    <div key={idx} className="text-slate-200 whitespace-pre-wrap">
                      {row.line}
                    </div>
                  );
                }
                const cls =
                  row.status === 'recommended'
                    ? 'bg-amber-500/10 text-amber-200 border-l-2 border-amber-400 pl-2'
                    : row.status === 'added'
                    ? 'bg-sky-500/10 text-sky-100 border-l-2 border-sky-400 pl-2'
                    : 'text-slate-300 pl-2';
                return (
                  <div key={idx} className={`whitespace-pre-wrap rounded-r ${cls}`}>
                    {row.line}
                  </div>
                );
              })}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleRegenerate}
                className="px-3 py-1.5 rounded-lg text-xs font-medium bg-[#0e1f44] border border-white/15 text-slate-200 hover:bg-white/10 inline-flex items-center gap-1"
              >
                <RefreshCw className="w-3 h-3" /> Re-run
              </button>
              <button
                type="button"
                onClick={handleSaveVersion}
                className="px-3 py-1.5 rounded-lg text-xs font-medium bg-[#0e1f44] border border-white/15 text-slate-200 hover:bg-white/10 inline-flex items-center gap-1"
              >
                <Save className="w-3 h-3" /> Save Draft
              </button>
            </div>
            <button
              type="button"
              onClick={handleAccept}
              className="px-4 py-2 rounded-lg text-xs font-semibold bg-gradient-to-r from-emerald-500 to-teal-500 text-slate-950 hover:brightness-110 inline-flex items-center gap-1.5"
            >
              <Check className="w-3.5 h-3.5" />
              Accept Agentic Brief
            </button>
          </div>
        </section>
      </div>

      {/* Live Agentic Skill Findings Breakdown */}
      <section className="panel-surface rounded-2xl p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-white">
            Agentic Skills Output Trace ({analysis.findings.length} executed)
          </h3>
          <span className="text-[11px] font-mono text-slate-400">Updated {analysis.ranAt}</span>
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          {analysis.findings.map((finding) => (
            <div
              key={finding.skillId}
              className="rounded-xl bg-[#07122a] border border-white/[0.08] p-4 space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-xs font-bold text-white">{finding.skillName}</h4>
                <span
                  className={`text-[10.5px] font-semibold ${
                    finding.status === 'warning' ? 'text-amber-300' : 'text-emerald-300'
                  }`}
                >
                  {finding.status === 'warning' ? 'Actionable Notes' : 'Verified'}
                </span>
              </div>
              <p className="text-[11px] text-slate-400">{finding.summary}</p>
              <ul className="space-y-1 text-[11px] text-slate-200 font-mono max-h-36 overflow-y-auto">
                {finding.items.map((item, idx) => (
                  <li key={idx} className="leading-snug flex items-start gap-1.5">
                    <span className="text-sky-400 shrink-0">›</span>
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>

      {/* Recommended Capabilities & Integrations */}
      <section className="panel-surface rounded-2xl p-5 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-white">
              Recommended Agent Capabilities &amp; Integrations
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Matched to your mission brief. Sync any item directly into the autonomous agent&apos;s tool manifest.
            </p>
          </div>
          <span className="text-xs font-mono text-sky-300 shrink-0 tabular-nums">
            {enabledIntegrationIds.length} active
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
          {matchedSuggestions.map((item) => {
            const synced = enabledIntegrationIds.includes(item.id);
            return (
              <div
                key={item.id}
                className="rounded-xl bg-[#07122a] border border-white/[0.08] p-4 flex flex-col justify-between gap-3"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-mono text-sky-300">{item.category}</span>
                    <span
                      className={`text-[10.5px] font-semibold ${
                        item.priority === 'Essential'
                          ? 'text-emerald-300'
                          : item.priority === 'Recommended'
                          ? 'text-amber-300'
                          : 'text-slate-400'
                      }`}
                    >
                      {item.priority}
                    </span>
                  </div>
                  <h4 className="text-sm font-semibold text-white">{item.name}</h4>
                  <p className="text-[11.5px] text-slate-400 leading-relaxed">{item.explanation}</p>
                  <p className="text-[10.5px] font-mono text-slate-300/90">
                    Modules: {item.targetModules.join(', ')}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => onSyncIntegration(item)}
                  className={`w-full px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors ${
                    synced
                      ? 'bg-emerald-500/15 border border-emerald-400/35 text-emerald-200'
                      : 'bg-[#0e1f44] border border-sky-400/30 text-sky-100 hover:bg-[#132d63]'
                  }`}
                >
                  {synced ? (
                    <>
                      <Check className="w-3.5 h-3.5" /> Enabled in Manifest
                    </>
                  ) : (
                    <>
                      <Plus className="w-3.5 h-3.5" /> Enable Capability
                    </>
                  )}
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* Execute * Create The Agent Command Container */}
      <section className="panel-surface rounded-2xl p-5 border border-sky-400/35 bg-gradient-to-br from-[#0e224d]/95 via-[#09183a]/95 to-[#07122a]/95 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-[11px] font-mono uppercase tracking-wider text-sky-300">
              Agent Creation Command
            </p>
            <h3 className="text-base font-bold text-white tracking-tight">
              EXECUTE * CREATE THE AGENT
            </h3>
            <p className="text-xs text-slate-300 leading-relaxed max-w-2xl">
              Run this command to start the development and creation of{' '}
              <span className="font-mono text-sky-200">{config.agentName}</span> using your brief,{' '}
              {activeSkills.length} enabled input skills, and {enabledIntegrationIds.length} active
              capabilities &amp; integrations.
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              if (!acceptedText && enhancedDraft.trim()) {
                onAccepted(enhancedDraft);
              }
              onExecuteCreateAgent?.();
              flashNotice(
                `Command received: EXECUTE * CREATE THE AGENT — development started for ${config.agentName}.`,
                'success'
              );
            }}
            className="px-5 py-3 rounded-xl text-xs sm:text-sm font-bold tracking-wide bg-gradient-to-r from-sky-500 via-blue-600 to-indigo-600 text-white border border-sky-300/40 shadow-lg shadow-sky-900/40 hover:brightness-110 active:scale-[0.99] inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-300"
          >
            <Play className="w-4 h-4 fill-current shrink-0" />
            <span>EXECUTE * CREATE THE AGENT</span>
          </button>
        </div>

        {agentCreatedAt && (
          <div className="rounded-xl bg-emerald-500/10 border border-emerald-400/35 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 text-xs">
              <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <p className="font-semibold text-emerald-200">
                  Agent development &amp; creation started ({agentCreatedAt})
                </p>
                <p className="text-[11px] text-emerald-100/80">
                  Target: <span className="font-mono">{config.agentId}</span> · Mode: {config.autonomyMode} · Readiness: {analysis.score.overall}% · Capabilities: {enabledIntegrationIds.length} active
                </p>
              </div>
            </div>
            {onNavigateTab && (
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => onNavigateTab('routing')}
                  className="px-3 py-1.5 rounded-lg bg-[#0e1f44] border border-sky-400/35 text-[11px] font-semibold text-sky-100 hover:bg-[#132d63] whitespace-nowrap"
                >
                  Open B. Autonomy Loop
                </button>
                <button
                  type="button"
                  onClick={() => onNavigateTab('gates')}
                  className="px-3 py-1.5 rounded-lg bg-emerald-500/20 border border-emerald-400/40 text-[11px] font-semibold text-emerald-100 hover:bg-emerald-500/30 whitespace-nowrap"
                >
                  Open C. Autonomous Staging
                </button>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Version History */}
      {versions.length > 0 && (
        <section className="panel-surface rounded-2xl p-5 space-y-3">
          <div className="flex items-center gap-2">
            <History className="w-4 h-4 text-sky-300" />
            <h3 className="text-sm font-semibold text-white">Brief Revision History</h3>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {versions.slice(0, 6).map((v) => (
              <button
                key={v.id}
                type="button"
                onClick={() => {
                  onChangeRawInput(v.original);
                  setEnhancedDraft(v.enhanced);
                  setAnalysis(runAgenticInputSkills(v.original, config, activeSkills));
                  setCompletedSkillIds(activeSkills);
                  setIsEditing(false);
                  flashNotice(`Restored ${v.label} (${v.timestamp}) and refreshed scorecard.`, 'info');
                }}
                className="text-left rounded-xl bg-[#07122a] border border-white/[0.08] hover:border-sky-400/40 p-3 transition-colors"
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-white">{v.label}</span>
                  <span className={v.accepted ? 'text-emerald-300 text-[10.5px]' : 'text-slate-400 text-[10.5px]'}>
                    {v.accepted ? 'Accepted' : 'Draft'} · {v.timestamp}
                  </span>
                </div>
                <p className="text-[11px] text-slate-400 truncate mt-1">
                  {v.original.split('\n')[0]}
                </p>
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
