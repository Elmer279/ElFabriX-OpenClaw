import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  ArrowLeft,
  Calendar as CalendarIcon,
  Check,
  ChevronLeft,
  ChevronRight,
  FileSpreadsheet,
  FileText,
  Link2,
  Loader2,
  Maximize2,
  MessageSquare,
  NotebookPen,
  PanelRightClose,
  PanelRightOpen,
  Paperclip,
  Pin,
  Plus,
  Search,
  Send,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { INITIAL_HEAD_AGENTS, type HeadAgentId } from '../data/elfabrixCommandData';
import {
  buildChatAttachmentFromFile,
  buildGoogleSheetAttachment,
  CHAT_ATTACHMENT_ACCEPT,
  CHAT_ATTACHMENT_KIND_LABEL,
  type ChatAttachment,
} from '../utils/chatAttachment';
import { CalendarDatePicker } from './CalendarDatePicker';
import {
  createCalendarEvent,
  createWorkspaceNote,
  deleteCalendarEvent,
  deleteWorkspaceNote,
  listCalendarEvents,
  listWorkspaceNotes,
  toggleCalendarEventCompleted,
  toggleWorkspaceNotePinned,
  updateWorkspaceNote,
  type CalendarEventCategory,
  type CalendarEventRecord,
  type WorkspaceNoteRecord,
} from '../services/firebaseDb';
import { auth, googleSignIn } from '../services/googleAuth';
import { TelegramChatPanel } from './TelegramChatPanel';
import { ALSteinChatPanel } from './ALSteinChatPanel';

export type InternalChatTab = 'chat' | 'alstein' | 'calendar' | 'notes' | 'telegram';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  time: string;
  agentLabel?: string;
  summary?: string;
  attachments?: ChatAttachment[];
}

interface InternalChatWorkspaceViewProps {
  initialTab?: InternalChatTab;
  operatorName?: string;
  onBack: () => void;
  onToast?: (message: string) => void;
  onOpenTelegramSetup?: () => void;
}

const LOCAL_CALENDAR_KEY = 'elfabrix-internal-calendar-v1';
const LOCAL_NOTES_KEY = 'elfabrix-internal-notes-v1';

const CATEGORY_DOT: Record<CalendarEventCategory, string> = {
  Meeting: 'bg-sky-400',
  Task: 'bg-emerald-400',
  Reminder: 'bg-amber-400',
  Release: 'bg-violet-400',
};

const CATEGORY_BADGE: Record<CalendarEventCategory, string> = {
  Meeting: 'bg-sky-500/15 border-sky-400/35 text-sky-300',
  Task: 'bg-emerald-500/15 border-emerald-400/35 text-emerald-300',
  Reminder: 'bg-amber-500/15 border-amber-400/35 text-amber-300',
  Release: 'bg-violet-500/15 border-violet-400/35 text-violet-300',
};

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function formatDateKey(year: number, monthIndex: number, day: number): string {
  const m = String(monthIndex + 1).padStart(2, '0');
  const d = String(day).padStart(2, '0');
  return `${year}-${m}-${d}`;
}

function todayDateKey(): string {
  const now = new Date();
  return formatDateKey(now.getFullYear(), now.getMonth(), now.getDate());
}

