import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Copy,
  Download,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { downloadCsv, downloadJson } from '../utils/export';

interface VaultEntry {
  id: string;
  label: string;
  category: 'Servers' | 'API Keys' | 'Social' | 'Finance' | 'Personal';
  username: string;
  secret: string;
  expiresInDays: number;
  lastRotated: string;
  notes: string;
}

const INITIAL_DEMO_ENTRIES: VaultEntry[] = [
  {
    id: 'vlt-1',
    label: 'Hostinger VPS SSH (Sample)',
    category: 'Servers',
    username: 'elfabrix-admin',
    secret: 'SAMPLE-KEY-NotARealPassword-91aX!',
    expiresInDays: 74,
    lastRotated: 'Dec 10, 2026',
    notes: 'Placeholder demo entry. Prefer SSH keys + Tailscale in Phase 2.',
  },
  {
    id: 'vlt-2',
    label: 'Telegram Bot Token (Sample)',
    category: 'API Keys',
    username: '@elfabrix_cmd_bot',
    secret: 'SAMPLE-TOKEN-ReplaceViaSecretsEnv-0000',
    expiresInDays: 21,
    lastRotated: 'Nov 28, 2026',
    notes: 'Store live token strictly in server environment variables.',
  },
  {
    id: 'vlt-3',
    label: 'Business Facebook Page (Sample)',
    category: 'Social',
    username: 'page-admin@example.com',
    secret: 'DemoPass123',
    expiresInDays: 12,
    lastRotated: 'Sep 05, 2026',
    notes: 'Flagged weak/short sample entry for audit demonstration.',
  },
];

function generateStrongSecret(
  length: number,
  options: { upper: boolean; lower: boolean; numbers: boolean; symbols: boolean }
): string {
  let charset = '';
  if (options.upper) charset += 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  if (options.lower) charset += 'abcdefghijkmnopqrstuvwxyz';
  if (options.numbers) charset += '23456789';
  if (options.symbols) charset += '!@#$%^&*-_=+?';
  if (!charset) charset = 'abcdefghijkmnopqrstuvwxyz23456789';

  const arr = new Uint32Array(length);
  crypto.getRandomValues(arr);
  let out = '';
  for (let i = 0; i < length; i++) {
    out += charset[arr[i] % charset.length];
  }
  return out;
}

function scoreStrength(secret: string): { label: string; score: number; tone: string } {
  let s = 0;
  if (secret.length >= 12) s += 1;
  if (secret.length >= 18) s += 1;
  if (/[A-Z]/.test(secret) && /[a-z]/.test(secret)) s += 1;
  if (/\d/.test(secret)) s += 1;
  if (/[^A-Za-z0-9]/.test(secret)) s += 1;
  if (s <= 2) return { label: 'Weak', score: s, tone: 'text-rose-300' };
  if (s <= 3) return { label: 'Fair', score: s, tone: 'text-amber-300' };
  return { label: 'Strong', score: s, tone: 'text-emerald-300' };
}

interface ElFabriXPasswordVaultViewProps {
  onBackToCommandCenter: () => void;
}

