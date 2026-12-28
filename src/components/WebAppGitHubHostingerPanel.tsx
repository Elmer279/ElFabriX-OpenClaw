import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  GitBranch,
  Globe,
  Loader2,
  Lock,
  RefreshCw,
  Rocket,
  Server,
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
  githubLogin?: string;
  hostingerConfigured: boolean;
  defaultHostingerUsername?: string;
  defaultHostingerDomain?: string;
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

  // GitHub repository settings
  const [repoName, setRepoName] = useState(() =>
    activeApp?.githubRepoFullName
      ? activeApp.githubRepoFullName.split('/')[1] || toRepoSlug(webapp.name)
      : toRepoSlug(webapp.name || 'my-webapp')
  );
  const [repoNameEdited, setRepoNameEdited] = useState(Boolean(activeApp?.githubRepoFullName));
  const [branch, setBranch] = useState(activeApp?.githubBranch || 'main');
  const [isPrivate, setIsPrivate] = useState(activeApp?.githubPrivate ?? false);
  const [repoFullName, setRepoFullName] = useState(activeApp?.githubRepoFullName || '');
  const [repoUrl, setRepoUrl] = useState(activeApp?.githubRepoUrl || '');
  const [cloneUrl, setCloneUrl] = useState(
    activeApp?.githubRepoFullName
      ? `https://github.com/${activeApp.githubRepoFullName}.git`
      : ''
  );
  const [sshUrl, setSshUrl] = useState(
    activeApp?.githubRepoFullName
      ? `git@github.com:${activeApp.githubRepoFullName}.git`
      : ''
  );
  const [savingGh, setSavingGh] = useState(false);
  const [ghSavedAt, setGhSavedAt] = useState(activeApp?.githubLastSavedAt || '');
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

  useEffect(() => {
    void loadIntegrationStatus();
  }, [loadIntegrationStatus]);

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

        if (!res.ok || !data.repoUrl) {
          setGhNotice({
            kind: 'error',
            text: data.error || 'Could not save to GitHub.',
          });
          return;
        }

        setRepoFullName(data.repoFullName || cleanRepo);
        setRepoUrl(data.repoUrl);
        if (data.cloneUrl) setCloneUrl(data.cloneUrl);
        if (data.sshUrl) setSshUrl(data.sshUrl);
        if (typeof data.isPrivate === 'boolean') setIsPrivate(data.isPrivate);
        if (data.savedAt) setGhSavedAt(data.savedAt);

        lastSnapshotRef.current = JSON.stringify({
          name: webapp.name,
          brief: webapp.brief,
          audience: webapp.audience,
          layoutStyle: webapp.layoutStyle,
          frontendStack: webapp.frontendStack,
          backendStack: webapp.backendStack,
          accentColor: webapp.accentColor,
          features: webapp.features,
          blueprint: webapp.blueprint,
        });

        setGhNotice({
          kind: 'success',
          text: data.created
            ? `Created new repository ${data.repoFullName} and pushed ${data.filesCommitted?.length ?? 5} files.`
            : options.isAuto
            ? `Auto-saved to ${data.repoFullName} at ${data.savedAt}.`
            : `Updated ${data.repoFullName} (${data.filesCommitted?.length ?? 5} files committed).`,
        });

        await onLinked?.();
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
    [repoName, activeApp?.id, webapp, isPrivate, branch, onLinked]
  );

  // Automatic save to GitHub whenever the WebApp design changes (only after repo is linked & token configured)
  useEffect(() => {
    if (!autoSaveEnabled || !status?.githubConfigured || !repoFullName) return;
    if (!webapp.name.trim()) return;

    const currentSnapshot = JSON.stringify({
      name: webapp.name,
      brief: webapp.brief,
      audience: webapp.audience,
      layoutStyle: webapp.layoutStyle,
      frontendStack: webapp.frontendStack,
      backendStack: webapp.backendStack,
      accentColor: webapp.accentColor,
      features: webapp.features,
      blueprint: webapp.blueprint,
    });

    if (currentSnapshot === lastSnapshotRef.current) return;

    const timer = window.setTimeout(() => {
      void syncToGitHub({ isAuto: true, createIfMissing: false });
    }, 2500);

    return () => window.clearTimeout(timer);
  }, [autoSaveEnabled, status?.githubConfigured, repoFullName, webapp, syncToGitHub]);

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

  return (
    <section className="panel-surface rounded-2xl p-5 sm:p-6 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/[0.07] pb-3.5">
        <div>
          <h2 className="text-sm font-semibold text-white flex items-center gap-2">
            <GitBranch className="w-4 h-4 text-sky-300" />
            GitHub Repository &amp; Hostinger Deployment
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Automatically save your WebApp as a new GitHub repository and deploy it directly to Hostinger.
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
      {!loadingStatus && (!githubReady || !hostingerReady) && (
        <div className="rounded-xl border border-amber-400/35 bg-amber-500/10 px-4 py-3 text-xs text-amber-100 space-y-1">
          <p className="font-semibold flex items-center gap-1.5">
            <AlertCircle className="w-4 h-4 text-amber-300 shrink-0" />
            Connect server secrets in Settings → Secrets
          </p>
          <p className="text-amber-100/90 leading-relaxed">
            {!githubReady && (
              <>
                Add <span className="font-mono text-white">GITHUB_TOKEN</span> (classic or fine-grained token with <span className="font-mono">repo</span> scope).{' '}
              </>
            )}
            {!hostingerReady && (
              <>
                Add <span className="font-mono text-white">HOSTINGER_API_TOKEN</span> from hPanel → API (plus optional <span className="font-mono">HOSTINGER_USERNAME</span> and <span className="font-mono">HOSTINGER_DOMAIN</span>).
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
                New Repository Name
              </label>
              <input
                type="text"
                value={repoName}
                onChange={(e) => {
                  setRepoNameEdited(true);
                  setRepoName(e.target.value);
                }}
                placeholder="my-webapp"
                className="w-full h-9 px-3 rounded-lg bg-[#050c1d] border border-white/15 text-xs font-mono text-white focus:outline-none focus:border-sky-400"
              />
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
                onChange={(e) => onAutoSaveChange(e.target.checked)}
                className="accent-sky-400"
              />
              <span>Auto-save changes to GitHub</span>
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
  );
}
