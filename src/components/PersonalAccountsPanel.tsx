import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  Eye,
  EyeOff,
  Link2,
  Loader2,
  Lock,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trash2,
  User as UserIcon,
  X,
  XCircle,
} from 'lucide-react';
import type { PersonalAccountRecord, PersonalAccountStatus } from '../types';
import {
  createConnectedAccount,
  deleteConnectedAccount,
  listConnectedAccounts,
  updateConnectedAccountStatus,
} from '../services/firebaseDb';
import { auth, googleSignIn } from '../services/googleAuth';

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
  const combined = `${name} ${url}`.toLowerCase().trim();
  if (!combined) return '';

  for (const [pattern, label] of KNOWN_PLATFORMS) {
    if (pattern.test(combined)) return label;
  }

  const trimmedUrl = url.trim();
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

const DATASPHERE_PROJECT_ID = 'gen-lang-client-0675008110';

const DATASPHERE_PRESET_ACCOUNTS: Array<{
  name: string;
  url: string;
  username: string;
  accountType: string;
  platform: string;
}> = [
  {
    name: 'Statistics for Dashboard',
    url: `https://console.cloud.google.com/home/dashboard?project=${DATASPHERE_PROJECT_ID}`,
    username: 'datasphere-core-engine@gen-lang-client-0675008110.iam.gserviceaccount.com',
    accountType: 'Cloud Infrastructure',
    platform: 'Google Cloud',
  },
  {
    name: 'Google Docs Report Generator',
    url: `https://console.cloud.google.com/iam-admin/serviceaccounts?project=${DATASPHERE_PROJECT_ID}`,
    username: 'report-generator@gen-lang-client-0675008110.iam.gserviceaccount.com',
    accountType: 'Cloud Infrastructure',
    platform: 'Google Cloud',
  },
  {
    name: 'Google Sheets & Drive OAuth',
    url: `https://console.cloud.google.com/apis/credentials?project=${DATASPHERE_PROJECT_ID}`,
    username: '695917606941-6ujh60ml9ptml30k5sr2g27sa4djii8j.apps.googleusercontent.com',
    accountType: 'Productivity & Cloud',
    platform: 'Google Cloud',
  },
  {
    name: 'DataSphere Firebase Firestore & Auth',
    url: `https://console.firebase.google.com/project/${DATASPHERE_PROJECT_ID}`,
    username: 'gen-lang-client-0675008110 / ai-studio-tcsdalsdataspher-57a40909-6033-4625-bb6d-ed1c3de468bd (us-west1)',
    accountType: 'Database & Backend',
    platform: 'Firebase',
  },
];

