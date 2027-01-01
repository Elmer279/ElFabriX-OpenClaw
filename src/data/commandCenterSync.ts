import type { NavSection } from '../types';

export type TruthStatus =
  | 'Live Verified'
  | 'Needs Setup'
  | 'Unavailable'
  | 'Demo Data'
  | 'Planned';

export interface CommandCenterArea {
  order: number;
  id: string;
  name: string;
  purpose: string;
  targetSection: NavSection;
  sourceLabel: string;
  defaultStatus: TruthStatus;
  category: 'Core' | 'Monitoring' | 'Messaging' | 'Operations' | 'Governance';
  linkedOffice?: string;
}

export const COMMAND_CENTER_AREAS: CommandCenterArea[] = [
  {
    order: 1,
    id: 'cc-overview',
    name: 'Command Overview',
    purpose: 'Global health, verified counts, alerts, recent activity, and Orb quick entry.',
    targetSection: 'dashboard',
    sourceLabel: 'App state + backend APIs',
    defaultStatus: 'Live Verified',
    category: 'Core',
    linkedOffice: 'Executive Office',
  },
  {
    order: 2,
    id: 'cc-orb',
    name: 'ElFabriX',
    purpose: 'Primary voice & text conversational interface with transcript preview and confirmation.',
    targetSection: 'elfabrix',
    sourceLabel: '/api/elfabrix/orb & /api/elfabrix/orb/speak',
    defaultStatus: 'Live Verified',
    category: 'Core',
    linkedOffice: 'ElFabriX Central Command',
  },
  {
    order: 3,
    id: 'cc-multi-agent',
    name: 'Multi-Agent Applications',
    purpose: 'Application registry, verified status, agent rosters, and orchestration overview.',
    targetSection: 'applications',
    sourceLabel: '/api/applications',
    defaultStatus: 'Live Verified',
    category: 'Monitoring',
    linkedOffice: 'Engineering & Studios',
  },
  {
    order: 4,
    id: 'cc-single-agent',
    name: 'Single Agent Monitor',
    purpose: 'Detailed agent identity, state, heartbeat staleness, logs, and controls.',
    targetSection: 'agents',
    sourceLabel: '/api/agents',
    defaultStatus: 'Live Verified',
    category: 'Monitoring',
    linkedOffice: 'Agent Registry',
  },
  {
    order: 5,
    id: 'cc-logs',
    name: 'Activity & Logs',
    purpose: 'Live event stream, searchable audit trail, and JSON export across agents and apps.',
    targetSection: 'logs',
    sourceLabel: '/api/activity',
    defaultStatus: 'Live Verified',
    category: 'Monitoring',
    linkedOffice: 'Operations Telemetry & Audit',
  },
  {
    order: 6,
    id: 'cc-telegram',
    name: 'Telegram',
    purpose: 'Server-side Bot API connection, test alerts, allowlist policy, and delivery audit.',
    targetSection: 'telegram',
    sourceLabel: '/api/laptop-manager/telegram/*',
    defaultStatus: 'Needs Setup',
    category: 'Messaging',
    linkedOffice: 'External Alerts Bridge',
  },
  {
    order: 7,
    id: 'cc-diagnostics',
    name: 'Diagnostics, Fix & Devices',
    purpose: 'Unified live backend, Supabase, Google Sheets, AI keys, MCP probe, Windows host monitoring, and allowlisted 8-step recovery operated by Yoda & Fixer.',
    targetSection: 'diagnostics',
    sourceLabel: '/api/health · /api/supabase/schema · /api/secrets/status · /api/laptop-manager/*',
    defaultStatus: 'Live Verified',
    category: 'Operations',
    linkedOffice: 'IT & Repair Office',
  },
  {
    order: 8,
    id: 'cc-integrations',
    name: 'Integrations',
    purpose: 'OpenClaw gateway, Telegram, AI providers, FreeLLMAPI, webhooks, and Workspace.',
    targetSection: 'api',
    sourceLabel: '/api/api-integrations',
    defaultStatus: 'Live Verified',
    category: 'Governance',
    linkedOffice: 'Platform Architecture',
  },
  {
    order: 9,
    id: 'cc-settings',
    name: 'Settings',
    purpose: 'RBAC roles, preferences, notifications, retention, security, and appearance.',
    targetSection: 'settings',
    sourceLabel: '/api/settings',
    defaultStatus: 'Live Verified',
    category: 'Governance',
    linkedOffice: 'Security & Governance',
  },
];

