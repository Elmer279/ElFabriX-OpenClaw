import React, { useMemo } from 'react';
import { Check, Plug, Plus, ShieldCheck } from 'lucide-react';
import {
  AGENTIC_LOOP_STEPS,
  INITIAL_OPTIONAL_INTEGRATIONS,
  OPENCLAW_SPECIALISTS,
} from '../data/openClawSpecData';

export interface SuggestedMultiAgentIntegration {
  id: string;
  name: string;
  category: string;
  priority: 'Essential' | 'Recommended' | 'Optional';
  description: string;
  pricing?: 'Free' | 'Freemium' | 'Paid';
  compatibility?: 'Verified' | 'Unverified';
  envHint?: string;
}

interface MultiAgentSuggestedIntegrationsProps {
  name: string;
  summary: string;
  workflowName: string;
  selectedIntegrations: string[];
  onToggle: (integrationName: string) => void;
}

export function getSuggestedMultiAgentIntegrations(params: {
  name: string;
  summary: string;
  workflowName: string;
}): SuggestedMultiAgentIntegration[] {
  const haystack = `${params.name} ${params.summary} ${params.workflowName}`.toLowerCase();

  const items: SuggestedMultiAgentIntegration[] = INITIAL_OPTIONAL_INTEGRATIONS.map(
    (item) => ({
      id: item.id,
      name: item.name,
      category: item.category,
      priority: item.priority,
      description: `${item.description} ${item.purpose}`.trim(),
      pricing: item.pricing,
      compatibility: item.compatibility,
    })
  );

  const extraSuggestions: Array<{
    test: RegExp;
    always?: boolean;
    item: SuggestedMultiAgentIntegration;
  }> = [
    {
      always: true,
      test: /.*/,
      item: {
        id: 'int-llm-router',
        name: 'Multi-LLM Fallback Router',
        category: 'AI Routing',
        priority: 'Recommended',
        description:
          'Routes agent tasks across Groq, Gemini, Mistral, OpenRouter, or FreeLLMAPI with automatic failover when rate limits or outages occur.',
        pricing: 'Free',
        compatibility: 'Verified',
        envHint: 'GROQ_API_KEY · GEMINI_API_KEY · OPENROUTER_API_KEY',
      },
    },
    {
      always: true,
      test: /.*/,
      item: {
        id: 'int-approval-queue',
        name: 'Human-in-the-Loop Approval Gate',
        category: 'Governance',
        priority: 'Essential',
        description:
          'Pauses high-risk actions—such as production deployments, external sends, or billing updates—until an operator explicitly signs off at Gate #8.',
        pricing: 'Free',
        compatibility: 'Verified',
      },
    },
    {
      test: /(slack|discord|teams|chat|alert|notify|support|incident|ops)/,
      item: {
        id: 'int-slack-discord',
        name: 'Slack / Discord Alert Webhook',
        category: 'Communications',
        priority: 'Recommended',
        description:
          'Broadcasts agent run milestones, blocker escalations, and Gate #8 approval requests directly to your team channel.',
        pricing: 'Free',
        compatibility: 'Verified',
        envHint: 'SLACK_WEBHOOK_URL',
      },
    },
    {
      test: /(github|git|code|repo|pr|pull request|deploy|build|release|dev)/,
      item: {
        id: 'int-github-actions',
        name: 'GitHub PR & Actions Connector',
        category: 'Code & Deploy',
        priority: 'Recommended',
        description:
          'Opens automated pull requests, attaches Assessor test evidence to reviews, and triggers CI/CD workflows on approved merges.',
        pricing: 'Freemium',
        compatibility: 'Verified',
        envHint: 'GITHUB_TOKEN',
      },
    },
    {
      test: /(rag|vector|knowledge|doc|pdf|search|memory|research|scrape|kb)/,
      item: {
        id: 'int-vector-memory',
        name: 'Vector Memory & RAG Index',
        category: 'Memory & Knowledge',
        priority: 'Recommended',
        description:
          'Indexes project docs, PDFs, and verified agent findings so specialists retrieve grounded, citation-backed context across runs.',
        pricing: 'Freemium',
        compatibility: 'Verified',
      },
    },
    {
      test: /(email|gmail|mail|newsletter|outreach|lead|crm|customer|inquiry)/,
      item: {
        id: 'int-resend-mail',
        name: 'Resend / Gmail Outbound Adapter',
        category: 'Communications',
        priority: 'Recommended',
        description:
          'Sends approved follow-ups, digests, and status emails with strict outbox previewing before live delivery.',
        pricing: 'Freemium',
        compatibility: 'Verified',
        envHint: 'RESEND_API_KEY',
      },
    },
    {
      test: /(pay|payment|stripe|billing|invoice|subscription|revenue|order|commerce)/,
      item: {
        id: 'int-stripe-guardrail',
        name: 'Stripe Webhook & Billing Guardrail',
        category: 'Payments',
        priority: 'Essential',
        description:
          'Verifies signed payment webhooks on the server and blocks autonomous refund or charge operations without human confirmation.',
        pricing: 'Freemium',
        compatibility: 'Verified',
        envHint: 'STRIPE_SECRET_KEY',
      },
    },
    {
      test: /(api|webhook|sync|schedule|cron|automation|workflow|pipeline|zapier)/,
      item: {
        id: 'int-webhook-gateway',
        name: 'Signed Webhook & Scheduler Gateway',
        category: 'Automation',
        priority: 'Optional',
        description:
          'Triggers multi-agent runs on schedules or HMAC-verified inbound webhooks with retry backoff and idempotency checks.',
        pricing: 'Free',
        compatibility: 'Verified',
      },
    },
  ];

  const existingNames = new Set(items.map((i) => i.name.toLowerCase()));
  for (const entry of extraSuggestions) {
    if (
      (entry.always || entry.test.test(haystack)) &&
      !existingNames.has(entry.item.name.toLowerCase())
    ) {
      items.push(entry.item);
      existingNames.add(entry.item.name.toLowerCase());
    }
  }

  return items;
}

