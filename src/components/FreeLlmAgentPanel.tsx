import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  Bot,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  ExternalLink,
  FileSpreadsheet,
  Globe,
  KeyRound,
  Lock,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type {
  AgentRecord,
  DiscoveredApiKeyRow,
  DiscoveredApisSheetConfig,
  FreeLlmAgenticStep,
  FreeLlmDiscoveryRecord,
  FreeLlmResolvedModel,
  FreeLlmScanResult,
  FreeLlmSheetSyncResult,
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
  const [harvesterMeta, setHarvesterMeta] = useState<{
    id: string;
    name: string;
    codename: string;
    role: string;
  }>({ id: 'ag-harvester', name: 'The Reaper', codename: 'claw-api-01', role: 'Research' });
  const [resolvedModel, setResolvedModel] = useState<FreeLlmResolvedModel | null>(null);
  const [sheetSync, setSheetSync] = useState<FreeLlmSheetSyncResult | null>(null);
  const [agenticSteps, setAgenticSteps] = useState<FreeLlmAgenticStep[]>([]);
  const [writeWebhookUrl, setWriteWebhookUrl] = useState('');
  const [writeWebhookConfigured, setWriteWebhookConfigured] = useState(false);
  const [showSheetSetup, setShowSheetSetup] = useState(false);
  const [savingWebhook, setSavingWebhook] = useState(false);
  const [savingSheet, setSavingSheet] = useState(false);
  const [copiedTsv, setCopiedTsv] = useState(false);
  const [copiedScript, setCopiedScript] = useState(false);
  const [discoveredApiRows, setDiscoveredApiRows] = useState<DiscoveredApiKeyRow[]>([]);
  const [discoveredApisSheetConfig, setDiscoveredApisSheetConfig] = useState<DiscoveredApisSheetConfig | null>(null);
  const [fetchingDiscoveredSheet, setFetchingDiscoveredSheet] = useState(false);
  const [showAddDiscoveredRow, setShowAddDiscoveredRow] = useState(false);
  const [newApiKeyName, setNewApiKeyName] = useState('');
  const [newApiKeyValue, setNewApiKeyValue] = useState('');
  const [newApiDescription, setNewApiDescription] = useState('');
  const [addingDiscoveredRow, setAddingDiscoveredRow] = useState(false);
  const [deletingDiscoveredId, setDeletingDiscoveredId] = useState<number | null>(null);

  const [loading, setLoading] = useState(true);
  const [scanning, setScanning] = useState(false);
  const [registeringId, setRegisteringId] = useState<string | null>(null);
  const [registeringAll, setRegisteringAll] = useState(false);
  const [focus, setFocus] = useState('');
  const [autoRegister, setAutoRegister] = useState(true);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selectedAgentIds, setSelectedAgentIds] = useState<string[]>(() => {
    const harvester = agents.find((a) => a.id === 'ag-harvester');
    if (harvester) return [harvester.id];
    return agents.slice(0, 1).map((a) => a.id);
  });

  useEffect(() => {
    if (agents.some((a) => a.id === 'ag-harvester')) {
      setSelectedAgentIds((prev) =>
        prev.includes('ag-harvester') ? prev : ['ag-harvester', ...prev]
      );
    }
  }, [agents]);

  const applyServerPayload = useCallback((data: FreeLlmScanResult) => {
    if (Array.isArray(data.discoveries)) setDiscoveries(data.discoveries);
    if (Array.isArray(data.sources)) setSources(data.sources);
    setLastScannedAt(data.scannedAt);
    setLastQuery(data.query);
    if (data.agent) setHarvesterMeta(data.agent);
    if (data.resolvedModel) setResolvedModel(data.resolvedModel);
    if (data.sheetSync) setSheetSync(data.sheetSync);
    if (Array.isArray(data.agenticSteps)) setAgenticSteps(data.agenticSteps);
    if (typeof data.writeWebhookConfigured === 'boolean') {
      setWriteWebhookConfigured(data.writeWebhookConfigured);
    }
    if (typeof data.writeWebhookUrl === 'string') {
      setWriteWebhookUrl(data.writeWebhookUrl);
    }
    if (Array.isArray(data.discoveredApiRows)) {
      setDiscoveredApiRows(data.discoveredApiRows);
    }
    if (data.discoveredApisSheetConfig) {
      setDiscoveredApisSheetConfig(data.discoveredApisSheetConfig);
    }
  }, []);

  const loadDiscoveries = useCallback(async () => {
    try {
      const res = await fetch('/api/free-llm-agent');
      if (!res.ok) return;
      const data = (await res.json()) as FreeLlmScanResult;
      applyServerPayload(data);
    } catch {
      // Keep UI responsive
    } finally {
      setLoading(false);
    }
  }, [applyServerPayload]);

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
        setError(data.error || 'Could not complete Free LLM API discovery.');
        return;
      }
      applyServerPayload(data);

      const added = typeof data.autoRegisteredCount === 'number' ? data.autoRegisteredCount : 0;
      const modelLabel = data.resolvedModel
        ? `${data.resolvedModel.provider} (${data.resolvedModel.keyName})`
        : 'API Integrations';
      const sheetNote = data.sheetSync?.written
        ? data.sheetSync.appendedCount > 0
          ? ` Appended ${data.sheetSync.appendedCount} new row(s) to Google Sheet (existing rows preserved).`
          : ' Google Sheet already up to date (0 rows overwritten).'
        : data.sheetSync && data.sheetSync.appendedCount > 0
          ? ` Staged ${data.sheetSync.appendedCount} new row(s) starting at empty Row ${data.sheetSync.targetStartRow}.`
          : '';
      setStatusMessage(
        `${data.agent?.name ?? harvesterMeta.name} finished via ${modelLabel}: ${data.discoveries.length} APIs found, ${added} registered.${sheetNote}`
      );
      onIntegrationsChanged?.();
    } catch {
      setError('Could not reach the Free LLM Discovery Agent service.');
    } finally {
      setScanning(false);
    }
  };

  const handleSaveToSheet = async () => {
    setSavingSheet(true);
    setError(null);
    setStatusMessage(null);
    try {
      const res = await fetch('/api/free-llm-agent/save-to-sheet', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ assignedAgentIds: selectedAgentIds }),
      });
      const data = (await res.json()) as { sheetSync?: FreeLlmSheetSyncResult; error?: string };
      if (!res.ok || !data.sheetSync) {
        setError(data.error || 'Could not prepare Google Sheet append.');
        return;
      }
      setSheetSync(data.sheetSync);
      setStatusMessage(data.sheetSync.message);
      void refreshDiscoveredApiRows();
      onIntegrationsChanged?.();
    } catch {
      setError('Could not reach the Google Sheet sync endpoint.');
    } finally {
      setSavingSheet(false);
    }
  };

  const refreshDiscoveredApiRows = useCallback(async () => {
    try {
      const res = await fetch('/api/free-llm-agent/discovered-apis');
      if (!res.ok) return;
      const data = (await res.json()) as {
        rows?: DiscoveredApiKeyRow[];
        sheetConfig?: DiscoveredApisSheetConfig;
      };
      if (Array.isArray(data.rows)) setDiscoveredApiRows(data.rows);
      if (data.sheetConfig) setDiscoveredApisSheetConfig(data.sheetConfig);
    } catch {
      // Keep UI responsive
    }
  }, []);

  const handleFetchDiscoveredApisSheet = async () => {
    setFetchingDiscoveredSheet(true);
    setError(null);
    setStatusMessage(null);
    try {
      const res = await fetch('/api/free-llm-agent/discovered-apis/fetch-sheet', {
        method: 'POST',
      });
      const data = (await res.json()) as {
        rows?: DiscoveredApiKeyRow[];
        sheetConfig?: DiscoveredApisSheetConfig;
        message?: string;
        error?: string;
      };
      if (!res.ok) {
        setError(data.error || 'Could not fetch "List of API Discovered" tab.');
        if (data.sheetConfig) setDiscoveredApisSheetConfig(data.sheetConfig);
        return;
      }
      if (Array.isArray(data.rows)) setDiscoveredApiRows(data.rows);
      if (data.sheetConfig) setDiscoveredApisSheetConfig(data.sheetConfig);
      if (data.message) setStatusMessage(data.message);
    } catch {
      setError('Could not reach the List of API Discovered sync endpoint.');
    } finally {
      setFetchingDiscoveredSheet(false);
    }
  };

  const handleAddDiscoveredRow = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = newApiKeyName.trim();
    if (!trimmedName) {
      setError('Enter a name_of_apikey value.');
      return;
    }
    setAddingDiscoveredRow(true);
    setError(null);
    setStatusMessage(null);
    try {
      const res = await fetch('/api/free-llm-agent/discovered-apis', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name_of_apikey: trimmedName,
          api_key_value: newApiKeyValue.trim(),
          description: newApiDescription.trim(),
        }),
      });
      const data = (await res.json()) as {
        rows?: DiscoveredApiKeyRow[];
        error?: string;
      };
      if (!res.ok || !Array.isArray(data.rows)) {
        setError(data.error || 'Could not add row to List of API Discovered.');
        return;
      }
      setDiscoveredApiRows(data.rows);
      setNewApiKeyName('');
      setNewApiKeyValue('');
      setNewApiDescription('');
      setShowAddDiscoveredRow(false);
      setStatusMessage(`Added "${trimmedName}" to List of API Discovered.`);
    } catch {
      setError('Could not reach server to add row.');
    } finally {
      setAddingDiscoveredRow(false);
    }
  };

  const handleDeleteDiscoveredRow = async (id: number) => {
    setDeletingDiscoveredId(id);
    setError(null);
    try {
      const res = await fetch(`/api/free-llm-agent/discovered-apis/${id}`, {
        method: 'DELETE',
      });
      const data = (await res.json()) as { rows?: DiscoveredApiKeyRow[]; error?: string };
      if (!res.ok || !Array.isArray(data.rows)) {
        setError(data.error || 'Could not remove row.');
        return;
      }
      setDiscoveredApiRows(data.rows);
    } catch {
      setError('Could not reach server to remove row.');
    } finally {
      setDeletingDiscoveredId(null);
    }
  };

  const handleSaveWebhook = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingWebhook(true);
    setError(null);
    try {
      const res = await fetch('/api/free-llm-agent/sheet-webhook', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ writeWebhookUrl: writeWebhookUrl.trim() }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        writeWebhookConfigured?: boolean;
        writeWebhookUrl?: string;
        error?: string;
      };
      if (!res.ok) {
        setError(data.error || 'Could not save Google Apps Script URL.');
        return;
      }
      setWriteWebhookConfigured(Boolean(data.writeWebhookConfigured));
      setWriteWebhookUrl(data.writeWebhookUrl || '');
      setStatusMessage(
        data.writeWebhookConfigured
          ? 'Connected append-only Google Sheet writer. Existing rows will never be overwritten.'
          : 'Cleared Google Sheet writer URL.'
      );
    } catch {
      setError('Could not reach server to save writer URL.');
    } finally {
      setSavingWebhook(false);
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
        sheetSync?: FreeLlmSheetSyncResult;
        error?: string;
      };
      if (!res.ok || !data.discovery) {
        setError(data.error || 'Could not register LLM API.');
        return;
      }
      setDiscoveries((prev) =>
        prev.map((row) => (row.id === discovery.id ? data.discovery! : row))
      );
      if (data.sheetSync) setSheetSync(data.sheetSync);
      void refreshDiscoveredApiRows();
      setStatusMessage(
        data.alreadyExisted
          ? `${discovery.name} is already registered in API Integrations.`
          : `Added ${discovery.name} to API Integrations${data.sheetSync?.appendedCount ? ` and queued empty Row ${data.sheetSync.targetStartRow}.` : '.'}`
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
        sheetSync?: FreeLlmSheetSyncResult;
        error?: string;
      };
      if (!res.ok || !Array.isArray(data.discoveries)) {
        setError(data.error || 'Could not register discovered APIs.');
        return;
      }
      setDiscoveries(data.discoveries);
      if (data.sheetSync) setSheetSync(data.sheetSync);
      void refreshDiscoveredApiRows();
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

  const copyPlannedRowsTsv = () => {
    if (!sheetSync?.plannedRows?.length) return;
    const tsv = sheetSync.plannedRows
      .map((r) => `${r.no}\t${r.key}\t${r.value}\t${(r.description || '').replace(/[\t\r\n]+/g, ' ')}`)
      .join('\n');
    navigator.clipboard?.writeText(tsv).catch(() => undefined);
    setCopiedTsv(true);
    window.setTimeout(() => setCopiedTsv(false), 1800);
  };

  const copyAppsScript = () => {
    if (!sheetSync?.appsScriptSnippet) return;
    navigator.clipboard?.writeText(sheetSync.appsScriptSnippet).catch(() => undefined);
    setCopiedScript(true);
    window.setTimeout(() => setCopiedScript(false), 1800);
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
            Powered by agentic worker{' '}
            <span className="text-cyan-300 font-semibold">{harvesterMeta.name}</span>{' '}
            (<span className="font-mono text-slate-300">{harvesterMeta.codename}</span>). Resolves an active model automatically from{' '}
            <span className="text-sky-300 font-medium">API Integrations</span>, searches &amp; scrapes free-tier LLM and utility APIs (News, Weather, Search, Scraping, Email, Currency, Audio, Vector DB, Geo), and appends only new entries into empty rows of{' '}
            <span className="text-emerald-300 font-medium">&ldquo;Environment OpenClaw - LLM&rdquo;</span>.
          </p>
        </div>

        <div className="flex flex-col items-start lg:items-end gap-1 shrink-0 text-[11px]">
          {resolvedModel && (
            <div className="font-mono text-sky-200">
              Model: {resolvedModel.provider} · {resolvedModel.model}{' '}
              <span className="text-slate-400">({resolvedModel.keyName})</span>
            </div>
          )}
          {lastScannedAt && (
            <div className="font-mono text-slate-400">Last scan: {lastScannedAt}</div>
          )}
        </div>
      </div>

      {/* Agentic Execution Loop Summary */}
      {agenticSteps.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          {agenticSteps.map((step, idx) => (
            <div
              key={step.id}
              className="rounded-xl bg-[#061229]/90 border border-white/10 px-3 py-2.5 space-y-1"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-white">
                  {idx + 1}. {step.label}
                </span>
                <span
                  className={`text-[10px] font-mono ${
                    step.status === 'completed'
                      ? 'text-emerald-300'
                      : step.status === 'needs-setup'
                        ? 'text-amber-300'
                        : 'text-slate-400'
                  }`}
                >
                  {step.status === 'completed'
                    ? 'Done'
                    : step.status === 'needs-setup'
                      ? 'Staged'
                      : 'Skipped'}
                </span>
              </div>
              <p className="text-[10.5px] text-slate-400 leading-snug">{step.detail}</p>
            </div>
          ))}
        </div>
      )}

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
                {harvesterMeta.name} Running…
              </>
            ) : (
              <>
                <Globe className="w-3.5 h-3.5" />
                Run {harvesterMeta.name} Scan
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
            <span>Auto-register &amp; append new APIs into empty rows of Google Sheet</span>
          </label>

          {agents.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] text-slate-400 inline-flex items-center gap-1 mr-1">
                <Bot className="w-3 h-3 text-sky-300" />
                Assign to:
              </span>
              {agents.slice(0, 7).map((agent) => {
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

      {/* Google Sheet Append-Only Protection Bar */}
      <div className="rounded-xl bg-[#061229]/90 border border-emerald-400/25 p-3.5 space-y-3">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-2.5">
          <div className="flex items-start gap-2.5 min-w-0">
            <FileSpreadsheet className="w-4 h-4 text-emerald-300 shrink-0 mt-0.5" />
            <div className="min-w-0 space-y-0.5">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="font-semibold text-white">
                  Google Sheet: &ldquo;{sheetSync?.spreadsheetTitle || discoveredApisSheetConfig?.title || 'Environment OpenClaw - LLM'}&rdquo;
                </span>
                <span className="font-mono text-[10.5px] text-emerald-300">
                  Tab: List of API Discovered
                </span>
                <span className="text-[10.5px] text-slate-400">
                  · Append-only (existing rows protected)
                </span>
              </div>
              <p className="text-[11px] text-slate-400">
                {sheetSync
                  ? sheetSync.message
                  : 'New scraped API rows are appended strictly into blank rows (id, name_of_apikey, api_key_value, description) — rows that already contain data are never modified.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {discoveries.length > 0 && (
              <button
                type="button"
                disabled={savingSheet}
                onClick={() => void handleSaveToSheet()}
                className="px-3 py-1.5 rounded-lg text-[11px] font-semibold bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 hover:bg-emerald-500/30 disabled:opacity-50 inline-flex items-center gap-1.5"
              >
                {savingSheet ? (
                  <Loader2 className="w-3 h-3 animate-spin" />
                ) : (
                  <FileSpreadsheet className="w-3 h-3" />
                )}
                Save to Sheet
              </button>
            )}
            {sheetSync?.plannedRows && sheetSync.plannedRows.length > 0 && (
              <button
                type="button"
                onClick={copyPlannedRowsTsv}
                className="px-3 py-1.5 rounded-lg text-[11px] font-medium bg-[#0e1f44] border border-white/15 text-slate-200 hover:bg-white/10 inline-flex items-center gap-1.5"
              >
                {copiedTsv ? (
                  <Check className="w-3 h-3 text-emerald-300" />
                ) : (
                  <Copy className="w-3 h-3" />
                )}
                {copiedTsv ? 'Copied' : `Copy ${sheetSync.plannedRows.length} Row(s)`}
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowSheetSetup((v) => !v)}
              className="px-2.5 py-1.5 rounded-lg text-[11px] font-medium text-sky-300 hover:text-sky-200 inline-flex items-center gap-1"
            >
              <span>{writeWebhookConfigured ? 'Writer Connected' : 'Direct Write Setup'}</span>
              {showSheetSetup ? (
                <ChevronUp className="w-3 h-3" />
              ) : (
                <ChevronDown className="w-3 h-3" />
              )}
            </button>
          </div>
        </div>

        {showSheetSetup && (
          <div className="pt-3 border-t border-white/[0.08] space-y-3">
            <form onSubmit={handleSaveWebhook} className="flex flex-col sm:flex-row gap-2">
              <input
                type="url"
                value={writeWebhookUrl}
                onChange={(e) => setWriteWebhookUrl(e.target.value)}
                placeholder="https://script.google.com/macros/s/.../exec (append-only Web App URL)"
                className="flex-1 h-9 px-3 rounded-lg bg-[#050c1d] border border-white/15 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
              />
              <button
                type="submit"
                disabled={savingWebhook}
                className="h-9 px-3.5 rounded-lg text-xs font-semibold bg-sky-500/20 border border-sky-400/40 text-sky-200 hover:bg-sky-500/30 disabled:opacity-50 shrink-0"
              >
                {savingWebhook ? 'Saving…' : 'Save Writer URL'}
              </button>
            </form>
            {sheetSync?.appsScriptSnippet && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[10.5px] text-slate-400">
                  <span>
                    Paste into <span className="text-slate-200">Extensions → Apps Script</span> on &ldquo;Environment OpenClaw - LLM&rdquo;, deploy as Web App, and paste the URL above:
                  </span>
                  <button
                    type="button"
                    onClick={copyAppsScript}
                    className="text-sky-300 hover:text-sky-200 inline-flex items-center gap-1 shrink-0"
                  >
                    {copiedScript ? <Check className="w-3 h-3 text-emerald-300" /> : <Copy className="w-3 h-3" />}
                    {copiedScript ? 'Copied' : 'Copy Script'}
                  </button>
                </div>
                <pre className="rounded-lg bg-[#040a18] border border-white/10 p-2.5 text-[10px] font-mono text-slate-300 overflow-x-auto max-h-40">
                  {sheetSync.appsScriptSnippet}
                </pre>
              </div>
            )}
          </div>
        )}
      </div>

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

      {/* List of API Discovered Table */}
      <div className="rounded-xl bg-[#061229]/90 border border-white/10 overflow-hidden">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 px-4 py-3 border-b border-white/[0.08]">
          <div className="space-y-0.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-semibold text-white">List of API Discovered</h3>
              <span className="text-[11px] font-mono text-sky-300 tabular-nums">
                {discoveredApiRows.length} {discoveredApiRows.length === 1 ? 'row' : 'rows'}
              </span>
              {discoveredApisSheetConfig?.sheetSynced && (
                <span className="text-[10.5px] font-mono text-emerald-300">
                  · Synced{discoveredApisSheetConfig.lastSheetSyncedAt ? ` ${discoveredApisSheetConfig.lastSheetSyncedAt}` : ''}
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-400">
              {discoveredApisSheetConfig?.lastSheetSyncMessage ||
                'Displays only scraped and searched results from the Free LLM API Discovery Agent (columns: id, name_of_apikey, api_key_value, description).'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={fetchingDiscoveredSheet}
              onClick={() => void handleFetchDiscoveredApisSheet()}
              className="px-3 py-1.5 rounded-lg text-[11px] font-semibold bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 hover:bg-emerald-500/30 disabled:opacity-50 inline-flex items-center gap-1.5"
            >
              <RefreshCw className={`w-3 h-3 ${fetchingDiscoveredSheet ? 'animate-spin' : ''}`} />
              {fetchingDiscoveredSheet ? 'Syncing…' : 'Fetch & Sync'}
            </button>
            <button
              type="button"
              onClick={() => setShowAddDiscoveredRow((v) => !v)}
              className="px-3 py-1.5 rounded-lg text-[11px] font-medium bg-[#0e1f44] border border-white/15 text-slate-200 hover:bg-white/10 inline-flex items-center gap-1.5"
            >
              <Plus className="w-3 h-3" />
              Add Row
            </button>
          </div>
        </div>

        {showAddDiscoveredRow && (
          <form
            onSubmit={handleAddDiscoveredRow}
            className="grid grid-cols-1 md:grid-cols-12 gap-2 px-4 py-3 bg-[#050c1d]/80 border-b border-white/[0.08]"
          >
            <input
              type="text"
              value={newApiKeyName}
              onChange={(e) => setNewApiKeyName(e.target.value)}
              placeholder="name_of_apikey (e.g. GROQ_API_KEY)"
              className="md:col-span-3 h-9 px-3 rounded-lg bg-[#07122a] border border-white/15 text-xs font-mono text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
            />
            <input
              type="password"
              value={newApiKeyValue}
              onChange={(e) => setNewApiKeyValue(e.target.value)}
              placeholder="api_key_value (optional, masked)"
              autoComplete="off"
              className="md:col-span-3 h-9 px-3 rounded-lg bg-[#07122a] border border-white/15 text-xs font-mono text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
            />
            <input
              type="text"
              value={newApiDescription}
              onChange={(e) => setNewApiDescription(e.target.value)}
              placeholder="description (free tier, usage, dashboard module)"
              className="md:col-span-4 h-9 px-3 rounded-lg bg-[#07122a] border border-white/15 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
            />
            <button
              type="submit"
              disabled={addingDiscoveredRow}
              className="md:col-span-2 h-9 px-3.5 rounded-lg text-xs font-semibold bg-sky-500/20 border border-sky-400/40 text-sky-200 hover:bg-sky-500/30 disabled:opacity-50 shrink-0"
            >
              {addingDiscoveredRow ? 'Saving…' : 'Save Row'}
            </button>
          </form>
        )}

        <div className="overflow-x-auto max-h-[540px] overflow-y-auto">
          <table className="w-full text-xs border-collapse min-w-[780px]">
            <thead className="sticky top-0 z-10">
              <tr className="bg-[#050c1d] border-b border-white/[0.08] text-slate-300">
                <th className="py-2.5 px-3 font-semibold text-center whitespace-nowrap w-14">
                  id
                </th>
                <th className="py-2.5 px-3 font-semibold text-center whitespace-nowrap w-56">
                  name_of_apikey
                </th>
                <th className="py-2.5 px-3 font-semibold text-center whitespace-nowrap w-64">
                  api_key_value
                </th>
                <th className="py-2.5 px-3 font-semibold text-center whitespace-nowrap">
                  description
                </th>
              </tr>
            </thead>
            <tbody>
              {discoveredApiRows.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-6 px-4 text-center text-[11.5px] text-slate-400">
                    No scraped results yet. Click{' '}
                    <span className="text-sky-300 font-medium">Run {harvesterMeta.name} Scan</span>{' '}
                    to populate <span className="text-slate-200 font-medium">List of API Discovered</span> with live searched &amp; scraped content.
                  </td>
                </tr>
              ) : (
                discoveredApiRows.map((row) => (
                  <tr
                    key={row.id}
                    className="border-b border-white/[0.05] last:border-b-0 hover:bg-white/[0.02] align-top"
                  >
                    <td className="py-2.5 px-3 text-center font-mono text-slate-300 tabular-nums whitespace-nowrap">
                      {row.id}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-sky-200 break-all">
                      {row.name_of_apikey}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-slate-300 break-all">
                      <span className="inline-flex items-center gap-1.5 min-w-0 break-all">
                        {row.hasValue && <Lock className="w-3 h-3 text-emerald-300 shrink-0" />}
                        <span className={row.hasValue ? 'text-emerald-200' : 'text-slate-400 text-[11px]'}>
                          {row.api_key_value_masked || '—'}
                        </span>
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-slate-300 leading-relaxed">
                      <div className="flex items-start justify-between gap-2">
                        <span className="min-w-0">{row.description || <span className="text-slate-500">—</span>}</span>
                        <button
                          type="button"
                          disabled={deletingDiscoveredId === row.id}
                          onClick={() => void handleDeleteDiscoveredRow(row.id)}
                          aria-label={`Remove ${row.name_of_apikey}`}
                          className="p-1 rounded text-slate-500 hover:text-rose-300 hover:bg-rose-500/15 disabled:opacity-50 shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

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
            Click <span className="text-sky-300 font-semibold">Run {harvesterMeta.name} Scan</span> to resolve a model from API Integrations, scrape live free-tier LLM docs, register them, and append only to empty rows in Google Sheet.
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
                          title="Copy key name"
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
