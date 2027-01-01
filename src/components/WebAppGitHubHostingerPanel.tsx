import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ExternalLink,
  GitBranch,
  GitFork,
  Globe,
  Loader2,
  Lock,
  Plus,
  RefreshCw,
  Rocket,
  Search,
  Server,
  Star,
  Unlock,
} from 'lucide-react';
import type { ProjectApplication } from '../types';

export interface WebAppSyncPayload {
  name: string;
  brief: string;
  audience: string;
  layoutStyle: string;
  frontendStack: string;
  backendStack: string;
  accentColor: string;
  features: string[];
  blueprint: unknown;
  mcpConfigJson?: string;
  mcpEnvKeys?: string[];
}

interface IntegrationStatus {
  githubConfigured: boolean;
  githubVerified?: boolean;
  defaultGithubOwner?: string;
  githubLogin?: string;
  githubError?: string;
  hostingerConfigured: boolean;
  hostingerVerified?: boolean;
  hostingerWebsiteCount?: number;
  hostingerError?: string;
  defaultHostingerUsername?: string;
  defaultHostingerDomain?: string;
}

interface GitHubRepoItem {
  id: number;
  name: string;
  fullName: string;
  description: string;
  isPrivate: boolean;
  htmlUrl: string;
  cloneUrl: string;
  sshUrl: string;
  defaultBranch: string;
  language: string;
  stars: number;
  forks: number;
  openIssues: number;
  updatedAt: string;
}

const DEFAULT_GITHUB_OWNER = 'Elmer279';

const LANG_COLORS: Record<string, string> = {
  TypeScript: 'bg-sky-400',
  JavaScript: 'bg-amber-400',
  Python: 'bg-blue-400',
  HTML: 'bg-orange-400',
  CSS: 'bg-violet-400',
  Dart: 'bg-cyan-400',
  Go: 'bg-teal-400',
  Shell: 'bg-emerald-400',
};

