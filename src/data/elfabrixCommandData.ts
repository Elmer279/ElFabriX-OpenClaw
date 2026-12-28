export type OrbState =
  | 'IDLE'
  | 'LISTENING'
  | 'THINKING'
  | 'SPEAKING'
  | 'WORKING'
  | 'NEEDS APPROVAL'
  | 'ERROR'
  | 'OFFLINE';

export type CapabilityStatus = 'READY' | 'NEEDS SETUP' | 'NOT POSSIBLE';

export type HeadAgentId = 'admin' | 'finance' | 'marketing' | 'it';

export interface OrbStateMeta {
  state: OrbState;
  label: string;
  description: string;
  tone: 'cyan' | 'emerald' | 'amber' | 'rose' | 'slate';
}

export const ORB_STATES: OrbStateMeta[] = [
  {
    state: 'IDLE',
    label: 'IDLE',
    description: 'Waiting for commands from Sir Elmer.',
    tone: 'cyan',
  },
  {
    state: 'LISTENING',
    label: 'LISTENING',
    description: 'Receiving explicit voice input (microphone active).',
    tone: 'emerald',
  },
  {
    state: 'THINKING',
    label: 'THINKING',
    description: 'Analyzing intent, policy boundaries, and agent routing.',
    tone: 'cyan',
  },
  {
    state: 'SPEAKING',
    label: 'SPEAKING',
    description: 'Delivering synthesized voice response.',
    tone: 'emerald',
  },
  {
    state: 'WORKING',
    label: 'WORKING',
    description: 'Coordinating head agents on an active task.',
    tone: 'cyan',
  },
  {
    state: 'NEEDS APPROVAL',
    label: 'NEEDS APPROVAL',
    description: 'Paused pending explicit authorization from Sir Elmer.',
    tone: 'amber',
  },
  {
    state: 'ERROR',
    label: 'ERROR',
    description: 'An operation encountered an error and stopped safely.',
    tone: 'rose',
  },
  {
    state: 'OFFLINE',
    label: 'OFFLINE',
    description: 'Hostinger bridge or agent connection unavailable.',
    tone: 'slate',
  },
];

export interface HeadAgentState {
  id: HeadAgentId;
  name: string;
  role: string;
  status: 'Online' | 'Offline';
  isExecuting: boolean;
  currentTask: string;
  progress: number;
  lastActivity: string;
  assignedTasks: number;
  permissionsSummary: string;
  vaultAccess: boolean;
}

export const INITIAL_HEAD_AGENTS: HeadAgentState[] = [
  {
    id: 'admin',
    name: 'Admin Agent',
    role: 'Administrative Operations',
    status: 'Online',
    isExecuting: true,
    currentTask: 'Drafting daily morning briefing & inbox triage summary',
    progress: 68,
    lastActivity: '2 min ago',
    assignedTasks: 4,
    permissionsSummary: 'Email draft, Calendar read/write, Docs, Files',
    vaultAccess: false,
  },
  {
    id: 'finance',
    name: 'Finance Agent',
    role: 'Financial Administration & Monitoring',
    status: 'Online',
    isExecuting: false,
    currentTask: 'Reviewing upcoming software subscription renewals',
    progress: 100,
    lastActivity: '18 min ago',
    assignedTasks: 2,
    permissionsSummary: 'Invoices, Expenses, Reports (no external payment send)',
    vaultAccess: false,
  },
  {
    id: 'marketing',
    name: 'Marketing Agent',
    role: 'Marketing, Content & Engagement',
    status: 'Online',
    isExecuting: false,
    currentTask: 'Preparing Facebook Page content calendar draft',
    progress: 45,
    lastActivity: '34 min ago',
    assignedTasks: 3,
    permissionsSummary: 'Content drafts, Inquiry replies (approval required to post)',
    vaultAccess: false,
  },
  {
    id: 'it',
    name: 'IT Agent',
    role: 'IT & Technical Operations',
    status: 'Online',
    isExecuting: false,
    currentTask: 'Awaiting Hostinger server audit & backup schedule check',
    progress: 30,
    lastActivity: '11 min ago',
    assignedTasks: 3,
    permissionsSummary: 'Server monitor, Dev repos, Backups (approval for config edits)',
    vaultAccess: false,
  },
];

