import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Check,
  ChevronRight,
  Clock,
  Copy,
  Database,
  ExternalLink,
  FileCode2,
  FileText,
  Folder,
  GitBranch,
  GitCommitHorizontal,
  GitFork,
  Globe,
  KeyRound,
  Lock,
  RefreshCw,
  Star,
} from 'lucide-react';

interface DataSphereRepoMeta {
  fullName: string;
  name: string;
  owner: string;
  htmlUrl: string;
  description: string;
  isPrivate: boolean;
  defaultBranch: string;
  homepage: string | null;
  language: string | null;
  sizeKb: number;
  stars: number;
  forks: number;
  openIssues: number;
  topics: string[];
  hasPages: boolean;
  createdAt: string;
  updatedAt: string;
  pushedAt: string;
  licenseName: string | null;
}

interface DataSphereEntry {
  name: string;
  path: string;
  type: 'file' | 'dir' | 'symlink' | 'submodule';
  size: number;
  sha: string;
  htmlUrl: string;
  downloadUrl: string | null;
}

interface DataSphereCommit {
  sha: string;
  shortSha: string;
  message: string;
  authorName: string;
  authorLogin: string | null;
  authorAvatarUrl: string | null;
  date: string;
  htmlUrl: string;
}

interface DataSphereBranch {
  name: string;
  sha: string;
  protected: boolean;
}

interface DataSphereStatusPayload {
  connected: boolean;
  sourceSlug: string;
  repoUrl: string;
  liveAppUrl?: string;
  tokenConfigured: boolean;
  authRequired: boolean;
  httpStatus: number;
  error: string | null;
  syncedAt: string;
  rateLimitRemaining: number | null;
  repo: DataSphereRepoMeta | null;
  branches: DataSphereBranch[];
  commits: DataSphereCommit[];
  rootEntries: DataSphereEntry[];
  readme: { name: string; path: string; content: string; htmlUrl: string } | null;
}

interface DataSphereFilePayload {
  name: string;
  path: string;
  size: number;
  sha: string;
  htmlUrl: string;
  downloadUrl: string | null;
  isBinary: boolean;
  tooLarge: boolean;
  content: string | null;
}

interface DataSphereViewProps {
  onOpenApiIntegrations: () => void;
}

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatRelativeDate(iso: string): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

const DEFAULT_LIVE_URL = 'https://alsenhancedprogram.online/';

