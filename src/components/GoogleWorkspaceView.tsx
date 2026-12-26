import React, { useCallback, useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  ClipboardList,
  Cloud,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  FolderPlus,
  Loader2,
  LogOut,
  Mail,
  Plus,
  Presentation,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  Trash2,
  Video,
  X,
} from 'lucide-react';
import {
  clearCachedAccessToken,
  googleSignIn,
  googleSignOut,
  initAuth,
} from '../services/googleAuth';
import {
  appendSheetRow,
  createCalendarEvent,
  createDriveFolder,
  createGoogleDoc,
  createGoogleForm,
  createMeetSpace,
  createPresentation,
  createSpreadsheet,
  deleteCalendarEvent,
  getGoogleDoc,
  getGoogleForm,
  getMeetSpace,
  getPresentation,
  listCalendarEvents,
  listDriveFiles,
  listFormResponses,
  listGmailMessages,
  readSheetValues,
  sendGmailMessage,
  trashDriveFile,
  WorkspaceApiError,
  type CalendarEvent,
  type DriveFile,
  type GmailMessageSummary,
  type GoogleDocSummary,
  type GoogleFormSummary,
  type MeetSpace,
  type SlidesSummary,
  type SpreadsheetSummary,
} from '../services/workspaceApi';

type WorkspaceTab = 'drive' | 'sheets' | 'gmail' | 'calendar' | 'docs' | 'slides' | 'forms' | 'meet';

interface ConfirmActionState {
  title: string;
  description: string;
  confirmLabel: string;
  destructive?: boolean;
  onConfirm: () => Promise<void>;
}

interface GoogleWorkspaceViewProps {
  onToast: (msg: string) => void;
}

const SERVICE_TABS: {
  id: WorkspaceTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  summary: string;
}[] = [
  { id: 'drive', label: 'Drive', icon: FolderOpen, summary: 'Browse, search, organize, and manage Drive files' },
  { id: 'sheets', label: 'Sheets', icon: FileSpreadsheet, summary: 'Create spreadsheets, read ranges, and append rows' },
  { id: 'gmail', label: 'Gmail', icon: Mail, summary: 'Read recent inbox threads and send messages' },
  { id: 'calendar', label: 'Calendar', icon: Calendar, summary: 'View upcoming events, schedule, and remove entries' },
  { id: 'docs', label: 'Docs', icon: FileText, summary: 'Create and preview Google Docs documents' },
  { id: 'slides', label: 'Slides', icon: Presentation, summary: 'Create and inspect Google Slides decks' },
  { id: 'forms', label: 'Forms', icon: ClipboardList, summary: 'Create Google Forms and check response counts' },
  { id: 'meet', label: 'Meet', icon: Video, summary: 'Create and look up Google Meet meeting spaces' },
];

function GoogleSignInButton({
  onClick,
  disabled,
  label = 'Sign in with Google',
}: {
  onClick: () => void;
  disabled: boolean;
  label?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="inline-flex items-center justify-center gap-3 h-11 px-5 rounded-full bg-white text-[#1f1f1f] text-sm font-medium border border-[#dadce0] shadow-sm hover:bg-[#f8f9fa] active:bg-[#f1f3f4] disabled:opacity-60 disabled:cursor-not-allowed transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
    >
      <svg
        version="1.1"
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 48 48"
        className="w-5 h-5 shrink-0"
        aria-hidden="true"
      >
        <path
          fill="#EA4335"
          d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
        />
        <path
          fill="#4285F4"
          d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
        />
        <path
          fill="#FBBC05"
          d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
        />
        <path
          fill="#34A853"
          d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
        />
      </svg>
      <span>{disabled ? 'Connecting...' : label}</span>
    </button>
  );
}

function ListSkeleton() {
  return (
    <div className="space-y-2.5 animate-pulse" aria-label="Loading">
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="h-14 rounded-xl bg-white/[0.04] border border-white/[0.06]" />
      ))}
    </div>
  );
}

function formatDateTime(value?: string): string {
  if (!value) return '—';
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(parsed);
}

