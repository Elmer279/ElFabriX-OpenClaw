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
    name: 'AI Orb',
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
    id: 'cc-live-activity',
    name: 'Live Activity',
    purpose: 'Chronological normalized event stream across applications and agents.',
    targetSection: 'live-activity',
    sourceLabel: '/api/activity',
    defaultStatus: 'Live Verified',
    category: 'Monitoring',
    linkedOffice: 'Operations Telemetry',
  },
  {
    order: 6,
    id: 'cc-agent-comm',
    name: 'Agent Communication',
    purpose: 'Operational handoffs and workflow pipelines without exposing private reasoning.',
    targetSection: 'agent-communication',
    sourceLabel: '/api/workflows',
    defaultStatus: 'Live Verified',
    category: 'Monitoring',
    linkedOffice: 'Orchestration Mesh',
  },
  {
    order: 7,
    id: 'cc-messaging',
    name: 'Messaging Center',
    purpose: 'Unified inbox routing Orb chat, Telegram, internal agents, webhooks, and email.',
    targetSection: 'messaging-center',
    sourceLabel: 'Channel Adapters Hub',
    defaultStatus: 'Needs Setup',
    category: 'Messaging',
    linkedOffice: 'Communications Desk',
  },
  {
    order: 8,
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
    order: 9,
    id: 'cc-performance',
    name: 'Performance',
    purpose: 'Host/service latency, usage, uptime, and trends where a trusted source exists.',
    targetSection: 'performance',
    sourceLabel: '/api/health + Local Agent',
    defaultStatus: 'Unavailable',
    category: 'Operations',
    linkedOffice: 'IT Operations',
  },
  {
    order: 10,
    id: 'cc-logs',
    name: 'Logs & History',
    purpose: 'Searchable audit, execution, system, and integration logs with secret redaction.',
    targetSection: 'logs',
    sourceLabel: '/api/activity + /api/laptop-manager/logs',
    defaultStatus: 'Live Verified',
    category: 'Operations',
    linkedOffice: 'Audit & Compliance',
  },
  {
    order: 11,
    id: 'cc-diagnostics',
    name: 'Diagnostics & Fix',
    purpose: 'Evidence-based 8-step recovery center with allowlisted utilities and verification.',
    targetSection: 'diagnostics',
    sourceLabel: 'Diagnostics + AI Laptop Manager',
    defaultStatus: 'Needs Setup',
    category: 'Operations',
    linkedOffice: 'IT & Repair Office',
  },
  {
    order: 12,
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
    order: 13,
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

export interface MessagingChannelAdapter {
  id: string;
  name: string;
  priority: string;
  scope: string;
  approach: string;
  status: TruthStatus;
  envRequirement?: string;
}

export const MESSAGING_CHANNELS: MessagingChannelAdapter[] = [
  {
    id: 'ch-telegram',
    name: 'Telegram Bot API',
    priority: 'Priority 1',
    scope: 'Bot conversations, system alerts, repair reports, and allowlisted commands.',
    approach: 'Server-side Bot API token via Settings → Secrets (never exposed to browser).',
    status: 'Needs Setup',
    envRequirement: 'TELEGRAM_BOT_TOKEN · TELEGRAM_CHAT_ID',
  },
  {
    id: 'ch-orb',
    name: 'Internal Orb Chat',
    priority: 'Active Core',
    scope: 'Direct voice and text sessions with the ElFabriX AI Orb.',
    approach: 'Authenticated server-side Gemini Interactions route with transcript confirmation.',
    status: 'Live Verified',
  },
  {
    id: 'ch-agent-internal',
    name: 'Internal Agent Messages',
    priority: 'Active Core',
    scope: 'Operational handoffs and approval requests across Head Agents.',
    approach: 'Application messaging store with operational metadata only (no private CoT).',
    status: 'Live Verified',
  },
  {
    id: 'ch-webhook',
    name: 'Webhook / API Events',
    priority: 'Recommended',
    scope: 'Inbound alerts and outbound notifications to external systems.',
    approach: 'Signed HTTPS endpoints with server-side URL validation and audit logging.',
    status: 'Needs Setup',
  },
  {
    id: 'ch-email',
    name: 'Email (Gmail / Workspace)',
    priority: 'Optional',
    scope: 'Thread triage, reply drafts, and approval-gated sending.',
    approach: 'Client-scoped Google Workspace OAuth without persisting raw mailbox tokens.',
    status: 'Needs Setup',
  },
  {
    id: 'ch-whatsapp',
    name: 'WhatsApp Business',
    priority: 'Future',
    scope: 'Customer support and operational notifications.',
    approach: 'Official supported Business API adapter.',
    status: 'Planned',
  },
  {
    id: 'ch-discord-slack',
    name: 'Discord / Slack',
    priority: 'Future',
    scope: 'Team operations rooms and incident threads.',
    approach: 'Official bot/app integrations with scoped least-privilege permissions.',
    status: 'Planned',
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
    permissions: 'Can talk to AI Orb, run safe read-only diagnostics, and manage inbox drafts.',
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
