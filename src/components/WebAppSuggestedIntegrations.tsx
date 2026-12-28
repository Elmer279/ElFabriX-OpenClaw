import React, { useMemo } from 'react';
import { Check, Plug, Plus } from 'lucide-react';

export interface SuggestedWebAppIntegration {
  id: string;
  name: string;
  category: string;
  priority: 'Essential' | 'Recommended' | 'Optional';
  reason: string;
  envHint?: string;
}

interface WebAppSuggestedIntegrationsProps {
  name: string;
  brief: string;
  layoutStyle: string;
  frontendStack: string;
  backendStack: string;
  features: string[];
  selectedIds: string[];
  onToggle: (id: string) => void;
}

export function getSuggestedWebAppIntegrations(params: {
  name: string;
  brief: string;
  layoutStyle: string;
  frontendStack: string;
  backendStack: string;
  features: string[];
}): SuggestedWebAppIntegration[] {
  const haystack = `${params.name} ${params.brief} ${params.layoutStyle} ${params.frontendStack} ${params.backendStack} ${params.features.join(' ')}`.toLowerCase();

  const items: SuggestedWebAppIntegration[] = [
    {
      id: 'github-hostinger',
      name: 'GitHub + Hostinger Auto-Deploy',
      category: 'Deployment',
      priority: 'Essential',
      reason: 'Commits starter code automatically to a new GitHub repo and deploys directly to Hostinger.',
      envHint: 'GITHUB_TOKEN · HOSTINGER_API_TOKEN',
    },
    {
      id: 'cloudflare-ssl',
      name: 'Cloudflare DNS, CDN & SSL',
      category: 'Performance',
      priority: 'Recommended',
      reason: 'Fast edge caching, DDoS protection, and HTTPS for *.brightsolutions.website domains.',
    },
  ];

  if (
    params.features.includes('Auth & Roles') ||
    /(auth|login|account|user|role|portal|admin|member)/.test(haystack)
  ) {
    items.push({
      id: 'clerk-auth',
      name: 'Firebase Auth / Clerk',
      category: 'Authentication',
      priority: 'Essential',
      reason: 'Handles secure sign-in, session management, and role-based access control.',
      envHint: 'Server-verified tokens',
    });
  }

  if (params.backendStack.includes('PostgreSQL')) {
    items.push({
      id: 'postgres-drizzle',
      name: 'PostgreSQL + Drizzle ORM',
      category: 'Database',
      priority: 'Essential',
      reason: 'Type-safe relational schema migrations and parameterized queries for structured data.',
      envHint: 'DATABASE_URL',
    });
  } else if (params.backendStack.includes('Firebase')) {
    items.push({
      id: 'firebase-firestore',
      name: 'Firebase Firestore',
      category: 'Database',
      priority: 'Essential',
      reason: 'Real-time cloud persistence with security rules scoped per authenticated user.',
    });
  } else if (params.backendStack.includes('SQLite')) {
    items.push({
      id: 'sqlite-backup',
      name: 'SQLite + Scheduled Backup',
      category: 'Database',
      priority: 'Recommended',
      reason: 'Zero-dependency embedded storage paired with automated snapshot backups.',
    });
  }

  if (
    params.layoutStyle === 'E-Commerce Store' ||
    /(pay|payment|checkout|stripe|billing|subscription|invoice|shop|store|order)/.test(haystack)
  ) {
    items.push({
      id: 'stripe-payments',
      name: 'Stripe Checkout & Webhooks',
      category: 'Payments',
      priority: 'Essential',
      reason: 'Processes one-time orders or subscriptions safely through server-side webhooks.',
      envHint: 'STRIPE_SECRET_KEY',
    });
  }

  if (
    /(email|notify|notification|alert|invite|newsletter|welcome|reset|contact|lead)/.test(
      haystack
    ) ||
    params.layoutStyle === 'Client Portal' ||
    params.layoutStyle === 'Marketing Landing'
  ) {
    items.push({
      id: 'resend-email',
      name: 'Resend Transactional Email',
      category: 'Messaging',
      priority: 'Recommended',
      reason: 'Delivers welcome emails, password resets, form alerts, and client updates.',
      envHint: 'RESEND_API_KEY',
    });
  }

  if (
    params.features.includes('Analytics Dashboard') ||
    params.layoutStyle === 'Marketing Landing' ||
    params.layoutStyle === 'SaaS Dashboard'
  ) {
    items.push({
      id: 'plausible-analytics',
      name: 'Plausible / Privacy Analytics',
      category: 'Analytics',
      priority: 'Recommended',
      reason: 'Lightweight page-view and conversion tracking without intrusive cookie banners.',
    });
  }

  if (params.features.includes('Search & Filters')) {
    items.push({
      id: 'meilisearch',
      name: 'Meilisearch / Full-Text Search',
      category: 'Search',
      priority: 'Optional',
      reason: 'Fast typo-tolerant search and faceted filtering across large datasets.',
    });
  }

  if (
    params.features.includes('File Exports') ||
    /(upload|file|image|media|asset|pdf|document|storage)/.test(haystack)
  ) {
    items.push({
      id: 'r2-storage',
      name: 'Cloudflare R2 / S3 Storage',
      category: 'Storage',
      priority: 'Recommended',
      reason: 'Scalable object storage for user uploads, media assets, and exported reports.',
    });
  }

  items.push({
    id: 'sentry-monitoring',
    name: 'Sentry Error Monitoring',
    category: 'Observability',
    priority: 'Optional',
    reason: 'Captures runtime errors and performance regressions after deployment.',
    envHint: 'SENTRY_DSN',
  });

  return items;
}

