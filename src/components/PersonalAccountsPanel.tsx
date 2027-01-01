import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  FileSpreadsheet,
  Link2,
  Loader2,
  Lock,
  Plus,
  RefreshCw,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import type {
  AccountsSheetConfig,
  PersonalAccountRecord,
  PersonalAccountStatus,
} from '../types';
import firebaseConfig from '../../firebase-applet-config.json';

function inferAccountType(name: string, url: string): string {
  const raw = `${name} ${url}`.toLowerCase().trim();
  if (!raw) return 'Web Account';

  if (/\b(github|gitlab|bitbucket|codeberg|gitea)\b/.test(raw)) return 'Code & DevOps';
  if (/\b(vercel|netlify|hostinger|cloudflare|render\.com|railway\.app|digitalocean|fly\.io|heroku|godaddy|namecheap)\b/.test(raw)) {
    return 'Hosting & Cloud';
  }
  if (/\b(aws\.amazon|console\.cloud\.google|azure|gcp|linode)\b/.test(raw)) {
    return 'Cloud Infrastructure';
  }
  if (/\b(openai|anthropic|claude|gemini|groq|mistral|openrouter|huggingface|hugging face|deepseek|ollama|cohere|perplexity|together|nvidia)\b/.test(raw)) {
    return 'AI & LLM Platform';
  }
  if (/\b(gmail|google workspace|drive\.google|docs\.google|sheets\.google|calendar\.google|google\.com)\b/.test(raw)) {
    return 'Productivity & Cloud';
  }
  if (/\b(linkedin)\b/.test(raw)) return 'Professional Network';
  if (/\b(twitter|x\.com|facebook|instagram|tiktok|youtube|reddit|threads\.net|bluesky|pinterest)\b/.test(raw)) {
    return 'Social Media';
  }
  if (/\b(telegram|t\.me|discord|slack|whatsapp|messenger|signal|zoom|teams\.microsoft)\b/.test(raw)) {
    return 'Messaging & Community';
  }
  if (/\b(stripe|paypal|wise|payoneer|gcash|maya|square|paddle|lemonsqueezy)\b/.test(raw)) {
    return 'Payments & Billing';
  }
  if (/\b(supabase|firebase|mongodb|planetscale|neon\.tech|redis|pinecone|turso|database|postgres|mysql)\b/.test(raw)) {
    return 'Database & Backend';
  }
  if (/\b(notion|linear|figma|jira|trello|asana|clickup|airtable|miro|canva)\b/.test(raw)) {
    return 'Productivity & Design';
  }
  if (/\b(shopify|amazon|woocommerce|etsy|ebay|lazada|shopee)\b/.test(raw)) {
    return 'E-Commerce';
  }
  if (/\b(mail|outlook|yahoo|proton|resend|sendgrid|postmark|mailgun)\b/.test(raw)) {
    return 'Email Service';
  }
  return 'Web Account';
}

