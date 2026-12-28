import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity,
  AlertCircle,
  Bot,
  Check,
  CheckCircle2,
  CloudUpload,
  Copy,
  ExternalLink,
  Globe,
  KeyRound,
  Loader2,
  Plug,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type {
  AgentRecord,
  ApiIntegrationRecord,
} from '../types';

interface ApiIntegrationsPanelProps {
  agents?: AgentRecord[];
  refreshToken?: number;
}

const ENV_VAR_RE = /^[A-Z][A-Z0-9_]{1,63}$/;
const ENV_VAR_SUFFIXES = ['_KEY', '_TOKEN', '_SECRET', '_PAT', '_APIKEY'];

const isValidEnvVarName = (value: string): boolean => {
  const trimmed = value.trim().toUpperCase();
  if (!trimmed) return true; // empty → server picks the known template or NONE
  return ENV_VAR_RE.test(trimmed) && ENV_VAR_SUFFIXES.some((s) => trimmed.endsWith(s));
};

/** Best-effort suggestion, e.g. "Firecrawl API" → FIRECRAWL_API_KEY. */
const suggestEnvVarName = (rawName: string): string => {
  const slug = rawName
    .trim()
    .toUpperCase()
    .replace(/\bAPI\b/g, '')
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  if (!slug) return '';
  const base = slug.endsWith('_') ? slug.slice(0, -1) : slug;
  return `${base}_API_KEY`;
};

const STATUS_BADGE: Record<
  ApiIntegrationRecord['lastStatus'],
  { label: string; className: string }
> = {
  working: {
    label: 'Working',
    className: 'bg-emerald-500/15 border-emerald-400/40 text-emerald-300',
  },
  'missing-secret': {
    label: 'Missing Secret',
    className: 'bg-amber-500/15 border-amber-400/40 text-amber-200',
  },
  error: {
    label: 'Error',
    className: 'bg-rose-500/15 border-rose-400/40 text-rose-200',
  },
  unchecked: {
    label: 'Not Checked',
    className: 'bg-white/[0.06] border-white/15 text-slate-300',
  },
};

