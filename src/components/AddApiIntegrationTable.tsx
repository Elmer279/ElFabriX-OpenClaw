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
  FilePlus2,
  FileSpreadsheet,
  Loader2,
  Plus,
  RefreshCw,
  Trash2,
  Upload,
} from 'lucide-react';
import type { EnvKeyValueRow, EnvSheetConfig } from '../types';
import {
  clearAccessToken,
  getAccessToken,
  googleSignIn,
} from '../services/googleAuth';
import {
  createEnvSpreadsheet,
  extractSpreadsheetId,
  fetchSheetMetadata,
  readEnvRowsFromSheet,
  writeEnvRowsToSheet,
} from '../services/googleSheetsSync';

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

interface PendingSheetConfirm {
  spreadsheetId: string;
  sheetTitle: string;
  tabName: string;
  rowsToWrite: Array<{ no: number; key: string; value: string }>;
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
  const [availableTabs, setAvailableTabs] = useState<string[]>([]);
  const [sheetsToken, setSheetsToken] = useState<string | null>(() => getAccessToken());
  const [connectingSheets, setConnectingSheets] = useState(false);
  const [pullingSheet, setPullingSheet] = useState(false);
  const [pushingSheet, setPushingSheet] = useState(false);
  const [creatingSheet, setCreatingSheet] = useState(false);
  const [pendingConfirm, setPendingConfirm] = useState<PendingSheetConfirm | null>(null);

  const [supabaseConfigured, setSupabaseConfigured] = useState(false);
  const [supabaseHost, setSupabaseHost] = useState('Supabase');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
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

  const handleConnectGoogleSheets = async () => {
    setConnectingSheets(true);
    setError(null);
    setStatusMessage(null);
    try {
      const { accessToken } = await googleSignIn();
      if (!accessToken) {
        setError('Google sign-in completed, but Google Sheets permission token was not returned.');
        return;
      }
      setSheetsToken(accessToken);
      setStatusMessage('Connected to Google Sheets. You can now pull from or sync to your sheet.');
    } catch {
      setError('Google sign-in was cancelled or blocked. Allow pop-ups and try again.');
    } finally {
      setConnectingSheets(false);
    }
  };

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

  const handlePullFromGoogleSheet = async () => {
    const token = sheetsToken || getAccessToken();
    if (!token) {
      setError('Please click "Sign in with Google" first to connect Google Sheets.');
      return;
    }
    const spreadsheetId = extractSpreadsheetId(sheetConfig.spreadsheetUrl);
    if (!spreadsheetId) {
      setError('Paste the full Google Sheet URL for "Environment OpenClaw - LLM" first.');
      return;
    }

    setPullingSheet(true);
    setError(null);
    setStatusMessage(null);
    try {
      const meta = await fetchSheetMetadata(token, spreadsheetId);
      setAvailableTabs(meta.tabs);
      const resolvedTab = meta.tabs.includes(sheetConfig.tabName.trim())
        ? sheetConfig.tabName.trim()
        : meta.tabs[0] || 'LLM';
      const sheetRows = await readEnvRowsFromSheet(token, spreadsheetId, resolvedTab);

      const nextConfig: EnvSheetConfig = {
        ...sheetConfig,
        title: meta.title || sheetConfig.title,
        tabName: resolvedTab,
      };
      setSheetConfig(nextConfig);

      const populated = sheetRows.filter((r) => r.key || r.value);
      const result = await persistRowsAndSyncSupabase(populated, nextConfig);
      if (!result.ok) {
        setError(result.message);
        return;
      }
      const msg = `Synced ${populated.length} row(s) from Google Sheet "${nextConfig.title}" (${resolvedTab}). ${result.message}`;
      setStatusMessage(msg);
      onSaved?.(msg);
    } catch (err: any) {
      if (err?.status === 401) {
        clearAccessToken();
        setSheetsToken(null);
      }
      setError(err?.message || 'Could not read from Google Sheet.');
    } finally {
      setPullingSheet(false);
    }
  };

