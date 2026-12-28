export type McpTransport = 'stdio' | 'http' | 'sse';

export type McpPriority = 'Essential' | 'Recommended' | 'Optional';

export interface WebAppMcpServer {
  id: string;
  key: string;
  name: string;
  category:
    | 'Docs & APIs'
    | 'Design Systems'
    | 'UI Components'
    | 'Motion & UI'
    | 'Visual QA'
    | 'Performance & SEO'
    | 'Code & CI'
    | 'Data & Auth'
    | 'Payments'
    | 'Architecture'
    | 'Web Research'
    | 'Custom';
  transport: McpTransport;
  target: string;
  args?: string[];
  priority: McpPriority;
  defaultEnabled: boolean;
  description: string;
  designImpact: string;
  tools: string[];
  envKeys: string[];
  keywords: string[];
  isCustom?: boolean;
}

export const MODERN_WEBAPP_CORE_FEATURES: string[] = [
  'Auth & Roles',
  'Search & Filters',
  'REST / JSON API',
  'Responsive Mobile UI',
  'Analytics Dashboard',
  'Dark Mode',
  'Form Validation',
  'File Exports',
];

export const MODERN_WEBAPP_ADVANCED_FEATURES: string[] = [
  'Design System & Tokens',
  'Micro-Animations (Motion)',
  'SEO & OpenGraph / JSON-LD',
  'WCAG AA Accessibility',
  'Core Web Vitals (CWV)',
  'PWA & Offline Sync',
  'Edge Caching & SSR',
  'Real-Time WebSockets',
  'AI Copilot & Streaming',
  'Command Palette (⌘K)',
  'i18n Multi-Language',
  'Passkeys & OAuth 2.0',
  'Webhooks & Background Jobs',
  'RBAC & Audit Logs',
];

export const ALL_WEBAPP_FEATURES: string[] = [
  ...MODERN_WEBAPP_CORE_FEATURES,
  ...MODERN_WEBAPP_ADVANCED_FEATURES,
];

export const MODERN_ESSENTIAL_FEATURES: string[] = [
  'Responsive Mobile UI',
  'Design System & Tokens',
  'SEO & OpenGraph / JSON-LD',
  'WCAG AA Accessibility',
  'Core Web Vitals (CWV)',
  'Dark Mode',
];