export function DataSphereView({ onOpenApiIntegrations }: DataSphereViewProps) {
  const [viewMode, setViewMode] = useState<'live' | 'source'>('live');
  const [iframeKey, setIframeKey] = useState(0);
  const [status, setStatus] = useState<DataSphereStatusPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);

  const [selectedBranch, setSelectedBranch] = useState<string>('');
  const [currentPath, setCurrentPath] = useState<string>('');
  const [entries, setEntries] = useState<DataSphereEntry[]>([]);
  const [loadingEntries, setLoadingEntries] = useState(false);
  const [browseError, setBrowseError] = useState<string | null>(null);

  const [activeFile, setActiveFile] = useState<DataSphereFilePayload | null>(null);
  const [loadingFile, setLoadingFile] = useState(false);
  const [copiedPath, setCopiedPath] = useState(false);

  const fetchStatus = useCallback(async (forceSync = false) => {
    if (forceSync) setSyncing(true);
    else setLoading(true);
    setBrowseError(null);
    try {
      const res = await fetch(
        forceSync ? '/api/datasphere/sync' : '/api/datasphere/status',
        forceSync ? { method: 'POST' } : undefined
      );
      const data = (await res.json()) as DataSphereStatusPayload;
      setStatus(data);
      if (data.connected && data.repo) {
        const branch = data.repo.defaultBranch;
        setSelectedBranch((prev) => prev || branch);
        if (forceSync || !currentPath) {
          setEntries(data.rootEntries);
          setCurrentPath('');
          setActiveFile(null);
        }
      } else {
        setEntries([]);
        setActiveFile(null);
      }
    } catch {
      setStatus({
        connected: false,
        sourceSlug: 'Elmer279/DataSphere',
        repoUrl: 'https://github.com/Elmer279/DataSphere',
        tokenConfigured: false,
        authRequired: false,
        httpStatus: 502,
        error: 'Could not reach the dashboard backend for DataSphere synchronization.',
        syncedAt: new Date().toISOString(),
        rateLimitRemaining: null,
        repo: null,
        branches: [],
        commits: [],
        rootEntries: [],
        readme: null,
      });
    } finally {
      setLoading(false);
      setSyncing(false);
    }
  }, [currentPath]);

  useEffect(() => {
    void fetchStatus(false);
    // Initial mount load only
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const loadDirectory = useCallback(async (path: string, branch: string) => {
    setLoadingEntries(true);
    setBrowseError(null);
    setActiveFile(null);
    try {
      const params = new URLSearchParams();
      if (path) params.set('path', path);
      if (branch) params.set('ref', branch);
      const res = await fetch(`/api/datasphere/contents?${params.toString()}`);
      const data = (await res.json()) as { entries?: DataSphereEntry[]; error?: string };
      if (!res.ok) {
        setBrowseError(data.error || `Unable to list directory (HTTP ${res.status}).`);
        return;
      }
      setCurrentPath(path);
      setEntries(Array.isArray(data.entries) ? data.entries : []);
    } catch {
      setBrowseError('Network error while loading repository contents.');
    } finally {
      setLoadingEntries(false);
    }
  }, []);

  const loadFile = useCallback(async (path: string, branch: string) => {
    setLoadingFile(true);
    setBrowseError(null);
    try {
      const params = new URLSearchParams({ path });
      if (branch) params.set('ref', branch);
      const res = await fetch(`/api/datasphere/file?${params.toString()}`);
      const data = (await res.json()) as DataSphereFilePayload & { error?: string };
      if (!res.ok) {
        setBrowseError(data.error || `Unable to read file (HTTP ${res.status}).`);
        return;
      }
      setActiveFile(data);
    } catch {
      setBrowseError('Network error while reading source file from GitHub.');
    } finally {
      setLoadingFile(false);
    }
  }, []);

  const handleBranchChange = (nextBranch: string) => {
    setSelectedBranch(nextBranch);
    void loadDirectory('', nextBranch);
  };

  const handleCopyFile = async () => {
    if (!activeFile?.content) return;
    try {
      await navigator.clipboard.writeText(activeFile.content);
      setCopiedPath(true);
      window.setTimeout(() => setCopiedPath(false), 1800);
    } catch {
      // Clipboard blocked in restricted iframe
    }
  };

  const breadcrumbs = currentPath ? currentPath.split('/').filter(Boolean) : [];
  const effectiveBranch = selectedBranch || status?.repo?.defaultBranch || 'main';
  const liveAppUrl = status?.liveAppUrl || status?.repo?.homepage || DEFAULT_LIVE_URL;

  return (
    <div className="space-y-5">
      {/* Header / Source Connection Bar */}
      <section className="panel-surface rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1.5 min-w-0">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-sky-500/15 border border-sky-400/30 flex items-center justify-center shrink-0">
              <Database className="w-5 h-5 text-sky-300" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-lg font-bold tracking-tight text-white">DataSphere</h1>
                <a
                  href={liveAppUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs font-mono text-emerald-300 hover:text-emerald-200 underline decoration-emerald-400/40 underline-offset-2"
                >
                  {liveAppUrl}
                </a>
                <span className="px-2 py-0.5 rounded text-[10.5px] font-mono border bg-emerald-500/15 text-emerald-300 border-emerald-400/35">
                  Live Linked
                </span>
                {status?.repo?.isPrivate && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10.5px] font-mono bg-white/[0.06] border border-white/15 text-slate-300">
                    <Lock className="w-3 h-3" />
                    Private Repo
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                {status?.repo?.description
                  ? status.repo.description
                  : 'Connected to DataSphere live application (alsenhancedprogram.online) and GitHub source Elmer279/DataSphere.'}
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="inline-flex rounded-lg bg-[#07122a] border border-white/10 p-0.5">
            <button
              type="button"
              onClick={() => setViewMode('live')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                viewMode === 'live'
                  ? 'bg-sky-500 text-slate-950'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              Live App
            </button>
            <button
              type="button"
              onClick={() => setViewMode('source')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                viewMode === 'source'
                  ? 'bg-sky-500 text-slate-950'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              GitHub Source
            </button>
          </div>
          <a
            href={liveAppUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-emerald-500/15 border border-emerald-400/35 text-emerald-200 hover:bg-emerald-500/25"
          >
            <Globe className="w-3.5 h-3.5" />
            <span>Open Live App</span>
          </a>
          {viewMode === 'live' ? (
            <button
              type="button"
              onClick={() => setIframeKey((k) => k + 1)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-sky-500 text-slate-950 hover:bg-sky-400"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Reload</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void fetchStatus(true)}
              disabled={syncing || loading}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-sky-500 text-slate-950 hover:bg-sky-400 disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
              <span>{syncing ? 'Syncing…' : 'Sync Now'}</span>
            </button>
          )}
        </div>
      </section>

      {/* Embedded Live DataSphere App */}
      {viewMode === 'live' && (
        <section className="panel-surface rounded-2xl overflow-hidden flex flex-col">
          <div className="px-4 py-2.5 border-b border-white/[0.08] bg-[#07122a]/80 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-mono text-slate-300 inline-flex items-center gap-2 truncate">
              <Globe className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
              {liveAppUrl}
            </span>
            <div className="flex items-center gap-2 shrink-0">
              <a
                href={status?.repoUrl || 'https://github.com/Elmer279/DataSphere'}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[11px] font-medium text-sky-300 hover:text-sky-200"
              >
                <ExternalLink className="w-3 h-3" />
                <span>Elmer279/DataSphere</span>
              </a>
              <a
                href={liveAppUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-300 hover:text-emerald-200"
              >
                <ExternalLink className="w-3 h-3" />
                <span>Open in New Tab</span>
              </a>
            </div>
          </div>
          <iframe
            key={iframeKey}
            src={liveAppUrl}
            title="DataSphere — ALS Enhanced Program"
            className="w-full h-[calc(100vh-250px)] min-h-[620px] bg-white border-0"
            sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox allow-downloads"
            referrerPolicy="strict-origin-when-cross-origin"
          />
        </section>
      )}

      {/* Loading State */}
      {viewMode === 'source' && loading && !status && (
        <section className="panel-surface rounded-2xl p-8 text-center space-y-3">
          <RefreshCw className="w-6 h-6 text-sky-300 animate-spin mx-auto" />
          <p className="text-sm text-slate-300">Connecting to GitHub source Elmer279/DataSphere…</p>
        </section>
      )}

      {/* Honest Error / Auth Required State (Zero Mock Data) */}
      {viewMode === 'source' && !loading && status && !status.connected && (
        <section className="panel-surface rounded-2xl p-6 space-y-4 border border-amber-400/30">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-400/35 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-5 h-5 text-amber-300" />
            </div>
            <div className="space-y-1.5 min-w-0">
              <h2 className="text-sm font-bold text-white">
                Unable to access Elmer279/DataSphere (HTTP {status.httpStatus})
              </h2>
              <p className="text-xs text-slate-300 leading-relaxed">{status.error}</p>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-1 text-[11px] font-mono text-slate-400">
                <span>Source: {status.sourceSlug}</span>
                <span>GITHUB_TOKEN: {status.tokenConfigured ? 'Configured' : 'Not set'}</span>
                <span>Last check: {formatRelativeDate(status.syncedAt)}</span>
                {typeof status.rateLimitRemaining === 'number' && (
                  <span>API quota remaining: {status.rateLimitRemaining}</span>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={onOpenApiIntegrations}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-sky-500 text-slate-950 hover:bg-sky-400"
            >
              <KeyRound className="w-3.5 h-3.5" />
              <span>Configure GITHUB_TOKEN in API Integrations</span>
            </button>
            <button
              type="button"
              onClick={() => void fetchStatus(true)}
              disabled={syncing}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-[#0f2148] border border-white/15 text-slate-100 hover:border-sky-400/50 disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
              <span>Retry Sync</span>
            </button>
            <a
              href={status.repoUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-white/[0.05] border border-white/10 text-slate-300 hover:text-white"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Verify Repository on GitHub</span>
            </a>
          </div>
        </section>
      )}

      {/* Live Repository Content */}
      {viewMode === 'source' && status?.connected && status.repo && (
        <>
          {/* Live Repository Stats */}
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3.5">
            <div className="panel-surface rounded-2xl p-4">
              <p className="text-[10.5px] font-mono uppercase text-slate-400">Default Branch</p>
              <p className="text-base font-bold text-white mt-1 inline-flex items-center gap-1.5">
                <GitBranch className="w-4 h-4 text-sky-300" />
                {status.repo.defaultBranch}
              </p>
            </div>
            <div className="panel-surface rounded-2xl p-4">
              <p className="text-[10.5px] font-mono uppercase text-slate-400">Primary Language</p>
              <p className="text-base font-bold text-cyan-300 mt-1">
                {status.repo.language || '—'}
              </p>
            </div>
            <div className="panel-surface rounded-2xl p-4">
              <p className="text-[10.5px] font-mono uppercase text-slate-400">Stars / Forks</p>
              <p className="text-base font-bold text-white tabular-nums mt-1 inline-flex items-center gap-3">
                <span className="inline-flex items-center gap-1">
                  <Star className="w-3.5 h-3.5 text-amber-300" />
                  {status.repo.stars}
                </span>
                <span className="inline-flex items-center gap-1">
                  <GitFork className="w-3.5 h-3.5 text-sky-300" />
                  {status.repo.forks}
                </span>
              </p>
            </div>
            <div className="panel-surface rounded-2xl p-4">
              <p className="text-[10.5px] font-mono uppercase text-slate-400">Open Issues</p>
              <p className="text-base font-bold text-white tabular-nums mt-1">
                {status.repo.openIssues}
              </p>
            </div>
            <div className="panel-surface rounded-2xl p-4 col-span-2 lg:col-span-1">
              <p className="text-[10.5px] font-mono uppercase text-slate-400">Last Pushed</p>
              <p className="text-xs font-semibold text-slate-200 mt-1.5 inline-flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-sky-300 shrink-0" />
                {formatRelativeDate(status.repo.pushedAt)}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
            {/* Repository Browser & File Viewer */}
            <section className="xl:col-span-8 panel-surface rounded-2xl overflow-hidden flex flex-col">
              {/* Explorer Toolbar */}
              <div className="px-4 py-3 border-b border-white/[0.08] flex flex-wrap items-center justify-between gap-2 bg-[#07122a]/70">
                <div className="flex flex-wrap items-center gap-1 text-xs min-w-0">
                  <button
                    type="button"
                    onClick={() => void loadDirectory('', effectiveBranch)}
                    className="font-mono font-semibold text-sky-300 hover:text-sky-200"
                  >
                    {status.repo.name}
                  </button>
                  {breadcrumbs.map((seg, idx) => {
                    const targetPath = breadcrumbs.slice(0, idx + 1).join('/');
                    return (
                      <React.Fragment key={targetPath}>
                        <ChevronRight className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                        <button
                          type="button"
                          onClick={() => void loadDirectory(targetPath, effectiveBranch)}
                          className="font-mono text-slate-200 hover:text-sky-300 truncate max-w-[160px]"
                        >
                          {seg}
                        </button>
                      </React.Fragment>
                    );
                  })}
                  {activeFile && (
                    <>
                      <ChevronRight className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                      <span className="font-mono text-white font-semibold truncate max-w-[180px]">
                        {activeFile.name}
                      </span>
                    </>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  {status.branches.length > 0 && (
                    <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-400">
                      <GitBranch className="w-3.5 h-3.5 text-sky-300" />
                      <select
                        value={effectiveBranch}
                        onChange={(e) => handleBranchChange(e.target.value)}
                        aria-label="Select DataSphere branch"
                        className="h-8 px-2 rounded-lg bg-[#0b1735] border border-white/15 text-xs font-mono text-white focus:outline-none focus:border-sky-400"
                      >
                        {status.branches.map((b) => (
                          <option key={b.name} value={b.name}>
                            {b.name}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                </div>
              </div>

              {browseError && (
                <div className="m-4 rounded-xl bg-rose-500/10 border border-rose-400/35 px-4 py-2.5 text-xs text-rose-200 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{browseError}</span>
                </div>
              )}

              {/* File Viewer */}
              {loadingFile ? (
                <div className="p-8 text-center text-xs text-slate-400 flex items-center justify-center gap-2">
                  <RefreshCw className="w-4 h-4 animate-spin text-sky-300" />
                  Loading file from Elmer279/DataSphere…
                </div>
              ) : activeFile ? (
                <div className="flex flex-col">
                  <div className="px-4 py-2.5 border-b border-white/[0.06] flex flex-wrap items-center justify-between gap-2 text-xs bg-[#081530]/60">
                    <div className="flex items-center gap-2 min-w-0">
                      <FileCode2 className="w-4 h-4 text-sky-300 shrink-0" />
                      <span className="font-mono text-slate-200 truncate">{activeFile.path}</span>
                      <span className="text-[11px] font-mono text-slate-400">
                        ({formatBytes(activeFile.size)})
                      </span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {activeFile.content !== null && (
                        <button
                          type="button"
                          onClick={() => void handleCopyFile()}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-white/15 text-[11px] text-slate-200 hover:bg-white/[0.06]"
                        >
                          {copiedPath ? (
                            <Check className="w-3 h-3 text-emerald-300" />
                          ) : (
                            <Copy className="w-3 h-3" />
                          )}
                          <span>{copiedPath ? 'Copied' : 'Copy'}</span>
                        </button>
                      )}
                      <a
                        href={activeFile.htmlUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-white/15 text-[11px] text-sky-300 hover:bg-white/[0.06]"
                      >
                        <ExternalLink className="w-3 h-3" />
                        <span>View on GitHub</span>
                      </a>
                      <button
                        type="button"
                        onClick={() => setActiveFile(null)}
                        className="px-2.5 py-1 rounded-md border border-white/15 text-[11px] text-slate-300 hover:bg-white/[0.06]"
                      >
                        Back to Folder
                      </button>
                    </div>
                  </div>

                  {activeFile.tooLarge ? (
                    <div className="p-6 text-xs text-slate-300 space-y-2">
                      <p>This file exceeds the 512 KB inline preview limit ({formatBytes(activeFile.size)}).</p>
                      <a
                        href={activeFile.htmlUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 text-sky-300 hover:text-sky-200 font-semibold"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        Open full file on GitHub
                      </a>
                    </div>
                  ) : activeFile.isBinary ? (
                    <div className="p-6 text-xs text-slate-300 space-y-2">
                      <p>Binary file preview is not rendered inline.</p>
                      <a
                        href={activeFile.htmlUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 text-sky-300 hover:text-sky-200 font-semibold"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        Open or download on GitHub
                      </a>
                    </div>
                  ) : (
                    <pre className="p-4 text-[11.5px] leading-relaxed font-mono text-slate-200 overflow-x-auto max-h-[540px] bg-[#050c1d]">
                      <code>{activeFile.content}</code>
                    </pre>
                  )}
                </div>
              ) : (
                /* Directory Listing */
                <div className="divide-y divide-white/[0.06]">
                  {loadingEntries ? (
                    <div className="p-8 text-center text-xs text-slate-400 flex items-center justify-center gap-2">
                      <RefreshCw className="w-4 h-4 animate-spin text-sky-300" />
                      Loading folder contents…
                    </div>
                  ) : entries.length === 0 ? (
                    <div className="p-8 text-center text-xs text-slate-400">
                      No files found in this directory.
                    </div>
                  ) : (
                    entries.map((entry) => (
                      <div
                        key={entry.path}
                        className="px-4 py-2.5 flex items-center justify-between gap-3 hover:bg-white/[0.04] transition-colors"
                      >
                        <button
                          type="button"
                          onClick={() =>
                            entry.type === 'dir'
                              ? void loadDirectory(entry.path, effectiveBranch)
                              : void loadFile(entry.path, effectiveBranch)
                          }
                          className="flex items-center gap-2.5 min-w-0 flex-1 text-left"
                        >
                          {entry.type === 'dir' ? (
                            <Folder className="w-4 h-4 text-amber-300 shrink-0" />
                          ) : (
                            <FileCode2 className="w-4 h-4 text-sky-300/80 shrink-0" />
                          )}
                          <span className="text-xs font-medium text-slate-100 truncate hover:text-sky-300">
                            {entry.name}
                          </span>
                        </button>
                        <div className="flex items-center gap-3 shrink-0">
                          <span className="text-[11px] font-mono text-slate-500 tabular-nums">
                            {entry.type === 'dir' ? 'folder' : formatBytes(entry.size)}
                          </span>
                          <a
                            href={entry.htmlUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label={`Open ${entry.name} on GitHub`}
                            className="p-1 rounded text-slate-500 hover:text-sky-300"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}

              {/* Root README Preview (plain safe text rendering) */}
              {!activeFile && !currentPath && status.readme && (
                <div className="border-t border-white/[0.08]">
                  <div className="px-4 py-2.5 bg-[#07122a]/70 flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-white inline-flex items-center gap-2">
                      <FileText className="w-4 h-4 text-sky-300" />
                      {status.readme.name}
                    </span>
                    <a
                      href={status.readme.htmlUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[11px] font-mono text-sky-300 hover:text-sky-200 inline-flex items-center gap-1"
                    >
                      <span>GitHub</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                  <pre className="p-4 text-xs leading-relaxed font-mono text-slate-200 whitespace-pre-wrap break-words max-h-[420px] overflow-y-auto bg-[#050c1d]">
                    {status.readme.content}
                  </pre>
                </div>
              )}
            </section>

            {/* Recent Commits & Source Info */}
            <aside className="xl:col-span-4 space-y-4">
              <section className="panel-surface rounded-2xl p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-semibold text-white flex items-center gap-2">
                    <GitCommitHorizontal className="w-4 h-4 text-sky-300" />
                    Recent Commits
                  </h2>
                  <span className="text-[10.5px] font-mono text-slate-400">
                    {status.commits.length} shown
                  </span>
                </div>
                {status.commits.length === 0 ? (
                  <p className="text-xs text-slate-400">No commits returned for this branch.</p>
                ) : (
                  <div className="divide-y divide-white/[0.06]">
                    {status.commits.map((commit) => (
                      <a
                        key={commit.sha}
                        href={commit.htmlUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="block py-2.5 group"
                      >
                        <p className="text-xs font-medium text-slate-100 group-hover:text-sky-300 line-clamp-2">
                          {commit.message.split('\n')[0]}
                        </p>
                        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10.5px] font-mono text-slate-400">
                          <span className="text-sky-300/90">{commit.shortSha}</span>
                          <span>{commit.authorLogin || commit.authorName}</span>
                          <span>· {formatRelativeDate(commit.date)}</span>
                        </div>
                      </a>
                    ))}
                  </div>
                )}
              </section>

              <section className="panel-surface rounded-2xl p-4 space-y-2.5 text-xs">
                <h2 className="text-sm font-semibold text-white">Sync Metadata</h2>
                <div className="space-y-1.5 text-slate-300">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-400">Repository</span>
                    <span className="font-mono text-white">{status.repo.fullName}</span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-400">Visibility</span>
                    <span className="font-mono">{status.repo.isPrivate ? 'Private' : 'Public'}</span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-400">Size</span>
                    <span className="font-mono">{formatBytes(status.repo.sizeKb * 1024)}</span>
                  </div>
                  {status.repo.licenseName && (
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-400">License</span>
                      <span className="font-mono">{status.repo.licenseName}</span>
                    </div>
                  )}
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-400">Last Synced</span>
                    <span className="font-mono">{formatRelativeDate(status.syncedAt)}</span>
                  </div>
                </div>
                {status.repo.topics.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-2 border-t border-white/[0.06]">
                    {status.repo.topics.map((topic) => (
                      <span
                        key={topic}
                        className="px-2 py-0.5 rounded bg-sky-500/10 border border-sky-400/25 text-[10.5px] font-mono text-sky-200"
                      >
                        {topic}
                      </span>
                    ))}
                  </div>
                )}
              </section>
            </aside>
          </div>
        </>
      )}
    </div>
  );
}