function nowTimeLabel(): string {
  return new Intl.DateTimeFormat('en-PH', {
    timeZone: 'Asia/Manila',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(new Date());
}

function readLocalJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function InternalChatWorkspaceView({
  initialTab = 'chat',
  operatorName = 'Sir Elmer',
  onBack,
  onToast,
  onOpenTelegramSetup,
}: InternalChatWorkspaceViewProps) {
  const [activeTab, setActiveTab] = useState<InternalChatTab>(initialTab);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  // Auth for Firestore sync
  const [user, setUser] = useState<User | null>(() => auth.currentUser);
  const [authReady, setAuthReady] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);

  useEffect(() => {
    return onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
    });
  }, []);

  const handleSignIn = async () => {
    setAuthBusy(true);
    try {
      await googleSignIn();
      onToast?.('Signed in — Calendar & Notes synced to your database.');
    } catch {
      onToast?.('Google sign-in was cancelled.');
    } finally {
      setAuthBusy(false);
    }
  };

  /* ───────────── Internal Chat State ───────────── */
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome-1',
      role: 'assistant',
      agentLabel: 'ElFabriX Orb',
      time: nowTimeLabel(),
      text: `Ready for your command, ${operatorName}. Ask anything, route instructions to any head agent, or use Calendar and Notes right beside this chat.`,
    },
  ]);
  const [chatInput, setChatInput] = useState('');
  const [targetAgent, setTargetAgent] = useState<'auto' | 'all' | HeadAgentId>('auto');
  const [language, setLanguage] = useState<'Taglish' | 'English' | 'Filipino'>('Taglish');
  const [sending, setSending] = useState(false);
  const [sendingTelegram, setSendingTelegram] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const [showSidePanels, setShowSidePanels] = useState(true);
  const [pendingAttachments, setPendingAttachments] = useState<ChatAttachment[]>([]);
  const [attaching, setAttaching] = useState(false);
  const [attachMenuOpen, setAttachMenuOpen] = useState(false);
  const [showSheetLinkInput, setShowSheetLinkInput] = useState(false);
  const [sheetLinkUrl, setSheetLinkUrl] = useState('');
  const [sheetLinkError, setSheetLinkError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const attachMenuRef = useRef<HTMLDivElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending]);

  useEffect(() => {
    if (!attachMenuOpen) return;
    const handleOutside = (event: MouseEvent) => {
      if (attachMenuRef.current && !attachMenuRef.current.contains(event.target as Node)) {
        setAttachMenuOpen(false);
        setShowSheetLinkInput(false);
        setSheetLinkError(null);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [attachMenuOpen]);

  const handleFilesSelected = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = event.target.files;
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList).slice(0, 6);
    event.target.value = '';
    setAttachMenuOpen(false);
    setAttaching(true);
    setChatError(null);

    try {
      const parsed: ChatAttachment[] = [];
      for (const file of files) {
        const attachment = await buildChatAttachmentFromFile(file);
        parsed.push(attachment);
      }
      setPendingAttachments((prev) => [...prev, ...parsed].slice(0, 8));
      onToast?.(`Attached ${parsed.length} file${parsed.length === 1 ? '' : 's'}.`);
    } catch (err) {
      setChatError(err instanceof Error ? err.message : 'Could not attach selected file.');
    } finally {
      setAttaching(false);
    }
  };

  const handleAttachGoogleSheet = (e: React.FormEvent) => {
    e.preventDefault();
    setSheetLinkError(null);
    try {
      const att = buildGoogleSheetAttachment(sheetLinkUrl);
      setPendingAttachments((prev) => [...prev, att].slice(0, 8));
      setSheetLinkUrl('');
      setShowSheetLinkInput(false);
      setAttachMenuOpen(false);
      onToast?.('Google Sheet link attached.');
    } catch (err) {
      setSheetLinkError(err instanceof Error ? err.message : 'Invalid Google Sheet URL.');
    }
  };

  const handleSendMessage = async (rawText?: string) => {
    const attachmentsToSend = rawText !== undefined ? [] : pendingAttachments;
    const trimmed = (rawText ?? chatInput).trim();
    if ((!trimmed && attachmentsToSend.length === 0) || sending || attaching) return;

    const displayText =
      trimmed ||
      `Please review the attached file${attachmentsToSend.length === 1 ? '' : 's'}.`;

    const attachmentContextBlock = attachmentsToSend.length
      ? '\n\n---\nAttached files:\n' +
        attachmentsToSend
          .map((att, idx) => {
            const label = CHAT_ATTACHMENT_KIND_LABEL[att.kind];
            const header = `${idx + 1}. [${label}] ${att.name} (${att.sizeLabel})${
              att.url ? ` — ${att.url}` : ''
            }`;
            if (att.extractedText) {
              return `${header}\n${att.extractedText}`;
            }
            if (att.note) {
              return `${header}\nNote: ${att.note}`;
            }
            return header;
          })
          .join('\n\n')
      : '';

    const instructionForApi = `${displayText}${attachmentContextBlock}`.slice(0, 14000);

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: displayText,
      time: nowTimeLabel(),
      ...(attachmentsToSend.length > 0 ? { attachments: attachmentsToSend } : {}),
    };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    if (rawText === undefined) {
      setChatInput('');
      setPendingAttachments([]);
    }
    setSending(true);
    setChatError(null);

    try {
      const response = await fetch('/api/elfabrix/orb', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          instruction: instructionForApi,
          targetAgent,
          language,
          history: nextHistory.slice(-10).map((m) => ({
            role: m.role === 'user' ? 'user' : 'orb',
            text: m.text,
          })),
          context: {
            manilaTime: `${todayDateKey()} · ${nowTimeLabel()}`,
            agents: INITIAL_HEAD_AGENTS.map((a) => ({
              id: a.id,
              name: a.name,
              status: a.status,
              currentTask: a.currentTask,
              progress: a.progress,
            })),
          },
        }),
      });
      const data = (await response.json().catch(() => ({}))) as {
        error?: string;
        reply?: string;
        actionSummary?: string;
        assignedAgents?: HeadAgentId[];
      };

      if (!response.ok || !data.reply) {
        setChatError(
          data.error ||
            (response.ok
              ? 'ElFabriX returned an empty response. Please try again.'
              : `Chat request failed (HTTP ${response.status}). Please try again.`)
        );
        return;
      }

      const assignedLabel =
        Array.isArray(data.assignedAgents) && data.assignedAgents.length > 0
          ? data.assignedAgents
              .map((id) => INITIAL_HEAD_AGENTS.find((a) => a.id === id)?.name || id)
              .join(', ')
          : 'ElFabriX Orb';

      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          agentLabel: assignedLabel,
          time: nowTimeLabel(),
          text: data.reply!,
          summary: data.actionSummary,
        },
      ]);
    } catch (err) {
      setChatError(
        err instanceof Error && err.message
          ? `Chat connection interrupted (${err.message}). Please try again.`
          : 'Could not reach the backend chat endpoint. Please try again.'
      );
    } finally {
      setSending(false);
    }
  };

  /* ───────────── Calendar State ───────────── */
  const today = useMemo(() => new Date(), []);
  const [viewYear, setViewYear] = useState(today.getFullYear());
  const [viewMonth, setViewMonth] = useState(today.getMonth());
  const [selectedDate, setSelectedDate] = useState(todayDateKey());
  const [events, setEvents] = useState<CalendarEventRecord[]>(() =>
    readLocalJson<CalendarEventRecord[]>(LOCAL_CALENDAR_KEY, [])
  );
  const [eventsLoading, setEventsLoading] = useState(false);
  const [evtTitle, setEvtTitle] = useState('');
  const [evtTime, setEvtTime] = useState('09:00');
  const [evtCategory, setEvtCategory] = useState<CalendarEventCategory>('Meeting');
  const [evtDetails, setEvtDetails] = useState('');
  const [evtSaving, setEvtSaving] = useState(false);

  const loadCalendar = useCallback(async (uid: string) => {
    setEventsLoading(true);
    try {
      const rows = await listCalendarEvents(uid);
      setEvents(rows);
    } catch {
      onToast?.('Could not sync calendar from database — showing local copy.');
    } finally {
      setEventsLoading(false);
    }
  }, [onToast]);

  useEffect(() => {
    if (!authReady) return;
    if (user?.uid) {
      void loadCalendar(user.uid);
    } else {
      setEvents(readLocalJson<CalendarEventRecord[]>(LOCAL_CALENDAR_KEY, []));
    }
  }, [authReady, user?.uid, loadCalendar]);

  useEffect(() => {
    if (!user?.uid) {
      try {
        localStorage.setItem(LOCAL_CALENDAR_KEY, JSON.stringify(events));
      } catch {
        // ignore storage quota errors
      }
    }
  }, [events, user?.uid]);

  const monthCells = useMemo(() => {
    const firstDay = new Date(viewYear, viewMonth, 1).getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const cells: Array<{ day: number | null; dateKey: string }> = [];
    for (let i = 0; i < firstDay; i++) {
      cells.push({ day: null, dateKey: `empty-${i}` });
    }
    for (let day = 1; day <= daysInMonth; day++) {
      cells.push({ day, dateKey: formatDateKey(viewYear, viewMonth, day) });
    }
    return cells;
  }, [viewYear, viewMonth]);

  const eventsByDate = useMemo(() => {
    const map = new Map<string, CalendarEventRecord[]>();
    for (const evt of events) {
      const list = map.get(evt.date) ?? [];
      list.push(evt);
      map.set(evt.date, list);
    }
    return map;
  }, [events]);

  const selectedDayEvents = eventsByDate.get(selectedDate) ?? [];
  const monthLabel = new Intl.DateTimeFormat('en-US', {
    month: 'long',
    year: 'numeric',
  }).format(new Date(viewYear, viewMonth, 1));

  const handleAddEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!evtTitle.trim() || evtSaving) return;
    setEvtSaving(true);
    try {
      if (user?.uid) {
        const created = await createCalendarEvent(user.uid, {
          title: evtTitle.trim(),
          date: selectedDate,
          time: evtTime.trim(),
          category: evtCategory,
          details: evtDetails.trim(),
        });
        setEvents((prev) =>
          [...prev, created].sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`))
        );
      } else {
        const created: CalendarEventRecord = {
          id: `evt-local-${Date.now()}`,
          title: evtTitle.trim().slice(0, 120),
          date: selectedDate,
          time: evtTime.trim().slice(0, 20),
          category: evtCategory,
          details: evtDetails.trim().slice(0, 500),
          completed: false,
          createdAt: new Date().toISOString(),
        };
        setEvents((prev) =>
          [...prev, created].sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`))
        );
      }
      setEvtTitle('');
      setEvtDetails('');
      onToast?.('Event added to Calendar.');
    } catch {
      onToast?.('Could not save event.');
    } finally {
      setEvtSaving(false);
    }
  };

  const handleToggleEvent = async (evt: CalendarEventRecord) => {
    const nextCompleted = !evt.completed;
    setEvents((prev) =>
      prev.map((row) => (row.id === evt.id ? { ...row, completed: nextCompleted } : row))
    );
    if (user?.uid) {
      try {
        await toggleCalendarEventCompleted(user.uid, evt.id, nextCompleted);
      } catch {
        setEvents((prev) =>
          prev.map((row) => (row.id === evt.id ? { ...row, completed: evt.completed } : row))
        );
      }
    }
  };

  const handleDeleteEvent = async (id: string) => {
    const previous = events;
    setEvents((prev) => prev.filter((row) => row.id !== id));
    if (user?.uid) {
      try {
        await deleteCalendarEvent(user.uid, id);
      } catch {
        setEvents(previous);
      }
    }
  };

  /* ───────────── Notes State ───────────── */
  const [notes, setNotes] = useState<WorkspaceNoteRecord[]>(() =>
    readLocalJson<WorkspaceNoteRecord[]>(LOCAL_NOTES_KEY, [])
  );
  const [notesLoading, setNotesLoading] = useState(false);
  const [noteQuery, setNoteQuery] = useState('');
  const [selectedNoteId, setSelectedNoteId] = useState<string | null>(null);
  const [draftTitle, setDraftTitle] = useState('');
  const [draftTag, setDraftTag] = useState('');
  const [draftDate, setDraftDate] = useState('');
  const [draftContent, setDraftContent] = useState('');
  const [draftPinned, setDraftPinned] = useState(false);
  const [noteSaving, setNoteSaving] = useState(false);

  const loadNotes = useCallback(async (uid: string) => {
    setNotesLoading(true);
    try {
      const rows = await listWorkspaceNotes(uid);
      setNotes(rows);
      if (rows.length > 0) {
        setSelectedNoteId((current) => current ?? rows[0].id);
      }
    } catch {
      onToast?.('Could not sync notes from database — showing local copy.');
    } finally {
      setNotesLoading(false);
    }
  }, [onToast]);

  useEffect(() => {
    if (!authReady) return;
    if (user?.uid) {
      void loadNotes(user.uid);
    } else {
      const local = readLocalJson<WorkspaceNoteRecord[]>(LOCAL_NOTES_KEY, []);
      setNotes(local);
      if (local.length > 0) setSelectedNoteId((c) => c ?? local[0].id);
    }
  }, [authReady, user?.uid, loadNotes]);

  useEffect(() => {
    if (!user?.uid) {
      try {
        localStorage.setItem(LOCAL_NOTES_KEY, JSON.stringify(notes));
      } catch {
        // ignore storage quota errors
      }
    }
  }, [notes, user?.uid]);

  const activeNote = useMemo(
    () => notes.find((n) => n.id === selectedNoteId) ?? null,
    [notes, selectedNoteId]
  );

  useEffect(() => {
    if (activeNote) {
      setDraftTitle(activeNote.title);
      setDraftTag(activeNote.tag);
      setDraftDate(activeNote.date ?? '');
      setDraftContent(activeNote.content);
      setDraftPinned(activeNote.pinned);
    }
  }, [activeNote]);

  const filteredNotes = useMemo(() => {
    const q = noteQuery.trim().toLowerCase();
    const sorted = [...notes].sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      return b.updatedAt.localeCompare(a.updatedAt);
    });
    if (!q) return sorted;
    return sorted.filter(
      (n) =>
        n.title.toLowerCase().includes(q) ||
        n.content.toLowerCase().includes(q) ||
        n.tag.toLowerCase().includes(q) ||
        (n.date ?? '').toLowerCase().includes(q)
    );
  }, [notes, noteQuery]);

  const handleNewNote = async () => {
    setNoteSaving(true);
    const defaultDate = todayDateKey();
    try {
      if (user?.uid) {
        const created = await createWorkspaceNote(user.uid, {
          title: 'Untitled Note',
          content: '',
          tag: 'General',
          date: defaultDate,
          pinned: false,
        });
        setNotes((prev) => [created, ...prev]);
        setSelectedNoteId(created.id);
      } else {
        const nowIso = new Date().toISOString();
        const created: WorkspaceNoteRecord = {
          id: `note-local-${Date.now()}`,
          title: 'Untitled Note',
          content: '',
          tag: 'General',
          date: defaultDate,
          pinned: false,
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        setNotes((prev) => [created, ...prev]);
        setSelectedNoteId(created.id);
      }
    } catch {
      onToast?.('Could not create note.');
    } finally {
      setNoteSaving(false);
    }
  };

  const handleSaveNote = async () => {
    const cleanDate = /^\d{4}-\d{2}-\d{2}$/.test(draftDate.trim()) ? draftDate.trim() : '';
    if (!selectedNoteId) {
      setNoteSaving(true);
      try {
        if (user?.uid) {
          const created = await createWorkspaceNote(user.uid, {
            title: draftTitle.trim() || 'Untitled Note',
            content: draftContent,
            tag: draftTag.trim(),
            date: cleanDate,
            pinned: draftPinned,
          });
          setNotes((prev) => [created, ...prev]);
          setSelectedNoteId(created.id);
        } else {
          const nowIso = new Date().toISOString();
          const created: WorkspaceNoteRecord = {
            id: `note-local-${Date.now()}`,
            title: (draftTitle.trim() || 'Untitled Note').slice(0, 120),
            content: draftContent.slice(0, 10000),
            tag: draftTag.trim().slice(0, 40),
            date: cleanDate,
            pinned: draftPinned,
            createdAt: nowIso,
            updatedAt: nowIso,
          };
          setNotes((prev) => [created, ...prev]);
          setSelectedNoteId(created.id);
        }
        onToast?.('Note saved.');
      } finally {
        setNoteSaving(false);
      }
      return;
    }

    setNoteSaving(true);
    const updatedAt = new Date().toISOString();
    const cleanTitle = (draftTitle.trim() || 'Untitled Note').slice(0, 120);
    const cleanTag = draftTag.trim().slice(0, 40);
    const cleanContent = draftContent.slice(0, 10000);
    try {
      if (user?.uid) {
        await updateWorkspaceNote(user.uid, selectedNoteId, {
          title: cleanTitle,
          content: cleanContent,
          tag: cleanTag,
          date: cleanDate,
          pinned: draftPinned,
        });
      }
      setNotes((prev) =>
        prev.map((n) =>
          n.id === selectedNoteId
            ? {
                ...n,
                title: cleanTitle,
                content: cleanContent,
                tag: cleanTag,
                date: cleanDate,
                pinned: draftPinned,
                updatedAt,
              }
            : n
        )
      );
      onToast?.('Note saved.');
    } catch {
      onToast?.('Could not save note.');
    } finally {
      setNoteSaving(false);
    }
  };

  const handleTogglePinNote = async (note: WorkspaceNoteRecord) => {
    const nextPinned = !note.pinned;
    setNotes((prev) =>
      prev.map((n) => (n.id === note.id ? { ...n, pinned: nextPinned } : n))
    );
    if (selectedNoteId === note.id) setDraftPinned(nextPinned);
    if (user?.uid) {
      try {
        await toggleWorkspaceNotePinned(user.uid, note.id, nextPinned);
      } catch {
        setNotes((prev) =>
          prev.map((n) => (n.id === note.id ? { ...n, pinned: note.pinned } : n))
        );
      }
    }
  };

  const handleDeleteNote = async (id: string) => {
    const previous = notes;
    const remaining = notes.filter((n) => n.id !== id);
    setNotes(remaining);
    if (selectedNoteId === id) {
      setSelectedNoteId(remaining[0]?.id ?? null);
      if (remaining.length === 0) {
        setDraftTitle('');
        setDraftTag('');
        setDraftDate('');
        setDraftContent('');
        setDraftPinned(false);
      }
    }
    if (user?.uid) {
      try {
        await deleteWorkspaceNote(user.uid, id);
      } catch {
        setNotes(previous);
      }
    }
  };

  const wordCount = useMemo(() => {
    const trimmed = draftContent.trim();
    return trimmed ? trimmed.split(/\s+/).length : 0;
  }, [draftContent]);

  const handleSendToTelegram = async () => {
    const trimmed = chatInput.trim();
    if (!trimmed) {
      setActiveTab('telegram');
      return;
    }
    if (sendingTelegram) return;
    setSendingTelegram(true);
    setChatError(null);
    try {
      const res = await fetch('/api/laptop-manager/telegram/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: `Internal Chat (${operatorName})`,
          message: trimmed,
          autoReply: true,
        }),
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
      setMessages((prev) => [
        ...prev,
        {
          id: `tg-user-${Date.now()}`,
          role: 'user',
          text: trimmed,
          time: nowTimeLabel(),
          agentLabel: 'Sent via Telegram',
        },
        {
          id: `tg-ack-${Date.now() + 1}`,
          role: 'assistant',
          text: data.reply || data.message || 'Delivered to your paired Telegram chat.',
          time: nowTimeLabel(),
          agentLabel: data.reply ? 'The Master (ElFabriX AI)' : 'Telegram Bridge',
        },
      ]);
      setChatInput('');
      onToast?.(
        data.reply
          ? 'Answered by The Master (ElFabriX AI) & sent to Telegram.'
          : 'Message sent to Telegram.'
      );
    } catch (err) {
      setChatError(err instanceof Error ? err.message : 'Failed to send via Telegram.');
    } finally {
      setSendingTelegram(false);
    }
  };

  const tabs: Array<{
    id: InternalChatTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'telegram', label: 'Telegram Chat', icon: Send },
    { id: 'alstein', label: 'ALStein', icon: Sparkles },
    { id: 'chat', label: 'Internal Chat', icon: MessageSquare },
    { id: 'calendar', label: 'Calendar', icon: CalendarIcon },
    { id: 'notes', label: 'Notes', icon: NotebookPen },
  ];

  return (
    <div className="flex flex-col h-screen w-full bg-[#050c1d] text-slate-100 overflow-hidden">
      {/* Top Workspace Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-3 border-b border-sky-400/15 bg-[#07142e]/90 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-white/[0.05] border border-white/15 text-slate-200 hover:bg-white/10 shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Command Center</span>
          </button>
          <h1 className="text-sm sm:text-base font-bold text-white truncate">
            ElFabriX Internal Workspace
          </h1>
        </div>

        <nav aria-label="Internal workspace tabs" className="flex items-center gap-1.5">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all whitespace-nowrap ${
                  active
                    ? 'bg-gradient-to-r from-blue-600 to-cyan-500 text-white shadow-[0_0_16px_rgba(34,211,238,0.28)]'
                    : 'text-slate-300 hover:text-white hover:bg-white/[0.06] border border-transparent'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="flex items-center gap-2 shrink-0">
          {authReady && !user && (
            <button
              type="button"
              onClick={() => void handleSignIn()}
              disabled={authBusy}
              className="px-3 py-1.5 rounded-lg text-[11px] font-semibold bg-sky-500/15 border border-sky-400/35 text-sky-200 hover:bg-sky-500/25 disabled:opacity-50"
            >
              {authBusy ? 'Connecting…' : 'Sign in to sync'}
            </button>
          )}
        </div>
      </div>

      {/* FULL-PAGE INTERNAL CHAT WITH INLINE CALENDAR & NOTES */}
      {activeTab === 'chat' && (
        <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
          {/* Primary Chat Pane */}
          <div className="flex-1 min-w-0 min-h-0 flex flex-col">
            {/* Chat Controls Subbar */}
            <div className="flex flex-wrap items-center justify-between gap-2 px-4 sm:px-6 py-2.5 border-b border-white/[0.06] bg-[#071128]/70 shrink-0">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <label className="text-[11px] text-slate-400">Target:</label>
                <select
                  aria-label="Target agent"
                  value={targetAgent}
                  onChange={(e) => setTargetAgent(e.target.value as 'auto' | 'all' | HeadAgentId)}
                  className="px-2.5 py-1 rounded-lg bg-[#050c1d] border border-white/15 text-xs text-white focus:outline-none focus:border-cyan-400"
                >
                  <option value="auto">ElFabriX Orb (Auto)</option>
                  <option value="all">All Head Agents</option>
                  {INITIAL_HEAD_AGENTS.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>

                <label className="text-[11px] text-slate-400 ml-2">Language:</label>
                <select
                  aria-label="Reply language"
                  value={language}
                  onChange={(e) => setLanguage(e.target.value as 'Taglish' | 'English' | 'Filipino')}
                  className="px-2.5 py-1 rounded-lg bg-[#050c1d] border border-white/15 text-xs text-white focus:outline-none focus:border-cyan-400"
                >
                  <option value="Taglish">Taglish</option>
                  <option value="English">English</option>
                  <option value="Filipino">Filipino</option>
                </select>
              </div>

              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() =>
                    setMessages([
                      {
                        id: `welcome-${Date.now()}`,
                        role: 'assistant',
                        agentLabel: 'ElFabriX Orb',
                        time: nowTimeLabel(),
                        text: `Chat cleared. Ready for your next command, ${operatorName}.`,
                      },
                    ])
                  }
                  className="text-[11px] text-slate-400 hover:text-white"
                >
                  Clear thread
                </button>
                <button
                  type="button"
                  onClick={() => setShowSidePanels((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-medium bg-white/[0.05] border border-white/10 text-slate-200 hover:bg-white/10"
                >
                  {showSidePanels ? (
                    <>
                      <PanelRightClose className="w-3.5 h-3.5" />
                      <span>Hide Calendar &amp; Notes</span>
                    </>
                  ) : (
                    <>
                      <PanelRightOpen className="w-3.5 h-3.5" />
                      <span>Show Calendar &amp; Notes</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Messages Stream */}
            <div className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-6 py-5 space-y-4">
              <div className="max-w-3xl mx-auto space-y-4">
                {messages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                  >
                    <div
                      className={`max-w-[88%] sm:max-w-[80%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                        msg.role === 'user'
                          ? 'bg-gradient-to-br from-blue-600/80 to-cyan-600/70 border border-cyan-300/35 text-white'
                          : 'bg-[#0b1735] border border-sky-400/20 text-slate-100'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-4 text-[10.5px] font-mono opacity-80 mb-1">
                        <span>{msg.role === 'user' ? operatorName : msg.agentLabel || 'ElFabriX Orb'}</span>
                        <span className="tabular-nums">{msg.time}</span>
                      </div>
                      <p className="whitespace-pre-wrap">{msg.text}</p>
                      {msg.attachments && msg.attachments.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 mt-2.5">
                          {msg.attachments.map((att) => {
                            const label = CHAT_ATTACHMENT_KIND_LABEL[att.kind];
                            const Icon =
                              att.kind === 'excel' || att.kind === 'google-sheet'
                                ? FileSpreadsheet
                                : FileText;
                            const chipClass =
                              'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-black/25 border border-white/20 text-[11px] text-white max-w-full';
                            if (att.url && att.url.startsWith('https://')) {
                              return (
                                <a
                                  key={att.id}
                                  href={att.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className={`${chipClass} hover:bg-black/40`}
                                >
                                  <Icon className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                                  <span className="font-mono text-[10px] opacity-80 shrink-0">
                                    {label}
                                  </span>
                                  <span className="truncate underline">{att.name}</span>
                                </a>
                              );
                            }
                            return (
                              <span key={att.id} className={chipClass}>
                                <Icon className="w-3.5 h-3.5 text-cyan-200 shrink-0" />
                                <span className="font-mono text-[10px] opacity-80 shrink-0">
                                  {label}
                                </span>
                                <span className="truncate">{att.name}</span>
                                <span className="text-[10px] opacity-70 shrink-0">
                                  {att.sizeLabel}
                                </span>
                              </span>
                            );
                          })}
                        </div>
                      )}
                      {msg.summary && (
                        <p className="text-[11px] font-mono text-cyan-300 mt-2 pt-2 border-t border-white/10">
                          {msg.summary}
                        </p>
                      )}
                    </div>
                  </div>
                ))}

                {sending && (
                  <div className="flex justify-start">
                    <div className="rounded-2xl px-4 py-3 bg-[#0b1735] border border-sky-400/20 text-xs text-sky-200 inline-flex items-center gap-2">
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      Thinking…
                    </div>
                  </div>
                )}

                {chatError && (
                  <div className="rounded-xl px-4 py-2.5 bg-rose-500/15 border border-rose-400/35 text-xs text-rose-200">
                    {chatError}
                  </div>
                )}
                <div ref={messagesEndRef} />
              </div>
            </div>

            {/* Composer */}
            <div className="px-4 sm:px-6 py-4 border-t border-sky-400/15 bg-[#07142e]/80 shrink-0">
              <div className="max-w-3xl mx-auto space-y-2.5">
                <div className="flex flex-wrap gap-1.5">
                  {[
                    'Give me today’s morning briefing',
                    'Summarize pending approvals and priorities',
                    'Draft a weekly progress update for the team',
                  ].map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      disabled={sending}
                      onClick={() => void handleSendMessage(prompt)}
                      className="px-2.5 py-1 rounded-full text-[11px] bg-white/[0.05] border border-white/10 text-slate-300 hover:text-white hover:border-cyan-400/40 disabled:opacity-40"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
                {(pendingAttachments.length > 0 || attaching) && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    {pendingAttachments.map((att) => {
                      const label = CHAT_ATTACHMENT_KIND_LABEL[att.kind];
                      const Icon =
                        att.kind === 'excel' || att.kind === 'google-sheet'
                          ? FileSpreadsheet
                          : FileText;
                      return (
                        <span
                          key={att.id}
                          title={att.note || att.url || att.name}
                          className="inline-flex items-center gap-1.5 pl-2 pr-1 py-1 rounded-lg bg-[#0b193a] border border-cyan-400/35 text-[11px] text-slate-100 max-w-[260px]"
                        >
                          <Icon className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
                          <span className="font-mono text-[10px] text-sky-300 shrink-0">
                            {label}
                          </span>
                          <span className="truncate">{att.name}</span>
                          <span className="text-[10px] text-slate-400 shrink-0">
                            {att.sizeLabel}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setPendingAttachments((prev) => prev.filter((item) => item.id !== att.id))
                            }
                            aria-label={`Remove ${att.name}`}
                            className="p-0.5 rounded hover:bg-white/10 text-slate-400 hover:text-white shrink-0"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </span>
                      );
                    })}
                    {attaching && (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#0b193a] border border-sky-400/25 text-[11px] text-sky-200">
                        <Loader2 className="w-3 h-3 animate-spin" />
                        Reading file…
                      </span>
                    )}
                  </div>
                )}

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void handleSendMessage();
                  }}
                  className="flex items-end gap-2"
                >
                  <div ref={attachMenuRef} className="relative shrink-0">
                    <input
                      ref={fileInputRef}
                      type="file"
                      multiple
                      accept={CHAT_ATTACHMENT_ACCEPT}
                      onChange={(e) => void handleFilesSelected(e)}
                      className="hidden"
                    />
                    <button
                      type="button"
                      disabled={sending || attaching}
                      onClick={() => {
                        setAttachMenuOpen((prev) => !prev);
                        setShowSheetLinkInput(false);
                        setSheetLinkError(null);
                      }}
                      aria-label="Attach file"
                      title="Attach Word, Excel, Google Sheet, .MD, PowerPoint, or PDF"
                      className={`h-[44px] w-[44px] rounded-xl border inline-flex items-center justify-center transition-colors disabled:opacity-50 ${
                        attachMenuOpen || pendingAttachments.length > 0
                          ? 'bg-cyan-500/20 border-cyan-400/60 text-cyan-200'
                          : 'bg-[#050c1d] border-white/15 text-slate-300 hover:text-white hover:border-cyan-400/45'
                      }`}
                    >
                      {attaching ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Paperclip className="w-4 h-4" />
                      )}
                    </button>

                    {attachMenuOpen && (
                      <div className="absolute bottom-[52px] left-0 z-40 w-72 rounded-xl bg-[#091636] border border-sky-400/35 shadow-2xl p-2 space-y-1.5">
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          className="w-full px-3 py-2 rounded-lg text-left hover:bg-white/[0.08] flex items-start gap-2.5 transition-colors"
                        >
                          <Paperclip className="w-4 h-4 text-cyan-300 shrink-0 mt-0.5" />
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-white">Attach File</p>
                            <p className="text-[10.5px] text-slate-400 leading-snug">
                              Word, Excel, Google Sheet (.ods), .MD, PowerPoint, PDF
                            </p>
                          </div>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setShowSheetLinkInput((prev) => !prev);
                            setSheetLinkError(null);
                          }}
                          className="w-full px-3 py-2 rounded-lg text-left hover:bg-white/[0.08] flex items-start gap-2.5 transition-colors"
                        >
                          <Link2 className="w-4 h-4 text-emerald-300 shrink-0 mt-0.5" />
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-white">Google Sheet Link</p>
                            <p className="text-[10.5px] text-slate-400 leading-snug">
                              Paste a docs.google.com/spreadsheets URL
                            </p>
                          </div>
                        </button>

                        {showSheetLinkInput && (
                          <div className="px-2 pt-1 pb-1.5 space-y-1.5 border-t border-white/10">
                            <input
                              type="url"
                              value={sheetLinkUrl}
                              onChange={(e) => setSheetLinkUrl(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  handleAttachGoogleSheet(e);
                                }
                              }}
                              placeholder="https://docs.google.com/spreadsheets/…"
                              className="w-full px-2.5 py-1.5 rounded-lg bg-[#050c1d] border border-white/15 text-[11px] text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-400"
                            />
                            {sheetLinkError && (
                              <p className="text-[10.5px] text-rose-300">{sheetLinkError}</p>
                            )}
                            <div className="flex justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setShowSheetLinkInput(false);
                                  setSheetLinkError(null);
                                }}
                                className="px-2 py-1 rounded text-[10.5px] text-slate-400 hover:text-white"
                              >
                                Cancel
                              </button>
                              <button
                                type="button"
                                onClick={(e) => handleAttachGoogleSheet(e)}
                                disabled={!sheetLinkUrl.trim()}
                                className="px-2.5 py-1 rounded-md text-[10.5px] font-semibold bg-emerald-600 text-white hover:bg-emerald-500 disabled:opacity-50"
                              >
                                Attach
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  <textarea
                    rows={2}
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        void handleSendMessage();
                      }
                    }}
                    placeholder="Type a message to ElFabriX (Enter to send, Shift+Enter for new line)…"
                    className="flex-1 resize-none rounded-xl bg-[#050c1d] border border-white/15 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
                  />
                  <button
                    type="button"
                    disabled={sendingTelegram || sending}
                    onClick={() => void handleSendToTelegram()}
                    title={chatInput.trim() ? 'Send this message to Telegram' : 'Open Telegram Chat'}
                    aria-label={chatInput.trim() ? 'Send message to Telegram' : 'Open Telegram Chat'}
                    className="px-3 py-2.5 rounded-xl text-xs font-semibold bg-sky-500/15 border border-sky-400/40 text-sky-200 hover:bg-sky-500/25 disabled:opacity-50 inline-flex items-center gap-1.5 shrink-0 h-[44px]"
                  >
                    {sendingTelegram ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                    <span className="hidden sm:inline">Telegram</span>
                  </button>
                  <button
                    type="submit"
                    disabled={sending || attaching || (!chatInput.trim() && pendingAttachments.length === 0)}
                    className="px-4 py-2.5 rounded-xl text-xs font-semibold bg-gradient-to-r from-blue-600 to-cyan-500 text-white hover:brightness-110 disabled:opacity-50 inline-flex items-center gap-1.5 shrink-0 h-[44px]"
                  >
                    {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                    <span>Send</span>
                  </button>
                </form>
              </div>
            </div>
          </div>

          {/* Right Companion Rail: Calendar + Notes Displayed on the Chat */}
          {showSidePanels && (
            <aside
              aria-label="Calendar and Notes side panel"
              className="w-full lg:w-[370px] xl:w-[410px] shrink-0 max-h-[46vh] lg:max-h-none border-t lg:border-t-0 lg:border-l border-sky-400/15 bg-[#071128]/75 overflow-y-auto p-3.5 space-y-3.5"
            >
              {/* Inline Calendar Card */}
              <section className="rounded-2xl bg-[#081532]/90 border border-sky-400/15 p-3.5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <CalendarIcon className="w-4 h-4 text-cyan-300 shrink-0" />
                    <h2 className="text-xs font-bold text-white truncate">Calendar</h2>
                    <span className="text-[10.5px] font-mono text-slate-400 truncate">{monthLabel}</span>
                    {eventsLoading && <Loader2 className="w-3 h-3 animate-spin text-sky-300 shrink-0" />}
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        if (viewMonth === 0) {
                          setViewYear((y) => y - 1);
                          setViewMonth(11);
                        } else {
                          setViewMonth((m) => m - 1);
                        }
                      }}
                      aria-label="Previous month"
                      className="p-1 rounded-md bg-white/[0.05] border border-white/10 text-slate-300 hover:text-white"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const d = new Date();
                        setViewYear(d.getFullYear());
                        setViewMonth(d.getMonth());
                        setSelectedDate(todayDateKey());
                      }}
                      className="px-2 py-0.5 rounded-md bg-white/[0.05] border border-white/10 text-[10px] font-medium text-slate-200 hover:bg-white/10"
                    >
                      Today
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (viewMonth === 11) {
                          setViewYear((y) => y + 1);
                          setViewMonth(0);
                        } else {
                          setViewMonth((m) => m + 1);
                        }
                      }}
                      aria-label="Next month"
                      className="p-1 rounded-md bg-white/[0.05] border border-white/10 text-slate-300 hover:text-white"
                    >
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab('calendar')}
                      aria-label="Open full Calendar"
                      title="Open full Calendar"
                      className="p-1 rounded-md text-slate-400 hover:text-cyan-300"
                    >
                      <Maximize2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Compact Month Grid */}
                <div className="space-y-1">
                  <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-semibold text-slate-400">
                    {WEEKDAYS.map((day) => (
                      <div key={day} className="py-0.5">
                        {day.slice(0, 2)}
                      </div>
                    ))}
                  </div>
                  <div className="grid grid-cols-7 gap-1">
                    {monthCells.map((cell) => {
                      if (cell.day === null) {
                        return <div key={cell.dateKey} className="h-8 rounded-lg bg-white/[0.015]" />;
                      }
                      const dayEvents = eventsByDate.get(cell.dateKey) ?? [];
                      const isToday = cell.dateKey === todayDateKey();
                      const isSelected = cell.dateKey === selectedDate;
                      return (
                        <button
                          key={cell.dateKey}
                          type="button"
                          onClick={() => setSelectedDate(cell.dateKey)}
                          className={`h-8 rounded-lg flex flex-col items-center justify-center border text-[11px] font-semibold tabular-nums transition-colors ${
                            isSelected
                              ? 'bg-cyan-500/20 border-cyan-400/75 text-cyan-200'
                              : isToday
                                ? 'bg-blue-500/15 border-blue-400/45 text-sky-200'
                                : 'bg-[#050c1d]/70 border-white/[0.06] text-slate-200 hover:border-sky-400/35'
                          }`}
                        >
                          <span>{cell.day}</span>
                          {dayEvents.length > 0 && (
                            <span className="flex gap-0.5 mt-0.5">
                              {dayEvents.slice(0, 3).map((evt) => (
                                <span
                                  key={evt.id}
                                  className={`w-1 h-1 rounded-full ${CATEGORY_DOT[evt.category]}`}
                                />
                              ))}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Selected Date Events */}
                <div className="space-y-1.5 pt-1 border-t border-white/[0.06]">
                  <div className="flex items-center justify-between text-[10.5px]">
                    <span className="font-semibold text-slate-200">{selectedDate}</span>
                    <span className="font-mono text-slate-400">
                      {selectedDayEvents.length} event{selectedDayEvents.length === 1 ? '' : 's'}
                    </span>
                  </div>
                  {selectedDayEvents.length === 0 ? (
                    <p className="text-[11px] text-slate-400 py-1">No events on this date.</p>
                  ) : (
                    <div className="space-y-1.5 max-h-32 overflow-y-auto pr-0.5">
                      {selectedDayEvents.map((evt) => (
                        <div
                          key={evt.id}
                          className="rounded-lg bg-[#050c1d]/80 border border-white/[0.07] px-2.5 py-2 flex items-start justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => void handleToggleEvent(evt)}
                                aria-label={evt.completed ? 'Mark incomplete' : 'Mark complete'}
                                className={`w-3.5 h-3.5 rounded border flex items-center justify-center shrink-0 ${
                                  evt.completed
                                    ? 'bg-emerald-500 border-emerald-400 text-slate-950'
                                    : 'border-white/25 hover:border-cyan-400'
                                }`}
                              >
                                {evt.completed && <Check className="w-2.5 h-2.5" />}
                              </button>
                              <span
                                className={`text-[11.5px] font-medium truncate ${
                                  evt.completed ? 'line-through text-slate-500' : 'text-slate-100'
                                }`}
                              >
                                {evt.title}
                              </span>
                            </div>
                            <div className="flex items-center gap-1.5 mt-1 text-[10px]">
                              <span className={`px-1.5 py-0.5 rounded border ${CATEGORY_BADGE[evt.category]}`}>
                                {evt.category}
                              </span>
                              {evt.time && <span className="font-mono text-slate-400">{evt.time}</span>}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => void handleDeleteEvent(evt.id)}
                            aria-label={`Delete ${evt.title}`}
                            className="p-0.5 text-slate-400 hover:text-rose-300 shrink-0"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Quick Add Event */}
                  <form onSubmit={handleAddEvent} className="space-y-1.5 pt-1">
                    <input
                      type="text"
                      required
                      maxLength={120}
                      value={evtTitle}
                      onChange={(e) => setEvtTitle(e.target.value)}
                      placeholder="Quick add event…"
                      className="w-full px-2.5 py-1.5 rounded-lg bg-[#050c1d] border border-white/15 text-[11.5px] text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
                    />
                    <div className="flex items-center gap-1.5">
                      <input
                        type="time"
                        value={evtTime}
                        onChange={(e) => setEvtTime(e.target.value)}
                        className="flex-1 min-w-0 px-2 py-1 rounded-lg bg-[#050c1d] border border-white/15 text-[11px] text-white focus:outline-none focus:border-cyan-400"
                      />
                      <select
                        value={evtCategory}
                        onChange={(e) => setEvtCategory(e.target.value as CalendarEventCategory)}
                        className="flex-1 min-w-0 px-2 py-1 rounded-lg bg-[#050c1d] border border-white/15 text-[11px] text-white focus:outline-none focus:border-cyan-400"
                      >
                        <option value="Meeting">Meeting</option>
                        <option value="Task">Task</option>
                        <option value="Reminder">Reminder</option>
                        <option value="Release">Release</option>
                      </select>
                      <button
                        type="submit"
                        disabled={evtSaving || !evtTitle.trim()}
                        className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-gradient-to-r from-blue-600 to-cyan-500 text-white hover:brightness-110 disabled:opacity-50 inline-flex items-center gap-1 shrink-0"
                      >
                        <Plus className="w-3 h-3" />
                        Add
                      </button>
                    </div>
                  </form>
                </div>
              </section>

              {/* Inline Notes Card */}
              <section className="rounded-2xl bg-[#081532]/90 border border-sky-400/15 p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <NotebookPen className="w-4 h-4 text-cyan-300 shrink-0" />
                    <h2 className="text-xs font-bold text-white truncate">Notes ({notes.length})</h2>
                    {notesLoading && <Loader2 className="w-3 h-3 animate-spin text-sky-300 shrink-0" />}
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={noteSaving}
                      onClick={() => void handleNewNote()}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[10.5px] font-semibold bg-gradient-to-r from-blue-600 to-cyan-500 text-white hover:brightness-110 disabled:opacity-50"
                    >
                      <Plus className="w-3 h-3" />
                      New
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab('notes')}
                      aria-label="Open full Notes"
                      title="Open full Notes"
                      className="p-1 rounded-md text-slate-400 hover:text-cyan-300"
                    >
                      <Maximize2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Search Notes */}
                <div className="relative">
                  <Search className="w-3 h-3 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={noteQuery}
                    onChange={(e) => setNoteQuery(e.target.value)}
                    placeholder="Search notes…"
                    className="w-full pl-7 pr-2.5 py-1.5 rounded-lg bg-[#050c1d] border border-white/10 text-[11.5px] text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
                  />
                </div>

                {/* Compact Notes Selector List */}
                {filteredNotes.length > 0 && (
                  <div className="space-y-1 max-h-28 overflow-y-auto pr-0.5">
                    {filteredNotes.slice(0, 8).map((note) => {
                      const selected = note.id === selectedNoteId;
                      return (
                        <button
                          key={note.id}
                          type="button"
                          onClick={() => setSelectedNoteId(note.id)}
                          className={`w-full text-left rounded-lg px-2.5 py-1.5 border flex items-center justify-between gap-2 transition-colors ${
                            selected
                              ? 'bg-cyan-500/15 border-cyan-400/55 text-white'
                              : 'bg-[#050c1d]/70 border-white/[0.06] text-slate-300 hover:border-sky-400/35'
                          }`}
                        >
                          <div className="min-w-0 flex items-center gap-2">
                            <span className="text-[11.5px] font-medium truncate">
                              {note.title || 'Untitled Note'}
                            </span>
                            {note.date && (
                              <span className="text-[9.5px] font-mono text-sky-300/80 shrink-0 tabular-nums">
                                {note.date}
                              </span>
                            )}
                          </div>
                          {note.pinned && <Pin className="w-3 h-3 text-amber-300 shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Inline Note Editor */}
                <div className="space-y-2 pt-1.5 border-t border-white/[0.06]">
                  <input
                    type="text"
                    maxLength={120}
                    value={draftTitle}
                    onChange={(e) => setDraftTitle(e.target.value)}
                    placeholder="Note title…"
                    className="w-full px-2.5 py-1.5 rounded-lg bg-[#050c1d] border border-white/15 text-xs font-semibold text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
                  />
                  <div className="flex items-center gap-1.5">
                    <CalendarDatePicker
                      value={draftDate}
                      onChange={setDraftDate}
                      allowManualInput
                      placeholder="YYYY-MM-DD"
                      ariaLabel="Note date"
                      className="!h-8 !bg-[#050c1d]"
                    />
                  </div>
                  <textarea
                    rows={4}
                    maxLength={10000}
                    value={draftContent}
                    onChange={(e) => setDraftContent(e.target.value)}
                    placeholder="Write a quick note while chatting…"
                    className="w-full resize-none rounded-lg bg-[#050c1d] border border-white/15 p-2.5 text-[11.5px] text-slate-100 leading-relaxed placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
                  />
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <div className="flex items-center gap-1">
                      {activeNote && (
                        <>
                          <button
                            type="button"
                            onClick={() => void handleTogglePinNote(activeNote)}
                            aria-label={draftPinned ? 'Unpin note' : 'Pin note'}
                            className={`p-1.5 rounded-lg border ${
                              draftPinned
                                ? 'bg-amber-500/20 border-amber-400/45 text-amber-300'
                                : 'bg-white/[0.05] border-white/10 text-slate-300 hover:bg-white/10'
                            }`}
                          >
                            <Pin className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDeleteNote(activeNote.id)}
                            aria-label="Delete note"
                            className="p-1.5 rounded-lg bg-white/[0.05] border border-white/10 text-slate-300 hover:text-rose-300 hover:border-rose-400/40"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        disabled={!draftTitle.trim() && !draftContent.trim()}
                        onClick={() => {
                          const dateLine = draftDate.trim() ? `Date: ${draftDate.trim()}` : '';
                          const snippet = [draftTitle.trim(), dateLine, draftContent.trim()]
                            .filter(Boolean)
                            .join('\n');
                          setChatInput((prev) => (prev.trim() ? `${prev.trim()}\n\n${snippet}` : snippet));
                        }}
                        className="px-2 py-1 rounded-lg text-[10.5px] font-medium bg-white/[0.05] border border-white/10 text-sky-200 hover:bg-white/10 disabled:opacity-40"
                      >
                        Send to Chat
                      </button>
                    </div>
                    <button
                      type="button"
                      disabled={noteSaving}
                      onClick={() => void handleSaveNote()}
                      className="px-3 py-1 rounded-lg text-[11px] font-semibold bg-gradient-to-r from-blue-600 to-cyan-500 text-white hover:brightness-110 disabled:opacity-50"
                    >
                      {noteSaving ? 'Saving…' : 'Save'}
                    </button>
                  </div>
                </div>
              </section>
            </aside>
          )}
        </div>
      )}

      {/* FULL-PAGE CALENDAR */}
      {activeTab === 'calendar' && (
        <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6">
          <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Monthly Calendar Grid */}
            <section className="lg:col-span-8 panel-surface rounded-2xl p-5 space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-base font-bold text-white">{monthLabel}</h2>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-cyan-500/12 text-cyan-200 border border-cyan-400/30">
                    Agent: Chronos · claw-cal-01
                  </span>
                  {eventsLoading && <Loader2 className="w-3.5 h-3.5 animate-spin text-sky-300" />}
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      if (viewMonth === 0) {
                        setViewYear((y) => y - 1);
                        setViewMonth(11);
                      } else {
                        setViewMonth((m) => m - 1);
                      }
                    }}
                    aria-label="Previous month"
                    className="p-2 rounded-lg bg-white/[0.05] border border-white/10 text-slate-200 hover:bg-white/10"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const d = new Date();
                      setViewYear(d.getFullYear());
                      setViewMonth(d.getMonth());
                      setSelectedDate(todayDateKey());
                    }}
                    className="px-3 py-1.5 rounded-lg bg-white/[0.05] border border-white/10 text-xs font-medium text-slate-200 hover:bg-white/10"
                  >
                    Today
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (viewMonth === 11) {
                        setViewYear((y) => y + 1);
                        setViewMonth(0);
                      } else {
                        setViewMonth((m) => m + 1);
                      }
                    }}
                    aria-label="Next month"
                    className="p-2 rounded-lg bg-white/[0.05] border border-white/10 text-slate-200 hover:bg-white/10"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-7 gap-2 text-center text-[11px] font-semibold text-slate-400">
                {WEEKDAYS.map((day) => (
                  <div key={day} className="py-1">
                    {day}
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-7 gap-2">
                {monthCells.map((cell) => {
                  if (cell.day === null) {
                    return <div key={cell.dateKey} className="min-h-[78px] rounded-xl bg-white/[0.02]" />;
                  }
                  const dayEvents = eventsByDate.get(cell.dateKey) ?? [];
                  const isToday = cell.dateKey === todayDateKey();
                  const isSelected = cell.dateKey === selectedDate;
                  return (
                    <button
                      key={cell.dateKey}
                      type="button"
                      onClick={() => setSelectedDate(cell.dateKey)}
                      className={`min-h-[78px] rounded-xl p-2 text-left flex flex-col justify-between border transition-colors ${
                        isSelected
                          ? 'bg-cyan-500/15 border-cyan-400/70'
                          : isToday
                            ? 'bg-blue-500/10 border-blue-400/45'
                            : 'bg-[#07122a]/70 border-white/[0.07] hover:border-sky-400/35'
                      }`}
                    >
                      <span
                        className={`text-xs font-semibold tabular-nums ${
                          isSelected || isToday ? 'text-cyan-300' : 'text-slate-200'
                        }`}
                      >
                        {cell.day}
                      </span>
                      {dayEvents.length > 0 && (
                        <div className="space-y-1">
                          <div className="flex flex-wrap gap-1">
                            {dayEvents.slice(0, 4).map((evt) => (
                              <span
                                key={evt.id}
                                className={`w-1.5 h-1.5 rounded-full ${CATEGORY_DOT[evt.category]}`}
                              />
                            ))}
                          </div>
                          <p className="text-[10px] text-slate-400 truncate">
                            {dayEvents[0].title}
                          </p>
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Day Agenda & Add Event */}
            <aside className="lg:col-span-4 space-y-4">
              <div className="panel-surface rounded-2xl p-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-white">{selectedDate}</h3>
                  <span className="text-[11px] font-mono text-slate-400">
                    {selectedDayEvents.length} event{selectedDayEvents.length === 1 ? '' : 's'}
                  </span>
                </div>

                {selectedDayEvents.length === 0 ? (
                  <p className="text-xs text-slate-400 py-3">
                    No events scheduled for this date.
                  </p>
                ) : (
                  <div className="space-y-2.5 max-h-60 overflow-y-auto pr-1">
                    {selectedDayEvents.map((evt) => (
                      <div
                        key={evt.id}
                        className="rounded-xl bg-[#07122a]/80 border border-white/[0.08] p-3 flex items-start justify-between gap-2"
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => void handleToggleEvent(evt)}
                              aria-label={evt.completed ? 'Mark incomplete' : 'Mark complete'}
                              className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                                evt.completed
                                  ? 'bg-emerald-500 border-emerald-400 text-slate-950'
                                  : 'border-white/25 hover:border-cyan-400'
                              }`}
                            >
                              {evt.completed && <Check className="w-3 h-3" />}
                            </button>
                            <span
                              className={`text-xs font-semibold truncate ${
                                evt.completed ? 'line-through text-slate-500' : 'text-white'
                              }`}
                            >
                              {evt.title}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                            <span className={`px-1.5 py-0.5 rounded border ${CATEGORY_BADGE[evt.category]}`}>
                              {evt.category}
                            </span>
                            {evt.time && <span className="font-mono text-slate-400">{evt.time}</span>}
                          </div>
                          {evt.details && (
                            <p className="text-[11px] text-slate-400 leading-relaxed">{evt.details}</p>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleDeleteEvent(evt.id)}
                          aria-label={`Delete ${evt.title}`}
                          className="p-1 text-slate-400 hover:text-rose-300 shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <form onSubmit={handleAddEvent} className="panel-surface rounded-2xl p-5 space-y-3">
                <h3 className="text-sm font-semibold text-white">Add Event</h3>
                <input
                  type="text"
                  required
                  maxLength={120}
                  value={evtTitle}
                  onChange={(e) => setEvtTitle(e.target.value)}
                  placeholder="Event title"
                  className="w-full px-3 py-2 rounded-lg bg-[#050c1d] border border-white/15 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
                />
                <div className="grid grid-cols-2 gap-2.5">
                  <input
                    type="time"
                    value={evtTime}
                    onChange={(e) => setEvtTime(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-[#050c1d] border border-white/15 text-xs text-white focus:outline-none focus:border-cyan-400"
                  />
                  <select
                    value={evtCategory}
                    onChange={(e) => setEvtCategory(e.target.value as CalendarEventCategory)}
                    className="w-full px-3 py-2 rounded-lg bg-[#050c1d] border border-white/15 text-xs text-white focus:outline-none focus:border-cyan-400"
                  >
                    <option value="Meeting">Meeting</option>
                    <option value="Task">Task</option>
                    <option value="Reminder">Reminder</option>
                    <option value="Release">Release</option>
                  </select>
                </div>
                <textarea
                  rows={2}
                  maxLength={500}
                  value={evtDetails}
                  onChange={(e) => setEvtDetails(e.target.value)}
                  placeholder="Optional details or agenda"
                  className="w-full resize-none px-3 py-2 rounded-lg bg-[#050c1d] border border-white/15 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
                />
                <button
                  type="submit"
                  disabled={evtSaving || !evtTitle.trim()}
                  className="w-full py-2 rounded-lg text-xs font-semibold bg-gradient-to-r from-blue-600 to-cyan-500 text-white hover:brightness-110 disabled:opacity-50 inline-flex items-center justify-center gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{evtSaving ? 'Saving…' : 'Add to Calendar'}</span>
                </button>
              </form>
            </aside>
          </div>
        </div>
      )}

      {/* FULL-PAGE NOTES */}
      {activeTab === 'notes' && (
        <div className="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-12">
          {/* Left Notes List */}
          <aside className="md:col-span-4 lg:col-span-3 border-r border-white/[0.08] bg-[#071128]/60 flex flex-col min-h-0">
            <div className="p-3.5 border-b border-white/[0.06] space-y-2.5 shrink-0">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-300 truncate">
                    Notes ({notes.length})
                  </h2>
                  <span className="px-1.5 py-0.5 rounded-full text-[9px] font-mono bg-indigo-500/15 text-indigo-200 border border-indigo-400/30 shrink-0">
                    Quill
                  </span>
                </div>
                <button
                  type="button"
                  disabled={noteSaving}
                  onClick={() => void handleNewNote()}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-gradient-to-r from-blue-600 to-cyan-500 text-white hover:brightness-110 disabled:opacity-50"
                >
                  <Plus className="w-3 h-3" />
                  New
                </button>
              </div>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={noteQuery}
                  onChange={(e) => setNoteQuery(e.target.value)}
                  placeholder="Search notes…"
                  className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-[#050c1d] border border-white/10 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
                />
              </div>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto p-2.5 space-y-1.5">
              {notesLoading ? (
                <div className="py-6 flex items-center justify-center gap-2 text-xs text-slate-400">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-sky-300" />
                  Loading…
                </div>
              ) : filteredNotes.length === 0 ? (
                <p className="text-xs text-slate-400 text-center py-6 px-3">
                  No notes yet. Click <span className="text-cyan-300 font-semibold">New</span> to create one.
                </p>
              ) : (
                filteredNotes.map((note) => {
                  const selected = note.id === selectedNoteId;
                  return (
                    <button
                      key={note.id}
                      type="button"
                      onClick={() => setSelectedNoteId(note.id)}
                      className={`w-full text-left rounded-xl p-3 border transition-colors ${
                        selected
                          ? 'bg-cyan-500/15 border-cyan-400/50'
                          : 'bg-[#07122a]/50 border-white/[0.06] hover:border-sky-400/30'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-xs font-semibold text-white truncate">
                          {note.title || 'Untitled Note'}
                        </p>
                        {note.pinned && <Pin className="w-3 h-3 text-amber-300 shrink-0" />}
                      </div>
                      <p className="text-[11px] text-slate-400 line-clamp-2 mt-1">
                        {note.content || 'Empty note…'}
                      </p>
                      {(note.tag || note.date) && (
                        <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                          {note.date && (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-sky-500/15 border border-sky-400/25 text-[10px] font-mono text-sky-200 tabular-nums">
                              <CalendarIcon className="w-2.5 h-2.5" />
                              {note.date}
                            </span>
                          )}
                          {note.tag && (
                            <span className="inline-block px-1.5 py-0.5 rounded bg-white/[0.06] text-[10px] text-sky-300">
                              {note.tag}
                            </span>
                          )}
                        </div>
                      )}
                    </button>
                  );
                })
              )}
            </div>
          </aside>

          {/* Right Note Editor */}
          <section className="md:col-span-8 lg:col-span-9 flex flex-col min-h-0 p-4 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <input
                type="text"
                maxLength={120}
                value={draftTitle}
                onChange={(e) => setDraftTitle(e.target.value)}
                placeholder="Note title…"
                className="flex-1 min-w-[200px] bg-transparent border-b border-white/10 pb-2 text-lg font-bold text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
              />
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <div className="w-40">
                  <CalendarDatePicker
                    value={draftDate}
                    onChange={setDraftDate}
                    allowManualInput
                    placeholder="YYYY-MM-DD"
                    ariaLabel="Note date"
                    className="!h-9"
                  />
                </div>
                <input
                  type="text"
                  maxLength={40}
                  value={draftTag}
                  onChange={(e) => setDraftTag(e.target.value)}
                  placeholder="Tag (optional)"
                  className="w-32 px-2.5 py-1.5 rounded-lg bg-[#07122a] border border-white/15 text-xs text-sky-200 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
                />
                {activeNote && (
                  <button
                    type="button"
                    onClick={() => void handleTogglePinNote(activeNote)}
                    aria-label={draftPinned ? 'Unpin note' : 'Pin note'}
                    className={`p-2 rounded-lg border ${
                      draftPinned
                        ? 'bg-amber-500/20 border-amber-400/45 text-amber-300'
                        : 'bg-white/[0.05] border-white/10 text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    <Pin className="w-4 h-4" />
                  </button>
                )}
                {activeNote && (
                  <button
                    type="button"
                    onClick={() => void handleDeleteNote(activeNote.id)}
                    aria-label="Delete note"
                    className="p-2 rounded-lg bg-white/[0.05] border border-white/10 text-slate-300 hover:text-rose-300 hover:border-rose-400/40"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
                <button
                  type="button"
                  disabled={noteSaving}
                  onClick={() => void handleSaveNote()}
                  className="px-4 py-2 rounded-lg text-xs font-semibold bg-gradient-to-r from-blue-600 to-cyan-500 text-white hover:brightness-110 disabled:opacity-50"
                >
                  {noteSaving ? 'Saving…' : 'Save Note'}
                </button>
              </div>
            </div>

            <textarea
              maxLength={10000}
              value={draftContent}
              onChange={(e) => setDraftContent(e.target.value)}
              placeholder="Write your notes, ideas, meeting action items, or agent instructions here…"
              className="flex-1 min-h-[260px] w-full resize-none rounded-2xl bg-[#07122a]/70 border border-white/10 p-4 text-sm text-slate-100 leading-relaxed placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
            />

            <div className="flex items-center justify-between text-[11px] font-mono text-slate-400 shrink-0">
              <span>{wordCount} words</span>
              <span>
                {user
                  ? 'Synced to your database'
                  : 'Saved locally (sign in to sync across devices)'}
              </span>
            </div>
          </section>
        </div>
      )}

      {/* FULL-PAGE ALSTEIN MESSAGING TAB */}
      {activeTab === 'alstein' && (
        <ALSteinChatPanel operatorName={operatorName} onToast={onToast} />
      )}

      {/* FULL-PAGE TELEGRAM CHAT TAB */}
      {activeTab === 'telegram' && (
        <TelegramChatPanel
          operatorName={operatorName}
          onToast={onToast}
          onOpenTelegramSetup={onOpenTelegramSetup}
        />
      )}
    </div>
  );
}
