import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  CloudUpload,
  Database,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FileSpreadsheet,
  Loader2,
  Plus,
  RefreshCw,
  Trash2,
  Upload,
} from 'lucide-react';
import type { EnvKeyValueRow, EnvSheetConfig } from '../types';

const SPREADSHEET_ID_RE = /^[a-zA-Z0-9_-]{20,160}$/;

function extractSpreadsheetId(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  if (SPREADSHEET_ID_RE.test(trimmed)) return trimmed;
  try {
    const url = new URL(trimmed);
    if (url.protocol !== 'https:' || url.hostname !== 'docs.google.com') return null;
    const match = url.pathname.match(/\/spreadsheets\/d\/(?:e\/)?([a-zA-Z0-9_-]{20,160})/);
    return match ? match[1] : null;
  } catch {
    return null;
  }
}

interface AddApiIntegrationTableProps {
  onClose: () => void;
  onSaved?: (notice: string) => void;
}

interface EditableEnvRow {
  no: number;
  key: string;
  value: string;
  hasSavedValue: boolean;
  valueMasked: string;
  supabaseSynced?: boolean;
  reveal?: boolean;
}

function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(current);
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current);
  return result.map((c) => c.trim());
}

export function AddApiIntegrationTable({ onClose, onSaved }: AddApiIntegrationTableProps) {
  const [rows, setRows] = useState<EditableEnvRow[]>([
    { no: 1, key: 'GEMINI_API_KEY1', value: '', hasSavedValue: false, valueMasked: '' },
    { no: 2, key: '', value: '', hasSavedValue: false, valueMasked: '' },
    { no: 3, key: '', value: '', hasSavedValue: false, valueMasked: '' },
  ]);
  const [sheetConfig, setSheetConfig] = useState<EnvSheetConfig>({
    title: 'Environment OpenClaw - LLM',
    tabName: 'LLM',
    spreadsheetUrl: '',
    supabaseSynced: false,
  });
  const [supabaseConfigured, setSupabaseConfigured] = useState(false);
  const [supabaseHost, setSupabaseHost] = useState('Supabase');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [fetchingSheet, setFetchingSheet] = useState(false);
  const [syncingSupabase, setSyncingSupabase] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [showAllBlankRows, setShowAllBlankRows] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const hydrateRows = (serverRows: EnvKeyValueRow[]): EditableEnvRow[] => {
    if (!Array.isArray(serverRows) || serverRows.length === 0) {
      return [
        { no: 1, key: 'GEMINI_API_KEY1', value: '', hasSavedValue: false, valueMasked: '' },
        { no: 2, key: '', value: '', hasSavedValue: false, valueMasked: '' },
      ];
    }
    return serverRows.map((r) => ({
      no: r.no,
      key: r.key,
      value: '',
      hasSavedValue: r.hasValue,
      valueMasked: r.valueMasked,
      supabaseSynced: r.supabaseSynced,
    }));
  };

  const loadEnvRows = useCallback(async () => {
    setLoading(true);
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
        const hydrated = hydrateRows(data.rows);
        const maxNo = hydrated.reduce((m, r) => Math.max(m, r.no), 0);
        if (hydrated.every((r) => r.key.trim())) {
          hydrated.push({
            no: maxNo + 1,
            key: '',
            value: '',
            hasSavedValue: false,
            valueMasked: '',
          });
        }
        setRows(hydrated);
      }
      if (data.sheetConfig) setSheetConfig(data.sheetConfig);
      if (typeof data.supabaseConfigured === 'boolean') {
        setSupabaseConfigured(data.supabaseConfigured);
      }
      if (data.supabaseHost) setSupabaseHost(data.supabaseHost);
    } catch {
      setError('Could not load saved Environment OpenClaw - LLM rows.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadEnvRows();
  }, [loadEnvRows]);

  const persistRowsAndSyncSupabase = async (
    rowsToPersist: Array<{ no: number; key: string; value: string }>,
    nextConfig: EnvSheetConfig
  ): Promise<{ message: string; ok: boolean }> => {
    const res = await fetch('/api/api-integrations/env-rows', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        rows: rowsToPersist,
        sheetConfig: {
          title: nextConfig.title.trim() || 'Environment OpenClaw - LLM',
          tabName: nextConfig.tabName.trim() || 'LLM',
          spreadsheetUrl: nextConfig.spreadsheetUrl.trim(),
        },
      }),
    });
    const data = (await res.json().catch(() => ({}))) as {
      rows?: EnvKeyValueRow[];
      sheetConfig?: EnvSheetConfig;
      supabaseSync?: { synced: boolean; target: string; message: string; syncedCount: number };
      error?: string;
    };
    if (!res.ok) {
      return { ok: false, message: data.error || 'Could not save API integration table.' };
    }
    if (Array.isArray(data.rows)) {
      const hydrated = hydrateRows(data.rows);
      const maxNo = hydrated.reduce((m, r) => Math.max(m, r.no), 0);
      hydrated.push({
        no: maxNo + 1,
        key: '',
        value: '',
        hasSavedValue: false,
        valueMasked: '',
      });
      setRows(hydrated);
    }
    if (data.sheetConfig) setSheetConfig(data.sheetConfig);
    return {
      ok: true,
      message: data.supabaseSync?.message || 'Saved locally.',
    };
  };

  const handleFetchGoogleSheet = async () => {
    const urlToFetch = sheetConfig.spreadsheetUrl.trim();
    if (!extractSpreadsheetId(urlToFetch)) {
      setError('Paste a valid full Google Sheet URL for "Environment OpenClaw - LLM" first.');
      return;
    }
    setFetchingSheet(true);
    setError(null);
    setStatusMessage(null);
    try {
      const res = await fetch('/api/api-integrations/env-rows/fetch-sheet', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          spreadsheetUrl: urlToFetch,
          tabName: sheetConfig.tabName.trim() || 'LLM',
          title: sheetConfig.title.trim() || 'Environment OpenClaw - LLM',
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        rows?: EnvKeyValueRow[];
        sheetConfig?: EnvSheetConfig;
        message?: string;
        error?: string;
      };
      if (!res.ok) {
        if (data.sheetConfig) setSheetConfig(data.sheetConfig);
        setError(data.error || 'Could not fetch data from Google Sheet.');
        return;
      }
      if (Array.isArray(data.rows)) {
        const hydrated = hydrateRows(data.rows);
        const maxNo = hydrated.reduce((m, r) => Math.max(m, r.no), 0);
        hydrated.push({
          no: maxNo + 1,
          key: '',
          value: '',
          hasSavedValue: false,
          valueMasked: '',
        });
        setRows(hydrated);
      }
      if (data.sheetConfig) setSheetConfig(data.sheetConfig);
      const msg = data.message || 'Fetched and synchronized rows from Google Sheet.';
      setStatusMessage(msg);
      onSaved?.(msg);
    } catch {
      setError('Could not reach the Google Sheet sync endpoint.');
    } finally {
      setFetchingSheet(false);
    }
  };

  const updateRow = (no: number, patch: Partial<EditableEnvRow>) => {
    setRows((prev) => prev.map((r) => (r.no === no ? { ...r, ...patch } : r)));
  };

  const addRows = (count: number) => {
    setRows((prev) => {
      const next = [...prev];
      let nextNo = next.reduce((m, r) => Math.max(m, r.no), 0) + 1;
      for (let i = 0; i < count && nextNo <= 1000; i++) {
        next.push({
          no: nextNo++,
          key: '',
          value: '',
          hasSavedValue: false,
          valueMasked: '',
        });
      }
      return next;
    });
  };

  const handleDeleteRow = async (row: EditableEnvRow) => {
    setRows((prev) => prev.filter((r) => r.no !== row.no));
    try {
      await fetch(`/api/api-integrations/env-rows/${encodeURIComponent(String(row.no))}`, {
        method: 'DELETE',
      });
    } catch {
      // Keep UI responsive
    }
  };

  const handleCsvImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setStatusMessage(null);
    try {
      const text = await file.text();
      const lines = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
      const byNo = new Map<number, EditableEnvRow>();
      let idIdx = 0;
      let keyIdx = 1;
      let valIdx = 2;
      let checkedHeader = false;
      for (let i = 0; i < lines.length; i++) {
        const line = lines[i].trim();
        if (!line) continue;
        const cols = parseCsvLine(line);
        if (!checkedHeader) {
          const normalized = cols.map((c) => c.trim().toLowerCase().replace(/\s+/g, '_'));
          const foundId = normalized.findIndex((h) => h === 'id' || h === 'no' || h === 'no.');
          const foundKey = normalized.findIndex(
            (h) => h === 'name_of_apikey' || h === 'name_of_api_key' || h === 'key'
          );
          const foundVal = normalized.findIndex(
            (h) => h === 'api_key_value' || h === 'value'
          );
          checkedHeader = true;
          if (foundId !== -1 || foundKey !== -1 || foundVal !== -1) {
            if (foundId !== -1) idIdx = foundId;
            if (foundKey !== -1) keyIdx = foundKey;
            if (foundVal !== -1) valIdx = foundVal;
            continue;
          }
        }
        const col0 = (cols[idIdx] || '').trim();
        const noMatch = col0.match(/(\d+)/);
        const no = noMatch ? Number(noMatch[1]) : NaN;
        if (!Number.isInteger(no) || no < 1 || no > 1000) continue;
        const key = (cols[keyIdx] || '').trim().toUpperCase().replace(/[^A-Z0-9_]/g, '');
        const value = (cols[valIdx] || '').trim();
        if (!key && !value && byNo.size >= 20) continue;
        byNo.set(no, {
          no,
          key,
          value,
          hasSavedValue: false,
          valueMasked: '',
        });
      }
      const parsed = Array.from(byNo.values()).sort((a, b) => a.no - b.no);
      if (parsed.length === 0) {
        setError('No valid id, name_of_apikey, api_key_value rows were found in that CSV file.');
        return;
      }
      setRows((prev) => {
        const byNo = new Map(prev.map((r) => [r.no, r]));
        for (const item of parsed) {
          const existing = byNo.get(item.no);
          byNo.set(item.no, {
            ...item,
            hasSavedValue: existing?.hasSavedValue ?? false,
            valueMasked: existing?.valueMasked ?? '',
            supabaseSynced: existing?.supabaseSynced,
          });
        }
        return Array.from(byNo.values()).sort((a, b) => a.no - b.no);
      });
      const populatedCount = parsed.filter((r) => r.key || r.value).length;
      setStatusMessage(
        `Imported ${parsed.length} row(s) (${populatedCount} populated). Click "Add & Save" to persist and auto-sync to Supabase.`
      );
    } catch {
      setError('Could not read CSV file.');
    } finally {
      e.target.value = '';
    }
  };

  const handleExportTemplateCsv = () => {
    const header = 'id,name_of_apikey,api_key_value';
    const body = rows.map((r) => `${r.no},${r.key},${r.hasSavedValue ? r.valueMasked : ''}`).join('\n');
    const blob = new Blob([`${header}\n${body}\n`], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'Environment_OpenClaw_LLM.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    setError(null);
    setStatusMessage(null);

    const rowsToPersist = rows
      .filter((r) => r.key.trim().length > 0 || r.value.trim().length > 0 || r.hasSavedValue)
      .map((r) => ({
        no: r.no,
        key: r.key.trim().toUpperCase(),
        value: r.value.trim(),
      }));

    try {
      const result = await persistRowsAndSyncSupabase(rowsToPersist, sheetConfig);
      if (!result.ok) {
        setError(result.message);
        return;
      }
      setStatusMessage(result.message);
      onSaved?.(`Saved ${rowsToPersist.length} row(s). ${result.message}`);
    } catch {
      setError('Could not reach the server to save API integration rows.');
    } finally {
      setSaving(false);
    }
  };

  const handleManualSupabaseSync = async () => {
    setSyncingSupabase(true);
    setError(null);
    setStatusMessage(null);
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
        setRows((prev) => {
          const updatedMap = new Map(data.rows!.map((r) => [r.no, r]));
          return prev.map((row) => {
            const match = updatedMap.get(row.no);
            return match
              ? {
                  ...row,
                  hasSavedValue: match.hasValue,
                  valueMasked: match.valueMasked,
                  supabaseSynced: match.supabaseSynced,
                }
              : row;
          });
        });
      }
      if (data.sheetConfig) setSheetConfig(data.sheetConfig);
      if (data.supabaseSync?.message) {
        setStatusMessage(data.supabaseSync.message);
      }
    } catch {
      setError('Could not reach Supabase sync endpoint.');
    } finally {
      setSyncingSupabase(false);
    }
  };

  const visibleRows = showAllBlankRows
    ? rows
    : rows.filter((r, idx) => r.key.trim() || r.value.trim() || r.hasSavedValue || idx < 15);
  const hiddenCount = rows.length - visibleRows.length;
  const populatedCount = rows.filter((r) => r.key.trim()).length;
  const isSheetUrlValid = Boolean(extractSpreadsheetId(sheetConfig.spreadsheetUrl));

  return (
    <form
      onSubmit={(e) => void handleSave(e)}
      className="rounded-xl bg-[#07122a]/90 border border-sky-400/30 p-4 space-y-4"
    >
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 border-b border-white/[0.08] pb-3">
        <div className="space-y-0.5">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-xs font-semibold text-white">Add API Integration</h3>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-500/15 border border-emerald-400/35 text-[10.5px] font-medium text-emerald-200">
              <FileSpreadsheet className="w-3 h-3" />
              {sheetConfig.title} · {sheetConfig.tabName}
            </span>
            <span
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[10.5px] font-medium ${
                sheetConfig.supabaseSynced
                  ? 'bg-sky-500/15 border-sky-400/35 text-sky-200'
                  : 'bg-amber-500/15 border-amber-400/35 text-amber-200'
              }`}
            >
              <Database className="w-3 h-3" />
              {sheetConfig.supabaseSynced
                ? `Supabase Synced${sheetConfig.lastSupabaseSyncedAt ? ` · ${sheetConfig.lastSupabaseSyncedAt}` : ''}`
                : supabaseConfigured
                ? `Supabase Ready (${supabaseHost})`
                : 'Supabase Pending Secrets'}
            </span>
          </div>
          <p className="text-[11px] text-slate-400">
            Table structure (<span className="font-mono text-slate-300">id | name_of_apikey | api_key_value</span>) synchronized with Google Sheet{' '}
            <span className="text-slate-200 font-medium">&ldquo;{sheetConfig.title}&rdquo;</span> and automatically saved to Supabase on{' '}
            <span className="text-sky-300 font-medium">Add &amp; Save</span>.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,text/csv"
            onChange={(e) => void handleCsvImport(e)}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="px-2.5 py-1.5 rounded-lg text-[11px] font-medium bg-[#0d1f44] border border-white/15 text-slate-200 hover:bg-white/10 inline-flex items-center gap-1"
          >
            <Upload className="w-3 h-3" />
            Import CSV
          </button>
          <button
            type="button"
            onClick={handleExportTemplateCsv}
            className="px-2.5 py-1.5 rounded-lg text-[11px] font-medium bg-[#0d1f44] border border-white/15 text-slate-200 hover:bg-white/10 inline-flex items-center gap-1"
          >
            <Download className="w-3 h-3" />
            Export CSV
          </button>
          <button
            type="button"
            disabled={syncingSupabase}
            onClick={() => void handleManualSupabaseSync()}
            className="px-2.5 py-1.5 rounded-lg text-[11px] font-medium bg-[#0d1f44] border border-sky-400/35 text-sky-200 hover:bg-sky-500/15 disabled:opacity-50 inline-flex items-center gap-1"
          >
            {syncingSupabase ? (
              <Loader2 className="w-3 h-3 animate-spin" />
            ) : (
              <CloudUpload className="w-3 h-3" />
            )}
            Sync Supabase
          </button>
        </div>
      </div>

      {/* Google Sheet Connection Bar (No Google Sign-In Required) */}
      <div className="rounded-lg bg-[#050c1d]/90 border border-white/10 p-3 space-y-2.5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <FileSpreadsheet className="w-4 h-4 text-emerald-300 shrink-0" />
            <span className="font-semibold text-white">Google Sheet Sync</span>
            <span
              className={`px-2 py-0.5 rounded border text-[10px] font-medium ${
                sheetConfig.sheetSynced
                  ? 'bg-emerald-500/15 border-emerald-400/35 text-emerald-200'
                  : 'bg-white/[0.06] border-white/15 text-slate-300'
              }`}
            >
              {sheetConfig.sheetSynced
                ? `Synced${sheetConfig.lastSheetSyncedAt ? ` · ${sheetConfig.lastSheetSyncedAt}` : ''}`
                : 'Ready to Connect'}
            </span>
          </div>

          <button
            type="button"
            disabled={fetchingSheet || !isSheetUrlValid}
            onClick={() => void handleFetchGoogleSheet()}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-[11.5px] font-semibold bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 hover:bg-emerald-500/30 disabled:opacity-45 shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${fetchingSheet ? 'animate-spin' : ''}`} />
            <span>{fetchingSheet ? 'Fetching & Syncing…' : 'Fetch & Sync Sheet'}</span>
          </button>
        </div>

        <p className="text-[10.5px] text-slate-400">
          Paste the full URL for <span className="text-slate-200">&ldquo;{sheetConfig.title}&rdquo;</span> (set Share access to <span className="text-slate-200">Anyone with the link can view</span>, or use <span className="text-slate-200">File → Share → Publish to web (CSV)</span>) — no Google sign-in required.
        </p>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-end">
          <div className="md:col-span-4">
            <label className="block text-[10.5px] font-medium text-slate-400 mb-1">
              Google Sheet Name
            </label>
            <input
              type="text"
              value={sheetConfig.title}
              onChange={(e) => setSheetConfig((prev) => ({ ...prev, title: e.target.value }))}
              className="w-full h-8 px-2.5 rounded-lg bg-[#07122a] border border-white/15 text-xs text-white focus:outline-none focus:border-sky-400"
            />
          </div>
          <div className="md:col-span-2">
            <label className="block text-[10.5px] font-medium text-slate-400 mb-1">
              Tab Name
            </label>
            <input
              type="text"
              value={sheetConfig.tabName}
              onChange={(e) => setSheetConfig((prev) => ({ ...prev, tabName: e.target.value }))}
              placeholder="LLM"
              className="w-full h-8 px-2.5 rounded-lg bg-[#07122a] border border-white/15 text-xs font-mono text-white focus:outline-none focus:border-sky-400"
            />
          </div>
          <div className="md:col-span-6">
            <div className="flex items-center justify-between gap-2 mb-1">
              <label className="block text-[10.5px] font-medium text-slate-400">
                Full Google Sheet URL
              </label>
              {isSheetUrlValid && (
                <a
                  href={sheetConfig.spreadsheetUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[10.5px] text-emerald-300 hover:text-emerald-200"
                >
                  Open Sheet
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </div>
            <input
              type="url"
              value={sheetConfig.spreadsheetUrl}
              onChange={(e) =>
                setSheetConfig((prev) => ({ ...prev, spreadsheetUrl: e.target.value }))
              }
              placeholder="https://docs.google.com/spreadsheets/d/..."
              className="w-full h-8 px-2.5 rounded-lg bg-[#07122a] border border-white/15 text-xs font-mono text-white placeholder:text-slate-600 focus:outline-none focus:border-sky-400"
            />
          </div>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-lg border border-rose-400/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-200 flex items-center gap-2"
        >
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {statusMessage && (
        <div
          role="status"
          className="rounded-lg border border-sky-400/35 bg-sky-500/10 px-3 py-2 text-xs text-sky-100 flex items-center gap-2"
        >
          <CheckCircle2 className="w-4 h-4 shrink-0 text-sky-300" />
          <span>{statusMessage}</span>
        </div>
      )}

      {/* id | name_of_apikey | api_key_value Table */}
      <div className="rounded-xl border border-white/10 overflow-hidden bg-[#050c1d]">
        {loading ? (
          <div className="py-8 flex items-center justify-center gap-2 text-xs text-slate-400">
            <Loader2 className="w-4 h-4 animate-spin text-sky-300" />
            Loading table rows…
          </div>
        ) : (
          <div className="overflow-x-auto max-h-[380px] overflow-y-auto">
            <table className="w-full text-left border-collapse">
              <thead className="sticky top-0 z-10 bg-[#154539] text-white text-xs font-semibold">
                <tr>
                  <th className="w-16 px-3 py-2.5 border-b border-r border-white/15 text-center">
                    id
                  </th>
                  <th className="min-w-[200px] w-[36%] px-3 py-2.5 border-b border-r border-white/15 text-center">
                    name_of_apikey
                  </th>
                  <th className="min-w-[240px] px-3 py-2.5 border-b border-r border-white/15 text-center">
                    api_key_value
                  </th>
                  <th className="w-12 px-2 py-2.5 border-b border-white/15 text-center" aria-label="Row actions" />
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.08] text-xs">
                {visibleRows.map((row) => (
                  <tr key={row.no} className="hover:bg-white/[0.03] transition-colors">
                    <td className="px-2 py-1.5 border-r border-white/[0.08] text-center font-mono text-slate-300 tabular-nums">
                      {row.no}
                    </td>
                    <td className="px-1.5 py-1 border-r border-white/[0.08]">
                      <input
                        type="text"
                        value={row.key}
                        onChange={(e) =>
                          updateRow(row.no, {
                            key: e.target.value.toUpperCase().replace(/[^A-Z0-9_]/g, ''),
                          })
                        }
                        placeholder="e.g. GEMINI_API_KEY1"
                        className="w-full h-8 px-2 rounded bg-transparent text-amber-200 font-mono text-xs placeholder:text-slate-600 focus:outline-none focus:bg-[#0b1936] focus:ring-1 focus:ring-sky-400/60"
                      />
                    </td>
                    <td className="px-1.5 py-1 border-r border-white/[0.08]">
                      <div className="flex items-center gap-1">
                        <input
                          type={row.reveal ? 'text' : 'password'}
                          value={row.value}
                          autoComplete="off"
                          spellCheck={false}
                          onChange={(e) => updateRow(row.no, { value: e.target.value })}
                          placeholder={
                            row.hasSavedValue
                              ? `Saved (${row.valueMasked}) — leave blank to keep`
                              : 'Paste value (synced on Add & Save)'
                          }
                          className="w-full h-8 px-2 rounded bg-transparent text-slate-100 font-mono text-xs placeholder:text-slate-500 focus:outline-none focus:bg-[#0b1936] focus:ring-1 focus:ring-sky-400/60"
                        />
                        <button
                          type="button"
                          onClick={() => updateRow(row.no, { reveal: !row.reveal })}
                          aria-label={row.reveal ? 'Hide value' : 'Show value'}
                          className="p-1.5 rounded text-slate-400 hover:text-white hover:bg-white/10 shrink-0"
                        >
                          {row.reveal ? (
                            <EyeOff className="w-3.5 h-3.5" />
                          ) : (
                            <Eye className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>
                    </td>
                    <td className="px-1.5 py-1 text-center">
                      <button
                        type="button"
                        onClick={() => void handleDeleteRow(row)}
                        aria-label={`Remove row ${row.no}`}
                        className="p-1.5 rounded text-slate-500 hover:text-rose-300 hover:bg-rose-500/15"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Footer Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
          <button
            type="button"
            onClick={() => addRows(1)}
            className="px-2.5 py-1.5 rounded-lg bg-[#0d1f44] border border-white/15 text-slate-200 hover:bg-white/10 inline-flex items-center gap-1"
          >
            <Plus className="w-3 h-3" />
            Add Row
          </button>
          <button
            type="button"
            onClick={() => addRows(5)}
            className="px-2.5 py-1.5 rounded-lg bg-[#0d1f44] border border-white/15 text-slate-200 hover:bg-white/10"
          >
            +5 Rows
          </button>
          {hiddenCount > 0 && (
            <button
              type="button"
              onClick={() => setShowAllBlankRows(true)}
              className="text-sky-300 hover:underline"
            >
              Show {hiddenCount} more blank row(s)
            </button>
          )}
          <span className="font-mono text-slate-500">
            {populatedCount} key(s) configured
          </span>
        </div>

        <div className="flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-2 rounded-lg text-xs text-slate-300 hover:text-white"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="px-4 py-2 rounded-lg text-xs font-semibold bg-gradient-to-r from-blue-600 to-sky-500 text-white hover:brightness-110 disabled:opacity-50 inline-flex items-center gap-1.5"
          >
            {saving ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                Saving &amp; Syncing…
              </>
            ) : (
              <>Add &amp; Save</>
            )}
          </button>
        </div>
      </div>

      <p className="text-[10.5px] text-slate-400">
        Values entered here are masked immediately after saving and are never written in plaintext to local JSON files. Automatic Supabase sync targets{' '}
        <span className="font-mono text-slate-300">public.environment_openclaw_llm</span>.
      </p>
    </form>
  );
}