export interface ScheduleItem {
  id: string;
  time: string;
  title: string;
  kind: 'Event' | 'Meeting' | 'Reminder' | 'Task';
  owner: string;
  completed: boolean;
}

export const INITIAL_SCHEDULE: ScheduleItem[] = [
  {
    id: 'sch-1',
    time: '09:00 AM',
    title: 'Phase 1 Command Center review with Sir Elmer',
    kind: 'Meeting',
    owner: 'ElFabriX',
    completed: false,
  },
  {
    id: 'sch-2',
    time: '11:30 AM',
    title: 'Review drafted client email responses (approval queue)',
    kind: 'Task',
    owner: 'Admin Agent',
    completed: false,
  },
  {
    id: 'sch-3',
    time: '02:00 PM',
    title: 'Check Hostinger VPS renewal & monthly subscriptions',
    kind: 'Reminder',
    owner: 'Finance Agent',
    completed: false,
  },
  {
    id: 'sch-4',
    time: '04:30 PM',
    title: 'Inspect weekly Facebook Page content draft',
    kind: 'Event',
    owner: 'Marketing Agent',
    completed: false,
  },
  {
    id: 'sch-5',
    time: '06:00 PM',
    title: 'Verify laptop backup & disk usage checklist',
    kind: 'Task',
    owner: 'IT Agent',
    completed: true,
  },
];

export interface ApprovalItem {
  id: string;
  requestingAgent: string;
  requestedAction: string;
  category:
    | 'External Message'
    | 'Public Post'
    | 'System Change'
    | 'Deletion'
    | 'Purchase'
    | 'Credential Access';
  details: string;
  requestedAt: string;
  expiresIn: string;
  status: 'Pending' | 'Approved' | 'Rejected';
}

export const INITIAL_APPROVALS: ApprovalItem[] = [
  {
    id: 'apr-1',
    requestingAgent: 'Admin Agent',
    requestedAction: 'Send email reply to partner quotation inquiry',
    category: 'External Message',
    details: 'Draft prepared with revised timeline and contact details. External send paused under Section 9 policy until Sir Elmer approves.',
    requestedAt: '10 min ago',
    expiresIn: 'Expires in 2h',
    status: 'Pending',
  },
  {
    id: 'apr-2',
    requestingAgent: 'Marketing Agent',
    requestedAction: 'Schedule 3 Facebook Page promotional posts',
    category: 'Public Post',
    details: 'Weekly product showcase carousel drafts queued for Tuesday, Thursday, and Saturday at 09:00 AM Asia/Manila.',
    requestedAt: '27 min ago',
    expiresIn: 'Expires in 6h',
    status: 'Pending',
  },
  {
    id: 'apr-3',
    requestingAgent: 'IT Agent',
    requestedAction: 'Clean temporary build artifacts (1.8 GB) on server',
    category: 'Deletion',
    details: 'Targeted removal of stale cache directories only. No database files, backups, or environment configs affected.',
    requestedAt: '41 min ago',
    expiresIn: 'Expires in 4h',
    status: 'Pending',
  },
];

export interface TaskModule {
  code: string;
  name: string;
  status: CapabilityStatus;
  owner: string;
  summary: string;
  operations: string[];
  currentTasks: string[];
  recentActivity: string[];
  connectedServices: string[];
  permissions: string;
  requiredSetup: string;
}

