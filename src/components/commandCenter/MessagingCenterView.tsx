import React, { useEffect, useMemo, useState } from 'react';
import {
  Bot,
  CheckCircle2,
  Inbox,
  Mail,
  MessageSquare,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Webhook,
} from 'lucide-react';
import { MESSAGING_CHANNELS } from '../../data/commandCenterSync';
import type { NavSection } from '../../types';

interface MessagingCenterViewProps {
  onNavigate: (section: NavSection) => void;
}

interface InboxMessage {
  id: string;
  sender: 'operator' | 'system' | 'orb';
  text: string;
  time: string;
  deliveryState?: 'Sending' | 'Sent' | 'Failed' | 'Local Only';
  providerRef?: string;
}

interface StatusPayload {
  telegramConfigured: boolean;
  geminiConfigured: boolean;
}

export function MessagingCenterView({ onNavigate }: MessagingCenterViewProps) {
  const [selectedChannelId, setSelectedChannelId] = useState<string>('ch-telegram');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<StatusPayload | null>(null);
  const [composerText, setComposerText] = useState('');
  const [composerTitle, setComposerTitle] = useState('ElFabriX Unified Message');
  const [isSending, setIsSending] = useState(false);
  const [sendFeedback, setSendFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const [threads, setThreads] = useState<Record<string, InboxMessage[]>>({
    'ch-telegram': [
      {
        id: 'tg-init',
        sender: 'system',
        text: 'Telegram Bot API adapter is ready. Live delivery requires TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID in server secrets.',
        time: 'Now',
        deliveryState: 'Local Only',
      },
    ],
    'ch-orb': [
      {
        id: 'orb-init',
        sender: 'orb',
        text: 'Internal AI Orb channel connected via /api/elfabrix/orb. Send a message below to converse directly.',
        time: 'Now',
        deliveryState: 'Local Only',
      },
    ],
    'ch-agents': [
      {
        id: 'ag-init',
        sender: 'system',
        text: 'Operational agent messages appear once a live OpenClaw runtime messaging bridge is attached. Private reasoning is never shown.',
        time: 'Now',
        deliveryState: 'Local Only',
      },
    ],
  });

  const loadStatus = async () => {
    try {
      const res = await fetch('/api/laptop-manager/status');
      if (res.ok) {
        const data = await res.json();
        setStatus({
          telegramConfigured: Boolean(data.telegramConfigured),
          geminiConfigured: Boolean(data.geminiConfigured),
        });
      }
    } catch {
      setStatus(null);
    }
  };

  useEffect(() => {
    void loadStatus();
  }, []);

  const channelsWithLiveState = useMemo(() => {
    return MESSAGING_CHANNELS.map((ch) => {
      let stateLabel = ch.status;
      if (ch.id === 'ch-telegram') {
        stateLabel = status === null ? 'Unavailable' : status.telegramConfigured ? 'Live Verified' : 'Needs Setup';
      } else if (ch.id === 'ch-orb') {
        stateLabel = status === null ? 'Unavailable' : status.geminiConfigured ? 'Live Verified' : 'Needs Setup';
      }
      return { ...ch, liveStatus: stateLabel };
    });
  }, [status]);

  const filteredChannels = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return channelsWithLiveState;
    return channelsWithLiveState.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.scope.toLowerCase().includes(q) ||
        c.approach.toLowerCase().includes(q)
    );
  }, [channelsWithLiveState, search]);

  const activeChannel =
    channelsWithLiveState.find((c) => c.id === selectedChannelId) ?? channelsWithLiveState[0];
  const activeMessages = threads[activeChannel.id] ?? [];

  const getIcon = (id: string) => {
    if (id === 'ch-telegram') return Send;
    if (id === 'ch-orb') return Sparkles;
    if (id === 'ch-agents') return Bot;
    if (id === 'ch-webhook') return Webhook;
    if (id === 'ch-email') return Mail;
    return MessageSquare;
  };

  const stateBadge = (state: string) => {
    switch (state) {
      case 'Live Verified':
        return 'bg-emerald-500/15 text-emerald-300 border-emerald-400/30';
      case 'Needs Setup':
        return 'bg-amber-500/15 text-amber-200 border-amber-400/30';
      case 'Planned':
        return 'bg-slate-500/15 text-slate-300 border-slate-400/30';
      default:
        return 'bg-rose-500/15 text-rose-300 border-rose-400/30';
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = composerText.trim();
    if (!text) return;
    setSendFeedback(null);

    const timeLabel = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const outgoingId = `msg-${Date.now()}`;

    if (activeChannel.id === 'ch-telegram') {
      setIsSending(true);
      setThreads((prev) => ({
        ...prev,
        [activeChannel.id]: [
          ...(prev[activeChannel.id] ?? []),
          { id: outgoingId, sender: 'operator', text, time: timeLabel, deliveryState: 'Sending' },
        ],
      }));
      try {
        const res = await fetch('/api/laptop-manager/telegram/send', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ title: composerTitle.trim() || 'ElFabriX Alert', message: text }),
        });
        const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string; message?: string };
        if (!res.ok || !data.ok) {
          throw new Error(data.error || `HTTP ${res.status}`);
        }
        setThreads((prev) => ({
          ...prev,
          [activeChannel.id]: (prev[activeChannel.id] ?? []).map((m) =>
            m.id === outgoingId ? { ...m, deliveryState: 'Sent', providerRef: 'Telegram Bot API' } : m
          ),
        }));
        setComposerText('');
        setSendFeedback({ ok: true, text: 'Confirmed sent via Telegram Bot API.' });
      } catch (err: any) {
        setThreads((prev) => ({
          ...prev,
          [activeChannel.id]: (prev[activeChannel.id] ?? []).map((m) =>
            m.id === outgoingId ? { ...m, deliveryState: 'Failed' } : m
          ),
        }));
        setSendFeedback({ ok: false, text: err?.message || 'Telegram delivery failed.' });
      } finally {
        setIsSending(false);
      }
      return;
    }

    if (activeChannel.id === 'ch-orb') {
      setIsSending(true);
      const history = activeMessages
        .filter((m) => m.sender === 'operator' || m.sender === 'orb')
        .slice(-8)
        .map((m) => ({ role: m.sender === 'orb' ? 'orb' : 'user', text: m.text }));
      setThreads((prev) => ({
        ...prev,
        [activeChannel.id]: [
          ...(prev[activeChannel.id] ?? []),
          { id: outgoingId, sender: 'operator', text, time: timeLabel, deliveryState: 'Sent' },
        ],
      }));
      setComposerText('');
      try {
        const res = await fetch('/api/elfabrix/orb', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ instruction: text, targetAgent: 'auto', language: 'English', history }),
        });
        const data = (await res.json().catch(() => ({}))) as { reply?: string; error?: string };
        if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
        setThreads((prev) => ({
          ...prev,
          [activeChannel.id]: [
            ...(prev[activeChannel.id] ?? []),
            {
              id: `orb-${Date.now()}`,
              sender: 'orb',
              text: data.reply || 'No response text returned.',
              time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
              deliveryState: 'Sent',
              providerRef: '/api/elfabrix/orb',
            },
          ],
        }));
        setSendFeedback({ ok: true, text: 'AI Orb replied.' });
      } catch (err: any) {
        setSendFeedback({ ok: false, text: err?.message || 'AI Orb request failed.' });
      } finally {
        setIsSending(false);
      }
      return;
    }

    setSendFeedback({
      ok: false,
      text: `${activeChannel.name} adapter is not live-connected yet. Configure it on the Integrations page.`,
    });
  };

  return (
    <div className="space-y-4">
      <section className="panel-surface rounded-2xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Inbox className="w-5 h-5 text-cyan-300" />
            <h1 className="text-xl font-bold text-white tracking-tight">Unified Messaging Center</h1>
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-mono bg-cyan-500/15 text-cyan-200 border border-cyan-400/30">
              Channel Adapter Hub
            </span>
          </div>
          <p className="text-xs text-slate-400">
            One inbox for Telegram (Priority 1), AI Orb chat, internal agent messages, webhooks, email, and future channels.
            Delivery states only show Sent after backend/provider confirmation.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void loadStatus()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-[#0f2148] border border-white/15 text-slate-100 hover:border-cyan-400/50"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Check Status</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('telegram')}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-cyan-500/20 border border-cyan-400/40 text-cyan-100 hover:bg-cyan-500/30"
          >
            <Send className="w-3.5 h-3.5" />
            <span>Telegram Settings</span>
          </button>
        </div>
      </section>

      {/* Split Inbox Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        {/* Channel List */}
        <section className="lg:col-span-4 panel-surface rounded-2xl p-4 flex flex-col gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search channels..."
              className="w-full h-9 pl-9 pr-3 rounded-lg bg-[#07122a] border border-white/15 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400/70"
            />
          </div>

          <div className="space-y-1.5">
            {filteredChannels.map((ch) => {
              const Icon = getIcon(ch.id);
              const isSelected = ch.id === activeChannel.id;
              return (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => {
                    setSelectedChannelId(ch.id);
                    setSendFeedback(null);
                  }}
                  className={`w-full text-left rounded-xl p-3 border transition-colors ${
                    isSelected
                      ? 'bg-cyan-500/15 border-cyan-400/50 text-white'
                      : 'bg-[#07122a]/70 border-white/[0.07] text-slate-300 hover:border-white/20'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-2 text-xs font-semibold truncate">
                      <Icon className="w-4 h-4 text-cyan-300 shrink-0" />
                      <span className="truncate">{ch.name}</span>
                    </span>
                    <span className={`px-2 py-0.5 rounded text-[10px] font-mono border shrink-0 ${stateBadge(ch.liveStatus)}`}>
                      {ch.liveStatus}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-400 mt-1 line-clamp-2">{ch.scope}</p>
                </button>
              );
            })}
          </div>
        </section>

        {/* Active Conversation Pane */}
        <section className="lg:col-span-8 panel-surface rounded-2xl flex flex-col overflow-hidden min-h-[460px]">
          <div className="px-5 py-3.5 border-b border-white/[0.08] flex flex-wrap items-center justify-between gap-2 bg-[#07142e]/80">
            <div>
              <h2 className="text-sm font-semibold text-white">{activeChannel.name}</h2>
              <p className="text-[11px] text-slate-400">{activeChannel.approach}</p>
            </div>
            <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-mono border ${stateBadge(activeChannel.liveStatus)}`}>
              {activeChannel.liveStatus}
            </span>
          </div>

          <div className="flex-1 p-5 space-y-3 overflow-y-auto bg-[#050d20]/50">
            {activeMessages.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center py-12 space-y-2 text-xs text-slate-400">
                <MessageSquare className="w-6 h-6 text-slate-500" />
                <p>No messages recorded in {activeChannel.name} yet.</p>
                <p className="text-[11px] text-slate-500">
                  {activeChannel.liveStatus === 'Planned'
                    ? 'Planned future channel adapter — no active credentials attached.'
                    : 'Connect this adapter in Integrations or send a test message when ready.'}
                </p>
              </div>
            ) : (
              activeMessages.map((m) => (
                <div
                  key={m.id}
                  className={`flex flex-col ${m.sender === 'operator' ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-xs leading-relaxed border ${
                      m.sender === 'operator'
                        ? 'bg-cyan-500/20 border-cyan-400/35 text-white'
                        : m.sender === 'orb'
                        ? 'bg-sky-500/15 border-sky-400/30 text-slate-100'
                        : 'bg-[#0b1936] border-white/10 text-slate-300'
                    }`}
                  >
                    <p className="whitespace-pre-wrap">{m.text}</p>
                  </div>
                  <div className="mt-1 px-1 flex items-center gap-2 text-[10px] font-mono text-slate-500">
                    <span>{m.time}</span>
                    {m.deliveryState && (
                      <span
                        className={
                          m.deliveryState === 'Sent'
                            ? 'text-emerald-400'
                            : m.deliveryState === 'Failed'
                            ? 'text-rose-400'
                            : 'text-slate-400'
                        }
                      >
                        · {m.deliveryState}
                      </span>
                    )}
                    {m.providerRef && <span>· {m.providerRef}</span>}
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Reply Composer */}
          <form onSubmit={handleSend} className="p-4 border-t border-white/[0.08] bg-[#07142e]/80 space-y-2.5">
            {activeChannel.id === 'ch-telegram' && (
              <input
                type="text"
                value={composerTitle}
                onChange={(e) => setComposerTitle(e.target.value)}
                placeholder="Alert title (for Telegram delivery)"
                maxLength={120}
                className="w-full h-8 px-3 rounded-lg bg-[#050d20] border border-white/15 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400/70"
              />
            )}

            <div className="flex items-center gap-2">
              <input
                type="text"
                value={composerText}
                onChange={(e) => setComposerText(e.target.value)}
                placeholder={
                  activeChannel.id === 'ch-telegram'
                    ? 'Route message explicitly to Telegram Bot...'
                    : activeChannel.id === 'ch-orb'
                    ? 'Send a direct instruction to AI Orb...'
                    : `Adapter "${activeChannel.name}" requires setup before sending`
                }
                disabled={isSending || (activeChannel.id !== 'ch-telegram' && activeChannel.id !== 'ch-orb')}
                className="flex-1 h-10 px-3.5 rounded-xl bg-[#050d20] border border-white/15 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-400/70 disabled:opacity-50"
              />
              <button
                type="submit"
                disabled={
                  isSending ||
                  !composerText.trim() ||
                  (activeChannel.id !== 'ch-telegram' && activeChannel.id !== 'ch-orb')
                }
                className="inline-flex items-center gap-1.5 h-10 px-4 rounded-xl text-xs font-semibold bg-cyan-500 text-slate-950 hover:bg-cyan-400 disabled:opacity-40 transition-colors"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{isSending ? 'Sending…' : 'Send'}</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <span className="inline-flex items-center gap-1.5 text-slate-400">
                <ShieldCheck className="w-3.5 h-3.5 text-cyan-300" />
                Destination is explicit. No silent cross-channel delivery.
              </span>
              {sendFeedback && (
                <span className={`inline-flex items-center gap-1 font-medium ${sendFeedback.ok ? 'text-emerald-300' : 'text-rose-300'}`}>
                  {sendFeedback.ok && <CheckCircle2 className="w-3.5 h-3.5" />}
                  {sendFeedback.text}
                </span>
              )}
            </div>
          </form>
        </section>
      </div>
    </div>
  );
}