const PRIORITY_STYLE: Record<SuggestedMultiAgentIntegration['priority'], string> = {
  Essential: 'text-emerald-300 border-emerald-400/35 bg-emerald-500/10',
  Recommended: 'text-sky-300 border-sky-400/35 bg-sky-500/10',
  Optional: 'text-slate-300 border-white/15 bg-white/[0.05]',
};

export function MultiAgentSuggestedIntegrations({
  name,
  summary,
  workflowName,
  selectedIntegrations,
  onToggle,
}: MultiAgentSuggestedIntegrationsProps) {
  const suggestions = useMemo(
    () => getSuggestedMultiAgentIntegrations({ name, summary, workflowName }),
    [name, summary, workflowName]
  );

  const selectedCount = suggestions.filter((s) =>
    selectedIntegrations.includes(s.name)
  ).length;

  return (
    <div className="rounded-xl bg-[#07122a]/70 border border-white/[0.08] p-4 space-y-3.5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-white/[0.07] pb-2.5">
        <div>
          <div className="inline-flex items-center gap-2 text-xs font-semibold text-white">
            <Plug className="w-4 h-4 text-sky-300" />
            <span>Suggested Integrations</span>
          </div>
          <p className="text-[11px] text-slate-400 mt-0.5">
            Recommended integrations tailored to this multi-agent project application, with descriptions of what each adds.
          </p>
        </div>
        <span className="text-[11px] font-mono text-emerald-300 shrink-0 tabular-nums">
          {selectedCount} / {suggestions.length} selected
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
        {suggestions.map((item) => {
          const added = selectedIntegrations.includes(item.name);
          return (
            <article
              key={item.id}
              className={`rounded-xl border p-3.5 flex flex-col justify-between gap-3 transition-colors ${
                added
                  ? 'bg-emerald-500/10 border-emerald-400/40'
                  : 'bg-[#050c1d]/80 border-white/[0.08]'
              }`}
            >
              <div className="space-y-1.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="text-xs font-semibold text-white leading-snug">
                      {item.name}
                    </h3>
                    <p className="text-[10.5px] text-slate-400">
                      {item.category}
                      {item.pricing ? ` · ${item.pricing}` : ''}
                      {item.compatibility ? ` · ${item.compatibility}` : ''}
                    </p>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded border text-[10px] font-medium shrink-0 ${PRIORITY_STYLE[item.priority]}`}
                  >
                    {item.priority}
                  </span>
                </div>

                <p className="text-[11.5px] text-slate-300 leading-relaxed">
                  {item.description}
                </p>

                {item.envHint && (
                  <p className="text-[10px] font-mono text-amber-200/85">
                    Config: {item.envHint}
                  </p>
                )}
              </div>

              <button
                type="button"
                onClick={() => onToggle(item.name)}
                className={`w-full py-1.5 rounded-lg text-[11px] font-semibold border inline-flex items-center justify-center gap-1.5 transition-colors ${
                  added
                    ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-200 hover:bg-emerald-500/25'
                    : 'bg-[#07122a] border-white/15 text-slate-200 hover:border-sky-400/45 hover:text-white'
                }`}
              >
                {added ? (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    Added
                  </>
                ) : (
                  <>
                    <Plus className="w-3.5 h-3.5" />
                    Add Integration
                  </>
                )}
              </button>
            </article>
          );
        })}
      </div>

      <p className="text-[11px] text-slate-400 flex flex-wrap items-center gap-1.5 pt-1 border-t border-white/[0.06]">
        <ShieldCheck className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
        <span>
          OpenClaw Standards: {OPENCLAW_SPECIALISTS.length} specialists ·{' '}
          {AGENTIC_LOOP_STEPS[0]} → {AGENTIC_LOOP_STEPS[AGENTIC_LOOP_STEPS.length - 1]} ·
          Gate #8 Human Approval Enforced · Zero Hardcoded Secrets
        </span>
      </p>
    </div>
  );
}
