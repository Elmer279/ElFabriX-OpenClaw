import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  History,
  Laptop,
  Lock,
  Mic,
  MicOff,
  Moon,
  Search,
  Send,
  ShieldCheck,
  Square,
  Sun,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  AUTHORITY_LEVELS,
  INITIAL_APPROVALS,
  INITIAL_COMMAND_LOGS,
  INITIAL_HEAD_AGENTS,
  INITIAL_SCHEDULE,
  ORB_STATES,
  PHASE_1_REPORT,
  TASK_MODULES,
  type ApprovalItem,
  type CapabilityStatus,
  type CommandHistoryItem,
  type CommandLogEntry,
  type HeadAgentId,
  type HeadAgentState,
  type OrbState,
  type ScheduleItem,
} from '../data/elfabrixCommandData';
import { ElFabriXOrb } from './ElFabriXOrb';
import { ELFABRIX_LOGO_SRC } from './OpenClawArt';

type ThemeMode = 'dark' | 'light';
type CommandTarget = 'auto' | 'all' | HeadAgentId;
type LogFilter = 'All' | CommandLogEntry['kind'];

interface ElFabriXCommandCenterViewProps {
  onOpenWorkspace?: (section: 'dashboard' | 'applications' | 'agent-application' | 'app-application') => void;
}

const SENSITIVE_PATTERN = /\b(email|send|mail|post|publish|schedule post|delete|remove|cleanup|install|purchase|buy|pay|password|credential|vault|api key|config)\b/i;

function formatManilaClock(date: Date): { dateLabel: string; timeLabel: string; hour: number } {
  const dateLabel = new Intl.DateTimeFormat('en-PH', {
    timeZone: 'Asia/Manila',
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(date);
  const timeLabel = new Intl.DateTimeFormat('en-PH', {
    timeZone: 'Asia/Manila',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  }).format(date);
  const hourStr = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Manila',
    hour: '2-digit',
    hour12: false,
  }).format(date);
  return { dateLabel, timeLabel, hour: Number(hourStr) || 9 };
}

