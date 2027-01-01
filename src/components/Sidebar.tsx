import React, { useState } from 'react';
import {
  Activity,
  Bot,
  ChevronRight,
  Crown,
  Database,
  Folder,
  FolderKanban,
  Globe,
  Home,
  Plug,
  Send,
  Settings,
  Smartphone,
  Wrench,
  X,
} from 'lucide-react';
import type { ApplicationStatus, NavSection, ProjectApplication } from '../types';
import { PLATFORM_ARCHITECTURE_LAYERS } from '../data/architectureData';
const BRAND_CREST_LOGO_SRC = '/assets/aistudio/Logo_ko__1__5063b60d.png';

interface SidebarProps {
  activeSection: NavSection;
  onSelect: (section: NavSection) => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  activeAgentCount: number;
  applicationCount: number;
  webappCount?: number;
  appProjectCount?: number;
  queuedTaskCount: number;
  portfolioApps?: ProjectApplication[];
  webAppNavItems?: ProjectApplication[];
  appProjectNavItems?: ProjectApplication[];
  onQuickLink: (label: string) => void;
}

interface NavItemDef {
  id: NavSection;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  subItems?: { label: string; section: NavSection }[];
  count?: number;
}

export function Sidebar({
  activeSection,
  onSelect,
  mobileOpen,
  onCloseMobile,
  activeAgentCount,
  applicationCount,
  webappCount = 0,
  appProjectCount = 0,
  portfolioApps = [],
  webAppNavItems = [],
  appProjectNavItems = [],
  onQuickLink,
}: SidebarProps) {
  const [expanded, setExpanded] = useState<Record<string, boolean>>({
    'platform-architecture': false,
  });

  const chiefExecutiveNavItems: NavItemDef[] = [
    {
      id: 'elfabrix',
      label: 'ElFabriX',
      icon: Crown,
    },
    { id: 'agents', label: 'Single Agent Monitor', icon: Bot, count: activeAgentCount },
    { id: 'logs', label: 'Activity & Logs', icon: Activity },
    { id: 'telegram', label: 'Telegram', icon: Send },
    { id: 'diagnostics', label: 'Diagnostics, Fix & Devices', icon: Wrench },
    { id: 'api', label: 'Integrations', icon: Plug },
  ];

  const studioNavItems: NavItemDef[] = [
    {
      id: 'applications',
      label: 'Multi-Agent Applications',
      icon: FolderKanban,
      count: applicationCount,
    },
    {
      id: 'app-application',
      label: 'App Project Application',
      icon: Smartphone,
      count: appProjectCount,
    },
    {
      id: 'webapp-application',
      label: 'WebApp Project Application',
      icon: Globe,
      count: webappCount,
    },
  ];

  const portfolioDotColor: Record<ApplicationStatus, string> = {
    Active: 'bg-emerald-400',
    Staging: 'bg-sky-400',
    Planning: 'bg-violet-400',
    Paused: 'bg-amber-400',
  };

  const portfolioNavItems: Array<NavItemDef & { status?: ApplicationStatus }> =
    portfolioApps.map((app) => ({
      id: `portfolio-${app.id}` as NavSection,
      label: app.name,
      icon: FolderKanban,
      status: app.status,
    }));

  const architectureNavItems = PLATFORM_ARCHITECTURE_LAYERS;

  const systemNavItems: NavItemDef[] = [
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  const handleSelect = (section: NavSection) => {
    onSelect(section);
    onCloseMobile();
  };

  const toggleExpand = (id: string) => {
    setExpanded((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const content = (
    <aside className="flex flex-col h-full w-[280px] bg-[#071128] border-r border-[#1a2e5a]/70 text-slate-200 select-none">
      {/* Mobile close bar */}
      <div className="flex items-center justify-between px-4 pt-4 pb-2 lg:hidden">
        <span className="text-sm font-semibold text-white">Navigation</span>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation menu"
          className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/10"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Scrollable Navigation */}
      <div className="flex-1 overflow-y-auto px-3 pt-4 pb-4 space-y-5">
        {/* Primary Dashboard Item */}
        <button
          type="button"
          onClick={() => handleSelect('dashboard')}
          className={`w-full flex items-center gap-3 px-4 py-2.5 rounded-xl text-sm font-semibold whitespace-nowrap shrink-0 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${
            activeSection === 'dashboard'
              ? 'nav-active-pill text-white'
              : 'text-slate-300 hover:text-white hover:bg-white/[0.06]'
          }`}
        >
          <Home className="w-[18px] h-[18px] shrink-0" />
          <span>DASHBOARD</span>
        </button>

        {/* ELFABRIX COMMAND CENTER Group */}
        <div className="pt-2 border-t border-white/[0.07]">
          <p className="px-3 mb-2 text-[11px] font-semibold tracking-wider text-slate-400">
            ELFABRIX COMMAND CENTER
          </p>
          <nav className="space-y-1" aria-label="ELFABRIX COMMAND CENTER">
            {chiefExecutiveNavItems.map((item) => {
              const Icon = item.icon;
              const isActive =
                activeSection === item.id ||
                (item.id === 'diagnostics' && activeSection === 'efx-mod-i');
              const hasSub = Boolean(item.subItems?.length);
              const isOpen = Boolean(expanded[item.id]);
              return (
                <div key={item.id}>
                  <button
                    type="button"
                    onClick={() => {
                      handleSelect(item.id);
                      if (hasSub && isActive) toggleExpand(item.id);
                      if (hasSub && !isOpen) {
                        setExpanded((prev) => ({ ...prev, [item.id]: true }));
                      }
                    }}
                    className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-[12.5px] font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${
                      isActive
                        ? 'bg-sky-500/18 text-white border border-sky-400/30'
                        : 'text-slate-300 hover:text-white hover:bg-white/[0.05] border border-transparent'
                    }`}
                    title={item.label}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <Icon
                        className={`w-[17px] h-[17px] shrink-0 ${
                          isActive ? 'text-sky-300' : 'text-slate-400'
                        }`}
                      />
                      <span className="truncate">{item.label}</span>
                    </span>
                    {hasSub && (
                      <span
                        className={`text-[10px] text-slate-500 transition-transform duration-150 ${
                          isOpen ? 'rotate-90 text-sky-300' : ''
                        }`}
                      >
                        ›
                      </span>
                    )}
                  </button>

                  {hasSub && isOpen && (
                    <div className="ml-6 mt-1 mb-1 space-y-0.5">
                      {item.subItems!.map((sub) => (
                        <button
                          key={sub.section}
                          type="button"
                          onClick={() => handleSelect(sub.section)}
                          title={sub.label}
                          className={`w-full text-left px-2.5 py-1.5 rounded-md text-xs font-medium truncate transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${
                            activeSection === sub.section
                              ? 'text-sky-300 bg-sky-500/15'
                              : 'text-slate-400 hover:text-slate-100 hover:bg-white/[0.04]'
                          }`}
                        >
                          {sub.label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </nav>
        </div>

        {/* WEB APPLICATION WORK RELATED Group */}
        <div className="pt-2 border-t border-white/[0.07]">
          <p className="px-3 mb-2 text-[11px] font-semibold tracking-wider text-slate-400">
            WEB APPLICATION WORK RELATED
          </p>
          <nav className="space-y-1" aria-label="WEB APPLICATION WORK RELATED">
            {(() => {
              const isActive = activeSection === 'datasphere';
              return (
                <button
                  type="button"
                  onClick={() => handleSelect('datasphere')}
                  className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-[12.5px] font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${
                    isActive
                      ? 'bg-sky-500/18 text-white border border-sky-400/30'
                      : 'text-slate-300 hover:text-white hover:bg-white/[0.05] border border-transparent'
                  }`}
                  title="DataSphere"
                  aria-current={isActive ? 'page' : undefined}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Database
                      className={`w-[17px] h-[17px] shrink-0 ${
                        isActive ? 'text-sky-300' : 'text-slate-400'
                      }`}
                    />
                    <span className="truncate">DataSphere</span>
                  </span>
                </button>
              );
            })()}
          </nav>
        </div>

        {/* AGENT-OS and APP DEVELOPMENT Group */}
        <div className="pt-2 border-t border-white/[0.07]">
          <p className="px-3 mb-2 text-[11px] font-semibold tracking-wider text-slate-400">
            AGENT-OS and APP DEVELOPMENT
          </p>
          <nav className="space-y-1" aria-label="AGENT-OS and APP DEVELOPMENT">
            {studioNavItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeSection === item.id;
              const hasSub = Boolean(item.subItems?.length);
              const isOpen = Boolean(expanded[item.id]);

              return (
                <div key={item.id}>
                  <button
                    type="button"
                    onClick={() => {
                      handleSelect(item.id);
                      if (hasSub) toggleExpand(item.id);
                    }}
                    className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-[12.5px] font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${
                      isActive
                        ? 'bg-sky-500/18 text-white border border-sky-400/30'
                        : 'text-slate-300 hover:text-white hover:bg-white/[0.05] border border-transparent'
                    }`}
                    title={item.label}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <Icon
                        className={`w-[17px] h-[17px] shrink-0 ${
                          isActive ? 'text-sky-300' : 'text-slate-400'
                        }`}
                      />
                      <span className="truncate">{item.label}</span>
                    </span>
                    <span className="flex items-center gap-1.5 shrink-0">
                      {typeof item.count === 'number' && (
                        <span className="text-[11px] font-mono tabular-nums text-sky-300/90">
                          {item.count}
                        </span>
                      )}
                      {hasSub && (
                        <span
                          className={`text-[10px] text-slate-500 transition-transform duration-150 ${
                            isOpen ? 'rotate-90 text-sky-300' : ''
                          }`}
                        >
                          ›
                        </span>
                      )}
                    </span>
                  </button>

                  {hasSub && isOpen && (
                    <div className="ml-8 mt-1 mb-1 space-y-0.5">
                      {item.subItems!.map((sub) => (
                        <button
                          key={sub.label}
                          type="button"
                          onClick={() => handleSelect(sub.section)}
                          className={`w-full text-left px-2.5 py-1.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors ${
                            activeSection === sub.section
                              ? 'text-sky-300 bg-sky-500/10'
                              : 'text-slate-400 hover:text-slate-100 hover:bg-white/[0.04]'
                          }`}
                        >
                          {sub.label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </nav>
        </div>

        {/* PORTFOLIO Group */}
        <div className="pt-2 border-t border-white/[0.07]">
          <p className="px-3 mb-2 text-[11px] font-semibold tracking-wider text-slate-400">
            PORTFOLIO
          </p>
          <nav className="space-y-1 min-h-[8px]" aria-label="PORTFOLIO">
            {portfolioNavItems.length === 0 ? (
              <p className="px-3 py-1 text-[11px] text-slate-500">
                No deployed apps yet
              </p>
            ) : (
              portfolioNavItems.map((item) => {
                const Icon = item.icon;
                const isActive = activeSection === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelect(item.id)}
                    className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-[12.5px] font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${
                      isActive
                        ? 'bg-sky-500/18 text-white border border-sky-400/30'
                        : 'text-slate-300 hover:text-white hover:bg-white/[0.05] border border-transparent'
                    }`}
                    title={item.label}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <Icon
                        className={`w-[17px] h-[17px] shrink-0 ${
                          isActive ? 'text-sky-300' : 'text-slate-400'
                        }`}
                      />
                      <span className="truncate">{item.label}</span>
                    </span>
                    {item.status && (
                      <span
                        className={`w-2 h-2 rounded-full shrink-0 ${portfolioDotColor[item.status]}`}
                        title={item.status}
                      />
                    )}
                  </button>
                );
              })
            )}
          </nav>
        </div>

        {/* WEB APPLICATION Group */}
        <div className="pt-2 border-t border-white/[0.07]">
          <p className="px-3 mb-2 text-[11px] font-semibold tracking-wider text-slate-400">
            WEB APPLICATION
          </p>
          <nav className="space-y-1 min-h-[8px]" aria-label="WEB APPLICATION">
            {webAppNavItems.length === 0 ? (
              <p className="px-3 py-1 text-[11px] text-slate-500">
                No web apps yet
              </p>
            ) : (
              webAppNavItems.map((app) => {
                const navId = `webapp-${app.id}` as NavSection;
                const isActive = activeSection === navId;
                return (
                  <button
                    key={navId}
                    type="button"
                    onClick={() => handleSelect(navId)}
                    className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-[12.5px] font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${
                      isActive
                        ? 'bg-sky-500/18 text-white border border-sky-400/30'
                        : 'text-slate-300 hover:text-white hover:bg-white/[0.05] border border-transparent'
                    }`}
                    title={app.name}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <Globe
                        className={`w-[17px] h-[17px] shrink-0 ${
                          isActive ? 'text-sky-300' : 'text-slate-400'
                        }`}
                      />
                      <span className="truncate">{app.name}</span>
                    </span>
                    <span
                      className={`w-2 h-2 rounded-full shrink-0 ${portfolioDotColor[app.status]}`}
                      title={app.status}
                    />
                  </button>
                );
              })
            )}
          </nav>
        </div>

        {/* APP PROJECT Group */}
        <div className="pt-2 border-t border-white/[0.07]">
          <p className="px-3 mb-2 text-[11px] font-semibold tracking-wider text-slate-400">
            APP PROJECT
          </p>
          <nav className="space-y-1 min-h-[8px]" aria-label="APP PROJECT">
            {appProjectNavItems.length === 0 ? (
              <p className="px-3 py-1 text-[11px] text-slate-500">
                No completed apps yet
              </p>
            ) : (
              appProjectNavItems.map((app) => {
                const navId = `app-project-${app.id}` as NavSection;
                const isActive = activeSection === navId;
                return (
                  <button
                    key={navId}
                    type="button"
                    onClick={() => handleSelect(navId)}
                    className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-[12.5px] font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${
                      isActive
                        ? 'bg-sky-500/18 text-white border border-sky-400/30'
                        : 'text-slate-300 hover:text-white hover:bg-white/[0.05] border border-transparent'
                    }`}
                    title={app.name}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <Folder
                        className={`w-[17px] h-[17px] shrink-0 ${
                          isActive ? 'text-amber-300' : 'text-amber-400/80'
                        }`}
                      />
                      <span className="truncate">{app.name}</span>
                    </span>
                    <span
                      className={`w-2 h-2 rounded-full shrink-0 ${portfolioDotColor[app.status]}`}
                      title={app.status}
                    />
                  </button>
                );
              })
            )}
          </nav>
        </div>

        {/* PLATFORM ARCHITECTURE Group */}
        <div className="pt-2 border-t border-white/[0.07]">
          {(() => {
            const isArchOpen = Boolean(expanded['platform-architecture']);
            const isArchActive = architectureNavItems.some((item) => item.id === activeSection);
            return (
              <>
                <button
                  type="button"
                  onClick={() => toggleExpand('platform-architecture')}
                  aria-expanded={isArchOpen}
                  aria-controls="platform-architecture-nav"
                  className={`w-full flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg text-[11px] font-semibold tracking-wider transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${
                    isArchActive
                      ? 'text-sky-300 hover:bg-white/[0.05]'
                      : 'text-slate-400 hover:text-white hover:bg-white/[0.05]'
                  }`}
                >
                  <span className="truncate">PLATFORM ARCHITECTURE</span>
                  <span className="flex items-center gap-1.5 shrink-0">
                    <span className="text-[10.5px] font-mono tabular-nums text-slate-500">
                      {architectureNavItems.length}
                    </span>
                    <ChevronRight
                      className={`w-3.5 h-3.5 transition-transform duration-150 ${
                        isArchOpen ? 'rotate-90 text-sky-300' : 'text-slate-500'
                      }`}
                    />
                  </span>
                </button>
                {isArchOpen && (
                  <nav
                    id="platform-architecture-nav"
                    className="mt-1.5 space-y-1"
                    aria-label="PLATFORM ARCHITECTURE"
                  >
                    {architectureNavItems.map((item) => {
                      const isActive = activeSection === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => handleSelect(item.id)}
                          className={`w-full text-left px-2.5 py-2 rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${
                            isActive
                              ? 'bg-sky-500/18 text-white border border-sky-400/30'
                              : 'text-slate-300 hover:text-white hover:bg-white/[0.05] border border-transparent'
                          }`}
                          title={`${item.number} ${item.title} — ${item.subtitle}`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className={`inline-flex items-center justify-center min-w-[22px] px-1 py-0.5 rounded-full text-[10px] font-mono font-semibold shrink-0 ${
                                isActive
                                  ? 'bg-sky-500/30 text-sky-200 border border-sky-400/40'
                                  : 'bg-white/[0.06] text-slate-300 border border-white/[0.08]'
                              }`}
                            >
                              {item.number}
                            </span>
                            <span className="text-[12.5px] font-semibold truncate">
                              {item.title}
                            </span>
                          </div>
                          <p className="mt-0.5 pl-[30px] text-[10px] leading-snug text-slate-400 truncate">
                            {item.subtitle}
                          </p>
                        </button>
                      );
                    })}
                  </nav>
                )}
              </>
            );
          })()}
        </div>

        {/* System Settings Group */}
        <div className="pt-2 border-t border-white/[0.07]">
          <nav className="space-y-1" aria-label="System Settings">
            {systemNavItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelect(item.id)}
                  className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-[12.5px] font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${
                    isActive
                      ? 'bg-sky-500/18 text-white border border-sky-400/30'
                      : 'text-slate-300 hover:text-white hover:bg-white/[0.05] border border-transparent'
                  }`}
                  title={item.label}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Icon
                      className={`w-[17px] h-[17px] shrink-0 ${
                        isActive ? 'text-sky-300' : 'text-slate-400'
                      }`}
                    />
                    <span className="truncate">{item.label}</span>
                  </span>
                </button>
              );
            })}
          </nav>
        </div>
      </div>

      {/* Bottom Brand Crest */}
      <div className="px-4 py-4 border-t border-white/[0.07] flex flex-col items-center text-center">
        <div className="ex-brand-logo-wrap w-[3cm] h-[3cm] mb-2">
          <img
            src={BRAND_CREST_LOGO_SRC}
            alt="ElFabriX AI Automation & Development logo"
            referrerPolicy="no-referrer"
            className="ex-brand-logo-img w-full h-full object-contain select-none"
          />
        </div>
        <p className="text-xs font-bold tracking-tight text-white">
          ElFabriX AI Automation &amp; Development
        </p>
        <p className="text-[10.5px] text-slate-400 tracking-wide mt-0.5">
          Coordinate · Reason · Execute
        </p>
      </div>
    </aside>
  );

  return (
    <>
      {/* Desktop persistent sidebar */}
      <div className="hidden lg:block shrink-0 h-[calc(100vh-90px)] sticky top-[90px]">
        {content}
      </div>

      {/* Mobile slide-over drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/70 backdrop-blur-xs"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-10 h-full shadow-2xl">{content}</div>
        </div>
      )}
    </>
  );
}