const KNOWN_PLATFORMS: Array<[RegExp, string]> = [
  [/\bgithub\b/, 'GitHub'],
  [/\bgitlab\b/, 'GitLab'],
  [/\bbitbucket\b/, 'Bitbucket'],
  [/\bcodeberg\b/, 'Codeberg'],
  [/\bgitea\b/, 'Gitea'],
  [/\bconsole\.firebase\.google|\bfirebase\b/, 'Firebase'],
  [/\bconsole\.cloud\.google|\bgcp\b|\bgoogle cloud\b/, 'Google Cloud'],
  [/\bdrive\.google\b|\bgoogle drive\b/, 'Google Drive'],
  [/\bsheets\.google\b|\bgoogle sheets?\b/, 'Google Sheets'],
  [/\bdocs\.google\b|\bgoogle docs?\b/, 'Google Docs'],
  [/\bcalendar\.google\b|\bgoogle calendar\b/, 'Google Calendar'],
  [/\bgmail\b|\bmail\.google\b/, 'Gmail'],
  [/\bnotebooklm\b/, 'Notebook LM'],
  [/\bgoogle workspace\b/, 'Google Workspace'],
  [/\bgoogle\.com\b|\bgoogle\b/, 'Google'],
  [/\bsupabase\b/, 'Supabase'],
  [/\bmongodb\b/, 'MongoDB'],
  [/\bplanetscale\b/, 'PlanetScale'],
  [/\bneon\.tech\b|\bneon\b/, 'Neon'],
  [/\bredis\b/, 'Redis'],
  [/\bpinecone\b/, 'Pinecone'],
  [/\bturso\b/, 'Turso'],
  [/\bvercel\b/, 'Vercel'],
  [/\bnetlify\b/, 'Netlify'],
  [/\bhostinger\b/, 'Hostinger'],
  [/\bcloudflare\b/, 'Cloudflare'],
  [/\brender\.com\b/, 'Render'],
  [/\brailway\.app\b/, 'Railway'],
  [/\bdigitalocean\b/, 'DigitalOcean'],
  [/\bfly\.io\b/, 'Fly.io'],
  [/\bheroku\b/, 'Heroku'],
  [/\bgodaddy\b/, 'GoDaddy'],
  [/\bnamecheap\b/, 'Namecheap'],
  [/\baws\.amazon|\baws\b/, 'AWS'],
  [/\bazure\b/, 'Microsoft Azure'],
  [/\bopenai\b|\bchatgpt\b/, 'OpenAI'],
  [/\banthropic\b|\bclaude\b/, 'Anthropic'],
  [/\bgemini\b/, 'Gemini'],
  [/\bgroq\b/, 'Groq'],
  [/\bmistral\b/, 'Mistral'],
  [/\bopenrouter\b/, 'OpenRouter'],
  [/\bhuggingface\b|\bhugging face\b/, 'Hugging Face'],
  [/\bdeepseek\b/, 'DeepSeek'],
  [/\bollama\b/, 'Ollama'],
  [/\bcohere\b/, 'Cohere'],
  [/\bperplexity\b/, 'Perplexity'],
  [/\btogether\b/, 'Together AI'],
  [/\bnvidia\b/, 'NVIDIA'],
  [/\blinkedin\b/, 'LinkedIn'],
  [/\btwitter\b|\bx\.com\b/, 'X (Twitter)'],
  [/\bfacebook\b/, 'Facebook'],
  [/\binstagram\b/, 'Instagram'],
  [/\btiktok\b/, 'TikTok'],
  [/\byoutube\b/, 'YouTube'],
  [/\breddit\b/, 'Reddit'],
  [/\bthreads\.net\b/, 'Threads'],
  [/\bbluesky\b/, 'Bluesky'],
  [/\bpinterest\b/, 'Pinterest'],
  [/\btelegram\b|\bt\.me\b/, 'Telegram'],
  [/\bdiscord\b/, 'Discord'],
  [/\bslack\b/, 'Slack'],
  [/\bwhatsapp\b/, 'WhatsApp'],
  [/\bmessenger\b/, 'Messenger'],
  [/\bsignal\b/, 'Signal'],
  [/\bzoom\b/, 'Zoom'],
  [/\bteams\.microsoft\b/, 'Microsoft Teams'],
  [/\bstripe\b/, 'Stripe'],
  [/\bpaypal\b/, 'PayPal'],
  [/\bwise\b/, 'Wise'],
  [/\bpayoneer\b/, 'Payoneer'],
  [/\bgcash\b/, 'GCash'],
  [/\bmaya\b/, 'Maya'],
  [/\bsquare\b/, 'Square'],
  [/\bpaddle\b/, 'Paddle'],
  [/\blemonsqueezy\b/, 'Lemon Squeezy'],
  [/\bnotion\b/, 'Notion'],
  [/\blinear\b/, 'Linear'],
  [/\bfigma\b/, 'Figma'],
  [/\bjira\b/, 'Jira'],
  [/\btrello\b/, 'Trello'],
  [/\basana\b/, 'Asana'],
  [/\bclickup\b/, 'ClickUp'],
  [/\bairtable\b/, 'Airtable'],
  [/\bmiro\b/, 'Miro'],
  [/\bcanva\b/, 'Canva'],
  [/\bshopify\b/, 'Shopify'],
  [/\bamazon\b/, 'Amazon'],
  [/\bwoocommerce\b/, 'WooCommerce'],
  [/\betsy\b/, 'Etsy'],
  [/\bebay\b/, 'eBay'],
  [/\blazada\b/, 'Lazada'],
  [/\bshopee\b/, 'Shopee'],
  [/\boutlook\b|\blive\.com\b|\bhotmail\b/, 'Outlook'],
  [/\byahoo\b/, 'Yahoo'],
  [/\bproton\b/, 'Proton'],
  [/\bresend\b/, 'Resend'],
  [/\bsendgrid\b/, 'SendGrid'],
  [/\bpostmark\b/, 'Postmark'],
  [/\bmailgun\b/, 'Mailgun'],
];

function inferPlatform(name: string, url: string): string {
  const emailDomain = name.includes('@') ? name.split('@')[1] || '' : '';
  const combined = `${name} ${url} ${emailDomain}`.toLowerCase().trim();
  if (!combined) return '';

  for (const [pattern, label] of KNOWN_PLATFORMS) {
    if (pattern.test(combined)) return label;
  }

  const trimmedUrl = url.trim() || (emailDomain ? `https://${emailDomain}` : '');
  if (trimmedUrl) {
    try {
      const candidate = /^https?:\/\//i.test(trimmedUrl) ? trimmedUrl : `https://${trimmedUrl}`;
      const host = new URL(candidate).hostname
        .toLowerCase()
        .replace(/^(www|app|console|api|auth|accounts|mail|portal|dashboard)\./, '');
      const core = host.split('.')[0] || '';
      if (core) {
        return core
          .replace(/[-_]+/g, ' ')
          .replace(/\b\w/g, (c) => c.toUpperCase())
          .slice(0, 60);
      }
    } catch {
      // Fall back to name
    }
  }

  const cleanedName = name.trim().replace(/\s+/g, ' ');
  return cleanedName ? cleanedName.slice(0, 60) : 'Web Platform';
}

const ELFABRIX_REPO_SLUG = 'Elmer279/ElFabriX-OpenClaw';
const ELFABRIX_REPO_URL = `https://github.com/${ELFABRIX_REPO_SLUG}`;
const ELFABRIX_PROJECT_ID = firebaseConfig.projectId;
const ELFABRIX_SUPABASE_REF = 'dfvepzojahgpgcrrxvlj';
const ELFABRIX_SUPABASE_URL = `https://${ELFABRIX_SUPABASE_REF}.supabase.co`;
const ELFABRIX_SHEET_ID = '15NXKc87QVE-kXrPnx4UX-jlU-xU7n_YNOUGLgM6yUSg';
const ELFABRIX_SHEET_URL = `https://docs.google.com/spreadsheets/d/${ELFABRIX_SHEET_ID}/edit`;

