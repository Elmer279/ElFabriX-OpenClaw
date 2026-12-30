import React, { useMemo, useState } from 'react';
import { Check, Copy, Play, Search, Terminal } from 'lucide-react';

type HttpMethod = 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';

interface EndpointSpec {
  id: string;
  group: string;
  method: HttpMethod;
  path: string;
  description: string;
  sampleBody?: string;
}

const ENDPOINTS: EndpointSpec[] = [
  // System
  {
    id: 'health',
    group: 'System',
    method: 'GET',
    path: '/api/health',
    description: 'Check API availability and live fleet resource counts.',
  },
  {
    id: 'overview',
    group: 'System',
    method: 'GET',
    path: '/api/overview',
    description: 'Retrieve aggregated dashboard KPIs and workspace summary.',
  },
  {
    id: 'state',
    group: 'System',
    method: 'GET',
    path: '/api/state',
    description: 'Read synchronized fleet state including agents, applications, tasks, workflows, routes, and tools.',
  },
  // Agents
  {
    id: 'agents-list',
    group: 'Agents',
    method: 'GET',
    path: '/api/agents',
    description: 'List all registered agents. Supports ?role=, ?status=, and ?q= filters.',
  },
  {
    id: 'agents-create',
    group: 'Agents',
    method: 'POST',
    path: '/api/agents',
    description: 'Deploy a new autonomous agent into the registry.',
    sampleBody: JSON.stringify(
      {
        name: 'Nova',
        role: 'Research',
        provider: 'Google',
        model: 'gemini-helium',
        concurrency: 6,
        owner: 'ElFabriX',
      },
      null,
      2
    ),
  },
  {
    id: 'agents-patch',
    group: 'Agents',
    method: 'PATCH',
    path: '/api/agents/ag-atlas',
    description: 'Update status, concurrency, model, or system instructions for an agent.',
    sampleBody: JSON.stringify({ status: 'Active', temperature: 0.2 }, null, 2),
  },
  {
    id: 'agents-test',
    group: 'Agents',
    method: 'POST',
    path: '/api/agents/ag-atlas/test',
    description: 'Trigger a diagnostic verification run on the target agent.',
    sampleBody: JSON.stringify({}, null, 2),
  },
  // Tasks
  {
    id: 'tasks-list',
    group: 'Tasks',
    method: 'GET',
    path: '/api/tasks',
    description: 'List queued, running, retrying, completed, and failed tasks.',
  },
  {
    id: 'tasks-create',
    group: 'Tasks',
    method: 'POST',
    path: '/api/tasks',
    description: 'Queue a new task delegated to an assigned agent and workflow.',
    sampleBody: JSON.stringify(
      {
        title: 'Run Store Review & Privacy audit',
        agentName: 'Cinder',
        workflowName: 'Mobile App Build & Store Release',
        priority: 'High',
      },
      null,
      2
    ),
  },
  {
    id: 'tasks-patch',
    group: 'Tasks',
    method: 'PATCH',
    path: '/api/tasks/tsk-4823',
    description: 'Update task status (Queued, Running, Retrying, Completed, Failed).',
    sampleBody: JSON.stringify({ status: 'Running' }, null, 2),
  },
  {
    id: 'tasks-delete',
    group: 'Tasks',
    method: 'DELETE',
    path: '/api/tasks/tsk-4813',
    description: 'Remove a task from the live queue.',
  },
  // Applications
  {
    id: 'apps-list',
    group: 'Applications',
    method: 'GET',
    path: '/api/applications',
    description: 'List Multi-Agent, Single-Agent, and Mobile App Project Applications.',
  },
  {
    id: 'apps-create',
    group: 'Applications',
    method: 'POST',
    path: '/api/applications',
    description: 'Create a new project application across single, multi, or mobile studios.',
    sampleBody: JSON.stringify(
      {
        name: 'FieldPulse Mobile',
        owner: 'Mobile Team',
        status: 'Planning',
        applicationType: 'mobile',
        budgetUsd: 1500,
        workflowId: 'wf-mobile-release',
        assignedAgentIds: ['ag-atlas', 'ag-kestrel'],
      },
      null,
      2
    ),
  },
  {
    id: 'apps-launch',
    group: 'Applications',
    method: 'POST',
    path: '/api/applications/app-codepilot/launch',
    description: 'Trigger an execution run for a project application.',
    sampleBody: JSON.stringify({}, null, 2),
  },
  // Discovery Scouts
  {
    id: 'scout-single',
    group: 'Discovery Scouts',
    method: 'POST',
    path: '/api/single-agent/scout-agents',
    description: 'Live web discovery scout that synthesizes unique or hybrid single-agent projects for H. Application.',
    sampleBody: JSON.stringify(
      {
        focus: 'autonomous QA and release automation',
        mode: 'mixed',
        maxResults: 3,
      },
      null,
      2
    ),
  },
  {
    id: 'scout-multi',
    group: 'Discovery Scouts',
    method: 'POST',
    path: '/api/multi-agent/scout-projects',
    description: 'Live web discovery scout for multi-agent project ideas.',
    sampleBody: JSON.stringify(
      {
        focus: 'multi-agent engineering workflows',
        maxResults: 3,
      },
      null,
      2
    ),
  },
  {
    id: 'suggest-integrations',
    group: 'Discovery Scouts',
    method: 'POST',
    path: '/api/input/suggest-integrations',
    description: 'Recommend compatible integrations from a project brief.',
    sampleBody: JSON.stringify(
      {
        brief: 'Build a support triage agent synced with Slack and GitHub.',
      },
      null,
      2
    ),
  },
  // Single & Multi-Agent Studios
  {
    id: 'single-enhance',
    group: 'Studios',
    method: 'POST',
    path: '/api/single-agent/enhance-brief',
    description: 'Enhance a single-agent brief with goals, guardrails, and AC checks.',
    sampleBody: JSON.stringify(
      {
        rawInput: 'Build an autonomous PR reviewer agent with strict secret checks.',
      },
      null,
      2
    ),
  },
  {
    id: 'multi-blueprint',
    group: 'Studios',
    method: 'POST',
    path: '/api/multi-agent/generate-blueprint',
    description: 'Generate a synchronized multi-agent architecture blueprint.',
    sampleBody: JSON.stringify(
      {
        rawInput: 'Coordinate research, coding, QA, and release agents for SaaS delivery.',
      },
      null,
      2
    ),
  },
  // App Project Studio (Mobile)
  {
    id: 'mobile-enhance',
    group: 'App Project Studio',
    method: 'POST',
    path: '/api/mobile/enhance-brief',
    description: 'Analyze and enhance Android & Apple mobile briefs into policy checks, SDK mappings, and AC1–AC8 assertions.',
    sampleBody: JSON.stringify(
      {
        rawInput: 'Build a cross-platform mobile app with offline SQLite, passkeys, and push alerts.',
        config: {
          appName: 'FieldPulse Mobile',
          bundleId: 'com.elfabrix.fieldpulse',
          platformTarget: 'Android & Apple (Cross-Platform)',
          techStack: 'React Native (Expo)',
        },
      },
      null,
      2
    ),
  },
  {
    id: 'mobile-review-agent',
    group: 'App Project Studio',
    method: 'POST',
    path: '/api/mobile/review-agent',
    description: 'Run the Store Review & Compliance Agent in privacy, aso, or risk triage mode.',
    sampleBody: JSON.stringify(
      {
        mode: 'privacy',
        appDomain: 'app.elfabrix.io',
        config: {
          appName: 'FieldPulse Mobile',
          bundleId: 'com.elfabrix.fieldpulse',
        },
        enabledIntegrations: [],
        gates: [],
        acs: [],
      },
      null,
      2
    ),
  },
  {
    id: 'mobile-deploy-agent',
    group: 'App Project Studio',
    method: 'POST',
    path: '/api/mobile/deploy-agent/message',
    description: 'Send commands or release questions to the Store Deploy Messaging Agent.',
    sampleBody: JSON.stringify(
      {
        message: 'What must pass before Gate #6 production release?',
        history: [],
        context: { appName: 'FieldPulse Mobile', bundleId: 'com.elfabrix.fieldpulse' },
      },
      null,
      2
    ),
  },
  // Workflows
  {
    id: 'workflows-list',
    group: 'Workflows',
    method: 'GET',
    path: '/api/workflows',
    description: 'Inspect configured fleet, discovery scout, mobile release, and sync pipelines.',
  },
  {
    id: 'workflows-run',
    group: 'Workflows',
    method: 'POST',
    path: '/api/workflows/wf-mobile-release/run',
    description: 'Execute a synchronized workflow pipeline immediately.',
    sampleBody: JSON.stringify({}, null, 2),
  },
  // Routing & Tools
  {
    id: 'routes-list',
    group: 'Routing & Tools',
    method: 'GET',
    path: '/api/routes',
    description: 'Fetch workload-to-model routing policies and fallback settings.',
  },
  {
    id: 'routes-patch',
    group: 'Routing & Tools',
    method: 'PATCH',
    path: '/api/routes/rt-1',
    description: 'Update primary model or auto-fallback policy for a workload route.',
    sampleBody: JSON.stringify({ autoFallback: true }, null, 2),
  },
  {
    id: 'tools-list',
    group: 'Routing & Tools',
    method: 'GET',
    path: '/api/tools',
    description: 'Fetch role-scoped MCP, scout, mobile CI, compliance, and Workspace tool permissions.',
  },
  {
    id: 'tools-patch',
    group: 'Routing & Tools',
    method: 'PATCH',
    path: '/api/tools/tl-store-review',
    description: 'Toggle a role permission on a connector.',
    sampleBody: JSON.stringify({ role: 'Security', enabled: true }, null, 2),
  },
  // Provider Discovery
  {
    id: 'discovery-status',
    group: 'Provider Discovery',
    method: 'GET',
    path: '/api/provider-discovery/status',
    description: 'Read current free/local LLM provider discovery status.',
  },
  {
    id: 'discovery-refresh',
    group: 'Provider Discovery',
    method: 'POST',
    path: '/api/provider-discovery/refresh',
    description: 'Trigger a fresh scan of configured LLM provider endpoints.',
    sampleBody: JSON.stringify({}, null, 2),
  },
  // Logs & Settings
  {
    id: 'activity-list',
    group: 'Logs & Settings',
    method: 'GET',
    path: '/api/activity',
    description: 'Retrieve chronological audit trail events.',
  },
  {
    id: 'notifications-read-all',
    group: 'Logs & Settings',
    method: 'PATCH',
    path: '/api/notifications/read-all',
    description: 'Mark all workspace notifications as read.',
    sampleBody: JSON.stringify({}, null, 2),
  },
  {
    id: 'settings-get',
    group: 'Logs & Settings',
    method: 'GET',
    path: '/api/settings',
    description: 'Read current ElFabriX AI Automation & Development workspace configuration.',
  },
  {
    id: 'secrets-status',
    group: 'Logs & Settings',
    method: 'GET',
    path: '/api/secrets/status',
    description: 'Check boolean configuration status of all server environment secrets (never exposes secret values).',
  },
  {
    id: 'reset-state',
    group: 'Logs & Settings',
    method: 'POST',
    path: '/api/reset',
    description: 'Reset server workspace state back to default seed data.',
    sampleBody: JSON.stringify({}, null, 2),
  },
  // API Integrations
  {
    id: 'api-int-list',
    group: 'API Integrations',
    method: 'GET',
    path: '/api/api-integrations',
    description: 'List all registered API integrations with live secret and health status.',
  },
  {
    id: 'api-int-create',
    group: 'API Integrations',
    method: 'POST',
    path: '/api/api-integrations',
    description: 'Register a new API integration and optionally run an initial HTTPS health check.',
    sampleBody: JSON.stringify(
      {
        name: 'Perplexity API',
        category: 'Search & LLM',
        endpointUrl: 'https://api.perplexity.ai/chat/completions',
        envVarName: 'PERPLEXITY_API_KEY',
        authScheme: 'bearer',
        assignedAgentIds: ['ag-atlas'],
      },
      null,
      2
    ),
  },
  {
    id: 'api-int-resolve',
    group: 'API Integrations',
    method: 'POST',
    path: '/api/api-integrations/resolve-url',
    description: 'Look up the official HTTPS endpoint URL and auth metadata for a named API.',
    sampleBody: JSON.stringify({ name: 'Tavily Search API' }, null, 2),
  },
  {
    id: 'api-int-check-all',
    group: 'API Integrations',
    method: 'POST',
    path: '/api/api-integrations/check-all',
    description: 'Run live health checks across all registered API integrations.',
    sampleBody: JSON.stringify({}, null, 2),
  },
  {
    id: 'api-int-patch',
    group: 'API Integrations',
    method: 'PATCH',
    path: '/api/api-integrations/api-gemini',
    description: 'Update name, category, endpointUrl, authScheme, envVarName, or assignedAgentIds for an integration.',
    sampleBody: JSON.stringify({ autoCheck: true }, null, 2),
  },
  // Free LLM Discovery
  {
    id: 'free-llm-list',
    group: 'Free LLM Agent',
    method: 'GET',
    path: '/api/free-llm-agent',
    description: 'Read discovered free/open-tier LLM APIs and web sources.',
  },
  {
    id: 'free-llm-scan',
    group: 'Free LLM Agent',
    method: 'POST',
    path: '/api/free-llm-agent/scan',
    description: 'Run a live discovery scan for free-tier LLM APIs.',
    sampleBody: JSON.stringify({ focus: 'fast coding models', autoRegister: false }, null, 2),
  },
  {
    id: 'free-llm-register-all',
    group: 'Free LLM Agent',
    method: 'POST',
    path: '/api/free-llm-agent/register-all',
    description: 'Register all discovered free LLM APIs into API Integrations.',
    sampleBody: JSON.stringify({ assignedAgentIds: ['ag-atlas'] }, null, 2),
  },
  // WebApps & MCP
  {
    id: 'webapp-status',
    group: 'WebApps & MCP',
    method: 'GET',
    path: '/api/webapps/integrations/status',
    description: 'Check server-side GitHub and Hostinger deployment configuration.',
  },
  {
    id: 'webapp-hostinger-sites',
    group: 'WebApps & MCP',
    method: 'GET',
    path: '/api/webapps/hostinger/websites',
    description: 'List configured Hostinger websites when HOSTINGER_API_TOKEN is set.',
  },
  {
    id: 'webapp-design',
    group: 'WebApps & MCP',
    method: 'POST',
    path: '/api/webapps/design',
    description: 'Generate a full-stack web app design blueprint.',
    sampleBody: JSON.stringify(
      { prompt: 'Client booking portal with calendar reminders and payment links.' },
      null,
      2
    ),
  },
  {
    id: 'webapp-mcp-probe',
    group: 'WebApps & MCP',
    method: 'POST',
    path: '/api/webapps/mcp/probe',
    description: 'Probe a public HTTPS MCP endpoint URL for reachability and tool discovery.',
    sampleBody: JSON.stringify({ url: 'https://example.com/mcp' }, null, 2),
  },
  // ElFabriX & Laptop Manager
  {
    id: 'laptop-status',
    group: 'Laptop & Telegram',
    method: 'GET',
    path: '/api/laptop-manager/status',
    description: 'Read live Telegram, Gemini, pairing, allowlist, and repair queue status.',
  },
  {
    id: 'laptop-repairs-list',
    group: 'Laptop & Telegram',
    method: 'GET',
    path: '/api/laptop-manager/repairs',
    description: 'List queued allowlisted repair and approval tickets.',
  },
  {
    id: 'laptop-repairs-create',
    group: 'Laptop & Telegram',
    method: 'POST',
    path: '/api/laptop-manager/repairs',
    description: 'Queue a new allowlisted diagnostic or repair ticket.',
    sampleBody: JSON.stringify(
      { actionId: 'sys_health_snapshot', rootCause: 'Scheduled verification check' },
      null,
      2
    ),
  },
  {
    id: 'laptop-logs',
    group: 'Laptop & Telegram',
    method: 'GET',
    path: '/api/laptop-manager/logs',
    description: 'Read Laptop Manager & Telegram audit logs. Supports ?kind= filter.',
  },
  {
    id: 'laptop-schedules',
    group: 'Laptop & Telegram',
    method: 'GET',
    path: '/api/laptop-manager/schedules',
    description: 'Read automated laptop maintenance schedules.',
  },
  {
    id: 'telegram-send',
    group: 'Laptop & Telegram',
    method: 'POST',
    path: '/api/laptop-manager/telegram/send',
    description: 'Deliver an outbound alert through the server-side Telegram Bot API bridge.',
    sampleBody: JSON.stringify(
      { title: 'API Explorer Check', message: 'Test notification from ElFabriX API Explorer.' },
      null,
      2
    ),
  },
  // Personal Accounts
  {
    id: 'personal-accounts-check',
    group: 'Personal Accounts',
    method: 'POST',
    path: '/api/personal-accounts/check-url',
    description: 'Verify whether an account URL or matching integration secret is reachable.',
    sampleBody: JSON.stringify({ name: 'GitHub', url: 'https://github.com' }, null, 2),
  },
];

