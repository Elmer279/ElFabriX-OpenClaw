import type { Express, Request, Response } from 'express';

const DATASPHERE_OWNER = 'Elmer279';
const DATASPHERE_REPO = 'DataSphere';
const DATASPHERE_SLUG = `${DATASPHERE_OWNER}/${DATASPHERE_REPO}`;
const DATASPHERE_URL = `https://github.com/${DATASPHERE_SLUG}`;
const DATASPHERE_LIVE_URL = 'https://alsenhancedprogram.online/';
const GH_API_BASE = `https://api.github.com/repos/${DATASPHERE_SLUG}`;
const CACHE_TTL_MS = 60 * 1000;
const MAX_TEXT_FILE_BYTES = 512 * 1024;
const SAFE_BRANCH_RE = /^[a-zA-Z0-9._/-]{1,80}$/;

export interface DataSphereRepoMeta {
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

export interface DataSphereEntry {
  name: string;
  path: string;
  type: 'file' | 'dir' | 'symlink' | 'submodule';
  size: number;
  sha: string;
  htmlUrl: string;
  downloadUrl: string | null;
}

export interface DataSphereCommit {
  sha: string;
  shortSha: string;
  message: string;
  authorName: string;
  authorLogin: string | null;
  authorAvatarUrl: string | null;
  date: string;
  htmlUrl: string;
}

export interface DataSphereBranch {
  name: string;
  sha: string;
  protected: boolean;
}

export interface DataSphereStatusPayload {
  connected: boolean;
  sourceSlug: string;
  repoUrl: string;
  liveAppUrl: string;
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

function sanitizeSafeHttpsUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    if (parsed.username || parsed.password) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

function sanitizeRelativeRepoPath(raw: unknown): string | null {
  if (raw === undefined || raw === null || raw === '') return '';
  if (typeof raw !== 'string') return null;
  const cleaned = raw.trim().replace(/^\/+/, '').replace(/\/+$/, '');
  if (!cleaned) return '';
  if (cleaned.length > 300) return null;
  if (cleaned.includes('\\') || cleaned.includes('\0')) return null;
  const segments = cleaned.split('/');
  for (const seg of segments) {
    if (!seg || seg === '.' || seg === '..') return null;
  }
  return segments.join('/');
}

function encodeRepoPath(safePath: string): string {
  if (!safePath) return '';
  return safePath
    .split('/')
    .map((seg) => encodeURIComponent(seg))
    .join('/');
}

function sanitizeBranch(raw: unknown): string | null {
  if (raw === undefined || raw === null || raw === '') return null;
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (!SAFE_BRANCH_RE.test(trimmed) || trimmed.includes('..') || trimmed.startsWith('/') || trimmed.endsWith('/')) {
    return null;
  }
  return trimmed;
}

function looksBinary(buf: Buffer): boolean {
  const sampleLen = Math.min(buf.length, 4096);
  for (let i = 0; i < sampleLen; i += 1) {
    if (buf[i] === 0) return true;
  }
  return false;
}

function sortEntries(entries: DataSphereEntry[]): DataSphereEntry[] {
  return [...entries].sort((a, b) => {
    if (a.type === 'dir' && b.type !== 'dir') return -1;
    if (a.type !== 'dir' && b.type === 'dir') return 1;
    return a.name.localeCompare(b.name);
  });
}

function mapEntry(raw: any): DataSphereEntry | null {
  if (!raw || typeof raw !== 'object') return null;
  if (typeof raw.name !== 'string' || typeof raw.path !== 'string') return null;
  const type: DataSphereEntry['type'] =
    raw.type === 'dir' || raw.type === 'symlink' || raw.type === 'submodule' ? raw.type : 'file';
  return {
    name: raw.name,
    path: raw.path,
    type,
    size: typeof raw.size === 'number' ? raw.size : 0,
    sha: typeof raw.sha === 'string' ? raw.sha : '',
    htmlUrl: sanitizeSafeHttpsUrl(raw.html_url) || `${DATASPHERE_URL}/blob/main/${encodeRepoPath(raw.path)}`,
    downloadUrl: sanitizeSafeHttpsUrl(raw.download_url),
  };
}

function buildGitHubHeaders(token: string): Record<string, string> {
  return {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'ElFabriX-OpenClaw-DataSphere/1.0',
    'X-GitHub-Api-Version': '2022-11-28',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

async function fetchGitHub(url: string, token: string, timeoutMs = 8000): Promise<globalThis.Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      method: 'GET',
      headers: buildGitHubHeaders(token),
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}

function formatGitHubError(status: number, tokenConfigured: boolean, rateLimitRemaining: number | null): {
  authRequired: boolean;
  message: string;
} {
  if (status === 401) {
    return {
      authRequired: true,
      message: 'GitHub rejected the configured GITHUB_TOKEN (HTTP 401). Update your token in Settings → API Integrations or server Secrets.',
    };
  }
  if (status === 403) {
    if (rateLimitRemaining === 0) {
      return {
        authRequired: !tokenConfigured,
        message: tokenConfigured
          ? 'GitHub API rate limit exceeded for the configured token (HTTP 403). Try syncing again shortly.'
          : 'GitHub unauthenticated API rate limit exceeded (HTTP 403). Add GITHUB_TOKEN in Settings → API Integrations or server Secrets to raise the limit.',
      };
    }
    return {
      authRequired: true,
      message: tokenConfigured
        ? 'GITHUB_TOKEN lacks permission to read Elmer279/DataSphere (HTTP 403). Ensure it has "repo" (or Contents: Read) scope.'
        : 'Access to Elmer279/DataSphere requires authentication (HTTP 403). Add GITHUB_TOKEN in Settings → API Integrations or server Secrets.',
    };
  }
  if (status === 404) {
    return {
      authRequired: !tokenConfigured,
      message: tokenConfigured
        ? 'GitHub returned 404 Not Found for Elmer279/DataSphere. Confirm the repository exists and that GITHUB_TOKEN has access to it.'
        : 'GitHub returned 404 Not Found for Elmer279/DataSphere unauthenticated. If it is a private repository, add GITHUB_TOKEN (with repo / Contents: Read access) in Settings → API Integrations or server Secrets.',
    };
  }
  return {
    authRequired: false,
    message: `GitHub API returned HTTP ${status} while connecting to Elmer279/DataSphere.`,
  };
}

export function registerDataSphereRoutes(
  app: Express,
  opts: {
    ensureGitHubToken: () => Promise<string>;
    logActivity: (action: string, detail: string, kind: 'sync' | 'deploy' | 'alert' | 'complete' | 'route', actor?: string) => void;
    persistState: () => void;
  }
) {
  let cachedStatus: { fetchedAt: number; payload: DataSphereStatusPayload } | null = null;

  const loadFullStatus = async (forceRefresh: boolean): Promise<DataSphereStatusPayload> => {
    const token = await opts.ensureGitHubToken();
    const tokenConfigured = Boolean(token);

    // Only reuse cache when token presence matches and TTL hasn't expired
    if (
      !forceRefresh &&
      cachedStatus &&
      cachedStatus.payload.tokenConfigured === tokenConfigured &&
      Date.now() - cachedStatus.fetchedAt < CACHE_TTL_MS
    ) {
      return cachedStatus.payload;
    }

    const syncedAt = new Date().toISOString();

    try {
      const repoRes = await fetchGitHub(GH_API_BASE, token);
      const remainingHeader = repoRes.headers.get('x-ratelimit-remaining');
      const rateLimitRemaining =
        remainingHeader !== null && /^\d+$/.test(remainingHeader) ? Number(remainingHeader) : null;

      if (!repoRes.ok) {
        const formatted = formatGitHubError(repoRes.status, tokenConfigured, rateLimitRemaining);
        const payload: DataSphereStatusPayload = {
          connected: false,
          sourceSlug: DATASPHERE_SLUG,
          repoUrl: DATASPHERE_URL,
          liveAppUrl: DATASPHERE_LIVE_URL,
          tokenConfigured,
          authRequired: formatted.authRequired,
          httpStatus: repoRes.status,
          error: formatted.message,
          syncedAt,
          rateLimitRemaining,
          repo: null,
          branches: [],
          commits: [],
          rootEntries: [],
          readme: null,
        };
        cachedStatus = { fetchedAt: Date.now(), payload };
        return payload;
      }

      const rawRepo = (await repoRes.json()) as Record<string, any>;
      const defaultBranch = typeof rawRepo.default_branch === 'string' && rawRepo.default_branch
        ? rawRepo.default_branch
        : 'main';

      const repo: DataSphereRepoMeta = {
        fullName: typeof rawRepo.full_name === 'string' ? rawRepo.full_name : DATASPHERE_SLUG,
        name: typeof rawRepo.name === 'string' ? rawRepo.name : DATASPHERE_REPO,
        owner: typeof rawRepo.owner?.login === 'string' ? rawRepo.owner.login : DATASPHERE_OWNER,
        htmlUrl: sanitizeSafeHttpsUrl(rawRepo.html_url) || DATASPHERE_URL,
        description: typeof rawRepo.description === 'string' ? rawRepo.description : '',
        isPrivate: Boolean(rawRepo.private),
        defaultBranch,
        homepage: sanitizeSafeHttpsUrl(rawRepo.homepage),
        language: typeof rawRepo.language === 'string' ? rawRepo.language : null,
        sizeKb: typeof rawRepo.size === 'number' ? rawRepo.size : 0,
        stars: typeof rawRepo.stargazers_count === 'number' ? rawRepo.stargazers_count : 0,
        forks: typeof rawRepo.forks_count === 'number' ? rawRepo.forks_count : 0,
        openIssues: typeof rawRepo.open_issues_count === 'number' ? rawRepo.open_issues_count : 0,
        topics: Array.isArray(rawRepo.topics)
          ? rawRepo.topics.filter((t): t is string => typeof t === 'string').slice(0, 12)
          : [],
        hasPages: Boolean(rawRepo.has_pages),
        createdAt: typeof rawRepo.created_at === 'string' ? rawRepo.created_at : '',
        updatedAt: typeof rawRepo.updated_at === 'string' ? rawRepo.updated_at : '',
        pushedAt: typeof rawRepo.pushed_at === 'string' ? rawRepo.pushed_at : '',
        licenseName: typeof rawRepo.license?.name === 'string' ? rawRepo.license.name : null,
      };

      const [contentsRes, commitsRes, branchesRes] = await Promise.all([
        fetchGitHub(`${GH_API_BASE}/contents?ref=${encodeURIComponent(defaultBranch)}`, token).catch(() => null),
        fetchGitHub(`${GH_API_BASE}/commits?sha=${encodeURIComponent(defaultBranch)}&per_page=10`, token).catch(() => null),
        fetchGitHub(`${GH_API_BASE}/branches?per_page=50`, token).catch(() => null),
      ]);

      let rootEntries: DataSphereEntry[] = [];
      if (contentsRes && contentsRes.ok) {
        const rawContents = (await contentsRes.json().catch(() => [])) as unknown;
        if (Array.isArray(rawContents)) {
          rootEntries = sortEntries(
            rawContents.map(mapEntry).filter((e): e is DataSphereEntry => Boolean(e))
          );
        }
      }

      let commits: DataSphereCommit[] = [];
      if (commitsRes && commitsRes.ok) {
        const rawCommits = (await commitsRes.json().catch(() => [])) as unknown;
        if (Array.isArray(rawCommits)) {
          commits = rawCommits
            .filter((c): c is Record<string, any> => Boolean(c && typeof c === 'object' && typeof c.sha === 'string'))
            .map((c) => ({
              sha: c.sha,
              shortSha: c.sha.slice(0, 7),
              message: typeof c.commit?.message === 'string' ? c.commit.message : '',
              authorName:
                typeof c.commit?.author?.name === 'string'
                  ? c.commit.author.name
                  : typeof c.author?.login === 'string'
                  ? c.author.login
                  : 'Unknown',
              authorLogin: typeof c.author?.login === 'string' ? c.author.login : null,
              authorAvatarUrl: sanitizeSafeHttpsUrl(c.author?.avatar_url),
              date: typeof c.commit?.author?.date === 'string' ? c.commit.author.date : '',
              htmlUrl: sanitizeSafeHttpsUrl(c.html_url) || `${DATASPHERE_URL}/commit/${c.sha}`,
            }));
        }
      }

      let branches: DataSphereBranch[] = [];
      if (branchesRes && branchesRes.ok) {
        const rawBranches = (await branchesRes.json().catch(() => [])) as unknown;
        if (Array.isArray(rawBranches)) {
          branches = rawBranches
            .filter((b): b is Record<string, any> => Boolean(b && typeof b === 'object' && typeof b.name === 'string'))
            .map((b) => ({
              name: b.name,
              sha: typeof b.commit?.sha === 'string' ? b.commit.sha.slice(0, 7) : '',
              protected: Boolean(b.protected),
            }));
        }
      }

      let readme: DataSphereStatusPayload['readme'] = null;
      const readmeEntry = rootEntries.find(
        (e) => e.type === 'file' && /^readme(\.md|\.txt)?$/i.test(e.name)
      );
      if (readmeEntry && readmeEntry.size <= MAX_TEXT_FILE_BYTES) {
        try {
          const rRes = await fetchGitHub(
            `${GH_API_BASE}/contents/${encodeRepoPath(readmeEntry.path)}?ref=${encodeURIComponent(defaultBranch)}`,
            token
          );
          if (rRes.ok) {
            const rawFile = (await rRes.json()) as { content?: string; encoding?: string };
            if (rawFile.encoding === 'base64' && typeof rawFile.content === 'string') {
              const buf = Buffer.from(rawFile.content, 'base64');
              if (!looksBinary(buf)) {
                readme = {
                  name: readmeEntry.name,
                  path: readmeEntry.path,
                  content: buf.toString('utf8'),
                  htmlUrl: readmeEntry.htmlUrl,
                };
              }
            }
          }
        } catch {
          // Non-fatal: root entries still display even if README fetch times out
        }
      }

      const payload: DataSphereStatusPayload = {
        connected: true,
        sourceSlug: DATASPHERE_SLUG,
        repoUrl: repo.htmlUrl,
        liveAppUrl: repo.homepage || DATASPHERE_LIVE_URL,
        tokenConfigured,
        authRequired: false,
        httpStatus: 200,
        error: null,
        syncedAt,
        rateLimitRemaining,
        repo,
        branches,
        commits,
        rootEntries,
        readme,
      };
      cachedStatus = { fetchedAt: Date.now(), payload };
      return payload;
    } catch (err: any) {
      const payload: DataSphereStatusPayload = {
        connected: false,
        sourceSlug: DATASPHERE_SLUG,
        repoUrl: DATASPHERE_URL,
        liveAppUrl: DATASPHERE_LIVE_URL,
        tokenConfigured,
        authRequired: false,
        httpStatus: 502,
        error:
          err?.name === 'AbortError'
            ? 'Timed out while contacting GitHub API for Elmer279/DataSphere.'
            : 'Unable to reach GitHub API right now. Check network connectivity and try again.',
        syncedAt,
        rateLimitRemaining: null,
        repo: null,
        branches: [],
        commits: [],
        rootEntries: [],
        readme: null,
      };
      return payload;
    }
  };

  app.get('/api/datasphere/status', async (req: Request, res: Response) => {
    const forceRefresh = req.query.refresh === '1';
    const payload = await loadFullStatus(forceRefresh);
    res.json(payload);
  });

  app.post('/api/datasphere/sync', async (_req: Request, res: Response) => {
    cachedStatus = null;
    const payload = await loadFullStatus(true);
    if (payload.connected && payload.repo) {
      opts.logActivity(
        'DataSphere synced from GitHub',
        `${payload.repo.fullName} (${payload.repo.defaultBranch}) · ${payload.rootEntries.length} root item(s)`,
        'sync',
        'DataSphere'
      );
      opts.persistState();
    } else {
      opts.logActivity(
        'DataSphere sync failed',
        `${DATASPHERE_SLUG} · HTTP ${payload.httpStatus}`,
        'alert',
        'DataSphere'
      );
      opts.persistState();
    }
    res.status(payload.connected ? 200 : payload.httpStatus >= 400 && payload.httpStatus < 600 ? payload.httpStatus : 502).json(payload);
  });

  app.get('/api/datasphere/branches', async (_req: Request, res: Response) => {
    const token = await opts.ensureGitHubToken();
    try {
      const ghRes = await fetchGitHub(`${GH_API_BASE}/branches?per_page=100`, token);
      const remainingHeader = ghRes.headers.get('x-ratelimit-remaining');
      const rateLimitRemaining =
        remainingHeader !== null && /^\d+$/.test(remainingHeader) ? Number(remainingHeader) : null;
      if (!ghRes.ok) {
        const formatted = formatGitHubError(ghRes.status, Boolean(token), rateLimitRemaining);
        res.status(ghRes.status).json({ error: formatted.message, authRequired: formatted.authRequired, branches: [] });
        return;
      }
      const raw = (await ghRes.json().catch(() => [])) as unknown;
      const branches: DataSphereBranch[] = Array.isArray(raw)
        ? raw
            .filter((b): b is Record<string, any> => Boolean(b && typeof b === 'object' && typeof b.name === 'string'))
            .map((b) => ({
              name: b.name,
              sha: typeof b.commit?.sha === 'string' ? b.commit.sha.slice(0, 7) : '',
              protected: Boolean(b.protected),
            }))
        : [];
      res.json({ branches });
    } catch {
      res.status(502).json({ error: 'Unable to fetch branches from GitHub.', branches: [] });
    }
  });

  app.get('/api/datasphere/contents', async (req: Request, res: Response) => {
    const safePath = sanitizeRelativeRepoPath(req.query.path);
    if (safePath === null) {
      res.status(400).json({ error: 'Invalid repository path.' });
      return;
    }
    const rawRef = req.query.ref;
    const safeRef = sanitizeBranch(rawRef);
    if (rawRef !== undefined && rawRef !== '' && safeRef === null) {
      res.status(400).json({ error: 'Invalid branch or ref name.' });
      return;
    }

    const token = await opts.ensureGitHubToken();
    const encodedPath = encodeRepoPath(safePath);
    const refQuery = safeRef ? `?ref=${encodeURIComponent(safeRef)}` : '';
    const url = encodedPath
      ? `${GH_API_BASE}/contents/${encodedPath}${refQuery}`
      : `${GH_API_BASE}/contents${refQuery}`;

    try {
      const ghRes = await fetchGitHub(url, token);
      const remainingHeader = ghRes.headers.get('x-ratelimit-remaining');
      const rateLimitRemaining =
        remainingHeader !== null && /^\d+$/.test(remainingHeader) ? Number(remainingHeader) : null;
      if (!ghRes.ok) {
        const formatted = formatGitHubError(ghRes.status, Boolean(token), rateLimitRemaining);
        res.status(ghRes.status).json({
          error: formatted.message,
          authRequired: formatted.authRequired,
          entries: [],
        });
        return;
      }
      const raw = (await ghRes.json()) as unknown;
      const items = Array.isArray(raw) ? raw : raw ? [raw] : [];
      const entries = sortEntries(
        items.map(mapEntry).filter((e): e is DataSphereEntry => Boolean(e))
      );
      res.json({ path: safePath, ref: safeRef || null, entries });
    } catch {
      res.status(502).json({ error: 'Unable to load directory contents from Elmer279/DataSphere.', entries: [] });
    }
  });

  app.get('/api/datasphere/file', async (req: Request, res: Response) => {
    const safePath = sanitizeRelativeRepoPath(req.query.path);
    if (!safePath) {
      res.status(400).json({ error: 'Provide a valid file path inside Elmer279/DataSphere.' });
      return;
    }
    const rawRef = req.query.ref;
    const safeRef = sanitizeBranch(rawRef);
    if (rawRef !== undefined && rawRef !== '' && safeRef === null) {
      res.status(400).json({ error: 'Invalid branch or ref name.' });
      return;
    }

    const token = await opts.ensureGitHubToken();
    const refQuery = safeRef ? `?ref=${encodeURIComponent(safeRef)}` : '';
    const url = `${GH_API_BASE}/contents/${encodeRepoPath(safePath)}${refQuery}`;

    try {
      const ghRes = await fetchGitHub(url, token);
      const remainingHeader = ghRes.headers.get('x-ratelimit-remaining');
      const rateLimitRemaining =
        remainingHeader !== null && /^\d+$/.test(remainingHeader) ? Number(remainingHeader) : null;
      if (!ghRes.ok) {
        const formatted = formatGitHubError(ghRes.status, Boolean(token), rateLimitRemaining);
        res.status(ghRes.status).json({ error: formatted.message, authRequired: formatted.authRequired });
        return;
      }
      const raw = (await ghRes.json()) as Record<string, any>;
      if (Array.isArray(raw) || raw.type !== 'file') {
        res.status(400).json({ error: 'Requested path is not a file.' });
        return;
      }
      const size = typeof raw.size === 'number' ? raw.size : 0;
      const htmlUrl = sanitizeSafeHttpsUrl(raw.html_url) || `${DATASPHERE_URL}/blob/${safeRef || 'main'}/${encodeRepoPath(safePath)}`;
      const downloadUrl = sanitizeSafeHttpsUrl(raw.download_url);

      if (size > MAX_TEXT_FILE_BYTES) {
        res.json({
          name: raw.name,
          path: raw.path,
          size,
          sha: raw.sha || '',
          htmlUrl,
          downloadUrl,
          isBinary: false,
          tooLarge: true,
          content: null,
        });
        return;
      }

      if (raw.encoding === 'base64' && typeof raw.content === 'string') {
        const buf = Buffer.from(raw.content, 'base64');
        if (looksBinary(buf)) {
          res.json({
            name: raw.name,
            path: raw.path,
            size,
            sha: raw.sha || '',
            htmlUrl,
            downloadUrl,
            isBinary: true,
            tooLarge: false,
            content: null,
          });
          return;
        }
        res.json({
          name: raw.name,
          path: raw.path,
          size,
          sha: raw.sha || '',
          htmlUrl,
          downloadUrl,
          isBinary: false,
          tooLarge: false,
          content: buf.toString('utf8'),
        });
        return;
      }

      res.json({
        name: raw.name,
        path: raw.path,
        size,
        sha: raw.sha || '',
        htmlUrl,
        downloadUrl,
        isBinary: true,
        tooLarge: false,
        content: null,
      });
    } catch {
      res.status(502).json({ error: 'Unable to read file from Elmer279/DataSphere.' });
    }
  });
}
