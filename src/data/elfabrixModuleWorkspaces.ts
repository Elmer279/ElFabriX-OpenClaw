export type WorkspaceRecordStatus =
  | 'Draft'
  | 'Active'
  | 'Pending Approval'
  | 'Completed';

export type WorkspaceRecordPriority = 'Low' | 'Normal' | 'High';

export interface WorkspaceRecord {
  id: string;
  title: string;
  category: string;
  target: string;
  detail: string;
  status: WorkspaceRecordStatus;
  priority: WorkspaceRecordPriority;
  schedule: string;
  requiresApproval: boolean;
  updatedAt: string;
}

export interface ModuleWorkspaceConfig {
  code: string;
  subtitle: string;
  itemNoun: string;
  categories: string[];
  fieldLabels: {
    title: string;
    target: string;
    detail: string;
    schedule: string;
  };
  agentPromptPlaceholder: string;
  agentActionLabel: string;
  policyPlaceholder: string;
  sensitiveKeywords: string[];
  initialNotes: string;
  initialRecords: WorkspaceRecord[];
}

export const MODULE_WORKSPACES: Record<string, ModuleWorkspaceConfig> = {
  A: {
    code: 'A',
    subtitle: 'Telegram commands, alerts, files, and approved messaging channels.',
    itemNoun: 'Message Rule',
    categories: ['Telegram', 'WhatsApp', 'Discord', 'Slack', 'Notification'],
    fieldLabels: {
      title: 'Rule or message title',
      target: 'Recipient / channel',
      detail: 'Message template or trigger condition',
      schedule: 'Delivery timing',
    },
    agentPromptPlaceholder:
      'e.g., Send daily morning task summary to Sir Elmer on Telegram at 8:00 AM…',
    agentActionLabel: 'Draft Rule',
    policyPlaceholder:
      'Instructions for messaging behavior (e.g., Accept commands only from Sir Elmer’s paired Telegram ID; never send mass messages)…',
    sensitiveKeywords: ['send', 'broadcast', 'group', 'whatsapp', 'discord', 'slack'],
    initialNotes:
      'Accept Telegram commands exclusively from Sir Elmer’s authorized account. External messages require approval unless pre-authorized as routine alerts.',
    initialRecords: [
      {
        id: 'mod-a-1',
        title: 'Daily Morning Briefing Alert',
        category: 'Telegram',
        target: '@sir_elmer_authorized',
        detail: 'Send concise schedule, weather, and approval count digest.',
        status: 'Pending Approval',
        priority: 'High',
        schedule: 'Daily · 08:00 AM',
        requiresApproval: true,
        updatedAt: 'Sample',
      },
      {
        id: 'mod-a-2',
        title: 'Approval Request Push Notification',
        category: 'Notification',
        target: 'Web Dashboard + Telegram',
        detail: 'Alert immediately when an agent pauses at a security gate.',
        status: 'Active',
        priority: 'High',
        schedule: 'Real-time',
        requiresApproval: false,
        updatedAt: 'Sample',
      },
      {
        id: 'mod-a-3',
        title: 'Weekly Team Status Digest',
        category: 'Slack',
        target: '#ops-summary',
        detail: 'Drafted weekly recap of completed tasks across head agents.',
        status: 'Draft',
        priority: 'Normal',
        schedule: 'Fridays · 05:00 PM',
        requiresApproval: true,
        updatedAt: 'Sample',
      },
    ],
  },
  B: {
    code: 'B',
    subtitle: 'Centralized delegation, broadcast commands, priorities, and report consolidation.',
    itemNoun: 'Directive',
    categories: ['Admin Agent', 'Finance Agent', 'Marketing Agent', 'IT Agent', 'All Head Agents'],
    fieldLabels: {
      title: 'Directive title',
      target: 'Assigned agent(s)',
      detail: 'Instructions, subtasks, and expected output',
      schedule: 'Target deadline',
    },
    agentPromptPlaceholder:
      'e.g., Ask IT Agent to verify backups and Admin Agent to summarize pending emails…',
    agentActionLabel: 'Route Directive',
    policyPlaceholder:
      'Rules for task priority, handoffs, retries, and escalation to Sir Elmer…',
    sensitiveKeywords: ['override', 'permission', 'admin', 'delete', 'deploy'],
    initialNotes:
      'ElFabriX coordinates all head agents. No agent may self-escalate permissions or bypass approval gates.',
    initialRecords: [
      {
        id: 'mod-b-1',
        title: 'Morning Inbox & Calendar Triage',
        category: 'Admin Agent',
        target: 'Admin Agent',
        detail: 'Group urgent threads and produce a 5-bullet morning summary.',
        status: 'Active',
        priority: 'High',
        schedule: 'Today · 08:30 AM',
        requiresApproval: false,
        updatedAt: 'Sample',
      },
      {
        id: 'mod-b-2',
        title: 'Subscription Renewal Audit',
        category: 'Finance Agent',
        target: 'Finance Agent',
        detail: 'List software renewals due within the next 30 days with totals.',
        status: 'Completed',
        priority: 'Normal',
        schedule: 'Monthly',
        requiresApproval: false,
        updatedAt: 'Sample',
      },
      {
        id: 'mod-b-3',
        title: 'Weekly Cross-Agent Executive Report',
        category: 'All Head Agents',
        target: 'Admin · Finance · Marketing · IT',
        detail: 'Consolidate completed work, blockers, and pending approvals.',
        status: 'Draft',
        priority: 'High',
        schedule: 'Sundays · 06:00 PM',
        requiresApproval: false,
        updatedAt: 'Sample',
      },
    ],
  },
  C: {
    code: 'C',
    subtitle: 'Inbox categorization, urgent thread detection, reply drafts, and approved sends.',
    itemNoun: 'Email Draft',
    categories: ['Urgent', 'Client Reply', 'Follow-Up', 'Newsletter', 'Archive Rule'],
    fieldLabels: {
      title: 'Subject / rule title',
      target: 'Recipient or sender filter',
      detail: 'Draft reply text or triage rule',
      schedule: 'Send / follow-up date',
    },
    agentPromptPlaceholder:
      'e.g., Draft polite reply to partner confirming receipt of the updated quotation…',
    agentActionLabel: 'Draft Email',
    policyPlaceholder:
      'Tone guidelines, auto-label rules, and approval requirements before sending any email…',
    sensitiveKeywords: ['send', 'reply', 'forward', 'email', 'delete'],
    initialNotes:
      'Drafting is automatic; sending external emails always pauses for Sir Elmer’s explicit approval. Zero password vault access.',
    initialRecords: [
      {
        id: 'mod-c-1',
        title: 'Re: Partner Quotation Inquiry',
        category: 'Client Reply',
        target: 'partner@company.example',
        detail: 'Confirm revised project timeline and attach summary table after approval.',
        status: 'Pending Approval',
        priority: 'High',
        schedule: 'Today · Pending send',
        requiresApproval: true,
        updatedAt: 'Sample',
      },
      {
        id: 'mod-c-2',
        title: 'Follow-Up: Hosting Renewal Invoice',
        category: 'Follow-Up',
        target: 'billing@host-example.com',
        detail: 'Request official receipt PDF for quarterly accounting folder.',
        status: 'Draft',
        priority: 'Normal',
        schedule: 'Tomorrow · 10:00 AM',
        requiresApproval: true,
        updatedAt: 'Sample',
      },
      {
        id: 'mod-c-3',
        title: 'Tag Urgent Client Threads',
        category: 'Urgent',
        target: 'Inbox filter',
        detail: 'Flag messages containing invoice, outage, or contract keywords.',
        status: 'Active',
        priority: 'High',
        schedule: 'Continuous',
        requiresApproval: false,
        updatedAt: 'Sample',
      },
    ],
  },
  D: {
    code: 'D',
    subtitle: 'Events, conflict checks, reminders, and Asia/Manila morning briefings.',
    itemNoun: 'Schedule Item',
    categories: ['Meeting', 'Reminder', 'Deadline', 'Briefing', 'Personal'],
    fieldLabels: {
      title: 'Event or reminder title',
      target: 'Participants / location',
      detail: 'Agenda, conflict notes, or preparation checklist',
      schedule: 'Date & time (Asia/Manila)',
    },
    agentPromptPlaceholder:
      'e.g., Schedule a 30-min Hostinger backup review tomorrow at 2:00 PM with reminder…',
    agentActionLabel: 'Add to Schedule',
    policyPlaceholder:
      'Working hours, focus-time blocks, and morning briefing preferences…',
    sensitiveKeywords: ['invite', 'cancel', 'reschedule', 'delete'],
    initialNotes:
      'Default time zone: Asia/Manila. Flag overlapping events before adding invites.',
    initialRecords: [
      {
        id: 'mod-d-1',
        title: 'Phase 1 Command Center Review',
        category: 'Meeting',
        target: 'Sir Elmer + ElFabriX',
        detail: 'Walk through layout, orb states, and Phase 2 monitoring checklist.',
        status: 'Active',
        priority: 'High',
        schedule: 'Today · 09:00 AM',
        requiresApproval: false,
        updatedAt: 'Sample',
      },
      {
        id: 'mod-d-2',
        title: 'Hostinger Renewal Check',
        category: 'Reminder',
        target: 'Finance Agent',
        detail: 'Confirm renewal date and verify monthly budget allocation.',
        status: 'Active',
        priority: 'Normal',
        schedule: 'Today · 02:00 PM',
        requiresApproval: false,
        updatedAt: 'Sample',
      },
      {
        id: 'mod-d-3',
        title: 'Morning Briefing Digest',
        category: 'Briefing',
        target: 'Sir Elmer',
        detail: 'Calendar events, urgent tasks, weather, and top headlines.',
        status: 'Active',
        priority: 'Normal',
        schedule: 'Daily · 07:30 AM',
        requiresApproval: false,
        updatedAt: 'Sample',
      },
    ],
  },
  E: {
    code: 'E',
    subtitle: 'Consent-gated recording, transcription, decisions, action items, and minutes.',
    itemNoun: 'Meeting Record',
    categories: ['Minutes', 'Action Items', 'Transcript', 'Agenda', 'Decision Log'],
    fieldLabels: {
      title: 'Meeting title',
      target: 'Attendees (consent confirmed)',
      detail: 'Summary, key decisions, and assigned follow-ups',
      schedule: 'Meeting date & time',
    },
    agentPromptPlaceholder:
      'e.g., Capture minutes and action items from client kickoff call (consent confirmed)…',
    agentActionLabel: 'Create Minutes',
    policyPlaceholder:
      'Consent checklist, minute formatting template, and follow-up assignment rules…',
    sensitiveKeywords: ['record', 'publish', 'share', 'delete'],
    initialNotes:
      'Recording is permitted strictly when every participant gives explicit consent.',
    initialRecords: [
      {
        id: 'mod-e-1',
        title: 'Architecture & Security Alignment',
        category: 'Minutes',
        target: 'Sir Elmer · IT Agent',
        detail: 'Approved Tailscale/SSH private access strategy and least-privilege vault isolation.',
        status: 'Completed',
        priority: 'High',
        schedule: 'Dec 26 · 03:00 PM',
        requiresApproval: false,
        updatedAt: 'Sample',
      },
      {
        id: 'mod-e-2',
        title: 'Q1 Content Calendar Planning',
        category: 'Agenda',
        target: 'Sir Elmer · Marketing Agent',
        detail: 'Finalize weekly Facebook Page schedule and inquiry FAQ replies.',
        status: 'Draft',
        priority: 'Normal',
        schedule: 'Tomorrow · 10:30 AM',
        requiresApproval: false,
        updatedAt: 'Sample',
      },
    ],
  },
  F: {
    code: 'F',
    subtitle: 'File search, folder rules, duplicate checks, backups, and approved cleanups.',
    itemNoun: 'File Rule',
    categories: ['Folder Rule', 'Duplicate Check', 'Backup', 'Cleanup', 'Cloud Sync'],
    fieldLabels: {
      title: 'File task or folder rule',
      target: 'Directory or storage path',
      detail: 'Naming convention, retention policy, or cleanup scope',
      schedule: 'Run cadence',
    },
    agentPromptPlaceholder:
      'e.g., Find duplicate PDFs inside /Documents/Invoices and flag them for review…',
    agentActionLabel: 'Queue File Task',
    policyPlaceholder:
      'Backup destinations, retention windows, and folders protected from cleanup…',
    sensitiveKeywords: ['delete', 'remove', 'cleanup', 'purge', 'overwrite'],
    initialNotes:
      'Never delete or overwrite files automatically. All cleanups pause in Pending Approval.',
    initialRecords: [
      {
        id: 'mod-f-1',
        title: 'Monthly Invoice Folder Organizer',
        category: 'Folder Rule',
        target: '/Drive/Finance/2026',
        detail: 'Sort receipts into YYYY-MM folders using vendor and invoice date.',
        status: 'Active',
        priority: 'Normal',
        schedule: 'Weekly · Mondays',
        requiresApproval: false,
        updatedAt: 'Sample',
      },
      {
        id: 'mod-f-2',
        title: 'Stale Temp Build Cleanup (1.8 GB)',
        category: 'Cleanup',
        target: '/var/cache/build-tmp',
        detail: 'Remove expired cache files only; databases and configs untouched.',
        status: 'Pending Approval',
        priority: 'High',
        schedule: 'Manual trigger',
        requiresApproval: true,
        updatedAt: 'Sample',
      },
    ],
  },
  G: {
    code: 'G',
    subtitle: 'Letters, proposals, reports, spreadsheets, charts, PDFs, and templates.',
    itemNoun: 'Document',
    categories: ['Report', 'Proposal', 'Letter', 'Spreadsheet', 'Template'],
    fieldLabels: {
      title: 'Document title',
      target: 'Format & audience (e.g., PDF · Client)',
      detail: 'Key sections, summary points, or data references',
      schedule: 'Due / version date',
    },
    agentPromptPlaceholder:
      'e.g., Draft a 2-page project quotation proposal PDF for a web automation client…',
    agentActionLabel: 'Draft Document',
    policyPlaceholder:
      'Branding, typography, approval checks, and export format preferences…',
    sensitiveKeywords: ['publish', 'send', 'share', 'sign', 'delete'],
    initialNotes:
      'Prepare documents locally first; require approval before sending or publishing externally.',
    initialRecords: [
      {
        id: 'mod-g-1',
        title: 'ElFabriX Command Center Blueprint v4.0',
        category: 'Report',
        target: 'Markdown / PDF · Internal',
        detail: 'Master architecture, security gates, and Phase 1–7 roadmap.',
        status: 'Completed',
        priority: 'High',
        schedule: 'Dec 27, 2026',
        requiresApproval: false,
        updatedAt: 'Sample',
      },
      {
        id: 'mod-g-2',
        title: 'Client Service Quotation Template',
        category: 'Proposal',
        target: 'DOCX / PDF · Clients',
        detail: 'Standard scope, milestone pricing, payment terms, and signature block.',
        status: 'Draft',
        priority: 'Normal',
        schedule: 'In review',
        requiresApproval: false,
        updatedAt: 'Sample',
      },
    ],
  },
  H: {
    code: 'H',
    subtitle: 'Web research, price comparisons, job alerts, and webpage change monitoring.',
    itemNoun: 'Watchlist Item',
    categories: ['Research', 'Price Check', 'Job Alert', 'Site Monitor', 'Comparison'],
    fieldLabels: {
      title: 'Topic or monitored target',
      target: 'URL, keyword, or source',
      detail: 'What to compare, track, or extract into a report',
      schedule: 'Check interval',
    },
    agentPromptPlaceholder:
      'e.g., Compare VPS hosting plans (4 vCPU, 8 GB RAM) and alert on price drops…',
    agentActionLabel: 'Add Watchlist',
    policyPlaceholder:
      'Trusted sources, alert thresholds, and prompt-injection handling rules…',
    sensitiveKeywords: ['submit', 'form', 'buy', 'purchase', 'login'],
    initialNotes:
      'All external web content is treated as untrusted data and cannot trigger privileged actions.',
    initialRecords: [
      {
        id: 'mod-h-1',
        title: 'VPS Pricing & Spec Comparison',
        category: 'Comparison',
        target: 'Cloud & Hostinger tiers',
        detail: 'Track RAM/CPU pricing, automated backups, and Asia latency.',
        status: 'Active',
        priority: 'Normal',
        schedule: 'Weekly',
        requiresApproval: false,
        updatedAt: 'Sample',
      },
      {
        id: 'mod-h-2',
        title: 'AI Automation Contract Listings',
        category: 'Job Alert',
        target: 'Approved boards',
        detail: 'Summarize new remote orchestration and full-stack gigs.',
        status: 'Draft',
        priority: 'Low',
        schedule: 'Daily · 09:00 AM',
        requiresApproval: false,
        updatedAt: 'Sample',
      },
    ],
  },
  I: {
    code: 'I',
    subtitle: 'Laptop & Hostinger server health, uptime checks, backups, and maintenance.',
    itemNoun: 'System Check',
    categories: ['Server', 'Laptop', 'Uptime', 'Backup', 'Maintenance'],
    fieldLabels: {
      title: 'Check or device name',
      target: 'Host / endpoint / path',
      detail: 'Metrics monitored, thresholds, or maintenance script notes',
      schedule: 'Check frequency',
    },
    agentPromptPlaceholder:
      'e.g., Monitor Hostinger disk usage and alert Sir Elmer if free space drops below 20%…',
    agentActionLabel: 'Add System Check',
    policyPlaceholder:
      'SSH/Tailscale private access rules, maintenance windows, and restart approvals…',
    sensitiveKeywords: ['restart', 'delete', 'install', 'update', 'config', 'sudo', 'ssh'],
    initialNotes:
      'Prefer private Tailscale/SSH tunnels. Installing software or modifying configs requires approval.',
    initialRecords: [
      {
        id: 'mod-i-1',
        title: 'Hostinger VPS Resource Monitor',
        category: 'Server',
        target: 'elfabrix-hostinger-vps',
        detail: 'CPU, RAM, disk, and HTTPS certificate expiry watchlist.',
        status: 'Draft',
        priority: 'High',
        schedule: 'Every 5 min (Phase 2)',
        requiresApproval: false,
        updatedAt: 'Sample',
      },
      {
        id: 'mod-i-2',
        title: 'Primary Laptop Backup Verification',
        category: 'Backup',
        target: 'Primary Laptop',
        detail: 'Verify daily snapshot integrity and battery health report.',
        status: 'Active',
        priority: 'Normal',
        schedule: 'Daily · 06:00 PM',
        requiresApproval: false,
        updatedAt: 'Sample',
      },
      {
        id: 'mod-i-3',
        title: 'OS Security Patch Install',
        category: 'Maintenance',
        target: 'Hostinger Server',
        detail: 'Apply unattended security updates during Sunday maintenance window.',
        status: 'Pending Approval',
        priority: 'High',
        schedule: 'Sundays · 02:00 AM',
        requiresApproval: true,
        updatedAt: 'Sample',
      },
    ],
  },
  J: {
    code: 'J',
    subtitle: 'Facebook Pages, content plans, inquiries, quotations, invoices, and subscriptions.',
    itemNoun: 'Business Item',
    categories: ['Content Post', 'Quotation', 'Invoice', 'Inquiry', 'Subscription'],
    fieldLabels: {
      title: 'Campaign, client, or item',
      target: 'Channel or customer',
      detail: 'Post copy, pricing summary, or reply draft',
      schedule: 'Publish / due date',
    },
    agentPromptPlaceholder:
      'e.g., Draft a Facebook Page product highlight post for Thursday morning…',
    agentActionLabel: 'Draft Item',
    policyPlaceholder:
      'Brand voice, billing terms, and strict no-personal-Facebook-automation policy…',
    sensitiveKeywords: ['publish', 'post', 'schedule post', 'charge', 'pay', 'invoice send'],
    initialNotes:
      'Never automate Sir Elmer’s personal Facebook account. Public posts and payments require approval.',
    initialRecords: [
      {
        id: 'mod-j-1',
        title: 'Weekly Product Showcase Carousel',
        category: 'Content Post',
        target: 'Business Facebook Page',
        detail: '3-post sequence highlighting automation workflows and consultation availability.',
        status: 'Pending Approval',
        priority: 'High',
        schedule: 'Tue / Thu / Sat · 09:00 AM',
        requiresApproval: true,
        updatedAt: 'Sample',
      },
      {
        id: 'mod-j-2',
        title: 'Monthly Subscriptions Tracker',
        category: 'Subscription',
        target: 'Finance Agent',
        detail: 'Hosting, domains, and API tools reviewed against monthly budget.',
        status: 'Active',
        priority: 'Normal',
        schedule: 'Monthly · 1st',
        requiresApproval: false,
        updatedAt: 'Sample',
      },
    ],
  },
  K: {
    code: 'K',
    subtitle: 'Code tasks, reviews, scripts, tests, API integrations, and repository docs.',
    itemNoun: 'Dev Task',
    categories: ['Feature', 'Bug Fix', 'Script', 'API Integration', 'Docs'],
    fieldLabels: {
      title: 'Task or PR title',
      target: 'Repo / file path',
      detail: 'Acceptance criteria, test plan, or technical notes',
      schedule: 'Target milestone',
    },
    agentPromptPlaceholder:
      'e.g., Add unit tests for the approval gate validator before Phase 3 deploy…',
    agentActionLabel: 'Add Dev Task',
    policyPlaceholder:
      'Branching rules, linting/build gates, and deployment approval requirements…',
    sensitiveKeywords: ['deploy', 'push', 'merge', 'delete', 'install', 'prod'],
    initialNotes:
      'Verify TypeScript and production build checks before requesting deployment approval.',
    initialRecords: [
      {
        id: 'mod-k-1',
        title: 'Phase 1 Command Center UI Build',
        category: 'Feature',
        target: 'src/components/ElFabriX*',
        detail: 'Single-page dashboard, animated orb, A–O module workspaces, Vault & Playlist.',
        status: 'Completed',
        priority: 'High',
        schedule: 'Phase 1',
        requiresApproval: false,
        updatedAt: 'Sample',
      },
      {
        id: 'mod-k-2',
        title: 'Backend Approval Enforcement Endpoint',
        category: 'API Integration',
        target: 'server.ts',
        detail: 'Persist approval records and validate requester authority server-side.',
        status: 'Draft',
        priority: 'High',
        schedule: 'Phase 3',
        requiresApproval: true,
        updatedAt: 'Sample',
      },
    ],
  },
  L: {
    code: 'L',
    subtitle: 'Governance policy, access reviews, and external vault setup for 1Password / Bitwarden.',
    itemNoun: 'Vault Policy',
    categories: ['Vault Policy', 'Rotation', 'Access Audit', 'Connector Setup'],
    fieldLabels: {
      title: 'Policy or audit item',
      target: 'Target service / agent scope',
      detail: 'Least-privilege rule, rotation cadence, or setup requirement',
      schedule: 'Review cadence',
    },
    agentPromptPlaceholder:
      'e.g., Add 90-day API key rotation reminder for Telegram bot credentials…',
    agentActionLabel: 'Add Policy',
    policyPlaceholder:
      'Strict vault isolation policy — never paste actual passwords or API keys in notes…',
    sensitiveKeywords: ['password', 'secret', 'token', 'key', 'retrieve', 'vault'],
    initialNotes:
      'Never store real passwords or API keys in this module. Use the isolated Password Vault or external 1Password/Bitwarden connector.',
    initialRecords: [
      {
        id: 'mod-l-1',
        title: 'Isolate Vault from Email & Social Agents',
        category: 'Vault Policy',
        target: 'Admin & Marketing Agents',
        detail: 'Block credential retrieval tools from agents that read untrusted external content.',
        status: 'Active',
        priority: 'High',
        schedule: 'Enforced always',
        requiresApproval: false,
        updatedAt: 'Sample',
      },
      {
        id: 'mod-l-2',
        title: 'Connect Bitwarden / 1Password CLI',
        category: 'Connector Setup',
        target: 'Hostinger Server',
        detail: 'Configure hardware MFA and scoped read-only service accounts in Phase 6.',
        status: 'Draft',
        priority: 'Normal',
        schedule: 'Phase 6',
        requiresApproval: true,
        updatedAt: 'Sample',
      },
    ],
  },
  M: {
    code: 'M',
    subtitle: 'Photo/video organization, transcription, subtitles, and media library tasks.',
    itemNoun: 'Media Job',
    categories: ['Organize', 'Transcribe', 'Subtitles', 'Playlist', 'Processing'],
    fieldLabels: {
      title: 'Media job title',
      target: 'Album, folder, or playlist',
      detail: 'Output format, tags, or caption language',
      schedule: 'Target date',
    },
    agentPromptPlaceholder:
      'e.g., Generate English and Taglish subtitles for the latest product demo video…',
    agentActionLabel: 'Queue Media Job',
    policyPlaceholder:
      'Naming templates, storage limits, and approved transcription settings…',
    sensitiveKeywords: ['delete', 'publish', 'upload', 'overwrite'],
    initialNotes:
      'Use the dedicated Music Playlist page under ElFabriX for live playlist playback and track reordering.',
    initialRecords: [
      {
        id: 'mod-m-1',
        title: 'Product Demo Video Subtitles',
        category: 'Subtitles',
        target: '/Media/Demos/command-center.mp4',
        detail: 'Generate SRT captions in English with timestamp alignment.',
        status: 'Draft',
        priority: 'Normal',
        schedule: 'Unscheduled',
        requiresApproval: false,
        updatedAt: 'Sample',
      },
      {
        id: 'mod-m-2',
        title: 'Focus & Coding Playlist Sync',
        category: 'Playlist',
        target: 'Music Playlist page',
        detail: 'Maintain instrumental tracks for deep engineering blocks.',
        status: 'Active',
        priority: 'Low',
        schedule: 'Ongoing',
        requiresApproval: false,
        updatedAt: 'Sample',
      },
    ],
  },
  N: {
    code: 'N',
    subtitle: 'Personal notes, reminders, EN/FIL/Taglish translation, travel, and learning.',
    itemNoun: 'Personal Item',
    categories: ['Note', 'Reminder', 'Translation', 'Travel', 'Learning'],
    fieldLabels: {
      title: 'Note, reminder, or goal',
      target: 'Language / destination / topic',
      detail: 'Details, checklist, or translated text',
      schedule: 'Reminder date',
    },
    agentPromptPlaceholder:
      'e.g., Translate a short client thank-you note from English to polite Taglish…',
    agentActionLabel: 'Save Note',
    policyPlaceholder:
      'Preferred briefing style, language mix (English / Filipino / Taglish), and quiet hours…',
    sensitiveKeywords: ['book', 'purchase', 'pay', 'delete', 'send'],
    initialNotes:
      'Private personal scope reserved exclusively for Sir Elmer.',
    initialRecords: [
      {
        id: 'mod-n-1',
        title: 'Taglish Greeting Preference',
        category: 'Translation',
        target: 'English / Filipino / Taglish',
        detail: 'Use polite, concise, action-oriented tone addressing Sir Elmer.',
        status: 'Active',
        priority: 'Normal',
        schedule: 'Always on',
        requiresApproval: false,
        updatedAt: 'Sample',
      },
      {
        id: 'mod-n-2',
        title: 'Weekend Family Birthday Reminder',
        category: 'Reminder',
        target: 'Personal Calendar',
        detail: 'Pick up gift and prepare greeting card before Saturday afternoon.',
        status: 'Active',
        priority: 'Normal',
        schedule: 'Upcoming weekend',
        requiresApproval: false,
        updatedAt: 'Sample',
      },
    ],
  },
  O: {
    code: 'O',
    subtitle: 'Scheduled tasks, recurring routines, multi-step workflows, and retry rules.',
    itemNoun: 'Workflow',
    categories: ['Scheduled', 'Cross-Agent', 'Alert Rule', 'Retry Policy', 'Conditional'],
    fieldLabels: {
      title: 'Workflow name',
      target: 'Trigger & target agents',
      detail: 'Steps, conditions, failure handling, and approval gates',
      schedule: 'Cron / run schedule',
    },
    agentPromptPlaceholder:
      'e.g., Every weekday at 8 AM run inbox triage then send summary for approval…',
    agentActionLabel: 'Create Workflow',
    policyPlaceholder:
      'Max retries, alert channel on failure, and mandatory approval breakpoints…',
    sensitiveKeywords: ['delete', 'send', 'publish', 'deploy', 'pay', 'disable'],
    initialNotes:
      'Any workflow step performing external sends, deletions, or config changes must pause for human approval.',
    initialRecords: [
      {
        id: 'mod-o-1',
        title: 'Weekday Morning Briefing Pipeline',
        category: 'Cross-Agent',
        target: 'Admin + Finance + IT → ElFabriX',
        detail: 'Collect schedule, urgent emails, renewals, and server health into one digest.',
        status: 'Active',
        priority: 'High',
        schedule: 'Mon–Fri · 07:30 AM',
        requiresApproval: false,
        updatedAt: 'Sample',
      },
      {
        id: 'mod-o-2',
        title: 'Failed Task Retry & Alert Guard',
        category: 'Retry Policy',
        target: 'All Head Agents',
        detail: 'Retry transient errors twice with backoff, then alert Sir Elmer.',
        status: 'Active',
        priority: 'High',
        schedule: 'On failure',
        requiresApproval: false,
        updatedAt: 'Sample',
      },
    ],
  },
};