export const TASK_MODULES: TaskModule[] = [
  {
    code: 'B',
    name: 'Agent Orchestration',
    status: 'READY',
    owner: 'ElFabriX',
    summary: 'Centralized delegation, broadcast, status tracking, priorities, and consolidated reporting.',
    operations: ['Direct agent command', 'Broadcast to all head agents', 'Subtask delegation', 'Progress & retry tracking', 'Report consolidation'],
    currentTasks: ['Morning briefing routed to Admin Agent'],
    recentActivity: ['Sample: 4 head agents synchronized in Phase 1 UI'],
    connectedServices: ['Internal Command Center Router'],
    permissions: 'ElFabriX coordinates; agents cannot self-escalate permissions.',
    requiredSetup: 'Connect live OpenClaw runtime endpoints in Phase 4.',
  },
  {
    code: 'C',
    name: 'Email Management',
    status: 'NEEDS SETUP',
    owner: 'Admin Agent',
    summary: 'Inbox sorting, urgent detection, thread summaries, reply drafts, and approved sending.',
    operations: ['Categorize & sort', 'Urgent flagging', 'Thread summaries', 'Draft routine replies', 'Send after approval'],
    currentTasks: ['1 reply draft waiting in Pending Approvals'],
    recentActivity: ['Sample: Identified 2 high-priority partner messages'],
    connectedServices: ['Gmail / IMAP (Pending)'],
    permissions: 'No vault access. External sends require explicit approval from Sir Elmer.',
    requiredSetup: 'Authorize OAuth mailbox read/draft scopes.',
  },
  {
    code: 'D',
    name: 'Calendar & Scheduling',
    status: 'NEEDS SETUP',
    owner: 'Admin Agent',
    summary: 'Event management, conflict detection, reminders, daily summaries, and morning briefings.',
    operations: ['Read & create events', 'Conflict detection', 'Reminders', 'Morning briefings', 'Weather & news digest'],
    currentTasks: ['Daily schedule sample loaded for Asia/Manila'],
    recentActivity: ['Sample: 5 items queued for today'],
    connectedServices: ['Google Calendar (Pending)'],
    permissions: 'Calendar read/create scoped to authorized account only.',
    requiredSetup: 'Connect Google Calendar API in Phase 6.',
  },
  {
    code: 'I',
    name: 'Laptop & Server Management',
    status: 'NEEDS SETUP',
    owner: 'IT Agent',
    summary: 'ElFabriX AI Laptop Manager — live Windows monitoring, diagnostics, allowlisted repair center, OpenClaw AI commands, automation, and Telegram alerts.',
    operations: ['Real-time monitoring', 'Performance & storage', 'AI Fix & Repair', 'Security & Defender', 'Telegram alerts'],
    currentTasks: ['Pair Local Windows Agent in Settings for live telemetry'],
    recentActivity: ['Allowlisted repair policy & audit logging initialized'],
    connectedServices: ['OpenClaw AI Agent', 'Local Windows Agent (Pair in Settings)', 'Telegram Bot (Secrets)'],
    permissions: 'Strict allowlist; sensitive repairs require user approval & optional restore point.',
    requiredSetup: 'Download and run laptop_agent.py on your Windows laptop and connect via Settings.',
  },
  {
    code: 'J',
    name: 'Business Operations',
    status: 'NEEDS SETUP',
    owner: 'Marketing Agent',
    summary: 'Social content, Facebook Pages, customer inquiries, quotations, invoices, and subscriptions.',
    operations: ['Content scheduling', 'Facebook Page management', 'Inquiry drafts', 'Quotations & invoices', 'Subscription tracking'],
    currentTasks: ['3 Facebook Page posts queued for approval'],
    recentActivity: ['Sample: Personal Facebook automation disabled by policy'],
    connectedServices: ['Facebook Page API (Pending)', 'Finance Ledger (Sample)'],
    permissions: 'No mass messaging; no personal Facebook automation.',
    requiredSetup: 'Link business Page token and invoice numbering template.',
  },
];

export interface CommandLogEntry {
  id: string;
  time: string;
  kind: 'Commands' | 'Agents' | 'Approvals' | 'Integrations' | 'Errors';
  actor: string;
  message: string;
  source: 'SAMPLE' | 'SESSION';
}

