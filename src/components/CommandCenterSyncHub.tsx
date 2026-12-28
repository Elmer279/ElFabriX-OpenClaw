import React, { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  CheckCircle2,
  Loader2,
  MessageSquare,
  Send,
  ShieldCheck,
  Wrench,
} from 'lucide-react';
import {
  COMMAND_CENTER_AREAS,
  DIAGNOSTIC_RECOVERY_STEPS,
  MESSAGING_CHANNELS,
  RBAC_ROLES,
  TRUTHFULNESS_RULES,
  type TruthStatus,
} from '../data/commandCenterSync';
import type { NavSection } from '../types';

export interface CommandCenterLiveStatus {
  telegramConfigured: boolean;
  geminiConfigured: boolean;
  allowlistCount: number;
  pendingApprovals: number;
  repairsCount: number;
  logsCount: number;
  activeSchedules: number;
}

interface CommandCenterSyncHubProps {
  isDark: boolean;
  liveStatus: CommandCenterLiveStatus | null;
  onNavigate: (section: NavSection) => void;
}

type HubTab = 'architecture' | 'messaging' | 'diagnostics' | 'governance';

function statusBadgeStyle(status: TruthStatus, isDark: boolean): string {
  if (status === 'Live Verified') {
    return isDark
      ? 'bg-emerald-500/15 text-emerald-300 border-emerald-400/35'
      : 'bg-emerald-50 text-emerald-700 border-emerald-300';
  }
  if (status === 'Needs Setup') {
    return isDark
      ? 'bg-amber-500/15 text-amber-300 border-amber-400/35'
      : 'bg-amber-50 text-amber-800 border-amber-300';
  }
  if (status === 'Unavailable') {
    return isDark
      ? 'bg-rose-500/15 text-rose-300 border-rose-400/35'
      : 'bg-rose-50 text-rose-700 border-rose-300';
  }
  if (status === 'Demo Data') {
    return isDark
      ? 'bg-cyan-500/15 text-cyan-300 border-cyan-400/35'
      : 'bg-cyan-50 text-cyan-800 border-cyan-300';
  }
  return isDark
    ? 'bg-slate-500/15 text-slate-300 border-slate-500/35'
    : 'bg-slate-100 text-slate-600 border-slate-300';
}

