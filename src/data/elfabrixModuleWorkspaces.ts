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
      'Drafting is automatic; sending external emails always pauses for Sir Elmer’s explicit approval. Zero credential access.',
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
};