  const openPushConfirmation = async (
    rowsToWrite: Array<{ no: number; key: string; value: string }>
  ) => {
    const token = sheetsToken || getAccessToken();
    if (!token) {
      setError('Please click "Sign in with Google" first to update the Google Sheet.');
      return;
    }
    const spreadsheetId = extractSpreadsheetId(sheetConfig.spreadsheetUrl);
    if (!spreadsheetId) {
      setError('Paste the full Google Sheet URL for "Environment OpenClaw - LLM" first.');
      return;
    }
    setError(null);
    try {
      const meta = await fetchSheetMetadata(token, spreadsheetId);
      setAvailableTabs(meta.tabs);
      const resolvedTab = meta.tabs.includes(sheetConfig.tabName.trim())
        ? sheetConfig.tabName.trim()
        : meta.tabs[0] || 'LLM';
      setPendingConfirm({
        spreadsheetId,
        sheetTitle: meta.title || sheetConfig.title,
        tabName: resolvedTab,
        rowsToWrite,
      });
    } catch (err: any) {
      if (err?.status === 401) {
        clearAccessToken();
        setSheetsToken(null);
      }
      setError(err?.message || 'Could not verify target Google Sheet.');
    }
  };

  const handleConfirmPushToSheet = async () => {
    if (!pendingConfirm) return;
    const token = sheetsToken || getAccessToken();
    if (!token) {
      setPendingConfirm(null);
      setError('Google Sheets session expired. Please sign in with Google again.');
      return;
    }

    setPushingSheet(true);
    setError(null);
    setStatusMessage(null);
    try {
      const res = await writeEnvRowsToSheet(
        token,
        pendingConfirm.spreadsheetId,
        pendingConfirm.tabName,
        pendingConfirm.rowsToWrite
      );
      setStatusMessage(
        `Updated ${res.updatedRows} row(s) in Google Sheet "${pendingConfirm.sheetTitle}" (${pendingConfirm.tabName}).`
      );
      onSaved?.(
        `Updated Google Sheet "${pendingConfirm.sheetTitle}" (${pendingConfirm.tabName}) with ${res.updatedRows} row(s).`
      );
    } catch (err: any) {
      if (err?.status === 401) {
        clearAccessToken();
        setSheetsToken(null);
      }
      setError(err?.message || 'Could not update Google Sheet.');
    } finally {
      setPushingSheet(false);
      setPendingConfirm(null);
    }
  };