export function CommandCenterSyncHub({
  isDark,
  liveStatus,
  onNavigate,
}: CommandCenterSyncHubProps) {
  const [tab, setTab] = useState<HubTab>('architecture');
  const [catFilter, setCatFilter] = useState<string>('All');

  // Unified Messaging Center composer state
  const [channelTarget, setChannelTarget] = useState<'telegram' | 'orb'>('telegram');
  const [msgText, setMsgText] = useState('');
  const [sending, setSending] = useState(false);
  const [sendFeedback, setSendFeedback] = useState<{
    kind: 'ok' | 'err';
    text: string;
  } | null>(null);

  const cardClass = isDark
    ? 'bg-[#141E33] border border-slate-700/60 text-[#E5E7EB]'
    : 'bg-white border border-slate-200 text-[#0F172A] shadow-xs';
  const subClass = isDark
    ? 'bg-[#0B1220] border border-slate-700/50'
    : 'bg-slate-50 border border-slate-200';
  const muted = isDark ? 'text-slate-400' : 'text-slate-600';

  const resolvedAreas = useMemo(() => {
    return COMMAND_CENTER_AREAS.map((area) => {
      let status: TruthStatus = area.defaultStatus;
      if (area.id === 'cc-orb') {
        status = liveStatus?.geminiConfigured ? 'Live Verified' : 'Needs Setup';
      } else if (area.id === 'cc-telegram') {
        status = liveStatus?.telegramConfigured ? 'Live Verified' : 'Needs Setup';
      } else if (area.id === 'cc-messaging') {
        status =
          liveStatus?.geminiConfigured && liveStatus?.telegramConfigured
            ? 'Live Verified'
            : 'Needs Setup';
      }
      return { ...area, status };
    });
  }, [liveStatus]);

  const filteredAreas = useMemo(() => {
    if (catFilter === 'All') return resolvedAreas;
    return resolvedAreas.filter((a) => a.category === catFilter);
  }, [resolvedAreas, catFilter]);

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = msgText.trim();
    if (!text || sending) return;
    setSendFeedback(null);

    if (channelTarget === 'orb') {
      onNavigate('elfabrix');
      setSendFeedback({
        kind: 'ok',
        text: 'Use the AI Orb composer above to send voice or text instructions.',
      });
      return;
    }

    setSending(true);
    try {
      const res = await fetch('/api/laptop-manager/telegram/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: 'ElFabriX Unified Messaging',
          message: text,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setSendFeedback({
          kind: 'err',
          text:
            data.error ||
            'Telegram delivery failed. Verify TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID in Settings → Secrets.',
        });
        return;
      }
      setMsgText('');
      setSendFeedback({
        kind: 'ok',
        text: 'Message confirmed delivered by Telegram Bot API.',
      });
    } catch {
      setSendFeedback({
        kind: 'err',
        text: 'Could not reach the backend Telegram bridge.',
      });
    } finally {
      setSending(false);
    }
  };

  const tabs: Array<{ id: HubTab; label: string }> = [
    { id: 'architecture', label: '13-Area System Map' },
    { id: 'messaging', label: 'Unified Messaging & Telegram' },
    { id: 'diagnostics', label: 'Diagnostics & Fix (8-Step)' },
    { id: 'governance', label: 'RBAC & Truthfulness' },
  ];

  return (
    <section className={`rounded-2xl p-5 space-y-4 ${cardClass}`}>
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-slate-700/40 pb-3">
        <div>
          <h2 className="text-sm font-semibold flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#22D3EE]" />
            Synchronized ElFabriX Architecture &amp; Operations Hub
          </h2>
          <p className={`text-xs mt-0.5 ${muted}`}>
            Aligned to the ElFabriX Command Center master specification — verified sources only, zero fabricated statuses.
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {tabs.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                tab === item.id
                  ? 'bg-[#22D3EE] border-[#22D3EE] text-[#0B1220] font-semibold'
                  : isDark
                  ? 'border-slate-700 text-slate-300 hover:bg-white/[0.06]'
                  : 'border-slate-300 text-slate-700 hover:bg-slate-100'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {tab === 'architecture' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {['All', 'Core', 'Monitoring', 'Messaging', 'Operations', 'Governance'].map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCatFilter(cat)}
                className={`px-2.5 py-1 rounded-md text-[11px] font-medium border ${
                  catFilter === cat
                    ? 'bg-cyan-500/20 border-cyan-400/50 text-cyan-300'
                    : isDark
                    ? 'border-slate-700 text-slate-400 hover:text-white'
                    : 'border-slate-300 text-slate-600'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
            {filteredAreas.map((area) => (
              <article
                key={area.id}
                className={`rounded-xl p-3.5 flex flex-col justify-between gap-2.5 text-xs ${subClass}`}
              >
                <div className="space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-semibold truncate">
                        <span className={`font-mono text-[10.5px] mr-1.5 ${muted}`}>
                          {String(area.order).padStart(2, '0')}
                        </span>
                        {area.name}
                      </p>
                      <p className={`text-[10.5px] ${muted}`}>
                        {area.category} · {area.linkedOffice}
                      </p>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded border text-[10px] font-medium shrink-0 ${statusBadgeStyle(
                        area.status,
                        isDark
                      )}`}
                    >
                      {area.status}
                    </span>
                  </div>
                  <p className={`leading-relaxed ${muted}`}>{area.purpose}</p>
                  <p className="font-mono text-[10.5px] text-[#22D3EE]/90 truncate">
                    Source: {area.sourceLabel}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate(area.targetSection)}
                  className="text-left text-[11px] font-semibold text-[#22D3EE] hover:underline inline-flex items-center gap-1"
                >
                  Open {area.name}
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
              </article>
            ))}
          </div>
        </div>
      )}

      {tab === 'messaging' && (
        <div className="space-y-4 text-xs">
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
            {MESSAGING_CHANNELS.map((ch) => {
              const live =
                ch.id === 'ch-telegram'
                  ? liveStatus?.telegramConfigured
                    ? 'Live Verified'
                    : 'Needs Setup'
                  : ch.id === 'ch-orb'
                  ? liveStatus?.geminiConfigured
                    ? 'Live Verified'
                    : 'Needs Setup'
                  : ch.status;
              return (
                <div key={ch.id} className={`rounded-xl p-3.5 space-y-1.5 ${subClass}`}>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-semibold">{ch.name}</p>
                      <p className={`text-[10.5px] ${muted}`}>{ch.priority}</p>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded border text-[10px] font-medium shrink-0 ${statusBadgeStyle(
                        live,
                        isDark
                      )}`}
                    >
                      {live}
                    </span>
                  </div>
                  <p className={muted}>{ch.scope}</p>
                  <p className="text-[11px] opacity-85">{ch.approach}</p>
                  {ch.envRequirement && (
                    <p className="font-mono text-[10px] text-amber-300">
                      Secrets: {ch.envRequirement}
                    </p>
                  )}
                </div>
              );
            })}
          </div>

          <form onSubmit={handleSendMessage} className={`rounded-xl p-4 space-y-3 ${subClass}`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-semibold flex items-center gap-1.5">
                <MessageSquare className="w-4 h-4 text-[#22D3EE]" />
                Unified Outbound Composer (Provider-Confirmed Only)
              </p>
              <div className="flex items-center gap-2">
                <select
                  value={channelTarget}
                  onChange={(e) => setChannelTarget(e.target.value as 'telegram' | 'orb')}
                  aria-label="Select destination channel"
                  className={`h-8 px-2.5 rounded-lg border text-xs ${
                    isDark ? 'bg-[#141E33] border-slate-700 text-white' : 'bg-white border-slate-300'
                  }`}
                >
                  <option value="telegram">Telegram Bot API (Priority 1)</option>
                  <option value="orb">Internal Orb Chat</option>
                </select>
                <button
                  type="button"
                  onClick={() => onNavigate('efx-mod-i')}
                  className="text-[11px] text-[#22D3EE] hover:underline"
                >
                  Telegram Settings →
                </button>
              </div>
            </div>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={msgText}
                onChange={(e) => setMsgText(e.target.value)}
                placeholder="Write a message or operational alert to dispatch..."
                className={`flex-1 h-10 px-3 rounded-lg border text-xs focus:outline-none focus:border-[#22D3EE] ${
                  isDark ? 'bg-[#141E33] border-slate-700 text-white' : 'bg-white border-slate-300'
                }`}
              />
              <button
                type="submit"
                disabled={sending || !msgText.trim()}
                className="px-4 h-10 rounded-lg font-semibold bg-[#22D3EE] text-[#0B1220] hover:brightness-110 disabled:opacity-45 inline-flex items-center justify-center gap-1.5 shrink-0"
              >
                {sending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                Send
              </button>
            </div>
            {sendFeedback && (
              <p className={sendFeedback.kind === 'ok' ? 'text-emerald-400' : 'text-amber-300'}>
                {sendFeedback.text}
              </p>
            )}
          </form>
        </div>
      )}

      {tab === 'diagnostics' && (
        <div className="space-y-4 text-xs">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className={`rounded-xl p-3 ${subClass}`}>
              <p className={muted}>Allowlisted Actions</p>
              <p className="text-lg font-bold tabular-nums mt-0.5">
                {liveStatus?.allowlistCount ?? '—'}
              </p>
            </div>
            <div className={`rounded-xl p-3 ${subClass}`}>
              <p className={muted}>Repair Tickets</p>
              <p className="text-lg font-bold tabular-nums mt-0.5">
                {liveStatus?.repairsCount ?? '—'}
              </p>
            </div>
            <div className={`rounded-xl p-3 ${subClass}`}>
              <p className={muted}>Pending Approvals</p>
              <p className="text-lg font-bold tabular-nums text-amber-300 mt-0.5">
                {liveStatus?.pendingApprovals ?? '—'}
              </p>
            </div>
            <div className={`rounded-xl p-3 ${subClass}`}>
              <p className={muted}>Active Schedules</p>
              <p className="text-lg font-bold tabular-nums text-emerald-300 mt-0.5">
                {liveStatus?.activeSchedules ?? '—'}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            {DIAGNOSTIC_RECOVERY_STEPS.map((item) => (
              <div key={item.step} className={`rounded-xl p-3 space-y-1 ${subClass}`}>
                <p className="font-semibold text-[#22D3EE]">
                  {item.step}. {item.name}
                </p>
                <p className={muted}>{item.detail}</p>
              </div>
            ))}
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => onNavigate('efx-mod-i')}
              className="px-4 py-2 rounded-lg font-semibold bg-[#22D3EE] text-[#0B1220] hover:brightness-110 inline-flex items-center gap-1.5"
            >
              <Wrench className="w-3.5 h-3.5" />
              Open ElFabriX AI Laptop Manager
            </button>
          </div>
        </div>
      )}

      {tab === 'governance' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
          <div className={`rounded-xl p-4 space-y-2.5 ${subClass}`}>
            <p className="font-semibold text-[#22D3EE]">Non-Negotiable Truthfulness Rules</p>
            <ul className="space-y-2">
              {TRUTHFULNESS_RULES.map((rule) => (
                <li key={rule} className="flex items-start gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                  <span>{rule}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className={`rounded-xl p-4 space-y-2.5 ${subClass}`}>
            <p className="font-semibold text-[#22D3EE]">Role-Based Access Control (RBAC)</p>
            <div className="space-y-2">
              {RBAC_ROLES.map((r) => (
                <div key={r.role} className="border-b border-slate-700/35 pb-2 last:border-b-0 last:pb-0">
                  <p className="font-semibold">{r.role}</p>
                  <p className={muted}>{r.permissions}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