export const INITIAL_COMMAND_LOGS: CommandLogEntry[] = [
  {
    id: 'log-1',
    time: '08:51 AM',
    kind: 'Agents',
    actor: 'Admin Agent',
    message: 'Started morning briefing draft and inbox triage summary.',
    source: 'SAMPLE',
  },
  {
    id: 'log-2',
    time: '08:42 AM',
    kind: 'Approvals',
    actor: 'Marketing Agent',
    message: 'Queued 3 Facebook Page posts for Sir Elmer’s approval.',
    source: 'SAMPLE',
  },
  {
    id: 'log-3',
    time: '08:30 AM',
    kind: 'Integrations',
    actor: 'ElFabriX',
    message: 'Telegram Bot connector marked NEEDS SETUP (awaiting pairing).',
    source: 'SAMPLE',
  },
  {
    id: 'log-4',
    time: '08:19 AM',
    kind: 'Approvals',
    actor: 'IT Agent',
    message: 'Requested approval to delete 1.8 GB of temporary build cache.',
    source: 'SAMPLE',
  },
  {
    id: 'log-5',
    time: '08:05 AM',
    kind: 'Commands',
    actor: 'Sir Elmer',
    message: 'Loaded Phase 1 Command Center blueprint (simulated sample mode).',
    source: 'SAMPLE',
  },
];

export interface CommandHistoryItem {
  id: string;
  time: string;
  target: string;
  text: string;
  outcome: string;
}

export const AUTHORITY_LEVELS = [
  {
    level: 'Level 1',
    name: 'Sir Elmer',
    title: 'Developer & Chief Executive',
    summary: 'Highest authority, owner, final decision-maker, approves sensitive actions & phase gates.',
  },
  {
    level: 'Level 2',
    name: 'ElFabriX',
    title: 'Primary AI Assistant & Central Command Agent',
    summary: 'Receives instructions, coordinates head agents, enforces policies, consolidates reports.',
  },
  {
    level: 'Level 3',
    name: 'Head Agents',
    title: 'Admin · Finance · Marketing · IT',
    summary: 'Manage assigned operational domains within least-privilege boundaries.',
  },
  {
    level: 'Level 4',
    name: 'Specialized Agents & Tools',
    title: 'Task, Research, Dev, Media, Automation',
    summary: 'Execute scoped subtasks under strict permission and approval rules.',
  },
];

export const PHASE_1_REPORT = {
  completed: [
    'Synchronized 13-area ElFabriX Command Center architecture mapped directly to real Dashboard sections.',
    'Animated ElFabriX AI Orb with 8 operational states, push-to-talk + MediaRecorder fallback, and backend Gemini chat/transcribe.',
    'ElFabriX AI Laptop Manager (Module I) with 15 management sections, strict 20-action allowlist, and downloadable Python Windows Agent.',
    'WebApp Project Application with MCP Design & Build Hub, AI blueprint generator, and GitHub/Hostinger sync.',
    'Multi-Agent Project Application, App Project Application, and Calendar Picker target-date workflow.',
    'Unified Messaging & Telegram Bot API hub (server-side Secrets only, zero token exposure).',
  ],
  operational: [
    'Real backend status checks for AI Orb (GEMINI_API_KEY) and Telegram Bot (TELEGRAM_BOT_TOKEN / TELEGRAM_CHAT_ID).',
    'Approval-gated sensitive actions, redacted audit logs, and explicit Demo Data labeling.',
    'Dark/light theme toggle and responsive navigation across Command Center and Laptop Manager.',
  ],
  failed: ['No build errors. Demo rows in Head Agents and Schedule are explicitly labeled until live OpenClaw runtime pairing.'],
  pending: [
    'Pair Local Windows Agent (laptop_agent.py) on Windows laptop for real CPU/RAM/GPU/Battery/Defender telemetry.',
    'Configure TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID in Settings → Secrets for live Telegram alerts.',
    'Connect live OpenClaw gateway runtime events & mailbox OAuth scopes where desired.',
    'Future messaging adapters: WhatsApp Business, Discord, and Slack.',
  ],
  requiredFromOwner: [
    'Set required API keys strictly in Settings → Secrets (never in chat or source files).',
    'Run laptop_agent.py on your Windows laptop when ready for real device administration.',
    'Confirm RBAC operator/admin access policy before external deployment.',
  ],
  cost: 'Uses existing platform runtime and user-configured API secrets only.',
  nextPhase: 'Live OpenClaw Gateway Pairing & Verified Production Telemetry.',
};
