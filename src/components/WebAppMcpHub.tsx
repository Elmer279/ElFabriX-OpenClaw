import React, { useMemo, useState } from 'react';
import {
  Activity,
  Check,
  Code2,
  Copy,
  Download,
  Loader2,
  PlugZap,
  Plus,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  WEBAPP_MCP_CATALOG,
  buildMcpConfigJson,
  collectMcpEnvKeys,
  getRecommendedMcpIds,
  type McpPriority,
  type McpTransport,
  type WebAppMcpServer,
} from '../data/webAppMcpData';

interface WebAppMcpHubProps {
  name: string;
  brief: string;
  layoutStyle: string;
  frontendStack: string;
  backendStack: string;
  features: string[];
  enabledIds: string[];
  customServers: WebAppMcpServer[];
  onChangeEnabledIds: (ids: string[]) => void;
  onAddCustomServer: (server: WebAppMcpServer) => void;
  onRemoveCustomServer: (id: string) => void;
}

interface ProbeState {
  status: 'loading' | 'ok' | 'info' | 'error';
  message: string;
}

const PRIORITY_STYLE: Record<McpPriority, string> = {
  Essential: 'text-emerald-300 border-emerald-400/35 bg-emerald-500/10',
  Recommended: 'text-sky-300 border-sky-400/35 bg-sky-500/10',
  Optional: 'text-slate-300 border-white/15 bg-white/[0.05]',
};

const CATEGORIES = [
  'All',
  'Design Systems',
  'UI Components',
  'Motion & UI',
  'Docs & APIs',
  'Visual QA',
  'Performance & SEO',
  'Code & CI',
  'Data & Auth',
  'Payments',
  'Architecture',
  'Web Research',
  'Custom',
] as const;

function sanitizeKey(raw: string): string {
  return (
    raw
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9_-]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40) || 'custom-mcp'
  );
}

