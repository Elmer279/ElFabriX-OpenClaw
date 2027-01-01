import React, { useEffect, useRef, useState } from 'react';
import { Bell, Camera, ChevronDown, Loader2, Menu, Search, Settings, ShieldCheck, UserCircle2 } from 'lucide-react';
import type {
  AgentRecord,
  AgentTask,
  AppNotification,
  NavSection,
  ProjectApplication,
  WorkflowPipeline,
} from '../types';
import { OpenClawEmblem, OperatorAvatar, TopBannerBackdrop } from './OpenClawArt';
import {
  ALLOWED_IMAGE_TYPES,
  MAX_UPLOAD_BYTES,
  cropAndResizeToDataUrl,
} from './OperatorPhotoCard';

interface HeaderBarProps {
  workspaceName: string;
  operatorName: string;
  operatorRole: string;
  operatorPhoto?: string;
  agents: AgentRecord[];
  applications?: ProjectApplication[];
  tasks: AgentTask[];
  workflows: WorkflowPipeline[];
  notifications: AppNotification[];
  onToggleMobileMenu: () => void;
  onNavigate: (section: NavSection) => void;
  onInspectAgent: (agent: AgentRecord) => void;
  onMarkAllNotificationsRead: () => void;
  onMarkNotificationRead: (id: string) => void;
  onUpdateOperatorPhoto?: (dataUrl: string) => void;
  onOpenAccountSettings?: () => void;
}