export function ElFabriXPasswordVaultView({
  onBackToCommandCenter,
}: ElFabriXPasswordVaultViewProps) {
  // Strictly in-memory state — never persist secrets in localStorage or logs
  const [entries, setEntries] = useState<VaultEntry[]>(INITIAL_DEMO_ENTRIES);
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'All' | VaultEntry['category']>('All');

  // Password generator state
  const [genLen, setGenLen] = useState(20);
  const [genOpts, setGenOpts] = useState({
    upper: true,
    lower: true,
    numbers: true,
    symbols: true,
  });
  const [generated, setGenerated] = useState(() =>
    generateStrongSecret(20, { upper: true, lower: true, numbers: true, symbols: true })
  );

  // Add entry form state
  const [addOpen, setAddOpen] = useState(false);
  const [label, setLabel] = useState('');
  const [category, setCategory] = useState<VaultEntry['category']>('Servers');
  const [username, setUsername] = useState('');
  const [secret, setSecret] = useState('');
  const [expiresInDays, setExpiresInDays] = useState(90);
  const [notes, setNotes] = useState('');

  // Inline edit state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<{
    label: string;
    category: VaultEntry['category'];
    username: string;
    secret: string;
    expiresInDays: number;
    notes: string;
  } | null>(null);

  // Inline confirmation states (no window.confirm)
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  // Status & agentic security audit assistant
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [agentPrompt, setAgentPrompt] = useState('');
  const [auditReport, setAuditReport] = useState<{
    summary: string;
    details: string[];
    actionLabel?: string;
    actionType?: 'rotate-weak' | 'filter-expiring';
  } | null>(null);
  const [onlyExpiring, setOnlyExpiring] = useState(false);

  const genStrength = scoreStrength(generated);

  const weakOrReusedCount = useMemo(() => {
    const counts = new Map<string, number>();
    entries.forEach((e) => counts.set(e.secret, (counts.get(e.secret) ?? 0) + 1));
    return entries.filter(
      (e) => scoreStrength(e.secret).label === 'Weak' || (counts.get(e.secret) ?? 0) > 1
    ).length;
  }, [entries]);

  const expiringSoonCount = useMemo(
    () => entries.filter((e) => e.expiresInDays <= 30).length,
    [entries]
  );

  const filteredEntries = useMemo(() => {
    const q = search.trim().toLowerCase();
    return entries.filter((e) => {
      if (categoryFilter !== 'All' && e.category !== categoryFilter) return false;
      if (onlyExpiring && e.expiresInDays > 30) return false;
      if (
        q &&
        !e.label.toLowerCase().includes(q) &&
        !e.username.toLowerCase().includes(q) &&
        !e.category.toLowerCase().includes(q) &&
        !e.notes.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [entries, search, categoryFilter, onlyExpiring]);

  const copySecret = (id: string, value: string) => {
    navigator.clipboard?.writeText(value).catch(() => undefined);
    setCopiedId(id);
    window.setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1800);
  };

  const handleRegenerate = () => {
    setGenerated(generateStrongSecret(genLen, genOpts));
  };

  const formatToday = () =>
    new Date().toLocaleDateString('en-US', {
      month: 'short',
      day: '2-digit',
      year: 'numeric',
    });

  const handleAddEntry = (e: React.FormEvent) => {
    e.preventDefault();
    if (!label.trim() || !secret.trim()) return;
    const clampedDays = Math.max(1, Math.min(3650, Number(expiresInDays) || 90));
    setEntries((prev) => [
      {
        id: `vlt-${Date.now()}`,
        label: label.trim(),
        category,
        username: username.trim() || 'n/a',
        secret: secret.trim(),
        expiresInDays: clampedDays,
        lastRotated: formatToday(),
        notes: notes.trim() || 'Session-only sample entry.',
      },
      ...prev,
    ]);
    setStatusNotice(`Added sample entry “${label.trim()}” to session memory (not persisted).`);
    setLabel('');
    setUsername('');
    setSecret('');
    setExpiresInDays(90);
    setNotes('');
    setAddOpen(false);
  };

  const handleStartEdit = (entry: VaultEntry) => {
    setConfirmDeleteId(null);
    setEditingId(entry.id);
    setEditDraft({
      label: entry.label,
      category: entry.category,
      username: entry.username,
      secret: entry.secret,
      expiresInDays: entry.expiresInDays,
      notes: entry.notes,
    });
  };

  const handleSaveEdit = (id: string) => {
    if (!editDraft || !editDraft.label.trim() || !editDraft.secret.trim()) return;
    const clampedDays = Math.max(1, Math.min(3650, Number(editDraft.expiresInDays) || 90));
    const today = formatToday();
    setEntries((prev) =>
      prev.map((e) => {
        if (e.id !== id) return e;
        const secretChanged = e.secret !== editDraft.secret.trim();
        return {
          ...e,
          label: editDraft.label.trim(),
          category: editDraft.category,
          username: editDraft.username.trim() || 'n/a',
          secret: editDraft.secret.trim(),
          expiresInDays: clampedDays,
          lastRotated: secretChanged ? today : e.lastRotated,
          notes: editDraft.notes.trim(),
        };
      })
    );
    setStatusNotice(`Saved changes for “${editDraft.label.trim()}”.`);
    setEditingId(null);
    setEditDraft(null);
  };

  const handleCancelEdit = () => {
    setEditingId(null);
    setEditDraft(null);
  };

  const handleRotateEntry = (id: string) => {
    const fresh = generateStrongSecret(22, {
      upper: true,
      lower: true,
      numbers: true,
      symbols: true,
    });
    const target = entries.find((e) => e.id === id);
    setEntries((prev) =>
      prev.map((e) =>
        e.id === id ? { ...e, secret: fresh, expiresInDays: 90, lastRotated: formatToday() } : e
      )
    );
    if (target) {
      setStatusNotice(`Rotated sample secret for “${target.label}” (90d expiry reset).`);
    }
  };

  const handleRotateAllWeak = () => {
    const counts = new Map<string, number>();
    entries.forEach((e) => counts.set(e.secret, (counts.get(e.secret) ?? 0) + 1));
    let rotated = 0;
    const today = formatToday();
    setEntries((prev) =>
      prev.map((e) => {
        const isWeak = scoreStrength(e.secret).label === 'Weak' || (counts.get(e.secret) ?? 0) > 1;
        if (!isWeak) return e;
        rotated += 1;
        return {
          ...e,
          secret: generateStrongSecret(22, {
            upper: true,
            lower: true,
            numbers: true,
            symbols: true,
          }),
          expiresInDays: 90,
          lastRotated: today,
        };
      })
    );
    setStatusNotice(`Rotated ${rotated} weak/reused sample ${rotated === 1 ? 'entry' : 'entries'}.`);
    setAuditReport(null);
  };

  const handleDeleteEntry = (id: string) => {
    const target = entries.find((e) => e.id === id);
    setEntries((prev) => prev.filter((x) => x.id !== id));
    setConfirmDeleteId(null);
    if (editingId === id) {
      setEditingId(null);
      setEditDraft(null);
    }
    if (target) {
      setStatusNotice(`Deleted “${target.label}” from session memory.`);
    }
  };

  const handleResetDemo = () => {
    setEntries(INITIAL_DEMO_ENTRIES);
    setRevealedIds({});
    setEditingId(null);
    setEditDraft(null);
    setConfirmDeleteId(null);
    setConfirmReset(false);
    setSearch('');
    setCategoryFilter('All');
    setOnlyExpiring(false);
    setAuditReport(null);
    setStatusNotice('Reset vault to initial Phase 1 sample entries.');
  };

  // Strictly sanitized metadata-only exports — NEVER include secret values
  const buildSanitizedMetadata = () =>
    entries.map((e) => ({
      id: e.id,
      label: e.label,
      category: e.category,
      username: e.username,
      strength: scoreStrength(e.secret).label,
      expiresInDays: e.expiresInDays,
      lastRotated: e.lastRotated,
      notes: e.notes,
      secretRedacted: '[REDACTED - NEVER EXPORTED]',
    }));

  const handleExportCsv = () => {
    downloadCsv('elfabrix-vault-metadata-redacted.csv', buildSanitizedMetadata());
    setStatusNotice('Exported metadata CSV with all secrets redacted.');
  };

  const handleExportJson = () => {
    downloadJson('elfabrix-vault-metadata-redacted.json', {
      exportedAt: new Date().toISOString(),
      notice: 'Secrets intentionally omitted. Metadata audit export only.',
      entries: buildSanitizedMetadata(),
    });
    setStatusNotice('Exported metadata JSON with all secrets redacted.');
  };

  const runAgentPrompt = (rawPrompt?: string) => {
    const text = (rawPrompt ?? agentPrompt).trim();
    if (!text) return;
    const lower = text.toLowerCase();

    const secretCounts = new Map<string, number>();
    entries.forEach((e) => secretCounts.set(e.secret, (secretCounts.get(e.secret) ?? 0) + 1));
    const weakItems = entries.filter((e) => scoreStrength(e.secret).label === 'Weak');
    const reusedItems = entries.filter((e) => (secretCounts.get(e.secret) ?? 0) > 1);
    const expiringItems = entries.filter((e) => e.expiresInDays <= 30);

    if (lower.startsWith('add ') || lower.startsWith('draft ') || lower.startsWith('new ')) {
      const cleaned = text.replace(/^(add|draft|new)\s+/i, '').trim();
      const inferredCategory: VaultEntry['category'] = lower.includes('api') || lower.includes('token') || lower.includes('key')
        ? 'API Keys'
        : lower.includes('ssh') || lower.includes('vps') || lower.includes('server') || lower.includes('host')
          ? 'Servers'
          : lower.includes('bank') || lower.includes('pay') || lower.includes('finance') || lower.includes('card')
            ? 'Finance'
            : lower.includes('fb') || lower.includes('facebook') || lower.includes('social') || lower.includes('ig') || lower.includes('tiktok')
              ? 'Social'
              : 'Personal';
      const fresh = generateStrongSecret(22, {
        upper: true,
        lower: true,
        numbers: true,
        symbols: true,
      });
      setLabel(cleaned.slice(0, 64));
      setCategory(inferredCategory);
      setSecret(fresh);
      setExpiresInDays(90);
      setNotes(`Drafted from Sir Elmer prompt. Sample placeholder only.`);
      setAddOpen(true);
      setAuditReport({
        summary: `Drafted “${cleaned.slice(0, 48)}” under ${inferredCategory} with a fresh generated secret.`,
        details: ['Review the form above and click Save Entry to keep it in session memory.'],
      });
      setAgentPrompt('');
      return;
    }

    if (lower.includes('expir') || lower.includes('soon') || lower.includes('due')) {
      setAuditReport({
        summary:
          expiringItems.length > 0
            ? `${expiringItems.length} ${expiringItems.length === 1 ? 'entry expires' : 'entries expire'} within 30 days.`
            : 'No entries are expiring within the next 30 days.',
        details:
          expiringItems.length > 0
            ? expiringItems.map((e) => `${e.label} (${e.category}) — expires in ${e.expiresInDays}d`)
            : ['All sample entries have more than 30 days remaining.'],
        ...(expiringItems.length > 0
          ? { actionLabel: 'Filter Expiring', actionType: 'filter-expiring' as const }
          : {}),
      });
      setAgentPrompt('');
      return;
    }

    if (lower.includes('rotate') && weakItems.length + reusedItems.length > 0) {
      handleRotateAllWeak();
      setAgentPrompt('');
      return;
    }

    if (lower.includes('checklist') || lower.includes('policy') || lower.includes('hygiene')) {
      setAuditReport({
        summary: 'ElFabriX Phase 1 Vault Security Hygiene Checklist',
        details: [
          'Never store real production passwords in browser demo state.',
          'Export only redacted metadata CSV/JSON for rotation tracking.',
          'Rotate API tokens and SSH keys every 90 days or immediately after exposure.',
          'Enable 1Password / Bitwarden integration before Phase 6 live operations.',
        ],
      });
      setAgentPrompt('');
      return;
    }

    // Default: full weak, reused & expiry audit (never echoing secrets)
    const findings: string[] = [];
    if (weakItems.length > 0) {
      findings.push(`Weak: ${weakItems.map((e) => e.label).join(', ')}`);
    }
    if (reusedItems.length > 0) {
      findings.push(`Reused: ${reusedItems.map((e) => e.label).join(', ')}`);
    }
    if (expiringItems.length > 0) {
      findings.push(`Expiring ≤ 30d: ${expiringItems.map((e) => `${e.label} (${e.expiresInDays}d)`).join(', ')}`);
    }
    setAuditReport({
      summary:
        findings.length === 0
          ? `Audit clean: ${entries.length} sample entries are strong, unique, and >30d from expiry.`
          : `Audit found ${weakItems.length} weak, ${reusedItems.length} reused, and ${expiringItems.length} expiring soon.`,
      details:
        findings.length > 0
          ? findings
          : ['No rotation needed right now. Continue keeping live secrets in server env vars.'],
      ...(weakItems.length + reusedItems.length > 0
        ? { actionLabel: 'Rotate Weak / Reused', actionType: 'rotate-weak' as const }
        : {}),
    });
    setAgentPrompt('');
  };

  return (
    <div className="rounded-2xl border border-slate-800 bg-[#0B1220] text-[#E5E7EB] p-4 sm:p-6 space-y-5">
      {/* Header */}
      <header className="rounded-2xl border border-slate-700/60 bg-[#141E33] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <button
            type="button"
            onClick={onBackToCommandCenter}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#22D3EE] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 rounded"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to ElFabriX Command Center</span>
          </button>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight">Password Vault</h1>
          <p className="text-xs font-mono text-slate-400">
            <span className="text-amber-300 font-semibold">Demo Mode (In-Memory Only)</span>
            <span aria-hidden="true"> · </span>
            <span>Isolated from Email, Chat &amp; Social Agents</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={entries.length === 0}
            className="px-3 py-2 rounded-xl border border-slate-700 bg-[#0B1220] text-xs font-medium hover:border-[#22D3EE] inline-flex items-center gap-1.5 whitespace-nowrap disabled:opacity-40"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={handleExportJson}
            disabled={entries.length === 0}
            className="px-3 py-2 rounded-xl border border-slate-700 bg-[#0B1220] text-xs font-medium hover:border-[#22D3EE] inline-flex items-center gap-1.5 whitespace-nowrap disabled:opacity-40"
          >
            <Download className="w-3.5 h-3.5" />
            JSON
          </button>
          {confirmReset ? (
            <div className="inline-flex items-center gap-1.5 rounded-xl border border-rose-400/40 bg-rose-500/10 px-2.5 py-1.5 text-xs">
              <span className="text-rose-200">Reset demo?</span>
              <button
                type="button"
                onClick={handleResetDemo}
                className="px-2 py-0.5 rounded bg-rose-500 text-white font-semibold"
              >
                Confirm
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="px-2 py-0.5 rounded border border-slate-600 text-slate-300"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="px-3 py-2 rounded-xl border border-slate-700 bg-[#0B1220] text-xs font-medium hover:border-slate-500 inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setAddOpen((v) => !v);
              setEditingId(null);
            }}
            className="px-4 py-2 rounded-xl text-xs font-semibold bg-[#22D3EE] text-slate-950 hover:brightness-110 inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>{addOpen ? 'Close Form' : 'Add Entry'}</span>
          </button>
        </div>
      </header>

      {/* Security Notice */}
      <section className="rounded-2xl border border-amber-400/35 bg-amber-500/10 p-4 text-xs text-amber-100 flex items-start gap-3">
        <Lock className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
        <p className="leading-relaxed">
          Do not enter real production passwords here. This Phase 1 workspace holds sample entries in temporary session memory only, never writes secrets to local storage or activity logs, and redacts every secret from CSV/JSON exports. Connect 1Password or Bitwarden in Phase 6 for encrypted vault storage.
        </p>
      </section>

      {statusNotice && (
        <div className="rounded-xl border border-cyan-400/35 bg-cyan-500/10 px-4 py-2.5 text-xs text-cyan-100 flex items-center justify-between gap-2">
          <span>{statusNotice}</span>
          <button
            type="button"
            onClick={() => setStatusNotice(null)}
            aria-label="Dismiss notice"
            className="text-cyan-300 hover:text-white"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Summary KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="rounded-2xl border border-slate-700/60 bg-[#141E33] p-4">
          <p className="text-xs text-slate-400">Total Entries</p>
          <p className="text-2xl font-bold mt-1 tabular-nums">{entries.length}</p>
        </div>
        <div className="rounded-2xl border border-slate-700/60 bg-[#141E33] p-4">
          <p className="text-xs text-slate-400">Weak or Reused</p>
          <p className={`text-2xl font-bold mt-1 tabular-nums ${weakOrReusedCount > 0 ? 'text-rose-300' : 'text-emerald-300'}`}>
            {weakOrReusedCount}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-700/60 bg-[#141E33] p-4">
          <p className="text-xs text-slate-400">Expiring ≤ 30d</p>
          <p className={`text-2xl font-bold mt-1 tabular-nums ${expiringSoonCount > 0 ? 'text-amber-300' : 'text-emerald-300'}`}>
            {expiringSoonCount}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-700/60 bg-[#141E33] p-4">
          <p className="text-xs text-slate-400">Agent Access</p>
          <p className="text-base font-semibold mt-1.5 text-emerald-300 inline-flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4" />
            Isolated
          </p>
        </div>
      </div>

      {/* Users' Input — Agentic Security Audit Assistant */}
      <section className="rounded-2xl border border-slate-700/60 bg-[#141E33] p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[#22D3EE]" />
            Users&apos; Input — Security Audit Assistant
          </h2>
          <span className="font-mono text-[11px] text-slate-400">
            Metadata-only audit · Never logs secrets
          </span>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            runAgentPrompt();
          }}
          className="flex flex-col sm:flex-row gap-2.5"
        >
          <input
            type="text"
            value={agentPrompt}
            onChange={(e) => setAgentPrompt(e.target.value)}
            placeholder="Try: “Audit weak & reused”, “Expiring soon”, “Add Staging API key”, or “Security checklist”"
            className="flex-1 h-10 rounded-lg bg-[#0B1220] border border-slate-700 px-3 text-xs focus:outline-none focus:border-[#22D3EE]"
          />
          <button
            type="submit"
            className="px-4 h-10 rounded-lg bg-[#22D3EE] text-slate-950 text-xs font-semibold hover:brightness-110 whitespace-nowrap"
          >
            Run Audit
          </button>
        </form>

        <div className="flex flex-wrap items-center gap-2 text-[11px]">
          {[
            'Audit weak & reused',
            'Expiring soon',
            'Security checklist',
            'Add Hostinger Staging API key',
          ].map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => runAgentPrompt(preset)}
              className="px-2.5 py-1 rounded-lg bg-[#0B1220] border border-slate-700/80 text-slate-300 hover:border-[#22D3EE] hover:text-white"
            >
              {preset}
            </button>
          ))}
        </div>

        {auditReport && (
          <div className="rounded-xl bg-[#0B1220] border border-slate-700/70 p-3.5 text-xs space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-semibold text-[#22D3EE]">{auditReport.summary}</p>
              <div className="flex items-center gap-2">
                {auditReport.actionType === 'rotate-weak' && (
                  <button
                    type="button"
                    onClick={handleRotateAllWeak}
                    className="px-3 py-1 rounded-lg bg-[#22D3EE] text-slate-950 font-semibold hover:brightness-110"
                  >
                    {auditReport.actionLabel}
                  </button>
                )}
                {auditReport.actionType === 'filter-expiring' && (
                  <button
                    type="button"
                    onClick={() => setOnlyExpiring(true)}
                    className="px-3 py-1 rounded-lg bg-[#22D3EE] text-slate-950 font-semibold hover:brightness-110"
                  >
                    {auditReport.actionLabel}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setAuditReport(null)}
                  className="text-slate-400 hover:text-white"
                  aria-label="Clear audit output"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
            <ul className="list-disc pl-5 space-y-1 text-slate-300">
              {auditReport.details.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </div>
        )}
      </section>

      {/* Add Entry Form */}
      {addOpen && (
        <form
          onSubmit={handleAddEntry}
          className="rounded-2xl border border-slate-700/60 bg-[#141E33] p-5 space-y-3"
        >
          <h2 className="text-sm font-semibold">Add Sample Vault Entry</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            <input
              required
              type="text"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="Label (e.g., Staging API)"
              className="h-10 rounded-lg bg-[#0B1220] border border-slate-700 px-3 focus:outline-none focus:border-[#22D3EE]"
            />
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as VaultEntry['category'])}
              className="h-10 rounded-lg bg-[#0B1220] border border-slate-700 px-3 focus:outline-none focus:border-[#22D3EE]"
            >
              <option value="Servers">Servers</option>
              <option value="API Keys">API Keys</option>
              <option value="Social">Social</option>
              <option value="Finance">Finance</option>
              <option value="Personal">Personal</option>
            </select>
            <input
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="Username or email"
              className="h-10 rounded-lg bg-[#0B1220] border border-slate-700 px-3 focus:outline-none focus:border-[#22D3EE]"
            />
            <input
              required
              type="password"
              value={secret}
              onChange={(e) => setSecret(e.target.value)}
              placeholder="Sample secret value"
              className="h-10 rounded-lg bg-[#0B1220] border border-slate-700 px-3 font-mono focus:outline-none focus:border-[#22D3EE]"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 text-xs">
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional notes (never enter sensitive secrets)"
              className="sm:col-span-6 h-10 rounded-lg bg-[#0B1220] border border-slate-700 px-3 focus:outline-none focus:border-[#22D3EE]"
            />
            <label className="sm:col-span-2 flex items-center gap-1.5 h-10 rounded-lg bg-[#0B1220] border border-slate-700 px-2.5">
              <span className="text-slate-400 shrink-0">Exp</span>
              <input
                type="number"
                min={1}
                max={3650}
                value={expiresInDays}
                onChange={(e) => setExpiresInDays(Number(e.target.value))}
                className="w-full bg-transparent font-mono focus:outline-none"
              />
              <span className="text-slate-400 shrink-0">d</span>
            </label>
            <button
              type="button"
              onClick={() => setSecret(generated)}
              className="sm:col-span-2 px-3 h-10 rounded-lg border border-slate-700 bg-[#0B1220] font-medium hover:border-[#22D3EE] whitespace-nowrap"
            >
              Use Generated
            </button>
            <button
              type="submit"
              className="sm:col-span-2 px-4 h-10 rounded-lg bg-[#22D3EE] text-slate-950 font-semibold hover:brightness-110 whitespace-nowrap"
            >
              Save Entry
            </button>
          </div>
        </form>
      )}

      {/* Strong Password Generator */}
      <section className="rounded-2xl border border-slate-700/60 bg-[#141E33] p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-[#22D3EE]" />
            Strong Password Generator
          </h2>
          <span className={`font-mono text-xs font-semibold ${genStrength.tone}`}>
            Strength: {genStrength.label}
          </span>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
          <div className="flex-1 rounded-xl bg-[#0B1220] border border-slate-700 px-3.5 py-2.5 font-mono text-xs sm:text-sm break-all select-all">
            {generated}
          </div>
          <button
            type="button"
            onClick={handleRegenerate}
            className="px-3.5 py-2.5 rounded-xl bg-[#0B1220] border border-slate-700 text-xs font-medium hover:border-[#22D3EE] inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Regenerate
          </button>
          <button
            type="button"
            onClick={() => copySecret('generator', generated)}
            className="px-3.5 py-2.5 rounded-xl bg-[#22D3EE] text-slate-950 text-xs font-semibold hover:brightness-110 inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
          >
            {copiedId === 'generator' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            {copiedId === 'generator' ? 'Copied' : 'Copy'}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-4 text-xs text-slate-300 pt-1">
          <label className="inline-flex items-center gap-2">
            <span className="font-mono tabular-nums">Length: {genLen}</span>
            <input
              type="range"
              min="12"
              max="40"
              value={genLen}
              onChange={(e) => {
                const n = Number(e.target.value);
                setGenLen(n);
                setGenerated(generateStrongSecret(n, genOpts));
              }}
              className="accent-[#22D3EE]"
            />
          </label>
          {(
            [
              ['upper', 'A-Z'],
              ['lower', 'a-z'],
              ['numbers', '0-9'],
              ['symbols', 'Symbols'],
            ] as const
          ).map(([key, labelText]) => (
            <label key={key} className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={genOpts[key]}
                onChange={(e) => {
                  const next = { ...genOpts, [key]: e.target.checked };
                  setGenOpts(next);
                  setGenerated(generateStrongSecret(genLen, next));
                }}
                className="accent-[#22D3EE]"
              />
              <span>{labelText}</span>
            </label>
          ))}
        </div>
      </section>

      {/* Vault Entries */}
      <section className="rounded-2xl border border-slate-700/60 bg-[#141E33] p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="text-sm font-semibold">Stored Entries (Session Sample)</h2>
            <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={onlyExpiring}
                onChange={(e) => setOnlyExpiring(e.target.checked)}
                className="accent-[#22D3EE]"
              />
              Expiring ≤ 30d
            </label>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search vault..."
                className="h-9 pl-8 pr-3 rounded-lg bg-[#0B1220] border border-slate-700 text-xs w-44 focus:outline-none focus:border-[#22D3EE]"
              />
            </div>
            <div className="flex items-center gap-1 p-1 rounded-lg border border-slate-700/70 overflow-x-auto">
              {(['All', 'Servers', 'API Keys', 'Social', 'Finance', 'Personal'] as const).map(
                (cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategoryFilter(cat)}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-medium whitespace-nowrap ${
                      categoryFilter === cat
                        ? 'bg-[#22D3EE] text-slate-950 font-semibold'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {cat}
                  </button>
                )
              )}
            </div>
          </div>
        </div>

        <div className="divide-y divide-slate-700/60">
          {filteredEntries.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-400">
              No vault entries match your filter.
            </p>
          ) : (
            filteredEntries.map((entry) => {
              const revealed = Boolean(revealedIds[entry.id]);
              const strength = scoreStrength(entry.secret);
              const isEditing = editingId === entry.id && editDraft !== null;
              const confirmingDelete = confirmDeleteId === entry.id;

              if (isEditing && editDraft) {
                return (
                  <div key={entry.id} className="py-4 space-y-2.5 text-xs">
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-2.5">
                      <input
                        type="text"
                        value={editDraft.label}
                        onChange={(e) => setEditDraft({ ...editDraft, label: e.target.value })}
                        placeholder="Label"
                        className="h-9 rounded-lg bg-[#0B1220] border border-slate-600 px-3 focus:outline-none focus:border-[#22D3EE]"
                      />
                      <select
                        value={editDraft.category}
                        onChange={(e) =>
                          setEditDraft({
                            ...editDraft,
                            category: e.target.value as VaultEntry['category'],
                          })
                        }
                        className="h-9 rounded-lg bg-[#0B1220] border border-slate-600 px-3 focus:outline-none focus:border-[#22D3EE]"
                      >
                        <option value="Servers">Servers</option>
                        <option value="API Keys">API Keys</option>
                        <option value="Social">Social</option>
                        <option value="Finance">Finance</option>
                        <option value="Personal">Personal</option>
                      </select>
                      <input
                        type="text"
                        value={editDraft.username}
                        onChange={(e) => setEditDraft({ ...editDraft, username: e.target.value })}
                        placeholder="Username or email"
                        className="h-9 rounded-lg bg-[#0B1220] border border-slate-600 px-3 focus:outline-none focus:border-[#22D3EE]"
                      />
                      <input
                        type="text"
                        value={editDraft.secret}
                        onChange={(e) => setEditDraft({ ...editDraft, secret: e.target.value })}
                        placeholder="Sample secret value"
                        className="h-9 rounded-lg bg-[#0B1220] border border-slate-600 px-3 font-mono focus:outline-none focus:border-[#22D3EE]"
                      />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                      <input
                        type="text"
                        value={editDraft.notes}
                        onChange={(e) => setEditDraft({ ...editDraft, notes: e.target.value })}
                        placeholder="Notes"
                        className="sm:col-span-6 h-9 rounded-lg bg-[#0B1220] border border-slate-600 px-3 focus:outline-none focus:border-[#22D3EE]"
                      />
                      <label className="sm:col-span-2 flex items-center gap-1.5 h-9 rounded-lg bg-[#0B1220] border border-slate-600 px-2.5">
                        <span className="text-slate-400">Exp</span>
                        <input
                          type="number"
                          min={1}
                          max={3650}
                          value={editDraft.expiresInDays}
                          onChange={(e) =>
                            setEditDraft({ ...editDraft, expiresInDays: Number(e.target.value) })
                          }
                          className="w-full bg-transparent font-mono focus:outline-none"
                        />
                        <span className="text-slate-400">d</span>
                      </label>
                      <button
                        type="button"
                        onClick={() => setEditDraft({ ...editDraft, secret: generated })}
                        className="sm:col-span-2 h-9 rounded-lg border border-slate-600 bg-[#0B1220] hover:border-[#22D3EE]"
                      >
                        Use Generated
                      </button>
                      <div className="sm:col-span-2 flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleSaveEdit(entry.id)}
                          disabled={!editDraft.label.trim() || !editDraft.secret.trim()}
                          className="flex-1 h-9 rounded-lg bg-[#22D3EE] text-slate-950 font-semibold disabled:opacity-40"
                        >
                          Save
                        </button>
                        <button
                          type="button"
                          onClick={handleCancelEdit}
                          className="h-9 px-2.5 rounded-lg border border-slate-600 text-slate-300 hover:text-white"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  </div>
                );
              }

              return (
                <div
                  key={entry.id}
                  className="py-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2">
                      <span className="font-semibold text-sm text-white">{entry.label}</span>
                      <span className="font-mono text-[11px] text-slate-400">
                        {entry.category} · <span className={strength.tone}>{strength.label}</span>
                      </span>
                    </div>
                    <p className="font-mono text-[11.5px] text-slate-300">
                      {entry.username} · Rotated {entry.lastRotated} · Expires in{' '}
                      <span className={entry.expiresInDays <= 30 ? 'text-amber-300' : 'text-slate-300'}>
                        {entry.expiresInDays}d
                      </span>
                    </p>
                    <p className="text-[11.5px] text-slate-400">{entry.notes}</p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <span className="font-mono text-[11.5px] rounded-lg bg-[#0B1220] border border-slate-700 px-3 py-1.5 min-w-[150px] text-slate-200">
                      {revealed ? entry.secret : '••••••••••••••••'}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setRevealedIds((prev) => ({ ...prev, [entry.id]: !prev[entry.id] }))
                      }
                      aria-label={revealed ? `Hide ${entry.label}` : `Reveal ${entry.label}`}
                      className="p-2 rounded-lg bg-[#0B1220] border border-slate-700 text-slate-300 hover:border-[#22D3EE]"
                    >
                      {revealed ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => copySecret(entry.id, entry.secret)}
                      aria-label={`Copy ${entry.label}`}
                      className="p-2 rounded-lg bg-[#0B1220] border border-slate-700 text-slate-300 hover:border-[#22D3EE]"
                    >
                      {copiedId === entry.id ? (
                        <Check className="w-3.5 h-3.5 text-emerald-300" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleStartEdit(entry)}
                      aria-label={`Edit ${entry.label}`}
                      className="p-2 rounded-lg bg-[#0B1220] border border-slate-700 text-slate-300 hover:border-[#22D3EE]"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRotateEntry(entry.id)}
                      title="Rotate with generated strong secret"
                      className="px-2.5 py-1.5 rounded-lg bg-[#0B1220] border border-slate-700 text-[11px] font-medium hover:border-[#22D3EE]"
                    >
                      Rotate
                    </button>
                    {confirmingDelete ? (
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleDeleteEntry(entry.id)}
                          className="px-2 py-1.5 rounded-lg bg-rose-500 text-white text-[11px] font-semibold"
                        >
                          Delete
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-2 py-1.5 rounded-lg border border-slate-600 text-slate-300 text-[11px]"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(entry.id)}
                        aria-label={`Delete ${entry.label}`}
                        className="p-2 rounded-lg bg-[#0B1220] border border-slate-700 text-slate-400 hover:text-rose-300 hover:border-rose-400/50"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </section>
    </div>
  );
}