function downloadMcpJson(filename: string, content: string) {
  const blob = new Blob([content], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function WebAppMcpHub({
  name,
  brief,
  layoutStyle,
  frontendStack,
  backendStack,
  features,
  enabledIds,
  customServers,
  onChangeEnabledIds,
  onAddCustomServer,
  onRemoveCustomServer,
}: WebAppMcpHubProps) {
  const [categoryFilter, setCategoryFilter] = useState<string>('All');
  const [showConfigPreview, setShowConfigPreview] = useState(false);
  const [showAddForm, setShowAddForm] = useState(false);
  const [copied, setCopied] = useState(false);
  const [probeMap, setProbeMap] = useState<Record<string, ProbeState>>({});

  // Custom MCP form state
  const [customName, setCustomName] = useState('');
  const [customTransport, setCustomTransport] = useState<McpTransport>('http');
  const [customTarget, setCustomTarget] = useState('');
  const [customDesc, setCustomDesc] = useState('');
  const [customEnvKey, setCustomEnvKey] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const allServers = useMemo(
    () => [...customServers, ...WEBAPP_MCP_CATALOG],
    [customServers]
  );

  const recommendedIds = useMemo(
    () =>
      getRecommendedMcpIds({
        name,
        brief,
        layoutStyle,
        frontendStack,
        backendStack,
        features,
      }),
    [name, brief, layoutStyle, frontendStack, backendStack, features]
  );

  const availableCategories = useMemo(() => {
    const present = new Set<string>(['All']);
    allServers.forEach((s) => present.add(s.category));
    return CATEGORIES.filter((c) => present.has(c));
  }, [allServers]);

  const filteredServers = useMemo(() => {
    if (categoryFilter === 'All') return allServers;
    return allServers.filter((s) => s.category === categoryFilter);
  }, [allServers, categoryFilter]);

  const enabledCount = useMemo(
    () => allServers.filter((s) => enabledIds.includes(s.id)).length,
    [allServers, enabledIds]
  );

  const mcpConfigJson = useMemo(
    () => buildMcpConfigJson(allServers, enabledIds),
    [allServers, enabledIds]
  );

  const envKeys = useMemo(
    () => collectMcpEnvKeys(allServers, enabledIds),
    [allServers, enabledIds]
  );

  const toggleServer = (id: string) => {
    if (enabledIds.includes(id)) {
      onChangeEnabledIds(enabledIds.filter((item) => item !== id));
    } else {
      onChangeEnabledIds([...enabledIds, id]);
    }
  };

  const handleEnableEssentials = () => {
    const essentialIds = WEBAPP_MCP_CATALOG.filter(
      (s) => s.priority === 'Essential'
    ).map((s) => s.id);
    onChangeEnabledIds(Array.from(new Set([...enabledIds, ...essentialIds])));
  };

  const handleAutoMatch = () => {
    const customEnabled = customServers
      .filter((s) => enabledIds.includes(s.id))
      .map((s) => s.id);
    onChangeEnabledIds(Array.from(new Set([...recommendedIds, ...customEnabled])));
  };

  const handleCopyConfig = async () => {
    try {
      await navigator.clipboard.writeText(mcpConfigJson);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setShowConfigPreview(true);
    }
  };

  const handleDownloadConfig = () => {
    const slug = sanitizeKey(name || 'webapp');
    downloadMcpJson(`${slug}.mcp.json`, mcpConfigJson);
  };

  const handleProbeServer = async (server: WebAppMcpServer) => {
    if (server.transport === 'stdio') {
      setProbeMap((prev) => ({
        ...prev,
        [server.id]: {
          status: 'info',
          message: `Local stdio server (npx ${server.args?.join(' ') || `-y ${server.target}`}) — ready in exported .mcp.json.`,
        },
      }));
      return;
    }

    setProbeMap((prev) => ({
      ...prev,
      [server.id]: { status: 'loading', message: 'Probing HTTPS endpoint…' },
    }));

    try {
      const res = await fetch('/api/webapps/mcp/probe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: server.target }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        reachable?: boolean;
        status?: number;
        latencyMs?: number;
        message?: string;
        error?: string;
      };
      if (!res.ok) {
        setProbeMap((prev) => ({
          ...prev,
          [server.id]: {
            status: 'error',
            message: data.error || 'Endpoint probe rejected.',
          },
        }));
        return;
      }
      setProbeMap((prev) => ({
        ...prev,
        [server.id]: {
          status: data.reachable ? 'ok' : 'info',
          message:
            data.message ||
            `HTTP ${data.status ?? 0} (${data.latencyMs ?? 0} ms)`,
        },
      }));
    } catch {
      setProbeMap((prev) => ({
        ...prev,
        [server.id]: {
          status: 'error',
          message: 'Could not reach the MCP probe route.',
        },
      }));
    }
  };

  const handleCreateCustomServer = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const trimmedName = customName.trim();
    const trimmedTarget = customTarget.trim();
    if (!trimmedName || !trimmedTarget) {
      setFormError('Server name and endpoint URL or package are required.');
      return;
    }
    if (
      (customTransport === 'http' || customTransport === 'sse') &&
      !/^https:\/\//i.test(trimmedTarget)
    ) {
      setFormError('Remote HTTP/SSE MCP servers must use a public https:// URL.');
      return;
    }

    const cleanedEnv = customEnvKey
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9_]/g, '');

    const created: WebAppMcpServer = {
      id: `mcp-custom-${Date.now()}`,
      key: sanitizeKey(trimmedName),
      name: trimmedName,
      category: 'Custom',
      transport: customTransport,
      target: trimmedTarget,
      args: customTransport === 'stdio' ? ['-y', trimmedTarget] : undefined,
      priority: 'Recommended',
      defaultEnabled: true,
      description:
        customDesc.trim() ||
        'Custom MCP server attached to this WebApp design and build workflow.',
      designImpact: 'Extends AI design, documentation, or deployment tools.',
      tools: ['mcp-tools'],
      envKeys: cleanedEnv ? [cleanedEnv] : [],
      keywords: [],
      isCustom: true,
    };

    onAddCustomServer(created);
    setCustomName('');
    setCustomTarget('');
    setCustomDesc('');
    setCustomEnvKey('');
    setShowAddForm(false);
    setCategoryFilter('All');
  };

  return (
    <section className="panel-surface rounded-2xl p-5 sm:p-6 space-y-4">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-white/[0.07] pb-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-sm font-semibold text-white flex items-center gap-2">
              <PlugZap className="w-4 h-4 text-sky-300" />
              MCP Design &amp; Build Hub
            </h2>
            <span className="text-xs font-mono text-emerald-300 tabular-nums">
              {enabledCount} / {allServers.length} active
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-0.5">
            Attach Model Context Protocol (MCP) servers for live docs, Figma tokens, shadcn/ui blocks, visual QA, SEO/accessibility audits, and GitHub CI. Active servers guide the AI blueprint and export as <span className="font-mono text-sky-300">.mcp.json</span>.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleAutoMatch}
            className="px-3 py-1.5 rounded-lg text-xs font-medium bg-sky-500/15 border border-sky-400/35 text-sky-200 hover:bg-sky-500/25 inline-flex items-center gap-1.5"
          >
            <Sparkles className="w-3.5 h-3.5" />
            Auto-Match Brief
          </button>
          <button
            type="button"
            onClick={handleEnableEssentials}
            className="px-3 py-1.5 rounded-lg text-xs font-medium bg-[#0e1f44] border border-white/15 text-slate-200 hover:text-white"
          >
            Enable Essentials
          </button>
          <button
            type="button"
            onClick={() => setShowConfigPreview((v) => !v)}
            className="px-3 py-1.5 rounded-lg text-xs font-medium bg-[#07122a] border border-white/15 text-slate-200 hover:border-sky-400/40 inline-flex items-center gap-1.5"
          >
            <Code2 className="w-3.5 h-3.5 text-sky-300" />
            {showConfigPreview ? 'Hide .mcp.json' : 'View .mcp.json'}
          </button>
          <button
            type="button"
            onClick={handleCopyConfig}
            className="px-3 py-1.5 rounded-lg text-xs font-medium bg-[#07122a] border border-white/15 text-slate-200 hover:text-white inline-flex items-center gap-1.5"
          >
            {copied ? (
              <Check className="w-3.5 h-3.5 text-emerald-300" />
            ) : (
              <Copy className="w-3.5 h-3.5" />
            )}
            {copied ? 'Copied' : 'Copy'}
          </button>
          <button
            type="button"
            onClick={handleDownloadConfig}
            className="px-3 py-1.5 rounded-lg text-xs font-medium bg-[#07122a] border border-white/15 text-slate-200 hover:text-white inline-flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" />
            .mcp.json
          </button>
          <button
            type="button"
            onClick={() => setShowAddForm((v) => !v)}
            className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-gradient-to-r from-blue-600 to-sky-500 text-white hover:brightness-110 inline-flex items-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Custom MCP
          </button>
        </div>
      </div>

      {/* Env var placeholder notice */}
      {envKeys.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
          <span>Secret placeholders in .mcp.json (set values in Settings → Secrets):</span>
          {envKeys.map((k) => (
            <span
              key={k}
              className="px-2 py-0.5 rounded bg-[#060f23] border border-white/10 font-mono text-[10.5px] text-amber-200"
            >
              {k}
            </span>
          ))}
        </div>
      )}

      {/* Optional Add Custom MCP Form */}
      {showAddForm && (
        <form
          onSubmit={handleCreateCustomServer}
          className="rounded-xl bg-[#07122a] border border-sky-400/35 p-4 space-y-3"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold text-white">Add Custom MCP Server</h3>
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              aria-label="Close custom MCP form"
              className="p-1 rounded text-slate-400 hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Server Name</label>
              <input
                type="text"
                required
                value={customName}
                onChange={(e) => setCustomName(e.target.value)}
                placeholder="e.g. Linear Design MCP"
                className="w-full h-9 px-3 rounded-lg bg-[#050c1d] border border-white/15 text-xs text-white focus:outline-none focus:border-sky-400"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Transport</label>
              <select
                value={customTransport}
                onChange={(e) => setCustomTransport(e.target.value as McpTransport)}
                className="w-full h-9 px-3 rounded-lg bg-[#050c1d] border border-white/15 text-xs text-white focus:outline-none focus:border-sky-400"
              >
                <option value="http">HTTP (Remote HTTPS)</option>
                <option value="sse">SSE (Remote HTTPS)</option>
                <option value="stdio">stdio (npx package)</option>
              </select>
            </div>
            <div className="md:col-span-2">
              <label className="block text-[11px] text-slate-400 mb-1">
                {customTransport === 'stdio' ? 'npm Package Name' : 'HTTPS Endpoint URL'}
              </label>
              <input
                type="text"
                required
                value={customTarget}
                onChange={(e) => setCustomTarget(e.target.value)}
                placeholder={
                  customTransport === 'stdio'
                    ? '@scope/mcp-server'
                    : 'https://mcp.example.com/mcp'
                }
                className="w-full h-9 px-3 rounded-lg bg-[#050c1d] border border-white/15 text-xs font-mono text-white focus:outline-none focus:border-sky-400"
              />
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="md:col-span-2">
              <label className="block text-[11px] text-slate-400 mb-1">Purpose / Description</label>
              <input
                type="text"
                value={customDesc}
                onChange={(e) => setCustomDesc(e.target.value)}
                placeholder="What design or development capability does this MCP server provide?"
                className="w-full h-9 px-3 rounded-lg bg-[#050c1d] border border-white/15 text-xs text-white focus:outline-none focus:border-sky-400"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">
                Env Var Name (optional)
              </label>
              <input
                type="text"
                value={customEnvKey}
                onChange={(e) => setCustomEnvKey(e.target.value)}
                placeholder="e.g. LINEAR_API_KEY"
                className="w-full h-9 px-3 rounded-lg bg-[#050c1d] border border-white/15 text-xs font-mono text-white focus:outline-none focus:border-sky-400"
              />
            </div>
          </div>
          {formError && <p className="text-xs text-rose-300">{formError}</p>}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="px-3 py-1.5 rounded-lg text-xs text-slate-300 hover:bg-white/10"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-1.5 rounded-lg text-xs font-semibold bg-sky-500 text-slate-950 hover:bg-sky-400"
            >
              Save &amp; Connect MCP
            </button>
          </div>
        </form>
      )}

      {/* .mcp.json Preview */}
      {showConfigPreview && (
        <div className="rounded-xl bg-[#040a18] border border-sky-400/25 overflow-hidden">
          <div className="flex items-center justify-between px-3.5 py-2 border-b border-white/[0.08] text-[11px] text-slate-400">
            <span className="font-mono text-sky-300">.mcp.json</span>
            <span>Compatible with OpenClaw, Cursor, VS Code &amp; Claude Code</span>
          </div>
          <pre className="p-3.5 text-[11px] font-mono text-slate-200 overflow-x-auto max-h-64 leading-relaxed">
            {mcpConfigJson}
          </pre>
        </div>
      )}

      {/* Category Filter */}
      <div className="flex flex-wrap items-center gap-1.5">
        {availableCategories.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setCategoryFilter(cat)}
            className={`px-2.5 py-1 rounded-md text-[11px] font-medium border transition-colors ${
              categoryFilter === cat
                ? 'bg-sky-500/20 border-sky-400/45 text-sky-200'
                : 'bg-[#07122a] border-white/10 text-slate-400 hover:text-white'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* MCP Server Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
        {filteredServers.map((server) => {
          const active = enabledIds.includes(server.id);
          const recommended = recommendedIds.includes(server.id);
          const probe = probeMap[server.id];

          return (
            <article
              key={server.id}
              className={`rounded-xl border p-4 flex flex-col justify-between gap-3 transition-colors ${
                active
                  ? 'bg-sky-500/10 border-sky-400/40'
                  : 'bg-[#07122a]/75 border-white/[0.08]'
              }`}
            >
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <h3 className="text-xs font-semibold text-white truncate">
                        {server.name}
                      </h3>
                      {server.isCustom && (
                        <button
                          type="button"
                          onClick={() => onRemoveCustomServer(server.id)}
                          aria-label={`Remove ${server.name}`}
                          className="p-0.5 rounded text-slate-400 hover:text-rose-300"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-400">
                      {server.category} ·{' '}
                      <span className="font-mono uppercase text-slate-300">
                        {server.transport}
                      </span>
                      {recommended && !active ? ' · Match' : ''}
                    </p>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded border text-[10px] font-medium shrink-0 ${PRIORITY_STYLE[server.priority]}`}
                  >
                    {server.priority}
                  </span>
                </div>

                <p className="text-xs text-slate-300 leading-relaxed">
                  {server.description}
                </p>

                <p className="text-[11px] text-sky-200/85">
                  <span className="text-slate-400">Impact:</span> {server.designImpact}
                </p>

                <p className="text-[10.5px] font-mono text-slate-400 truncate">
                  {server.target}
                </p>

                {server.tools.length > 0 && (
                  <p className="text-[10.5px] font-mono text-slate-300/85 truncate">
                    Tools: {server.tools.join(', ')}
                  </p>
                )}

                {server.envKeys.length > 0 && (
                  <p className="text-[10.5px] font-mono text-amber-200/85">
                    Env: {server.envKeys.join(', ')}
                  </p>
                )}

                {probe && (
                  <p
                    className={`text-[10.5px] leading-snug ${
                      probe.status === 'error'
                        ? 'text-rose-300'
                        : probe.status === 'ok'
                        ? 'text-emerald-300'
                        : 'text-sky-200'
                    }`}
                  >
                    {probe.message}
                  </p>
                )}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => toggleServer(server.id)}
                  className={`flex-1 py-1.5 rounded-lg text-xs font-semibold border inline-flex items-center justify-center gap-1.5 transition-colors ${
                    active
                      ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-200 hover:bg-emerald-500/25'
                      : 'bg-[#050c1d] border-white/15 text-slate-200 hover:border-sky-400/45 hover:text-white'
                  }`}
                >
                  {active ? (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      Connected
                    </>
                  ) : (
                    <>
                      <Plus className="w-3.5 h-3.5" />
                      Connect MCP
                    </>
                  )}
                </button>
                <button
                  type="button"
                  disabled={probe?.status === 'loading'}
                  onClick={() => void handleProbeServer(server)}
                  aria-label={`Probe ${server.name}`}
                  title={
                    server.transport === 'stdio'
                      ? 'Verify stdio config command'
                      : 'Probe remote HTTPS MCP endpoint'
                  }
                  className="px-2.5 py-1.5 rounded-lg border border-white/15 bg-[#050c1d] text-slate-300 hover:text-white hover:border-sky-400/45 disabled:opacity-50 inline-flex items-center justify-center"
                >
                  {probe?.status === 'loading' ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Activity className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
