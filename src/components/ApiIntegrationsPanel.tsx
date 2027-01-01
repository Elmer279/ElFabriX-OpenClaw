import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Bot,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  CloudUpload,
  Copy,
  Database,
  FileSpreadsheet,
  KeyRound,
  Loader2,
  Plug,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type { AgentRecord, EnvKeyValueRow, EnvSheetConfig } from '../types';
import { AddApiIntegrationTable } from './AddApiIntegrationTable';

interface ApiIntegrationsPanelProps {
  agents?: AgentRecord[];
  refreshToken?: number;
  onEnvRowsChanged?: () => void;
}

type KeyStatusFilter = 'all' | 'configured' | 'unset';

function suggestAgentsForEnvKey(key: string, agents: AgentRecord[]): string[] {
  const upper = key.trim().toUpperCase();
  const availableIds = new Set(agents.map((a) => a.id));
  const pick = (ids: string[]) => ids.filter((id) => availableIds.has(id));

  let preferred: string[];
  if (upper === 'GEMINI_API_KEY1') {
    preferred = ['ag-the-master', 'ag-harvester', 'ag-atlas', 'ag-delta', 'ag-kestrel', 'ag-marrow', 'ag-quill', 'ag-marites', 'ag-mayweather'];
  } else if (upper === 'GEMINI_API_KEY2') {
    preferred = ['ag-yoda', 'ag-fixer', 'ag-marites', 'ag-harvester', 'ag-vesper', 'ag-harbor', 'ag-scout-single', 'ag-scout-multi'];
  } else if (upper === 'GEMINI_API_KEY3') {
    preferred = ['ag-mayweather', 'ag-sable', 'ag-cinder', 'ag-lumen', 'ag-store-review', 'ag-store-deploy'];
  } else if (upper.startsWith('GEMINI_') || upper.startsWith('OPENAI_') || upper.startsWith('ANTHROPIC_') || upper.startsWith('GROQ_') || upper.startsWith('NVDIA_') || upper.startsWith('NVIDIA_') || upper.startsWith('FREELLMAPI_') || upper.startsWith('OPENROUTER_') || upper.startsWith('MISTRAL_') || upper.startsWith('DEEPSEEK_')) {
    preferred = ['ag-the-master', 'ag-yoda', 'ag-fixer', 'ag-marites', 'ag-mayweather', 'ag-harvester', 'ag-atlas', 'ag-delta', 'ag-kestrel', 'ag-vesper', 'ag-quill'];
  } else if (upper.startsWith('COHERE_') || upper.startsWith('FIRECRAWL_') || upper.startsWith('PERPLEXITY_') || upper.startsWith('SERPER_')) {
    preferred = ['ag-the-master', 'ag-marites', 'ag-mayweather', 'ag-harvester', 'ag-atlas', 'ag-vesper', 'ag-harbor', 'ag-scout-single', 'ag-scout-multi'];
  } else if (upper.startsWith('AGNES_')) {
    preferred = ['ag-harvester', 'ag-atlas', 'ag-delta', 'ag-quill', 'ag-vesper'];
  } else if (upper.startsWith('BLAZE')) {
    preferred = ['ag-kestrel', 'ag-marrow', 'ag-sable', 'ag-lumen'];
  } else if (upper.startsWith('SUPABASE_')) {
    preferred = ['ag-the-master', 'ag-atlas', 'ag-kestrel', 'ag-marrow', 'ag-sable', 'ag-cinder', 'ag-lumen', 'ag-store-deploy'];
  } else if (upper.startsWith('TELEGRAM_')) {
    preferred = ['ag-the-master', 'ag-yoda', 'ag-fixer', 'ag-atlas', 'ag-sable', 'ag-lumen'];
  } else if (upper.startsWith('GITHUB_') || upper.startsWith('HOSTINGER_')) {
    preferred = ['ag-yoda', 'ag-fixer', 'ag-kestrel', 'ag-marrow', 'ag-store-deploy'];
  } else if (upper.startsWith('STRIPE_') || upper.startsWith('RESEND_')) {
    preferred = ['ag-the-master', 'ag-atlas', 'ag-sable', 'ag-lumen'];
  } else if (upper.startsWith('GOOGLE_CLOUD_')) {
    preferred = ['ag-the-master', 'ag-harvester', 'ag-atlas', 'ag-delta'];
  } else {
    preferred = ['ag-the-master', 'ag-harvester', 'ag-atlas', 'ag-delta'];
  }

  const picked = pick(preferred);
  return picked.length > 0 ? picked : agents.slice(0, 2).map((a) => a.id);
}

