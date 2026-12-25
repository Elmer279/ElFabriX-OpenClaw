import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  Clock,
  Layers,
  Loader2,
  MessageSquareText,
  Sparkles,
  Wrench,
  X,
} from 'lucide-react';
import {
  BASELINE_INTEGRATION_SUGGESTIONS,
  type SuggestedIntegrationItem,
  type SuggestionDecision,
} from '../data/integrationSuggestions';

interface InputIntegrationAdvisorProps {
  rawInput: string;
  enhancedDraft: string;
  onApplyIncludedToDraft: (items: SuggestedIntegrationItem[]) => void;
  onSyncIntegration?: (item: SuggestedIntegrationItem) => void;
}

const ADVISOR_STORAGE_KEY = 'elfabrix-input-integration-advisor-v1';

interface StoredAdvisorState {
  source: 'baseline' | 'gemini';
  generatedAt: string | null;
  items: SuggestedIntegrationItem[];
}

const PRIORITY_TEXT: Record<SuggestedIntegrationItem['priority'], string> = {
  Essential: 'text-emerald-300',
  Recommended: 'text-sky-300',
  Optional: 'text-violet-300',
};

const IMPACT_TEXT: Record<SuggestedIntegrationItem['impactLevel'], string> = {
  Transformative: 'text-amber-300',
  'High Impact': 'text-cyan-300',
  'Value Add': 'text-slate-300',
};

function loadInitialAdvisor(): StoredAdvisorState {
  try {
    const raw = localStorage.getItem(ADVISOR_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as StoredAdvisorState;
      if (Array.isArray(parsed.items) && parsed.items.length > 0) {
        return parsed;
      }
    }
  } catch {
    // Ignore storage read errors
  }
  return {
    source: 'baseline',
    generatedAt: null,
    items: BASELINE_INTEGRATION_SUGGESTIONS.map((item) => ({
      ...item,
      decision: 'undecided',
    })),
  };
}