export const DIAGNOSTIC_RECOVERY_STEPS = [
  { step: 1, name: 'Detect', detail: 'Capture issue from real health, heartbeat, or event signal.' },
  { step: 2, name: 'Classify', detail: 'Set severity, affected app/agent/device, and scope.' },
  { step: 3, name: 'Diagnose', detail: 'Run non-destructive read-only checks and collect logs.' },
  { step: 4, name: 'Recommend', detail: 'Explain likely root cause, risk level, and expected impact.' },
  { step: 5, name: 'Approve', detail: 'Require explicit user confirmation for sensitive actions.' },
  { step: 6, name: 'Execute', detail: 'Run only allowlisted backend or local agent commands.' },
  { step: 7, name: 'Verify', detail: 'Re-check live health before marking an issue resolved.' },
  { step: 8, name: 'Record', detail: 'Write redacted audit entry with actor, target, and result.' },
];

export interface ItRepairPlaybook {
  id: string;
  title: string;
  symptom: string;
  resolution: string;
  severity: 'Routine' | 'High' | 'Setup';
  actionLabel: string;
  targetSection?: NavSection;
  actionType?: 'verify-keys' | 'navigate' | 'focus-mcp';
}

export const IT_REPAIR_PLAYBOOKS: ItRepairPlaybook[] = [
  {
    id: 'pb-ai-latency',
    title: 'Slow Orb / AI Timeout Recovery',
    symptom: 'Internal Chat hangs or shows timeout errors during peak Gemini latency.',
    resolution: 'Automatic fast fallback routes Orb and Master replies to Cohere (command-a-03-2025) or Groq when Gemini exceeds timeout.',
    severity: 'High',
    actionLabel: 'Verify AI Keys',
    actionType: 'verify-keys',
  },
  {
    id: 'pb-telegram-bridge',
    title: 'Telegram Bot & Auto-Reply Check',
    symptom: '@Master_ElFabriX_bot misses messages or stops replying in Telegram Chat.',
    resolution: 'Verify TELEGRAMBOTTOKEN connectivity, confirm paired user Chat ID, keep Auto-Reply ON, and avoid running a second polling CLI on the same token.',
    severity: 'Routine',
    actionLabel: 'Open Telegram Setup',
    targetSection: 'telegram',
    actionType: 'navigate',
  },
  {
    id: 'pb-mcp-connectivity',
    title: 'MCP Server Endpoint Onboarding',
    symptom: 'WebApp Studio reports MCP servers unavailable or untested.',
    resolution: 'Use the HTTPS MCP Endpoint Probe below to validate reachability before attaching a server URL to studio agents.',
    severity: 'Setup',
    actionLabel: 'Test MCP URL',
    actionType: 'focus-mcp',
  },
  {
    id: 'pb-laptop-agent',
    title: 'Windows Host Telemetry & Repairs',
    symptom: 'CPU, disk, battery, and local repair execution show awaiting host setup.',
    resolution: 'Download and run the companion Python agent from AI Laptop Manager to stream live hardware telemetry and execute approved allowlisted repairs.',
    severity: 'Setup',
    actionLabel: 'Open Laptop Manager',
    targetSection: 'efx-mod-i',
    actionType: 'navigate',
  },
];

export const TRUTHFULNESS_RULES = [
  'No fake live status: never show Running, Healthy, Connected, or Completed without a real source.',
  'Heartbeat is not task success: a heartbeat confirms responsiveness only.',
  'Unknown, Unavailable, and Stale are valid honest states when telemetry cannot be verified.',
  'Backend confirmation required: never mark an action successful before the backend confirms it.',
  'Demo Data must always be clearly labeled so it is never confused with live telemetry.',
];

export const RBAC_ROLES = [
  {
    role: 'Viewer',
    permissions: 'Read-only access to Overview, monitors, activity, and redacted logs.',
  },
  {
    role: 'Operator',
    permissions: 'Can talk to ElFabriX, run safe read-only diagnostics, and manage inbox drafts.',
  },
  {
    role: 'Administrator',
    permissions: 'Can approve repairs, manage schedules, and configure non-secret integrations.',
  },
  {
    role: 'Owner (Sir Elmer)',
    permissions: 'Full authority over secrets policy, RBAC roles, destructive approvals, and deployments.',
  },
];