const PRIORITY_STYLE: Record<SuggestedWebAppIntegration['priority'], string> = {
  Essential: 'text-emerald-300 border-emerald-400/35 bg-emerald-500/10',
  Recommended: 'text-sky-300 border-sky-400/35 bg-sky-500/10',
  Optional: 'text-slate-300 border-white/15 bg-white/[0.05]',
};

export function WebAppSuggestedIntegrations({
  name,
  brief,
  layoutStyle,
  frontendStack,
  backendStack,
  features,
  selectedIds,
  onToggle,
}: WebAppSuggestedIntegrationsProps) {
  const suggestions = useMemo(
    () =>
      getSuggestedWebAppIntegrations({
        name,
        brief,
        layoutStyle,
        frontendStack,
        backendStack,
        features,
      }),
    [name, brief, layoutStyle, frontendStack, backendStack, features]
  );

  const selectedCount = suggestions.filter((s) => selectedIds.includes(s.id)).length;

  return (
    <section className="panel-surface rounded-2xl p-5 sm:p-6 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-white/[0.07] pb-3">
        <div>
          <h2 className="text-sm font-semibold text-white flex items-center gap-2">
            <Plug className="w-4 h-4 text-sky-300" />
            Suggested Integrations
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Tailored recommendations based on your WebApp brief, stack, layout style, and selected capabilities.
          </p>
        </div>
        <span className="text-xs font-mono text-emerald-300 shrink-0 tabular-nums">
          {selectedCount} / {suggestions.length} selected
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
        {suggestions.map((item) => {
          const added = selectedIds.includes(item.id);
          return (
            <div
              key={item.id}
              className={`rounded-xl border p-4 flex flex-col justify-between gap-3 transition-colors ${
                added
                  ? 'bg-sky-500/10 border-sky-400/40'
                  : 'bg-[#07122a]/75 border-white/[0.08]'
              }`}
            >
              <div className="space-y-1.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-white truncate">{item.name}</p>
                    <p className="text-[11px] text-slate-400">{item.category}</p>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded border text-[10px] font-medium shrink-0 ${PRIORITY_STYLE[item.priority]}`}
                  >
                    {item.priority}
                  </span>
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">{item.reason}</p>
                {item.envHint && (
                  <p className="text-[10.5px] font-mono text-amber-200/85">
                    Config: {item.envHint}
                  </p>
                )}
              </div>

              <button
                type="button"
                onClick={() => onToggle(item.id)}
                className={`w-full py-1.5 rounded-lg text-xs font-semibold border inline-flex items-center justify-center gap-1.5 transition-colors ${
                  added
                    ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-200 hover:bg-emerald-500/25'
                    : 'bg-[#050c1d] border-white/15 text-slate-200 hover:border-sky-400/45 hover:text-white'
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
            </div>
          );
        })}
      </div>
    </section>
  );
}
