import React, { useState } from 'react';
import {
  Activity,
  Bot,
  Radar,
  ChevronRight,
  Cloud,
  Coins,
  ExternalLink,
  FolderKanban,
  Gauge,
  GitBranch,
  HelpCircle,
  Home,
  Layers,
  ListTodo,
  Route,
  ScrollText,
  Settings,
  Smartphone,
  Terminal,
  Wrench,
  X,
} from 'lucide-react';
import type { NavSection } from '../types';
import { ELFABRIX_LOGO_SRC } from './OpenClawArt';

interface SidebarProps {
  activeSection: NavSection;
  onSelect: (section: NavSection) => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  activeAgentCount: number;
  applicationCount: number;
  queuedTaskCount: number;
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
  queuedTaskCount,
  onQuickLink,
}: SidebarProps) {
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  const navItems: NavItemDef[] = [
    { id: 'agents', label: 'Agent Registry', icon: Bot, count: activeAgentCount },
    {
      id: 'applications',
      label: 'Multi-Agent Project Application',
      icon: FolderKanban,
      count: applicationCount,
    },
    {
      id: 'agent-application',
      label: 'Agent Project Application',
      icon: Layers,
      count: applicationCount,
    },
    {
      id: 'app-application',
      label: 'App Project Application',
      icon: Smartphone,
      count: applicationCount,
    },
    {
      id: 'workflows',
      label: 'Workflows',
      icon: GitBranch,
      subItems: [
        { label: 'Active Pipelines', section: 'workflows' },
        { label: 'Evaluations', section: 'evaluations' },
      ],
    },
    {
      id: 'tasks',
      label: 'Task Queue',
      icon: ListTodo,
      count: queuedTaskCount > 0 ? queuedTaskCount : undefined,
      subItems: [
        { label: 'Live Runs', section: 'tasks' },
        { label: 'Audit Logs', section: 'logs' },
      ],
    },
    { id: 'routing', label: 'Model Routing', icon: Route },
    { id: 'evaluations', label: 'Evaluations', icon: Gauge },
    { id: 'spend', label: 'Token Spend', icon: Coins },
    { id: 'tools', label: 'Memory & Tools', icon: Wrench },
    { id: 'api', label: 'API', icon: Terminal },
    { id: 'logs', label: 'Reports & Logs', icon: ScrollText },
    { id: 'provider-discovery', label: 'Provider Discovery', icon: Radar },
    { id: 'workspace', label: 'Google Workspace', icon: Cloud },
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
          <span>Dashboard</span>
        </button>

        {/* Agent Modules Group */}
        <div>
          <p className="px-3 mb-2 text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
            Agent Modules
          </p>
          <nav className="space-y-1" aria-label="Agent Modules">
            {navItems.map((item) => {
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
                        <ChevronRight
                          className={`w-3.5 h-3.5 text-slate-500 transition-transform duration-150 ${
                            isOpen ? 'rotate-90 text-sky-300' : ''
                          }`}
                        />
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

        {/* Quick Links Group */}
        <div className="pt-2 border-t border-white/[0.07]">
          <p className="px-3 mb-2 text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
            Quick Links
          </p>
          <div className="space-y-1">
            {[
              { label: 'OpenClaw Docs', icon: Activity },
              { label: 'Gateway API', icon: Route },
              { label: 'Help & Support', icon: HelpCircle },
            ].map((link) => {
              const Icon = link.icon;
              return (
                <button
                  key={link.label}
                  type="button"
                  onClick={() => onQuickLink(link.label)}
                  className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-[13px] font-medium text-slate-300 hover:text-white hover:bg-white/[0.05] whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className="w-4 h-4 text-slate-400 shrink-0" />
                    <span>{link.label}</span>
                  </span>
                  <ExternalLink className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Bottom Brand Crest */}
      <div className="px-4 py-4 border-t border-white/[0.07] flex flex-col items-center text-center">
        <div className="logo-float-wrap w-[2cm] h-[2cm] mb-1">
          <img
            src={ELFABRIX_LOGO_SRC}
            alt="ElFabriX AI Automation & Development logo"
            referrerPolicy="no-referrer"
            className="logo-wing-img w-full h-full object-contain select-none"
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