export function ApiIntegrationsPanel({
  agents = [],
  refreshToken = 0,
  onEnvRowsChanged,
}: ApiIntegrationsPanelProps) {
  const [envRows, setEnvRows] = useState<EnvKeyValueRow[]>([]);
  const [envSheetConfig, setEnvSheetConfig] = useState<EnvSheetConfig>({
    title: 'Environment OpenClaw - LLM',
    tabName: 'LLM',
    spreadsheetUrl: '',
    sheetSynced: false,
    supabaseSynced: false,
  });
  const [supabaseHost, setSupabaseHost] = useState('Supabase');
  const [supabaseConfigured, setSupabaseConfigured] = useState(false);

  const [loading, setLoading] = useState(true);
  const [fetchingSheet, setFetchingSheet] = useState(false);
  const [syncingSupabase, setSyncingSupabase] = useState(false);
  const [deletingNo, setDeletingNo] = useState<number | null>(null);
  const [connectingNo, setConnectingNo] = useState<number | null>(null);
  const [savingAgentsNo, setSavingAgentsNo] = useState<number | null>(null);
  const [editingAgentsNo, setEditingAgentsNo] = useState<number | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [showAdd, setShowAdd] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<KeyStatusFilter>('all');

  const agentById = useMemo(
    () => new Map(agents.map((a) => [a.id, a])),
    [agents]
  );

  const loadEnvRows = useCallback(async () => {
    try {
      const res = await fetch('/api/api-integrations/env-rows');
      if (!res.ok) return;
      const data = (await res.json()) as {
        rows?: EnvKeyValueRow[];
        sheetConfig?: EnvSheetConfig;
        supabaseConfigured?: boolean;
        supabaseHost?: string;
      };
      if (Array.isArray(data.rows)) {
        setEnvRows(data.rows);
      }
      if (data.sheetConfig) setEnvSheetConfig(data.sheetConfig);
      if (typeof data.supabaseConfigured === 'boolean') {
        setSupabaseConfigured(data.supabaseConfigured);
      }
      if (data.supabaseHost) setSupabaseHost(data.supabaseHost);
    } catch {
      setError('Could not load API Integrations.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadEnvRows();
  }, [loadEnvRows, refreshToken]);

  const addedRows = useMemo(
    () =>
      envRows
        .filter((r) => r.key.trim().length > 0)
        .sort((a, b) => a.no - b.no),
    [envRows]
  );

  const configuredCount = addedRows.filter((r) => r.hasValue).length;
  const unsetCount = addedRows.length - configuredCount;

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return addedRows.filter((r) => {
      if (statusFilter === 'configured' && !r.hasValue) return false;
      if (statusFilter === 'unset' && r.hasValue) return false;
      if (q) {
        const assignedNames = (r.assignedAgentIds ?? [])
          .map((id) => agentById.get(id)?.name.toLowerCase() ?? '')
          .join(' ');
        return (
          r.key.toLowerCase().includes(q) ||
          `#${r.no}`.includes(q) ||
          String(r.no) === q ||
          assignedNames.includes(q)
        );
      }
      return true;
    });
  }, [addedRows, search, statusFilter, agentById]);

  const persistRowAgents = async (rowNo: number, nextAgentIds: string[]) => {
    const previous = envRows.find((r) => r.no === rowNo)?.assignedAgentIds ?? [];
    setEnvRows((prev) =>
      prev.map((r) =>
        r.no === rowNo ? { ...r, assignedAgentIds: nextAgentIds } : r
      )
    );
    setSavingAgentsNo(rowNo);
    setError(null);
    try {
      const res = await fetch(
        `/api/api-integrations/env-rows/${encodeURIComponent(String(rowNo))}/agents`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ assignedAgentIds: nextAgentIds }),
        }
      );
      if (!res.ok) {
        setEnvRows((prev) =>
          prev.map((r) =>
            r.no === rowNo ? { ...r, assignedAgentIds: previous } : r
          )
        );
        setError('Could not save agent assignments for this API.');
        return;
      }
      const data = (await res.json()) as { row?: EnvKeyValueRow };
      if (data.row) {
        setEnvRows((prev) =>
          prev.map((r) => (r.no === rowNo ? { ...r, ...data.row } : r))
        );
        onEnvRowsChanged?.();
      }
    } catch {
      setEnvRows((prev) =>
        prev.map((r) =>
          r.no === rowNo ? { ...r, assignedAgentIds: previous } : r
        )
      );
      setError('Could not reach the server to save agent assignments.');
    } finally {
      setSavingAgentsNo(null);
    }
  };

  const handleToggleAgent = (row: EnvKeyValueRow, agentId: string) => {
    const current = row.assignedAgentIds ?? [];
    const next = current.includes(agentId)
      ? current.filter((id) => id !== agentId)
      : [...current, agentId];
    void persistRowAgents(row.no, next);
  };

  const handleAutoAssignAll = async () => {
    setError(null);
    setSavedNotice(null);
    try {
      const res = await fetch('/api/api-integrations/env-rows/auto-assign-agents', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ overwrite: true }),
      });
      if (!res.ok) {
        setError('Could not auto-select agents.');
        return;
      }
      const data = (await res.json()) as { rows?: EnvKeyValueRow[]; updatedCount?: number };
      if (Array.isArray(data.rows)) {
        setEnvRows(data.rows);
        onEnvRowsChanged?.();
      }
      setSavedNotice(
        `Automatically selected matching agents for ${data.updatedCount ?? addedRows.length} API(s).`
      );
    } catch {
      setError('Could not reach server to auto-select agents.');
    }
  };

  const handleFetchSheet = async () => {
    if (!envSheetConfig.spreadsheetUrl.trim()) {
      setShowAdd(true);
      setError(
        'Paste the full Google Sheet URL for "Environment OpenClaw - LLM" below, then click Fetch & Sync Sheet.'
      );
      return;
    }
    setFetchingSheet(true);
    setError(null);
    setSavedNotice(null);
    try {
      const res = await fetch('/api/api-integrations/env-rows/fetch-sheet', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          spreadsheetUrl: envSheetConfig.spreadsheetUrl,
          tabName: envSheetConfig.tabName,
          title: envSheetConfig.title,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        rows?: EnvKeyValueRow[];
        sheetConfig?: EnvSheetConfig;
        message?: string;
        error?: string;
      };
      if (!res.ok) {
        if (data.sheetConfig) setEnvSheetConfig(data.sheetConfig);
        setError(data.error || 'Could not fetch Google Sheet.');
        return;
      }
      if (Array.isArray(data.rows)) {
        setEnvRows(data.rows);
        onEnvRowsChanged?.();
      }
      if (data.sheetConfig) setEnvSheetConfig(data.sheetConfig);
      setSavedNotice(data.message || 'Fetched and synchronized rows from Google Sheet.');
    } catch {
      setError('Could not reach the Google Sheet sync endpoint.');
    } finally {
      setFetchingSheet(false);
    }
  };

  const handleSyncSupabase = async () => {
    setSyncingSupabase(true);
    setError(null);
    setSavedNotice(null);
    try {
      const res = await fetch('/api/api-integrations/env-rows/sync-supabase', {
        method: 'POST',
      });
      const data = (await res.json().catch(() => ({}))) as {
        rows?: EnvKeyValueRow[];
        sheetConfig?: EnvSheetConfig;
        supabaseSync?: { synced: boolean; message: string };
      };
      if (!res.ok) {
        setError('Supabase sync failed.');
        return;
      }
      if (Array.isArray(data.rows)) {
        setEnvRows(data.rows);
        onEnvRowsChanged?.();
      }
      if (data.sheetConfig) setEnvSheetConfig(data.sheetConfig);
      if (data.supabaseSync?.message) {
        setSavedNotice(data.supabaseSync.message);
      }
    } catch {
      setError('Could not reach Supabase sync endpoint.');
    } finally {
      setSyncingSupabase(false);
    }
  };

  const handleDeleteRow = async (row: EnvKeyValueRow) => {
    setDeletingNo(row.no);
    setError(null);
    try {
      const res = await fetch(`/api/api-integrations/env-rows/${encodeURIComponent(String(row.no))}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        setEnvRows((prev) => prev.filter((item) => item.no !== row.no));
        if (editingAgentsNo === row.no) setEditingAgentsNo(null);
        onEnvRowsChanged?.();
      } else {
        setError(`Could not remove ${row.key}.`);
      }
    } catch {
      setError(`Could not remove ${row.key}.`);
    } finally {
      setDeletingNo(null);
    }
  };

  const copyKeyName = (keyName: string) => {
    navigator.clipboard?.writeText(keyName).catch(() => undefined);
    setCopiedKey(keyName);
    window.setTimeout(() => setCopiedKey(null), 1600);
  };

  const handleConnectRow = async (row: EnvKeyValueRow) => {
    setConnectingNo(row.no);
    setError(null);
    setSavedNotice(null);
    try {
      const res = await fetch(
        `/api/api-integrations/env-rows/${encodeURIComponent(String(row.no))}/connect`,
        { method: 'POST' }
      );
      const data = (await res.json().catch(() => ({}))) as {
        connected?: boolean;
        rows?: EnvKeyValueRow[];
        error?: string;
      };
      if (Array.isArray(data.rows)) {
        setEnvRows(data.rows);
        onEnvRowsChanged?.();
      }
      if (!res.ok || data.connected === false) {
        if (data.error) setError(data.error);
        return;
      }
      setSavedNotice(`${row.key} Connected.`);
    } catch {
      setError(`Could not connect ${row.key}.`);
    } finally {
      setConnectingNo(null);
    }
  };

  return (
    <section className="panel-surface rounded-2xl p-6 space-y-5">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-white/[0.08] pb-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Plug className="w-4 h-4 text-sky-300" />
            <h2 className="text-base font-bold text-white">API Integrations</h2>
            <span className="text-xs font-mono text-emerald-300 tabular-nums">
              {configuredCount} Configured
            </span>
            {unsetCount > 0 && (
              <span className="text-xs font-mono text-amber-300 tabular-nums">
                · {unsetCount} Unset
              </span>
            )}
          </div>
          <p className="text-xs text-slate-400">
            Displays only the keys added in <span className="text-slate-200 font-medium">API Integrations</span> and synchronized from Google Sheet{' '}
            <span className="text-slate-200 font-medium">&ldquo;{envSheetConfig.title}&rdquo;</span>. Assign which agent(s) use each API below.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void handleAutoAssignAll()}
            className="px-3 py-2 rounded-lg text-xs font-medium bg-[#0e1f44] border border-cyan-400/35 text-cyan-200 hover:bg-cyan-500/15 inline-flex items-center gap-1.5"
          >
            <Sparkles className="w-3.5 h-3.5" />
            Auto-Select Agents
          </button>
          <button
            type="button"
            disabled={fetchingSheet}
            onClick={() => void handleFetchSheet()}
            className="px-3 py-2 rounded-lg text-xs font-semibold bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 hover:bg-emerald-500/30 disabled:opacity-50 inline-flex items-center gap-1.5"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${fetchingSheet ? 'animate-spin' : ''}`} />
            {fetchingSheet ? 'Syncing…' : envSheetConfig.spreadsheetUrl ? 'Fetch & Sync' : 'Connect Sheet'}
          </button>
          <button
            type="button"
            disabled={syncingSupabase}
            onClick={() => void handleSyncSupabase()}
            className="px-3 py-2 rounded-lg text-xs font-medium bg-[#0e1f44] border border-sky-400/35 text-sky-200 hover:bg-sky-500/15 disabled:opacity-50 inline-flex items-center gap-1.5"
          >
            {syncingSupabase ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <CloudUpload className="w-3.5 h-3.5" />
            )}
            Sync Supabase
          </button>
          <button
            type="button"
            onClick={() => setShowAdd((v) => !v)}
            className="px-3.5 py-2 rounded-lg text-xs font-semibold bg-gradient-to-r from-blue-600 to-sky-500 text-white hover:brightness-110 inline-flex items-center gap-1.5"
          >
            {showAdd ? <X className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
            {showAdd ? 'Hide Table' : 'Add API'}
          </button>
        </div>
      </div>

      {/* Sync Status Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl bg-[#061229]/90 border border-white/10 px-3.5 py-2.5 text-[11px]">
        <div className="flex flex-wrap items-center gap-2">
          <FileSpreadsheet className="w-4 h-4 text-emerald-300 shrink-0" />
          <span className="font-semibold text-white">
            {envSheetConfig.title} · {envSheetConfig.tabName}
          </span>
          <span className="font-mono text-[10.5px] text-slate-400">
            Columns: <span className="text-sky-300">id</span> | <span className="text-sky-300">name_of_apikey</span> | <span className="text-sky-300">api_key_value</span>
          </span>
          <span
            className={`px-2 py-0.5 rounded border text-[10px] font-medium ${
              envSheetConfig.sheetSynced
                ? 'bg-emerald-500/15 border-emerald-400/35 text-emerald-200'
                : 'bg-amber-500/15 border-amber-400/35 text-amber-200'
            }`}
          >
            {envSheetConfig.sheetSynced
              ? `Sheet Synced${envSheetConfig.lastSheetSyncedAt ? ` · ${envSheetConfig.lastSheetSyncedAt}` : ''}`
              : 'Not Synced Yet'}
          </span>
        </div>

        <span
          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[10px] font-medium ${
            envSheetConfig.supabaseSynced
              ? 'bg-sky-500/15 border-sky-400/35 text-sky-200'
              : supabaseConfigured
              ? 'bg-sky-500/10 border-sky-400/25 text-sky-300'
              : 'bg-white/[0.06] border-white/15 text-slate-300'
          }`}
        >
          <Database className="w-3 h-3" />
          {envSheetConfig.supabaseSynced
            ? `Supabase Synced${envSheetConfig.lastSupabaseSyncedAt ? ` · ${envSheetConfig.lastSupabaseSyncedAt}` : ''}`
            : `Supabase (${supabaseHost})`}
        </span>
      </div>

      {/* Search & Status Filter Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="relative flex-1 max-w-sm">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter by row #, key name, or agent name..."
            className="w-full h-9 pl-8 pr-3 rounded-lg bg-[#07122a] border border-white/15 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'all', label: `All (${addedRows.length})` },
              { id: 'configured', label: `Configured (${configuredCount})` },
              { id: 'unset', label: `Unset (${unsetCount})` },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setStatusFilter(f.id)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border transition-colors ${
                statusFilter === f.id
                  ? 'bg-sky-500/20 border-sky-400/45 text-white'
                  : 'bg-[#07122a] border-white/10 text-slate-400 hover:text-slate-100'
              }`}
            >
              {f.label}
            </button>
          ))}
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

      {/* Add API Integration Table (id | name_of_apikey | api_key_value) */}
      {showAdd && (
        <AddApiIntegrationTable
          onClose={() => setShowAdd(false)}
          onSaved={(notice) => {
            setSavedNotice(notice);
            void loadEnvRows();
            onEnvRowsChanged?.();
          }}
        />
      )}

      {/* Display ONLY entries added in API Integrations */}
      {loading ? (
        <div className="py-8 text-center text-xs text-slate-400 flex items-center justify-center gap-2">
          <Loader2 className="w-4 h-4 animate-spin text-sky-300" />
          Loading API integrations…
        </div>
      ) : filteredRows.length === 0 ? (
        <div className="py-8 text-center text-xs text-slate-400 rounded-xl bg-[#07122a]/60 border border-dashed border-white/10">
          {addedRows.length === 0 ? (
            <>
              No API integrations added yet. Click{' '}
              <span className="text-sky-300 font-semibold">Add API</span> or{' '}
              <span className="text-emerald-300 font-semibold">Fetch &amp; Sync</span> to populate from your Google Sheet.
            </>
          ) : (
            <>No added API keys match your current search or filter.</>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {filteredRows.map((row) => {
            const assignedIds = row.assignedAgentIds ?? [];
            const assignedAgents = assignedIds
              .map((id) => agentById.get(id))
              .filter((a): a is AgentRecord => Boolean(a));
            const isPickerOpen = editingAgentsNo === row.no;
            const isSavingAgents = savingAgentsNo === row.no;

            return (
              <article
                key={row.no}
                className={`rounded-xl bg-[#07122a]/85 border transition-colors p-4 flex flex-col gap-3 ${
                  isPickerOpen
                    ? 'border-sky-400/45'
                    : 'border-white/[0.08] hover:border-sky-400/25'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="px-1.5 py-0.5 rounded bg-white/[0.06] border border-white/10 font-mono text-[10.5px] text-slate-400 tabular-nums shrink-0">
                      #{row.no}
                    </span>
                    <h3 className="text-xs font-bold font-mono text-amber-200 truncate">
                      {row.key}
                    </h3>
                    <button
                      type="button"
                      onClick={() => copyKeyName(row.key)}
                      title="Copy key name"
                      className="text-slate-400 hover:text-white p-0.5 shrink-0"
                    >
                      {copiedKey === row.key ? (
                        <Check className="w-3 h-3 text-emerald-300" />
                      ) : (
                        <Copy className="w-3 h-3" />
                      )}
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <span
                      className={`px-2 py-0.5 rounded-md border text-[10px] font-semibold shrink-0 ${
                        row.hasValue
                          ? 'bg-emerald-500/15 border-emerald-400/35 text-emerald-300'
                          : 'bg-amber-500/15 border-amber-400/35 text-amber-200'
                      }`}
                    >
                      {row.hasValue ? 'Configured' : 'Unset'}
                    </span>
                    {row.hasValue || row.connected ? (
                      <button
                        type="button"
                        aria-label="Status: Connected"
                        title={
                          row.connected
                            ? 'Live check passed — click to re-verify'
                            : 'Configured — click to run live verification'
                        }
                        disabled={connectingNo === row.no}
                        onClick={() => void handleConnectRow(row)}
                        className="px-2 py-0.5 rounded-md border text-[10px] font-semibold bg-sky-500/15 border-sky-400/35 text-sky-200 hover:bg-sky-500/25 disabled:opacity-50 shrink-0 transition-colors"
                      >
                        {connectingNo === row.no ? 'Checking…' : 'Connected'}
                      </button>
                    ) : (
                      <button
                        type="button"
                        aria-label="Status: Connect"
                        disabled={connectingNo === row.no}
                        onClick={() => void handleConnectRow(row)}
                        className="px-2 py-0.5 rounded-md border text-[10px] font-semibold bg-blue-500/20 border-sky-400/40 text-sky-200 hover:bg-blue-500/35 disabled:opacity-50 shrink-0 transition-colors"
                      >
                        Connect
                      </button>
                    )}
                  </div>
                </div>

                {/* Masked Value */}
                <div className="flex items-center justify-between gap-2 rounded-lg bg-[#050c1d] border border-white/[0.06] px-2.5 py-1.5 text-[11px] font-mono">
                  <span className="inline-flex items-center gap-1.5 min-w-0 truncate">
                    <KeyRound className="w-3 h-3 text-sky-300 shrink-0" />
                    <span className={row.hasValue ? 'text-slate-200 truncate' : 'text-slate-500'}>
                      {row.hasValue ? row.valueMasked : 'Not set'}
                    </span>
                  </span>
                  <button
                    type="button"
                    disabled={deletingNo === row.no}
                    onClick={() => void handleDeleteRow(row)}
                    aria-label={`Remove ${row.key}`}
                    className="p-1 rounded text-slate-500 hover:text-rose-300 hover:bg-rose-500/15 disabled:opacity-40 shrink-0"
                  >
                    {deletingNo === row.no ? (
                      <Loader2 className="w-3 h-3 animate-spin" />
                    ) : (
                      <Trash2 className="w-3 h-3" />
                    )}
                  </button>
                </div>

                {/* Agent Name & Assignment */}
                <div className="space-y-2 pt-1 border-t border-white/[0.06]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-300">
                      <Bot className="w-3.5 h-3.5 text-sky-300 shrink-0" />
                      <span>Agent Name</span>
                      {isSavingAgents && (
                        <Loader2 className="w-3 h-3 animate-spin text-sky-300" />
                      )}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setEditingAgentsNo((prev) => (prev === row.no ? null : row.no))
                      }
                      className="inline-flex items-center gap-1 text-[10.5px] font-medium text-sky-300 hover:text-sky-200"
                    >
                      <span>{isPickerOpen ? 'Done' : 'Configure Agents'}</span>
                      {isPickerOpen ? (
                        <ChevronUp className="w-3 h-3" />
                      ) : (
                        <ChevronDown className="w-3 h-3" />
                      )}
                    </button>
                  </div>

                  {/* Assigned Agent Names */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    {assignedAgents.length > 0 ? (
                      assignedAgents.map((agent) => (
                        <span
                          key={agent.id}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-sky-500/15 border border-sky-400/35 text-[10.5px] font-medium text-sky-100"
                        >
                          {agent.name}
                        </span>
                      ))
                    ) : (
                      <span className="text-[11px] text-slate-500">
                        Unassigned — click Configure Agents to assign
                      </span>
                    )}
                  </div>

                  {/* Expandable Multi-Agent Picker */}
                  {isPickerOpen && agents.length > 0 && (
                    <div className="rounded-lg bg-[#050c1d] border border-white/10 p-2.5 space-y-2">
                      <div className="flex items-center justify-between gap-2 text-[10.5px]">
                        <span className="text-slate-400">
                          Select agent(s) using <span className="font-mono text-amber-200">{row.key}</span>
                        </span>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              void persistRowAgents(
                                row.no,
                                suggestAgentsForEnvKey(row.key, agents)
                              )
                            }
                            className="text-cyan-300 hover:text-cyan-200 inline-flex items-center gap-0.5"
                          >
                            <Sparkles className="w-2.5 h-2.5" />
                            Auto
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              void persistRowAgents(
                                row.no,
                                agents.map((a) => a.id)
                              )
                            }
                            className="text-sky-300 hover:text-sky-200"
                          >
                            All
                          </button>
                          <button
                            type="button"
                            onClick={() => void persistRowAgents(row.no, [])}
                            className="text-slate-400 hover:text-rose-200"
                          >
                            Clear
                          </button>
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {agents.map((agent) => {
                          const active = assignedIds.includes(agent.id);
                          return (
                            <button
                              key={agent.id}
                              type="button"
                              onClick={() => handleToggleAgent(row, agent.id)}
                              className={`px-2 py-1 rounded-md text-[10.5px] font-medium border transition-colors inline-flex items-center gap-1 ${
                                active
                                  ? 'bg-sky-500/20 border-sky-400/50 text-white'
                                  : 'bg-[#07122a] border-white/10 text-slate-400 hover:text-slate-100 hover:border-white/25'
                              }`}
                            >
                              {active && <Check className="w-2.5 h-2.5 text-sky-300" />}
                              <span>{agent.name}</span>
                              <span className="text-[9.5px] text-slate-500">
                                {agent.role}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
