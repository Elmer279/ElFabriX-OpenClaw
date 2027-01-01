import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowUpRight,
  Mic,
  MicOff,
  Send,
  Sparkles,
  Square,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { HIGH_TECH_ORB_SRC } from './ElFabriXOrb';
import type { NavSection } from '../types';
import {
  type BrowserSpeechRecognition,
  ORB_VOICE_STORAGE_KEYS,
  ORB_VOICES,
  type OrbVoiceLanguage,
  type OrbVoiceName,
  createMicLevelMonitor,
  describeMicError,
  fetchOrbSpeechAudio,
  getSpeechRecognitionCtor,
  loadSavedSpeechRate,
  loadSavedVoiceLanguage,
  loadSavedVoiceName,
  pickRecorderMimeType,
  playOrbAudioBlob,
  transcribeOrbAudioBlob,
  unlockOrbAudio,
} from '../utils/orbVoice';

interface PersistentOrbLauncherProps {
  activeSection: NavSection;
  onOpenOrbWorkspace: () => void;
  onOpenTelegramChat?: () => void;
  onOpenAlsteinChat?: () => void;
}

type VoicePhase = 'idle' | 'listening' | 'transcribing' | 'thinking' | 'speaking';
type LauncherRecipient = 'elfabrix' | 'alstein';
type LauncherMessage = { role: 'user' | 'orb'; text: string; sender?: 'ElFabriX' | 'ALStein' };

