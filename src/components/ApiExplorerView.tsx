import React, { useMemo, useState } from 'react';
import { Check, Copy, Play, Terminal } from 'lucide-react';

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
    description: 'Retrieve aggregated dashboard KPIs, spend, and workspace summary.',
  },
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
    description: 'Deploy a new autonomous agent into the OpenClaw registry.',
    sampleBody: JSON.stringify(
      {
        name: 'Nova',
        role: 'Research',
        provider: 'Google',
        model: 'Gemini 2.5 Pro',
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
    description: 'Queue a new task delegated to an assigned agent.',
    sampleBody: JSON.stringify(
      {
        title: 'Summarize API response telemetry',
        agentName: 'Vesper',
        workflowName: 'Executive Brief Chain',
        priority: 'Normal',
      },
      null,
      2
    ),
  },
  {
    id: 'apps-list',
    group: 'Applications',
    method: 'GET',
    path: '/api/applications',
    description: 'List all Multi-Agent Project Applications and their delivery progress.',
  },
  {
    id: 'apps-create',
    group: 'Applications',
    method: 'POST',
    path: '/api/applications',
    description: 'Create a new Multi-Agent Project Application staffed by OpenClaw agents.',
    sampleBody: JSON.stringify(
      {
        name: 'SupportDesk Copilot',
        owner: 'ElFabriX',
        status: 'Planning',
        budgetUsd: 1200,
        workflowId: 'wf-incident',
        assignedAgentIds: ['ag-atlas', 'ag-lumen'],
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
  {
    id: 'workflows-list',
    group: 'Workflows',
    method: 'GET',
    path: '/api/workflows',
    description: 'Inspect configured multi-agent pipelines and step states.',
  },
  {
    id: 'workflows-run',
    group: 'Workflows',
    method: 'POST',
    path: '/api/workflows/wf-pr-review/run',
    description: 'Execute a multi-agent workflow pipeline immediately.',
    sampleBody: JSON.stringify({}, null, 2),
  },
  {
    id: 'routes-list',
    group: 'Routing & Tools',
    method: 'GET',
    path: '/api/routes',
    description: 'Fetch workload-to-model routing policies and fallback settings.',
  },
  {
    id: 'tools-list',
    group: 'Routing & Tools',
    method: 'GET',
    path: '/api/tools',
    description: 'Fetch role-scoped MCP tool permissions across the fleet.',
  },
  {
    id: 'activity-list',
    group: 'Logs & Settings',
    method: 'GET',
    path: '/api/activity',
    description: 'Retrieve chronological audit trail events.',
  },
  {
    id: 'settings-get',
    group: 'Logs & Settings',
    method: 'GET',
    path: '/api/settings',
    description: 'Read current ElFabriX AI Automation & Development workspace configuration.',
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
  const [loading, setLoading] = useState(false);
  const [responseText, setResponseText] = useState<string>('');
  const [statusInfo, setStatusInfo] = useState<{ code: number; ms: number } | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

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
    ENDPOINTS.forEach((ep) => {
      const list = map.get(ep.group) ?? [];
      list.push(ep);
      map.set(ep.group, list);
    });
    return Array.from(map.entries());
  }, []);

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">API</h1>
          <p className="text-xs sm:text-sm text-slate-400 mt-0.5">
            Live REST endpoints for integrating external tools and orchestrators with ElFabriX AI Automation &amp; Development.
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

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        {/* Left Endpoint Catalog */}
        <div className="xl:col-span-5 panel-surface rounded-2xl p-4 space-y-4">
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
