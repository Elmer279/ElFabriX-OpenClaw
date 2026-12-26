import type { NavSection } from '../types';

export interface ArchitectureCapability {
  name: string;
  description: string;
  stage: 'Connected' | 'Active' | 'Configurable';
  targetSection?: NavSection;
  targetLabel?: string;
}

export interface ArchitectureTab {
  id: string;
  label: string;
}

export interface ArchitectureLayer {
  id: NavSection;
  number: string;
  title: string;
  subtitle: string;
  summary: string;
  tabs: ArchitectureTab[];
  capabilities: ArchitectureCapability[];
  quickLinks: { label: string; section: NavSection }[];
}

export const PLATFORM_ARCHITECTURE_LAYERS: ArchitectureLayer[] = [
  {
    id: 'arch-agent-core',
    number: '01',
    title: 'Agent Core',
    subtitle: 'Agents · Models · Memory · Sessions · Context · Workspaces',
    summary:
      'Foundational execution runtime governing autonomous agent identities, bound LLM models, scoped memory persistence, and active working contexts.',
    tabs: [
      { id: 'overview', label: 'Overview' },
      { id: 'agents', label: 'Agent Registry' },
      { id: 'models', label: 'Model Routing' },
      { id: 'memory', label: 'Memory & Tools' },
      { id: 'sessions', label: 'Sessions & Context' },
    ],
    quickLinks: [
      { label: 'Agent Registry', section: 'agents' },
      { label: 'Model Routing', section: 'routing' },
      { label: 'Memory & Tools', section: 'tools' },
    ],
    capabilities: [
      {
        name: 'Agents',
        description: 'Registered autonomous workers with roles, system prompts, concurrency limits, and status controls.',
        stage: 'Connected',
        targetSection: 'agents',
        targetLabel: 'Open Agent Registry',
      },
      {
        name: 'Models',
        description: 'Primary and fallback LLM model bindings across Gemini, Claude, GPT, Llama, and DeepSeek.',
        stage: 'Connected',
        targetSection: 'routing',
        targetLabel: 'Open Model Routing',
      },
      {
        name: 'Memory',
        description: 'Global, workspace, and session-scoped semantic recall backed by Vector KB connectors.',
        stage: 'Connected',
        targetSection: 'tools',
        targetLabel: 'Open Memory & Tools',
      },
      {
        name: 'Sessions',
        description: 'Stateful execution threads tracking active tasks, tool calls, and retry continuity.',
        stage: 'Active',
        targetSection: 'tasks',
        targetLabel: 'Open Task Queue',
      },
      {
        name: 'Context',
        description: 'Scoped prompt assembly combining system instructions, studio specs, and retrieved docs.',
        stage: 'Active',
      },
      {
        name: 'Workspaces',
        description: 'Isolated operating environments separating Agent Studio, Multi-Agent Studio, and Mobile Studio state.',
        stage: 'Connected',
        targetSection: 'settings',
        targetLabel: 'Open Settings',
      },
    ],
  },
  {
    id: 'arch-agent-management',
    number: '02',
    title: 'Agent Management',
    subtitle: 'Agent Registry · Multi-Agent Routing · Sub-Agents · Agent Teams',
    summary:
      'Fleet coordination layer for managing agent rosters, dispatching specialized sub-agents, and routing workloads across coordinated multi-agent teams.',
    tabs: [
      { id: 'overview', label: 'Overview' },
      { id: 'agents', label: 'Agent Registry' },
      { id: 'routing', label: 'Multi-Agent Routing' },
      { id: 'teams', label: 'Sub-Agents & Teams' },
    ],
    quickLinks: [
      { label: 'Agent Registry', section: 'agents' },
      { label: 'Multi-Agent Projects', section: 'applications' },
      { label: 'Agent Projects', section: 'agent-application' },
    ],
    capabilities: [
      {
        name: 'Agent Registry',
        description: 'Central catalog of all 14+ core, discovery scout, and mobile release agents with diagnostics.',
        stage: 'Connected',
        targetSection: 'agents',
        targetLabel: 'Open Agent Registry',
      },
      {
        name: 'Multi-Agent Routing',
        description: 'Role-aware model and provider fallback policies balancing latency, quality, and capacity.',
        stage: 'Connected',
        targetSection: 'routing',
        targetLabel: 'Open Model Routing',
      },
      {
        name: 'Sub-Agents',
        description: 'Task-specific specialists (Single-Agent Scout, Multi-Agent Scout, Store Review, Store Deploy).',
        stage: 'Active',
        targetSection: 'agent-application',
        targetLabel: 'Open Agent Studio',
      },
      {
        name: 'Agent Teams',
        description: 'Coordinated multi-role crews executing parallel build, audit, and synthesis projects.',
        stage: 'Connected',
        targetSection: 'applications',
        targetLabel: 'Open Multi-Agent Studio',
      },
    ],
  },
  {
    id: 'arch-skills-tools',
    number: '03',
    title: 'Skills & Tools',
    subtitle: 'Skills · Tools · Plugins · ClawHub · Custom Functions',
    summary:
      'Capability extension matrix governing role-based MCP tools, reusable agent skills, mobile SDK plugins, and custom callable functions.',
    tabs: [
      { id: 'overview', label: 'Overview' },
      { id: 'tools', label: 'Tools Matrix' },
      { id: 'plugins', label: 'Plugins & Mobile SDKs' },
      { id: 'skills', label: 'Skills & ClawHub' },
    ],
    quickLinks: [
      { label: 'Memory & Tools', section: 'tools' },
      { label: 'App Project Studio', section: 'app-application' },
    ],
    capabilities: [
      {
        name: 'Skills',
        description: 'Structured domain playbooks covering web discovery, PR audits, Maestro E2E, and store compliance.',
        stage: 'Active',
      },
      {
        name: 'Tools',
        description: 'Role-scoped operational tools including GitHub Repos, Terminal Sandbox, SQL Read-Only, and Web Scraper.',
        stage: 'Connected',
        targetSection: 'tools',
        targetLabel: 'Open Memory & Tools',
      },
      {
        name: 'Plugins',
        description: 'Extendable native mobile SDKs (21 integrated Android & iOS modules) and workspace adapters.',
        stage: 'Connected',
        targetSection: 'app-application',
        targetLabel: 'Open App Studio',
      },
      {
        name: 'ClawHub',
        description: 'Internal hub for reusable OpenClaw tool packs, prompt templates, and scout blueprints.',
        stage: 'Configurable',
      },
      {
        name: 'Custom Functions',
        description: 'Server-side JSON actions and structured handlers exposed across agent workflows.',
        stage: 'Connected',
        targetSection: 'api',
        targetLabel: 'Open API Explorer',
      },
    ],
  },
  {
    id: 'arch-integrations',
    number: '04',
    title: 'Integrations & Connectivity',
    subtitle: 'MCP · APIs · CLI · Connectors · A2A · ACP',
    summary:
      'External connectivity fabric bridging internal agents to REST APIs, MCP tool servers, Google Workspace OAuth, and agent-to-agent protocols.',
    tabs: [
      { id: 'overview', label: 'Overview' },
      { id: 'apis', label: 'API Explorer' },
      { id: 'mcp', label: 'MCP & Connectors' },
      { id: 'providers', label: 'Provider Discovery' },
      { id: 'a2a', label: 'A2A & CLI' },
    ],
    quickLinks: [
      { label: 'API Explorer', section: 'api' },
      { label: 'Provider Discovery', section: 'provider-discovery' },
      { label: 'Google Workspace', section: 'workspace' },
    ],
    capabilities: [
      {
        name: 'MCP',
        description: 'Scoped Model Context Protocol endpoints for memory, search, compliance, and mobile CI tools.',
        stage: 'Connected',
        targetSection: 'tools',
        targetLabel: 'Open Memory & Tools',
      },
      {
        name: 'APIs',
        description: '33+ documented backend endpoints powering agents, workflows, tasks, discovery, and mobile review.',
        stage: 'Connected',
        targetSection: 'api',
        targetLabel: 'Open API Explorer',
      },
      {
        name: 'CLI',
        description: 'Exportable EAS, Fastlane, Maestro, and build automation command templates.',
        stage: 'Active',
        targetSection: 'app-application',
        targetLabel: 'Open App Studio',
      },
      {
        name: 'Connectors',
        description: 'Client-scoped Google Workspace OAuth and live LLM provider discovery connectors.',
        stage: 'Connected',
        targetSection: 'workspace',
        targetLabel: 'Open Google Workspace',
      },
      {
        name: 'A2A',
        description: 'Agent-to-agent handoff contracts linking discovery scouts, reviewers, and release executors.',
        stage: 'Active',
        targetSection: 'workflows',
        targetLabel: 'Open Workflows',
      },
      {
        name: 'ACP',
        description: 'Agent control protocol patterns for status toggling, health diagnostics, and safe abort.',
        stage: 'Configurable',
      },
    ],
  },
  {
    id: 'arch-automation',
    number: '05',
    title: 'Automation & Workflows',
    subtitle: 'Workflows · Cron Jobs · Heartbeat · Hooks · Webhooks',
    summary:
      'Orchestration engine chaining multi-step pipelines, scheduled evaluations, recurring sync jobs, and event-driven triggers.',
    tabs: [
      { id: 'overview', label: 'Overview' },
      { id: 'workflows', label: 'Workflows' },
      { id: 'tasks', label: 'Task Queue' },
      { id: 'schedules', label: 'Schedules & Hooks' },
    ],
    quickLinks: [
      { label: 'Workflows', section: 'workflows' },
      { label: 'Task Queue', section: 'tasks' },
    ],
    capabilities: [
      {
        name: 'Workflows',
        description: 'Synchronized multi-agent pipelines covering PR review, incident triage, discovery, and mobile releases.',
        stage: 'Connected',
        targetSection: 'workflows',
        targetLabel: 'Open Workflows',
      },
      {
        name: 'Cron Jobs',
        description: 'Recurring scheduled runs including nightly dependency scans, weekly briefs, and hourly provider refreshes.',
        stage: 'Active',
        targetSection: 'dashboard',
        targetLabel: 'Open Dashboard',
      },
      {
        name: 'Heartbeat',
        description: 'Live API health checks and fleet status reporting across active workers and queued runs.',
        stage: 'Connected',
        targetSection: 'api',
        targetLabel: 'Open API Explorer',
      },
      {
        name: 'Hooks',
        description: 'Pre- and post-execution validation gates such as Gate #6 store release approval checks.',
        stage: 'Active',
        targetSection: 'app-application',
        targetLabel: 'Open App Studio',
      },
      {
        name: 'Webhooks',
        description: 'Inbound and outbound event triggers bridging PRs, alert feeds, and deployment callbacks.',
        stage: 'Configurable',
      },
    ],
  },
  {
    id: 'arch-channels',
    number: '06',
    title: 'Channels & Communication',
    subtitle: 'Gateway · Telegram · Discord · WhatsApp · Slack · WebChat',
    summary:
      'Messaging and gateway layer routing agent alerts, approval prompts, and operator chat interfaces across supported communication channels.',
    tabs: [
      { id: 'overview', label: 'Overview' },
      { id: 'channels', label: 'Gateway & Channels' },
      { id: 'logs', label: 'Dispatch Feed' },
    ],
    quickLinks: [
      { label: 'Memory & Tools', section: 'tools' },
      { label: 'Reports & Logs', section: 'logs' },
    ],
    capabilities: [
      {
        name: 'Gateway',
        description: 'Central OpenClaw dispatch gateway coordinating outbound notifications and channel permissions.',
        stage: 'Connected',
        targetSection: 'tools',
        targetLabel: 'Open Memory & Tools',
      },
      {
        name: 'Telegram',
        description: 'Optional lightweight mobile alert channel for release status and urgent escalations.',
        stage: 'Configurable',
      },
      {
        name: 'Discord',
        description: 'Optional community and developer guild channel connector for automated summaries.',
        stage: 'Configurable',
      },
      {
        name: 'WhatsApp',
        description: 'Optional business messaging webhook adapter for operator status broadcasts.',
        stage: 'Configurable',
      },
      {
        name: 'Slack',
        description: 'Active Slack Notify MCP connector posting structured incident threads and release briefs.',
        stage: 'Connected',
        targetSection: 'tools',
        targetLabel: 'Open Memory & Tools',
      },
      {
        name: 'WebChat',
        description: 'Embedded browser chat surfaces inside Mobile App Deployer and Store Review Agent.',
        stage: 'Active',
        targetSection: 'app-application',
        targetLabel: 'Open App Studio',
      },
    ],
  },
  {
    id: 'arch-security',
    number: '07',
    title: 'Security & Permissions',
    subtitle: 'Authentication · Access Control · Sandbox · Secrets · Guardrails',
    summary:
      'Defense-in-depth layer enforcing role-based tool scopes, server-side key isolation, compliance checks, and execution guardrails.',
    tabs: [
      { id: 'overview', label: 'Overview' },
      { id: 'access', label: 'Access Control Matrix' },
      { id: 'guardrails', label: 'Guardrails & Secrets' },
    ],
    quickLinks: [
      { label: 'Memory & Tools', section: 'tools' },
      { label: 'Settings', section: 'settings' },
      { label: 'Reports & Logs', section: 'logs' },
    ],
    capabilities: [
      {
        name: 'Authentication',
        description: 'Scoped client-side Google Workspace OAuth tokens passed securely without exposing secrets.',
        stage: 'Connected',
        targetSection: 'workspace',
        targetLabel: 'Open Google Workspace',
      },
      {
        name: 'Access Control',
        description: 'Per-role permission matrix gating every MCP tool across Orchestrator, Engineering, Security, and more.',
        stage: 'Connected',
        targetSection: 'tools',
        targetLabel: 'Open Memory & Tools',
      },
      {
        name: 'Sandbox',
        description: 'Isolated execution boundaries separating terminal runners, read-only SQL, and external scrapers.',
        stage: 'Active',
      },
      {
        name: 'Secrets',
        description: 'Server-side environment variable isolation with placeholder-only `.env.example` conventions.',
        stage: 'Connected',
        targetSection: 'settings',
        targetLabel: 'Open Settings',
      },
      {
        name: 'Guardrails',
        description: 'Policy gates including Store Review privacy checks, Gate #6 sign-off, and dependency audits.',
        stage: 'Active',
        targetSection: 'app-application',
        targetLabel: 'Open App Studio',
      },
    ],
  },
  {
    id: 'arch-monitoring',
    number: '08',
    title: 'Monitoring & Logs',
    subtitle: 'Dashboard · Logs · Metrics · Diagnostics · Usage · Token Costs',
    summary:
      'Observability suite combining live fleet KPIs, evaluation benchmarks, audit event histories, latency diagnostics, and usage tracking.',
    tabs: [
      { id: 'overview', label: 'Overview' },
      { id: 'logs', label: 'Reports & Logs' },
      { id: 'evals', label: 'Evaluations' },
      { id: 'diagnostics', label: 'Diagnostics & Usage' },
    ],
    quickLinks: [
      { label: 'Dashboard', section: 'dashboard' },
      { label: 'Reports & Logs', section: 'logs' },
      { label: 'Evaluations', section: 'evaluations' },
    ],
    capabilities: [
      {
        name: 'Dashboard',
        description: 'Executive overview summarizing active agents, pipeline completion trends, and upcoming schedules.',
        stage: 'Connected',
        targetSection: 'dashboard',
        targetLabel: 'Open Dashboard',
      },
      {
        name: 'Logs',
        description: 'Exportable workspace audit trails recording deployments, route changes, and run completions.',
        stage: 'Connected',
        targetSection: 'logs',
        targetLabel: 'Open Reports & Logs',
      },
      {
        name: 'Metrics',
        description: 'Pass rates, average latency, run counts, and concurrency tracked per agent and pipeline.',
        stage: 'Connected',
        targetSection: 'agents',
        targetLabel: 'Open Agent Registry',
      },
      {
        name: 'Diagnostics',
        description: 'One-click live agent diagnostic checks and evaluation suite re-runs.',
        stage: 'Connected',
        targetSection: 'evaluations',
        targetLabel: 'Open Evaluations',
      },
      {
        name: 'Usage',
        description: 'Task throughput, daily tool call volumes, and active provider capacity summaries.',
        stage: 'Active',
        targetSection: 'tasks',
        targetLabel: 'Open Task Queue',
      },
      {
        name: 'Token Costs',
        description: 'Optional budget metadata retained at API layer; dedicated Token Spend sidebar view is currently disabled.',
        stage: 'Configurable',
        targetSection: 'settings',
        targetLabel: 'Open Settings',
      },
    ],
  },
  {
    id: 'arch-storage',
    number: '09',
    title: 'Storage & Knowledge',
    subtitle: 'Database · Files · Knowledge Base · Vector Storage · Backups',
    summary:
      'Persistence and retrieval backbone covering structured state storage, workspace files, semantic knowledge indexes, and snapshot backups.',
    tabs: [
      { id: 'overview', label: 'Overview' },
      { id: 'backups', label: 'Database & Backups' },
      { id: 'vector', label: 'Vector & Knowledge' },
      { id: 'workspace', label: 'Workspace Files' },
    ],
    quickLinks: [
      { label: 'Memory & Tools', section: 'tools' },
      { label: 'Google Workspace', section: 'workspace' },
      { label: 'Reports & Logs', section: 'logs' },
    ],
    capabilities: [
      {
        name: 'Database',
        description: 'Structured JSON state store persisting agents, tasks, workflows, tools, and workspace settings.',
        stage: 'Connected',
        targetSection: 'api',
        targetLabel: 'Open API Explorer',
      },
      {
        name: 'Files',
        description: 'Generated mobile ZIP bundles, exported CSV/JSON reports, and Google Drive files.',
        stage: 'Connected',
        targetSection: 'workspace',
        targetLabel: 'Open Google Workspace',
      },
      {
        name: 'Knowledge Base',
        description: 'Curated studio briefs, architecture notes, runbooks, and compliance checklists.',
        stage: 'Active',
        targetSection: 'tools',
        targetLabel: 'Open Memory & Tools',
      },
      {
        name: 'Vector Storage',
        description: 'Semantic search index powering Vector KB recall across all 6 agent roles.',
        stage: 'Connected',
        targetSection: 'tools',
        targetLabel: 'Open Memory & Tools',
      },
      {
        name: 'Backups',
        description: 'One-click JSON snapshot exports across agents, pipelines, logs, and settings.',
        stage: 'Connected',
        targetSection: 'logs',
        targetLabel: 'Open Reports & Logs',
      },
    ],
  },
  {
    id: 'arch-development',
    number: '10',
    title: 'Development & Deployment',
    subtitle: 'Agent Builder · App Builder · Testing · Deployment · Releases',
    summary:
      'End-to-end delivery lifecycle connecting agent authoring, mobile/web app generation, automated QA checks, and gated store releases.',
    tabs: [
      { id: 'overview', label: 'Overview' },
      { id: 'builders', label: 'Builders & Releases' },
      { id: 'testing', label: 'Testing & Evals' },
      { id: 'pipelines', label: 'Deployment Pipelines' },
    ],
    quickLinks: [
      { label: 'Agent Studio', section: 'agent-application' },
      { label: 'App Studio', section: 'app-application' },
      { label: 'Evaluations', section: 'evaluations' },
    ],
    capabilities: [
      {
        name: 'Agent Builder',
        description: 'Design single-agent and multi-agent architectures with discovery scouts and structured specs.',
        stage: 'Connected',
        targetSection: 'agent-application',
        targetLabel: 'Open Agent Studio',
      },
      {
        name: 'App Builder',
        description: 'Configure native mobile apps (Tabs A–I) with 21 SDKs, brief enhancement, and exportable bundles.',
        stage: 'Connected',
        targetSection: 'app-application',
        targetLabel: 'Open App Studio',
      },
      {
        name: 'Testing',
        description: 'Automated evaluation suites, Maestro E2E AC1–AC8 flows, and agent diagnostic checks.',
        stage: 'Connected',
        targetSection: 'evaluations',
        targetLabel: 'Open Evaluations',
      },
      {
        name: 'Deployment',
        description: 'Expo EAS and Fastlane CI/CD release configs synchronized with active native SDK selections.',
        stage: 'Connected',
        targetSection: 'app-application',
        targetLabel: 'Open App Studio',
      },
      {
        name: 'Releases',
        description: 'Gated Android & iOS production releases protected by Store Review Agent and Gate #6 sign-off.',
        stage: 'Active',
        targetSection: 'workflows',
        targetLabel: 'Open Workflows',
      },
    ],
  },
];

export const ARCHITECTURE_BY_ID = new Map<NavSection, ArchitectureLayer>(
  PLATFORM_ARCHITECTURE_LAYERS.map((layer) => [layer.id, layer])
);

export function isArchitectureSection(section: NavSection): boolean {
  return ARCHITECTURE_BY_ID.has(section);
}
