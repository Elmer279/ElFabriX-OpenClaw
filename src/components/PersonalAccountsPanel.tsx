import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  Link2,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import type { PersonalAccountRecord } from '../types';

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
    return 'Google Workspace';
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
  if (/\b(supabase|firebase|mongodb|planetscale|neon\.tech|redis|pinecone|turso)\b/.test(raw)) {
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

export function PersonalAccountsPanel() {
  const [accounts, setAccounts] = useState<PersonalAccountRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [verifyingId, setVerifyingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [url, setUrl] = useState('');

  const autoAccountType = useMemo(() => inferAccountType(name, url), [name, url]);

  const loadAccounts = useCallback(async () => {
    try {
      const res = await fetch('/api/personal-accounts');
      if (!res.ok) return;
      const data = (await res.json()) as { accounts?: PersonalAccountRecord[] };
      if (Array.isArray(data.accounts)) {
        setAccounts(data.accounts);
      }
    } catch {
      // Keep UI responsive
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAccounts();
  }, [loadAccounts]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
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
      const res = await fetch('/api/personal-accounts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          url: trimmedUrl,
          accountType: autoAccountType,
        }),
      });
      const data = (await res.json()) as PersonalAccountRecord & { error?: string };
      if (!res.ok || !data.id) {
        setError(data.error || 'Could not save account.');
        return;
      }
      setAccounts((prev) => [data, ...prev]);
      setSavedNotice(`Saved "${data.name}" (${data.accountType}) — Status: ${data.status}.`);
      setName('');
      setUrl('');
    } catch {
      setError('Could not reach the database service.');
    } finally {
      setSaving(false);
    }
  };

  const handleVerifyAccount = async (id: string) => {
    setVerifyingId(id);
    setError(null);
    try {
      const res = await fetch(`/api/personal-accounts/${id}/verify`, {
        method: 'POST',
      });
      const data = (await res.json()) as PersonalAccountRecord & { error?: string };
      if (!res.ok || !data.id) {
        setError(data.error || 'Could not verify account.');
        return;
      }
      setAccounts((prev) => prev.map((row) => (row.id === id ? data : row)));
    } catch {
      setError('Could not reach the verification service.');
    } finally {
      setVerifyingId(null);
    }
  };

  const handleDelete = async (id: string) => {
    const previous = accounts;
    setAccounts((prev) => prev.filter((item) => item.id !== id));
    try {
      const res = await fetch(`/api/personal-accounts/${id}`, { method: 'DELETE' });
      if (!res.ok) {
        setAccounts(previous);
      }
    } catch {
      setAccounts(previous);
    }
  };

  return (
    <section className="panel-surface rounded-2xl p-6 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-white">Account</h2>
          <p className="text-[11.5px] text-slate-400 mt-0.5">
            Track linked accounts and URLs. Type of Account is automatically generated from the name and link.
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

      <form onSubmit={handleSave} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">
              Name of Account
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. GitHub, Stripe, Hostinger"
              className="w-full px-3 py-2 rounded-lg bg-[#07122a] border border-white/15 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">
              URL/Link
            </label>
            <input
              type="text"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://github.com/username"
              className="w-full px-3 py-2 rounded-lg bg-[#07122a] border border-white/15 text-sm font-mono text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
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

          <div>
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
                  <span className="text-sky-200">Verifying connection…</span>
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
                      <span className="px-2 py-0.5 rounded bg-sky-500/15 border border-sky-400/25 text-[10px] font-medium text-sky-300">
                        {acc.accountType}
                      </span>
                    </div>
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
                      onClick={() => void handleVerifyAccount(acc.id)}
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
    </section>
  );
}