function nowShortTime(): string {
  return new Intl.DateTimeFormat('en-PH', {
    timeZone: 'Asia/Manila',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(new Date());
}

export function ElFabriXCommandCenterView({ onOpenWorkspace }: ElFabriXCommandCenterViewProps) {
  const [theme, setTheme] = useState<ThemeMode>('dark');
  const isDark = theme === 'dark';

  const [now, setNow] = useState<Date>(() => new Date());
  const [reducedMotion, setReducedMotion] = useState(false);
  const [laptopOnline, setLaptopOnline] = useState(true);
  const [notifOpen, setNotifOpen] = useState(false);

  // Orb & Voice interaction state (microphone STRICTLY off by default)
  const [orbState, setOrbState] = useState<OrbState>('IDLE');
  const [activeOperation, setActiveOperation] = useState(
    'Ready for your instruction, Sir Elmer. All Phase 1 indicators use labeled sample data.'
  );
  const [micActive, setMicActive] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [caption, setCaption] = useState(
    'Microphone is inactive. Tap “Tap to talk” only when you want to issue a voice command.'
  );
  const [lastReply, setLastReply] = useState(
    'Good day, Sir Elmer. Morning briefing draft is queued with Admin Agent and 3 approvals await your review.'
  );
  const [voiceLanguage, setVoiceLanguage] = useState<'English' | 'Filipino' | 'Taglish'>('Taglish');
  const [speechRate, setSpeechRate] = useState(1);
  const [isOrbProcessing, setIsOrbProcessing] = useState(false);
  const [orbError, setOrbError] = useState<string | null>(null);
  const [orbConversation, setOrbConversation] = useState<
    Array<{ id: string; role: 'user' | 'orb'; text: string; time: string; viaVoice?: boolean; summary?: string }>
  >([]);
  const [orbQuickInput, setOrbQuickInput] = useState('');

  // Command center state
  const [commandText, setCommandText] = useState('');
  const [targetAgent, setTargetAgent] = useState<CommandTarget>('auto');
  const [sendToAll, setSendToAll] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [commandHistory, setCommandHistory] = useState<CommandHistoryItem[]>([
    {
      id: 'hist-1',
      time: '08:51 AM',
      target: 'Admin Agent',
      text: 'Prepare daily morning briefing and inbox triage summary',
      outcome: 'Sample task assigned (68% progress).',
    },
  ]);
  const [commandFeedback, setCommandFeedback] = useState<string | null>(null);

  // Core data state (Phase 1 sample data)
  const [headAgents, setHeadAgents] = useState<HeadAgentState[]>(INITIAL_HEAD_AGENTS);
  const [schedule, setSchedule] = useState<ScheduleItem[]>(INITIAL_SCHEDULE);
  const [approvals, setApprovals] = useState<ApprovalItem[]>(INITIAL_APPROVALS);
  const [logs, setLogs] = useState<CommandLogEntry[]>(INITIAL_COMMAND_LOGS);

  // Task library A–O
  const [moduleSearch, setModuleSearch] = useState('');
  const [moduleFilter, setModuleFilter] = useState<'All' | CapabilityStatus>('All');
  const [expandedModuleCode, setExpandedModuleCode] = useState<string | null>('B');

  // Collapsible sections
  const [activityOpen, setActivityOpen] = useState(false);
  const [logFilter, setLogFilter] = useState<LogFilter>('All');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);

  // Settings preferences
  const [requireApprovalExternal, setRequireApprovalExternal] = useState(true);
  const [requireApprovalDelete, setRequireApprovalDelete] = useState(true);
  const [requireApprovalVault, setRequireApprovalVault] = useState(true);
  const [notifyTelegram, setNotifyTelegram] = useState(false);
  const [notifyApprovals, setNotifyApprovals] = useState(true);

  const timersRef = useRef<number[]>([]);
  const recognitionRef = useRef<{ stop: () => void } | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const finalTranscriptRef = useRef('');
  const manualStopDiscardRef = useRef(false);
  const audioPlayerRef = useRef<HTMLAudioElement | null>(null);
  const audioObjectUrlRef = useRef<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const sendInstructionRef = useRef<(rawText: string, viaVoice?: boolean) => Promise<void>>(
    async () => undefined
  );
  const notifRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  useEffect(() => {
    return () => {
      timersRef.current.forEach((t) => window.clearTimeout(t));
      recognitionRef.current?.stop();
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
      mediaStreamRef.current?.getTracks().forEach((tr) => tr.stop());
      abortRef.current?.abort();
      if (audioPlayerRef.current) {
        audioPlayerRef.current.pause();
        audioPlayerRef.current = null;
      }
      if (audioObjectUrlRef.current) {
        URL.revokeObjectURL(audioObjectUrlRef.current);
        audioObjectUrlRef.current = null;
      }
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const clearScheduledTimers = () => {
    timersRef.current.forEach((t) => window.clearTimeout(t));
    timersRef.current = [];
  };

  const clock = useMemo(() => formatManilaClock(now), [now]);
  const greeting =
    clock.hour < 12 ? 'Good morning' : clock.hour < 18 ? 'Good afternoon' : 'Good evening';

  const onlineAgentsCount = headAgents.filter((a) => a.status === 'Online').length;
  const pendingApprovals = approvals.filter((a) => a.status === 'Pending');
  const pendingApprovalsCount = pendingApprovals.length;

  const appendLog = (
    kind: CommandLogEntry['kind'],
    actor: string,
    message: string,
    source: CommandLogEntry['source'] = 'SESSION'
  ) => {
    setLogs((prev) => [
      {
        id: `log-${Date.now()}-${Math.floor(Math.random() * 999)}`,
        time: nowShortTime(),
        kind,
        actor,
        message,
        source,
      },
      ...prev,
    ]);
  };

  const stopAudioPlayback = () => {
    if (audioPlayerRef.current) {
      audioPlayerRef.current.pause();
      audioPlayerRef.current = null;
    }
    if (audioObjectUrlRef.current) {
      URL.revokeObjectURL(audioObjectUrlRef.current);
      audioObjectUrlRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  };

  const speakWithBrowserFallback = (text: string) => {
    if (isMuted || typeof window === 'undefined' || !('speechSynthesis' in window)) {
      setOrbState((prev) => (prev === 'SPEAKING' ? 'IDLE' : prev));
      return;
    }
    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = voiceLanguage === 'Filipino' ? 'fil-PH' : 'en-PH';
      utterance.rate = speechRate;
      utterance.onend = () => {
        setOrbState((prev) => (prev === 'SPEAKING' ? 'IDLE' : prev));
      };
      utterance.onerror = () => {
        setOrbState((prev) => (prev === 'SPEAKING' ? 'IDLE' : prev));
      };
      window.speechSynthesis.speak(utterance);
    } catch {
      setOrbState((prev) => (prev === 'SPEAKING' ? 'IDLE' : prev));
    }
  };

  const speakText = async (text: string) => {
    if (isMuted || !text.trim()) return;
    stopAudioPlayback();
    setOrbState('SPEAKING');

    try {
      const res = await fetch('/api/elfabrix/orb/speak', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, language: voiceLanguage }),
      });
      if (!res.ok) {
        speakWithBrowserFallback(text);
        return;
      }
      const data = (await res.json()) as { audioBase64?: string; mimeType?: string };
      if (!data.audioBase64) {
        speakWithBrowserFallback(text);
        return;
      }
      const binary = atob(data.audioBase64);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
      }
      const blob = new Blob([bytes], { type: data.mimeType || 'audio/wav' });
      const url = URL.createObjectURL(blob);
      audioObjectUrlRef.current = url;
      const audio = new Audio(url);
      audio.playbackRate = speechRate;
      audioPlayerRef.current = audio;
      audio.onended = () => {
        if (audioObjectUrlRef.current === url) {
          URL.revokeObjectURL(url);
          audioObjectUrlRef.current = null;
        }
        audioPlayerRef.current = null;
        setOrbState((prev) => (prev === 'SPEAKING' ? 'IDLE' : prev));
      };
      audio.onerror = () => {
        speakWithBrowserFallback(text);
      };
      await audio.play();
    } catch {
      speakWithBrowserFallback(text);
    }
  };

  const handleStopOperation = () => {
    clearScheduledTimers();
    manualStopDiscardRef.current = true;
    abortRef.current?.abort();
    abortRef.current = null;
    recognitionRef.current?.stop();
    recognitionRef.current = null;
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    mediaRecorderRef.current = null;
    mediaStreamRef.current?.getTracks().forEach((tr) => tr.stop());
    mediaStreamRef.current = null;
    setMicActive(false);
    setIsOrbProcessing(false);
    stopAudioPlayback();
    setHeadAgents((prev) => prev.map((a) => ({ ...a, isExecuting: false })));
    setOrbState('IDLE');
    setOrbError(null);
    setActiveOperation('Current operation stopped by Sir Elmer.');
    setCaption('Microphone inactive. Operation halted safely.');
    appendLog('Commands', 'Sir Elmer', 'Stopped current ElFabriX operation.');
  };

  const resolveAutoAgent = (text: string): HeadAgentId => {
    const q = text.toLowerCase();
    if (/(invoice|budget|expense|payment|bill|subscription|quotation|finance)/.test(q)) {
      return 'finance';
    }
    if (/(social|facebook|post|campaign|marketing|affiliate|content|customer|inquiry)/.test(q)) {
      return 'marketing';
    }
    if (/(server|hostinger|laptop|code|bug|backup|cpu|ram|api|website|deploy|script|tech|it )/.test(q)) {
      return 'it';
    }
    return 'admin';
  };

  const sendInstructionToOrb = async (rawText: string, viaVoice = false) => {
    const trimmed = rawText.trim();
    if (!trimmed) return;

    clearScheduledTimers();
    stopAudioPlayback();
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    if (micActive) {
      manualStopDiscardRef.current = true;
      recognitionRef.current?.stop();
      recognitionRef.current = null;
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
      mediaStreamRef.current?.getTracks().forEach((tr) => tr.stop());
      mediaStreamRef.current = null;
      setMicActive(false);
    }

    const effectiveTarget: CommandTarget = sendToAll ? 'all' : targetAgent;
    const preTargetLabel =
      effectiveTarget === 'all'
        ? 'All Head Agents'
        : effectiveTarget === 'auto'
        ? 'ElFabriX Orb'
        : headAgents.find((a) => a.id === effectiveTarget)?.name ?? 'ElFabriX Orb';

    const userMsgId = `msg-u-${Date.now()}`;
    const timeLabel = nowShortTime();
    setOrbConversation((prev) => [
      ...prev.slice(-14),
      { id: userMsgId, role: 'user', text: trimmed, time: timeLabel, viaVoice },
    ]);

    setIsOrbProcessing(true);
    setOrbError(null);
    setOrbState('THINKING');
    setActiveOperation(`Thinking on your ${viaVoice ? 'voice' : 'typed'} instruction…`);
    setCommandFeedback(`Sending to ${preTargetLabel}…`);
    setCaption(`${viaVoice ? 'Heard' : 'Instruction'}: “${trimmed}”`);
    appendLog('Commands', 'Sir Elmer', `${viaVoice ? '[Voice] ' : ''}${trimmed}`);

    try {
      const response = await fetch('/api/elfabrix/orb', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          instruction: trimmed,
          targetAgent: effectiveTarget,
          language: voiceLanguage,
          history: orbConversation.slice(-8).map((m) => ({ role: m.role, text: m.text })),
          context: {
            manilaTime: `${clock.dateLabel} · ${clock.timeLabel}`,
            agents: headAgents.map((a) => ({
              id: a.id,
              name: a.name,
              status: a.status,
              currentTask: a.currentTask,
              progress: a.progress,
            })),
            pendingApprovals: approvals
              .filter((a) => a.status === 'Pending')
              .map((a) => ({
                requestedAction: a.requestedAction,
                requestingAgent: a.requestingAgent,
                category: a.category,
              })),
            schedule: schedule.map((s) => ({
              title: s.title,
              time: s.time,
              completed: s.completed,
            })),
          },
        }),
      });

      const data = (await response.json()) as {
        error?: string;
        reply?: string;
        assignedAgents?: HeadAgentId[];
        requiresApproval?: boolean;
        approvalCategory?: ApprovalItem['category'];
        actionSummary?: string;
        shouldUpdateAgents?: boolean;
        scheduleAddition?: { title: string; time: string; kind: ScheduleItem['kind'] };
      };

      if (!response.ok || !data.reply) {
        const errMsg = data.error || 'The Orb could not answer right now. Please try again.';
        setOrbState('ERROR');
        setOrbError(errMsg);
        setActiveOperation(errMsg);
        setCommandFeedback(errMsg);
        setIsOrbProcessing(false);
        return;
      }

      const assignedIds: HeadAgentId[] =
        Array.isArray(data.assignedAgents) && data.assignedAgents.length > 0
          ? data.assignedAgents
          : [resolveAutoAgent(trimmed)];
      const targetLabel =
        assignedIds.length >= 4
          ? 'All Head Agents'
          : assignedIds
              .map((id) => headAgents.find((a) => a.id === id)?.name ?? id)
              .join(', ');

      const needsApproval = Boolean(data.requiresApproval) || SENSITIVE_PATTERN.test(trimmed);
      const replyText = data.reply;

      setLastReply(replyText);
      setOrbConversation((prev) => [
        ...prev.slice(-14),
        {
          id: `msg-o-${Date.now()}`,
          role: 'orb',
          text: replyText,
          time: nowShortTime(),
          summary: data.actionSummary,
        },
      ]);

      if (data.scheduleAddition?.title && data.scheduleAddition?.time) {
        const sa = data.scheduleAddition;
        setSchedule((prev) => [
          {
            id: `sch-${Date.now()}`,
            title: sa.title,
            time: sa.time,
            kind: sa.kind,
            owner: targetLabel,
            completed: false,
          },
          ...prev,
        ]);
        appendLog('Agents', 'ElFabriX Orb', `Added to schedule: ${sa.title} (${sa.time})`);
      }

      if (needsApproval) {
        const newApproval: ApprovalItem = {
          id: `apr-${Date.now()}`,
          requestingAgent: targetLabel,
          requestedAction: trimmed.length > 72 ? `${trimmed.slice(0, 72)}…` : trimmed,
          category:
            data.approvalCategory ??
            (/password|credential|vault|api key/i.test(trimmed)
              ? 'Credential Access'
              : /delete|remove|cleanup/i.test(trimmed)
              ? 'Deletion'
              : /post|publish/i.test(trimmed)
              ? 'Public Post'
              : /purchase|buy|pay/i.test(trimmed)
              ? 'Purchase'
              : /config|install/i.test(trimmed)
              ? 'System Change'
              : 'External Message'),
          details:
            'Flagged under Section 9 security policy. Sir Elmer’s explicit authorization is required before execution.',
          requestedAt: 'Just now',
          expiresIn: 'Expires in 2h',
          status: 'Pending',
        };
        setApprovals((prev) => [newApproval, ...prev]);
        setOrbState('NEEDS APPROVAL');
        setActiveOperation(`Approval required (${newApproval.category}) — ${data.actionSummary ?? 'Queued for review.'}`);
        setCommandFeedback(`Added to Pending Approvals (${newApproval.category}).`);
        appendLog('Approvals', targetLabel, `Approval requested for: “${trimmed}”`);
      } else {
        if (data.shouldUpdateAgents) {
          setHeadAgents((prev) =>
            prev.map((agent) =>
              assignedIds.includes(agent.id)
                ? {
                    ...agent,
                    isExecuting: true,
                    currentTask: data.actionSummary || trimmed,
                    progress: 80,
                    lastActivity: 'Just now',
                    assignedTasks: agent.assignedTasks + 1,
                  }
                : { ...agent, isExecuting: false }
            )
          );
          const tDone = window.setTimeout(() => {
            setHeadAgents((prev) =>
              prev.map((agent) =>
                assignedIds.includes(agent.id)
                  ? { ...agent, isExecuting: false, progress: 100, lastActivity: 'Just now' }
                  : agent
              )
            );
          }, 1800);
          timersRef.current.push(tDone);
        }
        setActiveOperation(data.actionSummary || `Answered via ${targetLabel}.`);
        setCommandFeedback(`Answered by ElFabriX Orb · Routed to ${targetLabel}.`);
        appendLog('Agents', targetLabel, data.actionSummary || `Answered: “${trimmed}”`);
      }

      setCommandHistory((prev) => [
        {
          id: `hist-${Date.now()}`,
          time: nowShortTime(),
          target: targetLabel,
          text: `${viaVoice ? '[Voice] ' : ''}${trimmed}`,
          outcome: needsApproval
            ? 'Paused — added to Pending Approvals.'
            : data.actionSummary || 'Answered by ElFabriX Orb.',
        },
        ...prev,
      ]);

      setIsOrbProcessing(false);
      if (!isMuted) {
        await speakText(replyText);
      } else if (!needsApproval) {
        setOrbState('IDLE');
      }
    } catch (err: any) {
      if (err?.name === 'AbortError') return;
      const errMsg = 'Network error reaching the ElFabriX Orb service. Please try again.';
      setOrbState('ERROR');
      setOrbError(errMsg);
      setActiveOperation(errMsg);
      setCommandFeedback(errMsg);
      setIsOrbProcessing(false);
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
      }
    }
  };
  sendInstructionRef.current = sendInstructionToOrb;

  const transcribeRecordedBlob = async (blob: Blob) => {
    setOrbState('THINKING');
    setIsOrbProcessing(true);
    setActiveOperation('Transcribing your spoken instruction…');
    setCaption('Transcribing audio clip…');

    try {
      const reader = new FileReader();
      const base64: string = await new Promise((resolve, reject) => {
        reader.onload = () => {
          const result = String(reader.result || '');
          const idx = result.indexOf(',');
          resolve(idx >= 0 ? result.slice(idx + 1) : result);
        };
        reader.onerror = () => reject(new Error('Failed to read recorded audio.'));
        reader.readAsDataURL(blob);
      });

      const res = await fetch('/api/elfabrix/orb/transcribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ audioBase64: base64, mimeType: blob.type || 'audio/webm' }),
      });
      const data = (await res.json()) as { transcript?: string; error?: string };
      if (!res.ok) {
        const msg = data.error || 'Could not transcribe voice clip.';
        setOrbState('ERROR');
        setOrbError(msg);
        setCaption(msg);
        setActiveOperation(msg);
        setIsOrbProcessing(false);
        return;
      }

      const transcript = (data.transcript || '').trim();
      if (!transcript) {
        setOrbState('IDLE');
        setCaption('Did not catch any speech. Tap the Orb and try again.');
        setActiveOperation('Ready for your instruction, Sir Elmer.');
        setIsOrbProcessing(false);
        return;
      }

      setCommandText(transcript);
      await sendInstructionRef.current(transcript, true);
    } catch {
      const msg = 'Could not send voice clip for transcription. Please try again.';
      setOrbState('ERROR');
      setOrbError(msg);
      setCaption(msg);
      setIsOrbProcessing(false);
    }
  };

  const startMediaRecorderFallback = async () => {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      const msg = 'Microphone recording is not supported in this browser. Type your instruction below.';
      setOrbError(msg);
      setCaption(msg);
      setMicActive(false);
      setOrbState('ERROR');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      audioChunksRef.current = [];
      const recorder = new MediaRecorder(stream);
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        stream.getTracks().forEach((tr) => tr.stop());
        mediaStreamRef.current = null;
        mediaRecorderRef.current = null;
        setMicActive(false);
        const discard = manualStopDiscardRef.current;
        manualStopDiscardRef.current = false;
        if (discard || audioChunksRef.current.length === 0) return;
        const blob = new Blob(audioChunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        void transcribeRecordedBlob(blob);
      };
      recorder.start();
      mediaRecorderRef.current = recorder;
      setMicActive(true);
      setOrbState('LISTENING');
      setOrbError(null);
      setActiveOperation('Recording voice instruction — tap the Orb again when done.');
      setCaption('Listening (audio recorder mode)… tap Stop or the Orb to send.');
      appendLog('Commands', 'Sir Elmer', 'Activated microphone (audio recorder mode).');
    } catch {
      const msg = 'Microphone access was blocked or unavailable. Allow microphone access or type your instruction.';
      setOrbError(msg);
      setCaption(msg);
      setMicActive(false);
      setOrbState('IDLE');
    }
  };

  const handleToggleMic = () => {
    if (micActive) {
      // Stop and submit what was captured
      if (recognitionRef.current) {
        manualStopDiscardRef.current = false;
        recognitionRef.current.stop();
        return;
      }
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        manualStopDiscardRef.current = false;
        mediaRecorderRef.current.stop();
        return;
      }
      setMicActive(false);
      setOrbState('IDLE');
      setCaption('Microphone stopped and inactive.');
      return;
    }

    clearScheduledTimers();
    stopAudioPlayback();
    manualStopDiscardRef.current = false;
    finalTranscriptRef.current = '';
    setOrbError(null);

    const win = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        continuous: boolean;
        maxAlternatives: number;
        onresult: ((e: {
          results: ArrayLike<{ isFinal?: boolean; 0: { transcript: string } }>;
        }) => void) | null;
        onerror: ((ev?: { error?: string }) => void) | null;
        onend: (() => void) | null;
        start: () => void;
        stop: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        continuous: boolean;
        maxAlternatives: number;
        onresult: ((e: {
          results: ArrayLike<{ isFinal?: boolean; 0: { transcript: string } }>;
        }) => void) | null;
        onerror: ((ev?: { error?: string }) => void) | null;
        onend: (() => void) | null;
        start: () => void;
        stop: () => void;
      };
    };

    const RecognitionCtor = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!RecognitionCtor) {
      void startMediaRecorderFallback();
      return;
    }

    try {
      const rec = new RecognitionCtor();
      rec.lang = voiceLanguage === 'Filipino' ? 'fil-PH' : 'en-PH';
      rec.interimResults = true;
      rec.continuous = false;
      rec.maxAlternatives = 1;
      setMicActive(true);
      setOrbState('LISTENING');
      setActiveOperation('Listening for Sir Elmer’s instruction…');
      setCaption('Listening (explicitly activated)… speak now.');
      appendLog('Commands', 'Sir Elmer', 'Activated microphone for voice command.');

      rec.onresult = (event) => {
        let combined = '';
        for (let i = 0; i < event.results.length; i++) {
          const seg = event.results[i]?.[0]?.transcript ?? '';
          combined += seg;
        }
        const transcript = combined.trim();
        if (transcript) {
          finalTranscriptRef.current = transcript;
          setCaption(`Hearing: “${transcript}”`);
          setCommandText(transcript);
        }
      };
      rec.onerror = (ev) => {
        const errCode = ev?.error;
        if (errCode === 'not-allowed' || errCode === 'service-not-allowed') {
          const msg = 'Microphone permission was denied. Allow mic access in your browser or type your instruction below.';
          setOrbError(msg);
          setCaption(msg);
          setMicActive(false);
          setOrbState('IDLE');
          recognitionRef.current = null;
          return;
        }
        if (errCode === 'no-speech') {
          setCaption('No speech detected. Tap the Orb and try again.');
          setMicActive(false);
          setOrbState('IDLE');
          recognitionRef.current = null;
          return;
        }
        // Fallback to MediaRecorder on speech-service network errors
        recognitionRef.current = null;
        setMicActive(false);
        void startMediaRecorderFallback();
      };
      rec.onend = () => {
        recognitionRef.current = null;
        setMicActive(false);
        const discard = manualStopDiscardRef.current;
        manualStopDiscardRef.current = false;
        const spoken = finalTranscriptRef.current.trim();
        finalTranscriptRef.current = '';
        if (!discard && spoken) {
          void sendInstructionRef.current(spoken, true);
        } else {
          setOrbState((prev) => (prev === 'LISTENING' ? 'IDLE' : prev));
        }
      };
      rec.start();
      recognitionRef.current = rec;
    } catch {
      void startMediaRecorderFallback();
    }
  };

  const handleSubmitCommand = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = commandText.trim();
    if (!trimmed) return;
    setCommandText('');
    void sendInstructionToOrb(trimmed, false);
  };

  const handleSubmitQuickOrb = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = orbQuickInput.trim();
    if (!trimmed) return;
    setOrbQuickInput('');
    void sendInstructionToOrb(trimmed, false);
  };

  const handleApprovalDecision = (id: string, decision: 'Approved' | 'Rejected') => {
    const item = approvals.find((a) => a.id === id);
    if (!item) return;
    const next = approvals.map((a) => (a.id === id ? { ...a, status: decision } : a));
    setApprovals(next);
    appendLog(
      'Approvals',
      'Sir Elmer',
      `${decision} request from ${item.requestingAgent}: ${item.requestedAction}`
    );
    const remainingPending = next.filter((a) => a.status === 'Pending').length;
    if (remainingPending === 0 && orbState === 'NEEDS APPROVAL') {
      setOrbState('IDLE');
      setActiveOperation('All pending approvals reviewed. Ready for commands.');
    }
    setLastReply(
      `Recorded: “${item.requestedAction}” marked ${decision} (Phase 1 simulated state — backend enforcement starts in Phase 3).`
    );
  };

  const filteredModules = useMemo(() => {
    const q = moduleSearch.trim().toLowerCase();
    return TASK_MODULES.filter((mod) => {
      if (moduleFilter !== 'All' && mod.status !== moduleFilter) return false;
      if (
        q &&
        !mod.name.toLowerCase().includes(q) &&
        !mod.code.toLowerCase().includes(q) &&
        !mod.summary.toLowerCase().includes(q) &&
        !mod.owner.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [moduleSearch, moduleFilter]);

  const filteredLogs = useMemo(() => {
    if (logFilter === 'All') return logs;
    return logs.filter((l) => l.kind === logFilter);
  }, [logs, logFilter]);

  // Semantic theme tokens (Section 8: Dark #0B1220 / #141E33 / #22D3EE / #E5E7EB)
  const shellClass = isDark
    ? 'bg-[#0B1220] text-[#E5E7EB] border-slate-800'
    : 'bg-[#F1F5F9] text-[#0F172A] border-slate-200';
  const cardClass = isDark
    ? 'bg-[#141E33] border border-slate-700/60 text-[#E5E7EB]'
    : 'bg-white border border-slate-200 text-[#0F172A] shadow-xs';
  const subSurfaceClass = isDark
    ? 'bg-[#0F172A] border border-slate-700/50'
    : 'bg-slate-50 border border-slate-200';
  const mutedText = isDark ? 'text-slate-400' : 'text-slate-600';
  const subtleBorder = isDark ? 'border-slate-700/60' : 'border-slate-200';
  const accentText = isDark ? 'text-[#22D3EE]' : 'text-cyan-700';
  const inputClass = isDark
    ? 'bg-[#0B1220] border border-slate-700 text-[#E5E7EB] placeholder:text-slate-500 focus:border-[#22D3EE]'
    : 'bg-white border border-slate-300 text-[#0F172A] placeholder:text-slate-400 focus:border-cyan-600';

  const statusToneClass = (status: CapabilityStatus) => {
    if (status === 'READY') return isDark ? 'text-emerald-300' : 'text-emerald-700';
    if (status === 'NEEDS SETUP') return isDark ? 'text-amber-300' : 'text-amber-700';
    return isDark ? 'text-rose-300' : 'text-rose-700';
  };

  return (
    <div
      className={`rounded-2xl border p-4 sm:p-6 space-y-6 transition-colors duration-200 ${shellClass}`}
    >
      {/* 1. HEADER */}
      <header
        className={`rounded-2xl p-4 sm:p-5 flex flex-col xl:flex-row xl:items-center justify-between gap-4 ${cardClass}`}
      >
        <div className="flex items-center gap-3.5 min-w-0">
          <div
            className={`w-12 h-12 rounded-xl flex items-center justify-center shrink-0 border ${
              isDark ? 'bg-[#0B1220] border-cyan-400/30' : 'bg-slate-50 border-cyan-600/30'
            }`}
          >
            <img
              src={ELFABRIX_LOGO_SRC}
              alt="ElFabriX Command Center logo"
              referrerPolicy="no-referrer"
              className="w-9 h-9 object-contain"
            />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
              <h1 className="text-lg sm:text-xl font-bold tracking-tight">
                ElFabriX Command Center
              </h1>
              <span className={`font-mono text-[11px] font-semibold ${accentText}`}>
                Phase 1 · Sample Data
              </span>
            </div>
            <p className={`text-xs mt-0.5 ${mutedText}`}>
              Project Owner: <strong className={isDark ? 'text-slate-100' : 'text-slate-900'}>Sir Elmer</strong>
              {' · '}Developer &amp; Chief Executive
              {' · '}Asia/Manila
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono tabular-nums">
            <span className={orbState === 'OFFLINE' ? 'text-rose-400' : 'text-emerald-400'}>
              System: {orbState === 'OFFLINE' ? 'Offline' : 'Operational (Sample)'}
            </span>
            <span aria-hidden="true" className={mutedText}>·</span>
            <span>
              Agents: {onlineAgentsCount}/{headAgents.length} Online
            </span>
            <span aria-hidden="true" className={mutedText}>·</span>
            <button
              type="button"
              onClick={() => setLaptopOnline((v) => !v)}
              title="Toggle sample laptop online/offline indicator"
              className={`inline-flex items-center gap-1.5 font-mono transition-colors ${
                laptopOnline
                  ? isDark
                    ? 'text-emerald-300'
                    : 'text-emerald-700'
                  : isDark
                  ? 'text-rose-300'
                  : 'text-rose-700'
              }`}
            >
              <Laptop className="w-3.5 h-3.5" />
              <span>Laptop: {laptopOnline ? 'Online' : 'Offline'}</span>
            </button>
          </div>

          <div className={`text-[11.5px] font-mono tabular-nums ${mutedText}`}>
            {clock.dateLabel} · {clock.timeLabel}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
              aria-label={`Switch to ${isDark ? 'light' : 'dark'} mode`}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 border transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 ${
                isDark
                  ? 'bg-[#0B1220] border-slate-700 text-slate-200 hover:border-cyan-400/60'
                  : 'bg-slate-50 border-slate-300 text-slate-700 hover:border-cyan-600'
              }`}
            >
              {isDark ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
              <span>{isDark ? 'Light' : 'Dark'}</span>
            </button>

            <div className="relative" ref={notifRef}>
              <button
                type="button"
                onClick={() => setNotifOpen((v) => !v)}
                aria-label="Toggle pending notifications"
                className={`px-3 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 border transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 ${
                  isDark
                    ? 'bg-[#0B1220] border-slate-700 text-slate-200 hover:border-cyan-400/60'
                    : 'bg-slate-50 border-slate-300 text-slate-700 hover:border-cyan-600'
                }`}
              >
                <Bell className="w-3.5 h-3.5" />
                <span className="tabular-nums font-mono">{pendingApprovalsCount}</span>
              </button>

              {notifOpen && (
                <div
                  className={`absolute right-0 mt-2 w-80 rounded-xl p-3 z-30 shadow-xl ${cardClass}`}
                >
                  <div className={`flex items-center justify-between pb-2 border-b ${subtleBorder}`}>
                    <span className="text-xs font-semibold">Pending Notifications</span>
                    <button
                      type="button"
                      onClick={() => setNotifOpen(false)}
                      aria-label="Close notifications"
                      className={mutedText}
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="mt-2 space-y-2 max-h-64 overflow-y-auto text-xs">
                    {pendingApprovals.length === 0 ? (
                      <p className={mutedText}>No pending approval alerts right now.</p>
                    ) : (
                      pendingApprovals.map((item) => (
                        <div key={item.id} className={`rounded-lg p-2.5 ${subSurfaceClass}`}>
                          <p className="font-semibold">{item.requestedAction}</p>
                          <p className={`text-[11px] mt-0.5 ${mutedText}`}>
                            {item.requestingAgent} · {item.category} · {item.expiresIn}
                          </p>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* 2. INTERACTIVE ELFABRIX DISPLAY */}
      <section className={`rounded-2xl p-6 sm:p-8 ${cardClass}`}>
        <div className="flex flex-col items-center gap-5">
          <div className="text-center max-w-2xl space-y-1">
            <p className={`text-xs font-mono ${accentText}`}>
              {greeting}, Sir Elmer · Primary AI Assistant &amp; Multi-Agent Orchestrator
            </p>
            <p className={`text-sm leading-relaxed ${isDark ? 'text-slate-200' : 'text-slate-700'}`}>
              {lastReply}
            </p>
          </div>

          <ElFabriXOrb
            state={orbState}
            isDark={isDark}
            reducedMotion={reducedMotion}
            activeOperation={activeOperation}
            micActive={micActive}
            onToggleListen={handleToggleMic}
          />

          {/* Voice & Privacy Controls */}
          <div className="flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={handleToggleMic}
              className={`px-4 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 ${
                micActive
                  ? 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                  : 'bg-[#22D3EE] text-slate-950 hover:brightness-110'
              }`}
            >
              {micActive ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
              <span>{micActive ? 'Stop & send' : 'Tap to talk'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                if (!isMuted) stopAudioPlayback();
                setIsMuted((m) => !m);
              }}
              className={`px-4 py-2 rounded-xl text-xs font-medium inline-flex items-center gap-2 border whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 ${
                isDark
                  ? 'bg-[#0B1220] border-slate-700 text-slate-200 hover:border-cyan-400/60'
                  : 'bg-slate-50 border-slate-300 text-slate-800 hover:border-cyan-600'
              }`}
            >
              {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              <span>{isMuted ? 'Unmute voice' : 'Mute voice'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                void speakText(lastReply);
              }}
              disabled={isMuted || isOrbProcessing}
              className={`px-4 py-2 rounded-xl text-xs font-medium inline-flex items-center gap-2 border whitespace-nowrap shrink-0 transition-colors disabled:opacity-45 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 ${
                isDark
                  ? 'bg-[#0B1220] border-slate-700 text-slate-200 hover:border-cyan-400/60'
                  : 'bg-slate-50 border-slate-300 text-slate-800 hover:border-cyan-600'
              }`}
            >
              <Volume2 className="w-4 h-4" />
              <span>Speak reply</span>
            </button>

            <select
              aria-label="Orb reply language"
              value={voiceLanguage}
              onChange={(e) => setVoiceLanguage(e.target.value as 'English' | 'Filipino' | 'Taglish')}
              className={`px-3 py-2 rounded-xl text-xs font-medium focus:outline-none ${inputClass}`}
            >
              <option value="Taglish">Taglish</option>
              <option value="English">English</option>
              <option value="Filipino">Filipino</option>
            </select>

            <button
              type="button"
              onClick={handleStopOperation}
              className={`px-4 py-2 rounded-xl text-xs font-medium inline-flex items-center gap-2 border whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400 ${
                isDark
                  ? 'bg-rose-500/10 border-rose-400/40 text-rose-200 hover:bg-rose-500/20'
                  : 'bg-rose-50 border-rose-300 text-rose-700 hover:bg-rose-100'
              }`}
            >
              <Square className="w-3.5 h-3.5 fill-current" />
              <span>Stop operation</span>
            </button>
          </div>

          {/* Direct Orb Instruction Input */}
          <form onSubmit={handleSubmitQuickOrb} className="w-full max-w-2xl flex gap-2">
            <input
              type="text"
              value={orbQuickInput}
              onChange={(e) => setOrbQuickInput(e.target.value)}
              disabled={isOrbProcessing}
              placeholder="Ask or instruct the Orb directly (e.g., “What’s on my schedule today?” or “Add reminder check VPS at 4 PM”)…"
              aria-label="Ask or instruct the ElFabriX Orb"
              className={`flex-1 h-10 rounded-xl px-4 text-xs focus:outline-none focus:ring-2 focus:ring-cyan-400/40 disabled:opacity-50 ${inputClass}`}
            />
            <button
              type="submit"
              disabled={!orbQuickInput.trim() || isOrbProcessing}
              className="h-10 px-4 rounded-xl text-xs font-semibold bg-[#22D3EE] text-slate-950 hover:brightness-110 disabled:opacity-40 disabled:cursor-not-allowed inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{isOrbProcessing ? 'Thinking…' : 'Ask Orb'}</span>
            </button>
          </form>

          {orbError && (
            <div className="w-full max-w-2xl rounded-xl border border-rose-400/40 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-200 flex items-center justify-between gap-2">
              <span>{orbError}</span>
              <button
                type="button"
                onClick={() => setOrbError(null)}
                aria-label="Dismiss error"
                className="text-rose-300 hover:text-white shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Live Captions & Microphone Privacy Notice */}
          <div className={`w-full max-w-2xl rounded-xl px-4 py-2.5 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${subSurfaceClass}`}>
            <span className="min-w-0 truncate">{caption}</span>
            <span className={`font-mono text-[11px] shrink-0 ${micActive ? 'text-emerald-400' : mutedText}`}>
              Mic: {micActive ? 'Listening' : 'Off (Privacy Guard)'}
            </span>
          </div>

          {/* Orb Conversation Transcript */}
          {orbConversation.length > 0 && (
            <div className={`w-full max-w-2xl rounded-xl p-3.5 space-y-2.5 ${subSurfaceClass}`}>
              <div className="flex items-center justify-between gap-2">
                <span className={`text-[11px] font-mono font-semibold ${accentText}`}>
                  Orb Conversation ({orbConversation.length})
                </span>
                <button
                  type="button"
                  onClick={() => setOrbConversation([])}
                  className={`text-[11px] hover:underline ${mutedText}`}
                >
                  Clear thread
                </button>
              </div>
              <div className="space-y-2 max-h-56 overflow-y-auto pr-1 text-xs">
                {orbConversation.map((msg) => (
                  <div
                    key={msg.id}
                    className={`rounded-lg px-3 py-2 ${
                      msg.role === 'user'
                        ? isDark
                          ? 'bg-cyan-500/12 border border-cyan-400/25 ml-6'
                          : 'bg-cyan-50 border border-cyan-200 ml-6'
                        : isDark
                        ? 'bg-[#141E33] border border-slate-700/60 mr-6'
                        : 'bg-white border border-slate-200 mr-6'
                    }`}
                  >
                    <div className={`flex items-center justify-between gap-2 text-[10.5px] font-mono mb-0.5 ${mutedText}`}>
                      <span>
                        {msg.role === 'user'
                          ? `Sir Elmer${msg.viaVoice ? ' · Voice' : ''}`
                          : 'ElFabriX Orb'}
                      </span>
                      <span className="tabular-nums">{msg.time}</span>
                    </div>
                    <p className="leading-relaxed">{msg.text}</p>
                    {msg.summary && (
                      <p className={`text-[10.5px] font-mono mt-1 ${accentText}`}>
                        {msg.summary}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Operational State Preview Switcher (8 states) */}
          <div className="w-full max-w-4xl pt-3 border-t border-slate-500/20 flex flex-wrap items-center justify-center gap-1.5">
            <span className={`text-[11px] mr-1 ${mutedText}`}>State preview:</span>
            {ORB_STATES.map((meta) => {
              const active = orbState === meta.state;
              return (
                <button
                  key={meta.state}
                  type="button"
                  onClick={() => {
                    clearScheduledTimers();
                    if (meta.state !== 'LISTENING' && micActive) {
                      recognitionRef.current?.stop();
                      setMicActive(false);
                    }
                    setOrbState(meta.state);
                    setActiveOperation(meta.description);
                  }}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-mono whitespace-nowrap shrink-0 transition-colors border ${
                    active
                      ? isDark
                        ? 'bg-[#22D3EE]/18 border-[#22D3EE] text-[#22D3EE] font-semibold'
                        : 'bg-cyan-50 border-cyan-600 text-cyan-800 font-semibold'
                      : isDark
                      ? 'bg-transparent border-slate-700/70 text-slate-400 hover:text-slate-200'
                      : 'bg-transparent border-slate-200 text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {meta.label}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* 3. COMMAND CENTER */}
      <section className={`rounded-2xl p-5 space-y-4 ${cardClass}`}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold">Command Center</h2>
            <p className={`text-xs mt-0.5 ${mutedText}`}>
              Route instructions to a specific head agent or broadcast to all. Sensitive actions automatically pause for approval.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setHistoryOpen((v) => !v)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 border whitespace-nowrap shrink-0 self-start sm:self-auto ${
              isDark
                ? 'bg-[#0B1220] border-slate-700 text-slate-200 hover:border-cyan-400/60'
                : 'bg-slate-50 border-slate-300 text-slate-700 hover:border-cyan-600'
            }`}
          >
            <History className="w-3.5 h-3.5" />
            <span>History ({commandHistory.length})</span>
          </button>
        </div>

        <form onSubmit={handleSubmitCommand} className="space-y-3">
          <div className="flex flex-col lg:flex-row gap-2.5">
            <input
              type="text"
              value={commandText}
              onChange={(e) => setCommandText(e.target.value)}
              placeholder="Enter command for ElFabriX (e.g., “Summarize IT server health” or “Send email reply to partner”)…"
              aria-label="ElFabriX command input"
              className={`flex-1 h-11 rounded-xl px-4 text-sm focus:outline-none focus:ring-2 focus:ring-cyan-400/40 ${inputClass}`}
            />

            <select
              aria-label="Select target agent"
              disabled={sendToAll}
              value={targetAgent}
              onChange={(e) => setTargetAgent(e.target.value as CommandTarget)}
              className={`h-11 rounded-xl px-3 text-xs font-medium focus:outline-none disabled:opacity-45 ${inputClass}`}
            >
              <option value="auto">ElFabriX (Auto-route)</option>
              <option value="admin">Admin Agent</option>
              <option value="finance">Finance Agent</option>
              <option value="marketing">Marketing Agent</option>
              <option value="it">IT Agent</option>
            </select>

            <button
              type="submit"
              disabled={!commandText.trim()}
              className="h-11 px-5 rounded-xl text-xs font-semibold bg-[#22D3EE] text-slate-950 hover:brightness-110 disabled:opacity-40 disabled:cursor-not-allowed inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 transition-all"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Send</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
            <label className="inline-flex items-center gap-2 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={sendToAll}
                onChange={(e) => setSendToAll(e.target.checked)}
                className="rounded border-slate-500 accent-[#22D3EE]"
              />
              <span>Send to All Head Agents</span>
            </label>

            <div className="flex flex-wrap items-center gap-2">
              {commandFeedback && (
                <span className={`text-xs font-mono ${accentText}`}>{commandFeedback}</span>
              )}
              <button
                type="button"
                onClick={handleToggleMic}
                className={`inline-flex items-center gap-1.5 text-xs font-medium ${
                  micActive ? 'text-emerald-400' : mutedText
                } hover:underline`}
              >
                <Mic className="w-3.5 h-3.5" />
                <span>{micActive ? 'Stop mic' : 'Voice command'}</span>
              </button>
            </div>
          </div>
        </form>

        {historyOpen && (
          <div className={`rounded-xl p-3.5 space-y-2 ${subSurfaceClass}`}>
            <p className={`text-xs font-semibold ${mutedText}`}>Recent Command History</p>
            <div className={`divide-y ${subtleBorder}`}>
              {commandHistory.map((item) => (
                <div key={item.id} className="py-2 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                  <div className="min-w-0">
                    <span className="font-medium">{item.text}</span>
                    <span className={`ml-2 text-[11px] ${mutedText}`}>
                      → {item.target} · {item.outcome}
                    </span>
                  </div>
                  <span className={`font-mono text-[11px] tabular-nums shrink-0 ${mutedText}`}>
                    {item.time}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* 4. HEAD AGENT MONITOR (4 Cards) */}
      <section className="space-y-3">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="text-base font-semibold">Head Agent Monitor</h2>
          <span className={`text-xs font-mono ${mutedText}`}>
            Click a card to target in Command Center · Sample status
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          {headAgents.map((agent) => {
            const isSelected = !sendToAll && targetAgent === agent.id;
            const highlighted = agent.isExecuting || isSelected;
            return (
              <button
                key={agent.id}
                type="button"
                onClick={() => {
                  setSendToAll(false);
                  setTargetAgent(agent.id);
                  setCommandFeedback(`Targeting ${agent.name} in Command Center.`);
                }}
                className={`text-left rounded-2xl p-5 flex flex-col justify-between gap-3 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 ${cardClass} ${
                  agent.isExecuting
                    ? isDark
                      ? 'ring-1 ring-[#22D3EE] border-[#22D3EE]/70'
                      : 'ring-1 ring-cyan-600 border-cyan-600'
                    : isSelected
                    ? isDark
                      ? 'border-cyan-400/50'
                      : 'border-cyan-500'
                    : ''
                }`}
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-sm">{agent.name}</span>
                    <span
                      className={`font-mono text-[11px] font-semibold ${
                        agent.status === 'Online'
                          ? isDark
                            ? 'text-emerald-300'
                            : 'text-emerald-700'
                          : isDark
                          ? 'text-rose-300'
                          : 'text-rose-700'
                      }`}
                    >
                      {agent.status}
                    </span>
                  </div>
                  <p className={`text-[11px] ${mutedText}`}>{agent.role}</p>
                  <p className="text-xs leading-relaxed pt-1">{agent.currentTask}</p>
                </div>

                <div className="space-y-2 pt-2">
                  <div className="flex items-center justify-between text-[11px] font-mono tabular-nums">
                    <span className={highlighted ? accentText : mutedText}>
                      {agent.isExecuting ? 'Executing now' : 'Standing by'}
                    </span>
                    <span>{agent.progress}%</span>
                  </div>
                  <div className={`h-1.5 w-full rounded-full overflow-hidden ${isDark ? 'bg-slate-800' : 'bg-slate-200'}`}>
                    <div
                      className="h-full rounded-full bg-[#22D3EE] transition-all duration-300"
                      style={{ width: `${agent.progress}%` }}
                    />
                  </div>
                  <div className={`flex items-center justify-between text-[11px] font-mono tabular-nums pt-1 border-t ${subtleBorder} ${mutedText}`}>
                    <span>{agent.assignedTasks} tasks</span>
                    <span>{agent.lastActivity}</span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* 5. TODAY'S SCHEDULE AND PENDING APPROVALS */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-stretch">
        {/* Today's Schedule */}
        <section className={`rounded-2xl p-5 flex flex-col gap-3 ${cardClass}`}>
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold flex items-center gap-2">
              <Calendar className={`w-4 h-4 ${accentText}`} />
              Today&apos;s Schedule
            </h2>
            <span className={`text-[11px] font-mono ${mutedText}`}>Asia/Manila · Sample</span>
          </div>

          <div className={`divide-y ${subtleBorder}`}>
            {schedule.map((item) => (
              <label
                key={item.id}
                className="flex items-start gap-3 py-3 cursor-pointer select-none"
              >
                <input
                  type="checkbox"
                  checked={item.completed}
                  onChange={() =>
                    setSchedule((prev) =>
                      prev.map((s) => (s.id === item.id ? { ...s, completed: !s.completed } : s))
                    )
                  }
                  className="mt-1 rounded accent-[#22D3EE]"
                />
                <div className="flex-1 min-w-0">
                  <p className={`text-xs font-medium ${item.completed ? 'line-through opacity-55' : ''}`}>
                    {item.title}
                  </p>
                  <p className={`text-[11px] font-mono mt-0.5 tabular-nums ${mutedText}`}>
                    {item.time} · {item.kind} · {item.owner}
                  </p>
                </div>
              </label>
            ))}
          </div>
        </section>

        {/* Pending Approvals */}
        <section className={`rounded-2xl p-5 flex flex-col gap-3 ${cardClass}`}>
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold flex items-center gap-2">
              <ShieldCheck className={`w-4 h-4 ${pendingApprovalsCount > 0 ? 'text-amber-400' : accentText}`} />
              Pending Approvals
            </h2>
            <span className={`text-[11px] font-mono tabular-nums ${pendingApprovalsCount > 0 ? 'text-amber-400' : mutedText}`}>
              {pendingApprovalsCount} pending
            </span>
          </div>

          <div className="space-y-3">
            {approvals.map((item) => (
              <div key={item.id} className={`rounded-xl p-3.5 space-y-2 ${subSurfaceClass}`}>
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="text-xs font-semibold">{item.requestedAction}</p>
                  <span
                    className={`font-mono text-[11px] font-semibold ${
                      item.status === 'Approved'
                        ? 'text-emerald-400'
                        : item.status === 'Rejected'
                        ? 'text-rose-400'
                        : 'text-amber-400'
                    }`}
                  >
                    {item.status}
                  </span>
                </div>
                <p className={`text-[11px] font-mono ${mutedText}`}>
                  {item.requestingAgent} · {item.category} · {item.requestedAt} · {item.expiresIn}
                </p>
                <p className={`text-xs leading-relaxed ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
                  {item.details}
                </p>

                {item.status === 'Pending' && (
                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => handleApprovalDecision(item.id, 'Approved')}
                      className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-500/20 border border-emerald-400/50 text-emerald-300 hover:bg-emerald-500/30 inline-flex items-center gap-1"
                    >
                      <Check className="w-3.5 h-3.5" />
                      Approve
                    </button>
                    <button
                      type="button"
                      onClick={() => handleApprovalDecision(item.id, 'Rejected')}
                      className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-rose-500/15 border border-rose-400/45 text-rose-300 hover:bg-rose-500/25 inline-flex items-center gap-1"
                    >
                      <X className="w-3.5 h-3.5" />
                      Reject
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* 6. TASK LIBRARY (Modules A–O) */}
      <section className={`rounded-2xl p-5 space-y-4 ${cardClass}`}>
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold">Task Library (Modules A–O)</h2>
            <p className={`text-xs mt-0.5 ${mutedText}`}>
              Select any capability tile to expand its details directly inside the dashboard.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className={`w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 ${mutedText}`} />
              <input
                type="search"
                value={moduleSearch}
                onChange={(e) => setModuleSearch(e.target.value)}
                placeholder="Search modules..."
                className={`h-9 pl-8 pr-3 rounded-lg text-xs w-48 focus:outline-none ${inputClass}`}
              />
            </div>

            <div className={`flex items-center gap-1 p-1 rounded-lg border ${subtleBorder}`}>
              {(['All', 'READY', 'NEEDS SETUP', 'NOT POSSIBLE'] as const).map((status) => (
                <button
                  key={status}
                  type="button"
                  onClick={() => setModuleFilter(status)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors ${
                    moduleFilter === status
                      ? 'bg-[#22D3EE] text-slate-950 font-semibold'
                      : mutedText
                  }`}
                >
                  {status === 'All' ? 'All' : status}
                </button>
              ))}
            </div>
          </div>
        </div>

        {filteredModules.length === 0 ? (
          <p className={`text-xs py-6 text-center ${mutedText}`}>
            No modules match your search filter.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
            {filteredModules.map((mod) => {
              const expanded = expandedModuleCode === mod.code;
              return (
                <div
                  key={mod.code}
                  className={`rounded-xl border transition-colors ${subSurfaceClass} ${
                    expanded ? (isDark ? 'md:col-span-2 xl:col-span-3 border-[#22D3EE]/60' : 'md:col-span-2 xl:col-span-3 border-cyan-600') : ''
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setExpandedModuleCode(expanded ? null : mod.code)}
                    aria-expanded={expanded}
                    className="w-full text-left p-4 flex items-start justify-between gap-3"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-x-2 text-[11px] font-mono">
                        <span className={`font-bold ${accentText}`}>Module {mod.code}</span>
                        <span aria-hidden="true" className={mutedText}>·</span>
                        <span className={`font-semibold ${statusToneClass(mod.status)}`}>
                          {mod.status}
                        </span>
                        <span aria-hidden="true" className={mutedText}>·</span>
                        <span className={mutedText}>{mod.owner}</span>
                      </div>
                      <h3 className="text-sm font-semibold">{mod.name}</h3>
                      <p className={`text-xs leading-relaxed ${mutedText}`}>{mod.summary}</p>
                    </div>
                    {expanded ? (
                      <ChevronUp className={`w-4 h-4 shrink-0 mt-1 ${accentText}`} />
                    ) : (
                      <ChevronDown className={`w-4 h-4 shrink-0 mt-1 ${mutedText}`} />
                    )}
                  </button>

                  {expanded && (
                    <div className={`px-4 pb-4 pt-3 border-t ${subtleBorder} grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 text-xs`}>
                      <div className="space-y-1">
                        <p className={`font-mono text-[11px] uppercase tracking-wider ${mutedText}`}>
                          Available Operations
                        </p>
                        <ul className="space-y-1">
                          {mod.operations.map((op) => (
                            <li key={op} className="flex items-start gap-1.5">
                              <span className={accentText}>›</span>
                              <span>{op}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                      <div className="space-y-2">
                        <div>
                          <p className={`font-mono text-[11px] uppercase tracking-wider ${mutedText}`}>
                            Current Tasks
                          </p>
                          <p className="mt-1">{mod.currentTasks.join(' · ')}</p>
                        </div>
                        <div>
                          <p className={`font-mono text-[11px] uppercase tracking-wider ${mutedText}`}>
                            Recent Activity
                          </p>
                          <p className="mt-1">{mod.recentActivity.join(' · ')}</p>
                        </div>
                        <div>
                          <p className={`font-mono text-[11px] uppercase tracking-wider ${mutedText}`}>
                            Connected Services
                          </p>
                          <p className="mt-1">{mod.connectedServices.join(' · ')}</p>
                        </div>
                      </div>
                      <div className="space-y-2">
                        <div>
                          <p className={`font-mono text-[11px] uppercase tracking-wider ${mutedText}`}>
                            Configuration &amp; Permissions
                          </p>
                          <p className="mt-1">{mod.permissions}</p>
                        </div>
                        <div>
                          <p className={`font-mono text-[11px] uppercase tracking-wider ${mutedText}`}>
                            Required Setup
                          </p>
                          <p className={`mt-1 ${isDark ? 'text-amber-200' : 'text-amber-800'}`}>
                            {mod.requiredSetup}
                          </p>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* 7. COLLAPSIBLE ACTIVITY LOG & SETTINGS */}
      <div className="space-y-3">
        {/* Activity Log */}
        <section className={`rounded-2xl overflow-hidden ${cardClass}`}>
          <button
            type="button"
            onClick={() => setActivityOpen((v) => !v)}
            aria-expanded={activityOpen}
            className="w-full p-5 flex items-center justify-between gap-3 text-left"
          >
            <div>
              <h2 className="text-base font-semibold">Activity Log</h2>
              <p className={`text-xs mt-0.5 ${mutedText}`}>
                Commands, agent actions, approvals, integrations, and errors · Never logs plaintext credentials
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <span className={`font-mono text-xs tabular-nums ${mutedText}`}>{logs.length}</span>
              {activityOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </div>
          </button>

          {activityOpen && (
            <div className={`px-5 pb-5 pt-3 border-t space-y-3 ${subtleBorder}`}>
              <div className="flex flex-wrap items-center gap-1.5">
                {(['All', 'Commands', 'Agents', 'Approvals', 'Integrations', 'Errors'] as const).map(
                  (kind) => (
                    <button
                      key={kind}
                      type="button"
                      onClick={() => setLogFilter(kind)}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-medium ${
                        logFilter === kind
                          ? 'bg-[#22D3EE] text-slate-950 font-semibold'
                          : mutedText
                      }`}
                    >
                      {kind}
                    </button>
                  )
                )}
              </div>

              <div className={`divide-y ${subtleBorder}`}>
                {filteredLogs.length === 0 ? (
                  <p className={`py-4 text-xs ${mutedText}`}>No entries for this filter.</p>
                ) : (
                  filteredLogs.map((entry) => (
                    <div
                      key={entry.id}
                      className="py-2.5 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-1"
                    >
                      <div className="min-w-0">
                        <span className={`font-mono text-[11px] mr-2 ${accentText}`}>{entry.kind}</span>
                        <span className="font-semibold">{entry.actor}:</span>{' '}
                        <span>{entry.message}</span>
                      </div>
                      <span className={`font-mono text-[11px] tabular-nums shrink-0 ${mutedText}`}>
                        {entry.source} · {entry.time}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </section>

        {/* Settings */}
        <section className={`rounded-2xl overflow-hidden ${cardClass}`}>
          <button
            type="button"
            onClick={() => setSettingsOpen((v) => !v)}
            aria-expanded={settingsOpen}
            className="w-full p-5 flex items-center justify-between gap-3 text-left"
          >
            <div>
              <h2 className="text-base font-semibold">Settings</h2>
              <p className={`text-xs mt-0.5 ${mutedText}`}>
                Connected apps, least-privilege agent permissions, security gates, notifications, voice, and display
              </p>
            </div>
            {settingsOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>

          {settingsOpen && (
            <div className={`px-5 pb-5 pt-4 border-t grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 text-xs ${subtleBorder}`}>
              {/* Security & Approval Rules */}
              <div className="space-y-2.5">
                <h3 className="font-semibold flex items-center gap-1.5">
                  <Lock className={`w-3.5 h-3.5 ${accentText}`} />
                  Security &amp; Approvals
                </h3>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={requireApprovalExternal}
                    onChange={(e) => setRequireApprovalExternal(e.target.checked)}
                    className="accent-[#22D3EE]"
                  />
                  <span>Require approval for external emails &amp; posts</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={requireApprovalDelete}
                    onChange={(e) => setRequireApprovalDelete(e.target.checked)}
                    className="accent-[#22D3EE]"
                  />
                  <span>Require approval before deleting files/records</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={requireApprovalVault}
                    onChange={(e) => setRequireApprovalVault(e.target.checked)}
                    className="accent-[#22D3EE]"
                  />
                  <span>Isolate password vault from email/social agents</span>
                </label>
              </div>

              {/* Voice & Language */}
              <div className="space-y-2.5">
                <h3 className="font-semibold">Voice &amp; Notifications</h3>
                <div className="space-y-1">
                  <label className={`block text-[11px] ${mutedText}`}>Preferred Language</label>
                  <select
                    value={voiceLanguage}
                    onChange={(e) =>
                      setVoiceLanguage(e.target.value as 'English' | 'Filipino' | 'Taglish')
                    }
                    className={`w-full h-9 rounded-lg px-2.5 text-xs focus:outline-none ${inputClass}`}
                  >
                    <option value="English">English</option>
                    <option value="Filipino">Filipino</option>
                    <option value="Taglish">Taglish</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className={`block text-[11px] ${mutedText}`}>
                    Speech Rate: {speechRate.toFixed(1)}x
                  </label>
                  <input
                    type="range"
                    min="0.8"
                    max="1.4"
                    step="0.1"
                    value={speechRate}
                    onChange={(e) => setSpeechRate(Number(e.target.value))}
                    className="w-full accent-[#22D3EE]"
                  />
                </div>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={notifyApprovals}
                    onChange={(e) => setNotifyApprovals(e.target.checked)}
                    className="accent-[#22D3EE]"
                  />
                  <span>Highlight pending approval requests</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={notifyTelegram}
                    onChange={(e) => setNotifyTelegram(e.target.checked)}
                    className="accent-[#22D3EE]"
                  />
                  <span>Telegram alerts (requires Phase 3 pairing)</span>
                </label>
              </div>

              {/* Dashboard & Integrations */}
              <div className="space-y-2.5">
                <h3 className="font-semibold">Display &amp; Connected Apps</h3>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={reducedMotion}
                    onChange={(e) => setReducedMotion(e.target.checked)}
                    className="accent-[#22D3EE]"
                  />
                  <span>Reduced motion (pause orb animations)</span>
                </label>
                <p className={mutedText}>
                  Connected: Web Dashboard (Sample) · Pending: Hostinger Bridge, Telegram Bot, Gmail, Google Calendar, Google Drive, 1Password/Bitwarden.
                </p>
                {onOpenWorkspace && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => onOpenWorkspace('applications')}
                      className={`px-2.5 py-1 rounded-md border text-[11px] ${subtleBorder} hover:border-cyan-400`}
                    >
                      Multi-Agent Studio
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenWorkspace('agent-application')}
                      className={`px-2.5 py-1 rounded-md border text-[11px] ${subtleBorder} hover:border-cyan-400`}
                    >
                      Agent Studio
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenWorkspace('app-application')}
                      className={`px-2.5 py-1 rounded-md border text-[11px] ${subtleBorder} hover:border-cyan-400`}
                    >
                      App Studio
                    </button>
                  </div>
                )}
              </div>

              {/* Least-Privilege Agent Permissions */}
              <div className={`md:col-span-2 lg:col-span-3 pt-3 border-t ${subtleBorder}`}>
                <p className={`font-mono text-[11px] uppercase tracking-wider mb-2 ${mutedText}`}>
                  Agent Authority &amp; Permissions (Levels 1–4)
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  {AUTHORITY_LEVELS.map((lvl) => (
                    <div key={lvl.level} className={`rounded-lg p-3 ${subSurfaceClass}`}>
                      <p className={`font-mono text-[11px] ${accentText}`}>{lvl.level}</p>
                      <p className="font-semibold text-xs mt-0.5">{lvl.name}</p>
                      <p className={`text-[11px] ${mutedText}`}>{lvl.title}</p>
                      <p className={`text-[11px] mt-1 ${mutedText}`}>{lvl.summary}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </section>

        {/* Collapsible Phase 1 Report & Official Identity */}
        <section className={`rounded-2xl overflow-hidden ${cardClass}`}>
          <button
            type="button"
            onClick={() => setReportOpen((v) => !v)}
            aria-expanded={reportOpen}
            className="w-full p-5 flex items-center justify-between gap-3 text-left"
          >
            <div>
              <h2 className="text-base font-semibold">Phase 1 Development Report &amp; Approval Gate</h2>
              <p className={`text-xs mt-0.5 ${mutedText}`}>
                Completed, Operational, Failed, Pending, Required from Sir Elmer, Cost, and Next Phase
              </p>
            </div>
            {reportOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>

          {reportOpen && (
            <div className={`px-5 pb-5 pt-4 border-t grid grid-cols-1 md:grid-cols-2 gap-4 text-xs ${subtleBorder}`}>
              <div className="space-y-2">
                <p className="font-semibold text-emerald-400">1. Completed &amp; 2. Operational</p>
                <ul className="space-y-1">
                  {PHASE_1_REPORT.completed.map((item) => (
                    <li key={item} className="flex items-start gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
                <p className={`pt-1 ${mutedText}`}>
                  <strong className={isDark ? 'text-slate-200' : 'text-slate-800'}>3. Failed:</strong>{' '}
                  {PHASE_1_REPORT.failed.join(' ')}
                </p>
              </div>
              <div className="space-y-2">
                <p className="font-semibold text-amber-400">4. Pending &amp; 5. Required from Sir Elmer</p>
                <ul className="space-y-1">
                  {[...PHASE_1_REPORT.pending, ...PHASE_1_REPORT.requiredFromOwner].map((item) => (
                    <li key={item} className="flex items-start gap-1.5">
                      <span className="text-amber-400">›</span>
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
                <p className={`pt-1 ${mutedText}`}>
                  <strong className={isDark ? 'text-slate-200' : 'text-slate-800'}>6. Cost:</strong>{' '}
                  {PHASE_1_REPORT.cost}
                </p>
                <p className={mutedText}>
                  <strong className={isDark ? 'text-slate-200' : 'text-slate-800'}>7. Next Phase:</strong>{' '}
                  {PHASE_1_REPORT.nextPhase}
                </p>
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Official System Statement Footer */}
      <footer className={`text-center py-4 border-t text-xs space-y-1 ${subtleBorder} ${mutedText}`}>
        <p className={`font-semibold tracking-wide ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
          ELFABRIX COMMAND CENTER
        </p>
        <p>Developed and led by Sir Elmer — Developer &amp; Chief Executive.</p>
        <p className={`font-mono text-[11px] ${accentText}`}>
          One central intelligence · Multiple specialized agents · One unified control system
        </p>
      </footer>
    </div>
  );
}
