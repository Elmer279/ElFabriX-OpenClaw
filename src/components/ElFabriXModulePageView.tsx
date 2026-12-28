import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Lock,
  MessageSquareText,
  Pencil,
  Plug,
  Plus,
  RotateCcw,
  Save,
  Search,
  Send,
  ShieldCheck,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import { TASK_MODULES, type TaskModule } from '../data/elfabrixCommandData';
import {
  MODULE_WORKSPACES,
  type WorkspaceRecord,
  type WorkspaceRecordPriority,
  type WorkspaceRecordStatus,
} from '../data/elfabrixModuleWorkspaces';
import type { NavSection } from '../types';
import { downloadCsv, downloadJson } from '../utils/export';
import { ElFabriXCalendarView } from './ElFabriXCalendarView';

export function getElFabriXModuleBySection(section: NavSection): TaskModule | undefined {
  if (!section.startsWith('efx-mod-')) return undefined;
  const code = section.replace('efx-mod-', '').toUpperCase();
  return TASK_MODULES.find((m) => m.code === code);
}

interface PersistedModuleState {
  records: WorkspaceRecord[];
  enabledOps: Record<string, boolean>;
  policyNotes: string;
}

function getStorageKey(code: string): string {
  return `elfabrix-module-workspace-v1-${code}`;
}

function loadModuleState(module: TaskModule): PersistedModuleState {
  const ws = MODULE_WORKSPACES[module.code];
  const defaultOps: Record<string, boolean> = {};
  module.operations.forEach((op) => {
    defaultOps[op] = true;
  });
  const fallback: PersistedModuleState = {
    records: ws?.initialRecords ?? [],
    enabledOps: defaultOps,
    policyNotes: ws?.initialNotes ?? module.permissions,
  };
  try {
    const raw = localStorage.getItem(getStorageKey(module.code));
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<PersistedModuleState>;
    return {
      records: Array.isArray(parsed.records) ? parsed.records : fallback.records,
      enabledOps:
        parsed.enabledOps && typeof parsed.enabledOps === 'object'
          ? { ...defaultOps, ...parsed.enabledOps }
          : defaultOps,
      policyNotes:
        typeof parsed.policyNotes === 'string' ? parsed.policyNotes : fallback.policyNotes,
    };
  } catch {
    return fallback;
  }
}

