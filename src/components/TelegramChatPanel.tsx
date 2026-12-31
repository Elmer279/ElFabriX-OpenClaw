import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  Loader2,
  RefreshCw,
  Send,
  Settings2,
  Sparkles,
} from 'lucide-react';

interface TelegramChatItem {
  id: string;
  direction: 'inbound' | 'outbound' | 'system';
  role?: 'user' | 'assistant' | 'system';
  sender: string;
  text: string;
  timestamp: string;
  status?: string;
}

interface TelegramMessagesPayload {
  configured: boolean;
  botConfigured: boolean;
  chatConfigured: boolean;
  geminiConfigured?: boolean;
  autoReplyEnabled?: boolean;
  botReachable: boolean;
  botUsername: string;
  botDescription?: string;
  chatIdSource: 'env' | 'pairing' | 'none';
  notice?: string;
  messages: TelegramChatItem[];
}

interface TelegramChatPanelProps {
  operatorName?: string;
  onToast?: (message: string) => void;
  onOpenTelegramSetup?: () => void;
}

function formatMessageTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat('en-PH', {
    timeZone: 'Asia/Manila',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(date);
}

export function TelegramChatPanel({
  operatorName = 'Sir Elmer',
  onToast,
  onOpenTelegramSetup,
}: TelegramChatPanelProps) {
  const [data, setData] = useState<TelegramMessagesPayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [togglingAutoReply, setTogglingAutoReply] = useState(false);
  const [input, setInput] = useState('');
  const [error, setError] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  const loadMessages = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const res = await fetch('/api/laptop-manager/telegram/messages');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const payload = (await res.json()) as TelegramMessagesPayload;
      setData(payload);
      if (!silent) setError(null);
    } catch (err) {
      if (!silent) {
        setError(err instanceof Error ? err.message : 'Could not load Telegram chat.');
      }
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadMessages();
    const timer = window.setInterval(() => {
      void loadMessages(true);
    }, 8000);
    return () => window.clearInterval(timer);
  }, [loadMessages]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [data?.messages?.length]);

  const handleToggleAutoReply = async () => {
    const next = !(data?.autoReplyEnabled ?? true);
    setTogglingAutoReply(true);
    try {
      const res = await fetch('/api/laptop-manager/telegram/auto-reply', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enabled: next }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const payload = (await res.json()) as { autoReplyEnabled: boolean };
      setData((prev) =>
        prev ? { ...prev, autoReplyEnabled: payload.autoReplyEnabled } : prev
      );
      onToast?.(
        payload.autoReplyEnabled
          ? 'The Master auto-reply enabled.'
          : 'The Master auto-reply paused.'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update auto-reply setting.');
    } finally {
      setTogglingAutoReply(false);
    }
  };

  const handleSend = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const message = input.trim();
    if (!message || sending) return;
    setSending(true);
    setError(null);
    try {
      const res = await fetch('/api/laptop-manager/telegram/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: `Internal Chat (${operatorName})`,
          message,
          autoReply: true,
        }),
      });
      const payload = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        message?: string;
        reply?: string | null;
      };
      if (!res.ok || !payload.ok) {
        throw new Error(payload.error || `HTTP ${res.status}`);
      }
      setInput('');
      onToast?.(
        payload.reply
          ? 'Answered by The Master (ElFabriX AI) & sent to Telegram.'
          : 'Message sent to Telegram.'
      );
      await loadMessages();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send Telegram message.');
      await loadMessages();
    } finally {
      setSending(false);
    }
  };

  const botUsername = data?.botUsername || '@Master_ElFabriX_bot';
  const botDescription =
    data?.botDescription ||
    'I\'m the ElFabriX- The Master. I help with research, analysis, and creative work. When you ask me anything, just say "help" for tools and "read" for files.';
  const cleanHandle = botUsername.replace(/^@/, '');
  const messages = data?.messages ?? [];

  return (
    <div className="flex-1 min-h-0 flex flex-col bg-[#050c1d]">
      {/* Subbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 sm:px-6 py-2.5 border-b border-white/[0.06] bg-[#071128]/70 shrink-0">
        <div className="flex flex-wrap items-center gap-2.5 min-w-0">
          <div className="w-7 h-7 rounded-full bg-sky-500/20 border border-sky-400/40 flex items-center justify-center text-sky-300 shrink-0">
            <Send className="w-3.5 h-3.5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-white truncate">Telegram Chat</span>
              <span className="font-mono text-[10.5px] text-sky-300 truncate">{botUsername}</span>
            </div>
            <p className="text-[10.5px] text-slate-400">
              {data?.configured
                ? data.botReachable
                  ? 'Live two-way Bot API connected'
                  : 'Server bot configured'
                : 'Needs TELEGRAM_BOT_TOKEN & chat pairing'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={togglingAutoReply}
            onClick={() => void handleToggleAutoReply()}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-medium border transition-colors disabled:opacity-50 ${
              data?.autoReplyEnabled !== false
                ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-200 hover:bg-emerald-500/25'
                : 'bg-white/[0.04] border-white/15 text-slate-300 hover:border-white/25'
            }`}
          >
            <Sparkles className="w-3 h-3" />
            <span>
              The Master: {data?.autoReplyEnabled !== false ? 'Auto-Reply ON' : 'Paused'}
            </span>
          </button>
          <a
            href={`https://t.me/${encodeURIComponent(cleanHandle)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-medium bg-white/[0.05] border border-white/10 text-slate-200 hover:border-sky-400/40 hover:text-white"
          >
            <ExternalLink className="w-3 h-3" />
            <span>Open Bot</span>
          </a>
          {onOpenTelegramSetup && (
            <button
              type="button"
              onClick={onOpenTelegramSetup}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-medium bg-white/[0.05] border border-white/10 text-slate-200 hover:border-sky-400/40 hover:text-white"
            >
              <Settings2 className="w-3 h-3" />
              <span>Telegram Setup</span>
            </button>
          )}
          <button
            type="button"
            disabled={loading}
            onClick={() => void loadMessages()}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-medium bg-sky-500/15 border border-sky-400/35 text-sky-200 hover:bg-sky-500/25 disabled:opacity-50"
          >
            <RefreshCw className={`w-3 h-3 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Bot Description Banner */}
      <div className="px-4 sm:px-6 py-2 border-b border-white/[0.05] bg-[#060f23]/80 shrink-0">
        <p className="max-w-3xl mx-auto text-[11px] text-slate-300/90 leading-relaxed">
          {botDescription}
        </p>
      </div>

      {/* Status notice */}
      {data?.notice && !data.botReachable && (
        <div className="px-4 sm:px-6 pt-3 shrink-0">
          <div className="max-w-3xl mx-auto rounded-xl bg-amber-500/10 border border-amber-400/30 px-3.5 py-2.5 text-xs text-amber-100 flex items-start justify-between gap-3">
            <div className="flex items-start gap-2 min-w-0">
              <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
              <div className="min-w-0 space-y-1">
                <p className="font-medium text-amber-200">Telegram Live Connection Pending</p>
                <p className="text-[11px] text-amber-100/85 leading-relaxed">{data.notice}</p>
                {!data.botConfigured && (
                  <p className="text-[10.5px] text-amber-200/75">
                    Security tip: rotate the token via <span className="font-mono">@BotFather</span> (<span className="font-mono">/revoke</span>) if it appeared in a screenshot before saving it as <span className="font-mono">TELEGRAM_BOT_TOKEN</span>.
                    {data.chatConfigured ? ' Paired chat target is already configured.' : ''}
                  </p>
                )}
              </div>
            </div>
            {onOpenTelegramSetup && (
              <button
                type="button"
                onClick={onOpenTelegramSetup}
                className="shrink-0 px-2.5 py-1 rounded-lg text-[11px] font-medium bg-amber-500/20 border border-amber-400/35 text-amber-100 hover:bg-amber-500/30"
              >
                Open Setup
              </button>
            )}
          </div>
        </div>
      )}

      {/* Message Stream */}
      <div className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-6 py-5">
        <div className="max-w-3xl mx-auto space-y-3">
          {loading && messages.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-400 flex flex-col items-center gap-2">
              <Loader2 className="w-5 h-5 text-sky-300 animate-spin" />
              <span>Loading Telegram messages…</span>
            </div>
          ) : messages.length === 0 ? (
            <div className="rounded-2xl bg-[#081532]/70 border border-white/[0.08] p-8 text-center space-y-2">
              <Send className="w-7 h-7 text-sky-300/80 mx-auto" />
              <p className="text-sm font-semibold text-white">No Telegram messages yet</p>
              <p className="text-xs text-slate-400 max-w-md mx-auto">
                Send a message below to deliver directly through {botUsername}, or refresh to pull incoming messages sent to your paired Telegram bot.
              </p>
            </div>
          ) : (
            messages.map((item) => {
              if (item.direction === 'system') {
                return (
                  <div
                    key={item.id}
                    className="rounded-xl bg-[#081532]/70 border border-white/[0.08] px-3.5 py-2 text-[11px] text-slate-300 flex items-start justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <span className="font-semibold text-sky-300 mr-1.5">{item.sender}</span>
                      <span className="break-words">{item.text}</span>
                    </div>
                    <span className="text-[10px] font-mono text-slate-500 shrink-0">
                      {formatMessageTime(item.timestamp)}
                    </span>
                  </div>
                );
              }

              const isOutbound = item.role === 'user' || item.direction === 'outbound';
              const isMaster = item.role === 'assistant';
              return (
                <div
                  key={item.id}
                  className={`flex ${isOutbound ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[82%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed border ${
                      isOutbound
                        ? 'bg-sky-500/20 border-sky-400/35 text-white'
                        : isMaster
                          ? 'bg-[#091c3d] border-cyan-400/35 text-slate-100'
                          : 'bg-[#0b1836] border-white/10 text-slate-100'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-3 text-[10.5px] mb-1">
                      <span
                        className={`inline-flex items-center gap-1 font-semibold ${
                          isOutbound ? 'text-sky-300' : isMaster ? 'text-emerald-300' : 'text-cyan-300'
                        }`}
                      >
                        {isMaster && <Sparkles className="w-3 h-3 shrink-0" />}
                        {item.sender}
                      </span>
                      <span className="font-mono text-slate-400">
                        {formatMessageTime(item.timestamp)}
                      </span>
                    </div>
                    <p className="whitespace-pre-wrap break-words text-xs sm:text-[13px]">
                      {item.text}
                    </p>
                    {item.status && (
                      <div className="mt-1 flex items-center justify-end gap-1 text-[10px] text-emerald-300/90">
                        <CheckCircle2 className="w-3 h-3" />
                        <span>{item.status}</span>
                      </div>
                    )}
                  </div>
                </div>
              );
            })
          )}
          <div ref={endRef} />
        </div>
      </div>

      {/* Bottom Telegram Composer */}
      <div className="border-t border-white/[0.08] bg-[#071128]/85 px-4 sm:px-6 py-3 shrink-0">
        <div className="max-w-3xl mx-auto space-y-2">
          {error && (
            <div className="rounded-lg bg-rose-500/15 border border-rose-400/35 px-3 py-1.5 text-xs text-rose-200 flex items-center justify-between gap-2">
              <span>{error}</span>
              <button
                type="button"
                onClick={() => setError(null)}
                className="text-[11px] text-rose-200 hover:text-white"
              >
                Dismiss
              </button>
            </div>
          )}
          <form onSubmit={(e) => void handleSend(e)} className="flex items-end gap-2">
            <textarea
              rows={2}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void handleSend();
                }
              }}
              placeholder={`Message ${botUsername} via Telegram (Enter to send)…`}
              className="flex-1 resize-none rounded-xl bg-[#050c1d] border border-sky-400/25 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
            />
            <button
              type="submit"
              disabled={sending || !input.trim()}
              className="h-[44px] px-4 rounded-xl text-xs font-semibold bg-gradient-to-r from-sky-600 to-cyan-500 text-white hover:brightness-110 disabled:opacity-50 inline-flex items-center gap-1.5 shrink-0"
            >
              {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              <span>Send Telegram</span>
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