const ELFABRIX_PRESET_ACCOUNTS: Array<{
  name: string;
  url: string;
  username: string;
  accountType: string;
  platform: string;
  platformName: string;
}> = [
  {
    name: 'ElFabriX-OpenClaw GitHub Repository',
    url: ELFABRIX_REPO_URL,
    username: ELFABRIX_REPO_SLUG,
    accountType: 'Code & DevOps',
    platform: 'GitHub',
    platformName: 'ElFabriX-OpenClaw Repository',
  },
  {
    name: 'ElFabriX Firebase Firestore & Auth',
    url: `https://console.firebase.google.com/project/${ELFABRIX_PROJECT_ID}`,
    username: ELFABRIX_PROJECT_ID,
    accountType: 'Database & Backend',
    platform: 'Firebase',
    platformName: 'ElFabriX Firestore & Auth',
  },
  {
    name: 'ElFabriX Google Cloud OAuth & APIs',
    url: `https://console.cloud.google.com/apis/credentials?project=${ELFABRIX_PROJECT_ID}`,
    username: firebaseConfig.oAuthClientId,
    accountType: 'Cloud Infrastructure',
    platform: 'Google Cloud',
    platformName: 'ElFabriX OAuth & APIs',
  },
  {
    name: 'ElFabriX Supabase Project',
    url: `https://supabase.com/dashboard/project/${ELFABRIX_SUPABASE_REF}`,
    username: `${ELFABRIX_SUPABASE_REF}.supabase.co`,
    accountType: 'Database & Backend',
    platform: 'Supabase',
    platformName: 'ElFabriX Supabase Project',
  },
  {
    name: 'Environment OpenClaw - LLM (Google Sheet)',
    url: ELFABRIX_SHEET_URL,
    username: 'Environment OpenClaw - LLM',
    accountType: 'Productivity & Cloud',
    platform: 'Google Sheets',
    platformName: 'Environment OpenClaw - LLM',
  },
];

const ELFABRIX_DEFAULT_REFERENCE_ROWS: Array<{ label: string; value: string }> = [
  { label: 'GitHub Repository', value: `${ELFABRIX_REPO_SLUG} (main · public)` },
  { label: 'Repository Description', value: 'Agent Automation' },
  { label: 'Google Cloud / Firebase Project', value: ELFABRIX_PROJECT_ID },
  { label: 'Auth Domain', value: firebaseConfig.authDomain },
  { label: 'Storage Bucket', value: firebaseConfig.storageBucket },
  { label: 'Messaging Sender ID', value: firebaseConfig.messagingSenderId },
  { label: 'Firebase App ID', value: firebaseConfig.appId },
  { label: 'Google OAuth Client ID', value: firebaseConfig.oAuthClientId },
  {
    label: 'Supabase Project URL',
    value: `${ELFABRIX_SUPABASE_URL} (tables: environment_openclaw_llm, operator_profile)`,
  },
  {
    label: 'Google Sheet Source',
    value: `Environment OpenClaw - LLM · ${ELFABRIX_SHEET_ID} (tabs: LLM, ElFabriX Operator Profile & Government IDs, Account)`,
  },
  {
    label: 'Remote Sync Endpoint',
    value: 'https://elfabrixopenclaw.site/api/api-integrations',
  },
  { label: 'Local State Store', value: 'data/elfabrix-openclaw-state.json' },
  {
    label: 'Private Secrets (env only)',
    value:
      'GEMINI_API_KEY, SUPABASE_SECRET_KEY, GITHUB_TOKEN, HOSTINGER_API_TOKEN, OPENCLAW_GATEWAY_TOKEN (never stored in code)',
  },
];

function safeHttpHref(url: string): string | null {
  const trimmed = url.trim();
  if (!trimmed) return null;
  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

function formatReadableError(err: unknown, fallback: string): string {
  if (!(err instanceof Error)) return fallback;
  try {
    const parsed = JSON.parse(err.message) as { error?: string };
    if (parsed?.error) {
      if (parsed.error.toLowerCase().includes('quota')) {
        return 'Database quota exceeded. Daily limits reset at midnight Pacific.';
      }
      if (parsed.error.toLowerCase().includes('permission')) {
        return 'Access denied. Please make sure you are signed in with a verified Google account.';
      }
      return parsed.error;
    }
  } catch {
    // Plain error message
  }
  return err.message || fallback;
}

async function checkAccountUrlStatus(
  name: string,
  url: string
): Promise<PersonalAccountStatus> {
  try {
    const res = await fetch('/api/personal-accounts/check-url', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, url }),
    });
    if (!res.ok) return 'Not Connected';
    const data = (await res.json()) as { status?: PersonalAccountStatus };
    return data.status === 'Connected' ? 'Connected' : 'Not Connected';
  } catch {
    return 'Not Connected';
  }
}