function shortTimestamp(): string {
  return new Intl.DateTimeFormat('en-PH', {
    timeZone: 'Asia/Manila',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date());
}

interface ElFabriXModulePageViewProps {
  module: TaskModule;
  onBackToCommandCenter: () => void;
}

export function ElFabriXModulePageView({
  module,
  onBackToCommandCenter,
}: ElFabriXModulePageViewProps) {
  const ws = MODULE_WORKSPACES[module.code] ?? MODULE_WORKSPACES.B;

  const [records, setRecords] = useState<WorkspaceRecord[]>(() => loadModuleState(module).records);
  const [enabledOps, setEnabledOps] = useState<Record<string, boolean>>(
    () => loadModuleState(module).enabledOps
  );
  const [policyNotes, setPolicyNotes] = useState<string>(
    () => loadModuleState(module).policyNotes
  );

  // Agentic User Input box
  const [agentPrompt, setAgentPrompt] = useState('');
  const [agentNotice, setAgentNotice] = useState<string | null>(null);

  // Filters & search
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'All' | WorkspaceRecordStatus>('All');
  const [categoryFilter, setCategoryFilter] = useState<string>('All');

  // Add form state
  const [addOpen, setAddOpen] = useState(false);
  const [draftTitle, setDraftTitle] = useState('');
  const [draftCategory, setDraftCategory] = useState(ws.categories[0]);
  const [draftTarget, setDraftTarget] = useState('');
  const [draftDetail, setDraftDetail] = useState('');
  const [draftSchedule, setDraftSchedule] = useState('');
  const [draftPriority, setDraftPriority] = useState<WorkspaceRecordPriority>('Normal');
  const [draftApproval, setDraftApproval] = useState(false);

  // Inline edit state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<WorkspaceRecord | null>(null);

  // Confirm delete / reset state
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [policySaved, setPolicySaved] = useState(false);
  const addFormRef = useRef<HTMLFormElement | null>(null);

  useEffect(() => {
    try {
      const payload: PersistedModuleState = { records, enabledOps, policyNotes };
      localStorage.setItem(getStorageKey(module.code), JSON.stringify(payload));
    } catch {
      // Ignore storage quota errors
    }
  }, [module.code, records, enabledOps, policyNotes]);

  useEffect(() => {
    if (!agentNotice) return;
    const t = window.setTimeout(() => setAgentNotice(null), 4000);
    return () => window.clearTimeout(t);
  }, [agentNotice]);

  const counts = useMemo(() => {
    return {
      total: records.length,
      active: records.filter((r) => r.status === 'Active').length,
      pending: records.filter((r) => r.status === 'Pending Approval').length,
      completed: records.filter((r) => r.status === 'Completed').length,
    };
  }, [records]);

  const filteredRecords = useMemo(() => {
    const q = search.trim().toLowerCase();
    return records.filter((rec) => {
      if (statusFilter !== 'All' && rec.status !== statusFilter) return false;
      if (categoryFilter !== 'All' && rec.category !== categoryFilter) return false;
      if (
        q &&
        !rec.title.toLowerCase().includes(q) &&
        !rec.target.toLowerCase().includes(q) &&
        !rec.detail.toLowerCase().includes(q) &&
        !rec.category.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [records, search, statusFilter, categoryFilter]);

  const statusColor =
    module.status === 'READY'
      ? 'text-emerald-300'
      : module.status === 'NEEDS SETUP'
      ? 'text-amber-300'
      : 'text-rose-300';

  const recordStatusColor = (st: WorkspaceRecordStatus) => {
    if (st === 'Completed') return 'text-emerald-300';
    if (st === 'Active') return 'text-[#22D3EE]';
    if (st === 'Pending Approval') return 'text-amber-300';
    return 'text-slate-400';
  };

  // Agentic natural-language quick input handler
  const handleAgentSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const text = agentPrompt.trim();
    if (!text) return;
    const lower = text.toLowerCase();
    const isSensitive = ws.sensitiveKeywords.some((kw) => lower.includes(kw));
    const matchedCat =
      ws.categories.find((c) => lower.includes(c.toLowerCase().split(' ')[0])) ??
      ws.categories[0];
    const title = text.length > 64 ? `${text.slice(0, 64).trim()}…` : text;
    const priority: WorkspaceRecordPriority = /(urgent|critical|asap|immediately|security)/.test(
      lower
    )
      ? 'High'
      : 'Normal';

    const created: WorkspaceRecord = {
      id: `mod-${module.code.toLowerCase()}-${Date.now()}`,
      title,
      category: matchedCat,
      target: module.owner,
      detail: text,
      status: isSensitive ? 'Pending Approval' : 'Draft',
      priority,
      schedule: 'Unscheduled',
      requiresApproval: isSensitive,
      updatedAt: shortTimestamp(),
    };
    setRecords((prev) => [created, ...prev]);
    setAgentPrompt('');
    setAgentNotice(
      isSensitive
        ? `Added to list as Pending Approval — sensitive keyword detected under Section 9 policy.`
        : `Drafted ${ws.itemNoun} from Sir Elmer’s input and saved locally.`
    );
  };

  const handleAddRecord = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draftTitle.trim()) return;
    const created: WorkspaceRecord = {
      id: `mod-${module.code.toLowerCase()}-${Date.now()}`,
      title: draftTitle.trim(),
      category: draftCategory,
      target: draftTarget.trim() || module.owner,
      detail: draftDetail.trim() || 'No additional notes.',
      status: draftApproval ? 'Pending Approval' : 'Draft',
      priority: draftPriority,
      schedule: draftSchedule.trim() || 'Unscheduled',
      requiresApproval: draftApproval,
      updatedAt: shortTimestamp(),
    };
    setRecords((prev) => [created, ...prev]);
    setDraftTitle('');
    setDraftTarget('');
    setDraftDetail('');
    setDraftSchedule('');
    setDraftPriority('Normal');
    setDraftApproval(false);
    setAddOpen(false);
    setAgentNotice(`Saved new ${ws.itemNoun}: “${created.title}”.`);
  };

  const startEdit = (rec: WorkspaceRecord) => {
    setEditingId(rec.id);
    setEditDraft({ ...rec });
    setConfirmDeleteId(null);
  };

  const saveEdit = () => {
    if (!editDraft || !editDraft.title.trim()) return;
    const updated: WorkspaceRecord = {
      ...editDraft,
      title: editDraft.title.trim(),
      updatedAt: shortTimestamp(),
    };
    setRecords((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
    setEditingId(null);
    setEditDraft(null);
    setAgentNotice(`Updated “${updated.title}”.`);
  };

  const duplicateRecord = (rec: WorkspaceRecord) => {
    const copy: WorkspaceRecord = {
      ...rec,
      id: `mod-${module.code.toLowerCase()}-${Date.now()}`,
      title: `${rec.title} (Copy)`,
      status: 'Draft',
      updatedAt: shortTimestamp(),
    };
    setRecords((prev) => [copy, ...prev]);
    setAgentNotice(`Duplicated “${rec.title}”.`);
  };

  const updateStatus = (id: string, nextStatus: WorkspaceRecordStatus) => {
    setRecords((prev) =>
      prev.map((r) =>
        r.id === id ? { ...r, status: nextStatus, updatedAt: shortTimestamp() } : r
      )
    );
  };

  const deleteRecord = (id: string) => {
    setRecords((prev) => prev.filter((r) => r.id !== id));
    setConfirmDeleteId(null);
    setAgentNotice(`Deleted ${ws.itemNoun.toLowerCase()} from list.`);
  };

  const handleExportJson = () => {
    downloadJson(`elfabrix-module-${module.code.toLowerCase()}.json`, {
      module: module.name,
      code: module.code,
      owner: module.owner,
      exportedAt: new Date().toISOString(),
      policyNotes,
      enabledOperations: Object.entries(enabledOps)
        .filter(([, on]) => on)
        .map(([name]) => name),
      records,
    });
  };

  const handleExportCsv = () => {
    downloadCsv(
      `elfabrix-module-${module.code.toLowerCase()}.csv`,
      records.map((r) => ({
        Title: r.title,
        Category: r.category,
        Target: r.target,
        Status: r.status,
        Priority: r.priority,
        Schedule: r.schedule,
        RequiresApproval: r.requiresApproval ? 'Yes' : 'No',
        Detail: r.detail,
        UpdatedAt: r.updatedAt,
      }))
    );
  };

  const handleReset = () => {
    try {
      localStorage.removeItem(getStorageKey(module.code));
    } catch {
      // ignore
    }
    const fresh = loadModuleState(module);
    setRecords(fresh.records);
    setEnabledOps(fresh.enabledOps);
    setPolicyNotes(fresh.policyNotes);
    setConfirmReset(false);
    setAgentNotice(`Reset ${module.name} to default sample workspace.`);
  };

  return (
    <div className="rounded-2xl border border-slate-800 bg-[#0B1220] text-[#E5E7EB] p-4 sm:p-6 space-y-5">
      {/* Header */}
      <header className="rounded-2xl border border-slate-700/60 bg-[#141E33] p-5 flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div className="space-y-1.5 min-w-0">
          <button
            type="button"
            onClick={onBackToCommandCenter}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#22D3EE] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 rounded"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to ElFabriX Command Center</span>
          </button>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#E5E7EB]">
            {module.name}
          </h1>
          <p className="text-xs text-slate-300">{ws.subtitle}</p>
          <p className="text-[11.5px] font-mono text-slate-400">
            <span className={`font-semibold ${statusColor}`}>{module.status}</span>
            <span aria-hidden="true"> · </span>
            <span>Owner: {module.owner}</span>
            <span aria-hidden="true"> · </span>
            <span>Phase 1 Local Workspace</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {confirmReset ? (
            <div className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B1220] border border-rose-400/45 px-2.5 py-1.5 text-[11px]">
              <span className="text-rose-200">Reset?</span>
              <button
                type="button"
                onClick={handleReset}
                className="px-2 py-0.5 rounded bg-rose-500 text-white font-semibold"
              >
                Confirm
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="px-2 py-0.5 rounded text-slate-300 hover:bg-white/10"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="px-3 py-2 rounded-lg border border-slate-700 bg-[#0B1220] text-xs font-medium hover:border-slate-500 inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset
            </button>
          )}
          <button
            type="button"
            onClick={handleExportCsv}
            className="px-3 py-2 rounded-lg border border-slate-700 bg-[#0B1220] text-xs font-medium hover:border-[#22D3EE] inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            CSV
          </button>
          <button
            type="button"
            onClick={handleExportJson}
            className="px-3 py-2 rounded-lg border border-slate-700 bg-[#0B1220] text-xs font-medium hover:border-[#22D3EE] inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            JSON
          </button>
          <button
            type="button"
            onClick={() => setAddOpen((v) => !v)}
            className="px-4 py-2 rounded-lg bg-[#22D3EE] text-slate-950 text-xs font-semibold hover:brightness-110 inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            {addOpen ? 'Close Form' : `Add ${ws.itemNoun}`}
          </button>
        </div>
      </header>

      {/* Live KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="rounded-2xl border border-slate-700/60 bg-[#141E33] p-4">
          <p className="text-xs text-slate-400">Total {ws.itemNoun}s</p>
          <p className="text-2xl font-bold mt-1 tabular-nums">{counts.total}</p>
        </div>
        <div className="rounded-2xl border border-slate-700/60 bg-[#141E33] p-4">
          <p className="text-xs text-slate-400">Active</p>
          <p className="text-2xl font-bold mt-1 tabular-nums text-[#22D3EE]">{counts.active}</p>
        </div>
        <div className="rounded-2xl border border-slate-700/60 bg-[#141E33] p-4">
          <p className="text-xs text-slate-400">Pending Approval</p>
          <p
            className={`text-2xl font-bold mt-1 tabular-nums ${
              counts.pending > 0 ? 'text-amber-300' : 'text-slate-300'
            }`}
          >
            {counts.pending}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-700/60 bg-[#141E33] p-4">
          <p className="text-xs text-slate-400">Completed</p>
          <p className="text-2xl font-bold mt-1 tabular-nums text-emerald-300">
            {counts.completed}
          </p>
        </div>
      </div>

      {/* Calendar Display for Calendar & Scheduling (Module D) */}
      {module.code === 'D' && (
        <ElFabriXCalendarView
          records={records}
          onQuickAddForDate={(isoDate) => {
            setDraftSchedule(`${isoDate} · 09:00 AM`);
            setAddOpen(true);
            setAgentNotice(`Ready to add an event on ${isoDate}.`);
            window.requestAnimationFrame(() => {
              addFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
            });
          }}
          onSelectRecord={(rec) => startEdit(rec)}
        />
      )}

      {/* Users' Input — Agentic Quick Command Composer */}
      <section className="rounded-2xl border border-slate-700/60 bg-[#141E33] p-5 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold flex items-center gap-2">
              <MessageSquareText className="w-4 h-4 text-[#22D3EE]" />
              Users&apos; Input — Agentic Composer
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Describe what {module.owner} should prepare or track. Sensitive actions automatically route to Pending Approval.
            </p>
          </div>
          {agentNotice && (
            <span className="text-xs font-mono text-[#22D3EE]">{agentNotice}</span>
          )}
        </div>

        <form onSubmit={handleAgentSubmit} className="flex flex-col sm:flex-row gap-2.5">
          <input
            type="text"
            value={agentPrompt}
            onChange={(e) => setAgentPrompt(e.target.value)}
            placeholder={ws.agentPromptPlaceholder}
            aria-label={`Users input for ${module.name}`}
            className="flex-1 h-11 rounded-xl bg-[#0B1220] border border-slate-700 px-4 text-sm focus:outline-none focus:border-[#22D3EE]"
          />
          <button
            type="submit"
            disabled={!agentPrompt.trim()}
            className="h-11 px-5 rounded-xl bg-[#22D3EE] text-slate-950 text-xs font-semibold hover:brightness-110 disabled:opacity-40 inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
          >
            <Send className="w-3.5 h-3.5" />
            <span>{ws.agentActionLabel}</span>
          </button>
        </form>
      </section>

      {/* Add Form */}
      {addOpen && (
        <form
          ref={addFormRef}
          onSubmit={handleAddRecord}
          className="rounded-2xl border border-[#22D3EE]/45 bg-[#141E33] p-5 space-y-3 text-xs"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold">New {ws.itemNoun}</h2>
            <button
              type="button"
              onClick={() => setAddOpen(false)}
              className="text-slate-400 hover:text-white"
              aria-label="Close form"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
            <input
              required
              type="text"
              value={draftTitle}
              onChange={(e) => setDraftTitle(e.target.value)}
              placeholder={ws.fieldLabels.title}
              className="h-10 rounded-lg bg-[#0B1220] border border-slate-700 px-3 focus:outline-none focus:border-[#22D3EE]"
            />
            <select
              value={draftCategory}
              onChange={(e) => setDraftCategory(e.target.value)}
              className="h-10 rounded-lg bg-[#0B1220] border border-slate-700 px-3 focus:outline-none focus:border-[#22D3EE]"
            >
              {ws.categories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={draftTarget}
              onChange={(e) => setDraftTarget(e.target.value)}
              placeholder={ws.fieldLabels.target}
              className="h-10 rounded-lg bg-[#0B1220] border border-slate-700 px-3 focus:outline-none focus:border-[#22D3EE]"
            />
            <input
              type="text"
              value={draftSchedule}
              onChange={(e) => setDraftSchedule(e.target.value)}
              placeholder={ws.fieldLabels.schedule}
              className="h-10 rounded-lg bg-[#0B1220] border border-slate-700 px-3 focus:outline-none focus:border-[#22D3EE]"
            />
          </div>

          <textarea
            rows={3}
            value={draftDetail}
            onChange={(e) => setDraftDetail(e.target.value)}
            placeholder={ws.fieldLabels.detail}
            className="w-full rounded-lg bg-[#0B1220] border border-slate-700 px-3 py-2.5 focus:outline-none focus:border-[#22D3EE] resize-y"
          />

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-4">
              <label className="inline-flex items-center gap-2">
                <span className="text-slate-400">Priority:</span>
                <select
                  value={draftPriority}
                  onChange={(e) => setDraftPriority(e.target.value as WorkspaceRecordPriority)}
                  className="h-8 rounded-md bg-[#0B1220] border border-slate-700 px-2 focus:outline-none focus:border-[#22D3EE]"
                >
                  <option value="Low">Low</option>
                  <option value="Normal">Normal</option>
                  <option value="High">High</option>
                </select>
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draftApproval}
                  onChange={(e) => setDraftApproval(e.target.checked)}
                  className="accent-[#22D3EE]"
                />
                <span>Requires Sir Elmer’s approval</span>
              </label>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setAddOpen(false)}
                className="px-3.5 py-2 rounded-lg border border-slate-700 bg-[#0B1220] text-slate-300 hover:text-white"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-[#22D3EE] text-slate-950 font-semibold hover:brightness-110 inline-flex items-center gap-1.5"
              >
                <Save className="w-3.5 h-3.5" />
                Save {ws.itemNoun}
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Interactive Record List (Search, Filter, Edit, Approve, Delete) */}
      <section className="rounded-2xl border border-slate-700/60 bg-[#141E33] p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <h2 className="text-sm font-semibold">
            {ws.itemNoun} List ({filteredRecords.length})
          </h2>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search items..."
                className="h-9 pl-8 pr-3 rounded-lg bg-[#0B1220] border border-slate-700 text-xs w-44 focus:outline-none focus:border-[#22D3EE]"
              />
            </div>

            <select
              aria-label="Filter by category"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="h-9 rounded-lg bg-[#0B1220] border border-slate-700 px-2.5 text-xs focus:outline-none focus:border-[#22D3EE]"
            >
              <option value="All">All categories</option>
              {ws.categories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>

            <div className="flex items-center gap-1 p-1 rounded-lg border border-slate-700/70 overflow-x-auto">
              {(['All', 'Active', 'Pending Approval', 'Draft', 'Completed'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-medium whitespace-nowrap ${
                    statusFilter === st
                      ? 'bg-[#22D3EE] text-slate-950 font-semibold'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="divide-y divide-slate-700/60">
          {filteredRecords.length === 0 ? (
            <div className="py-8 text-center space-y-2">
              <p className="text-xs text-slate-400">
                No {ws.itemNoun.toLowerCase()}s match your current filter.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setStatusFilter('All');
                  setCategoryFilter('All');
                  setAddOpen(true);
                }}
                className="px-3.5 py-1.5 rounded-lg bg-[#22D3EE] text-slate-950 text-xs font-semibold"
              >
                Add First {ws.itemNoun}
              </button>
            </div>
          ) : (
            filteredRecords.map((rec) => {
              const isEditing = editingId === rec.id && editDraft;

              if (isEditing) {
                return (
                  <div key={rec.id} className="py-4 space-y-2.5 text-xs">
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-2.5">
                      <input
                        type="text"
                        value={editDraft.title}
                        onChange={(e) =>
                          setEditDraft({ ...editDraft, title: e.target.value })
                        }
                        className="h-9 rounded-lg bg-[#0B1220] border border-[#22D3EE] px-3 focus:outline-none"
                      />
                      <select
                        value={editDraft.category}
                        onChange={(e) =>
                          setEditDraft({ ...editDraft, category: e.target.value })
                        }
                        className="h-9 rounded-lg bg-[#0B1220] border border-slate-700 px-2.5 focus:outline-none"
                      >
                        {ws.categories.map((cat) => (
                          <option key={cat} value={cat}>
                            {cat}
                          </option>
                        ))}
                      </select>
                      <input
                        type="text"
                        value={editDraft.target}
                        onChange={(e) =>
                          setEditDraft({ ...editDraft, target: e.target.value })
                        }
                        className="h-9 rounded-lg bg-[#0B1220] border border-slate-700 px-3 focus:outline-none"
                      />
                      <input
                        type="text"
                        value={editDraft.schedule}
                        onChange={(e) =>
                          setEditDraft({ ...editDraft, schedule: e.target.value })
                        }
                        className="h-9 rounded-lg bg-[#0B1220] border border-slate-700 px-3 focus:outline-none"
                      />
                    </div>
                    <textarea
                      rows={2}
                      value={editDraft.detail}
                      onChange={(e) =>
                        setEditDraft({ ...editDraft, detail: e.target.value })
                      }
                      className="w-full rounded-lg bg-[#0B1220] border border-slate-700 px-3 py-2 focus:outline-none"
                    />
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-3">
                        <select
                          value={editDraft.status}
                          onChange={(e) =>
                            setEditDraft({
                              ...editDraft,
                              status: e.target.value as WorkspaceRecordStatus,
                            })
                          }
                          className="h-8 rounded-md bg-[#0B1220] border border-slate-700 px-2"
                        >
                          <option value="Draft">Draft</option>
                          <option value="Active">Active</option>
                          <option value="Pending Approval">Pending Approval</option>
                          <option value="Completed">Completed</option>
                        </select>
                        <select
                          value={editDraft.priority}
                          onChange={(e) =>
                            setEditDraft({
                              ...editDraft,
                              priority: e.target.value as WorkspaceRecordPriority,
                            })
                          }
                          className="h-8 rounded-md bg-[#0B1220] border border-slate-700 px-2"
                        >
                          <option value="Low">Low</option>
                          <option value="Normal">Normal</option>
                          <option value="High">High</option>
                        </select>
                        <label className="inline-flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={editDraft.requiresApproval}
                            onChange={(e) =>
                              setEditDraft({
                                ...editDraft,
                                requiresApproval: e.target.checked,
                              })
                            }
                            className="accent-[#22D3EE]"
                          />
                          <span>Approval required</span>
                        </label>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(null);
                            setEditDraft(null);
                          }}
                          className="px-3 py-1.5 rounded-lg border border-slate-700 bg-[#0B1220] text-slate-300"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={saveEdit}
                          className="px-3.5 py-1.5 rounded-lg bg-[#22D3EE] text-slate-950 font-semibold inline-flex items-center gap-1"
                        >
                          <Save className="w-3.5 h-3.5" />
                          Save
                        </button>
                      </div>
                    </div>
                  </div>
                );
              }

              return (
                <div
                  key={rec.id}
                  className="py-4 flex flex-col xl:flex-row xl:items-center justify-between gap-3 text-xs"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-baseline gap-x-2">
                      <span className="font-semibold text-sm text-white">{rec.title}</span>
                      <span className={`font-mono text-[11px] font-semibold ${recordStatusColor(rec.status)}`}>
                        {rec.status}
                      </span>
                    </div>
                    <p className="font-mono text-[11px] text-slate-400">
                      {rec.category} · {rec.target} · {rec.priority} priority · {rec.schedule} · {rec.updatedAt}
                    </p>
                    <p className="text-slate-300 leading-relaxed max-w-3xl">{rec.detail}</p>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    {rec.status === 'Pending Approval' && (
                      <>
                        <button
                          type="button"
                          onClick={() => updateStatus(rec.id, 'Active')}
                          className="px-2.5 py-1.5 rounded-lg bg-emerald-500/20 border border-emerald-400/45 text-emerald-200 font-semibold inline-flex items-center gap-1"
                        >
                          <Check className="w-3 h-3" />
                          Approve
                        </button>
                        <button
                          type="button"
                          onClick={() => updateStatus(rec.id, 'Draft')}
                          className="px-2.5 py-1.5 rounded-lg bg-rose-500/15 border border-rose-400/40 text-rose-200 font-semibold"
                        >
                          Reject
                        </button>
                      </>
                    )}

                    {rec.status !== 'Pending Approval' && (
                      <select
                        aria-label={`Status for ${rec.title}`}
                        value={rec.status}
                        onChange={(e) =>
                          updateStatus(rec.id, e.target.value as WorkspaceRecordStatus)
                        }
                        className="h-8 rounded-lg bg-[#0B1220] border border-slate-700 px-2 text-[11px] focus:outline-none focus:border-[#22D3EE]"
                      >
                        <option value="Draft">Draft</option>
                        <option value="Active">Active</option>
                        <option value="Pending Approval">Pending Approval</option>
                        <option value="Completed">Completed</option>
                      </select>
                    )}

                    <button
                      type="button"
                      onClick={() => startEdit(rec)}
                      aria-label={`Edit ${rec.title}`}
                      className="p-2 rounded-lg bg-[#0B1220] border border-slate-700 text-slate-300 hover:border-[#22D3EE]"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => duplicateRecord(rec)}
                      aria-label={`Duplicate ${rec.title}`}
                      className="p-2 rounded-lg bg-[#0B1220] border border-slate-700 text-slate-300 hover:border-[#22D3EE]"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                    {confirmDeleteId === rec.id ? (
                      <div className="inline-flex items-center gap-1 rounded-lg bg-[#0B1220] border border-rose-400/50 px-2 py-1">
                        <button
                          type="button"
                          onClick={() => deleteRecord(rec.id)}
                          className="text-[11px] font-semibold text-rose-300 hover:underline"
                        >
                          Delete
                        </button>
                        <span className="text-slate-600">·</span>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="text-[11px] text-slate-400 hover:text-white"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(rec.id)}
                        aria-label={`Delete ${rec.title}`}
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

      {/* Bottom Grid: Operations Checklist + Policy Instructions + Governance */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <section className="rounded-2xl border border-slate-700/60 bg-[#141E33] p-5 space-y-3">
          <h2 className="text-sm font-semibold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-[#22D3EE]" />
            Enabled Module Operations
          </h2>
          <div className="space-y-2 text-xs">
            {module.operations.map((op) => {
              const checked = Boolean(enabledOps[op]);
              return (
                <label
                  key={op}
                  className="flex items-center justify-between gap-2 py-1.5 cursor-pointer select-none border-b border-slate-700/40 last:border-b-0"
                >
                  <span className={checked ? 'text-slate-100' : 'text-slate-500 line-through'}>
                    {op}
                  </span>
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() =>
                      setEnabledOps((prev) => ({ ...prev, [op]: !checked }))
                    }
                    className="accent-[#22D3EE]"
                  />
                </label>
              );
            })}
          </div>
        </section>

        <section className="rounded-2xl border border-slate-700/60 bg-[#141E33] p-5 space-y-3 text-xs">
          <h2 className="text-sm font-semibold flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#22D3EE]" />
            Sir Elmer&apos;s Policy &amp; Agent Instructions
          </h2>
          <textarea
            rows={4}
            value={policyNotes}
            onChange={(e) => setPolicyNotes(e.target.value)}
            placeholder={ws.policyPlaceholder}
            aria-label="Policy and agent instructions"
            className="w-full rounded-xl bg-[#0B1220] border border-slate-700 px-3 py-2.5 text-xs text-slate-100 leading-relaxed focus:outline-none focus:border-[#22D3EE] resize-y"
          />
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-mono text-slate-400">
              Auto-saved to browser workspace
            </span>
            <button
              type="button"
              onClick={() => {
                setPolicySaved(true);
                window.setTimeout(() => setPolicySaved(false), 1800);
              }}
              className="px-3.5 py-1.5 rounded-lg bg-[#22D3EE] text-slate-950 font-semibold inline-flex items-center gap-1.5"
            >
              {policySaved ? (
                <>
                  <Check className="w-3.5 h-3.5" /> Saved
                </>
              ) : (
                <>
                  <Save className="w-3.5 h-3.5" /> Save Instruction
                </>
              )}
            </button>
          </div>
        </section>

        <section className="rounded-2xl border border-slate-700/60 bg-[#141E33] p-5 space-y-2 text-xs">
          <h2 className="text-sm font-semibold flex items-center gap-2">
            <Plug className="w-4 h-4 text-[#22D3EE]" />
            Connected Services &amp; Permissions
          </h2>
          <p className="text-slate-300">{module.connectedServices.join(' · ')}</p>
          <p className="text-slate-400 flex items-start gap-1.5 pt-1">
            <Lock className="w-3.5 h-3.5 text-[#22D3EE] shrink-0 mt-0.5" />
            <span>{module.permissions}</span>
          </p>
        </section>

        <section className="rounded-2xl border border-slate-700/60 bg-[#141E33] p-5 space-y-2 text-xs">
          <h2 className="text-sm font-semibold flex items-center gap-2">
            <Wrench className="w-4 h-4 text-amber-300" />
            Required Setup
          </h2>
          <p className="text-amber-200 leading-relaxed">{module.requiredSetup}</p>
        </section>
      </div>
    </div>
  );
}
