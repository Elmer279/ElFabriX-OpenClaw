import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Loader2,
  RotateCcw,
  Send,
  Sparkles,
  Trash2,
} from 'lucide-react';

interface ALSteinMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  time: string;
  source?: string;
  model?: string;
}

interface ALSteinChatPanelProps {
  operatorName?: string;
  onToast?: (message: string) => void;
}

const STORAGE_KEY = 'elfabrix-alstein-chat-v1';

const STARTER_PROMPTS = [
  'What can you help me with today?',
  'Help me plan my top 3 priorities for today.',
  'Draft a short status update message for my team.',
];

function nowTimeLabel(): string {
  return new Intl.DateTimeFormat('en-PH', {
    timeZone: 'Asia/Manila',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(new Date());
}

function loadMessages(): ALSteinMessage[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (m): m is ALSteinMessage =>
        Boolean(m) &&
        typeof m.id === 'string' &&
        (m.role === 'user' || m.role === 'assistant') &&
        typeof m.text === 'string' &&
        typeof m.time === 'string'
    );
  } catch {
    return [];
  }
}

export function ALSteinChatPanel({
  operatorName = 'Sir Elmer',
  onToast,
}: ALSteinChatPanelProps) {
  const [messages, setMessages] = useState<ALSteinMessage[]>(() => loadMessages());
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastFailedMessage, setLastFailedMessage] = useState<string | null>(null);
  const [language, setLanguage] = useState<'Taglish' | 'English' | 'Filipino'>('Taglish');
  const endRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(messages.slice(-80)));
    } catch {
      // ignore storage quota errors
    }
  }, [messages]);

  const sendMessage = async (rawText: string, isRetry = false) => {
    const text = rawText.trim();
    if (!text || sending) return;

    setError(null);
    setLastFailedMessage(null);
    setSending(true);
    if (!isRetry) setInput('');

    const priorHistory = messages.slice(-10).map((m) => ({
      role: m.role,
      text: m.text,
    }));

    if (!isRetry) {
      setMessages((prev) => [
        ...prev,
        {
          id: `user-${Date.now()}`,
          role: 'user',
          text,
          time: nowTimeLabel(),
        },
      ]);
    }

    try {
      const response = await fetch('/api/alstein/message', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: text,
          language,
          operatorName,
          history: priorHistory,
        }),
      });
      const data = (await response.json().catch(() => ({}))) as {
        ok?: boolean;
        reply?: string;
        source?: string;
        model?: string;
        error?: string;
      };
      if (!response.ok || !data.reply) {
        throw new Error(data.error || `HTTP ${response.status}`);
      }
      setMessages((prev) => [
        ...prev,
        {
          id: `alstein-${Date.now()}`,
          role: 'assistant',
          text: data.reply!,
          time: nowTimeLabel(),
          source: data.source,
          model: data.model,
        },
      ]);
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'Could not reach ALStein.';
      setError(errMsg);
      setLastFailedMessage(text);
    } finally {
      setSending(false);
      textareaRef.current?.focus();
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void sendMessage(input);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void sendMessage(input);
    }
  };

  const handleClear = () => {
    setMessages([]);
    setError(null);
    setLastFailedMessage(null);
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignore storage errors
    }
    onToast?.('ALStein conversation cleared.');
  };

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-[#050c1d]">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-3.5 border-b border-indigo-400/20 bg-[#081531]/80 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-full bg-indigo-500 text-white shadow-[0_0_16px_rgba(99,102,241,0.5)] flex items-center justify-center shrink-0">
            <Sparkles className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-bold text-white truncate">ALStein</h2>
              <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-emerald-300">
                <span className="w-2 h-2 rounded-full bg-emerald-400" />
                Ready to reply
              </span>
            </div>
            <p className="text-xs text-slate-400 truncate">
              Direct messaging with ALStein AI inside ElFabriX Command Center
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <select
            aria-label="ALStein response language"
            value={language}
            onChange={(e) => setLanguage(e.target.value as 'Taglish' | 'English' | 'Filipino')}
            className="h-8 px-2.5 rounded-lg bg-[#0b1d42] border border-white/15 text-xs text-slate-200 focus:outline-none focus:border-indigo-400"
          >
            <option value="Taglish">Taglish</option>
            <option value="English">English</option>
            <option value="Filipino">Filipino</option>
          </select>
          {messages.length > 0 && (
            <button
              type="button"
              onClick={handleClear}
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-white/[0.05] border border-white/15 text-xs font-medium text-slate-300 hover:text-white hover:bg-white/10"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Clear</span>
            </button>
          )}
        </div>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-5 space-y-4">
        {messages.length === 0 ? (
          <div className="max-w-xl mx-auto mt-8 text-center space-y-5">
            <div className="w-14 h-14 mx-auto rounded-2xl bg-indigo-500/20 border border-indigo-400/35 text-indigo-300 flex items-center justify-center">
              <Sparkles className="w-7 h-7" />
            </div>
            <div className="space-y-1.5">
              <h3 className="text-base font-semibold text-white">Message ALStein</h3>
              <p className="text-sm text-slate-400 leading-relaxed">
                Send a message to ALStein anytime for quick answers, brainstorming, drafts, or planning. Every reply comes live from your configured AI providers.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2">
              {STARTER_PROMPTS.map((starter) => (
                <button
                  key={starter}
                  type="button"
                  onClick={() => void sendMessage(starter)}
                  className="px-3.5 py-2 rounded-xl bg-[#0b1c3f] border border-indigo-400/30 text-xs text-slate-200 hover:border-indigo-300 hover:bg-indigo-500/15 transition-colors text-left"
                >
                  {starter}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="max-w-3xl mx-auto space-y-3.5">
            {messages.map((msg) => {
              const isUser = msg.role === 'user';
              return (
                <div
                  key={msg.id}
                  className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
                >
                  <div className="flex items-center gap-2 mb-1 px-1">
                    <span className="text-[11px] font-semibold text-slate-300">
                      {isUser ? operatorName : 'ALStein'}
                    </span>
                    <span className="text-[10.5px] font-mono text-slate-500">{msg.time}</span>
                  </div>
                  <div
                    className={`max-w-[85%] sm:max-w-[75%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed whitespace-pre-wrap ${
                      isUser
                        ? 'bg-indigo-500/25 border border-indigo-400/40 text-white'
                        : 'bg-[#0b1c3f] border border-white/10 text-slate-100'
                    }`}
                  >
                    {msg.text}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {sending && (
          <div className="max-w-3xl mx-auto flex items-center gap-2.5 text-xs text-indigo-300 px-1">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>ALStein is typing a reply…</span>
          </div>
        )}

        {error && (
          <div className="max-w-3xl mx-auto rounded-xl bg-rose-500/10 border border-rose-400/35 px-4 py-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs text-rose-200 min-w-0">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-300" />
              <span className="break-words">{error}</span>
            </div>
            {lastFailedMessage && (
              <button
                type="button"
                onClick={() => void sendMessage(lastFailedMessage, true)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-500/20 border border-rose-400/40 text-xs font-medium text-rose-100 hover:bg-rose-500/30 shrink-0"
              >
                <RotateCcw className="w-3 h-3" />
                Retry
              </button>
            )}
          </div>
        )}

        <div ref={endRef} />
      </div>

      {/* Composer */}
      <form
        onSubmit={handleSubmit}
        className="px-4 sm:px-6 py-3.5 border-t border-indigo-400/20 bg-[#07142e]/90 shrink-0"
      >
        <div className="max-w-3xl mx-auto flex items-end gap-2.5">
          <textarea
            ref={textareaRef}
            rows={1}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            disabled={sending}
            placeholder="Message ALStein… (Enter to send, Shift+Enter for new line)"
            className="flex-1 min-h-[44px] max-h-36 resize-none rounded-xl bg-[#050d20] border border-white/15 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-indigo-400"
          />
          <button
            type="submit"
            disabled={sending || !input.trim()}
            className="h-[44px] px-4 rounded-xl bg-indigo-500 text-white text-sm font-semibold inline-flex items-center gap-2 hover:bg-indigo-400 disabled:opacity-40 transition-colors shrink-0"
          >
            {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            <span>Send</span>
          </button>
        </div>
      </form>
    </div>
  );
}