export const WEBAPP_MCP_CATALOG: WebAppMcpServer[] = [
  {
    id: 'mcp-context7',
    key: 'context7',
    name: 'Context7 Docs MCP',
    category: 'Docs & APIs',
    transport: 'stdio',
    target: '@upstash/context7-mcp',
    args: ['-y', '@upstash/context7-mcp'],
    priority: 'Essential',
    defaultEnabled: true,
    description:
      'Streams up-to-date, version-accurate official documentation for React, Next.js, Tailwind CSS, Vite, Vue, and SvelteKit directly into the build workflow.',
    designImpact: 'Prevents outdated API patterns and deprecated styling syntax.',
    tools: ['resolve-library-id', 'get-library-docs'],
    envKeys: [],
    keywords: ['react', 'next', 'vue', 'svelte', 'astro', 'tailwind', 'vite', 'docs', 'api'],
  },
  {
    id: 'mcp-figma',
    key: 'figma',
    name: 'Figma Dev Mode MCP',
    category: 'Design Systems',
    transport: 'stdio',
    target: 'figma-developer-mcp',
    args: ['-y', 'figma-developer-mcp', '--stdio'],
    priority: 'Essential',
    defaultEnabled: true,
    description:
      'Extracts frames, Auto Layout constraints, typography scales, color variables, spacing tokens, and component hierarchy directly from Figma links.',
    designImpact: 'Keeps layout proportions, tokens, and responsive grids pixel-faithful.',
    tools: ['get_file', 'get_node', 'get_design_tokens', 'get_styles'],
    envKeys: ['FIGMA_API_KEY'],
    keywords: ['figma', 'design', 'token', 'ui', 'ux', 'landing', 'portal', 'dashboard', 'brand'],
  },
  {
    id: 'mcp-shadcn',
    key: 'shadcn',
    name: 'shadcn/ui Registry MCP',
    category: 'UI Components',
    transport: 'stdio',
    target: 'shadcn-mcp',
    args: ['-y', 'shadcn@latest', 'mcp'],
    priority: 'Essential',
    defaultEnabled: true,
    description:
      'Searches and scaffolds accessible Radix + Tailwind UI primitives, forms, dialogs, data tables, command palettes, and theme variables.',
    designImpact: 'Accelerates clean, WCAG-ready interfaces with unified design tokens.',
    tools: ['list_components', 'get_component', 'search_blocks', 'add_item'],
    envKeys: [],
    keywords: [
      'component',
      'design system',
      'accessibility',
      'wcag',
      'command palette',
      'form',
      'dashboard',
      'saas',
      'dark mode',
    ],
  },
  {
    id: 'mcp-github',
    key: 'github',
    name: 'GitHub Repository MCP',
    category: 'Code & CI',
    transport: 'stdio',
    target: '@modelcontextprotocol/server-github',
    args: ['-y', '@modelcontextprotocol/server-github'],
    priority: 'Essential',
    defaultEnabled: true,
    description:
      'Automates repository creation, branch management, starter commits, pull requests, issue tracking, and GitHub Actions CI workflows.',
    designImpact: 'Links generated blueprints, .mcp.json, and Hostinger deploy pipelines cleanly.',
    tools: ['create_repository', 'push_files', 'create_pull_request', 'list_commits'],
    envKeys: ['GITHUB_TOKEN'],
    keywords: ['github', 'repo', 'ci', 'deploy', 'hostinger', 'branch', 'pr'],
  },
  {
    id: 'mcp-playwright',
    key: 'playwright',
    name: 'Playwright Visual QA MCP',
    category: 'Visual QA',
    transport: 'stdio',
    target: '@playwright/mcp',
    args: ['-y', '@playwright/mcp@latest'],
    priority: 'Recommended',
    defaultEnabled: true,
    description:
      'Drives a headless Chromium browser to inspect desktop and mobile breakpoints, capture screenshots, verify interactive flows, and detect console errors.',
    designImpact: 'Catches clipped buttons, overflow bugs, and broken responsive states early.',
    tools: ['browser_navigate', 'browser_snapshot', 'browser_take_screenshot', 'browser_resize'],
    envKeys: [],
    keywords: ['responsive', 'mobile', 'qa', 'test', 'e2e', 'accessibility', 'visual', 'browser'],
  },
  {
    id: 'mcp-lighthouse',
    key: 'lighthouse',
    name: 'Lighthouse & SEO Audit MCP',
    category: 'Performance & SEO',
    transport: 'stdio',
    target: 'lighthouse-mcp',
    args: ['-y', 'lighthouse-mcp'],
    priority: 'Recommended',
    defaultEnabled: true,
    description:
      'Audits Core Web Vitals (LCP, CLS, INP), WCAG AA contrast, OpenGraph/Twitter metadata, Schema.org JSON-LD, and PWA installability checks.',
    designImpact: 'Ensures fast loads, high search visibility, and accessible contrast ratios.',
    tools: ['run_audit', 'check_cwv', 'audit_seo', 'audit_a11y'],
    envKeys: [],
    keywords: ['seo', 'opengraph', 'json-ld', 'cwv', 'core web vitals', 'pwa', 'performance', 'ssr', 'landing'],
  },
  {
    id: 'mcp-magic-ui',
    key: 'magic-ui',
    name: '21st.dev Magic UI MCP',
    category: 'Motion & UI',
    transport: 'stdio',
    target: '@21st-dev/magic',
    args: ['-y', '@21st-dev/magic@latest'],
    priority: 'Recommended',
    defaultEnabled: false,
    description:
      'Generates modern hero sections, bento grids, pricing tables, glassmorphic navbars, and refined micro-interaction animations.',
    designImpact: 'Elevates landing pages and marketing sites with contemporary motion polish.',
    tools: ['21st_magic_component_builder', '21st_magic_component_inspiration'],
    envKeys: ['TWENTYFIRST_API_KEY'],
    keywords: ['motion', 'animation', 'landing', 'hero', 'bento', 'marketing', 'store', 'modern'],
  },
  {
    id: 'mcp-supabase',
    key: 'supabase',
    name: 'Supabase / Postgres MCP',
    category: 'Data & Auth',
    transport: 'stdio',
    target: '@supabase/mcp-server-supabase',
    args: ['-y', '@supabase/mcp-server-supabase@latest'],
    priority: 'Optional',
    defaultEnabled: false,
    description:
      'Inspects PostgreSQL schemas, drafts safe Drizzle/SQL migrations, audits Row-Level Security policies, and verifies relational queries.',
    designImpact: 'Aligns UI data models, auth roles, and audit logs with real schemas.',
    tools: ['list_tables', 'execute_sql', 'apply_migration', 'get_advisors'],
    envKeys: ['SUPABASE_ACCESS_TOKEN'],
    keywords: ['postgres', 'postgresql', 'drizzle', 'sql', 'auth', 'rbac', 'audit', 'database', 'passkey'],
  },
  {
    id: 'mcp-stripe',
    key: 'stripe',
    name: 'Stripe Billing MCP',
    category: 'Payments',
    transport: 'stdio',
    target: '@stripe/mcp',
    args: ['-y', '@stripe/mcp', '--tools=all'],
    priority: 'Optional',
    defaultEnabled: false,
    description:
      'Scaffolds Stripe Checkout sessions, subscription tiers, customer billing portals, and verified server-side webhook handlers.',
    designImpact: 'Builds production-ready pricing, checkout, and invoice UI states.',
    tools: ['create_product', 'create_price', 'create_payment_link', 'search_stripe_docs'],
    envKeys: ['STRIPE_SECRET_KEY'],
    keywords: ['stripe', 'payment', 'checkout', 'billing', 'subscription', 'ecommerce', 'e-commerce', 'store', 'webhook'],
  },
  {
    id: 'mcp-sequential',
    key: 'sequential-thinking',
    name: 'Sequential Thinking MCP',
    category: 'Architecture',
    transport: 'stdio',
    target: '@modelcontextprotocol/server-sequential-thinking',
    args: ['-y', '@modelcontextprotocol/server-sequential-thinking'],
    priority: 'Optional',
    defaultEnabled: false,
    description:
      'Structures complex multi-page state machines, real-time WebSocket flows, i18n routing, and RBAC matrices before code generation.',
    designImpact: 'Reduces architectural rework across intricate SaaS and AI apps.',
    tools: ['sequentialthinking'],
    envKeys: [],
    keywords: ['ai', 'copilot', 'streaming', 'websocket', 'real-time', 'i18n', 'architecture', 'rbac'],
  },
  {
    id: 'mcp-fetch',
    key: 'fetch',
    name: 'Fetch & OpenGraph MCP',
    category: 'Web Research',
    transport: 'stdio',
    target: '@modelcontextprotocol/server-fetch',
    args: ['-y', '@modelcontextprotocol/server-fetch'],
    priority: 'Optional',
    defaultEnabled: false,
    description:
      'Fetches public reference pages, OpenAPI schemas, sitemaps, and robots.txt files cleanly as markdown for competitive benchmarking.',
    designImpact: 'Grounds copy, navigation structure, and SEO tags in real benchmarks.',
    tools: ['fetch'],
    envKeys: [],
    keywords: ['research', 'seo', 'sitemap', 'openapi', 'reference', 'marketing', 'benchmark'],
  },
];