  const handleCreateGoogleSheet = async () => {
    const token = sheetsToken || getAccessToken();
    if (!token) {
      setError('Please click "Sign in with Google" first to create a spreadsheet.');
      return;
    }
    setCreatingSheet(true);
    setError(null);
    setStatusMessage(null);
    try {
      const populated = rows
        .filter((r) => r.key.trim().length > 0)
        .map((r) => ({ no: r.no, key: r.key.trim().toUpperCase(), value: r.value.trim() }));
      const created = await createEnvSpreadsheet(
        token,
        sheetConfig.title.trim() || 'Environment OpenClaw - LLM',
        sheetConfig.tabName.trim() || 'LLM',
        populated
      );
      const nextConfig: EnvSheetConfig = {
        ...sheetConfig,
        spreadsheetUrl: created.spreadsheetUrl,
        tabName: created.tabName,
      };
      setSheetConfig(nextConfig);
      await persistRowsAndSyncSupabase(populated, nextConfig);
      setStatusMessage(
        `Created Google Sheet "${nextConfig.title}" (tab "${created.tabName}") and linked it automatically.`
      );
    } catch (err: any) {
      if (err?.status === 401) {
        clearAccessToken();
        setSheetsToken(null);
      }
      setError(err?.message || 'Could not create Google Sheet.');
    } finally {
      setCreatingSheet(false);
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
      const parsed: EditableEnvRow[] = [];
      let startIdx = 0;
      if (lines.length > 0 && /^no\.?\s*,/i.test(lines[0].trim())) {
        startIdx = 1;
      }
      for (let i = startIdx; i < lines.length; i++) {
        const line = lines[i].trim();
        if (!line) continue;
        const cols = parseCsvLine(line);
        const no = Number(cols[0]);
        if (!Number.isInteger(no) || no < 1 || no > 1000) continue;
        const key = (cols[1] || '').trim().toUpperCase().replace(/[^A-Z0-9_]/g, '');
        const value = (cols[2] || '').trim();
        if (!key && !value && parsed.length >= 20) continue;
        parsed.push({
          no,
          key,
          value,
          hasSavedValue: false,
          valueMasked: '',
        });
      }
      if (parsed.length === 0) {
        setError('No valid No., Key, Value rows were found in that CSV file.');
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
    const header = 'No.,Key,Value';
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

      // If Google Sheets is connected and linked, prompt explicit user confirmation before writing
      const token = sheetsToken || getAccessToken();
      const spreadsheetId = extractSpreadsheetId(sheetConfig.spreadsheetUrl);
      if (token && spreadsheetId && rowsToPersist.length > 0) {
        await openPushConfirmation(rowsToPersist);
      }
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
            Table structure (<span className="font-mono text-slate-300">No. | Key | Value</span>) synchronized with Google Sheet{' '}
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

      {/* Google Sheets Auth & Link Bar */}
      <div className="rounded-lg bg-[#050c1d]/90 border border-white/10 p-3 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex items-center gap-2 text-xs">
            <FileSpreadsheet className="w-4 h-4 text-emerald-300 shrink-0" />
            <span className="font-semibold text-white">Google Sheets Live Sync</span>
            <span
              className={`px-2 py-0.5 rounded border text-[10px] font-medium ${
                sheetsToken
                  ? 'bg-emerald-500/15 border-emerald-400/35 text-emerald-200'
                  : 'bg-white/[0.06] border-white/15 text-slate-300'
              }`}
            >
              {sheetsToken ? 'Connected' : 'Not Signed In'}
            </span>
          </div>

          {!sheetsToken ? (
            <button
              type="button"
              disabled={connectingSheets}
              onClick={() => void handleConnectGoogleSheets()}
              className="inline-flex items-center justify-center gap-2 px-3 py-1.5 rounded-md bg-white text-[#1f1f1f] hover:bg-slate-100 text-xs font-medium shadow-sm transition-colors disabled:opacity-60 shrink-0"
            >
              <svg className="w-4 h-4 shrink-0" viewBox="0 0 48 48" aria-hidden="true">
                <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
                <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
                <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
                <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
              </svg>
              <span>{connectingSheets ? 'Connecting…' : 'Sign in with Google'}</span>
            </button>
          ) : (
            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
              <button
                type="button"
                disabled={pullingSheet || !isSheetUrlValid}
                onClick={() => void handlePullFromGoogleSheet()}
                className="px-2.5 py-1.5 rounded-lg text-[11px] font-medium bg-emerald-500/15 border border-emerald-400/35 text-emerald-200 hover:bg-emerald-500/25 disabled:opacity-45 inline-flex items-center gap-1"
              >
                <RefreshCw className={`w-3 h-3 ${pullingSheet ? 'animate-spin' : ''}`} />
                Pull from Sheet
              </button>
              <button
                type="button"
                disabled={pushingSheet || !isSheetUrlValid}
                onClick={() => {
                  const rowsToWrite = rows
                    .filter((r) => r.key.trim().length > 0 || r.value.trim().length > 0)
                    .map((r) => ({ no: r.no, key: r.key.trim().toUpperCase(), value: r.value.trim() }));
                  void openPushConfirmation(rowsToWrite);
                }}
                className="px-2.5 py-1.5 rounded-lg text-[11px] font-medium bg-sky-500/15 border border-sky-400/35 text-sky-200 hover:bg-sky-500/25 disabled:opacity-45 inline-flex items-center gap-1"
              >
                <CloudUpload className="w-3 h-3" />
                Push to Sheet
              </button>
              <button
                type="button"
                disabled={creatingSheet}
                onClick={() => void handleCreateGoogleSheet()}
                className="px-2.5 py-1.5 rounded-lg text-[11px] font-medium bg-[#0d1f44] border border-white/15 text-slate-200 hover:bg-white/10 disabled:opacity-45 inline-flex items-center gap-1"
              >
                {creatingSheet ? (
                  <Loader2 className="w-3 h-3 animate-spin" />
                ) : (
                  <FilePlus2 className="w-3 h-3" />
                )}
                New Sheet
              </button>
            </div>
          )}
        </div>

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
            {availableTabs.length > 0 ? (
              <select
                value={sheetConfig.tabName}
                onChange={(e) => setSheetConfig((prev) => ({ ...prev, tabName: e.target.value }))}
                className="w-full h-8 px-2 rounded-lg bg-[#07122a] border border-white/15 text-xs font-mono text-white focus:outline-none focus:border-sky-400"
              >
                {availableTabs.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            ) : (
              <input
                type="text"
                value={sheetConfig.tabName}
                onChange={(e) => setSheetConfig((prev) => ({ ...prev, tabName: e.target.value }))}
                placeholder="LLM"
                className="w-full h-8 px-2.5 rounded-lg bg-[#07122a] border border-white/15 text-xs font-mono text-white focus:outline-none focus:border-sky-400"
              />
            )}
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

      {/* No. | Key | Value Table */}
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
                    No.
                  </th>
                  <th className="min-w-[200px] w-[36%] px-3 py-2.5 border-b border-r border-white/15">
                    Key
                  </th>
                  <th className="min-w-[240px] px-3 py-2.5 border-b border-r border-white/15">
                    Value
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
        <span className="font-mono text-slate-300">public.environment_openclaw_llm</span>. Updating Google Sheets always asks for your confirmation before modifying spreadsheet cells.
      </p>

      {/* Mandatory Confirmation Modal before modifying Google Sheet */}
      {pendingConfirm && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-sheet-sync-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 backdrop-blur-sm p-4"
        >
          <div className="w-full max-w-md rounded-2xl bg-[#07142e] border border-sky-400/40 shadow-2xl p-5 space-y-4">
            <div className="space-y-1">
              <h4
                id="confirm-sheet-sync-title"
                className="text-sm font-bold text-white flex items-center gap-2"
              >
                <FileSpreadsheet className="w-4 h-4 text-emerald-300" />
                Update Google Sheet?
              </h4>
              <p className="text-xs text-slate-300 leading-relaxed">
                This will update{' '}
                <span className="font-semibold text-white">
                  {pendingConfirm.rowsToWrite.length} row(s)
                </span>{' '}
                (<span className="font-mono text-cyan-200">No. | Key | Value</span>) in tab{' '}
                <span className="font-mono text-emerald-200">{pendingConfirm.tabName}</span> of{' '}
                <span className="font-semibold text-white">
                  &ldquo;{pendingConfirm.sheetTitle}&rdquo;
                </span>
                .
              </p>
            </div>
            <div className="rounded-lg bg-[#050c1d] border border-white/10 p-3 text-[11px] text-slate-400 space-y-1">
              <p>Existing cells in rows 1–{Math.max(2, pendingConfirm.rowsToWrite.length + 1)} (columns A–C) will be overwritten with your current table values.</p>
              <p className="text-amber-200/90">
                Reminder: avoid storing live production API keys in shared spreadsheets.
              </p>
            </div>
            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={pushingSheet}
                onClick={() => setPendingConfirm(null)}
                className="px-3.5 py-2 rounded-lg text-xs font-medium text-slate-300 hover:text-white hover:bg-white/10"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={pushingSheet}
                onClick={() => void handleConfirmPushToSheet()}
                className="px-4 py-2 rounded-lg text-xs font-semibold bg-emerald-500 text-slate-950 hover:bg-emerald-400 disabled:opacity-50 inline-flex items-center gap-1.5"
              >
                {pushingSheet && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Confirm &amp; Update Sheet
              </button>
            </div>
          </div>
        </div>
      )}
    </form>
  );
}