export function InputIntegrationAdvisor({
  rawInput,
  enhancedDraft,
  onApplyIncludedToDraft,
  onSyncIntegration,
}: InputIntegrationAdvisorProps) {
  const [advisorState, setAdvisorState] = useState<StoredAdvisorState>(loadInitialAdvisor);
  const [filter, setFilter] = useState<'all' | SuggestionDecision>('all');
  const [isGenerating, setIsGenerating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [appliedToast, setAppliedToast] = useState<string | null>(null);

  const persistAdvisor = (next: StoredAdvisorState) => {
    setAdvisorState(next);
    try {
      localStorage.setItem(ADVISOR_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore quota errors
    }
  };

  const setDecision = (id: string, decision: SuggestionDecision) => {
    const nextItems = advisorState.items.map((item) =>
      item.id === id ? { ...item, decision } : item
    );
    persistAdvisor({ ...advisorState, items: nextItems });

    if (decision === 'included') {
      const target = nextItems.find((i) => i.id === id);
      if (target && onSyncIntegration) onSyncIntegration(target);
    }
  };

  const handleGenerateSuggestions = async () => {
    const trimmed = rawInput.trim();
    if (!trimmed) {
      setErrorMsg('Enter your project description in Original User Input before generating integration questions.');
      return;
    }

    setIsGenerating(true);
    setErrorMsg(null);
    setAppliedToast(null);

    try {
      const resp = await fetch('/api/input/suggest-integrations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userInput: trimmed,
          enhancedInput: enhancedDraft.trim(),
        }),
      });

      const payload = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        throw new Error(
          typeof payload?.error === 'string' && payload.error.trim()
            ? payload.error
            : `Request failed with status ${resp.status}.`
        );
      }

      if (!Array.isArray(payload.suggestions) || payload.suggestions.length === 0) {
        throw new Error('No integration suggestions were returned.');
      }

      const normalized: SuggestedIntegrationItem[] = payload.suggestions.map(
        (s: Partial<SuggestedIntegrationItem>, idx: number) => ({
          id: typeof s.id === 'string' && s.id.trim() ? s.id.trim() : `ai-sug-${Date.now()}-${idx}`,
          question:
            typeof s.question === 'string' && s.question.trim()
              ? s.question.trim()
              : `Would you like to add ${s.name ?? 'this enhancement'} to strengthen your output product?`,
          name: typeof s.name === 'string' && s.name.trim() ? s.name.trim() : `Suggested Integration ${idx + 1}`,
          category: typeof s.category === 'string' && s.category.trim() ? s.category.trim() : 'Enhancement',
          priority:
            s.priority === 'Essential' || s.priority === 'Recommended' || s.priority === 'Optional'
              ? s.priority
              : 'Recommended',
          impactLevel:
            s.impactLevel === 'Transformative' || s.impactLevel === 'High Impact' || s.impactLevel === 'Value Add'
              ? s.impactLevel
              : 'High Impact',
          description: typeof s.description === 'string' ? s.description.trim() : '',
          explanation: typeof s.explanation === 'string' ? s.explanation.trim() : '',
          functionality: typeof s.functionality === 'string' ? s.functionality.trim() : '',
          targetAgents: Array.isArray(s.targetAgents)
            ? s.targetAgents.filter((a): a is string => typeof a === 'string')
            : ['office-architect', 'office-builder'],
          setupHint: typeof s.setupHint === 'string' ? s.setupHint.trim() : 'Requires user approval before activation.',
          decision: 'undecided',
        })
      );

      persistAdvisor({
        source: 'gemini',
        generatedAt: payload.generatedAt ?? new Date().toISOString(),
        items: normalized,
      });
      setFilter('all');
      setAppliedToast(`Generated ${normalized.length} tailored integration questions from your input.`);
      window.setTimeout(() => setAppliedToast(null), 3200);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not generate AI integration suggestions. Please try again.');
    } finally {
      setIsGenerating(false);
    }
  };

  const includedItems = useMemo(
    () => advisorState.items.filter((i) => i.decision === 'included'),
    [advisorState.items]
  );

  const counts = useMemo(() => {
    const c = { all: advisorState.items.length, included: 0, undecided: 0, later: 0, skipped: 0 };
    advisorState.items.forEach((item) => {
      const d = item.decision ?? 'undecided';
      c[d] += 1;
    });
    return c;
  }, [advisorState.items]);

  const visibleItems = useMemo(() => {
    if (filter === 'all') return advisorState.items;
    return advisorState.items.filter((item) => (item.decision ?? 'undecided') === filter);
  }, [advisorState.items, filter]);

  const handleApplyAllIncluded = () => {
    if (includedItems.length === 0) return;
    onApplyIncludedToDraft(includedItems);
    setAppliedToast(`Added ${includedItems.length} included integration${includedItems.length === 1 ? '' : 's'} into AI-Enhanced Instructions.`);
    window.setTimeout(() => setAppliedToast(null), 3200);
  };

  return (
    <section className="panel-surface rounded-2xl p-5 space-y-4">
      {/* Section Header & Primary Agentic Trigger */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-white/[0.08]">
        <div className="space-y-1 max-w-3xl">
          <div className="flex flex-wrap items-center gap-2">
            <Layers className="w-4 h-4 text-sky-400 shrink-0" />
            <h3 className="text-sm sm:text-base font-semibold text-white">
              Agentic Integration Suggestions (Question-Guided)
            </h3>
            <span className="text-[11px] font-medium text-slate-400">
              {advisorState.source === 'gemini'
                ? '· Tailored by AI from your input'
                : '· Baseline OpenClaw suggestions for Inquiry Desk'}
            </span>
          </div>
          <p className="text-xs text-slate-400 leading-relaxed">
            Our Integration Strategist skill inspects your project input and asks targeted questions about optional elements that can elevate your final product—explaining what each does, why it matters, and how it functions.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {includedItems.length > 0 && (
            <button
              type="button"
              onClick={handleApplyAllIncluded}
              className="px-3.5 py-2 rounded-lg text-xs font-semibold bg-emerald-500/20 border border-emerald-400/45 text-emerald-200 hover:bg-emerald-500/30 inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
            >
              <Check className="w-3.5 h-3.5" />
              Apply {includedItems.length} to Draft
            </button>
          )}
          <button
            type="button"
            onClick={handleGenerateSuggestions}
            disabled={isGenerating}
            className="px-4 py-2 rounded-lg text-xs font-semibold bg-gradient-to-r from-blue-600 to-sky-500 text-white hover:brightness-110 disabled:opacity-60 inline-flex items-center gap-1.5 whitespace-nowrap transition-all"
          >
            {isGenerating ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                Analyzing Input...
              </>
            ) : (
              <>
                <Sparkles className="w-3.5 h-3.5" />
                Generate AI Suggestions
              </>
            )}
          </button>
        </div>
      </div>

      {/* Feedback Messages */}
      {errorMsg && (
        <div
          role="alert"
          className="px-4 py-3 rounded-xl bg-rose-500/12 border border-rose-400/35 text-xs text-rose-100 flex items-start gap-2.5"
        >
          <AlertCircle className="w-4 h-4 text-rose-300 shrink-0 mt-0.5" />
          <div className="space-y-0.5">
            <p className="font-semibold text-rose-200">Unable to generate AI suggestions</p>
            <p className="text-rose-100/90">{errorMsg}</p>
          </div>
        </div>
      )}

      {appliedToast && (
        <div className="px-4 py-2.5 rounded-xl bg-emerald-500/12 border border-emerald-400/35 text-xs text-emerald-100">
          {appliedToast}
        </div>
      )}

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[#07122a] border border-white/10">
          {(
            [
              ['all', `All (${counts.all})`],
              ['included', `Included (${counts.included})`],
              ['undecided', `Unanswered (${counts.undecided})`],
              ['later', `Later (${counts.later})`],
              ['skipped', `Skipped (${counts.skipped})`],
            ] as ['all' | SuggestionDecision, string][]
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilter(key)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-medium whitespace-nowrap transition-colors tabular-nums ${
                filter === key
                  ? 'bg-sky-500/25 text-sky-100'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {advisorState.generatedAt && (
          <span className="text-[11px] text-slate-400 tabular-nums">
            Last analyzed:{' '}
            {new Date(advisorState.generatedAt).toLocaleTimeString('en-US', {
              hour: '2-digit',
              minute: '2-digit',
            })}
          </span>
        )}
      </div>

      {/* Question-Style Integration Cards */}
      {visibleItems.length === 0 ? (
        <div className="rounded-xl bg-[#07122a] border border-white/10 py-8 text-center text-xs text-slate-400">
          No integrations match this filter yet.
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
          {visibleItems.map((item, idx) => {
            const decision = item.decision ?? 'undecided';
            const globalIndex = advisorState.items.findIndex((x) => x.id === item.id);
            const qNum = globalIndex >= 0 ? globalIndex + 1 : idx + 1;

            return (
              <article
                key={item.id}
                className={`rounded-xl bg-[#07122a]/95 border p-5 flex flex-col justify-between gap-4 transition-colors ${
                  decision === 'included'
                    ? 'border-emerald-400/45 shadow-[0_8px_24px_rgba(16,185,129,0.1)]'
                    : decision === 'skipped'
                    ? 'border-white/[0.06] opacity-70'
                    : decision === 'later'
                    ? 'border-amber-400/35'
                    : 'border-white/[0.11] hover:border-sky-400/35'
                }`}
              >
                <div className="space-y-3">
                  {/* Meta Line (Zero Pill Clutter) */}
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-mono font-semibold text-sky-300">Q{qNum}</span>
                      <span aria-hidden="true" className="text-slate-600">·</span>
                      <span className="text-slate-300 font-medium">{item.category}</span>
                      <span aria-hidden="true" className="text-slate-600">·</span>
                      <span className={`font-semibold ${PRIORITY_TEXT[item.priority]}`}>
                        {item.priority}
                      </span>
                      <span aria-hidden="true" className="text-slate-600">·</span>
                      <span className={IMPACT_TEXT[item.impactLevel]}>
                        {item.impactLevel}
                      </span>
                    </div>
                  </div>

                  {/* Direct Consultative Question Communicating to the User */}
                  <div className="flex items-start gap-2.5">
                    <MessageSquareText className="w-4 h-4 text-sky-300 shrink-0 mt-0.5" />
                    <p className="text-[13.5px] font-semibold text-white leading-snug">
                      {item.question}
                    </p>
                  </div>

                  {/* Integration Name */}
                  <div className="pt-2 border-t border-white/[0.07]">
                    <h4 className="text-xs font-bold text-sky-200 tracking-wide">
                      {item.name}
                    </h4>
                  </div>

                  {/* Structured 3-Part Content: Description · Explanation · Functionality */}
                  <div className="space-y-2.5 text-xs leading-relaxed">
                    <div>
                      <span className="text-slate-400 font-semibold">Description: </span>
                      <span className="text-slate-200">{item.description}</span>
                    </div>
                    <div>
                      <span className="text-amber-300/90 font-semibold">Explanation: </span>
                      <span className="text-slate-200">{item.explanation}</span>
                    </div>
                    <div>
                      <span className="text-emerald-300/90 font-semibold">Functionality: </span>
                      <span className="text-slate-200">{item.functionality}</span>
                    </div>
                  </div>

                  {/* Specialist Ownership & Setup Hint */}
                  <div className="pt-2.5 border-t border-white/[0.06] space-y-1 text-[11px] text-slate-400">
                    <p className="flex items-center gap-1.5 flex-wrap">
                      <Wrench className="w-3 h-3 text-slate-500 shrink-0" />
                      <span>Specialists:</span>
                      <span className="font-mono text-sky-300">
                        {item.targetAgents.join(', ')}
                      </span>
                    </p>
                    <p>
                      <span className="text-slate-400">Setup &amp; safety: </span>
                      <span className="text-slate-300">{item.setupHint}</span>
                    </p>
                  </div>
                </div>

                {/* User Response Controls */}
                <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-white/[0.08]">
                  <button
                    type="button"
                    onClick={() => setDecision(item.id, decision === 'included' ? 'undecided' : 'included')}
                    className={`px-3 py-1.5 rounded-lg text-[11.5px] font-semibold border inline-flex items-center gap-1.5 transition-colors ${
                      decision === 'included'
                        ? 'bg-emerald-500/25 border-emerald-400/55 text-emerald-100'
                        : 'bg-[#0b1938] border-white/15 text-slate-200 hover:border-emerald-400/45 hover:text-emerald-200'
                    }`}
                  >
                    <Check className="w-3.5 h-3.5" />
                    {decision === 'included' ? 'Included' : 'Yes, Include'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setDecision(item.id, decision === 'later' ? 'undecided' : 'later')}
                    className={`px-3 py-1.5 rounded-lg text-[11.5px] font-medium border inline-flex items-center gap-1.5 transition-colors ${
                      decision === 'later'
                        ? 'bg-amber-500/20 border-amber-400/45 text-amber-100'
                        : 'bg-[#0b1938] border-white/15 text-slate-300 hover:border-amber-400/40 hover:text-amber-200'
                    }`}
                  >
                    <Clock className="w-3.5 h-3.5" />
                    Ask Later
                  </button>
                  <button
                    type="button"
                    onClick={() => setDecision(item.id, decision === 'skipped' ? 'undecided' : 'skipped')}
                    className={`px-3 py-1.5 rounded-lg text-[11.5px] font-medium border inline-flex items-center gap-1.5 transition-colors ${
                      decision === 'skipped'
                        ? 'bg-slate-600/35 border-slate-400/40 text-slate-100'
                        : 'bg-[#0b1938] border-white/15 text-slate-400 hover:border-white/30 hover:text-slate-200'
                    }`}
                  >
                    <X className="w-3.5 h-3.5" />
                    No, Skip
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