const DATASPHERE_REFERENCE_ROWS: Array<{ label: string; value: string }> = [
  { label: 'Google Cloud Project', value: DATASPHERE_PROJECT_ID },
  { label: 'Region', value: 'Oregon (us-west1)' },
  { label: 'Database ID', value: 'ai-studio-tcsdalsdataspher-57a40909-6033-4625-bb6d-ed1c3de468bd' },
  { label: 'App Support Email', value: 'maharlikangguro@gmail.com' },
  { label: 'Auth Domain', value: 'gen-lang-client-0675008110.firebaseapp.com' },
  { label: 'Storage Bucket', value: 'gen-lang-client-0675008110.firebasestorage.app' },
  { label: 'Messaging Sender ID', value: '695917606941' },
  { label: 'Firebase App ID', value: '1:695917606941:web:61a7d3ee845f4c544d6ef4' },
  {
    label: 'Dashboard Engine Service Account',
    value: 'datasphere-core-engine@gen-lang-client-0675008110.iam.gserviceaccount.com',
  },
  {
    label: 'Google Docs Service Account',
    value: 'report-generator@gen-lang-client-0675008110.iam.gserviceaccount.com',
  },
  {
    label: 'Sheets & Drive OAuth Client ID',
    value: '695917606941-6ujh60ml9ptml30k5sr2g27sa4djii8j.apps.googleusercontent.com',
  },
  {
    label: 'Private Secrets (env only)',
    value: 'GOOGLE_DRIVE_SHEETS_CLIENT_SECRET & MY_SECRET_KEY (never stored in code)',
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
  const [user, setUser] = useState<User | null>(() => auth.currentUser);
  const [authReady, setAuthReady] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);

  const [accounts, setAccounts] = useState<PersonalAccountRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savingPresets, setSavingPresets] = useState(false);
  const [verifyingId, setVerifyingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [url, setUrl] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [secretStatuses, setSecretStatuses] = useState<
    Array<{ key: string; label: string; configured: boolean }>
  >([]);

  useEffect(() => {
    fetch('/api/secrets/status')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (Array.isArray(data?.secrets)) {
          setSecretStatuses(data.secrets);
        }
      })
      .catch(() => {});
  }, []);

  const autoAccountType = useMemo(() => inferAccountType(name, url), [name, url]);
  const autoPlatform = useMemo(() => inferPlatform(name, url), [name, url]);

  const missingPresetCount = useMemo(() => {
    const existingNames = new Set(accounts.map((a) => a.name.trim().toLowerCase()));
    return DATASPHERE_PRESET_ACCOUNTS.filter(
      (p) => !existingNames.has(p.name.trim().toLowerCase())
    ).length;
  }, [accounts]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  const loadAccounts = useCallback(async (uid: string) => {
    setLoading(true);
    setError(null);
    try {
      const records = await listConnectedAccounts(uid);
      setAccounts(records);
    } catch (err) {
      setError(formatReadableError(err, 'Could not load saved accounts from the database.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!authReady) return;
    if (!user?.uid) {
      setAccounts([]);
      setLoading(false);
      return;
    }
    void loadAccounts(user.uid);
  }, [authReady, user?.uid, loadAccounts]);

  const handleSignIn = async () => {
    setAuthBusy(true);
    setError(null);
    try {
      await googleSignIn();
    } catch (err) {
      setError(formatReadableError(err, 'Google sign-in was cancelled or failed.'));
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSaveDataSpherePresets = async () => {
    if (!user?.uid || savingPresets) return;
    const existingNames = new Set(accounts.map((a) => a.name.trim().toLowerCase()));
    const toCreate = DATASPHERE_PRESET_ACCOUNTS.filter(
      (p) => !existingNames.has(p.name.trim().toLowerCase())
    );
    if (toCreate.length === 0) {
      setSavedNotice('All DataSphere reference entries are already saved.');
      return;
    }
    setSavingPresets(true);
    setError(null);
    setSavedNotice(null);
    try {
      const created: PersonalAccountRecord[] = [];
      for (const preset of toCreate) {
        const record = await createConnectedAccount(user.uid, {
          name: preset.name,
          url: preset.url,
          username: preset.username,
          password: '',
          accountType: preset.accountType,
          platform: preset.platform,
          status: 'Connected',
        });
        created.push(record);
      }
      setAccounts((prev) => [...created.reverse(), ...prev]);
      setSavedNotice(
        `Added ${created.length} DataSphere reference entr${created.length === 1 ? 'y' : 'ies'} to your database (secrets excluded).`
      );
    } catch (err) {
      setError(formatReadableError(err, 'Could not save DataSphere reference entries.'));
    } finally {
      setSavingPresets(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user?.uid) {
      setError('Sign in with Google above to save accounts to the database.');
      return;
    }
    if (!name.trim() || saving) return;

    const trimmedUrl = url.trim();
    if (trimmedUrl && !safeHttpHref(trimmedUrl)) {
      setError('Please enter a valid http(s) URL/Link.');
      return;
    }

    setSaving(true);
    setError(null);
    setSavedNotice(null);

    try {
      const verifiedStatus = await checkAccountUrlStatus(name.trim(), trimmedUrl);
      const record = await createConnectedAccount(user.uid, {
        name: name.trim(),
        url: trimmedUrl,
        username: username.trim(),
        password,
        accountType: autoAccountType,
        platform: autoPlatform,
        status: verifiedStatus,
      });
      setAccounts((prev) => [record, ...prev]);
      setSavedNotice(
        `Saved "${record.name}" (${record.platform ? `${record.platform} · ` : ''}${record.accountType})${record.hasPassword ? ' with hashed password' : ''} — Status: ${record.status}.`
      );
      setName('');
      setUrl('');
      setUsername('');
      setPassword('');
      setShowPassword(false);
    } catch (err) {
      setError(formatReadableError(err, 'Could not save account to the database.'));
    } finally {
      setSaving(false);
    }
  };

  const handleVerifyAccount = async (acc: PersonalAccountRecord) => {
    if (!user?.uid) return;
    setVerifyingId(acc.id);
    setError(null);
    try {
      const nextStatus = await checkAccountUrlStatus(acc.name, acc.url);
      await updateConnectedAccountStatus(user.uid, acc.id, nextStatus);
      setAccounts((prev) =>
        prev.map((row) => (row.id === acc.id ? { ...row, status: nextStatus } : row))
      );
    } catch (err) {
      setError(formatReadableError(err, 'Could not update verification status.'));
    } finally {
      setVerifyingId(null);
    }
  };

  const handleDelete = async (id: string) => {
    if (!user?.uid) return;
    const previous = accounts;
    setAccounts((prev) => prev.filter((item) => item.id !== id));
    setError(null);
    try {
      await deleteConnectedAccount(user.uid, id);
    } catch (err) {
      setAccounts(previous);
      setError(formatReadableError(err, 'Could not remove account from the database.'));
    }
  };

  return (
    <div className="space-y-5">
    <section className="panel-surface rounded-2xl p-6 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-white">Account</h2>
          <p className="text-[11.5px] text-slate-400 mt-0.5">
            Track linked accounts, optional usernames, and optional passwords (stored as salted PBKDF2-SHA256 hashes, never in plain text).
          </p>
        </div>
        <span className="text-xs font-mono text-slate-400 tabular-nums shrink-0">
          {accounts.length} saved
        </span>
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

      {authReady && !user ? (
        <div className="rounded-xl border border-sky-400/25 bg-[#07122a]/80 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold text-white">Sign in to access saved accounts</p>
            <p className="text-[11.5px] text-slate-400 mt-0.5">
              Connected Account records are isolated per signed-in user in the database.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void handleSignIn()}
            disabled={authBusy}
            className="px-4 py-2 rounded-lg text-xs font-semibold bg-gradient-to-r from-blue-600 to-sky-500 text-white hover:brightness-110 disabled:opacity-50 whitespace-nowrap"
          >
            {authBusy ? 'Connecting…' : 'Sign in with Google'}
          </button>
        </div>
      ) : (
        <>
          <form onSubmit={handleSave} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Name of Account
                </label>
                <input
                  type="text"
                  required
                  maxLength={100}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. GitHub, Stripe, ElFabriX Database"
                  className="w-full px-3 py-2 rounded-lg bg-[#07122a] border border-white/15 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  URL/Link (Optional)
                </label>
                <input
                  type="text"
                  maxLength={300}
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  placeholder="https://github.com/username"
                  className="w-full px-3 py-2 rounded-lg bg-[#07122a] border border-white/15 text-sm font-mono text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Username (Optional)
                </label>
                <input
                  type="text"
                  maxLength={120}
                  autoComplete="off"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Account username or identifier"
                  className="w-full px-3 py-2 rounded-lg bg-[#07122a] border border-white/15 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
                />
              </div>

              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label className="block text-xs font-medium text-slate-300">
                    Password (Optional)
                  </label>
                  <span className="inline-flex items-center gap-1 text-[10px] font-medium text-emerald-300">
                    <Lock className="w-3 h-3" />
                    Hashed on save
                  </span>
                </div>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    maxLength={200}
                    autoComplete="new-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Optional password (stored as hash only)"
                    className="w-full pl-3 pr-9 py-2 rounded-lg bg-[#07122a] border border-white/15 text-sm font-mono text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label className="block text-xs font-medium text-slate-300">
                    Platform
                  </label>
                  <span className="inline-flex items-center gap-1 text-[10px] font-medium text-sky-300">
                    <Sparkles className="w-3 h-3" />
                    Auto-generated
                  </span>
                </div>
                <input
                  type="text"
                  readOnly
                  value={autoPlatform}
                  placeholder="Automatically generated from name or URL"
                  className="w-full px-3 py-2 rounded-lg bg-[#050c1d] border border-sky-400/25 text-sm text-sky-200 placeholder:text-slate-500 focus:outline-none cursor-default"
                />
              </div>

              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label className="block text-xs font-medium text-slate-300">
                    Type of Account
                  </label>
                  <span className="inline-flex items-center gap-1 text-[10px] font-medium text-sky-300">
                    <Sparkles className="w-3 h-3" />
                    Auto-generated
                  </span>
                </div>
                <input
                  type="text"
                  readOnly
                  value={name.trim() || url.trim() ? autoAccountType : ''}
                  placeholder="Automatically generated from name or URL"
                  className="w-full px-3 py-2 rounded-lg bg-[#050c1d] border border-sky-400/25 text-sm text-sky-200 placeholder:text-slate-500 focus:outline-none cursor-default"
                />
              </div>

              <div className="sm:col-span-2">
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label className="block text-xs font-medium text-slate-300">
                    Status
                  </label>
                  <span className="inline-flex items-center gap-1 text-[10px] font-medium text-emerald-300">
                    <ShieldCheck className="w-3 h-3" />
                    Auto-verified
                  </span>
                </div>
                <div className="w-full px-3 py-2 rounded-lg bg-[#050c1d] border border-white/10 text-sm text-slate-300 flex items-center gap-2">
                  {saving ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-sky-300 shrink-0" />
                      <span className="text-sky-200">Verifying &amp; saving…</span>
                    </>
                  ) : (
                    <span className="text-slate-400">
                      {url.trim() ? 'Will verify URL on Save' : 'Auto-checked on Save'}
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="flex justify-end pt-3 border-t border-white/[0.08]">
              <button
                type="submit"
                disabled={saving || !name.trim()}
                className="px-5 py-2 rounded-lg text-xs font-semibold bg-gradient-to-r from-blue-600 to-sky-500 text-white hover:brightness-110 disabled:opacity-50 inline-flex items-center gap-1.5"
              >
                {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{saving ? 'Verifying & Saving…' : 'Save'}</span>
              </button>
            </div>
          </form>

          {/* Saved Accounts List */}
          <div className="pt-4 border-t border-white/[0.08] space-y-2.5">
            {loading ? (
              <div className="py-5 text-center text-xs text-slate-400 flex items-center justify-center gap-2">
                <Loader2 className="w-4 h-4 animate-spin text-sky-300" />
                Loading saved accounts…
              </div>
            ) : accounts.length === 0 ? (
              <p className="py-4 text-center text-xs text-slate-400">
                No accounts saved yet. Add an account above and click <span className="text-sky-300 font-semibold">Save</span>.
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {accounts.map((acc) => {
                  const href = safeHttpHref(acc.url);
                  const isConnected = acc.status === 'Connected';
                  return (
                    <div
                      key={acc.id}
                      className="rounded-xl bg-[#07122a]/80 border border-white/[0.08] p-3.5 flex items-start justify-between gap-3"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-sm font-semibold text-white truncate">{acc.name}</p>
                          {(acc.platform || inferPlatform(acc.name, acc.url)) && (
                            <span className="px-2 py-0.5 rounded bg-indigo-500/15 border border-indigo-400/30 text-[10px] font-medium text-indigo-200">
                              {acc.platform || inferPlatform(acc.name, acc.url)}
                            </span>
                          )}
                          <span className="px-2 py-0.5 rounded bg-sky-500/15 border border-sky-400/25 text-[10px] font-medium text-sky-300">
                            {acc.accountType}
                          </span>
                        </div>
                        {acc.username && (
                          <p className="flex items-center gap-1 text-[11px] text-slate-300 truncate max-w-full">
                            <UserIcon className="w-3 h-3 shrink-0 text-slate-400" />
                            <span className="truncate">{acc.username}</span>
                          </p>
                        )}
                        {acc.hasPassword && (
                          <p className="flex items-center gap-1 text-[10.5px] text-emerald-300/90">
                            <Lock className="w-3 h-3 shrink-0" />
                            <span>Password saved (hashed)</span>
                          </p>
                        )}
                        {href ? (
                          <a
                            href={href}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-[11px] font-mono text-slate-400 hover:text-sky-300 truncate max-w-full"
                          >
                            <Link2 className="w-3 h-3 shrink-0" />
                            <span className="truncate">{acc.url}</span>
                            <ExternalLink className="w-3 h-3 shrink-0 opacity-70" />
                          </a>
                        ) : (
                          <p className="text-[11px] text-slate-500">No URL provided</p>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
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
                          aria-label={`Re-verify ${acc.name}`}
                          className="p-1.5 rounded-md text-slate-400 hover:text-sky-300 hover:bg-sky-500/15 disabled:opacity-50"
                        >
                          <RefreshCw className={`w-3.5 h-3.5 ${verifyingId === acc.id ? 'animate-spin' : ''}`} />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDelete(acc.id)}
                          aria-label={`Remove ${acc.name}`}
                          className="p-1.5 rounded-md text-slate-400 hover:text-rose-300 hover:bg-rose-500/15"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </>
      )}
    </section>

    <section className="panel-surface rounded-2xl p-6 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-white">DataSphere Reference Configuration</h2>
          <p className="text-[11.5px] text-slate-400 mt-0.5">
            Non-secret project identifiers for <span className="font-mono text-sky-300">{DATASPHERE_PROJECT_ID}</span>. Private secrets stay in server environment variables only.
          </p>
        </div>
        {user && (
          <button
            type="button"
            disabled={savingPresets || missingPresetCount === 0}
            onClick={() => void handleSaveDataSpherePresets()}
            className="px-4 py-2 rounded-lg text-xs font-semibold bg-[#0e1f44] border border-sky-400/35 text-sky-200 hover:bg-sky-500/15 disabled:opacity-50 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            {savingPresets && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            <span>
              {missingPresetCount === 0
                ? 'All 4 Entries Saved'
                : savingPresets
                  ? 'Saving…'
                  : `Save ${missingPresetCount} DataSphere Entr${missingPresetCount === 1 ? 'y' : 'ies'}`}
            </span>
          </button>
        )}
      </div>

      <dl className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {DATASPHERE_REFERENCE_ROWS.map((row) => (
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
      <div>
        <h2 className="text-sm font-semibold text-white">Server Environment Secrets Status</h2>
        <p className="text-[11.5px] text-slate-400 mt-0.5">
          Private secrets must be set in your server environment / Secrets panel (never stored in Firebase documents or client code).
        </p>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
        {secretStatuses.map((item) => (
          <div
            key={item.key}
            className="rounded-xl bg-[#07122a]/80 border border-white/[0.08] px-3.5 py-2.5 flex items-center justify-between gap-3"
          >
            <div className="min-w-0">
              <p className="text-xs font-medium text-slate-200 truncate">{item.label}</p>
              <p className="text-[10.5px] font-mono text-slate-400 truncate">{item.key}</p>
            </div>
            <span
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10.5px] font-semibold shrink-0 ${
                item.configured
                  ? 'bg-emerald-500/15 border-emerald-400/35 text-emerald-300'
                  : 'bg-white/[0.05] border-white/15 text-slate-400'
              }`}
            >
              {item.configured ? 'Configured' : 'Not Set'}
            </span>
          </div>
        ))}
      </div>
    </section>
    </div>
  );
}