export function GoogleWorkspaceView({ onToast }: GoogleWorkspaceViewProps) {
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);
  const [needsAuth, setNeedsAuth] = useState(true);
  const [user, setUser] = useState<User | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<WorkspaceTab>('drive');
  const [confirmState, setConfirmState] = useState<ConfirmActionState | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [tabError, setTabError] = useState<string | null>(null);

  // Drive state
  const [driveFiles, setDriveFiles] = useState<DriveFile[]>([]);
  const [driveLoading, setDriveLoading] = useState(false);
  const [driveQuery, setDriveQuery] = useState('');
  const [newFolderName, setNewFolderName] = useState('');

  // Sheets state
  const [sheetTitle, setSheetTitle] = useState('');
  const [sheetIdInput, setSheetIdInput] = useState('');
  const [sheetRangeInput, setSheetRangeInput] = useState('A1:H20');
  const [sheetRowInput, setSheetRowInput] = useState('');
  const [sheetRows, setSheetRows] = useState<string[][]>([]);
  const [createdSheet, setCreatedSheet] = useState<SpreadsheetSummary | null>(null);
  const [sheetLoading, setSheetLoading] = useState(false);

  // Gmail state
  const [gmailMessages, setGmailMessages] = useState<GmailMessageSummary[]>([]);
  const [gmailLoading, setGmailLoading] = useState(false);
  const [gmailQuery, setGmailQuery] = useState('');
  const [mailTo, setMailTo] = useState('');
  const [mailSubject, setMailSubject] = useState('');
  const [mailBody, setMailBody] = useState('');

  // Calendar state
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [calendarLoading, setCalendarLoading] = useState(false);
  const [eventSummary, setEventSummary] = useState('');
  const [eventDescription, setEventDescription] = useState('');
  const [eventStart, setEventStart] = useState(() => {
    const d = new Date(Date.now() + 60 * 60 * 1000);
    d.setMinutes(0, 0, 0);
    return d.toISOString().slice(0, 16);
  });
  const [eventEnd, setEventEnd] = useState(() => {
    const d = new Date(Date.now() + 2 * 60 * 60 * 1000);
    d.setMinutes(0, 0, 0);
    return d.toISOString().slice(0, 16);
  });

  // Docs state
  const [docTitle, setDocTitle] = useState('');
  const [docIdInput, setDocIdInput] = useState('');
  const [activeDoc, setActiveDoc] = useState<GoogleDocSummary | null>(null);
  const [docLoading, setDocLoading] = useState(false);

  // Slides state
  const [slidesTitle, setSlidesTitle] = useState('');
  const [slidesIdInput, setSlidesIdInput] = useState('');
  const [activeSlides, setActiveSlides] = useState<SlidesSummary | null>(null);
  const [slidesLoading, setSlidesLoading] = useState(false);

  // Forms state
  const [formTitle, setFormTitle] = useState('');
  const [formIdInput, setFormIdInput] = useState('');
  const [activeForm, setActiveForm] = useState<GoogleFormSummary | null>(null);
  const [formResponsesCount, setFormResponsesCount] = useState<number | null>(null);
  const [formLoading, setFormLoading] = useState(false);

  // Meet state
  const [meetLookup, setMeetLookup] = useState('');
  const [activeMeet, setActiveMeet] = useState<MeetSpace | null>(null);
  const [meetLoading, setMeetLoading] = useState(false);

  useEffect(() => {
    const unsubscribe = initAuth(
      (signedInUser, token) => {
        setUser(signedInUser);
        setAccessToken(token);
        setNeedsAuth(false);
        setIsCheckingAuth(false);
      },
      () => {
        setUser(null);
        setAccessToken(null);
        setNeedsAuth(true);
        setIsCheckingAuth(false);
      }
    );
    return unsubscribe;
  }, []);

  const handleApiError = useCallback((err: unknown) => {
    if (err instanceof WorkspaceApiError && err.status === 401) {
      clearCachedAccessToken();
      setAccessToken(null);
      setNeedsAuth(true);
      setAuthNotice('Your Google session expired. Please sign in again to continue.');
      return;
    }
    const msg = err instanceof Error ? err.message : 'Request failed. Please try again.';
    setTabError(msg);
  }, []);

  const loadDrive = useCallback(
    async (token: string, query = '') => {
      setDriveLoading(true);
      setTabError(null);
      try {
        const files = await listDriveFiles(token, query);
        setDriveFiles(files);
      } catch (err) {
        handleApiError(err);
      } finally {
        setDriveLoading(false);
      }
    },
    [handleApiError]
  );

  const loadGmail = useCallback(
    async (token: string, query = '') => {
      setGmailLoading(true);
      setTabError(null);
      try {
        const messages = await listGmailMessages(token, query);
        setGmailMessages(messages);
      } catch (err) {
        handleApiError(err);
      } finally {
        setGmailLoading(false);
      }
    },
    [handleApiError]
  );

  const loadCalendar = useCallback(
    async (token: string) => {
      setCalendarLoading(true);
      setTabError(null);
      try {
        const items = await listCalendarEvents(token);
        setEvents(items);
      } catch (err) {
        handleApiError(err);
      } finally {
        setCalendarLoading(false);
      }
    },
    [handleApiError]
  );

  useEffect(() => {
    if (!accessToken || needsAuth) return;
    setTabError(null);
    if (activeTab === 'drive') void loadDrive(accessToken, driveQuery);
    if (activeTab === 'gmail') void loadGmail(accessToken, gmailQuery);
    if (activeTab === 'calendar') void loadCalendar(accessToken);
  }, [accessToken, needsAuth, activeTab, loadDrive, loadGmail, loadCalendar]);

  const handleSignIn = async () => {
    setIsLoggingIn(true);
    setAuthNotice(null);
    try {
      const result = await googleSignIn();
      setUser(result.user);
      setAccessToken(result.accessToken);
      setNeedsAuth(false);
      onToast(`Connected as ${result.user.email || result.user.displayName || 'Google user'}`);
    } catch {
      setAuthNotice('Sign-in was cancelled or blocked. Please allow pop-ups and try again.');
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleSignOut = async () => {
    await googleSignOut();
    setUser(null);
    setAccessToken(null);
    setNeedsAuth(true);
    setDriveFiles([]);
    setGmailMessages([]);
    setEvents([]);
    setSheetRows([]);
    setCreatedSheet(null);
    setActiveDoc(null);
    setActiveSlides(null);
    setActiveForm(null);
    setFormResponsesCount(null);
    setActiveMeet(null);
    onToast('Disconnected Google Workspace');
  };

  const runConfirmedAction = async () => {
    if (!confirmState) return;
    setConfirmBusy(true);
    setTabError(null);
    try {
      await confirmState.onConfirm();
      setConfirmState(null);
    } catch (err) {
      handleApiError(err);
      setConfirmState(null);
    } finally {
      setConfirmBusy(false);
    }
  };

  if (isCheckingAuth) {
    return (
      <div className="panel-surface rounded-2xl p-12 flex flex-col items-center justify-center gap-3 text-slate-300">
        <Loader2 className="w-6 h-6 animate-spin text-sky-400" />
        <p className="text-sm font-medium">Checking Google Workspace session...</p>
      </div>
    );
  }

  if (needsAuth || !accessToken) {
    return (
      <div className="panel-surface rounded-2xl p-6 sm:p-10 max-w-4xl mx-auto">
        <div className="flex flex-col items-center text-center space-y-5">
          <div className="w-14 h-14 rounded-2xl bg-sky-500/15 border border-sky-400/30 flex items-center justify-center text-sky-300">
            <Cloud className="w-7 h-7" />
          </div>
          <div className="space-y-2 max-w-2xl">
            <h1 className="text-2xl sm:text-3xl font-bold text-white tracking-tight">
              Connect Google Workspace
            </h1>
            <p className="text-sm text-slate-300 leading-relaxed">
              Sign in with your Google account to work directly with live files, spreadsheets,
              emails, calendar events, docs, slides, forms, and Meet spaces. No data is pre-filled
              or stored without your permission, and every change asks for confirmation first.
            </p>
          </div>

          {authNotice && (
            <div className="w-full max-w-lg flex items-center gap-2 px-4 py-3 rounded-xl bg-amber-500/15 border border-amber-400/35 text-xs text-amber-100">
              <AlertTriangle className="w-4 h-4 shrink-0 text-amber-300" />
              <span>{authNotice}</span>
            </div>
          )}

          <GoogleSignInButton onClick={() => void handleSignIn()} disabled={isLoggingIn} />

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 w-full pt-4 text-left">
            {SERVICE_TABS.map((service) => {
              const Icon = service.icon;
              return (
                <div
                  key={service.id}
                  className="rounded-xl bg-[#07142e]/80 border border-white/[0.08] p-3.5 space-y-1.5"
                >
                  <div className="flex items-center gap-2 text-sky-300">
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="text-xs font-semibold text-white">{service.label}</span>
                  </div>
                  <p className="text-[11px] text-slate-400 leading-snug">{service.summary}</p>
                </div>
              );
            })}
          </div>

          <div className="flex items-center gap-2 text-[11px] text-slate-400 pt-1">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span>Access tokens stay strictly in memory and are cleared on sign-out.</span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header card */}
      <div className="panel-surface rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5 min-w-0">
          {user?.photoURL ? (
            <img
              src={user.photoURL}
              alt={user.displayName || 'Google account'}
              referrerPolicy="no-referrer"
              className="w-11 h-11 rounded-full border border-sky-400/35 shrink-0"
            />
          ) : (
            <div className="w-11 h-11 rounded-full bg-sky-500/20 border border-sky-400/35 flex items-center justify-center text-sky-300 font-bold shrink-0">
              {(user?.displayName || user?.email || 'G').slice(0, 1).toUpperCase()}
            </div>
          )}
          <div className="min-w-0">
            <h1 className="text-lg font-bold text-white truncate">Google Workspace Hub</h1>
            <p className="text-xs text-slate-300 truncate">
              {user?.displayName ? `${user.displayName} · ` : ''}
              {user?.email ?? 'Connected'}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void handleSignIn()}
            disabled={isLoggingIn}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium text-sky-200 bg-sky-500/15 border border-sky-400/30 hover:bg-sky-500/25 transition-colors"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Refresh Auth
          </button>
          <button
            type="button"
            onClick={() => void handleSignOut()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium text-slate-200 bg-white/[0.06] border border-white/10 hover:bg-rose-500/20 hover:border-rose-400/40 hover:text-rose-100 transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </div>
      </div>

      {/* Service tabs */}
      <div className="flex flex-wrap gap-2">
        {SERVICE_TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setActiveTab(tab.id);
                setTabError(null);
              }}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors ${
                active
                  ? 'bg-sky-500/25 text-white border border-sky-400/45'
                  : 'bg-[#091632] text-slate-300 border border-white/[0.08] hover:text-white hover:border-sky-400/25'
              }`}
            >
              <Icon className={`w-3.5 h-3.5 ${active ? 'text-sky-300' : 'text-slate-400'}`} />
              {tab.label}
            </button>
          );
        })}
      </div>

      {tabError && (
        <div className="flex items-start gap-2.5 px-4 py-3 rounded-xl bg-rose-500/15 border border-rose-400/35 text-xs text-rose-100">
          <AlertTriangle className="w-4 h-4 text-rose-300 shrink-0 mt-0.5" />
          <span className="flex-1">{tabError}</span>
          <button
            type="button"
            onClick={() => setTabError(null)}
            className="text-rose-200 hover:text-white"
            aria-label="Dismiss error"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* DRIVE TAB */}
      {activeTab === 'drive' && (
        <div className="panel-surface rounded-2xl p-5 space-y-5">
          <div className="flex flex-col lg:flex-row gap-3">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void loadDrive(accessToken, driveQuery);
              }}
              className="flex flex-1 gap-2"
            >
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={driveQuery}
                  onChange={(e) => setDriveQuery(e.target.value)}
                  placeholder="Search Drive files by name..."
                  className="w-full h-10 pl-9 pr-3 rounded-xl bg-[#07142e] border border-white/12 text-xs text-white placeholder:text-slate-400 focus:outline-none focus:border-sky-400/60"
                />
              </div>
              <button
                type="submit"
                className="px-4 h-10 rounded-xl bg-sky-600 hover:bg-sky-500 text-xs font-semibold text-white transition-colors"
              >
                Search
              </button>
            </form>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                const name = newFolderName.trim();
                if (!name) return;
                setConfirmState({
                  title: 'Create Google Drive folder?',
                  description: `Create a new folder named "${name}" in your Google Drive?`,
                  confirmLabel: 'Create Folder',
                  onConfirm: async () => {
                    await createDriveFolder(accessToken, name);
                    setNewFolderName('');
                    onToast(`Created folder "${name}"`);
                    await loadDrive(accessToken, driveQuery);
                  },
                });
              }}
              className="flex gap-2"
            >
              <input
                type="text"
                value={newFolderName}
                onChange={(e) => setNewFolderName(e.target.value)}
                placeholder="New folder name..."
                className="h-10 px-3 rounded-xl bg-[#07142e] border border-white/12 text-xs text-white placeholder:text-slate-400 focus:outline-none focus:border-sky-400/60"
              />
              <button
                type="submit"
                disabled={!newFolderName.trim()}
                className="inline-flex items-center gap-1.5 px-3.5 h-10 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-xs font-semibold text-white transition-colors"
              >
                <FolderPlus className="w-3.5 h-3.5" />
                Create
              </button>
            </form>
          </div>

          {driveLoading ? (
            <ListSkeleton />
          ) : driveFiles.length === 0 ? (
            <p className="text-xs text-slate-400 text-center py-8">
              No Drive files found matching your search.
            </p>
          ) : (
            <div className="divide-y divide-white/[0.06]">
              {driveFiles.map((file) => (
                <div
                  key={file.id}
                  className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-white truncate">{file.name}</div>
                    <div className="text-[11px] text-slate-400 truncate">
                      {file.mimeType} · Updated {formatDateTime(file.modifiedTime)}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {file.webViewLink && (
                      <a
                        href={file.webViewLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-medium text-sky-300 bg-sky-500/12 border border-sky-400/25 hover:bg-sky-500/20"
                      >
                        Open
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        setConfirmState({
                          title: 'Move file to Trash?',
                          description: `Move "${file.name}" to your Google Drive Trash? You can restore it from Trash later.`,
                          confirmLabel: 'Move to Trash',
                          destructive: true,
                          onConfirm: async () => {
                            await trashDriveFile(accessToken, file.id);
                            onToast(`Moved "${file.name}" to Trash`);
                            await loadDrive(accessToken, driveQuery);
                          },
                        })
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-medium text-rose-200 bg-rose-500/12 border border-rose-400/25 hover:bg-rose-500/25"
                    >
                      <Trash2 className="w-3 h-3" />
                      Trash
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* SHEETS TAB */}
      {activeTab === 'sheets' && (
        <div className="panel-surface rounded-2xl p-5 space-y-5">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const title = sheetTitle.trim();
                if (!title) return;
                setConfirmState({
                  title: 'Create Google Sheet?',
                  description: `Create a new spreadsheet titled "${title}" in your Google Drive?`,
                  confirmLabel: 'Create Sheet',
                  onConfirm: async () => {
                    const sheet = await createSpreadsheet(accessToken, title);
                    setCreatedSheet(sheet);
                    setSheetIdInput(sheet.spreadsheetId);
                    setSheetTitle('');
                    onToast(`Created spreadsheet "${title}"`);
                  },
                });
              }}
              className="rounded-xl bg-[#07142e]/80 border border-white/[0.08] p-4 space-y-3"
            >
              <h2 className="text-sm font-semibold text-white">Create Spreadsheet</h2>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={sheetTitle}
                  onChange={(e) => setSheetTitle(e.target.value)}
                  placeholder="Spreadsheet title..."
                  className="flex-1 h-10 px-3 rounded-xl bg-[#050c1d] border border-white/12 text-xs text-white placeholder:text-slate-400 focus:outline-none focus:border-sky-400/60"
                />
                <button
                  type="submit"
                  disabled={!sheetTitle.trim()}
                  className="px-4 h-10 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-xs font-semibold text-white"
                >
                  Create
                </button>
              </div>
              {createdSheet && (
                <div className="flex items-center justify-between gap-2 text-xs text-emerald-200 bg-emerald-500/10 border border-emerald-400/25 rounded-lg px-3 py-2">
                  <span className="truncate font-mono">{createdSheet.spreadsheetId}</span>
                  {createdSheet.spreadsheetUrl && (
                    <a
                      href={createdSheet.spreadsheetUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-sky-300 shrink-0"
                    >
                      Open <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
              )}
            </form>

            <div className="rounded-xl bg-[#07142e]/80 border border-white/[0.08] p-4 space-y-3">
              <h2 className="text-sm font-semibold text-white">Read & Append Rows</h2>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input
                  type="text"
                  value={sheetIdInput}
                  onChange={(e) => setSheetIdInput(e.target.value)}
                  placeholder="Spreadsheet ID"
                  className="sm:col-span-2 h-10 px-3 rounded-xl bg-[#050c1d] border border-white/12 text-xs text-white placeholder:text-slate-400 focus:outline-none focus:border-sky-400/60"
                />
                <input
                  type="text"
                  value={sheetRangeInput}
                  onChange={(e) => setSheetRangeInput(e.target.value)}
                  placeholder="A1:H20"
                  className="h-10 px-3 rounded-xl bg-[#050c1d] border border-white/12 text-xs text-white placeholder:text-slate-400 focus:outline-none focus:border-sky-400/60"
                />
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={!sheetIdInput.trim() || sheetLoading}
                  onClick={async () => {
                    setSheetLoading(true);
                    setTabError(null);
                    try {
                      const rows = await readSheetValues(accessToken, sheetIdInput, sheetRangeInput);
                      setSheetRows(rows);
                    } catch (err) {
                      handleApiError(err);
                    } finally {
                      setSheetLoading(false);
                    }
                  }}
                  className="px-3.5 h-9 rounded-lg bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-xs font-semibold text-white"
                >
                  {sheetLoading ? 'Loading...' : 'Read Range'}
                </button>
                <input
                  type="text"
                  value={sheetRowInput}
                  onChange={(e) => setSheetRowInput(e.target.value)}
                  placeholder="Comma-separated row values..."
                  className="flex-1 min-w-[160px] h-9 px-3 rounded-lg bg-[#050c1d] border border-white/12 text-xs text-white placeholder:text-slate-400 focus:outline-none focus:border-sky-400/60"
                />
                <button
                  type="button"
                  disabled={!sheetIdInput.trim() || !sheetRowInput.trim()}
                  onClick={() => {
                    const values = sheetRowInput.split(',').map((v) => v.trim());
                    setConfirmState({
                      title: 'Append row to Google Sheet?',
                      description: `Append [${values.join(', ')}] to spreadsheet ${sheetIdInput.trim()} at range ${sheetRangeInput || 'A1'}?`,
                      confirmLabel: 'Append Row',
                      onConfirm: async () => {
                        await appendSheetRow(accessToken, sheetIdInput, values, 'A1');
                        setSheetRowInput('');
                        onToast('Row appended to spreadsheet');
                        const rows = await readSheetValues(accessToken, sheetIdInput, sheetRangeInput);
                        setSheetRows(rows);
                      },
                    });
                  }}
                  className="px-3.5 h-9 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-xs font-semibold text-white"
                >
                  Append
                </button>
              </div>
            </div>
          </div>

          {sheetRows.length > 0 ? (
            <div className="overflow-x-auto rounded-xl border border-white/[0.08]">
              <table className="w-full text-xs text-left">
                <tbody>
                  {sheetRows.map((row, rIdx) => (
                    <tr key={rIdx} className="border-b border-white/[0.06] last:border-b-0">
                      {row.map((cell, cIdx) => (
                        <td key={cIdx} className="px-3 py-2 text-slate-200 whitespace-nowrap">
                          {cell}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="text-xs text-slate-400 text-center py-4">
              Enter a Spreadsheet ID and click Read Range to view live cells.
            </p>
          )}
        </div>
      )}

      {/* GMAIL TAB */}
      {activeTab === 'gmail' && (
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-5">
          <div className="lg:col-span-3 panel-surface rounded-2xl p-5 space-y-4">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void loadGmail(accessToken, gmailQuery);
              }}
              className="flex gap-2"
            >
              <input
                type="text"
                value={gmailQuery}
                onChange={(e) => setGmailQuery(e.target.value)}
                placeholder="Filter inbox (e.g. from:alice is:unread)..."
                className="flex-1 h-10 px-3 rounded-xl bg-[#07142e] border border-white/12 text-xs text-white placeholder:text-slate-400 focus:outline-none focus:border-sky-400/60"
              />
              <button
                type="submit"
                className="px-4 h-10 rounded-xl bg-sky-600 hover:bg-sky-500 text-xs font-semibold text-white"
              >
                Refresh
              </button>
            </form>

            {gmailLoading ? (
              <ListSkeleton />
            ) : gmailMessages.length === 0 ? (
              <p className="text-xs text-slate-400 text-center py-8">No Gmail messages matched.</p>
            ) : (
              <div className="divide-y divide-white/[0.06]">
                {gmailMessages.map((msg) => (
                  <div key={msg.id} className="py-3 space-y-1">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-sm font-semibold text-white">{msg.subject}</p>
                      <span className="text-[10.5px] text-slate-400 shrink-0">{msg.date}</span>
                    </div>
                    <p className="text-[11px] text-sky-300 truncate">{msg.from}</p>
                    <p className="text-xs text-slate-300 line-clamp-2">{msg.snippet}</p>
                  </div>
                ))}
              </div>
            )}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!mailTo.trim() || !mailSubject.trim() || !mailBody.trim()) return;
              setConfirmState({
                title: 'Send email via Gmail?',
                description: `Send an email to "${mailTo.trim()}" with subject "${mailSubject.trim()}" from your Gmail account?`,
                confirmLabel: 'Send Email',
                onConfirm: async () => {
                  await sendGmailMessage(accessToken, mailTo, mailSubject, mailBody);
                  setMailTo('');
                  setMailSubject('');
                  setMailBody('');
                  onToast('Email sent via Gmail');
                  await loadGmail(accessToken, gmailQuery);
                },
              });
            }}
            className="lg:col-span-2 panel-surface rounded-2xl p-5 space-y-3 h-fit"
          >
            <h2 className="text-sm font-semibold text-white flex items-center gap-2">
              <Send className="w-4 h-4 text-sky-300" />
              Compose Email
            </h2>
            <input
              type="email"
              required
              value={mailTo}
              onChange={(e) => setMailTo(e.target.value)}
              placeholder="Recipient email..."
              className="w-full h-10 px-3 rounded-xl bg-[#07142e] border border-white/12 text-xs text-white placeholder:text-slate-400 focus:outline-none focus:border-sky-400/60"
            />
            <input
              type="text"
              required
              value={mailSubject}
              onChange={(e) => setMailSubject(e.target.value)}
              placeholder="Subject..."
              className="w-full h-10 px-3 rounded-xl bg-[#07142e] border border-white/12 text-xs text-white placeholder:text-slate-400 focus:outline-none focus:border-sky-400/60"
            />
            <textarea
              required
              rows={5}
              value={mailBody}
              onChange={(e) => setMailBody(e.target.value)}
              placeholder="Message body..."
              className="w-full p-3 rounded-xl bg-[#07142e] border border-white/12 text-xs text-white placeholder:text-slate-400 focus:outline-none focus:border-sky-400/60 resize-none"
            />
            <button
              type="submit"
              className="w-full h-10 rounded-xl bg-sky-600 hover:bg-sky-500 text-xs font-semibold text-white transition-colors"
            >
              Review &amp; Send
            </button>
          </form>
        </div>
      )}

      {/* CALENDAR TAB */}
      {activeTab === 'calendar' && (
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-5">
          <div className="lg:col-span-3 panel-surface rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-white">Upcoming Events</h2>
              <button
                type="button"
                onClick={() => void loadCalendar(accessToken)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-sky-200 bg-sky-500/15 border border-sky-400/30 hover:bg-sky-500/25"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Refresh
              </button>
            </div>
            {calendarLoading ? (
              <ListSkeleton />
            ) : events.length === 0 ? (
              <p className="text-xs text-slate-400 text-center py-8">No upcoming events found.</p>
            ) : (
              <div className="divide-y divide-white/[0.06]">
                {events.map((ev) => (
                  <div key={ev.id} className="py-3 flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-white truncate">
                        {ev.summary || '(Untitled event)'}
                      </p>
                      <p className="text-[11px] text-sky-300">
                        {formatDateTime(ev.start?.dateTime || ev.start?.date)}
                      </p>
                      {ev.description && (
                        <p className="text-xs text-slate-400 mt-1 line-clamp-2">{ev.description}</p>
                      )}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {ev.htmlLink && (
                        <a
                          href={ev.htmlLink}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="p-1.5 rounded-lg text-sky-300 bg-sky-500/12 border border-sky-400/25 hover:bg-sky-500/20"
                          aria-label="Open in Google Calendar"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          setConfirmState({
                            title: 'Delete Calendar event?',
                            description: `Permanently delete "${ev.summary || 'Untitled event'}" from your primary Google Calendar?`,
                            confirmLabel: 'Delete Event',
                            destructive: true,
                            onConfirm: async () => {
                              await deleteCalendarEvent(accessToken, ev.id);
                              onToast('Calendar event deleted');
                              await loadCalendar(accessToken);
                            },
                          })
                        }
                        className="p-1.5 rounded-lg text-rose-200 bg-rose-500/12 border border-rose-400/25 hover:bg-rose-500/25"
                        aria-label="Delete event"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!eventSummary.trim() || !eventStart || !eventEnd) return;
              const startIso = new Date(eventStart).toISOString();
              const endIso = new Date(eventEnd).toISOString();
              setConfirmState({
                title: 'Create Calendar event?',
                description: `Add "${eventSummary.trim()}" (${formatDateTime(startIso)} – ${formatDateTime(endIso)}) to your primary Google Calendar?`,
                confirmLabel: 'Create Event',
                onConfirm: async () => {
                  await createCalendarEvent(accessToken, {
                    summary: eventSummary,
                    description: eventDescription,
                    startIso,
                    endIso,
                  });
                  setEventSummary('');
                  setEventDescription('');
                  onToast('Calendar event created');
                  await loadCalendar(accessToken);
                },
              });
            }}
            className="lg:col-span-2 panel-surface rounded-2xl p-5 space-y-3 h-fit"
          >
            <h2 className="text-sm font-semibold text-white flex items-center gap-2">
              <Plus className="w-4 h-4 text-sky-300" />
              New Calendar Event
            </h2>
            <input
              type="text"
              required
              value={eventSummary}
              onChange={(e) => setEventSummary(e.target.value)}
              placeholder="Event title..."
              className="w-full h-10 px-3 rounded-xl bg-[#07142e] border border-white/12 text-xs text-white placeholder:text-slate-400 focus:outline-none focus:border-sky-400/60"
            />
            <textarea
              rows={2}
              value={eventDescription}
              onChange={(e) => setEventDescription(e.target.value)}
              placeholder="Description (optional)..."
              className="w-full p-3 rounded-xl bg-[#07142e] border border-white/12 text-xs text-white placeholder:text-slate-400 focus:outline-none focus:border-sky-400/60 resize-none"
            />
            <label className="block text-[11px] text-slate-400">
              Start
              <input
                type="datetime-local"
                required
                value={eventStart}
                onChange={(e) => setEventStart(e.target.value)}
                className="mt-1 w-full h-9 px-3 rounded-lg bg-[#07142e] border border-white/12 text-xs text-white"
              />
            </label>
            <label className="block text-[11px] text-slate-400">
              End
              <input
                type="datetime-local"
                required
                value={eventEnd}
                onChange={(e) => setEventEnd(e.target.value)}
                className="mt-1 w-full h-9 px-3 rounded-lg bg-[#07142e] border border-white/12 text-xs text-white"
              />
            </label>
            <button
              type="submit"
              className="w-full h-10 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white"
            >
              Add Event
            </button>
          </form>
        </div>
      )}

      {/* DOCS TAB */}
      {activeTab === 'docs' && (
        <div className="panel-surface rounded-2xl p-5 space-y-5">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!docTitle.trim()) return;
                setConfirmState({
                  title: 'Create Google Doc?',
                  description: `Create a new Google Doc titled "${docTitle.trim()}" in your Drive?`,
                  confirmLabel: 'Create Doc',
                  onConfirm: async () => {
                    const doc = await createGoogleDoc(accessToken, docTitle);
                    setActiveDoc(doc);
                    setDocIdInput(doc.documentId);
                    setDocTitle('');
                    onToast(`Created Google Doc "${doc.title}"`);
                  },
                });
              }}
              className="rounded-xl bg-[#07142e]/80 border border-white/[0.08] p-4 space-y-3"
            >
              <h2 className="text-sm font-semibold text-white">Create Google Doc</h2>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={docTitle}
                  onChange={(e) => setDocTitle(e.target.value)}
                  placeholder="Document title..."
                  className="flex-1 h-10 px-3 rounded-xl bg-[#050c1d] border border-white/12 text-xs text-white placeholder:text-slate-400"
                />
                <button
                  type="submit"
                  disabled={!docTitle.trim()}
                  className="px-4 h-10 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-xs font-semibold text-white"
                >
                  Create
                </button>
              </div>
            </form>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!docIdInput.trim()) return;
                setDocLoading(true);
                setTabError(null);
                try {
                  const doc = await getGoogleDoc(accessToken, docIdInput);
                  setActiveDoc(doc);
                } catch (err) {
                  handleApiError(err);
                } finally {
                  setDocLoading(false);
                }
              }}
              className="rounded-xl bg-[#07142e]/80 border border-white/[0.08] p-4 space-y-3"
            >
              <h2 className="text-sm font-semibold text-white">Inspect Document by ID</h2>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={docIdInput}
                  onChange={(e) => setDocIdInput(e.target.value)}
                  placeholder="Google Doc ID..."
                  className="flex-1 h-10 px-3 rounded-xl bg-[#050c1d] border border-white/12 text-xs text-white placeholder:text-slate-400"
                />
                <button
                  type="submit"
                  disabled={!docIdInput.trim() || docLoading}
                  className="px-4 h-10 rounded-xl bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-xs font-semibold text-white"
                >
                  {docLoading ? 'Loading...' : 'Load'}
                </button>
              </div>
            </form>
          </div>

          {activeDoc ? (
            <div className="rounded-xl bg-[#07142e]/80 border border-sky-400/25 p-4 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-white">{activeDoc.title}</h3>
                <a
                  href={`https://docs.google.com/document/d/${encodeURIComponent(activeDoc.documentId)}/edit`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs text-sky-300 hover:text-sky-200"
                >
                  Open in Docs <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
              <p className="text-[11px] font-mono text-slate-400">ID: {activeDoc.documentId}</p>
              {activeDoc.bodyTextPreview && (
                <p className="text-xs text-slate-200 whitespace-pre-wrap pt-2 border-t border-white/[0.08]">
                  {activeDoc.bodyTextPreview}
                </p>
              )}
            </div>
          ) : (
            <p className="text-xs text-slate-400 text-center py-4">
              Create a new Google Doc or enter a Document ID to preview it.
            </p>
          )}
        </div>
      )}

      {/* SLIDES TAB */}
      {activeTab === 'slides' && (
        <div className="panel-surface rounded-2xl p-5 space-y-5">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!slidesTitle.trim()) return;
                setConfirmState({
                  title: 'Create Google Slides deck?',
                  description: `Create a new presentation titled "${slidesTitle.trim()}" in your Drive?`,
                  confirmLabel: 'Create Presentation',
                  onConfirm: async () => {
                    const deck = await createPresentation(accessToken, slidesTitle);
                    setActiveSlides(deck);
                    setSlidesIdInput(deck.presentationId);
                    setSlidesTitle('');
                    onToast(`Created presentation "${deck.title}"`);
                  },
                });
              }}
              className="rounded-xl bg-[#07142e]/80 border border-white/[0.08] p-4 space-y-3"
            >
              <h2 className="text-sm font-semibold text-white">Create Presentation</h2>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={slidesTitle}
                  onChange={(e) => setSlidesTitle(e.target.value)}
                  placeholder="Presentation title..."
                  className="flex-1 h-10 px-3 rounded-xl bg-[#050c1d] border border-white/12 text-xs text-white placeholder:text-slate-400"
                />
                <button
                  type="submit"
                  disabled={!slidesTitle.trim()}
                  className="px-4 h-10 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-xs font-semibold text-white"
                >
                  Create
                </button>
              </div>
            </form>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!slidesIdInput.trim()) return;
                setSlidesLoading(true);
                setTabError(null);
                try {
                  const deck = await getPresentation(accessToken, slidesIdInput);
                  setActiveSlides(deck);
                } catch (err) {
                  handleApiError(err);
                } finally {
                  setSlidesLoading(false);
                }
              }}
              className="rounded-xl bg-[#07142e]/80 border border-white/[0.08] p-4 space-y-3"
            >
              <h2 className="text-sm font-semibold text-white">Inspect Presentation by ID</h2>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={slidesIdInput}
                  onChange={(e) => setSlidesIdInput(e.target.value)}
                  placeholder="Presentation ID..."
                  className="flex-1 h-10 px-3 rounded-xl bg-[#050c1d] border border-white/12 text-xs text-white placeholder:text-slate-400"
                />
                <button
                  type="submit"
                  disabled={!slidesIdInput.trim() || slidesLoading}
                  className="px-4 h-10 rounded-xl bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-xs font-semibold text-white"
                >
                  {slidesLoading ? 'Loading...' : 'Load'}
                </button>
              </div>
            </form>
          </div>

          {activeSlides ? (
            <div className="rounded-xl bg-[#07142e]/80 border border-sky-400/25 p-4 flex items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-white">{activeSlides.title}</h3>
                <p className="text-xs text-slate-300 mt-0.5">
                  {activeSlides.slidesCount} slide{activeSlides.slidesCount === 1 ? '' : 's'} ·{' '}
                  <span className="font-mono text-slate-400">{activeSlides.presentationId}</span>
                </p>
              </div>
              <a
                href={`https://docs.google.com/presentation/d/${encodeURIComponent(activeSlides.presentationId)}/edit`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-xs text-sky-300 hover:text-sky-200 shrink-0"
              >
                Open in Slides <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          ) : (
            <p className="text-xs text-slate-400 text-center py-4">
              Create a new presentation or enter a Presentation ID to inspect it.
            </p>
          )}
        </div>
      )}

      {/* FORMS TAB */}
      {activeTab === 'forms' && (
        <div className="panel-surface rounded-2xl p-5 space-y-5">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!formTitle.trim()) return;
                setConfirmState({
                  title: 'Create Google Form?',
                  description: `Create a new Google Form titled "${formTitle.trim()}" in your Drive?`,
                  confirmLabel: 'Create Form',
                  onConfirm: async () => {
                    const form = await createGoogleForm(accessToken, formTitle);
                    setActiveForm(form);
                    setFormIdInput(form.formId);
                    setFormResponsesCount(0);
                    setFormTitle('');
                    onToast(`Created Google Form "${form.info?.title || formTitle.trim()}"`);
                  },
                });
              }}
              className="rounded-xl bg-[#07142e]/80 border border-white/[0.08] p-4 space-y-3"
            >
              <h2 className="text-sm font-semibold text-white">Create Google Form</h2>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={formTitle}
                  onChange={(e) => setFormTitle(e.target.value)}
                  placeholder="Form title..."
                  className="flex-1 h-10 px-3 rounded-xl bg-[#050c1d] border border-white/12 text-xs text-white placeholder:text-slate-400"
                />
                <button
                  type="submit"
                  disabled={!formTitle.trim()}
                  className="px-4 h-10 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-xs font-semibold text-white"
                >
                  Create
                </button>
              </div>
            </form>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!formIdInput.trim()) return;
                setFormLoading(true);
                setTabError(null);
                try {
                  const [form, responses] = await Promise.all([
                    getGoogleForm(accessToken, formIdInput),
                    listFormResponses(accessToken, formIdInput),
                  ]);
                  setActiveForm(form);
                  setFormResponsesCount(responses.length);
                } catch (err) {
                  handleApiError(err);
                } finally {
                  setFormLoading(false);
                }
              }}
              className="rounded-xl bg-[#07142e]/80 border border-white/[0.08] p-4 space-y-3"
            >
              <h2 className="text-sm font-semibold text-white">Inspect Form &amp; Responses</h2>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={formIdInput}
                  onChange={(e) => setFormIdInput(e.target.value)}
                  placeholder="Google Form ID..."
                  className="flex-1 h-10 px-3 rounded-xl bg-[#050c1d] border border-white/12 text-xs text-white placeholder:text-slate-400"
                />
                <button
                  type="submit"
                  disabled={!formIdInput.trim() || formLoading}
                  className="px-4 h-10 rounded-xl bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-xs font-semibold text-white"
                >
                  {formLoading ? 'Loading...' : 'Load'}
                </button>
              </div>
            </form>
          </div>

          {activeForm ? (
            <div className="rounded-xl bg-[#07142e]/80 border border-sky-400/25 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-white">
                  {activeForm.info?.title || 'Untitled Form'}
                </h3>
                <p className="text-xs text-slate-300 mt-0.5">
                  {activeForm.itemsCount ?? 0} item(s) · {formResponsesCount ?? 0} response(s) ·{' '}
                  <span className="font-mono text-slate-400">{activeForm.formId}</span>
                </p>
              </div>
              {activeForm.responderUri && (
                <a
                  href={activeForm.responderUri}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs text-sky-300 hover:text-sky-200 shrink-0"
                >
                  Open Form <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
            </div>
          ) : (
            <p className="text-xs text-slate-400 text-center py-4">
              Create a new Google Form or enter a Form ID to check its items and responses.
            </p>
          )}
        </div>
      )}

      {/* MEET TAB */}
      {activeTab === 'meet' && (
        <div className="panel-surface rounded-2xl p-5 space-y-5">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="rounded-xl bg-[#07142e]/80 border border-white/[0.08] p-4 space-y-3">
              <h2 className="text-sm font-semibold text-white">Create Google Meet Space</h2>
              <p className="text-xs text-slate-400">
                Create a live Google Meet room link under your connected Google account.
              </p>
              <button
                type="button"
                onClick={() =>
                  setConfirmState({
                    title: 'Create Google Meet space?',
                    description: 'Create a new Google Meet conference space under your account?',
                    confirmLabel: 'Create Meeting',
                    onConfirm: async () => {
                      const space = await createMeetSpace(accessToken);
                      setActiveMeet(space);
                      setMeetLookup(space.name);
                      onToast('Google Meet space created');
                    },
                  })
                }
                className="inline-flex items-center gap-2 px-4 h-10 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white"
              >
                <Video className="w-4 h-4" />
                Create Meeting Space
              </button>
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!meetLookup.trim()) return;
                setMeetLoading(true);
                setTabError(null);
                try {
                  const space = await getMeetSpace(accessToken, meetLookup);
                  setActiveMeet(space);
                } catch (err) {
                  handleApiError(err);
                } finally {
                  setMeetLoading(false);
                }
              }}
              className="rounded-xl bg-[#07142e]/80 border border-white/[0.08] p-4 space-y-3"
            >
              <h2 className="text-sm font-semibold text-white">Look Up Meeting Space</h2>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={meetLookup}
                  onChange={(e) => setMeetLookup(e.target.value)}
                  placeholder="spaces/... or meeting code"
                  className="flex-1 h-10 px-3 rounded-xl bg-[#050c1d] border border-white/12 text-xs text-white placeholder:text-slate-400"
                />
                <button
                  type="submit"
                  disabled={!meetLookup.trim() || meetLoading}
                  className="px-4 h-10 rounded-xl bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-xs font-semibold text-white"
                >
                  {meetLoading ? 'Loading...' : 'Fetch'}
                </button>
              </div>
            </form>
          </div>

          {activeMeet ? (
            <div className="rounded-xl bg-[#07142e]/80 border border-emerald-400/30 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 text-emerald-300 text-xs font-semibold">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>{activeMeet.name}</span>
                </div>
                {activeMeet.meetingCode && (
                  <p className="text-xs text-slate-300 mt-1">
                    Meeting code: <span className="font-mono text-white">{activeMeet.meetingCode}</span>
                  </p>
                )}
              </div>
              {activeMeet.meetingUri && (
                <a
                  href={activeMeet.meetingUri}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white shrink-0"
                >
                  Join Meet
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
            </div>
          ) : (
            <p className="text-xs text-slate-400 text-center py-4">
              Create a new Meet space or enter a space name to view its details.
            </p>
          )}
        </div>
      )}

      {/* Explicit confirmation dialog for all mutating/destructive Workspace actions */}
      {confirmState && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="workspace-confirm-title"
        >
          <div className="w-full max-w-md rounded-2xl bg-[#0c1a3a] border border-sky-400/30 shadow-2xl p-5 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div
                  className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                    confirmState.destructive
                      ? 'bg-rose-500/20 text-rose-300'
                      : 'bg-sky-500/20 text-sky-300'
                  }`}
                >
                  <AlertTriangle className="w-4 h-4" />
                </div>
                <h2 id="workspace-confirm-title" className="text-sm font-bold text-white">
                  {confirmState.title}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => !confirmBusy && setConfirmState(null)}
                className="text-slate-400 hover:text-white"
                aria-label="Close confirmation"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">{confirmState.description}</p>
            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={confirmBusy}
                onClick={() => setConfirmState(null)}
                className="px-4 py-2 rounded-xl text-xs font-medium text-slate-200 bg-white/[0.06] border border-white/10 hover:bg-white/[0.12] disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={confirmBusy}
                onClick={() => void runConfirmedAction()}
                className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold text-white disabled:opacity-50 ${
                  confirmState.destructive
                    ? 'bg-rose-600 hover:bg-rose-500'
                    : 'bg-sky-600 hover:bg-sky-500'
                }`}
              >
                {confirmBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                {confirmState.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
