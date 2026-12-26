export type SuggestionDecision = 'undecided' | 'included' | 'skipped' | 'later';

export interface SuggestedIntegrationItem {
  id: string;
  question: string;
  name: string;
  category: string;
  priority: 'Essential' | 'Recommended' | 'Optional';
  impactLevel: 'Transformative' | 'High Impact' | 'Value Add';
  description: string;
  explanation: string;
  functionality: string;
  targetAgents: string[];
  setupHint: string;
  decision?: SuggestionDecision;
}

export const BASELINE_INTEGRATION_SUGGESTIONS: SuggestedIntegrationItem[] = [
  {
    id: 'sug-intake-email',
    question:
      'Would you like to add an automated Email Intake Connector alongside sample_inquiries.csv so incoming customer emails flow straight into your Inquiry Desk queue?',
    name: 'Email Intake Connector (IMAP / Webhook)',
    category: 'Intake & Channels',
    priority: 'Recommended',
    impactLevel: 'Transformative',
    description:
      'Connects a dedicated support inbox (IMAP polling or inbound webhook) to the Inquiry Desk importer so messages arrive continuously without manual CSV uploads.',
    explanation:
      'Your current brief starts with CSV batch imports. Adding live email intake turns the reference build into a real daily operations tool while keeping CSV as a reliable fallback and test fixture.',
    functionality:
      'Fetches unread messages, strips unsafe HTML, normalizes sender name/contact/body into the inquiries table schema, rejects duplicates deterministically by message ID, and queues every item at status "new".',
    targetAgents: ['office-researcher', 'office-architect', 'office-builder'],
    setupHint: 'Read-only mailbox credentials stored in .env; mock MIME payloads in automated tests.',
  },
  {
    id: 'sug-web-review',
    question:
      'Would you like to include a lightweight Web Review & Approval Screen so non-technical reviewers can inspect draft replies and approve sends visually instead of using the CLI?',
    name: 'Local Web Review & Approval UI',
    category: 'UX & Human Gate',
    priority: 'Recommended',
    impactLevel: 'High Impact',
    description:
      'A clean, minimal local browser dashboard showing queued inquiries, classified categories, editable draft replies, and explicit Approve / Hold buttons.',
    explanation:
      'Since your brief enforces human approval before real Telegram sends, giving operators a clear visual approval queue eliminates command-line mistakes and lowers the risk of approving the wrong message.',
    functionality:
      'Displays inquiries grouped by status (new → drafted → approved → sent), allows inline editing of draft text before sign-off, logs who approved each item with a timestamp, and prevents double-sending.',
    targetAgents: ['office-architect', 'office-builder', 'office-assessor'],
    setupHint: 'Localhost-bound server only; CSRF protection and no unauthenticated public exposure.',
  },
  {
    id: 'sug-sqlite-backup',
    question:
      'Should we build in automated Daily Encrypted SQLite Backups with checksum verification so your inquiry history and audit trail are always recoverable?',
    name: 'Daily SQLite Backup & Integrity Job',
    category: 'Storage & Resilience',
    priority: 'Essential',
    impactLevel: 'High Impact',
    description:
      'A scheduled snapshot routine using SQLite’s online backup API paired with SHA-256 integrity verification and documented rollback steps.',
    explanation:
      'Customer inquiries and approval records are valuable operational data. Having verified point-in-time snapshots protects against accidental schema changes, corrupted writes, or mistaken batch updates.',
    functionality:
      'Captures a consistent zero-downtime DB copy daily, validates PRAGMA integrity_check, writes a checksum manifest, rotates old backups per retention policy, and ships with a one-command restore script.',
    targetAgents: ['office-architect', 'office-assessor', 'office-publisher', 'office-deployer'],
    setupHint: 'Zero external services required; optional encryption key supplied via environment variable.',
  },
  {
    id: 'sug-telegram-alerts',
    question:
      'Would you like to enable Telegram Approval Alerts (dry-run mocked in tests) so supervisors receive instant notifications whenever an inquiry draft is waiting for Gate sign-off?',
    name: 'Telegram Approval Notifier & Sender',
    category: 'Messaging & Approvals',
    priority: 'Optional',
    impactLevel: 'High Impact',
    description:
      'Implements the TelegramSender adapter behind your Sender interface to dispatch approval pings and approved customer replies only after explicit sign-off.',
    explanation:
      'This directly strengthens your requirement that real Telegram messages stay blocked until approved—letting reviewers respond quickly without weakening the strict mock-only rule in automated tests.',
    functionality:
      'Enforces message-length limits (4,096 chars), handles HTTP 429 rate-limit backoff and error codes cleanly, logs every send attempt, and defaults safely to OutboxSender whenever no live token is approved.',
    targetAgents: ['office-director', 'office-builder', 'office-assessor'],
    setupHint: 'Requires TELEGRAM_BOT_TOKEN in .env and explicit human sign-off before enabling live sends.',
  },
  {
    id: 'sug-pii-guard',
    question:
      'Would you like to add a Contact-Data Privacy & Injection Guard layer to redact sensitive fields in logs and neutralize malicious CSV/SQL-like payloads automatically?',
    name: 'PII Redaction & Payload Sanitizer',
    category: 'Security & Privacy',
    priority: 'Essential',
    impactLevel: 'Transformative',
    description:
      'A strict validation and redaction filter wrapping importer, logger, and reporting outputs so raw customer emails, phones, or crafted injection strings never leak.',
    explanation:
      'Your Assessor tests explicitly check SQL-like names, quotes, very long messages, and customer contact protection. Building sanitization as a dedicated layer makes passing AC2, AC5, and privacy audits effortless.',
    functionality:
      'Neutralizes CSV formula injection (=, +, -, @ prefixes), pairs with parameterized SQLite queries, masks contact values in console/report summaries, and truncates oversized inputs safely with clear warning records.',
    targetAgents: ['office-researcher', 'office-builder', 'office-assessor'],
    setupHint: 'Pure Python standard library; zero third-party packages required.',
  },
  {
    id: 'sug-ai-triage',
    question:
      'Would you like to pair your deterministic rules.json classifier with an optional AI Draft Polish & Confidence Scorer that flags ambiguous inquiries for closer human review?',
    name: 'Hybrid AI Triage & Confidence Flag',
    category: 'AI & Automation',
    priority: 'Optional',
    impactLevel: 'Value Add',
    description:
      'An opt-in secondary assist layer that scores ambiguous messages that fall through rules.json and suggests a tailored reply draft alongside the standard template.',
    explanation:
      'Keyword rules stay fast, auditable, and deterministic—while an optional AI fallback catches nuanced phrasing, multi-language messages, and urgent customer sentiment that static rules might miss.',
    functionality:
      'Runs strictly when rules.json marks an inquiry as "unclassified", labels drafts clearly as AI-suggested vs. template-based, records a confidence band (High / Medium / Low), and never bypasses human approval.',
    targetAgents: ['office-director', 'office-researcher', 'office-assessor'],
    setupHint: 'Off by default so core v1 runs offline; enable selectively when an approved API endpoint is configured.',
  },
  {
    id: 'sug-audit-analytics',
    question:
      'Should we add an SLA & Audit Summary Dashboard export (CSV + Markdown) showing response times, category volume, duplicate rejections, and approval bottlenecks?',
    name: 'Operational SLA & Audit Reporter',
    category: 'Analytics & Reporting',
    priority: 'Recommended',
    impactLevel: 'Value Add',
    description:
      'Extends the Inquiry Desk report module with trend breakdowns, approval turnaround timings, error counts, and exportable executive summaries.',
    explanation:
      'Beyond basic AC8 category/status counts, operators quickly need to spot recurring customer issues, slow approval queues, and CSV import error spikes to continuously improve templates and rules.',
    functionality:
      'Aggregates counts by status, category, and date window; calculates median drafted→approved→sent turnaround; exports clean Markdown and CSV reports ready for handover reviews.',
    targetAgents: ['office-architect', 'office-publisher'],
    setupHint: 'Built directly atop sqlite3 aggregate views; zero external BI dependencies.',
  },
];