export function PersonalAccountsPanel() {

  const [accounts, setAccounts] = useState<PersonalAccountRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savingPresets, setSavingPresets] = useState(false);
  const [verifyingId, setVerifyingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const [platformName, setPlatformName] = useState('');
  const [url, setUrl] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [sheetConfig, setSheetConfig] = useState<AccountsSheetConfig>({
    title: 'Environment OpenClaw - LLM',
    tabName: 'Account',
    spreadsheetUrl:
      'https://docs.google.com/spreadsheets/d/15NXKc87QVE-kXrPnx4UX-jlU-xU7n_YNOUGLgM6yUSg/edit',
    sheetSynced: false,
    autoSyncSheet: true,
  });
  const [fetchingSheet, setFetchingSheet] = useState(false);
  const [showSheetSource, setShowSheetSource] = useState(false);
  const [sheetUrlDraft, setSheetUrlDraft] = useState('');
  const [sheetTabDraft, setSheetTabDraft] = useState('');
  const [secretStatuses, setSecretStatuses] = useState<
    Array<{ no?: number; key: string; label: string; configured: boolean; connected?: boolean }>
  >([]);
  const [syncingSecrets, setSyncingSecrets] = useState(false);
  const [referenceRows, setReferenceRows] = useState<Array<{ label: string; value: string }>>(
    ELFABRIX_DEFAULT_REFERENCE_ROWS
  );
  const [repoSynced, setRepoSynced] = useState(false);
  const [syncingRefConfig, setSyncingRefConfig] = useState(false);

  const loadSecretStatuses = useCallback(async () => {
    setSyncingSecrets(true);
    try {
      const res = await fetch('/api/secrets/status');
      if (!res.ok) return;
      const data = (await res.json()) as {
        secrets?: Array<{
          no?: number;
          key: string;
          label: string;
          configured: boolean;
          connected?: boolean;
        }>;
      };
      if (Array.isArray(data.secrets)) {
        setSecretStatuses(data.secrets);
      }
    } catch {
      // Keep existing statuses on transient error
    } finally {
      setSyncingSecrets(false);
    }
  }, []);

  const loadReferenceConfig = useCallback(async (forceRefresh = false) => {
    setSyncingRefConfig(true);
    try {
      const res = await fetch(`/api/reference-config${forceRefresh ? '?refresh=1' : ''}`);
      if (!res.ok) return;
      const data = (await res.json()) as {
        rows?: Array<{ label: string; value: string }>;
        repoSynced?: boolean;
      };
      if (Array.isArray(data.rows) && data.rows.length > 0) {
        setReferenceRows(data.rows);
      }
      setRepoSynced(Boolean(data.repoSynced));
    } catch {
      // Keep local defaults on transient failure
    } finally {
      setSyncingRefConfig(false);
    }
  }, []);

  useEffect(() => {
    void loadSecretStatuses();
    void loadReferenceConfig(false);
  }, [loadSecretStatuses, loadReferenceConfig]);

  const autoPlatform = useMemo(
    () => inferPlatform(platformName || username, url),
    [platformName, username, url]
  );
  const autoAccountType = useMemo(() => inferAccountType(autoPlatform, url), [autoPlatform, url]);

  const missingPresetCount = useMemo(() => {
    const existingNames = new Set(accounts.map((a) => a.name.trim().toLowerCase()));
    const existingUrls = new Set(accounts.map((a) => a.url.trim().toLowerCase()).filter(Boolean));
    return ELFABRIX_PRESET_ACCOUNTS.filter(
      (p) =>
        !existingNames.has(p.name.trim().toLowerCase()) &&
        !existingUrls.has(p.url.trim().toLowerCase())
    ).length;
  }, [accounts]);

  const loadAccounts = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/personal-accounts');
      if (!res.ok) throw new Error('Could not load saved accounts.');
      const data = (await res.json()) as {
        accounts?: PersonalAccountRecord[];
        sheetConfig?: AccountsSheetConfig;
      };
      setAccounts(Array.isArray(data.accounts) ? data.accounts : []);
      if (data.sheetConfig) {
        setSheetConfig(data.sheetConfig);
        setSheetUrlDraft((prev) => prev || data.sheetConfig?.spreadsheetUrl || '');
        setSheetTabDraft((prev) => prev || data.sheetConfig?.tabName || '');
      }
      if (data.sheetConfig?.autoSyncSheet !== false) {
        setFetchingSheet(true);
        fetch('/api/personal-accounts/fetch-sheet', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            spreadsheetUrl: data.sheetConfig?.spreadsheetUrl,
            tabName: data.sheetConfig?.tabName,
            title: data.sheetConfig?.title,
          }),
        })
          .then((syncRes) => (syncRes.ok ? syncRes.json() : null))
          .then((syncData) => {
            if (!syncData) return;
            if (Array.isArray(syncData.accounts)) {
              setAccounts(syncData.accounts);
            }
            if (syncData.sheetConfig) {
              setSheetConfig(syncData.sheetConfig);
              setSheetUrlDraft(syncData.sheetConfig.spreadsheetUrl);
              setSheetTabDraft(syncData.sheetConfig.tabName);
            }
          })
          .catch(() => {})
          .finally(() => setFetchingSheet(false));
      }
    } catch (err) {
      setError(formatReadableError(err, 'Could not load saved accounts.'));
    } finally {
      setLoading(false);
    }
  }, []);

  const handleFetchSheet = async () => {
    setFetchingSheet(true);
    setError(null);
    setSavedNotice(null);
    try {
      const res = await fetch('/api/personal-accounts/fetch-sheet', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          spreadsheetUrl: sheetUrlDraft.trim() || sheetConfig.spreadsheetUrl,
          tabName: sheetTabDraft.trim() || sheetConfig.tabName,
          title: sheetConfig.title,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        accounts?: PersonalAccountRecord[];
        sheetConfig?: AccountsSheetConfig;
        message?: string;
        error?: string;
      };
      if (data.sheetConfig) {
        setSheetConfig(data.sheetConfig);
        setSheetUrlDraft(data.sheetConfig.spreadsheetUrl);
        setSheetTabDraft(data.sheetConfig.tabName);
      }
      if (!res.ok) {
        setError(data.error || 'Could not fetch Account tab from Google Sheet.');
        return;
      }
      if (Array.isArray(data.accounts)) {
        setAccounts(data.accounts);
      }
      setSavedNotice(data.message || 'Synchronized Account tab from Google Sheet.');
    } catch (err) {
      setError(formatReadableError(err, 'Network error while fetching Google Sheet.'));
    } finally {
      setFetchingSheet(false);
    }
  };

  useEffect(() => {
    void loadAccounts();
  }, [loadAccounts]);

  const handleSaveElFabriXPresets = async () => {
    if (savingPresets) return;
    const existingNames = new Set(accounts.map((a) => a.name.trim().toLowerCase()));
    const existingUrls = new Set(accounts.map((a) => a.url.trim().toLowerCase()).filter(Boolean));
    const toCreate = ELFABRIX_PRESET_ACCOUNTS.filter(
      (p) =>
        !existingNames.has(p.name.trim().toLowerCase()) &&
        !existingUrls.has(p.url.trim().toLowerCase())
    );
    if (toCreate.length === 0) {
      setSavedNotice('All ElFabriX-OpenClaw reference entries are already saved.');
      return;
    }
    setSavingPresets(true);
    setError(null);
    setSavedNotice(null);
    try {
      const created: PersonalAccountRecord[] = [];
      for (const preset of toCreate) {
        const res = await fetch('/api/personal-accounts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: preset.name,
            url: preset.url,
            username: preset.username,
            accountType: preset.accountType,
            platform: preset.platform,
            platformName: preset.platformName,
          }),
        });
        if (!res.ok) throw new Error(`Could not save ${preset.name}.`);
        const record = (await res.json()) as PersonalAccountRecord;
        created.push(record);
      }
      setAccounts((prev) => [...created.reverse(), ...prev]);
      setSavedNotice(
        `Added ${created.length} ElFabriX-OpenClaw reference entr${created.length === 1 ? 'y' : 'ies'} (secrets excluded).`
      );
    } catch (err) {
      setError(formatReadableError(err, 'Could not save ElFabriX-OpenClaw reference entries.'));
    } finally {
      setSavingPresets(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedPlatformName = platformName.trim();
    const trimmedUsername = username.trim();
    const trimmedUrl = url.trim();
    if ((!trimmedPlatformName && !trimmedUsername && !trimmedUrl) || saving) return;

    if (trimmedUrl && !safeHttpHref(trimmedUrl)) {
      setError('Please enter a valid http(s) Link.');
      return;
    }

    const generatedPlatform =
      inferPlatform(trimmedPlatformName || trimmedUsername, trimmedUrl) || 'Web Platform';

    setSaving(true);
    setError(null);
    setSavedNotice(null);

    try {
      const res = await fetch('/api/personal-accounts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: trimmedPlatformName || generatedPlatform,
          platform: generatedPlatform,
          platformName: trimmedPlatformName,
          url: trimmedUrl,
          username: trimmedUsername,
          password,
          accountType: autoAccountType,
        }),
      });
      if (!res.ok) {
        const errData = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(errData.error || 'Could not save account.');
      }
      const record = (await res.json()) as PersonalAccountRecord;
      setAccounts((prev) => [record, ...prev]);
      setSavedNotice(
        `Saved "${record.platformName || record.platform || record.name}" — Status: ${record.status}.`
      );
      setPlatformName('');
      setUsername('');
      setPassword('');
      setUrl('');
    } catch (err) {
      setError(formatReadableError(err, 'Could not save account.'));
    } finally {
      setSaving(false);
    }
  };

  const handleVerifyAccount = async (acc: PersonalAccountRecord) => {
    setVerifyingId(acc.id);
    setError(null);
    try {
      const res = await fetch(`/api/personal-accounts/${encodeURIComponent(acc.id)}/verify`, {
        method: 'POST',
      });
      if (!res.ok) throw new Error('Could not verify account status.');
      const updated = (await res.json()) as PersonalAccountRecord;
      setAccounts((prev) =>
        prev.map((row) => (row.id === acc.id ? { ...row, status: updated.status } : row))
      );
    } catch (err) {
      setError(formatReadableError(err, 'Could not update verification status.'));
    } finally {
      setVerifyingId(null);
    }
  };

  const handleDelete = async (id: string) => {
    const previous = accounts;
    setAccounts((prev) => prev.filter((item) => item.id !== id));
    setError(null);
    try {
      const res = await fetch(`/api/personal-accounts/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      if (!res.ok) {
        setAccounts(previous);
        setError('Could not remove account.');
      }
    } catch (err) {
      setAccounts(previous);
      setError(formatReadableError(err, 'Could not remove account.'));
    }
  };

  return (
    <div className="space-y-5">
    <section className="panel-surface rounded-2xl p-6 space-y-5">
      <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-white">Account</h2>
          <p className="text-[11.5px] text-slate-400 mt-0.5">
            Synchronized from Google Sheet{' '}
            <span className="text-slate-200 font-medium">&ldquo;{sheetConfig.title}&rdquo;</span>{' '}
            (<span className="font-mono text-sky-300">{sheetConfig.tabName}</span>) —{' '}
            <span className="font-mono text-slate-300">id | platform | name_or_description | username | password | link | status</span>.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <span className="text-xs font-mono text-slate-400 tabular-nums mr-1">
            {accounts.length} saved
          </span>
          <button
            type="button"
            disabled={fetchingSheet}
            onClick={() => void handleFetchSheet()}
            className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 hover:bg-emerald-500/30 disabled:opacity-50 inline-flex items-center gap-1.5 transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${fetchingSheet ? 'animate-spin' : ''}`} />
            {fetchingSheet ? 'Fetching…' : 'Fetch & Sync'}
          </button>
          <button
            type="button"
            onClick={() => setShowSheetSource((prev) => !prev)}
            className="px-2.5 py-1.5 rounded-lg text-xs font-medium bg-[#07122a] border border-white/15 text-slate-300 hover:text-white hover:border-white/25 inline-flex items-center gap-1.5 transition-colors"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            Source
          </button>
        </div>
      </div>

      {/* Google Sheet Sync Status Strip */}
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl bg-[#061229]/90 border border-white/10 px-3.5 py-2.5 text-[11px]">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <FileSpreadsheet className="w-4 h-4 text-emerald-300 shrink-0" />
            <span className="font-semibold text-white truncate">
              {sheetConfig.title} · {sheetConfig.tabName}
            </span>
          </div>
          <span
            className={`px-2 py-0.5 rounded border text-[10px] font-medium whitespace-nowrap ${
              sheetConfig.sheetSynced
                ? 'bg-emerald-500/15 border-emerald-400/35 text-emerald-200'
                : 'bg-amber-500/15 border-amber-400/35 text-amber-200'
            }`}
          >
            {sheetConfig.sheetSynced
              ? `Sheet Synced${sheetConfig.lastSheetSyncedAt ? ` · ${sheetConfig.lastSheetSyncedAt}` : ''}`
              : 'Not Synced Yet'}
          </span>
        </div>

        {showSheetSource && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-xl bg-[#07122a]/85 border border-white/10 p-3.5">
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-medium text-slate-300 mb-1">
                Google Sheet URL
              </label>
              <input
                type="url"
                value={sheetUrlDraft}
                onChange={(e) => setSheetUrlDraft(e.target.value)}
                placeholder="https://docs.google.com/spreadsheets/d/..."
                className="w-full px-3 py-1.5 rounded-lg bg-[#050e21] border border-white/15 text-xs font-mono text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-medium text-slate-300 mb-1">
                Worksheet Tab Name
              </label>
              <input
                type="text"
                value={sheetTabDraft}
                onChange={(e) => setSheetTabDraft(e.target.value)}
                placeholder="Account"
                className="w-full px-3 py-1.5 rounded-lg bg-[#050e21] border border-white/15 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
              />
            </div>
          </div>
        )}

        {!savedNotice && !error && sheetConfig.lastSheetSyncMessage && (
          <p className="text-[11px] text-slate-400 px-1">{sheetConfig.lastSheetSyncMessage}</p>
        )}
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

      <form onSubmit={handleSave} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-end">
        <div className="lg:col-span-3">
          <div className="flex items-center justify-between gap-1.5 mb-1">
            <label className="block text-xs font-medium text-slate-300">Platform</label>
            <span className="inline-flex items-center gap-1 text-[10px] font-medium text-sky-300">
              <Sparkles className="w-2.5 h-2.5" />
              Auto
            </span>
          </div>
          <input
            type="text"
            readOnly
            value={autoPlatform}
            placeholder="Auto-detected"
            className="w-full px-3 py-2 rounded-lg bg-[#050c1d] border border-sky-400/25 text-xs text-sky-200 placeholder:text-slate-500 focus:outline-none cursor-default"
          />
        </div>

        <div className="lg:col-span-5">
          <label className="block text-xs font-medium text-slate-300 mb-1">Name or description</label>
          <input
            type="text"
            maxLength={120}
            autoComplete="off"
            value={platformName}
            onChange={(e) => setPlatformName(e.target.value)}
            placeholder="Page, group, account name, or description"
            className="w-full px-3 py-2 rounded-lg bg-[#07122a] border border-white/15 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
          />
        </div>

        <div className="lg:col-span-4">
          <label className="block text-xs font-medium text-slate-300 mb-1">Link</label>
          <input
            type="text"
            maxLength={300}
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://github.com/username"
            className="w-full px-3 py-2 rounded-lg bg-[#07122a] border border-white/15 text-xs font-mono text-white placeholder:font-sans placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
          />
        </div>

        <div className="lg:col-span-5">
          <label className="block text-xs font-medium text-slate-300 mb-1">Username</label>
          <input
            type="text"
            maxLength={120}
            autoComplete="off"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="Username or email"
            className="w-full px-3 py-2 rounded-lg bg-[#07122a] border border-white/15 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
          />
        </div>

        <div className="lg:col-span-4">
          <label className="block text-xs font-medium text-slate-300 mb-1">Password</label>
          <input
            type="password"
            maxLength={256}
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Optional (stored hashed only)"
            className="w-full px-3 py-2 rounded-lg bg-[#07122a] border border-white/15 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
          />
        </div>

        <div className="lg:col-span-3 flex flex-col gap-1 justify-end">
          <span className="inline-flex items-center justify-end gap-1 text-[10px] font-medium text-emerald-300">
            <ShieldCheck className="w-2.5 h-2.5" />
            Auto-verified
          </span>
          <button
            type="submit"
            disabled={saving || (!platformName.trim() && !username.trim() && !url.trim())}
            className="w-full px-4 py-2 rounded-lg text-xs font-semibold bg-gradient-to-r from-blue-600 to-sky-500 text-white hover:brightness-110 disabled:opacity-50 inline-flex items-center justify-center gap-1.5"
          >
            {saving ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Plus className="w-3.5 h-3.5" />
            )}
            <span>{saving ? 'Verifying…' : 'Add'}</span>
          </button>
        </div>
      </form>

      <div className="overflow-x-auto rounded-xl border border-white/[0.08] bg-[#061229]/70">
        <table className="w-full text-left border-collapse min-w-[920px]">
          <thead>
            <tr className="border-b border-white/[0.08] bg-[#071633] text-[11px] font-semibold tracking-wider text-slate-300 text-center">
              <th className="py-2.5 px-3.5 w-14 text-center">id</th>
              <th className="py-2.5 px-3.5 text-center">platform</th>
              <th className="py-2.5 px-3.5 text-center">name_or_description</th>
              <th className="py-2.5 px-3.5 text-center">username</th>
              <th className="py-2.5 px-3.5 w-32 text-center">password</th>
              <th className="py-2.5 px-3.5 text-center">link</th>
              <th className="py-2.5 px-3.5 text-center w-52">status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/[0.06] text-xs">
            {loading ? (
              <tr>
                <td colSpan={7} className="py-6 px-4 text-center text-slate-400">
                  <span className="inline-flex items-center gap-2">
                    <Loader2 className="w-4 h-4 animate-spin text-sky-300" />
                    Loading saved accounts…
                  </span>
                </td>
              </tr>
            ) : accounts.length === 0 ? (
              <tr>
                <td colSpan={7} className="py-6 px-4 text-center text-slate-400">
                  No accounts added yet. Enter a <span className="text-slate-200 font-medium">name_or_description</span>, <span className="text-slate-200 font-medium">username</span>, or <span className="text-slate-200 font-medium">link</span> above and click <span className="text-sky-300 font-semibold">Add</span>.
                </td>
              </tr>
            ) : (
              accounts.map((acc, index) => {
                const href = safeHttpHref(acc.url);
                const isConnected = acc.status === 'Connected';
                const platformLabel = acc.platform || inferPlatform(acc.name, acc.url) || acc.name;
                const displayPlatformName =
                  acc.platformName || (acc.name && acc.name !== platformLabel ? acc.name : '');
                return (
                  <tr key={acc.id} className="hover:bg-white/[0.025] transition-colors">
                    <td className="py-3 px-3.5 font-mono text-slate-400 tabular-nums">
                      {acc.rowNo ?? index + 1}
                    </td>
                    <td className="py-3 px-3.5 font-semibold text-white whitespace-nowrap">
                      {platformLabel}
                    </td>
                    <td
                      className="py-3 px-3.5 text-slate-100 max-w-[240px] truncate"
                      title={displayPlatformName || ''}
                    >
                      {displayPlatformName || <span className="text-slate-500">—</span>}
                    </td>
                    <td className="py-3 px-3.5 text-slate-200 max-w-[200px] truncate" title={acc.username || ''}>
                      {acc.username || <span className="text-slate-500">—</span>}
                    </td>
                    <td className="py-3 px-3.5 whitespace-nowrap">
                      {acc.hasPassword ? (
                        <span
                          className="inline-flex items-center gap-1.5 font-mono text-[11px] text-slate-300"
                          title="Password set (masked — never stored or shown in plaintext)"
                        >
                          <Lock className="w-3 h-3 text-emerald-300 shrink-0" />
                          <span>••••••••</span>
                        </span>
                      ) : (
                        <span className="text-slate-500">—</span>
                      )}
                    </td>
                    <td className="py-3 px-3.5 max-w-[250px]">
                      {href ? (
                        <a
                          href={href}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 font-mono text-[11px] text-sky-300 hover:text-sky-200 max-w-full"
                          title={acc.url}
                        >
                          <Link2 className="w-3 h-3 shrink-0 opacity-80" />
                          <span className="truncate">{acc.url}</span>
                          <ExternalLink className="w-3 h-3 shrink-0 opacity-70" />
                        </a>
                      ) : (
                        <span className="text-slate-500">—</span>
                      )}
                    </td>
                    <td className="py-3 px-3.5">
                      <div className="flex items-center justify-end gap-1.5">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md border text-[10.5px] font-semibold whitespace-nowrap ${
                            isConnected
                              ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-300'
                              : 'bg-white/[0.06] border-white/15 text-slate-300'
                          }`}
                        >
                          {verifyingId === acc.id ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : isConnected ? (
                            <CheckCircle2 className="w-3 h-3" />
                          ) : (
                            <XCircle className="w-3 h-3 text-slate-400" />
                          )}
                          {verifyingId === acc.id ? 'Checking…' : acc.status}
                        </span>
                        <button
                          type="button"
                          disabled={verifyingId === acc.id}
                          onClick={() => void handleVerifyAccount(acc)}
                          title="Re-verify connection"
                          aria-label={`Re-verify ${platformLabel}`}
                          className="p-1.5 rounded-md text-slate-400 hover:text-sky-300 hover:bg-sky-500/15 disabled:opacity-50"
                        >
                          <RefreshCw className={`w-3.5 h-3.5 ${verifyingId === acc.id ? 'animate-spin' : ''}`} />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDelete(acc.id)}
                          aria-label={`Remove ${platformLabel}`}
                          className="p-1.5 rounded-md text-slate-400 hover:text-rose-300 hover:bg-rose-500/15"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </section>

    <section className="panel-surface rounded-2xl p-6 space-y-4">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-white">ElFabriX-OpenClaw Reference Configuration</h2>
          <p className="text-[11.5px] text-slate-400 mt-0.5">
            Synchronized with{' '}
            <a
              href={ELFABRIX_REPO_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="font-mono text-sky-300 hover:text-sky-200 underline decoration-sky-400/30 underline-offset-2"
            >
              {ELFABRIX_REPO_SLUG}
            </a>{' '}
            ({ELFABRIX_PROJECT_ID}). Private secrets stay in server environment variables only.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={syncingRefConfig}
            onClick={() => void loadReferenceConfig(true)}
            className="px-3 py-2 rounded-lg text-xs font-semibold bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 hover:bg-emerald-500/30 disabled:opacity-50 inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncingRefConfig ? 'animate-spin' : ''}`} />
            <span>{syncingRefConfig ? 'Syncing…' : repoSynced ? 'Re-sync Repo' : 'Sync Repo'}</span>
          </button>
          <button
            type="button"
            disabled={savingPresets || missingPresetCount === 0}
            onClick={() => void handleSaveElFabriXPresets()}
            className="px-4 py-2 rounded-lg text-xs font-semibold bg-[#0e1f44] border border-sky-400/35 text-sky-200 hover:bg-sky-500/15 disabled:opacity-50 inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            {savingPresets && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            <span>
              {missingPresetCount === 0
                ? `All ${ELFABRIX_PRESET_ACCOUNTS.length} Entries Saved`
                : savingPresets
                  ? 'Saving…'
                  : `Save ${missingPresetCount} ElFabriX Entr${missingPresetCount === 1 ? 'y' : 'ies'}`}
            </span>
          </button>
        </div>
      </div>

      <dl className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {referenceRows.map((row) => (
          <div
            key={row.label}
            className="rounded-xl bg-[#07122a]/80 border border-white/[0.08] px-3.5 py-2.5 min-w-0"
          >
            <dt className="text-[10.5px] font-medium text-slate-400">{row.label}</dt>
            <dd className="text-xs font-mono text-slate-100 break-all mt-0.5">{row.value}</dd>
          </div>
        ))}
      </dl>
    </section>

    <section className="panel-surface rounded-2xl p-6 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-white">Server Environment Secrets Status</h2>
          <p className="text-[11.5px] text-slate-400 mt-0.5">
            Synchronized live with <span className="text-slate-200 font-medium">API Integrations</span> ({secretStatuses.filter((s) => s.configured).length}/{secretStatuses.length} configured). Private values stay on the server only.
          </p>
        </div>
        <button
          type="button"
          disabled={syncingSecrets}
          onClick={() => void loadSecretStatuses()}
          className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 hover:bg-emerald-500/30 disabled:opacity-50 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${syncingSecrets ? 'animate-spin' : ''}`} />
          <span>{syncingSecrets ? 'Syncing…' : 'Refresh'}</span>
        </button>
      </div>
      {secretStatuses.length === 0 ? (
        <div className="rounded-xl bg-[#07122a]/60 border border-dashed border-white/10 px-4 py-6 text-center text-xs text-slate-400">
          No keys in <span className="text-slate-200 font-medium">API Integrations</span> yet. Add keys or sync your Google Sheet there to populate this list.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {secretStatuses.map((item) => (
            <div
              key={`${item.no ?? ''}-${item.key}`}
              className="rounded-xl bg-[#07122a]/80 border border-white/[0.08] px-3.5 py-2.5 flex items-center justify-between gap-3"
            >
              <div className="min-w-0 flex items-center gap-2">
                {typeof item.no === 'number' && (
                  <span className="px-1.5 py-0.5 rounded bg-white/[0.06] border border-white/10 font-mono text-[10px] text-slate-400 tabular-nums shrink-0">
                    #{item.no}
                  </span>
                )}
                <div className="min-w-0">
                  <p className="text-xs font-medium text-slate-200 truncate">{item.label}</p>
                  <p className="text-[10.5px] font-mono text-amber-200/90 truncate">{item.key}</p>
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10.5px] font-semibold shrink-0 ${
                    item.configured
                      ? 'bg-emerald-500/15 border-emerald-400/35 text-emerald-300'
                      : 'bg-white/[0.05] border-white/15 text-slate-400'
                  }`}
                >
                  {item.configured ? 'Configured' : 'Not Set'}
                </span>
                {item.connected && (
                  <span className="inline-flex items-center px-2 py-0.5 rounded-md border text-[10.5px] font-semibold bg-sky-500/15 border-sky-400/35 text-sky-200 shrink-0">
                    Connected
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
    </div>
  );
}
