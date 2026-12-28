import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  Bot,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Globe,
  KeyRound,
  Loader2,
  Plus,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type {
  AgentRecord,
  FreeLlmDiscoveryRecord,
  FreeLlmScanResult,
} from '../types';

interface FreeLlmAgentPanelProps {
  agents?: AgentRecord[];
  onIntegrationsChanged?: () => void;
}

function safeHttpsHref(url: string | undefined): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' ? parsed.toString() : null;
  } catch {
    return null;
  }
}

export function FreeLlmAgentPanel({
  agents = [],
  onIntegrationsChanged,
}: FreeLlmAgentPanelProps) {
  const [discoveries, setDiscoveries] = useState<FreeLlmDiscoveryRecord[]>([]);
  const [sources, setSources] = useState<Array<{ title: string; url: string }>>([]);
  const [lastScannedAt, setLastScannedAt] = useState<string | undefined>();
  const [lastQuery, setLastQuery] = useState<string | undefined>();
  const [loading, setLoading] = useState(true);
  const [scanning, setScanning] = useState(false);
  const [registeringId, setRegisteringId] = useState<string | null>(null);
  const [registeringAll, setRegisteringAll] = useState(false);
  const [focus, setFocus] = useState('');
  const [autoRegister, setAutoRegister] = useState(true);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selectedAgentIds, setSelectedAgentIds] = useState<string[]>(() =>
    agents.slice(0, 2).map((a) => a.id)
  );

  const loadDiscoveries = useCallback(async () => {
    try {
      const res = await fetch('/api/free-llm-agent');
      if (!res.ok) return;
      const data = (await res.json()) as FreeLlmScanResult;
      if (Array.isArray(data.discoveries)) {
        setDiscoveries(data.discoveries);
      }
      if (Array.isArray(data.sources)) {
        setSources(data.sources);
      }
      setLastScannedAt(data.scannedAt);
      setLastQuery(data.query);
    } catch {
      // Keep UI responsive
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadDiscoveries();
  }, [loadDiscoveries]);

  const handleScan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (scanning) return;
    setScanning(true);
    setError(null);
    setStatusMessage(null);

    try {
      const res = await fetch('/api/free-llm-agent/scan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          focus: focus.trim(),
          autoRegister,
          assignedAgentIds: selectedAgentIds,
        }),
      });
      const data = (await res.json()) as FreeLlmScanResult & { error?: string };
      if (!res.ok || !Array.isArray(data.discoveries)) {
        setError(data.error || 'Could not complete live web discovery.');
        return;
      }
      setDiscoveries(data.discoveries);
      setSources(Array.isArray(data.sources) ? data.sources : []);
      setLastScannedAt(data.scannedAt);
      setLastQuery(data.query);

      const added = typeof data.autoRegisteredCount === 'number' ? data.autoRegisteredCount : 0;
      if (autoRegister) {
        setStatusMessage(
          `Found ${data.discoveries.length} free LLM APIs and auto-registered ${added} new integration${added === 1 ? '' : 's'} into API Integrations.`
        );
        onIntegrationsChanged?.();
      } else {
        setStatusMessage(
          `Found ${data.discoveries.length} free LLM APIs. Click Add API on any entry to register it.`
        );
      }
    } catch {
      setError('Could not reach the Free LLM Discovery Agent service.');
    } finally {
      setScanning(false);
    }
  };

  const handleRegisterOne = async (discovery: FreeLlmDiscoveryRecord) => {
    setRegisteringId(discovery.id);
    setError(null);
    setStatusMessage(null);
    try {
      const res = await fetch('/api/free-llm-agent/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          discoveryId: discovery.id,
          assignedAgentIds: selectedAgentIds,
        }),
      });
      const data = (await res.json()) as {
        discovery?: FreeLlmDiscoveryRecord;
        alreadyExisted?: boolean;
        error?: string;
      };
      if (!res.ok || !data.discovery) {
        setError(data.error || 'Could not register LLM API.');
        return;
      }
      setDiscoveries((prev) =>
        prev.map((row) => (row.id === discovery.id ? data.discovery! : row))
      );
      setStatusMessage(
        data.alreadyExisted
          ? `${discovery.name} is already registered in API Integrations.`
          : `Added ${discovery.name} to API Integrations and ran its health check.`
      );
      onIntegrationsChanged?.();
    } catch {
      setError('Could not reach the API registration service.');
    } finally {
      setRegisteringId(null);
    }
  };

  const handleRegisterAll = async () => {
    setRegisteringAll(true);
    setError(null);
    setStatusMessage(null);
    try {
      const res = await fetch('/api/free-llm-agent/register-all', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ assignedAgentIds: selectedAgentIds }),
      });
      const data = (await res.json()) as {
        addedCount?: number;
        discoveries?: FreeLlmDiscoveryRecord[];
        error?: string;
      };
      if (!res.ok || !Array.isArray(data.discoveries)) {
        setError(data.error || 'Could not register discovered APIs.');
        return;
      }
      setDiscoveries(data.discoveries);
      const added = data.addedCount ?? 0;
      setStatusMessage(
        added > 0
          ? `Registered ${added} new free LLM API${added === 1 ? '' : 's'} into API Integrations.`
          : 'All discovered LLM APIs are already registered.'
      );
      onIntegrationsChanged?.();
    } catch {
      setError('Could not reach the API registration service.');
    } finally {
      setRegisteringAll(false);
    }
  };

  const handleRemove = async (id: string) => {
    setDiscoveries((prev) => prev.filter((item) => item.id !== id));
    try {
      await fetch(`/api/free-llm-agent/${id}`, { method: 'DELETE' });
    } catch {
      // Keep UI responsive
    }
  };

  const copyEnvName = (envName: string) => {
    navigator.clipboard?.writeText(envName).catch(() => undefined);
    setCopiedKey(envName);
    window.setTimeout(() => setCopiedKey(null), 1600);
  };

  const registeredCount = discoveries.filter((d) => d.registrationStatus === 'registered').length;
  const reachableCount = discoveries.filter((d) => d.pageReachable).length;
  const unregisteredCount = discoveries.length - registeredCount;

  return (
    <section className="panel-surface rounded-2xl p-6 space-y-5">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-white/[0.08] pb-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Sparkles className="w-4 h-4 text-sky-300" />
            <h2 className="text-base font-bold text-white">Free LLM API Discovery Agent</h2>
            {discoveries.length > 0 && (
              <span className="text-xs font-mono text-sky-300 tabular-nums">
                {discoveries.length} Found
              </span>
            )}
            {registeredCount > 0 && (
              <span className="text-xs font-mono text-emerald-300 tabular-nums">
                · {registeredCount} Registered
              </span>
            )}
            {reachableCount > 0 && (
              <span className="text-xs font-mono text-slate-300 tabular-nums">
                · {reachableCount} Verified Live
              </span>
            )}
          </div>
          <p className="text-xs text-slate-400">
            Searches the live web for free-tier Large Language Model APIs, checks their public docs pages, and automatically registers them into{' '}
            <span className="text-sky-300 font-medium">API Integrations</span>. Open each provider&apos;s key portal to accept their terms, then paste your key in{' '}
            <span className="text-sky-300 font-medium">Settings → Secrets</span>.
          </p>
        </div>

        {lastScannedAt && (
          <div className="text-[11px] font-mono text-slate-400 shrink-0">
            Last scan: {lastScannedAt}
          </div>
        )}
      </div>

      {/* Search & Auto-Register Controls */}
      <form onSubmit={handleScan} className="space-y-3">
        <div className="flex flex-col md:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={focus}
              onChange={(e) => setFocus(e.target.value)}
              placeholder="Optional focus (e.g. coding models, vision, fast inference, long context)…"
              className="w-full h-10 pl-9 pr-3 rounded-lg bg-[#07122a] border border-white/15 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
            />
          </div>
          <button
            type="submit"
            disabled={scanning}
            className="h-10 px-4 rounded-lg text-xs font-semibold bg-gradient-to-r from-blue-600 to-sky-500 text-white hover:brightness-110 disabled:opacity-60 inline-flex items-center justify-center gap-1.5 shrink-0"
          >
            {scanning ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                Searching &amp; Scraping…
              </>
            ) : (
              <>
                <Globe className="w-3.5 h-3.5" />
                Search &amp; Scrape Web
              </>
            )}
          </button>
          {discoveries.length > 0 && unregisteredCount > 0 && (
            <button
              type="button"
              onClick={() => void handleRegisterAll()}
              disabled={registeringAll || scanning}
              className="h-10 px-3.5 rounded-lg text-xs font-medium bg-[#0e1f44] border border-white/15 text-slate-200 hover:bg-white/10 disabled:opacity-50 inline-flex items-center justify-center gap-1.5 shrink-0"
            >
              {registeringAll ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  Adding…
                </>
              ) : (
                <>
                  <Plus className="w-3.5 h-3.5" />
                  Add All ({unregisteredCount})
                </>
              )}
            </button>
          )}
        </div>

        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pt-1">
          <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={autoRegister}
              onChange={(e) => setAutoRegister(e.target.checked)}
              className="accent-sky-400"
            />
            <span>Auto-register discovered free LLM APIs into API Integrations</span>
          </label>

          {agents.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] text-slate-400 inline-flex items-center gap-1 mr-1">
                <Bot className="w-3 h-3 text-sky-300" />
                Assign to:
              </span>
              {agents.slice(0, 6).map((agent) => {
                const active = selectedAgentIds.includes(agent.id);
                return (
                  <button
                    key={agent.id}
                    type="button"
                    onClick={() =>
                      setSelectedAgentIds((prev) =>
                        prev.includes(agent.id)
                          ? prev.filter((id) => id !== agent.id)
                          : [...prev, agent.id]
                      )
                    }
                    className={`px-2 py-0.5 rounded text-[10.5px] font-medium border transition-colors ${
                      active
                        ? 'bg-sky-500/20 border-sky-400/45 text-sky-200'
                        : 'bg-[#050c1d] border-white/10 text-slate-400 hover:text-white'
                    }`}
                  >
                    {agent.name}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </form>

      {statusMessage && (
        <div
          role="status"
          className="rounded-xl border border-emerald-400/35 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-200 flex items-center gap-2"
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{statusMessage}</span>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-400/40 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-200 flex items-center gap-2"
        >
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Discovered LLMs List */}
      {loading ? (
        <div className="py-8 text-center text-xs text-slate-400 flex items-center justify-center gap-2">
          <Loader2 className="w-4 h-4 animate-spin text-sky-300" />
          Loading discovered LLM APIs…
        </div>
      ) : discoveries.length === 0 ? (
        <div className="rounded-xl bg-[#07122a]/70 border border-white/[0.08] px-5 py-8 text-center space-y-1.5">
          <p className="text-sm font-semibold text-white">No free LLM APIs scanned yet</p>
          <p className="text-xs text-slate-400">
            Click <span className="text-sky-300 font-semibold">Search &amp; Scrape Web</span> to discover active free-tier LLM APIs across providers, verify their live documentation pages, and add them automatically.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {lastQuery && (
            <p className="text-[11px] text-slate-400">
              Showing results for: <span className="text-slate-200 font-medium">{lastQuery}</span>
            </p>
          )}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
            {discoveries.map((item) => {
              const isRegistered = item.registrationStatus === 'registered';
              const isAdding = registeringId === item.id;
              const safeSignup = safeHttpsHref(item.signupUrl);
              const safeDocs = safeHttpsHref(item.docsUrl);

              return (
                <article
                  key={item.id}
                  className="rounded-xl bg-[#07122a]/85 border border-white/[0.08] p-4 flex flex-col gap-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-sm font-bold text-white truncate">{item.name}</h3>
                        <span className="text-[11px] text-slate-400">{item.provider}</span>
                      </div>
                      <p className="text-[11px] font-mono text-slate-400 truncate mt-0.5">
                        {item.endpointUrl}
                      </p>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-md border text-[10.5px] font-semibold shrink-0 ${
                        isRegistered
                          ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-300'
                          : 'bg-sky-500/15 border-sky-400/35 text-sky-200'
                      }`}
                    >
                      {isRegistered ? 'Registered' : 'Discovered'}
                    </span>
                  </div>

                  {/* Models */}
                  {item.models.length > 0 && (
                    <div className="text-[11px] text-slate-300 leading-relaxed">
                      <span className="text-slate-400 font-medium">Models: </span>
                      <span className="font-mono text-sky-200">{item.models.join(', ')}</span>
                    </div>
                  )}

                  {/* Free Tier & Rate Limits */}
                  <div className="text-[11.5px] text-slate-300 space-y-1">
                    <p>{item.freeTierSummary}</p>
                    <p className="text-[11px] text-slate-400">
                      <span className="font-medium text-slate-300">Limits:</span> {item.rateLimitSummary}
                    </p>
                  </div>

                  {/* Scraped Live Metadata */}
                  {(item.scrapedTitle || typeof item.pageReachable === 'boolean') && (
                    <div className="rounded-lg bg-[#050c1d] border border-white/[0.06] px-3 py-2 text-[11px] space-y-0.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-slate-400 font-medium truncate">
                          {item.scrapedTitle || 'Public docs endpoint checked'}
                        </span>
                        <span
                          className={`font-mono shrink-0 ${
                            item.pageReachable ? 'text-emerald-300' : 'text-amber-200'
                          }`}
                        >
                          {item.pageReachable
                            ? `Live${item.pageHttpStatus ? ` · ${item.pageHttpStatus}` : ''}`
                            : 'Unverified'}
                        </span>
                      </div>
                      {item.scrapedDescription && (
                        <p className="text-slate-400 line-clamp-2">{item.scrapedDescription}</p>
                      )}
                    </div>
                  )}

                  {/* Secret Env Var */}
                  <div className="flex items-center justify-between gap-2 text-[11px] rounded-lg bg-[#050c1d] border border-white/[0.06] px-3 py-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <KeyRound className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                      <span className="font-mono text-amber-200 truncate">
                        {item.authScheme === 'none' ? 'No Auth Required' : item.envVarName}
                      </span>
                      {item.authScheme !== 'none' && (
                        <button
                          type="button"
                          onClick={() => copyEnvName(item.envVarName)}
                          title="Copy secret variable name"
                          className="text-slate-400 hover:text-white p-0.5"
                        >
                          {copiedKey === item.envVarName ? (
                            <Check className="w-3 h-3 text-emerald-300" />
                          ) : (
                            <Copy className="w-3 h-3" />
                          )}
                        </button>
                      )}
                    </div>
                    <span className="text-[10.5px] font-mono text-slate-400 uppercase shrink-0">
                      {item.authScheme}
                    </span>
                  </div>

                  {/* Actions */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/[0.06]">
                    <div className="flex items-center gap-2">
                      {safeSignup && (
                        <a
                          href={safeSignup}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[11px] font-medium text-sky-300 hover:text-sky-200 inline-flex items-center gap-1"
                        >
                          Open Key Portal
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                      {safeDocs && safeDocs !== safeSignup && (
                        <a
                          href={safeDocs}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[11px] text-slate-400 hover:text-white inline-flex items-center gap-1"
                        >
                          Docs
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5">
                      {isRegistered ? (
                        <span className="px-2.5 py-1 rounded-md text-[11px] font-medium text-emerald-300 inline-flex items-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Added
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={isAdding}
                          onClick={() => void handleRegisterOne(item)}
                          className="px-2.5 py-1 rounded-md text-[11px] font-semibold bg-gradient-to-r from-blue-600 to-sky-500 text-white hover:brightness-110 disabled:opacity-50 inline-flex items-center gap-1"
                        >
                          {isAdding ? (
                            <>
                              <Loader2 className="w-3 h-3 animate-spin" />
                              Adding…
                            </>
                          ) : (
                            <>
                              <Plus className="w-3 h-3" />
                              Add API
                            </>
                          )}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => void handleRemove(item.id)}
                        aria-label={`Remove ${item.name} from discoveries`}
                        className="p-1.5 rounded-md text-slate-400 hover:text-rose-300 hover:bg-rose-500/15"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      )}

      {/* Grounded Web Sources */}
      {sources.length > 0 && (
        <div className="pt-3 border-t border-white/[0.08] space-y-2">
          <p className="text-[11px] font-medium text-slate-400">Web Sources Checked</p>
          <div className="flex flex-wrap gap-x-4 gap-y-1.5">
            {sources.slice(0, 8).map((src) => {
              const href = safeHttpsHref(src.url);
              if (!href) return null;
              return (
                <a
                  key={href}
                  href={href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[11px] text-sky-300/90 hover:text-sky-200 inline-flex items-center gap-1 truncate max-w-xs"
                >
                  <span className="truncate">{src.title}</span>
                  <ExternalLink className="w-2.5 h-2.5 shrink-0" />
                </a>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
