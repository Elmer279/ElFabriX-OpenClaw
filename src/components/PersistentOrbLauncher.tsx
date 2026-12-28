import React, { useState } from 'react';
import { ArrowUpRight, Send, Sparkles, X } from 'lucide-react';
import type { NavSection } from '../types';

interface PersistentOrbLauncherProps {
  activeSection: NavSection;
  onOpenOrbWorkspace: () => void;
}

export function PersistentOrbLauncher({
  activeSection,
  onOpenOrbWorkspace,
}: PersistentOrbLauncherProps) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [prompt, setPrompt] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [messages, setMessages] = useState<Array<{ role: 'user' | 'orb'; text: string }>>([]);
  const [error, setError] = useState<string | null>(null);

  if (activeSection === 'elfabrix') return null;

  const handleQuickSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = prompt.trim();
    if (!text) return;
    setError(null);
    setPrompt('');
    setIsSending(true);
    const nextHistory = [...messages, { role: 'user' as const, text }];
    setMessages(nextHistory);

    try {
      const res = await fetch('/api/elfabrix/orb', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          instruction: text,
          targetAgent: 'auto',
          language: 'English',
          history: messages.slice(-8),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { reply?: string; error?: string };
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      setMessages((prev) => [...prev, { role: 'orb', text: data.reply || 'No reply text returned.' }]);
    } catch (err: any) {
      setError(err?.message || 'Orb request failed.');
    } finally {
      setIsSending(false);
    }
  };

  return (
    <div className="fixed bottom-5 right-5 z-40 flex flex-col items-end gap-2.5">
      {drawerOpen && (
        <div className="w-[330px] max-w-[calc(100vw-2.5rem)] rounded-2xl bg-[#07142e]/95 backdrop-blur-md border border-cyan-400/35 shadow-2xl overflow-hidden">
          <div className="px-4 py-3 border-b border-white/[0.08] flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-cyan-400 shadow-[0_0_10px_#22d3ee]" />
              <span className="text-xs font-semibold text-white">ElFabriX Quick Panel</span>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => {
                  setDrawerOpen(false);
                  onOpenOrbWorkspace();
                }}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[10.5px] font-medium text-cyan-300 hover:bg-cyan-500/15"
                title="Open full ElFabriX workspace"
              >
                Full View
                <ArrowUpRight className="w-3 h-3" />
              </button>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label="Close ElFabriX panel"
                className="p-1 rounded-md text-slate-400 hover:text-white hover:bg-white/10"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="max-h-[240px] overflow-y-auto p-3.5 space-y-2 text-xs">
            {messages.length === 0 ? (
              <p className="text-slate-400 leading-relaxed">
                Ask ElFabriX from any page, or open Full View for push-to-talk voice controls and transcript confirmation.
              </p>
            ) : (
              messages.map((m, idx) => (
                <div
                  key={idx}
                  className={`rounded-xl px-3 py-2 leading-relaxed ${
                    m.role === 'user'
                      ? 'ml-6 bg-cyan-500/20 border border-cyan-400/30 text-white'
                      : 'mr-4 bg-[#0d1f44] border border-white/10 text-slate-200'
                  }`}
                >
                  <p className="whitespace-pre-wrap">{m.text}</p>
                </div>
              ))
            )}
            {error && (
              <p className="text-[11px] text-rose-300 bg-rose-500/10 border border-rose-400/30 rounded-lg px-2.5 py-1.5">
                {error}
              </p>
            )}
          </div>

          <form onSubmit={handleQuickSend} className="p-3 border-t border-white/[0.08] flex items-center gap-2">
            <input
              type="text"
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="Message ElFabriX..."
              disabled={isSending}
              className="flex-1 h-9 px-3 rounded-lg bg-[#050d20] border border-white/15 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-400/70"
            />
            <button
              type="submit"
              disabled={isSending || !prompt.trim()}
              aria-label="Send to ElFabriX"
              className="h-9 w-9 rounded-lg bg-cyan-500 text-slate-950 flex items-center justify-center hover:bg-cyan-400 disabled:opacity-40 shrink-0"
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          </form>
        </div>
      )}

      <button
        type="button"
        onClick={() => setDrawerOpen((v) => !v)}
        aria-label="Toggle persistent ElFabriX launcher"
        className="group relative flex items-center gap-2.5 pl-2.5 pr-4 py-2 rounded-full bg-[#07183b]/95 border border-cyan-400/50 shadow-[0_8px_30px_rgba(34,211,238,0.28)] hover:border-cyan-300 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300"
      >
        <span className="relative flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-cyan-300 via-sky-500 to-blue-700 shadow-inner">
          <Sparkles className="w-4 h-4 text-white" />
        </span>
        <span className="text-xs font-semibold text-white tracking-wide whitespace-nowrap">
          ElFabriX
        </span>
      </button>
    </div>
  );
}