export function ApiIntegrationsPanel({
  agents = [],
  refreshToken = 0,
}: ApiIntegrationsPanelProps) {
  const [integrations, setIntegrations] = useState<ApiIntegrationRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [checkingAll, setCheckingAll] = useState(false);
  const [checkingId, setCheckingId] = useState<string | null>(null);
  const [syncingId, setSyncingId] = useState<string | null>(null);
  const [autoCheck, setAutoCheck] = useState(true);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [showAdd, setShowAdd] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  // Add API form
  const [name, setName] = useState('');
  const [generatedUrl, setGeneratedUrl] = useState('');
  const [urlSources, setUrlSources] = useState<Array<{ title: string; url: string }>>([]);
  const [generatingUrl, setGeneratingUrl] = useState(false);
  const [urlError, setUrlError] = useState<string | null>(null);
  const [envVarName, setEnvVarName] = useState('');
  const [selectedAgentIds, setSelectedAgentIds] = useState<string[]>(() =>
    agents.slice(0, 2).map((a) => a.id)
  );
  const [saving, setSaving] = useState(false);
  const lastLookedUpNameRef = useRef('');
  const lookupSeqRef = useRef(0);

  const loadIntegrations = useCallback(async () => {
    try {
      const res = await fetch('/api/api-integrations');
      if (!res.ok) return;
      const data = (await res.json()) as { integrations?: ApiIntegrationRecord[] };
      if (Array.isArray(data.integrations)) {
        setIntegrations(data.integrations);
      }
    } catch {
      // Keep UI responsive
    } finally {
      setLoading(false);
    }
  }, []);

  const checkAllNow = useCallback(async () => {
    setCheckingAll(true);
    setError(null);
    try {
      const res = await fetch('/api/api-integrations/check-all', { method: 'POST' });
      let data: { integrations?: ApiIntegrationRecord[]; error?: string } = {};
      try {
        data = (await res.json()) as { integrations?: ApiIntegrationRecord[]; error?: string };
      } catch {
        setError('Health check service returned an invalid response — showing last saved status.');
        void loadIntegrations();
        return;
      }
      if (!res.ok || !Array.isArray(data.integrations)) {
        setError(data.error || 'Could not complete health check.');
        return;
      }
      setIntegrations(data.integrations);
    } catch {
      // Don't alarm on a transient hiccup: refresh last known statuses instead.
      void loadIntegrations();
      setError('Automatic health check is temporarily unavailable — showing last saved status.');
    } finally {
      setCheckingAll(false);
    }
  }, [loadIntegrations]);

  // Load and run an immediate automatic health check on mount and when new APIs are registered
  useEffect(() => {
    void loadIntegrations().then(() => {
      void checkAllNow();
    });
  }, [loadIntegrations, checkAllNow, refreshToken]);

  // Periodic automatic health check every 60 seconds when enabled
  useEffect(() => {
    if (!autoCheck) return;
    const timer = window.setInterval(() => {
      void checkAllNow();
    }, 60_000);
    return () => window.clearInterval(timer);
  }, [autoCheck, checkAllNow]);

  const handleCheckOne = async (id: string) => {
    setCheckingId(id);
    setError(null);
    try {
      const res = await fetch(`/api/api-integrations/${id}/check`, { method: 'POST' });
      const data = (await res.json()) as ApiIntegrationRecord & { error?: string };
      if (!res.ok || !data.id) {
        setError(data.error || 'Health check failed.');
        return;
      }
      setIntegrations((prev) => prev.map((item) => (item.id === id ? data : item)));
    } catch {
      setError('Could not reach the API health check service.');
    } finally {
      setCheckingId(null);
    }
  };

  const handleToggleAgent = async (item: ApiIntegrationRecord, agentId: string) => {
    const nextIds = item.assignedAgentIds.includes(agentId)
      ? item.assignedAgentIds.filter((id) => id !== agentId)
      : [...item.assignedAgentIds, agentId];

    setIntegrations((prev) =>
      prev.map((row) => (row.id === item.id ? { ...row, assignedAgentIds: nextIds } : row))
    );

    try {
      await fetch(`/api/api-integrations/${item.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ assignedAgentIds: nextIds }),
      });
    } catch {
      // Revert only if needed on next load
    }
  };

  const resetAddForm = useCallback(() => {
    lookupSeqRef.current += 1;
    lastLookedUpNameRef.current = '';
    setName('');
    setGeneratedUrl('');
    setUrlSources([]);
    setUrlError(null);
    setGeneratingUrl(false);
    setEnvVarName('');
  }, []);

  const resolveUrlFromWeb = useCallback(
    async (rawName: string) => {
      const trimmed = rawName.trim();
      if (trimmed.length < 2) return;

      const reqId = ++lookupSeqRef.current;
      setGeneratingUrl(true);
      setUrlError(null);

      try {
        const res = await fetch('/api/api-integrations/resolve-url', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name: trimmed }),
        });
        const data = (await res.json()) as {
          url?: string;
          envVarName?: string;
          sources?: Array<{ title: string; url: string }>;
          error?: string;
        };

        if (reqId !== lookupSeqRef.current) return;

        if (!res.ok || !data.url) {
          setGeneratedUrl('');
          setUrlSources([]);
          setUrlError(data.error || 'Could not auto-generate API URL from the web.');
          lastLookedUpNameRef.current = trimmed;
          return;
        }

        setGeneratedUrl(data.url);
        setUrlSources(Array.isArray(data.sources) ? data.sources : []);
        setUrlError(null);
        lastLookedUpNameRef.current = trimmed;
        if (data.envVarName) {
          setEnvVarName((prev) => (prev.trim() ? prev : data.envVarName!));
        }
      } catch {
        if (reqId !== lookupSeqRef.current) return;
        setUrlError('Could not reach the web lookup service.');
      } finally {
        if (reqId === lookupSeqRef.current) {
          setGeneratingUrl(false);
        }
      }
    },
    []
  );

  useEffect(() => {
    if (!showAdd) return;
    const trimmed = name.trim();
    if (!trimmed) {
      lookupSeqRef.current += 1;
      lastLookedUpNameRef.current = '';
      setGeneratedUrl('');
      setUrlSources([]);
      setUrlError(null);
      setGeneratingUrl(false);
      return;
    }
    if (trimmed.length < 3 || trimmed === lastLookedUpNameRef.current) {
      return;
    }
    const timer = window.setTimeout(() => {
      void resolveUrlFromWeb(trimmed);
    }, 900);
    return () => window.clearTimeout(timer);
  }, [name, showAdd, resolveUrlFromWeb]);

  const handleAddIntegration = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || saving) return;
    setSaving(true);
    setError(null);
    setSavedNotice(null);

    const trimmedEnvVar = envVarName.trim().toUpperCase();

    try {
      const res = await fetch('/api/api-integrations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          endpointUrl: generatedUrl.trim(),
          envVarName: trimmedEnvVar || 'NONE',
          authScheme: trimmedEnvVar ? 'bearer' : 'none',
          assignedAgentIds: selectedAgentIds,
          autoCheck: false,
        }),
      });
      const data = (await res.json()) as ApiIntegrationRecord & { error?: string };
      if (!res.ok || !data.id) {
        setError(data.error || 'Could not save API integration.');
        return;
      }
      setIntegrations((prev) => [data, ...prev]);
      const baseSavedMsg = data.endpointUrl
        ? `Saved "${data.name}" to database and ran health check (${STATUS_BADGE[data.lastStatus].label}).`
        : `Saved "${data.name}" to database.`;
      const syncMsg = data.remoteStorage
        ? data.remoteStorage.synced
          ? ` Also synced to ${data.remoteStorage.target} storage.`
          : ` ${data.remoteStorage.target} storage: ${data.remoteStorage.message || 'not synced yet.'}`
        : '';
      setSavedNotice(`${baseSavedMsg}${syncMsg}`);
      resetAddForm();
      setShowAdd(false);
    } catch {
      setError('Could not reach the API registry service.');
    } finally {
      setSaving(false);
    }
  };

  const handleSyncOne = async (id: string) => {
    setSyncingId(id);
    setError(null);
    try {
      const res = await fetch(`/api/api-integrations/${id}/sync`, { method: 'POST' });
      const data = (await res.json()) as ApiIntegrationRecord & { error?: string };
      if (!res.ok || !data.id) {
        setError(data.error || 'Storage sync failed.');
        return;
      }
      setIntegrations((prev) => prev.map((item) => (item.id === id ? data : item)));
    } catch {
      setError('Could not reach the remote storage sync service.');
    } finally {
      setSyncingId(null);
    }
  };

  const handleDelete = async (id: string) => {
    setIntegrations((prev) => prev.filter((item) => item.id !== id));
    try {
      await fetch(`/api/api-integrations/${id}`, { method: 'DELETE' });
    } catch {
      // Keep UI responsive
    }
  };

  const copyEnvName = (envName: string) => {
    navigator.clipboard?.writeText(envName).catch(() => undefined);
    setCopiedKey(envName);
    window.setTimeout(() => setCopiedKey(null), 1600);
  };

  const workingCount = integrations.filter((i) => i.lastStatus === 'working').length;
  const missingCount = integrations.filter((i) => i.lastStatus === 'missing-secret').length;
  const errorCount = integrations.filter((i) => i.lastStatus === 'error').length;

  return (
    <section className="panel-surface rounded-2xl p-6 space-y-5">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-white/[0.08] pb-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Plug className="w-4 h-4 text-sky-300" />
            <h2 className="text-base font-bold text-white">API Integrations</h2>
            <span className="text-xs font-mono text-emerald-300 tabular-nums">
              {workingCount} Working
            </span>
            {missingCount > 0 && (
              <span className="text-xs font-mono text-amber-300 tabular-nums">
                · {missingCount} Missing Secret
              </span>
            )}
            {errorCount > 0 && (
              <span className="text-xs font-mono text-rose-300 tabular-nums">
                · {errorCount} Error
              </span>
            )}
          </div>
          <p className="text-xs text-slate-400">
            Register API endpoints used by your agents with automatic server-side health checks. Paste secret values securely in{' '}
            <span className="text-sky-300 font-medium">Settings → Secrets</span>.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <label className="inline-flex items-center gap-1.5 text-xs text-slate-300 cursor-pointer select-none px-2.5 py-1.5 rounded-lg bg-[#07122a] border border-white/10">
            <input
              type="checkbox"
              checked={autoCheck}
              onChange={(e) => setAutoCheck(e.target.checked)}
              className="accent-sky-400"
            />
            <span>Auto-check (60s)</span>
          </label>
          <button
            type="button"
            onClick={() => void checkAllNow()}
            disabled={checkingAll}
            className="px-3.5 py-2 rounded-lg text-xs font-medium bg-[#0e1f44] border border-white/15 text-slate-200 hover:bg-white/10 disabled:opacity-50 inline-flex items-center gap-1.5"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${checkingAll ? 'animate-spin' : ''}`} />
            {checkingAll ? 'Checking…' : 'Check All'}
          </button>
          <button
            type="button"
            onClick={() => {
              if (showAdd) {
                resetAddForm();
              }
              setShowAdd((v) => !v);
            }}
            className="px-3.5 py-2 rounded-lg text-xs font-semibold bg-gradient-to-r from-blue-600 to-sky-500 text-white hover:brightness-110 inline-flex items-center gap-1.5"
          >
            {showAdd ? <X className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
            {showAdd ? 'Cancel' : 'Add API'}
          </button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-400/40 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-200 flex items-center gap-2"
        >
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {savedNotice && (
        <div
          role="status"
          className="rounded-xl border border-emerald-400/40 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-200 flex items-center justify-between gap-2"
        >
          <span className="inline-flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            {savedNotice}
          </span>
          <button
            type="button"
            onClick={() => setSavedNotice(null)}
            aria-label="Dismiss saved confirmation"
            className="text-emerald-200/80 hover:text-white"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Add API Integration Form */}
      {showAdd && (
        <form
          onSubmit={handleAddIntegration}
          className="rounded-xl bg-[#07122a]/90 border border-sky-400/30 p-4 space-y-4"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-semibold text-white">Add Agent API Integration</h3>
            <span className="text-[11px] text-slate-400">
              Secrets are read from server-side environment variables only
            </span>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-300 mb-1">
              Name of API
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. OpenAI API or Resend Email"
              className="w-full h-9 px-3 rounded-lg bg-[#050c1d] border border-white/15 text-xs text-white focus:outline-none focus:border-sky-400"
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-300">
                <Globe className="w-3.5 h-3.5 text-sky-300" />
                <span>URL</span>
              </label>
              <span className="inline-flex items-center gap-1 text-[10.5px] font-medium text-sky-300/90">
                <Sparkles className="w-3 h-3" />
                AI auto-generated from Web
              </span>
            </div>
            <div className="flex items-center gap-2">
              <div className="relative flex-1 min-w-0">
                <input
                  type="text"
                  readOnly
                  value={generatedUrl}
                  placeholder={
                    generatingUrl
                      ? 'Searching the web with AI…'
                      : 'Automatically generated from Web once you enter Name of API'
                  }
                  className="w-full h-9 px-3 pr-8 rounded-lg bg-[#050c1d] border border-white/15 text-xs font-mono text-sky-200 placeholder:text-slate-500 focus:outline-none"
                />
                {generatingUrl && (
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-sky-300 absolute right-2.5 top-1/2 -translate-y-1/2" />
                )}
              </div>
              <button
                type="button"
                disabled={!name.trim() || name.trim().length < 2 || generatingUrl}
                onClick={() => void resolveUrlFromWeb(name)}
                className="h-9 px-3 rounded-lg text-[11px] font-medium bg-[#0e1f44] border border-sky-400/35 text-sky-200 hover:bg-sky-500/15 disabled:opacity-50 inline-flex items-center gap-1.5 shrink-0"
              >
                <Sparkles className="w-3.5 h-3.5" />
                {generatingUrl ? 'Searching…' : generatedUrl ? 'Regenerate' : 'Generate from Web'}
              </button>
            </div>

            {urlError && (
              <p className="text-[11px] text-amber-200 inline-flex items-start gap-1.5">
                <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-amber-300" />
                <span>{urlError}</span>
              </p>
            )}

            {urlSources.length > 0 && (
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-0.5">
                <span className="text-[10.5px] text-slate-400">Sources:</span>
                {urlSources.map((source) => {
                  let safeHref = '';
                  try {
                    const parsed = new URL(source.url);
                    if (parsed.protocol === 'https:') safeHref = parsed.toString();
                  } catch {
                    safeHref = '';
                  }
                  if (!safeHref) return null;
                  return (
                    <a
                      key={safeHref}
                      href={safeHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[10.5px] text-sky-300 hover:text-sky-200 underline decoration-sky-400/40 inline-flex items-center gap-1 max-w-[200px] truncate"
                    >
                      <span className="truncate">{source.title}</span>
                      <ExternalLink className="w-2.5 h-2.5 shrink-0" />
                    </a>
                  );
                })}
              </div>
            )}
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-300 mb-1">
              Secret Environment Variable Name (optional — configure its value in Settings → Secrets)
            </label>
            <input
              type="text"
              value={envVarName}
              onChange={(e) => setEnvVarName(e.target.value.toUpperCase())}
              placeholder={
                suggestEnvVarName(name) || 'e.g. OPENAI_API_KEY, RESEND_API_KEY, STRIPE_SECRET_KEY'
              }
              className={`w-full h-9 px-3 rounded-lg bg-[#050c1d] border text-xs font-mono text-amber-200 focus:outline-none focus:border-sky-400 ${
                isValidEnvVarName(envVarName) ? 'border-white/15' : 'border-rose-400/70'
              }`}
            />
            {!isValidEnvVarName(envVarName) && (
              <p className="text-[11px] text-rose-300 mt-1">
                Must be UPPER_SNAKE_CASE ending in _KEY, _TOKEN, _SECRET, _PAT, or _APIKEY — paste only the variable name, not a CLI command.
              </p>
            )}
          </div>

          {agents.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-[11px] font-medium text-slate-300">Assign to Agents</p>
              <div className="flex flex-wrap gap-1.5">
                {agents.map((agent) => {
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
                      className={`px-2.5 py-1 rounded-md text-[11px] font-medium border transition-colors ${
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
            </div>
          )}

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                resetAddForm();
                setShowAdd(false);
              }}
              className="px-3.5 py-2 rounded-lg text-xs text-slate-300 hover:text-white"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving || !name.trim()}
              className="px-4 py-2 rounded-lg text-xs font-semibold bg-gradient-to-r from-blue-600 to-sky-500 text-white hover:brightness-110 disabled:opacity-50 inline-flex items-center gap-1.5"
            >
              {saving ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  Saving…
                </>
              ) : (
                <>
                  Add &amp; Save
                </>
              )}
            </button>
          </div>
        </form>
      )}

      {/* Integrations List */}
      {loading ? (
        <div className="py-8 text-center text-xs text-slate-400 flex items-center justify-center gap-2">
          <Loader2 className="w-4 h-4 animate-spin text-sky-300" />
          Loading API integrations…
        </div>
      ) : integrations.length === 0 ? (
        <div className="py-8 text-center text-xs text-slate-400">
          No API integrations added yet. Click <span className="text-sky-300 font-semibold">Add API</span> to connect an endpoint for your agents.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
          {integrations.map((item) => {
            const badge = STATUS_BADGE[item.lastStatus];
            const isChecking = checkingId === item.id || checkingAll;
            return (
              <article
                key={item.id}
                className="rounded-xl bg-[#07122a]/80 border border-white/[0.08] p-4 flex flex-col gap-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-bold text-white truncate">{item.name}</h3>
                      <span className="text-[11px] text-slate-400">{item.category}</span>
                    </div>
                    {item.endpointUrl && (
                      <p className="text-[11px] font-mono text-slate-400 truncate mt-0.5">
                        {item.endpointUrl}
                      </p>
                    )}
                  </div>

                  <span
                    className={`px-2.5 py-1 rounded-md border text-[10.5px] font-semibold inline-flex items-center gap-1 shrink-0 ${badge.className}`}
                  >
                    {isChecking ? (
                      <>
                        <Loader2 className="w-3 h-3 animate-spin" />
                        Checking
                      </>
                    ) : item.lastStatus === 'working' ? (
                      <>
                        <CheckCircle2 className="w-3 h-3" />
                        {badge.label}
                      </>
                    ) : (
                      <>
                        <Activity className="w-3 h-3" />
                        {badge.label}
                      </>
                    )}
                  </span>
                </div>

                {/* Env Var & Health Metrics */}
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] rounded-lg bg-[#050c1d] border border-white/[0.06] px-3 py-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <KeyRound className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                    {item.id === 'api-freellmapi' && (
                      <span className="text-slate-400 shrink-0">Unified API Key:</span>
                    )}
                    <span className="font-mono text-amber-200 truncate">
                      {item.authScheme === 'none' ? 'No Auth' : item.envVarName}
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
                  <div className="flex items-center gap-2 font-mono text-slate-400 shrink-0">
                    {typeof item.lastLatencyMs === 'number' && (
                      <span className="text-sky-300">{item.lastLatencyMs}ms</span>
                    )}
                    {item.lastCheckedAt && <span>{item.lastCheckedAt}</span>}
                  </div>
                </div>

                {item.lastMessage && (
                  <p
                    className={`text-[11px] leading-snug ${
                      item.lastStatus === 'working'
                        ? 'text-emerald-300'
                        : item.lastStatus === 'missing-secret'
                        ? 'text-amber-200'
                        : 'text-rose-300'
                    }`}
                  >
                    {item.lastMessage}
                  </p>
                )}

                {/* Assigned Agents */}
                {agents.length > 0 && (
                  <div className="space-y-1">
                    <p className="text-[10.5px] text-slate-400 inline-flex items-center gap-1">
                      <Bot className="w-3 h-3 text-sky-300" />
                      Used by Agents
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {agents.map((agent) => {
                        const active = item.assignedAgentIds.includes(agent.id);
                        return (
                          <button
                            key={agent.id}
                            type="button"
                            onClick={() => void handleToggleAgent(item, agent.id)}
                            className={`px-2 py-0.5 rounded text-[10.5px] font-medium border transition-colors ${
                              active
                                ? 'bg-sky-500/15 border-sky-400/40 text-sky-200'
                                : 'bg-[#050c1d] border-white/10 text-slate-500 hover:text-slate-200'
                            }`}
                          >
                            {agent.name}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {item.remoteStorage && (
                  <p
                    className={`text-[10.5px] leading-snug inline-flex items-start gap-1.5 ${
                      item.remoteStorage.synced ? 'text-emerald-300/90' : 'text-amber-200/90'
                    }`}
                  >
                    <CloudUpload className="w-3 h-3 shrink-0 mt-0.5" />
                    <span>
                      {item.remoteStorage.synced
                        ? `${item.remoteStorage.target} synced${
                            item.remoteStorage.lastSyncedAt ? ` · ${item.remoteStorage.lastSyncedAt}` : ''
                          }`
                        : `${item.remoteStorage.target}: ${item.remoteStorage.message || 'Not synced yet'}`}
                    </span>
                  </p>
                )}

                <div className="flex items-center justify-end gap-1.5 pt-2 border-t border-white/[0.06]">
                  <button
                    type="button"
                    disabled={syncingId === item.id}
                    onClick={() => void handleSyncOne(item.id)}
                    className="px-2.5 py-1 rounded-md text-[11px] font-medium bg-[#0e1f44] border border-sky-400/25 text-sky-200 hover:bg-sky-500/15 disabled:opacity-50 inline-flex items-center gap-1"
                  >
                    {syncingId === item.id ? (
                      <Loader2 className="w-3 h-3 animate-spin" />
                    ) : (
                      <CloudUpload className="w-3 h-3" />
                    )}
                    {item.remoteStorage?.synced ? 'Re-sync' : 'Sync Storage'}
                  </button>
                  {item.endpointUrl && (
                    <button
                      type="button"
                      disabled={isChecking}
                      onClick={() => void handleCheckOne(item.id)}
                      className="px-2.5 py-1 rounded-md text-[11px] font-medium bg-[#0e1f44] border border-white/15 text-slate-200 hover:bg-white/10 disabled:opacity-50 inline-flex items-center gap-1"
                    >
                      <RefreshCw className={`w-3 h-3 ${isChecking ? 'animate-spin' : ''}`} />
                      Check Now
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => void handleDelete(item.id)}
                    aria-label={`Remove ${item.name}`}
                    className="p-1.5 rounded-md text-slate-400 hover:text-rose-300 hover:bg-rose-500/15"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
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