const METHOD_STYLE: Record<HttpMethod, string> = {
  GET: 'bg-sky-500/20 text-sky-300 border-sky-400/35',
  POST: 'bg-emerald-500/20 text-emerald-300 border-emerald-400/35',
  PATCH: 'bg-amber-500/20 text-amber-300 border-amber-400/35',
  PUT: 'bg-violet-500/20 text-violet-300 border-violet-400/35',
  DELETE: 'bg-rose-500/20 text-rose-300 border-rose-400/35',
};

export function ApiExplorerView({
  onMutationSuccess,
}: {
  onMutationSuccess: () => Promise<void>;
}) {
  const [selectedId, setSelectedId] = useState<string>(ENDPOINTS[0].id);
  const [customPath, setCustomPath] = useState<string>(ENDPOINTS[0].path);
  const [bodyDraft, setBodyDraft] = useState<string>('');
  const [search, setSearch] = useState('');
  const [groupFilter, setGroupFilter] = useState('All');
  const [loading, setLoading] = useState(false);
  const [responseText, setResponseText] = useState<string>('');
  const [statusInfo, setStatusInfo] = useState<{ code: number; ms: number } | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const allGroups = useMemo(() => {
    const set = new Set<string>(['All']);
    ENDPOINTS.forEach((ep) => set.add(ep.group));
    return Array.from(set);
  }, []);

  const filteredEndpoints = useMemo(() => {
    const q = search.trim().toLowerCase();
    return ENDPOINTS.filter((ep) => {
      if (groupFilter !== 'All' && ep.group !== groupFilter) return false;
      if (
        q &&
        !ep.path.toLowerCase().includes(q) &&
        !ep.description.toLowerCase().includes(q) &&
        !ep.group.toLowerCase().includes(q) &&
        !ep.method.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [search, groupFilter]);

  const selected = useMemo(
    () => ENDPOINTS.find((e) => e.id === selectedId) ?? ENDPOINTS[0],
    [selectedId]
  );

  const baseUrl = typeof window !== 'undefined' ? window.location.origin : '';

  const selectEndpoint = (ep: EndpointSpec) => {
    setSelectedId(ep.id);
    setCustomPath(ep.path);
    setBodyDraft(ep.sampleBody ?? '');
    setResponseText('');
    setStatusInfo(null);
  };

  const curlSnippet = useMemo(() => {
    const fullUrl = `${baseUrl}${customPath}`;
    if (selected.method === 'GET' || selected.method === 'DELETE') {
      return `curl -X ${selected.method} "${fullUrl}"`;
    }
    const cleanBody = (bodyDraft || '{}').replace(/\s+/g, ' ').trim();
    return `curl -X ${selected.method} "${fullUrl}" \\\n  -H "Content-Type: application/json" \\\n  -d '${cleanBody}'`;
  }, [baseUrl, customPath, selected.method, bodyDraft]);

  const copyText = (key: string, text: string) => {
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey(null), 1800);
  };

  const sendRequest = async () => {
    setLoading(true);
    const start = performance.now();
    try {
      const options: RequestInit = { method: selected.method };
      if (selected.method !== 'GET' && selected.method !== 'DELETE') {
        options.headers = { 'Content-Type': 'application/json' };
        options.body = bodyDraft.trim() ? bodyDraft : '{}';
      }
      const res = await fetch(customPath, options);
      const elapsed = Math.round(performance.now() - start);
      const text = await res.text();
      setStatusInfo({ code: res.status, ms: elapsed });
      try {
        setResponseText(JSON.stringify(JSON.parse(text), null, 2));
      } catch {
        setResponseText(text);
      }
      if (res.ok && selected.method !== 'GET') {
        await onMutationSuccess();
      }
    } catch (err) {
      setStatusInfo({ code: 0, ms: Math.round(performance.now() - start) });
      setResponseText(err instanceof Error ? err.message : 'Request failed');
    } finally {
      setLoading(false);
    }
  };

  const groups = useMemo(() => {
    const map = new Map<string, EndpointSpec[]>();
    filteredEndpoints.forEach((ep) => {
      const list = map.get(ep.group) ?? [];
      list.push(ep);
      map.set(ep.group, list);
    });
    return Array.from(map.entries());
  }, [filteredEndpoints]);

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight text-white">API</h1>
            <span className="px-2 py-0.5 rounded-md bg-sky-500/18 border border-sky-400/35 text-[11px] font-mono text-sky-200 tabular-nums">
              {ENDPOINTS.length} Live Endpoints
            </span>
          </div>
          <p className="text-xs sm:text-sm text-slate-400 mt-0.5">
            Synchronized REST catalog covering Fleet, Workflows, Tasks, Discovery Scouts, Mobile Studio, Review Agent, Routing, and Tools.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <code className="px-3 py-1.5 rounded-lg bg-[#0b1735] border border-white/15 text-xs font-mono text-sky-300 truncate max-w-[300px]">
            {baseUrl}/api
          </code>
          <button
            type="button"
            onClick={() => copyText('base', `${baseUrl}/api`)}
            className="px-3 py-1.5 rounded-lg text-xs font-medium bg-[#0e1f44] border border-white/15 text-slate-200 hover:bg-white/10 inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            {copiedKey === 'base' ? <Check className="w-3.5 h-3.5 text-emerald-300" /> : <Copy className="w-3.5 h-3.5" />}
            {copiedKey === 'base' ? 'Copied' : 'Copy Base URL'}
          </button>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="panel-surface rounded-2xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search endpoints, methods, or groups..."
            className="w-full h-9 pl-9 pr-3 rounded-lg bg-[#07122a] border border-white/15 text-xs text-white placeholder:text-slate-400 focus:outline-none focus:border-sky-400"
          />
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {allGroups.map((g) => (
            <button
              key={g}
              type="button"
              onClick={() => setGroupFilter(g)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border transition-colors whitespace-nowrap ${
                groupFilter === g
                  ? 'bg-sky-500/25 border-sky-400/45 text-white'
                  : 'bg-[#07122a] border-white/10 text-slate-400 hover:text-slate-100'
              }`}
            >
              {g}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        {/* Left Endpoint Catalog */}
        <div className="xl:col-span-5 panel-surface rounded-2xl p-4 space-y-4 max-h-[680px] overflow-y-auto">
          {groups.map(([group, items]) => (
            <div key={group}>
              <p className="px-2 mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                {group}
              </p>
              <div className="space-y-1">
                {items.map((ep) => {
                  const isActive = ep.id === selected.id;
                  return (
                    <button
                      key={ep.id}
                      type="button"
                      onClick={() => selectEndpoint(ep)}
                      className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-left border transition-colors ${
                        isActive
                          ? 'bg-sky-500/16 border-sky-400/40 text-white'
                          : 'bg-transparent border-transparent hover:bg-white/[0.04] text-slate-300'
                      }`}
                    >
                      <span
                        className={`text-[10px] font-mono font-semibold px-1.5 py-0.5 rounded border shrink-0 w-[52px] text-center ${METHOD_STYLE[ep.method]}`}
                      >
                        {ep.method}
                      </span>
                      <span className="font-mono text-xs truncate">{ep.path}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
          {groups.length === 0 && (
            <p className="text-center text-xs text-slate-400 py-8">
              No endpoints match your search filter.
            </p>
          )}
        </div>

        {/* Right Interactive Tester */}
        <div className="xl:col-span-7 space-y-4">
          <section className="panel-surface rounded-2xl p-5 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <span
                    className={`text-[11px] font-mono font-semibold px-2 py-0.5 rounded border ${METHOD_STYLE[selected.method]}`}
                  >
                    {selected.method}
                  </span>
                  <h2 className="text-sm font-mono font-semibold text-white">{selected.path}</h2>
                </div>
                <p className="text-xs text-slate-400 mt-1.5">{selected.description}</p>
              </div>
              <button
                type="button"
                disabled={loading}
                onClick={sendRequest}
                className="px-4 py-2 rounded-lg text-xs font-semibold bg-gradient-to-r from-blue-600 to-sky-500 text-white hover:brightness-110 disabled:opacity-60 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <Play className="w-3.5 h-3.5" />
                {loading ? 'Sending...' : 'Send Request'}
              </button>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-400 mb-1">
                Request Path
              </label>
              <input
                type="text"
                value={customPath}
                onChange={(e) => setCustomPath(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[#07122a] border border-white/15 font-mono text-xs text-white focus:outline-none focus:border-sky-400"
              />
            </div>

            {selected.method !== 'GET' && selected.method !== 'DELETE' && (
              <div>
                <label className="block text-[11px] font-medium text-slate-400 mb-1">
                  JSON Body
                </label>
                <textarea
                  rows={6}
                  value={bodyDraft}
                  onChange={(e) => setBodyDraft(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-lg bg-[#07122a] border border-white/15 font-mono text-xs text-sky-100 focus:outline-none focus:border-sky-400"
                />
              </div>
            )}

            <div>
              <div className="flex items-center justify-between mb-1">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-400">
                  <Terminal className="w-3.5 h-3.5 text-sky-300" />
                  cURL Example
                </span>
                <button
                  type="button"
                  onClick={() => copyText('curl', curlSnippet)}
                  className="text-[11px] font-medium text-sky-300 hover:text-sky-200 inline-flex items-center gap-1"
                >
                  {copiedKey === 'curl' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                  {copiedKey === 'curl' ? 'Copied' : 'Copy'}
                </button>
              </div>
              <pre className="p-3 rounded-lg bg-[#07122a] border border-white/10 font-mono text-[11.5px] text-slate-200 overflow-x-auto leading-relaxed">
                {curlSnippet}
              </pre>
            </div>
          </section>

          <section className="panel-surface rounded-2xl p-5 space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-white">Response</h3>
              {statusInfo && (
                <div className="flex items-center gap-3 text-[11px] font-mono tabular-nums">
                  <span
                    className={
                      statusInfo.code >= 200 && statusInfo.code < 300
                        ? 'text-emerald-300 font-semibold'
                        : 'text-rose-300 font-semibold'
                    }
                  >
                    HTTP {statusInfo.code || 'ERR'}
                  </span>
                  <span className="text-slate-400">{statusInfo.ms} ms</span>
                </div>
              )}
            </div>
            <pre className="p-3.5 rounded-xl bg-[#07122a] border border-white/10 font-mono text-[11.5px] text-slate-200 overflow-auto max-h-[340px] leading-relaxed">
              {responseText || 'Click "Send Request" to inspect live JSON output from the API server.'}
            </pre>
          </section>
        </div>
      </div>
    </div>
  );
}