export const DEFAULT_ENABLED_MCP_IDS: string[] = WEBAPP_MCP_CATALOG.filter(
  (s) => s.defaultEnabled
).map((s) => s.id);

export function getRecommendedMcpIds(params: {
  name: string;
  brief: string;
  layoutStyle: string;
  frontendStack: string;
  backendStack: string;
  features: string[];
}): string[] {
  const haystack = `${params.name} ${params.brief} ${params.layoutStyle} ${params.frontendStack} ${params.backendStack} ${params.features.join(' ')}`.toLowerCase();

  const ids = new Set<string>(
    WEBAPP_MCP_CATALOG.filter((s) => s.priority === 'Essential').map((s) => s.id)
  );

  for (const server of WEBAPP_MCP_CATALOG) {
    if (server.keywords.some((kw) => haystack.includes(kw))) {
      ids.add(server.id);
    }
  }

  return Array.from(ids);
}

export function buildMcpConfigJson(
  allServers: WebAppMcpServer[],
  enabledIds: string[]
): string {
  const mcpServers: Record<string, Record<string, unknown>> = {};

  for (const server of allServers) {
    if (!enabledIds.includes(server.id)) continue;

    if (server.transport === 'stdio') {
      const entry: Record<string, unknown> = {
        command: 'npx',
        args: server.args && server.args.length > 0 ? server.args : ['-y', server.target],
      };
      if (server.envKeys.length > 0) {
        entry.env = Object.fromEntries(
          server.envKeys.map((key) => [key, `\${${key}}`])
        );
      }
      mcpServers[server.key] = entry;
    } else {
      const entry: Record<string, unknown> = {
        type: server.transport,
        url: server.target,
      };
      if (server.envKeys.length > 0) {
        entry.headers = {
          Authorization: `Bearer \${${server.envKeys[0]}}`,
        };
      }
      mcpServers[server.key] = entry;
    }
  }

  return JSON.stringify({ mcpServers }, null, 2);
}

export function collectMcpEnvKeys(
  allServers: WebAppMcpServer[],
  enabledIds: string[]
): string[] {
  const set = new Set<string>();
  for (const server of allServers) {
    if (!enabledIds.includes(server.id)) continue;
    for (const key of server.envKeys) {
      if (key.trim()) set.add(key.trim());
    }
  }
  return Array.from(set);
}