function formatRelativeTime(iso: string): string {
  if (!iso) return '';
  const diffMs = Date.now() - new Date(iso).getTime();
  if (!Number.isFinite(diffMs) || diffMs < 0) return '';
  const mins = Math.floor(diffMs / 60000);
  if (mins < 60) return `Updated ${Math.max(1, mins)}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `Updated ${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `Updated ${days}d ago`;
  const months = Math.floor(days / 30);
  return `Updated ${months}mo ago`;
}

function GitHubMark({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M12 0.297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12" />
    </svg>
  );
}

interface HostingerWebsite {
  domain: string;
  username: string;
}

interface WebAppGitHubHostingerPanelProps {
  webapp: WebAppSyncPayload;
  activeApp?: ProjectApplication;
  autoSaveEnabled: boolean;
  onAutoSaveChange: (enabled: boolean) => void;
  onLinked?: () => void | Promise<void>;
}

function toRepoSlug(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

export function WebAppGitHubHostingerPanel({
  webapp,
  activeApp,
  autoSaveEnabled,
  onAutoSaveChange,
  onLinked,
}: WebAppGitHubHostingerPanelProps) {
  const [status, setStatus] = useState<IntegrationStatus | null>(null);
  const [loadingStatus, setLoadingStatus] = useState(true);
  const [websites, setWebsites] = useState<HostingerWebsite[]>([]);

  // Live GitHub repositories under Elmer279/
  const [githubRepos, setGithubRepos] = useState<GitHubRepoItem[]>([]);
  const [loadingRepos, setLoadingRepos] = useState(false);
  const [reposAuthenticated, setReposAuthenticated] = useState(false);
  const [reposError, setReposError] = useState<string | null>(null);
  const [repoQuery, setRepoQuery] = useState('');
  const [repoFilter, setRepoFilter] = useState<'all' | 'public' | 'private'>('all');

  const storageKey = `elfabrix-webapp-github-link-v1:${activeApp?.id || 'draft'}`;
  const loadSavedLink = () => {
    try {
      const raw = localStorage.getItem(storageKey);
      if (!raw) return null;
      return JSON.parse(raw) as {
        repoName?: string;
        repoFullName?: string;
        repoUrl?: string;
        cloneUrl?: string;
        sshUrl?: string;
        branch?: string;
        isPrivate?: boolean;
        savedAt?: string;
        localSavedAt?: string;
      };
    } catch {
      return null;
    }
  };

  // GitHub repository settings
  const [repoName, setRepoName] = useState(() => {
    const saved = loadSavedLink();
    return (
      saved?.repoName ||
      (activeApp?.githubRepoFullName
        ? activeApp.githubRepoFullName.split('/')[1] || toRepoSlug(webapp.name)
        : toRepoSlug(webapp.name || 'my-webapp'))
    );
  });
  const [repoNameEdited, setRepoNameEdited] = useState(() => {
    const saved = loadSavedLink();
    return Boolean(saved?.repoFullName || saved?.repoName || activeApp?.githubRepoFullName);
  });
  const [branch, setBranch] = useState(
    () => loadSavedLink()?.branch || activeApp?.githubBranch || 'main'
  );
  const [isPrivate, setIsPrivate] = useState(
    () => loadSavedLink()?.isPrivate ?? activeApp?.githubPrivate ?? false
  );
  const [repoFullName, setRepoFullName] = useState(
    () => loadSavedLink()?.repoFullName || activeApp?.githubRepoFullName || ''
  );
  const [repoUrl, setRepoUrl] = useState(
    () => loadSavedLink()?.repoUrl || activeApp?.githubRepoUrl || ''
  );
  const [cloneUrl, setCloneUrl] = useState(() => {
    const saved = loadSavedLink();
    if (saved?.cloneUrl) return saved.cloneUrl;
    const full = saved?.repoFullName || activeApp?.githubRepoFullName;
    return full ? `https://github.com/${full}.git` : '';
  });
  const [sshUrl, setSshUrl] = useState(() => {
    const saved = loadSavedLink();
    if (saved?.sshUrl) return saved.sshUrl;
    const full = saved?.repoFullName || activeApp?.githubRepoFullName;
    return full ? `git@github.com:${full}.git` : '';
  });
  const [savingGh, setSavingGh] = useState(false);
  const [ghSavedAt, setGhSavedAt] = useState(
    () => loadSavedLink()?.savedAt || activeApp?.githubLastSavedAt || ''
  );
  const [localSavedAt, setLocalSavedAt] = useState(
    () => loadSavedLink()?.localSavedAt || ''
  );
  const [ghNotice, setGhNotice] = useState<{ kind: 'success' | 'error'; text: string } | null>(
    null
  );

  // Hostinger deployment settings
  const [hostingerUsername, setHostingerUsername] = useState(
    activeApp?.hostingerUsername || ''
  );
  const [hostingerDomain, setHostingerDomain] = useState(activeApp?.hostingerDomain || '');
  const [hostingerDirectory, setHostingerDirectory] = useState(
    activeApp?.hostingerDirectory || ''
  );
  const [deployingHostinger, setDeployingHostinger] = useState(false);
  const [hostingerNotice, setHostingerNotice] = useState<{
    kind: 'success' | 'error';
    text: string;
    log?: string;
  } | null>(null);
  const [deployedAt, setDeployedAt] = useState(activeApp?.hostingerLastDeployedAt || '');

  const lastSnapshotRef = useRef<string>('');
  const lastFailedSnapshotRef = useRef<string>('');
  const syncInFlightRef = useRef(false);

  // Sync repo name suggestion when WebApp name changes (until user manually edits)
  useEffect(() => {
    if (!repoNameEdited && webapp.name.trim()) {
      setRepoName(toRepoSlug(webapp.name));
    }
  }, [webapp.name, repoNameEdited]);

  const loadIntegrationStatus = useCallback(async () => {
    setLoadingStatus(true);
    try {
      const res = await fetch('/api/webapps/integrations/status');
      if (!res.ok) return;
      const data = (await res.json()) as IntegrationStatus;
      setStatus(data);
      if (data.defaultHostingerUsername) {
        setHostingerUsername((prev) => prev || data.defaultHostingerUsername || '');
      }
      if (data.defaultHostingerDomain) {
        setHostingerDomain((prev) => prev || data.defaultHostingerDomain || '');
      }
      if (data.hostingerConfigured) {
        const siteRes = await fetch('/api/webapps/hostinger/websites');
        if (siteRes.ok) {
          const siteData = (await siteRes.json()) as { websites?: HostingerWebsite[] };
          if (Array.isArray(siteData.websites)) {
            setWebsites(siteData.websites);
            if (siteData.websites.length > 0) {
              setHostingerUsername((prev) => prev || siteData.websites![0].username);
              setHostingerDomain((prev) => prev || siteData.websites![0].domain);
            }
          }
        }
      }
    } catch {
      // Keep UI clear if status call fails
    } finally {
      setLoadingStatus(false);
    }
  }, []);

  const githubOwner = status?.githubLogin || status?.defaultGithubOwner || DEFAULT_GITHUB_OWNER;

  const loadGithubRepos = useCallback(async (ownerName = DEFAULT_GITHUB_OWNER) => {
    setLoadingRepos(true);
    setReposError(null);
    try {
      const res = await fetch(
        `/api/webapps/github/repos?owner=${encodeURIComponent(ownerName)}`
      );
      const data = (await res.json().catch(() => ({}))) as {
        repos?: GitHubRepoItem[];
        authenticated?: boolean;
        error?: string;
      };
      setReposAuthenticated(Boolean(data.authenticated));
      if (!res.ok) {
        setGithubRepos([]);
        setReposError(data.error || `Could not load ${ownerName}/ repositories.`);
        return;
      }
      setGithubRepos(Array.isArray(data.repos) ? data.repos : []);
    } catch {
      setGithubRepos([]);
      setReposError(`Unable to reach GitHub API for ${ownerName}/ repositories.`);
    } finally {
      setLoadingRepos(false);
    }
  }, []);

  useEffect(() => {
    void loadIntegrationStatus();
    void loadGithubRepos(DEFAULT_GITHUB_OWNER);
  }, [loadIntegrationStatus, loadGithubRepos]);

  // Periodically synchronize the Elmer279/ repository list while visible
  useEffect(() => {
    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible' && !syncInFlightRef.current) {
        void loadGithubRepos(githubOwner);
      }
    }, 60_000);
    return () => window.clearInterval(interval);
  }, [githubOwner, loadGithubRepos]);

  // Persist local GitHub repo link automatically whenever settings change
  useEffect(() => {
    const nowLabel = new Intl.DateTimeFormat('en-US', {
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date());
    try {
      localStorage.setItem(
        storageKey,
        JSON.stringify({
          repoName,
          repoFullName,
          repoUrl,
          cloneUrl,
          sshUrl,
          branch,
          isPrivate,
          savedAt: ghSavedAt,
          localSavedAt: nowLabel,
        })
      );
      setLocalSavedAt(nowLabel);
    } catch {
      // Ignore storage quota errors
    }
  }, [storageKey, repoName, repoFullName, repoUrl, cloneUrl, sshUrl, branch, isPrivate, ghSavedAt]);

  const persistLinkToApplication = useCallback(
    async (patch: {
      githubAutoSave?: boolean;
      githubRepoFullName?: string;
      githubRepoUrl?: string;
      githubBranch?: string;
      githubPrivate?: boolean;
      githubLastSavedAt?: string;
    }) => {
      if (!activeApp?.id) return;
      try {
        const res = await fetch(`/api/applications/${encodeURIComponent(activeApp.id)}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(patch),
        });
        if (res.ok) {
          await onLinked?.();
        }
      } catch {
        // Ignore transient patch failure; localStorage already saved it
      }
    },
    [activeApp?.id, onLinked]
  );

  const syncToGitHub = useCallback(
    async (options: { isAuto: boolean; createIfMissing: boolean }) => {
      const cleanRepo = toRepoSlug(repoName);
      if (!cleanRepo || syncInFlightRef.current) return;

      syncInFlightRef.current = true;
      setSavingGh(true);
      if (!options.isAuto) setGhNotice(null);

      try {
        const res = await fetch('/api/webapps/github/sync', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            applicationId: activeApp?.id,
            repoName: cleanRepo,
            description: webapp.brief || `WebApp created in ElFabriX (${webapp.name})`,
            isPrivate,
            branch: branch.trim() || 'main',
            createIfMissing: options.createIfMissing,
            commitMessage: options.isAuto
              ? `Auto-save ${webapp.name || cleanRepo} from ElFabriX`
              : `Save ${webapp.name || cleanRepo} from ElFabriX`,
            webapp,
          }),
        });

        const data = (await res.json()) as {
          repoFullName?: string;
          repoUrl?: string;
          cloneUrl?: string;
          sshUrl?: string;
          isPrivate?: boolean;
          branch?: string;
          created?: boolean;
          filesCommitted?: string[];
          savedAt?: string;
          error?: string;
        };

        const snapshotNow = JSON.stringify({
          repoName: cleanRepo,
          branch: branch.trim() || 'main',
          isPrivate,
          name: webapp.name,
          brief: webapp.brief,
          audience: webapp.audience,
          layoutStyle: webapp.layoutStyle,
          frontendStack: webapp.frontendStack,
          backendStack: webapp.backendStack,
          accentColor: webapp.accentColor,
          features: webapp.features,
          blueprint: webapp.blueprint,
          mcpConfigJson: webapp.mcpConfigJson || '',
          mcpEnvKeys: webapp.mcpEnvKeys || [],
        });

        if (!res.ok || !data.repoUrl) {
          if (options.isAuto) lastFailedSnapshotRef.current = snapshotNow;
          setGhNotice({
            kind: 'error',
            text: data.error || 'Could not save to GitHub.',
          });
          return;
        }

        lastFailedSnapshotRef.current = '';
        lastSnapshotRef.current = snapshotNow;

        setRepoFullName(data.repoFullName || cleanRepo);
        setRepoUrl(data.repoUrl);
        if (data.cloneUrl) setCloneUrl(data.cloneUrl);
        if (data.sshUrl) setSshUrl(data.sshUrl);
        if (typeof data.isPrivate === 'boolean') setIsPrivate(data.isPrivate);
        if (data.savedAt) setGhSavedAt(data.savedAt);

        setGhNotice({
          kind: 'success',
          text: data.created
            ? `Created new repository ${data.repoFullName} and pushed ${data.filesCommitted?.length ?? 5} files.`
            : options.isAuto
            ? `Auto-saved & synced with ${data.repoFullName} at ${data.savedAt}.`
            : `Updated ${data.repoFullName} (${data.filesCommitted?.length ?? 5} files committed).`,
        });

        await Promise.all([onLinked?.(), loadGithubRepos(githubOwner)]);
      } catch {
        setGhNotice({
          kind: 'error',
          text: 'Could not reach the GitHub sync service.',
        });
      } finally {
        syncInFlightRef.current = false;
        setSavingGh(false);
      }
    },
    [repoName, activeApp?.id, webapp, isPrivate, branch, onLinked, loadGithubRepos, githubOwner]
  );

  // Automatically save & synchronize with GitHub whenever WebApp or repo settings change
  useEffect(() => {
    if (!autoSaveEnabled || !status?.githubConfigured) return;
    const cleanRepo = toRepoSlug(repoName);
    if (!cleanRepo || !webapp.name.trim()) return;

    const currentSnapshot = JSON.stringify({
      repoName: cleanRepo,
      branch: branch.trim() || 'main',
      isPrivate,
      name: webapp.name,
      brief: webapp.brief,
      audience: webapp.audience,
      layoutStyle: webapp.layoutStyle,
      frontendStack: webapp.frontendStack,
      backendStack: webapp.backendStack,
      accentColor: webapp.accentColor,
      features: webapp.features,
      blueprint: webapp.blueprint,
      mcpConfigJson: webapp.mcpConfigJson || '',
      mcpEnvKeys: webapp.mcpEnvKeys || [],
    });

    if (
      currentSnapshot === lastSnapshotRef.current ||
      currentSnapshot === lastFailedSnapshotRef.current
    ) {
      return;
    }

    const timer = window.setTimeout(() => {
      void syncToGitHub({
        isAuto: true,
        createIfMissing: true,
      });
    }, 2000);

    return () => window.clearTimeout(timer);
  }, [autoSaveEnabled, status?.githubConfigured, repoName, branch, isPrivate, webapp, syncToGitHub]);

  const handleDeployHostinger = async () => {
    if (deployingHostinger) return;
    const targetRepoUrl = isPrivate ? sshUrl : cloneUrl;
    if (!targetRepoUrl) {
      setHostingerNotice({
        kind: 'error',
        text: 'Create or save the GitHub repository first so Hostinger can pull from it.',
      });
      return;
    }

    setDeployingHostinger(true);
    setHostingerNotice(null);

    try {
      const res = await fetch('/api/webapps/hostinger/deploy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          applicationId: activeApp?.id,
          username: hostingerUsername.trim(),
          domain: hostingerDomain.trim(),
          repositoryUrl: targetRepoUrl,
          branch: branch.trim() || 'main',
          directory: hostingerDirectory.trim(),
        }),
      });

      const data = (await res.json()) as {
        success?: boolean;
        message?: string;
        log?: string;
        deployedAt?: string;
        error?: string;
      };

      if (!res.ok || !data.success) {
        setHostingerNotice({
          kind: 'error',
          text: data.error || 'Hostinger deployment failed.',
          log: data.log,
        });
        return;
      }

      if (data.deployedAt) setDeployedAt(data.deployedAt);
      setHostingerNotice({
        kind: 'success',
        text: data.message || `Deployed to ${hostingerDomain}.`,
        log: data.log,
      });
      await onLinked?.();
    } catch {
      setHostingerNotice({
        kind: 'error',
        text: 'Could not reach the Hostinger deployment service.',
      });
    } finally {
      setDeployingHostinger(false);
    }
  };

  const githubReady = Boolean(status?.githubConfigured);
  const hostingerReady = Boolean(status?.hostingerConfigured);

  const normalizedRepoQuery = repoQuery.trim().toLowerCase();
  const filteredRepos = githubRepos.filter((repo) => {
    if (repoFilter === 'public' && repo.isPrivate) return false;
    if (repoFilter === 'private' && !repo.isPrivate) return false;
    if (!normalizedRepoQuery) return true;
    return (
      repo.name.toLowerCase().includes(normalizedRepoQuery) ||
      repo.fullName.toLowerCase().includes(normalizedRepoQuery) ||
      repo.description.toLowerCase().includes(normalizedRepoQuery) ||
      repo.language.toLowerCase().includes(normalizedRepoQuery)
    );
  });

  const handleSelectRepo = (repo: GitHubRepoItem) => {
    lastFailedSnapshotRef.current = '';
    setRepoNameEdited(true);
    setRepoName(repo.name);
    setBranch(repo.defaultBranch || 'main');
    setIsPrivate(repo.isPrivate);
    setRepoFullName(repo.fullName);
    setRepoUrl(repo.htmlUrl);
    setCloneUrl(repo.cloneUrl);
    setSshUrl(repo.sshUrl);
    setGhNotice({
      kind: 'success',
      text: githubReady && autoSaveEnabled
        ? `Linked ${repo.fullName} (branch: ${repo.defaultBranch || 'main'}). Auto-sync will push your latest WebApp automatically.`
        : `Linked & saved ${repo.fullName} (branch: ${repo.defaultBranch || 'main'}).`,
    });
    void persistLinkToApplication({
      githubAutoSave: autoSaveEnabled,
      githubRepoFullName: repo.fullName,
      githubRepoUrl: repo.htmlUrl,
      githubBranch: repo.defaultBranch || 'main',
      githubPrivate: repo.isPrivate,
    });
  };

  return (
    <div className="space-y-4">
      {/* Dedicated GitHub — Elmer279/ Repository Browser */}
      <section className="panel-surface rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/[0.07] pb-3.5">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-white/[0.08] border border-white/15 flex items-center justify-center text-white shrink-0">
              <GitHubMark className="w-5 h-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm font-semibold text-white">GitHub</h2>
                <a
                  href={`https://github.com/${githubOwner}?tab=repositories`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-sky-500/15 border border-sky-400/35 font-mono text-[11.5px] font-semibold text-sky-200 hover:bg-sky-500/25 transition-colors"
                >
                  {githubOwner}/
                  <ExternalLink className="w-3 h-3" />
                </a>
                {!loadingRepos && (
                  <span className="text-[11px] text-slate-400 tabular-nums">
                    {githubRepos.length} {githubRepos.length === 1 ? 'repository' : 'repositories'}
                  </span>
                )}
                <span
                  className={`inline-flex items-center gap-1 text-[10.5px] font-medium ${
                    savingGh
                      ? 'text-sky-300'
                      : autoSaveEnabled && githubReady
                      ? 'text-emerald-300'
                      : 'text-slate-400'
                  }`}
                >
                  {savingGh ? (
                    <>
                      <Loader2 className="w-3 h-3 animate-spin" />
                      Syncing…
                    </>
                  ) : autoSaveEnabled && githubReady ? (
                    <>
                      <CheckCircle2 className="w-3 h-3" />
                      {ghSavedAt ? `Auto-synced ${ghSavedAt}` : 'Auto-sync ON'}
                    </>
                  ) : autoSaveEnabled ? (
                    localSavedAt ? `Saved locally ${localSavedAt} · Auto-sync ready` : 'Auto-save ON'
                  ) : (
                    'Auto-sync OFF'
                  )}
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                Browse, auto-save, and synchronize repositories under <span className="font-mono text-slate-200">{githubOwner}/</span> directly with your WebApp deployment.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <a
              href="https://github.com/new"
              target="_blank"
              rel="noopener noreferrer"
              className="px-3 py-1.5 rounded-lg text-[11px] font-semibold bg-emerald-600 hover:bg-emerald-500 text-white inline-flex items-center gap-1.5 transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              New repository
            </a>
            <button
              type="button"
              onClick={() => void loadGithubRepos(githubOwner)}
              disabled={loadingRepos}
              className="px-3 py-1.5 rounded-lg text-[11px] font-medium border border-white/15 bg-[#07122a] text-slate-300 hover:text-white inline-flex items-center gap-1.5 disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingRepos ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          </div>
        </div>

        {/* Search + visibility filter */}
        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
          <div className="relative flex-1 min-w-0">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={repoQuery}
              onChange={(e) => setRepoQuery(e.target.value)}
              placeholder={`Search ${githubOwner}/ repositories…`}
              className="w-full h-9 pl-8 pr-3 rounded-lg bg-[#050c1d] border border-white/15 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
            />
          </div>
          <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-[#07122a] border border-white/10 shrink-0">
            {(['all', 'public', 'private'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setRepoFilter(mode)}
                className={`px-2.5 py-1 rounded-md text-[11px] font-medium capitalize transition-colors ${
                  repoFilter === mode
                    ? 'bg-sky-500 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {mode}
              </button>
            ))}
          </div>
        </div>

        {!loadingRepos && !reposAuthenticated && !reposError && (
          <p className="text-[11px] text-slate-400 leading-relaxed">
            Showing live public <span className="font-mono text-slate-200">{githubOwner}/</span> repositories.
            Add <span className="font-mono text-amber-200">GITHUB_TOKEN</span> in Settings &rarr; Secrets to list private repositories and push changes.
          </p>
        )}

        {reposError && (
          <div className="rounded-xl border border-rose-400/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-300" />
            <span>{reposError}</span>
          </div>
        )}

        {loadingRepos ? (
          <div className="py-8 flex items-center justify-center gap-2 text-xs text-slate-400">
            <Loader2 className="w-4 h-4 animate-spin text-sky-400" />
            Loading {githubOwner}/ repositories…
          </div>
        ) : filteredRepos.length === 0 ? (
          <div className="rounded-xl bg-[#07122a]/70 border border-white/[0.08] py-8 px-4 text-center text-xs text-slate-400">
            {githubRepos.length === 0
              ? `No repositories returned for ${githubOwner}/.`
              : `No ${repoFilter === 'all' ? '' : `${repoFilter} `}repositories match "${repoQuery}".`}
          </div>
        ) : (
          <div className="divide-y divide-white/[0.07] rounded-xl border border-white/[0.08] bg-[#07122a]/70 overflow-hidden max-h-[340px] overflow-y-auto">
            {filteredRepos.map((repo) => {
              const isSelected =
                repoFullName.toLowerCase() === repo.fullName.toLowerCase();
              const langColor = LANG_COLORS[repo.language] || 'bg-slate-400';
              return (
                <div
                  key={repo.id}
                  className={`px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors ${
                    isSelected ? 'bg-sky-500/10' : 'hover:bg-white/[0.03]'
                  }`}
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <a
                        href={repo.htmlUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-mono text-xs text-slate-400 hover:text-sky-200 transition-colors truncate"
                      >
                        {githubOwner}/
                        <span className="font-bold text-sky-300">{repo.name}</span>
                      </a>
                      <span
                        className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] font-medium ${
                          repo.isPrivate
                            ? 'border-amber-400/35 bg-amber-500/10 text-amber-200'
                            : 'border-white/15 bg-white/[0.04] text-slate-300'
                        }`}
                      >
                        {repo.isPrivate ? (
                          <Lock className="w-2.5 h-2.5" />
                        ) : (
                          <Unlock className="w-2.5 h-2.5" />
                        )}
                        {repo.isPrivate ? 'Private' : 'Public'}
                      </span>
                    </div>
                    {repo.description && (
                      <p className="text-[11.5px] text-slate-400 line-clamp-1">
                        {repo.description}
                      </p>
                    )}
                    <div className="flex flex-wrap items-center gap-3 text-[10.5px] text-slate-400">
                      {repo.language && (
                        <span className="inline-flex items-center gap-1.5">
                          <span className={`w-2 h-2 rounded-full ${langColor}`} />
                          {repo.language}
                        </span>
                      )}
                      <span className="inline-flex items-center gap-1 tabular-nums">
                        <GitFork className="w-3 h-3" />
                        {repo.forks}
                      </span>
                      <span className="inline-flex items-center gap-1 tabular-nums">
                        <Star className="w-3 h-3" />
                        {repo.stars}
                      </span>
                      {repo.updatedAt && <span>{formatRelativeTime(repo.updatedAt)}</span>}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleSelectRepo(repo)}
                      className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border inline-flex items-center gap-1 transition-colors ${
                        isSelected
                          ? 'bg-emerald-500/20 border-emerald-400/45 text-emerald-200'
                          : 'bg-sky-500/15 border-sky-400/35 text-sky-200 hover:bg-sky-500/25'
                      }`}
                    >
                      {isSelected ? (
                        <>
                          <Check className="w-3 h-3" />
                          Selected
                        </>
                      ) : (
                        'Select'
                      )}
                    </button>
                    <a
                      href={repo.htmlUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`Open ${repo.fullName} on GitHub`}
                      className="p-1.5 rounded-lg border border-white/10 bg-[#050c1d] text-slate-300 hover:text-white hover:border-sky-400/40 transition-colors"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <section className="panel-surface rounded-2xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/[0.07] pb-3.5">
          <div>
            <h2 className="text-sm font-semibold text-white flex items-center gap-2">
              <GitBranch className="w-4 h-4 text-sky-300" />
              GitHub Repository &amp; Hostinger Deployment
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Automatically save your WebApp to <span className="font-mono text-slate-200">{githubOwner}/</span> and deploy it directly to Hostinger.
            </p>
          </div>

          <button
            type="button"
            onClick={() => void loadIntegrationStatus()}
            disabled={loadingStatus}
            className="px-3 py-1.5 rounded-lg text-[11px] font-medium border border-white/15 bg-[#07122a] text-slate-300 hover:text-white inline-flex items-center gap-1.5 shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingStatus ? 'animate-spin' : ''}`} />
            Check Connections
          </button>
        </div>

      {/* Setup guidance when server secrets are not configured */}
      {!loadingStatus && (!githubReady || !hostingerReady || status?.githubError || status?.hostingerError) && (
        <div className="rounded-xl border border-amber-400/35 bg-amber-500/10 px-4 py-3 text-xs text-amber-100 space-y-1">
          <p className="font-semibold flex items-center gap-1.5">
            <AlertCircle className="w-4 h-4 text-amber-300 shrink-0" />
            Connect server tokens in Settings → API Integrations (or server Secrets)
          </p>
          <p className="text-amber-100/90 leading-relaxed">
            {!githubReady && (
              <>
                Add <span className="font-mono text-white">GITHUB_TOKEN</span> (classic or fine-grained token with <span className="font-mono">repo</span> scope).{' '}
              </>
            )}
            {status?.githubError && (
              <>
                GitHub error: <span className="font-mono text-rose-200">{status.githubError}</span>{' '}
              </>
            )}
            {!hostingerReady && (
              <>
                Add <span className="font-mono text-white">HOSTINGER_API_TOKEN</span> from hPanel → API (plus optional <span className="font-mono">HOSTINGER_USERNAME</span> and <span className="font-mono">HOSTINGER_DOMAIN</span>).{' '}
              </>
            )}
            {status?.hostingerError && (
              <>
                Hostinger error: <span className="font-mono text-rose-200">{status.hostingerError}</span>
              </>
            )}
          </p>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* GitHub Card */}
        <div className="rounded-xl bg-[#07122a]/80 border border-white/[0.08] p-4 space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <GitBranch className="w-4 h-4 text-sky-300" />
              <h3 className="text-xs font-semibold text-white">1. GitHub Auto-Save</h3>
            </div>
            <span
              className={`text-[11px] font-medium inline-flex items-center gap-1 ${
                githubReady ? 'text-emerald-300' : 'text-amber-300'
              }`}
            >
              {githubReady ? (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {status?.githubLogin ? `@${status.githubLogin}` : 'Connected'}
                </>
              ) : (
                'GITHUB_TOKEN missing'
              )}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-medium text-slate-300 mb-1">
                Repository Name
              </label>
              <div className="flex items-center rounded-lg bg-[#050c1d] border border-white/15 overflow-hidden focus-within:border-sky-400">
                <span className="h-9 px-2.5 flex items-center bg-white/[0.04] border-r border-white/10 text-[11.5px] font-mono text-sky-300 shrink-0 select-none">
                  {githubOwner}/
                </span>
                <input
                  type="text"
                  value={repoName}
                  onChange={(e) => {
                    setRepoNameEdited(true);
                    setRepoName(e.target.value.replace(/^Elmer279\//i, ''));
                  }}
                  placeholder="my-webapp"
                  className="flex-1 min-w-0 h-9 px-2.5 bg-transparent text-xs font-mono text-white focus:outline-none"
                />
              </div>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-300 mb-1">Branch</label>
              <input
                type="text"
                value={branch}
                onChange={(e) => setBranch(e.target.value)}
                placeholder="main"
                className="w-full h-9 px-3 rounded-lg bg-[#050c1d] border border-white/15 text-xs font-mono text-white focus:outline-none focus:border-sky-400"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <button
              type="button"
              onClick={() => setIsPrivate((v) => !v)}
              className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-medium inline-flex items-center gap-1.5 ${
                isPrivate
                  ? 'bg-amber-500/15 border-amber-400/40 text-amber-200'
                  : 'bg-emerald-500/15 border-emerald-400/40 text-emerald-200'
              }`}
            >
              {isPrivate ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
              {isPrivate ? 'Private Repo' : 'Public Repo'}
            </button>

            <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-200 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={autoSaveEnabled}
                onChange={(e) => {
                  const next = e.target.checked;
                  onAutoSaveChange(next);
                  void persistLinkToApplication({ githubAutoSave: next });
                }}
                className="accent-sky-400"
              />
              <span>Auto-save &amp; sync with GitHub</span>
            </label>
          </div>

          {repoUrl && (
            <div className="rounded-lg bg-[#050c1d] border border-emerald-400/25 px-3 py-2 flex items-center justify-between gap-2 text-[11px]">
              <div className="min-w-0">
                <p className="font-mono text-emerald-300 truncate">{repoFullName}</p>
                {ghSavedAt && <p className="text-slate-400">Last saved at {ghSavedAt}</p>}
              </div>
              <a
                href={repoUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-sky-300 hover:text-sky-200 inline-flex items-center gap-1 shrink-0 font-medium"
              >
                Open
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          )}

          {ghNotice && (
            <p
              className={`text-[11px] leading-relaxed ${
                ghNotice.kind === 'error' ? 'text-rose-300' : 'text-emerald-300'
              }`}
            >
              {ghNotice.text}
            </p>
          )}

          <button
            type="button"
            disabled={!githubReady || !toRepoSlug(repoName) || savingGh}
            onClick={() => void syncToGitHub({ isAuto: false, createIfMissing: true })}
            className="w-full py-2.5 rounded-lg text-xs font-semibold bg-gradient-to-r from-blue-600 to-sky-500 text-white hover:brightness-110 disabled:opacity-45 inline-flex items-center justify-center gap-2"
          >
            {savingGh ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                Saving to GitHub…
              </>
            ) : (
              <>
                <GitBranch className="w-3.5 h-3.5" />
                {repoUrl ? 'Save Updates to GitHub' : 'Create New Repository & Push'}
              </>
            )}
          </button>
        </div>

        {/* Hostinger Card */}
        <div className="rounded-xl bg-[#07122a]/80 border border-white/[0.08] p-4 space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Server className="w-4 h-4 text-violet-300" />
              <h3 className="text-xs font-semibold text-white">2. Deploy on Hostinger</h3>
            </div>
            <span
              className={`text-[11px] font-medium inline-flex items-center gap-1 ${
                hostingerReady ? 'text-emerald-300' : 'text-amber-300'
              }`}
            >
              {hostingerReady ? (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Connected
                </>
              ) : (
                'HOSTINGER_API_TOKEN missing'
              )}
            </span>
          </div>

          {websites.length > 0 && (
            <div>
              <label className="block text-[11px] font-medium text-slate-300 mb-1">
                Detected Hostinger Websites
              </label>
              <select
                value={`${hostingerUsername}|${hostingerDomain}`}
                onChange={(e) => {
                  const [u, d] = e.target.value.split('|');
                  if (u) setHostingerUsername(u);
                  if (d) setHostingerDomain(d);
                }}
                className="w-full h-9 px-3 rounded-lg bg-[#050c1d] border border-white/15 text-xs text-white focus:outline-none focus:border-sky-400"
              >
                {websites.map((w) => (
                  <option key={`${w.username}|${w.domain}`} value={`${w.username}|${w.domain}`}>
                    {w.domain} ({w.username})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[11px] font-medium text-slate-300 mb-1">
                Account Username
              </label>
              <input
                type="text"
                value={hostingerUsername}
                onChange={(e) => setHostingerUsername(e.target.value)}
                placeholder="u123456789"
                className="w-full h-9 px-3 rounded-lg bg-[#050c1d] border border-white/15 text-xs font-mono text-white focus:outline-none focus:border-sky-400"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-300 mb-1">Domain</label>
              <input
                type="text"
                value={hostingerDomain}
                onChange={(e) => setHostingerDomain(e.target.value)}
                placeholder="example.com"
                className="w-full h-9 px-3 rounded-lg bg-[#050c1d] border border-white/15 text-xs font-mono text-white focus:outline-none focus:border-sky-400"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-300 mb-1">
              Subdirectory (optional)
            </label>
            <input
              type="text"
              value={hostingerDirectory}
              onChange={(e) => setHostingerDirectory(e.target.value)}
              placeholder="Leave blank for website document root"
              className="w-full h-9 px-3 rounded-lg bg-[#050c1d] border border-white/15 text-xs font-mono text-white focus:outline-none focus:border-sky-400"
            />
          </div>

          {isPrivate && repoUrl && (
            <p className="text-[11px] text-amber-200/90 leading-relaxed">
              Private repo detected: Hostinger will pull via <span className="font-mono">{sshUrl}</span>. Ensure your Hostinger Git SSH deploy key is added to GitHub.
            </p>
          )}

          {deployedAt && !hostingerNotice && (
            <div className="rounded-lg bg-[#050c1d] border border-emerald-400/25 px-3 py-2 text-[11px] text-emerald-300 flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 truncate">
                <Globe className="w-3.5 h-3.5 shrink-0" />
                Last deployed to {hostingerDomain} at {deployedAt}
              </span>
            </div>
          )}

          {hostingerNotice && (
            <div className="space-y-1">
              <p
                className={`text-[11px] leading-relaxed ${
                  hostingerNotice.kind === 'error' ? 'text-rose-300' : 'text-emerald-300'
                }`}
              >
                {hostingerNotice.text}
              </p>
              {hostingerNotice.log && (
                <pre className="max-h-24 overflow-auto rounded-lg bg-[#050c1d] border border-white/10 p-2 text-[10px] font-mono text-slate-300 whitespace-pre-wrap">
                  {hostingerNotice.log}
                </pre>
              )}
            </div>
          )}

          <button
            type="button"
            disabled={
              !hostingerReady ||
              !repoUrl ||
              !hostingerUsername.trim() ||
              !hostingerDomain.trim() ||
              deployingHostinger
            }
            onClick={() => void handleDeployHostinger()}
            className="w-full py-2.5 rounded-lg text-xs font-semibold bg-gradient-to-r from-emerald-500 to-teal-500 text-slate-950 hover:brightness-110 disabled:opacity-45 inline-flex items-center justify-center gap-2"
          >
            {deployingHostinger ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                Deploying to Hostinger…
              </>
            ) : (
              <>
                <Rocket className="w-3.5 h-3.5" />
                Deploy to Hostinger
              </>
            )}
          </button>
        </div>
      </div>
      </section>
    </div>
  );
}