export function PersistentOrbLauncher({
  activeSection,
  onOpenOrbWorkspace,
  onOpenTelegramChat,
  onOpenAlsteinChat,
}: PersistentOrbLauncherProps) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [recipient, setRecipient] = useState<LauncherRecipient>('elfabrix');
  const [prompt, setPrompt] = useState('');
  const [phase, setPhase] = useState<VoicePhase>('idle');
  const [liveTranscript, setLiveTranscript] = useState('');
  const [audioLevel, setAudioLevel] = useState(0);
  const [messagesByTarget, setMessagesByTarget] = useState<Record<LauncherRecipient, LauncherMessage[]>>({
    elfabrix: [],
    alstein: [],
  });
  const [error, setError] = useState<string | null>(null);
  const messages = messagesByTarget[recipient];

  const [isMuted, setIsMuted] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(ORB_VOICE_STORAGE_KEYS.muted) === 'true';
    } catch {
      return false;
    }
  });
  const [voiceName, setVoiceName] = useState<OrbVoiceName>(() => loadSavedVoiceName());
  const [voiceLanguage, setVoiceLanguage] = useState<OrbVoiceLanguage>(() => loadSavedVoiceLanguage());

  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const stopLevelMonitorRef = useRef<(() => void) | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const finalTranscriptRef = useRef('');
  const discardOnStopRef = useRef(false);
  const fellBackRef = useRef(false);
  const audioPlayerRef = useRef<HTMLAudioElement | null>(null);
  const audioUrlRef = useRef<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const sendTextRef = useRef<(text: string, viaVoice?: boolean) => Promise<void>>(async () => undefined);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, phase, liveTranscript, recipient]);

  const activeAudioStopRef = useRef<(() => void) | null>(null);

  const stopAudioPlayback = () => {
    if (audioPlayerRef.current) {
      audioPlayerRef.current.pause();
      audioPlayerRef.current = null;
    }
    if (audioUrlRef.current) {
      URL.revokeObjectURL(audioUrlRef.current);
      audioUrlRef.current = null;
    }
    if (activeAudioStopRef.current) {
      activeAudioStopRef.current();
      activeAudioStopRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setPhase((prev) => (prev === 'speaking' ? 'idle' : prev));
  };

  const stopMicCapture = (discard: boolean) => {
    discardOnStopRef.current = discard;
    stopLevelMonitorRef.current?.();
    stopLevelMonitorRef.current = null;
    if (recognitionRef.current) {
      try {
        if (discard && recognitionRef.current.abort) {
          recognitionRef.current.abort();
        } else {
          recognitionRef.current.stop();
        }
      } catch {
        // ignore stop errors
      }
      if (discard) recognitionRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        // ignore stop errors
      }
    } else {
      mediaStreamRef.current?.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
    if (discard) {
      setLiveTranscript('');
      setPhase((prev) => (prev === 'listening' ? 'idle' : prev));
    }
  };

  useEffect(() => {
    return () => {
      stopMicCapture(true);
      stopAudioPlayback();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Also clean up active mic/audio when navigating into the full ElFabriX workspace
  useEffect(() => {
    if (activeSection === 'elfabrix') {
      stopMicCapture(true);
      stopAudioPlayback();
      setDrawerOpen(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeSection]);

  const speakWithBrowserFallback = (text: string) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      setPhase('idle');
      return;
    }
    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = voiceLanguage === 'Filipino' ? 'fil-PH' : 'en-PH';
      utterance.rate = loadSavedSpeechRate();
      utterance.onend = () => setPhase((p) => (p === 'speaking' ? 'idle' : p));
      utterance.onerror = () => setPhase((p) => (p === 'speaking' ? 'idle' : p));
      window.speechSynthesis.speak(utterance);
    } catch {
      setPhase('idle');
    }
  };

  const speakReply = async (text: string, forceSpeak = false) => {
    const clean = text.trim();
    if (!clean || (!forceSpeak && isMuted)) return;
    if (forceSpeak) unlockOrbAudio();
    stopAudioPlayback();
    setPhase('speaking');
    try {
      const result = await fetchOrbSpeechAudio(clean, voiceLanguage, voiceName);
      if (!result) {
        speakWithBrowserFallback(clean);
        return;
      }
      const playback = await playOrbAudioBlob(result.blob, loadSavedSpeechRate(), {
        onEnded: () => {
          activeAudioStopRef.current = null;
          setPhase((p) => (p === 'speaking' ? 'idle' : p));
        },
        onError: () => {
          activeAudioStopRef.current = null;
          speakWithBrowserFallback(clean);
        },
      });
      if (!playback.started) {
        if (playback.blockedByAutoplay) {
          setError('Browser blocked audio autoplay — tap the speaker icon on the reply to play.');
          setPhase((p) => (p === 'speaking' ? 'idle' : p));
          return;
        }
        speakWithBrowserFallback(clean);
        return;
      }
      activeAudioStopRef.current = playback.stop;
    } catch {
      speakWithBrowserFallback(clean);
    }
  };

  const sendMessage = async (rawText: string, viaVoice = false) => {
    const text = rawText.trim();
    if (!text) return;
    const activeTarget = recipient;
    unlockOrbAudio();
    setError(null);
    setLiveTranscript('');
    setPrompt('');
    setPhase('thinking');

    const priorHistory = messagesByTarget[activeTarget]
      .slice(-8)
      .map((m) => ({ role: m.role, text: m.text }));
    setMessagesByTarget((prev) => ({
      ...prev,
      [activeTarget]: [...prev[activeTarget], { role: 'user', text }],
    }));

    try {
      const endpoint = activeTarget === 'alstein' ? '/api/alstein/message' : '/api/elfabrix/orb';
      const payload =
        activeTarget === 'alstein'
          ? {
              message: text,
              language: voiceLanguage,
              viaVoice,
              history: priorHistory,
            }
          : {
              instruction: text,
              targetAgent: 'auto',
              language: voiceLanguage,
              viaVoice,
              history: priorHistory,
            };

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = (await res.json().catch(() => ({}))) as { reply?: string; error?: string };
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      const reply = data.reply || 'No reply text returned.';
      setMessagesByTarget((prev) => ({
        ...prev,
        [activeTarget]: [
          ...prev[activeTarget],
          { role: 'orb', text: reply, sender: activeTarget === 'alstein' ? 'ALStein' : 'ElFabriX' },
        ],
      }));
      if (!isMuted) {
        await speakReply(reply);
      } else {
        setPhase('idle');
      }
    } catch (err: any) {
      setError(
        err?.message || (activeTarget === 'alstein' ? 'ALStein request failed.' : 'Orb request failed.')
      );
      setPhase('idle');
    }
  };

  sendTextRef.current = sendMessage;

  const startRecorderFallback = async () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') return;
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setError('Microphone recording is not supported in this browser.');
      setPhase('idle');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
      mediaStreamRef.current = stream;
      audioChunksRef.current = [];
      stopLevelMonitorRef.current = createMicLevelMonitor(stream, setAudioLevel);

      const chosenMime = pickRecorderMimeType();
      const recorder = chosenMime
        ? new MediaRecorder(stream, { mimeType: chosenMime })
        : new MediaRecorder(stream);

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };
      recorder.onerror = () => {
        stopLevelMonitorRef.current?.();
        stopLevelMonitorRef.current = null;
        stream.getTracks().forEach((t) => t.stop());
        mediaStreamRef.current = null;
        mediaRecorderRef.current = null;
        setError('Microphone recorder error. Try again or type your message.');
        setPhase('idle');
      };
      recorder.onstop = () => {
        stopLevelMonitorRef.current?.();
        stopLevelMonitorRef.current = null;
        stream.getTracks().forEach((t) => t.stop());
        mediaStreamRef.current = null;
        mediaRecorderRef.current = null;
        const discard = discardOnStopRef.current;
        discardOnStopRef.current = false;
        if (discard) {
          audioChunksRef.current = [];
          setPhase('idle');
          return;
        }
        const blob = new Blob(audioChunksRef.current, {
          type: recorder.mimeType || chosenMime || 'audio/webm',
        });
        audioChunksRef.current = [];
        if (blob.size < 200) {
          setError('No audio captured. Hold/speak clearly then tap stop.');
          setPhase('idle');
          return;
        }
        setPhase('transcribing');
        void transcribeOrbAudioBlob(blob).then(({ transcript, error: txErr }) => {
          if (txErr) {
            setError(txErr);
            setPhase('idle');
            return;
          }
          if (!transcript) {
            setError('Did not catch any speech. Please try again.');
            setPhase('idle');
            return;
          }
          void sendTextRef.current(transcript, true);
        });
      };

      recorder.start(250);
      mediaRecorderRef.current = recorder;
      setPhase('listening');
      setError(null);
    } catch (err) {
      setError(describeMicError(err));
      setPhase('idle');
    }
  };

  const toggleVoice = () => {
    setDrawerOpen(true);
    if (phase === 'listening') {
      stopMicCapture(false);
      return;
    }
    if (phase === 'speaking') {
      stopAudioPlayback();
    }
    if (phase === 'thinking' || phase === 'transcribing') return;

    setError(null);
    setLiveTranscript('');
    discardOnStopRef.current = false;
    fellBackRef.current = false;
    finalTranscriptRef.current = '';

    const RecognitionCtor = getSpeechRecognitionCtor();
    if (!RecognitionCtor) {
      void startRecorderFallback();
      return;
    }

    const switchToRecorder = () => {
      if (fellBackRef.current) return;
      fellBackRef.current = true;
      const active = recognitionRef.current;
      recognitionRef.current = null;
      try {
        active?.abort?.();
      } catch {
        // ignore abort errors
      }
      void startRecorderFallback();
    };

    try {
      const rec = new RecognitionCtor();
      rec.lang = voiceLanguage === 'Filipino' ? 'fil-PH' : 'en-US';
      rec.interimResults = true;
      rec.continuous = false;
      rec.maxAlternatives = 1;

      rec.onresult = (event) => {
        let combined = '';
        for (let i = 0; i < event.results.length; i++) {
          combined += event.results[i]?.[0]?.transcript ?? '';
        }
        const transcript = combined.trim();
        if (transcript) {
          finalTranscriptRef.current = transcript;
          setLiveTranscript(transcript);
        }
      };
      rec.onerror = (ev) => {
        if (ev?.error === 'no-speech') {
          if (fellBackRef.current) return;
          recognitionRef.current = null;
          setLiveTranscript('');
          setPhase('idle');
          setError('No speech detected. Tap the mic and try again.');
          return;
        }
        if (discardOnStopRef.current) {
          recognitionRef.current = null;
          setPhase('idle');
          return;
        }
        switchToRecorder();
      };
      rec.onend = () => {
        if (fellBackRef.current) return;
        recognitionRef.current = null;
        const discard = discardOnStopRef.current;
        discardOnStopRef.current = false;
        const spoken = finalTranscriptRef.current.trim();
        finalTranscriptRef.current = '';
        setLiveTranscript('');
        if (!discard && spoken) {
          void sendTextRef.current(spoken, true);
        } else {
          setPhase((p) => (p === 'listening' ? 'idle' : p));
        }
      };

      setPhase('listening');
      rec.start();
      recognitionRef.current = rec;
    } catch {
      switchToRecorder();
    }
  };

  const handleToggleMute = () => {
    const next = !isMuted;
    setIsMuted(next);
    if (next) stopAudioPlayback();
    try {
      window.localStorage.setItem(ORB_VOICE_STORAGE_KEYS.muted, String(next));
    } catch {
      // ignore storage errors
    }
  };

  const handleVoiceChange = (next: OrbVoiceName) => {
    setVoiceName(next);
    try {
      window.localStorage.setItem(ORB_VOICE_STORAGE_KEYS.voice, next);
    } catch {
      // ignore storage errors
    }
  };

  const handleLanguageChange = (next: OrbVoiceLanguage) => {
    setVoiceLanguage(next);
    try {
      window.localStorage.setItem(ORB_VOICE_STORAGE_KEYS.language, next);
    } catch {
      // ignore storage errors
    }
  };

  const handleQuickSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!prompt.trim() || phase === 'thinking' || phase === 'transcribing') return;
    void sendMessage(prompt, false);
  };

  const handleQuickTelegram = async () => {
    const text = prompt.trim();
    if (!text) {
      stopMicCapture(true);
      stopAudioPlayback();
      setDrawerOpen(false);
      onOpenTelegramChat?.();
      return;
    }
    unlockOrbAudio();
    setError(null);
    setPhase('thinking');
    try {
      const res = await fetch('/api/laptop-manager/telegram/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: 'ElFabriX Chatbox', message: text, autoReply: true }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        message?: string;
        reply?: string | null;
      };
      if (!res.ok || !data.ok) {
        throw new Error(data.error || `HTTP ${res.status}`);
      }
      const replyText = data.reply || data.message || 'Delivered to your paired Telegram chat.';
      setMessagesByTarget((prev) => ({
        ...prev,
        [recipient]: [
          ...prev[recipient],
          { role: 'user', text: `[Telegram] ${text}` },
          {
            role: 'orb',
            text: replyText,
            sender: 'ElFabriX',
          },
        ],
      }));
      setPrompt('');
      if (data.reply && !isMuted) {
        await speakReply(data.reply);
        return;
      }
    } catch (err: any) {
      setError(err?.message || 'Telegram send failed.');
    } finally {
      setPhase((p) => (p === 'speaking' ? p : 'idle'));
    }
  };

  if (activeSection === 'elfabrix') return null;

  const isListening = phase === 'listening';
  const isSpeaking = phase === 'speaking';
  const isBusy = phase === 'thinking' || phase === 'transcribing';

  const statusLabel =
    phase === 'listening'
      ? 'Listening…'
      : phase === 'transcribing'
      ? 'Transcribing…'
      : phase === 'thinking'
      ? 'Thinking…'
      : phase === 'speaking'
      ? 'Speaking…'
      : 'Voice Ready';

  return (
    <div className="fixed bottom-5 right-5 z-40 flex flex-col items-end gap-2.5">
      {drawerOpen && (
        <div className="w-[348px] max-w-[calc(100vw-2.5rem)] rounded-2xl bg-[#07142e]/95 backdrop-blur-md border border-cyan-400/35 shadow-2xl overflow-hidden">
          <div className="px-4 py-3 border-b border-white/[0.08] flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span
                className={`w-2.5 h-2.5 rounded-full shrink-0 transition-colors ${
                  isListening
                    ? 'bg-emerald-400 shadow-[0_0_10px_#10b981] animate-pulse'
                    : isSpeaking
                    ? 'bg-teal-300 shadow-[0_0_10px_#2dd4bf] animate-pulse'
                    : isBusy
                    ? 'bg-sky-400 shadow-[0_0_10px_#38bdf8] animate-pulse'
                    : recipient === 'alstein'
                    ? 'bg-indigo-400 shadow-[0_0_10px_#818cf8]'
                    : 'bg-cyan-400 shadow-[0_0_10px_#22d3ee]'
                }`}
              />
              <span className="text-xs font-semibold text-white truncate">
                {recipient === 'alstein' ? 'ALStein' : 'ElFabriX AI'}
              </span>
              <span
                className={`text-[10px] font-mono shrink-0 ${
                  recipient === 'alstein' ? 'text-indigo-300/90' : 'text-cyan-300/90'
                }`}
              >
                {statusLabel}
              </span>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={handleToggleMute}
                aria-label={isMuted ? 'Unmute voice replies' : 'Mute voice replies'}
                title={isMuted ? 'Unmute voice replies' : 'Mute voice replies'}
                className={`p-1 rounded-md transition-colors ${
                  isMuted
                    ? 'text-rose-300 hover:bg-rose-500/15'
                    : 'text-cyan-300 hover:bg-cyan-500/15'
                }`}
              >
                {isMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
              </button>
              <button
                type="button"
                onClick={() => {
                  stopMicCapture(true);
                  stopAudioPlayback();
                  setDrawerOpen(false);
                  if (recipient === 'alstein' && onOpenAlsteinChat) {
                    onOpenAlsteinChat();
                  } else {
                    onOpenOrbWorkspace();
                  }
                }}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[10.5px] font-medium text-cyan-300 hover:bg-cyan-500/15"
                title={recipient === 'alstein' ? 'Open full ALStein messaging' : 'Open full ElFabriX workspace'}
              >
                Full
                <ArrowUpRight className="w-3 h-3" />
              </button>
              <button
                type="button"
                onClick={() => {
                  stopMicCapture(true);
                  stopAudioPlayback();
                  setDrawerOpen(false);
                }}
                aria-label="Close ElFabriX panel"
                className="p-1 rounded-md text-slate-400 hover:text-white hover:bg-white/10"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Recipient switcher: ElFabriX | ALStein */}
          <div className="px-3.5 py-2 border-b border-white/[0.06] bg-[#040c20]/90 grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => {
                setRecipient('elfabrix');
                setError(null);
              }}
              aria-pressed={recipient === 'elfabrix'}
              className={`h-7 rounded-lg text-[11px] font-semibold transition-all ${
                recipient === 'elfabrix'
                  ? 'bg-cyan-500/20 border border-cyan-400/50 text-cyan-200'
                  : 'bg-white/[0.03] border border-white/[0.08] text-slate-400 hover:text-white hover:bg-white/[0.06]'
              }`}
            >
              ElFabriX
            </button>
            <button
              type="button"
              onClick={() => {
                setRecipient('alstein');
                setError(null);
              }}
              aria-pressed={recipient === 'alstein'}
              className={`h-7 rounded-lg text-[11px] font-semibold inline-flex items-center justify-center gap-1 transition-all ${
                recipient === 'alstein'
                  ? 'bg-indigo-500/25 border border-indigo-400/60 text-indigo-200'
                  : 'bg-white/[0.03] border border-white/[0.08] text-slate-400 hover:text-white hover:bg-white/[0.06]'
              }`}
            >
              <Sparkles className="w-3 h-3" />
              ALStein
            </button>
          </div>

          {/* Compact voice persona & language row */}
          <div className="px-3.5 py-2 border-b border-white/[0.06] bg-[#050f24]/70 flex items-center gap-2 text-[10.5px]">
            <select
              aria-label="Quick orb voice persona"
              value={voiceName}
              onChange={(e) => handleVoiceChange(e.target.value as OrbVoiceName)}
              className="flex-1 h-7 px-2 rounded-md bg-[#0a1a3a] border border-white/10 text-slate-200 focus:outline-none focus:border-cyan-400/60"
            >
              {ORB_VOICES.map((v) => (
                <option key={v.id} value={v.id}>
                  Voice: {v.label} ({v.style})
                </option>
              ))}
            </select>
            <select
              aria-label="Quick orb voice language"
              value={voiceLanguage}
              onChange={(e) => handleLanguageChange(e.target.value as OrbVoiceLanguage)}
              className="h-7 px-2 rounded-md bg-[#0a1a3a] border border-white/10 text-slate-200 focus:outline-none focus:border-cyan-400/60"
            >
              <option value="Taglish">Taglish</option>
              <option value="English">English</option>
              <option value="Filipino">Filipino</option>
            </select>
          </div>

          {/* Conversation thread */}
          <div className="min-h-[calc(96px+3cm)] max-h-[min(calc(250px+3cm),calc(100vh-15rem))] overflow-y-auto p-3.5 space-y-2 text-xs">
            {messages.length === 0 && !isListening && !liveTranscript ? (
              <p className="text-slate-400 leading-relaxed">
                {recipient === 'alstein'
                  ? `Send a message or speak directly to ALStein. Replies are generated live and spoken aloud with ${voiceName} unless muted.`
                  : `Tap the microphone to speak directly to ElFabriX AI, or type below. Replies are spoken aloud with ${voiceName} unless muted.`}
              </p>
            ) : (
              messages.map((m, idx) => (
                <div
                  key={idx}
                  className={`rounded-xl px-3 py-2 leading-relaxed ${
                    m.role === 'user'
                      ? recipient === 'alstein'
                        ? 'ml-6 bg-indigo-500/20 border border-indigo-400/35 text-white'
                        : 'ml-6 bg-cyan-500/20 border border-cyan-400/30 text-white'
                      : 'mr-4 bg-[#0d1f44] border border-white/10 text-slate-200'
                  }`}
                >
                  {m.role === 'orb' && m.sender === 'ALStein' && (
                    <p className="text-[10px] font-semibold text-indigo-300 mb-0.5">ALStein</p>
                  )}
                  <p className="whitespace-pre-wrap">{m.text}</p>
                  {m.role === 'orb' && (
                    <div className="mt-1.5 flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void speakReply(m.text, true)}
                        className={`inline-flex items-center gap-1 text-[10px] font-medium ${
                          m.sender === 'ALStein'
                            ? 'text-indigo-300 hover:text-indigo-200'
                            : 'text-cyan-300 hover:text-cyan-200'
                        }`}
                      >
                        <Volume2 className="w-3 h-3" />
                        Replay
                      </button>
                    </div>
                  )}
                </div>
              ))
            )}

            {(isListening || isSpeaking) && (
              <div className="rounded-xl px-3 py-2.5 bg-[#0a1d42] border border-emerald-400/30 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="flex items-center gap-[3px] h-4 shrink-0" aria-hidden="true">
                    {[0.5, 0.9, 1.25, 0.8, 1.1, 0.6].map((mult, i) => (
                      <span
                        key={i}
                        className={`w-[2.5px] rounded-full transition-all duration-75 ${
                          audioLevel < 0.05 ? 'efx-wave-bar' : ''
                        }`}
                        style={{
                          height: `${Math.max(4, Math.min(16, Math.round((5 + audioLevel * 11) * mult)))}px`,
                          backgroundColor: isListening ? '#10b981' : '#2dd4bf',
                          animationDelay: `${(i * 0.07).toFixed(2)}s`,
                        }}
                      />
                    ))}
                  </div>
                  <p className="text-[11px] text-slate-200 truncate">
                    {isListening
                      ? liveTranscript || 'Listening… tap mic again to send.'
                      : 'Playing spoken reply…'}
                  </p>
                </div>
                {isSpeaking && (
                  <button
                    type="button"
                    onClick={stopAudioPlayback}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-rose-500/20 border border-rose-400/40 text-[10px] text-rose-200 hover:bg-rose-500/30 shrink-0"
                  >
                    <Square className="w-2.5 h-2.5 fill-current" />
                    Stop
                  </button>
                )}
              </div>
            )}

            {error && (
              <p className="text-[11px] text-rose-300 bg-rose-500/10 border border-rose-400/30 rounded-lg px-2.5 py-1.5">
                {error}
              </p>
            )}
            <div ref={messagesEndRef} />
          </div>

          <form onSubmit={handleQuickSend} className="p-3 border-t border-white/[0.08] flex items-center gap-2">
            <button
              type="button"
              onClick={toggleVoice}
              disabled={isBusy}
              aria-pressed={isListening}
              aria-label={isListening ? 'Stop listening and send voice command' : 'Start voice command'}
              title={isListening ? 'Tap to stop & send' : 'Speak to ElFabriX AI'}
              className={`h-9 w-9 rounded-lg flex items-center justify-center transition-all shrink-0 disabled:opacity-40 ${
                isListening
                  ? 'bg-emerald-500 text-slate-950 shadow-[0_0_18px_rgba(16,185,129,0.6)]'
                  : 'bg-[#0e234d] border border-cyan-400/40 text-cyan-200 hover:bg-cyan-500/20'
              }`}
            >
              {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            </button>
            <input
              type="text"
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder={
                isListening
                  ? 'Listening…'
                  : recipient === 'alstein'
                  ? 'Message ALStein...'
                  : 'Speak or message ElFabriX...'
              }
              disabled={isBusy}
              className="flex-1 h-9 px-3 rounded-lg bg-[#050d20] border border-white/15 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-400/70"
            />
            <button
              type="button"
              disabled={isBusy}
              onClick={() => void handleQuickTelegram()}
              title={prompt.trim() ? 'Send message via Telegram' : 'Open Telegram Chat'}
              aria-label={prompt.trim() ? 'Send message via Telegram' : 'Open Telegram Chat'}
              className="h-9 px-2.5 rounded-lg bg-sky-500/15 border border-sky-400/40 text-sky-200 flex items-center gap-1 text-[10.5px] font-semibold hover:bg-sky-500/25 disabled:opacity-40 shrink-0"
            >
              <Send className="w-3 h-3" />
              <span>TG</span>
            </button>
            <button
              type="submit"
              disabled={isBusy || !prompt.trim()}
              aria-label={recipient === 'alstein' ? 'Send to ALStein' : 'Send to ElFabriX'}
              className={`h-9 w-9 rounded-lg flex items-center justify-center disabled:opacity-40 shrink-0 ${
                recipient === 'alstein'
                  ? 'bg-indigo-500 text-white hover:bg-indigo-400'
                  : 'bg-cyan-500 text-slate-950 hover:bg-cyan-400'
              }`}
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          </form>
        </div>
      )}

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={toggleVoice}
          aria-pressed={isListening}
          aria-label={isListening ? 'Stop listening to ElFabriX AI' : 'Talk to ElFabriX AI'}
          title={isListening ? 'Stop & send voice command' : 'Talk to ElFabriX AI'}
          className={`flex h-11 w-11 items-center justify-center rounded-full border shadow-lg transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300 ${
            isListening
              ? 'bg-emerald-500 border-emerald-200 text-slate-950 shadow-[0_8px_28px_rgba(16,185,129,0.55)] animate-pulse'
              : 'bg-[#07183b]/95 border-cyan-400/50 text-cyan-200 shadow-[0_8px_24px_rgba(34,211,238,0.25)] hover:border-cyan-300 hover:bg-cyan-500/20'
          }`}
        >
          {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
        </button>

        <button
          type="button"
          onClick={() => setDrawerOpen((v) => !v)}
          aria-label="Toggle persistent ElFabriX launcher"
          className="group relative flex items-center gap-2.5 pl-2.5 pr-4 py-2 rounded-full bg-[#07183b]/95 border border-cyan-400/50 shadow-[0_8px_30px_rgba(34,211,238,0.28)] hover:border-cyan-300 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300"
        >
          <span
            className={`relative flex h-9 w-9 items-center justify-center rounded-full overflow-hidden bg-[#020a1f] ring-1 ${
              isListening
                ? 'ring-emerald-300/80 shadow-[0_0_14px_rgba(16,185,129,0.75)]'
                : isSpeaking
                ? 'ring-teal-200/80 shadow-[0_0_14px_rgba(45,212,191,0.75)]'
                : 'ring-cyan-300/70 shadow-[0_0_12px_rgba(34,211,238,0.6)]'
            }`}
          >
            <img
              src={HIGH_TECH_ORB_SRC}
              alt=""
              referrerPolicy="no-referrer"
              className={`w-[124%] h-[124%] max-w-none object-cover mix-blend-screen ${
                isListening || isSpeaking || isBusy ? 'efx-core-image-active' : 'efx-core-image'
              }`}
              style={{
                filter: isListening
                  ? 'hue-rotate(-38deg) brightness(1.18) saturate(1.25)'
                  : isSpeaking
                  ? 'hue-rotate(-14deg) brightness(1.2) saturate(1.25)'
                  : 'brightness(1.12) saturate(1.18)',
              }}
            />
          </span>
          <span className="text-xs font-semibold text-white tracking-wide whitespace-nowrap">
            ElFabriX
          </span>
        </button>
      </div>
    </div>
  );
}