export function HeaderBar({
  workspaceName,
  operatorName,
  operatorRole,
  operatorPhoto,
  agents,
  applications = [],
  tasks,
  workflows,
  notifications,
  onToggleMobileMenu,
  onNavigate,
  onInspectAgent,
  onMarkAllNotificationsRead,
  onMarkNotificationRead,
  onUpdateOperatorPhoto,
  onOpenAccountSettings,
}: HeaderBarProps) {
  const [query, setQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);

  const searchRef = useRef<HTMLDivElement>(null);
  const notifRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);
  const photoInputRef = useRef<HTMLInputElement>(null);

  const handlePhotoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !onUpdateOperatorPhoto) return;
    setPhotoError(null);
    if (!ALLOWED_IMAGE_TYPES.has(file.type.toLowerCase())) {
      setPhotoError('Select a PNG, JPG, WebP, or GIF image.');
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      setPhotoError('Image must be under 8 MB.');
      return;
    }
    setUploadingPhoto(true);
    try {
      const dataUrl = await cropAndResizeToDataUrl(file);
      onUpdateOperatorPhoto(dataUrl);
      setProfileOpen(false);
    } catch (err) {
      setPhotoError(err instanceof Error ? err.message : 'Unable to process image.');
    } finally {
      setUploadingPhoto(false);
    }
  };

  const unreadCount = notifications.filter((n) => !n.read).length;

  useEffect(() => {
    const onDocClick = (event: MouseEvent) => {
      if (searchRef.current && !searchRef.current.contains(event.target as Node)) {
        setSearchFocused(false);
      }
      if (notifRef.current && !notifRef.current.contains(event.target as Node)) {
        setNotifOpen(false);
      }
      if (profileRef.current && !profileRef.current.contains(event.target as Node)) {
        setProfileOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setSearchFocused(false);
        setNotifOpen(false);
        setProfileOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  const normalized = query.trim().toLowerCase();
  const matchedAgents = normalized
    ? agents
        .filter(
          (a) =>
            a.name.toLowerCase().includes(normalized) ||
            a.role.toLowerCase().includes(normalized) ||
            a.model.toLowerCase().includes(normalized)
        )
        .slice(0, 4)
    : [];
  const matchedApplications = normalized
    ? applications
        .filter(
          (app) =>
            app.name.toLowerCase().includes(normalized) ||
            app.code.toLowerCase().includes(normalized) ||
            app.summary.toLowerCase().includes(normalized) ||
            (app.applicationType || '').toLowerCase().includes(normalized)
        )
        .slice(0, 4)
    : [];
  const matchedTasks = normalized
    ? tasks
        .filter(
          (t) =>
            t.title.toLowerCase().includes(normalized) ||
            t.agentName.toLowerCase().includes(normalized)
        )
        .slice(0, 3)
    : [];
  const matchedWorkflows = normalized
    ? workflows
        .filter(
          (w) =>
            w.name.toLowerCase().includes(normalized) ||
            w.category.toLowerCase().includes(normalized)
        )
        .slice(0, 3)
    : [];
  const hasResults =
    matchedAgents.length > 0 ||
    matchedApplications.length > 0 ||
    matchedTasks.length > 0 ||
    matchedWorkflows.length > 0;

  const resolveApplicationTarget = (app: ProjectApplication): NavSection => {
    if (app.deployedToPortfolio) return `portfolio-${app.id}`;
    if (app.applicationType === 'webapp' && app.deployedToWebApps) return `webapp-${app.id}`;
    if (app.applicationType === 'mobile' && app.deployedToAppProjects) return `app-project-${app.id}`;
    if (app.applicationType === 'webapp') return 'webapp-application';
    if (app.applicationType === 'mobile') return 'app-application';
    return 'applications';
  };

  return (
    <header className="sticky top-0 z-40 h-[90px] w-full overflow-visible border-b border-sky-400/20 bg-[#07142e]">
      <div className="relative h-full w-full flex items-center justify-between gap-4 px-4 lg:px-6 overflow-hidden">
        <TopBannerBackdrop />

        {/* Left: Brand mark */}
        <div className="relative z-10 flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onToggleMobileMenu}
            aria-label="Open navigation menu"
            className="lg:hidden p-2 rounded-lg text-slate-200 hover:bg-white/10"
          >
            <Menu className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={() => onNavigate('dashboard')}
            className="flex items-center gap-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 rounded-lg"
          >
            <OpenClawEmblem className="w-[2cm] h-[2cm] shrink-0" />
            <div className="leading-tight">
              <div className="text-base sm:text-[17px] font-bold tracking-tight text-white whitespace-nowrap">
                {workspaceName}
              </div>
            </div>
          </button>
        </div>

        {/* Center motto */}
        <div className="relative z-10 hidden 2xl:flex flex-col items-center text-center pointer-events-none select-none">
          <span className="text-[15px] font-semibold tracking-tight text-white drop-shadow-sm whitespace-nowrap">
            Orchestrating Specialized Agents
          </span>
          <span className="text-xs text-sky-100/85 whitespace-nowrap">
            Built for Reliable Autonomous Delivery
          </span>
        </div>

        {/* Right: Search + Notifications + Profile */}
        <div className="relative z-10 flex items-center gap-3 shrink-0">
          {/* Search box */}
          <div ref={searchRef} className="relative hidden md:block">
            <label htmlFor="openclaw-global-search" className="sr-only">
              Search agents, projects, workflows, or tasks
            </label>
            <Search className="w-4 h-4 text-slate-300 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              id="openclaw-global-search"
              type="search"
              value={query}
              onFocus={() => setSearchFocused(true)}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search agent, project, task..."
              className="w-[240px] lg:w-[270px] h-9 pl-9 pr-3 rounded-full bg-[#09152e]/85 border border-white/15 text-xs text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-sky-400/70 focus:bg-[#09152e]"
            />
          </div>

          {/* Notification bell */}
          <div ref={notifRef} className="relative">
            <button
              type="button"
              onClick={() => {
                setNotifOpen((prev) => !prev);
                setProfileOpen(false);
              }}
              aria-label={`Notifications (${unreadCount} unread)`}
              className="relative w-9 h-9 rounded-full flex items-center justify-center bg-[#09152e]/75 border border-white/15 text-slate-200 hover:text-white hover:border-sky-300/50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
            >
              <Bell className="w-4 h-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[17px] h-[17px] px-1 rounded-full bg-rose-500 text-[10px] font-bold text-white flex items-center justify-center tabular-nums">
                  {unreadCount}
                </span>
              )}
            </button>
          </div>

          {/* Operator Profile */}
          <div ref={profileRef} className="relative">
            <button
              type="button"
              onClick={() => {
                setProfileOpen((prev) => !prev);
                setNotifOpen(false);
              }}
              className="flex items-center gap-2.5 pl-1 pr-2 py-1 rounded-full bg-[#09152e]/65 border border-white/10 hover:border-sky-300/40 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
            >
              <OperatorAvatar name={operatorName} photoUrl={operatorPhoto} />
              <div className="hidden sm:block text-left leading-tight">
                <div className="text-xs font-semibold text-white whitespace-nowrap">
                  {operatorName}
                </div>
                {operatorRole && (
                  <div className="text-[10.5px] text-slate-300 whitespace-nowrap">
                    {operatorRole}
                  </div>
                )}
              </div>
              <ChevronDown className="w-3.5 h-3.5 text-slate-300 hidden sm:block shrink-0" />
            </button>
          </div>
        </div>
      </div>

      {/* Dropdown portals anchored below header so backdrop overflow-hidden never clips them */}
      {searchFocused && normalized.length > 0 && (
        <div
          onMouseDown={(e) => e.stopPropagation()}
          className="absolute right-4 lg:right-[190px] top-[84px] z-50 w-[320px] rounded-xl bg-[#0c1a3a] border border-sky-400/25 shadow-2xl p-2 space-y-2"
        >
          {!hasResults ? (
            <p className="px-3 py-4 text-xs text-slate-400 text-center">
              No matches found for &ldquo;{query}&rdquo;.
            </p>
          ) : (
            <>
              {matchedAgents.length > 0 && (
                <div>
                  <p className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    Agents
                  </p>
                  {matchedAgents.map((agent) => (
                    <button
                      key={agent.id}
                      type="button"
                      onClick={() => {
                        onInspectAgent(agent);
                        setSearchFocused(false);
                        setQuery('');
                      }}
                      className="w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-left hover:bg-white/[0.06] text-xs"
                    >
                      <div>
                        <div className="font-semibold text-white">{agent.name}</div>
                        <div className="text-[11px] text-slate-400">
                          {agent.role} · {agent.model}
                        </div>
                      </div>
                      <span className="text-[11px] text-sky-300">{agent.status}</span>
                    </button>
                  ))}
                </div>
              )}

              {matchedApplications.length > 0 && (
                <div>
                  <p className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    Projects &amp; Apps
                  </p>
                  {matchedApplications.map((app) => (
                    <button
                      key={app.id}
                      type="button"
                      onClick={() => {
                        onNavigate(resolveApplicationTarget(app));
                        setSearchFocused(false);
                        setQuery('');
                      }}
                      className="w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-left hover:bg-white/[0.06] text-xs"
                    >
                      <div className="min-w-0 pr-2">
                        <div className="font-semibold text-white truncate">{app.name}</div>
                        <div className="text-[11px] text-slate-400 truncate">
                          {app.code} · {app.applicationType || 'multi'}
                        </div>
                      </div>
                      <span className="text-[11px] text-emerald-300 shrink-0">{app.status}</span>
                    </button>
                  ))}
                </div>
              )}

              {matchedWorkflows.length > 0 && (
                <div>
                  <p className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    Workflows
                  </p>
                  {matchedWorkflows.map((wf) => (
                    <button
                      key={wf.id}
                      type="button"
                      onClick={() => {
                        onNavigate('workflows');
                        setSearchFocused(false);
                        setQuery('');
                      }}
                      className="w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-left hover:bg-white/[0.06] text-xs"
                    >
                      <span className="font-medium text-white truncate">{wf.name}</span>
                      <span className="text-[11px] text-slate-400 shrink-0 ml-2">{wf.category}</span>
                    </button>
                  ))}
                </div>
              )}

              {matchedTasks.length > 0 && (
                <div>
                  <p className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    Tasks
                  </p>
                  {matchedTasks.map((task) => (
                    <button
                      key={task.id}
                      type="button"
                      onClick={() => {
                        onNavigate('tasks');
                        setSearchFocused(false);
                        setQuery('');
                      }}
                      className="w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-left hover:bg-white/[0.06] text-xs"
                    >
                      <span className="font-medium text-white truncate">{task.title}</span>
                      <span className="text-[11px] text-slate-400 shrink-0 ml-2">{task.status}</span>
                    </button>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      )}

      {notifOpen && (
        <div
          onMouseDown={(e) => e.stopPropagation()}
          className="absolute right-4 lg:right-24 top-[84px] z-50 w-[330px] rounded-xl bg-[#0c1a3a] border border-sky-400/25 shadow-2xl overflow-hidden"
        >
          <div className="flex items-center justify-between px-4 py-3 border-b border-white/[0.08]">
            <h2 className="text-xs font-semibold text-white">Alerts & Notices</h2>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={onMarkAllNotificationsRead}
                className="text-[11px] font-medium text-sky-300 hover:text-sky-200"
              >
                Mark all read
              </button>
            )}
          </div>
          <div className="max-h-[280px] overflow-y-auto divide-y divide-white/[0.06]">
            {notifications.map((n) => (
              <button
                key={n.id}
                type="button"
                onClick={() => {
                  onMarkNotificationRead(n.id);
                  onNavigate(n.section);
                  setNotifOpen(false);
                }}
                className={`w-full text-left px-4 py-3 hover:bg-white/[0.05] transition-colors ${
                  n.read ? 'opacity-70' : 'bg-sky-500/[0.06]'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="text-xs font-semibold text-white leading-snug">{n.title}</p>
                  <span className="text-[10.5px] text-slate-400 shrink-0 tabular-nums">
                    {n.time}
                  </span>
                </div>
                <p className="text-[11px] text-slate-400 mt-0.5 leading-snug">{n.body}</p>
              </button>
            ))}
          </div>
        </div>
      )}

      {profileOpen && (
        <div
          onMouseDown={(e) => e.stopPropagation()}
          className="absolute right-4 lg:right-6 top-[84px] z-50 w-[240px] rounded-xl bg-[#0c1a3a] border border-sky-400/25 shadow-2xl p-1.5"
        >
          <input
            ref={photoInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif"
            onChange={(e) => void handlePhotoSelect(e)}
            className="sr-only"
            aria-label="Upload owner photo"
          />
          <div className="px-3 py-2 border-b border-white/[0.07] mb-1 flex items-center gap-2.5">
            <OperatorAvatar
              name={operatorName}
              photoUrl={operatorPhoto}
              sizeClassName="w-9 h-9 text-xs"
              ringClassName="ring-2 ring-sky-400/35"
            />
            <div className="min-w-0">
              <p className="text-xs font-semibold text-white truncate">{operatorName}</p>
              <p className="text-[11px] text-slate-400 truncate">
                {operatorRole ? `${operatorRole} · ${workspaceName}` : workspaceName}
              </p>
            </div>
          </div>
          {onUpdateOperatorPhoto && (
            <button
              type="button"
              disabled={uploadingPhoto}
              onClick={() => photoInputRef.current?.click()}
              className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs text-sky-200 hover:bg-sky-500/15 hover:text-white disabled:opacity-60"
            >
              {uploadingPhoto ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-sky-300" />
              ) : (
                <Camera className="w-3.5 h-3.5 text-sky-300" />
              )}
              {operatorPhoto ? 'Replace Owner Photo' : 'Upload Owner Photo'}
            </button>
          )}
          {photoError && (
            <p className="px-3 py-1 text-[10.5px] text-rose-300">{photoError}</p>
          )}
          {onOpenAccountSettings && (
            <button
              type="button"
              onClick={() => {
                onOpenAccountSettings();
                setProfileOpen(false);
              }}
              className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs text-slate-200 hover:bg-white/[0.06] hover:text-white"
            >
              <UserCircle2 className="w-3.5 h-3.5 text-slate-400" />
              Owner Account &amp; Photo
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              onNavigate('settings');
              setProfileOpen(false);
            }}
            className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs text-slate-200 hover:bg-white/[0.06] hover:text-white"
          >
            <Settings className="w-3.5 h-3.5 text-slate-400" />
            Workspace Settings
          </button>
          <button
            type="button"
            onClick={() => {
              onNavigate('tools');
              setProfileOpen(false);
            }}
            className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs text-slate-200 hover:bg-white/[0.06] hover:text-white"
          >
            <ShieldCheck className="w-3.5 h-3.5 text-slate-400" />
            Tool Permissions
          </button>
        </div>
      )}
    </header>
  );
}
