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
    summary: 'CPU, RAM, storage, battery, antivirus, uptime, backups, and approved maintenance scripts.',
    operations: ['Hostinger server health', 'Laptop online/offline', 'Website uptime checks', 'Temp cleanup', 'Software updates'],
    currentTasks: ['Temp cache cleanup approval awaiting review'],
    recentActivity: ['Sample: Backup checklist scheduled for 06:00 PM'],
    connectedServices: ['Hostinger Agent (Pending)', 'Tailscale / SSH Tunnel (Pending)'],
    permissions: 'Private network access only; no public admin ports.',
    requiredSetup: 'Install read-only telemetry agent via Tailscale or SSH tunnel.',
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
    'Single-page ElFabriX Command Center dashboard inside the ElFabriX page.',
    'Original animated ElFabriX orb with all 8 labeled operational states.',
    'Explicit microphone privacy controls, text command center, and Send to All routing.',
    'Head Agent Monitor (Admin, Finance, Marketing, IT) with active execution highlight.',
    'Today’s Schedule, interactive Pending Approvals queue, Task Library, collapsible Activity Log & Settings.',
    'Dark mode default (#0B1220 / #141E33 / #22D3EE) and high-contrast Light mode toggle.',
  ],
  operational: [
    'Interactive orb state transitions and reduced-motion compliance.',
    'Command simulation, targeting, history, and approval-gate detection.',
    'Approve / Reject workflow updates notification badge, orb state, and Activity Log.',
    'Expandable Task Library tiles with live search and status filter.',
  ],
  failed: ['None in Phase 1 UI build (simulated mode only).'],
  pending: [
    'Phase 2: Live Hostinger server & laptop telemetry connection.',
    'Phase 3: Telegram Bot pairing and backend approval enforcement.',
    'Phase 4: Live multi-agent orchestration via OpenClaw.',
    'Phase 5–6: Production STT/TTS voice pipeline & external OAuth/vault connectors.',
  ],
  requiredFromOwner: [
    'Review & approve Phase 1 visual layout before enabling live backend phases.',
    'Confirm primary laptop OS (Windows / macOS / Linux) and preferred default language.',
    'Provide Telegram Bot token & authorized account ID when ready for Phase 3.',
  ],
  cost: 'PHP 0 / USD 0 additional cost for Phase 1 frontend dashboard.',
  nextPhase: 'Phase 2 — Live System Monitoring (awaiting Sir Elmer’s explicit approval).',
};
