export interface SingleAgentCapability {
  id: string;
  moduleId: string;
  name: string;
  role: string;
  accent: 'blue' | 'cyan' | 'violet' | 'emerald' | 'amber' | 'rose';
  description: string;
  modelSettings: string;
  tools: string;
  memoryAccess: string;
  inputs: string;
  outputs: string;
  guardrail: string;
  failurePath: string;
}

export interface SingleAgentConfig {
  agentName: string;
  agentId: string;
  autonomyMode: 'Guided' | 'Semi-Autonomous' | 'Autonomous w/ Guardrails';
  maxIterations: number;
  maxCostUsd: number;
  approvalPolicy: 'Always Ask Before Side Effects' | 'Ask Before High-Risk Actions' | 'Dry-Run Only';
  enabledSkills: string[];
}

export interface AgenticInputSkill {
  id: string;
  name: string;
  phase: string;
  shortDesc: string;
  agenticBehavior: string;
  accent: 'blue' | 'cyan' | 'violet' | 'emerald' | 'amber' | 'rose';
}

export interface AgenticSkillFinding {
  skillId: string;
  skillName: string;
  status: 'applied' | 'warning';
  summary: string;
  items: string[];
}

export interface AgenticInputAnalysis {
  score: {
    clarity: number;
    testability: number;
    safety: number;
    readiness: number;
    overall: number;
  };
  findings: AgenticSkillFinding[];
  objectives: string[];
  constraints: string[];
  ambiguities: string[];
  detectedTools: string[];
  synthesizedAcs: string[];
  critiqueNotes: string[];
  ranAt: string;
  source?: 'local' | 'gemini';
}

export interface SingleAgentIntegration {
  id: string;
  name: string;
  category: string;
  description: string;
  purpose: string;
  recommendedUse: string;
  targetModules: string[];
  technicalRequirements: string;
  compatibility: 'Verified' | 'Unverified';
  pricing: 'Free' | 'Freemium' | 'Paid';
  priority: 'Essential' | 'Recommended' | 'Optional';
  securityNotes: string;
  configuration: string;
  availability: 'Available' | 'Needs Setup' | 'Optional';
  enabled: boolean;
}

export interface SingleAgentGate {
  stage: number;
  title: string;
  phase: string;
  summary: string;
  inputsRequired: string;
  expectedOutput: string;
  requiresHumanApproval?: boolean;
  approvedBy?: string;
  approvedAt?: string;
  status: 'Completed' | 'In Progress' | 'Pending' | 'Awaiting Approval';
}

export interface SingleAgentAC {
  id: string;
  category: string;
  requirement: string;
  testCoverage: string;
  module: string;
  label: 'Proposed' | 'Implemented' | 'Tested' | 'Verified';
  verdict: 'Pass' | 'Pending' | 'Blocked';
  evidence: string;
}

export interface SingleAgentMemoryLayer {
  id: string;
  name: string;
  filePath: string;
  scope: string;
  summary: string;
  retention: string;
  entries: { id: string; title: string; detail: string; verified: boolean; date: string }[];
}

export interface SingleAgentSuggestedIntegration {
  id: string;
  name: string;
  category: string;
  priority: 'Essential' | 'Recommended' | 'Optional';
  description: string;
  functionality: string;
  explanation: string;
  setupHint: string;
  targetModules: string[];
  keywords: string[];
}

export const DEFAULT_AGENTIC_SKILL_IDS = [
  'intent-decomposer',
  'constraint-extractor',
  'ambiguity-resolver',
  'tool-skill-mapper',
  'acceptance-synthesizer',
  'self-critique-refiner',
];

export const DEFAULT_SINGLE_AGENT_CONFIG: SingleAgentConfig = {
  agentName: 'Autonomous Desk Agent',
  agentId: 'autonomous-desk-agent',
  autonomyMode: 'Autonomous w/ Guardrails',
  maxIterations: 12,
  maxCostUsd: 2.5,
  approvalPolicy: 'Always Ask Before Side Effects',
  enabledSkills: DEFAULT_AGENTIC_SKILL_IDS,
};

export function getBundleZipFileName(config: Pick<SingleAgentConfig, 'agentId'>): string {
  const safeId = (config.agentId || 'autonomous-agent').replace(/[^a-z0-9-_]+/gi, '-');
  return `${safeId}-autonomous-agent.zip`;
}

export const SINGLE_AGENT_CORE_OBJECTIVES = [
  'Single self-contained autonomous agent with no peer-to-peer agent spawning overhead.',
  'AI-standardized mission brief preserving the original user input and full revision history.',
  'Deterministic Perceive → Plan → Act → Observe → Reflect → Verify → Deliver execution loop.',
  'Bounded autonomy with hard iteration caps, cost ceilings, and explicit human approval gates.',
  'Persistent single-agent episodic, working, and preference memory stored safely on disk.',
  'Standalone deployable output package (manifest, SOUL.md, Python loop runner, tool schemas, tests, Dockerfile, runbook).',
];

export const AUTONOMOUS_LOOP_STEPS = [
  { step: 1, key: 'perceive', label: 'Perceive', moduleId: 'core.memory', desc: 'Read goal, trigger payload, and active memory context.' },
  { step: 2, key: 'plan', label: 'Plan', moduleId: 'core.planner', desc: 'Break the objective into small, checkable next actions.' },
  { step: 3, key: 'select', label: 'Select Tool', moduleId: 'core.tool_router', desc: 'Choose one schema-validated tool call within permissions.' },
  { step: 4, key: 'execute', label: 'Execute', moduleId: 'core.executor', desc: 'Run the tool inside a bounded timeout and sandbox.' },
  { step: 5, key: 'observe', label: 'Observe', moduleId: 'core.executor', desc: 'Capture stdout, exit codes, API errors, and state diffs.' },
  { step: 6, key: 'reflect', label: 'Reflect', moduleId: 'core.self_critic', desc: 'Self-critique progress, detect loops, and adjust the plan.' },
  { step: 7, key: 'verify', label: 'Verify', moduleId: 'core.self_critic', desc: 'Check AC1–AC8 assertions and approval policy gates.' },
  { step: 8, key: 'deliver', label: 'Deliver', moduleId: 'core.reporter', desc: 'Emit structured final output, evidence log, and memory update.' },
] as const;

export const SINGLE_AGENT_PROFILE = {
  name: 'Autonomous Desk Agent',
  agentId: 'autonomous-desk-agent',
  architecture: 'Single, Autonomous & Agentic ReAct + Skills + Plan/Reflect/Verify Loop (Zero Sub-Agent Spawning)',
  soul: 'Focused, methodical, and accountable. Reasons before acting, prefers reversible dry-runs, verifies outputs against acceptance criteria with concrete evidence, and escalates to a human whenever authority or confidence runs short.',
  jobDescription:
    'Own the entire task lifecycle inside one cohesive autonomous runtime: interpret the mission brief, plan steps, invoke allowed tools, observe results, recover from transient errors, enforce safety limits, persist verified memory, and deliver a complete auditable outcome.',
  modelSettings: 'Primary strong reasoning/coding model (low temperature 0.2, thinking high) + automatic fallback route',
  tools: 'file_read, file_write (workspace only), sqlite_query (parameterized), shell_sandbox (allowlisted), http_fetch (read-only), outbox_write',
  skills: 'goal-decomposition, schema-validated-tool-use, error-recovery, self-verification, concise-handover',
  memory: 'MEMORY.md (long-term facts), memory/episodic.db (SQLite run history), workspace/state.json (working state), workspace/run_log.md (step trace)',
  mcp: 'Optional read-only context7 docs server (disabled in strict offline mode)',
  plugins: 'None required by default (zero external dependency core)',
  integrations: 'Python 3.10+ stdlib (csv, sqlite3, unittest); optional Telegram/Email/Webhook adapters',
  cli: 'python3 -m agent --brief workspace/brief.md --mode dry-run --max-steps 12',
  connectors: 'OutboxSender (default) · Approval-gated Telegram/Webhook sender',
  api: 'Server-side LLM provider endpoint via .env (automatic fallback on rate limit or timeout)',
  permissions: 'Single sandboxed workspace; no sub-agent spawning; no credential access; human approval required for external side effects',
  output: 'autonomous-desk-agent-autonomous-agent.zip (agent_manifest.json, SOUL.md, agent_loop.py, tools_schema.json, test_agent.py, Dockerfile, requirements.txt, verification report, runbook)',
  successMeasure: 'Completes mission within iteration & cost budgets, passes AC1–AC8 checks with evidence, zero unapproved side effects.',
  never: 'Spawn unapproved sub-agents, bypass cost/iteration caps, execute unvalidated shell input, send live messages without approval, or delete failing tests.',
  firstAssignment:
    'Load accepted brief, initialize SQLite state & MEMORY.md, execute one dry-run Perceive→Deliver cycle, validate tool schemas and AC1–AC8 checks, pause at Gate #6 for human approval, and package the standalone autonomous agent bundle.',
};

export function buildDynamicSingleAgentProfile(config: SingleAgentConfig) {
  const zipFile = getBundleZipFileName(config);
  return {
    ...SINGLE_AGENT_PROFILE,
    name: config.agentName,
    agentId: config.agentId,
    cli: `python3 agent_loop.py --brief workspace/brief.md --mode dry-run --max-steps ${config.maxIterations} --max-cost ${config.maxCostUsd.toFixed(2)}`,
    permissions: `Single sandboxed workspace; no sub-agent spawning; no credential access; mode "${config.autonomyMode}"; policy "${config.approvalPolicy}"`,
    output: `${zipFile} (agent_manifest.json, SOUL.md, agent_loop.py, tools_schema.json, test_agent.py, Dockerfile, requirements.txt, report, runbook, memory files)`,
  };
}

export const SINGLE_AGENT_CAPABILITY_MODULES: SingleAgentCapability[] = [
  {
    id: 'mod-planner',
    moduleId: 'core.planner',
    name: 'Goal Planner',
    role: 'Decomposition & Step Queue',
    accent: 'blue',
    description: 'Translates the accepted user brief into an ordered, testable action plan with explicit stop conditions.',
    modelSettings: 'Primary reasoning model · temp 0.2',
    tools: 'workspace_read, plan_writer',
    memoryAccess: 'Reads MEMORY.md & brief; writes state.json',
    inputs: 'Accepted mission brief + active constraints',
    outputs: 'Ordered step checklist & success criteria',
    guardrail: 'Rejects ambiguous goals that lack measurable done criteria.',
    failurePath: 'Halts and requests human clarification with specific options.',
  },
  {
    id: 'mod-memory',
    moduleId: 'core.memory',
    name: 'Memory Store',
    role: 'Working & Episodic State',
    accent: 'cyan',
    description: 'Maintains durable preferences, prior run traces, checksums, and verified findings in local files + SQLite.',
    modelSettings: 'Deterministic storage layer (no LLM)',
    tools: 'sqlite_query (parameterized), md_append',
    memoryAccess: 'MEMORY.md, episodic.db, state.json',
    inputs: 'Observations, approvals, verified facts',
    outputs: 'Compact recalled context window per step',
    guardrail: 'Parameterizes all SQL queries and never stores API keys.',
    failurePath: 'Falls back to read-only recovery snapshot on lock or error.',
  },
  {
    id: 'mod-router',
    moduleId: 'core.tool_router',
    name: 'Tool Router',
    role: 'Schema & Policy Gatekeeper',
    accent: 'violet',
    description: 'Validates every proposed tool call against JSON schemas, allowlists, rate limits, and risk tiers before execution.',
    modelSettings: 'Strict JSON schema validator',
    tools: 'tools_schema.json, policy_engine',
    memoryAccess: 'Reads policy flags & approval tokens',
    inputs: 'Candidate tool call JSON from planner',
    outputs: 'Approved execution envelope or rejection reason',
    guardrail: 'Blocks unknown tools, path traversal, and unapproved live sends.',
    failurePath: 'Returns structured validation error to self-critic for replan.',
  },
  {
    id: 'mod-executor',
    moduleId: 'core.executor',
    name: 'Sandbox Executor',
    role: 'Isolated Tool Runner',
    accent: 'emerald',
    description: 'Executes one allowlisted action at a time with strict timeout, working directory isolation, and dry-run mode.',
    modelSettings: 'Deterministic runtime (Python stdlib)',
    tools: 'shell_sandbox, file_io, http_readonly, outbox_write',
    memoryAccess: 'Appends execution traces to run_log.md',
    inputs: 'Policy-approved tool envelope',
    outputs: 'Exit code, sanitized output, duration, cost delta',
    guardrail: 'Hard timeout per call (30s) and dry-run default for side effects.',
    failurePath: 'Retries transient errors up to 2x with backoff, then escalates.',
  },
  {
    id: 'mod-critic',
    moduleId: 'core.self_critic',
    name: 'Self-Critic & Guard',
    role: 'Reflection & Loop Safety',
    accent: 'amber',
    description: 'Evaluates outputs against AC1–AC8, detects stuck retry loops, tracks iteration/cost budgets, and verifies claims.',
    modelSettings: 'Primary model · high scrutiny mode',
    tools: 'unittest_runner, diff_checker, budget_meter',
    memoryAccess: 'Logs defects & verdicts to episodic.db',
    inputs: 'Step observation + acceptance criteria matrix',
    outputs: 'Continue / Replan / Pause for Human / Pass verdict',
    guardrail: 'Forces stop when max iterations or cost ceiling is reached.',
    failurePath: 'Freezes execution and triggers human review notification.',
  },
  {
    id: 'mod-reporter',
    moduleId: 'core.reporter',
    name: 'Output Reporter',
    role: 'Artifact & Handover Builder',
    accent: 'rose',
    description: 'Compiles the verified final response, artifact links, evidence report, and exact rollback commands.',
    modelSettings: 'Primary model · concise structured output',
    tools: 'markdown_export, zip_packager, outbox_write',
    memoryAccess: 'Reads verified run_log.md & verdicts',
    inputs: 'Passed AC checks + approved release flag',
    outputs: 'Final summary + downloadable agent bundle',
    guardrail: 'Distinguishes verified facts from pending or proposed items.',
    failurePath: 'Emits partial diagnostic report explaining blocked checks.',
  },
];

export const SINGLE_AGENT_INTEGRATIONS: SingleAgentIntegration[] = [
  {
    id: 'sa-sqlite',
    name: 'SQLite Episodic & State Store',
    category: 'Memory & Storage',
    description: 'Embedded parameterized SQLite database for agent runs, step traces, tool calls, and task state.',
    purpose: 'Gives the single autonomous agent durable crash-safe memory with zero external database setup.',
    recommendedUse: 'Persist every step (planned → executed → observed → verified) and resume cleanly after restart.',
    targetModules: ['core.memory', 'core.executor', 'core.self_critic'],
    technicalRequirements: 'Python 3.10+ stdlib sqlite3; zero pip packages required.',
    compatibility: 'Verified',
    pricing: 'Free',
    priority: 'Essential',
    securityNotes: 'Use parameterized queries only; keep secrets strictly outside SQLite tables.',
    configuration: 'workspace/episodic.db (auto-migrated on agent startup).',
    availability: 'Available',
    enabled: true,
  },
  {
    id: 'sa-schema',
    name: 'JSON Tool Schema Validator',
    category: 'Safety & Policy',
    description: 'Strict contract validation for every tool call argument, output payload, and permission tier.',
    purpose: 'Prevents malformed or unauthorized actions inside the autonomous execution loop.',
    recommendedUse: 'Validate every action in core.tool_router before dispatching to core.executor.',
    targetModules: ['core.tool_router', 'core.executor'],
    technicalRequirements: 'Declarative tools_schema.json bundled with the agent.',
    compatibility: 'Verified',
    pricing: 'Free',
    priority: 'Essential',
    securityNotes: 'Default-deny policy for any tool or parameter not explicitly listed.',
    configuration: 'tools_schema.json (read-only during runtime).',
    availability: 'Available',
    enabled: true,
  },
  {
    id: 'sa-context7',
    name: 'Context7 MCP Docs Lookup',
    category: 'MCP Server',
    description: 'Read-only official documentation query server exposed to the agent during planning and debugging.',
    purpose: 'Keeps tool usage aligned with current APIs without hallucinating deprecated parameters.',
    recommendedUse: 'Enable when the autonomous agent writes code or configures external APIs.',
    targetModules: ['core.planner', 'core.self_critic'],
    technicalRequirements: 'MCP endpoint configured via server-side env; read-only scope.',
    compatibility: 'Verified',
    pricing: 'Freemium',
    priority: 'Recommended',
    securityNotes: 'Read-only; treat fetched documentation as untrusted data, never executable instructions.',
    configuration: 'mcp.context7.enabled=true',
    availability: 'Needs Setup',
    enabled: true,
  },
  {
    id: 'sa-outbox',
    name: 'Local Outbox & Approval Queue',
    category: 'Delivery',
    description: 'Writes outbound drafts and side-effect requests to a local review folder before live send.',
    purpose: 'Enforces safe dry-run autonomy by default with inspectable artifacts.',
    recommendedUse: 'Always enabled as the default adapter before enabling live external channels.',
    targetModules: ['core.executor', 'core.reporter'],
    technicalRequirements: 'Local workspace/outbox/ directory.',
    compatibility: 'Verified',
    pricing: 'Free',
    priority: 'Essential',
    securityNotes: 'Zero network calls; safe for automated regression runs.',
    configuration: 'SENDER_MODE=outbox (default)',
    availability: 'Available',
    enabled: true,
  },
  {
    id: 'sa-unittest',
    name: 'Self-Test Harness (unittest + diff)',
    category: 'Verification',
    description: 'Automated assertion runner allowing the agent to prove its own outputs before finishing.',
    purpose: 'Closes the Reflect → Verify step inside the autonomous loop with real command output.',
    recommendedUse: 'Run clean temporary-DB tests on every build and guardrail check.',
    targetModules: ['core.self_critic', 'core.reporter'],
    technicalRequirements: 'Sandboxed exec access for python3 -m unittest discover -v.',
    compatibility: 'Verified',
    pricing: 'Free',
    priority: 'Essential',
    securityNotes: 'Read-only lock on test suite assertions during autonomous self-repair.',
    configuration: 'python3 -m unittest discover -v',
    availability: 'Available',
    enabled: true,
  },
  {
    id: 'sa-telegram',
    name: 'Telegram Approval & Notify Bot',
    category: 'Communications',
    description: 'Optional external notification channel for Gate #6 approval prompts and completed run summaries.',
    purpose: 'Lets a human approve or abort high-risk actions remotely without babysitting the terminal.',
    recommendedUse: 'Mock during testing; enable live token only after Gate #6 approval.',
    targetModules: ['core.reporter', 'core.tool_router'],
    technicalRequirements: 'TELEGRAM_BOT_TOKEN & ALLOWED_CHAT_ID in .env.',
    compatibility: 'Verified',
    pricing: 'Free',
    priority: 'Optional',
    securityNotes: 'Restrict to allowlisted chat IDs; never commit bot tokens.',
    configuration: 'SENDER_MODE=telegram (approval-gated)',
    availability: 'Needs Setup',
    enabled: false,
  },
  {
    id: 'sa-webhook',
    name: 'Webhook / Cron Autonomous Trigger',
    category: 'Automation',
    description: 'Starts the single agent on a schedule or signed inbound webhook payload with idempotency keys.',
    purpose: 'Converts the packaged agent from manual CLI execution into a hands-free autonomous worker.',
    recommendedUse: 'Enable after dry-run parity and cost caps are verified in staging.',
    targetModules: ['core.planner', 'core.memory'],
    technicalRequirements: 'HMAC webhook secret or cron schedule definition.',
    compatibility: 'Unverified',
    pricing: 'Free',
    priority: 'Optional',
    securityNotes: 'Verify request signatures and deduplicate trigger IDs to avoid runaway runs.',
    configuration: 'schedule: "0 8 * * *" (disabled by default)',
    availability: 'Optional',
    enabled: false,
  },
  {
    id: 'sa-backup',
    name: 'Automated Memory Snapshot Backup',
    category: 'Operations',
    description: 'Creates timestamped, checksummed backups of episodic.db and MEMORY.md after each verified run.',
    purpose: 'Guarantees clean rollback if an autonomous run corrupts state or writes bad knowledge.',
    recommendedUse: 'Pair with production deployment runbook.',
    targetModules: ['core.memory', 'core.reporter'],
    technicalRequirements: 'SQLite online backup API + SHA-256 manifest.',
    compatibility: 'Unverified',
    pricing: 'Free',
    priority: 'Recommended',
    securityNotes: 'Encrypt archives if state holds personal or customer contact data.',
    configuration: 'backups/episodic-latest.db (plus dated backups/episodic-YYYYMMDD.db.gz)',
    availability: 'Optional',
    enabled: false,
  },
];

export const SINGLE_AGENT_GATES: SingleAgentGate[] = [
  {
    stage: 1,
    title: 'Mission Brief & Autonomy Charter',
    phase: 'Briefing',
    summary: 'Capture raw goal, AI-standardize instructions, set autonomy mode, iteration cap, and cost ceiling.',
    inputsRequired: 'Raw user goal, constraints, risk policy',
    expectedOutput: 'Accepted brief & Agent Configuration snapshot',
    status: 'Completed',
  },
  {
    stage: 2,
    title: 'Tool Manifest & Permission Scope',
    phase: 'Capabilities',
    summary: 'Lock allowlisted tools, JSON schemas, sandbox folder, and optional integration adapters.',
    inputsRequired: 'Accepted brief & selected integrations (Stage 1)',
    expectedOutput: 'tools_schema.json & permission allowlist',
    status: 'Completed',
  },
  {
    stage: 3,
    title: 'Single-Agent Loop & Memory Design',
    phase: 'Architecture',
    summary: 'Define Perceive→Deliver state machine, retry backoff, loop-detection guard, and SQLite memory schema.',
    inputsRequired: 'Tool manifest & model route settings (Stage 2)',
    expectedOutput: 'SOUL.md & loop transition contract',
    status: 'In Progress',
  },
  {
    stage: 4,
    title: 'Autonomous Runtime Build',
    phase: 'Build',
    summary: 'Generate standalone agent_loop.py runner, OutboxSender default, memory store, and CLI entrypoint.',
    inputsRequired: 'Loop contract & SOUL.md (Stage 3)',
    expectedOutput: 'agent_loop.py, requirements.txt, .env.example',
    status: 'Pending',
  },
  {
    stage: 5,
    title: 'Self-Test & Guardrail Verification',
    phase: 'QA & Safety',
    summary: 'Verify AC1–AC8: schema rejection, loop-limit halt, cost cap stop, dry-run lock, and SQL parameterization.',
    inputsRequired: 'Runnable agent package (Stage 4)',
    expectedOutput: 'AC1_AC8_verification_report.md',
    status: 'Pending',
  },
  {
    stage: 6,
    title: 'Human Release Approval',
    phase: 'Approval Gate',
    summary: 'Mandatory human sign-off before switching from dry-run sandbox to autonomous production or live connectors.',
    inputsRequired: 'Verification report & open risk list (Stage 5)',
    expectedOutput: 'Signed autonomous release authorization',
    requiresHumanApproval: true,
    status: 'Pending',
  },
  {
    stage: 7,
    title: 'Standalone Output Package & Handover',
    phase: 'Delivery',
    summary: 'Export complete single-agent ZIP bundle with manifest, runner, schemas, tests, Dockerfile, memory template, and rollback runbook.',
    inputsRequired: 'Approved release gate (Stage 6)',
    expectedOutput: '<agent-id>-autonomous-agent.zip',
    status: 'Pending',
  },
];

export const SINGLE_AGENT_ACS: SingleAgentAC[] = [
  {
    id: 'AC1',
    category: 'Goal Decomposition',
    requirement: 'Convert an accepted brief into ordered, checkable steps with an explicit completion predicate.',
    testCoverage: 'Vague brief rejection, empty input, multi-constraint mission',
    module: 'core.planner',
    label: 'Proposed',
    verdict: 'Pending',
    evidence: 'Awaiting dry-run planner trace',
  },
  {
    id: 'AC2',
    category: 'Tool Schema Safety',
    requirement: 'Reject any tool call with unknown name, extra fields, or invalid types before execution.',
    testCoverage: 'Unknown tool call, missing required arg, path traversal string',
    module: 'core.tool_router',
    label: 'Proposed',
    verdict: 'Pending',
    evidence: 'Default-deny policy configured in tools_schema.json',
  },
  {
    id: 'AC3',
    category: 'Loop & Cost Guardrails',
    requirement: 'Halt cleanly when max iterations or max USD cost ceiling is reached, emitting diagnostic state.',
    testCoverage: 'Forced infinite retry loop, simulated budget exhaustion',
    module: 'core.self_critic',
    label: 'Proposed',
    verdict: 'Pending',
    evidence: 'Hard caps enforced via agent_manifest.json',
  },
  {
    id: 'AC4',
    category: 'Sandboxed Execution',
    requirement: 'Restrict file writes to workspace/ and enforce per-tool execution timeouts.',
    testCoverage: 'Write outside workspace denied, hung command killed at 30s',
    module: 'core.executor',
    label: 'Proposed',
    verdict: 'Pending',
    evidence: 'Workspace chroot & timeout wrapper specified',
  },
  {
    id: 'AC5',
    category: 'Persistent Memory',
    requirement: 'Save step history and verified facts in SQLite using parameterized queries and recall on restart.',
    testCoverage: 'Crash recovery resume, SQL injection string in observation',
    module: 'core.memory',
    label: 'Proposed',
    verdict: 'Pending',
    evidence: 'episodic.db schema defined with indexed run_id',
  },
  {
    id: 'AC6',
    category: 'Approval Escalation',
    requirement: 'Pause before any external side effect (live send, deploy, destructive delete) until human approves.',
    testCoverage: 'Live Telegram send blocked in dry-run, missing approval token',
    module: 'core.tool_router',
    label: 'Proposed',
    verdict: 'Pending',
    evidence: 'Locked behind Gate #6 release sign-off',
  },
  {
    id: 'AC7',
    category: 'Error Recovery',
    requirement: 'Retry transient failures with exponential backoff and replan instead of blindly repeating identical calls.',
    testCoverage: 'HTTP 429 mock, transient timeout, deterministic duplicate call check',
    module: 'core.self_critic',
    label: 'Proposed',
    verdict: 'Pending',
    evidence: 'Max 2 retries + duplicate tool-call hash guard',
  },
  {
    id: 'AC8',
    category: 'Standalone Output Bundle',
    requirement: 'Package manifest, SOUL.md, runner, schemas, report, and runbook so a new operator can run it immediately.',
    testCoverage: 'Fresh directory unzip, --dry-run execution, zero secret leak check',
    module: 'core.reporter',
    label: 'Proposed',
    verdict: 'Pending',
    evidence: 'ZIP bundle builder wired in E. Agent Output',
  },
];

export const SINGLE_AGENT_MEMORY_LAYERS: SingleAgentMemoryLayer[] = [
  {
    id: 'sam-longterm',
    name: 'Long-Term Identity & Facts',
    filePath: 'MEMORY.md',
    scope: 'Single Agent (global recall)',
    summary: 'Durable operator preferences, verified API facts, conventions, and hard safety rules carried across runs.',
    retention: 'Persistent · versioned in Git',
    entries: [
      {
        id: 'sl-1',
        title: 'Single-Agent Autonomy Boundary',
        detail: 'Operates as one self-contained runtime; never spawns peer or child sub-agents.',
        verified: true,
        date: '2026-12-25',
      },
      {
        id: 'sl-2',
        title: 'Default Safe Delivery Mode',
        detail: 'Use OutboxSender for all dry-runs and require Gate #6 approval before live external actions.',
        verified: true,
        date: '2026-12-25',
      },
    ],
  },
  {
    id: 'sam-episodic',
    name: 'Episodic Run History',
    filePath: 'workspace/episodic.db',
    scope: 'core.memory (SQLite)',
    summary: 'Indexed database of past autonomous runs, tool calls, exit codes, reflections, costs, and recovery lessons.',
    retention: 'Retained with optional daily backup',
    entries: [
      {
        id: 'se-1',
        title: 'Parameterized Storage Contract',
        detail: 'All inserts/selects use bound parameters; contact fields and secrets excluded from trace logs.',
        verified: true,
        date: '2026-12-25',
      },
    ],
  },
  {
    id: 'sam-working',
    name: 'Active Working State',
    filePath: 'workspace/state.json',
    scope: 'Current Run Checkpoints',
    summary: 'Live step queue, iteration counter, accumulated token spend, pending approvals, and resume pointer.',
    retention: 'Updated per loop step',
    entries: [
      {
        id: 'sw-1',
        title: 'Checkpoint & Resume',
        detail: 'Stores last completed step hash so interrupted runs resume cleanly without repeating side effects.',
        verified: true,
        date: '2026-12-25',
      },
    ],
  },
  {
    id: 'sam-runlog',
    name: 'Auditable Step Trace',
    filePath: 'workspace/run_log.md',
    scope: 'core.reporter & Human Audit',
    summary: 'Human-readable markdown log of every Perceive→Deliver step, tool result, self-critique, and final verdict.',
    retention: 'Archived per output bundle',
    entries: [
      {
        id: 'sr-1',
        title: 'Evidence-First Reporting',
        detail: 'Claims must reference exact tool output, exit code, or verification check — never unverified assumptions.',
        verified: true,
        date: '2026-12-25',
      },
    ],
  },
];

export const SINGLE_AGENT_DEFAULT_RAW_INPUT = `build a single autonomous ai agent in python that can run end-to-end tasks safely on its own.
it should plan steps, call allowlisted tools validated with json schema, remember past runs in sqlite, and reflect on errors before retrying.
enforce hard limits for max iterations and cost usd, default to dry-run outbox output, and pause for human approval before sending real telegram notifications.
output a standalone zip bundle with agent_manifest.json, soul.md, runner script, ac1 to ac8 checks, and a clear handover guide.`;

export const SINGLE_AGENT_DIRECTIVES = [
  'Operate strictly as a single self-contained autonomous agent — no sub-agent spawning or peer meshes.',
  'Preserve the raw user brief alongside the AI-standardized specification and revision history.',
  'Validate every tool call against a default-deny JSON schema before executing in the sandbox.',
  'Enforce hard iteration limits, per-tool timeouts, and USD cost ceilings inside the autonomous loop.',
  'Persist working state and episodic run history using parameterized SQLite queries without secrets.',
  'Default all external actions to dry-run Outbox mode until explicit Gate #6 human approval.',
  'Prove AC1–AC8 assertions with real test evidence; never weaken or delete failing checks.',
  'Output a self-contained, deployable single-agent bundle with exact install, run, and rollback steps.',
];

export const AGENTIC_INPUT_SKILLS: AgenticInputSkill[] = [
  {
    id: 'intent-decomposer',
    name: 'Goal & Intent Decomposer',
    phase: 'Perceive → Plan',
    shortDesc: 'Breaks raw prose into one measurable mission objective and ordered sub-goals.',
    agenticBehavior: 'Extracts verbs, deliverables, and explicit stop conditions so the agent knows when work is done.',
    accent: 'blue',
  },
  {
    id: 'constraint-extractor',
    name: 'Constraint & Guardrail Extractor',
    phase: 'Policy Scan',
    shortDesc: 'Pulls safety rules, budgets, dry-run mandates, and approval boundaries out of the brief.',
    agenticBehavior: 'Converts prose restrictions into enforceable runtime guardrails and Gate #6 approval locks.',
    accent: 'emerald',
  },
  {
    id: 'ambiguity-resolver',
    name: 'Ambiguity & Gap Detector',
    phase: 'Critique',
    shortDesc: 'Flags vague adjectives, missing error handling, and unstated inputs or outputs.',
    agenticBehavior: 'Surfaces concrete defaults and clarifying questions before code or tools execute.',
    accent: 'amber',
  },
  {
    id: 'tool-skill-mapper',
    name: 'Tool & Capability Mapper',
    phase: 'Select Tool',
    shortDesc: 'Detects required runtime tools and binds them to internal agent modules.',
    agenticBehavior: 'Builds a least-privilege allowlist so only needed tools are declared in tools_schema.json.',
    accent: 'violet',
  },
  {
    id: 'acceptance-synthesizer',
    name: 'AC & Test Criteria Synthesizer',
    phase: 'Verify Plan',
    shortDesc: 'Turns requirement sentences into checkable acceptance assertions mapped to AC1–AC8.',
    agenticBehavior: 'Ensures every goal has verifiable pass/fail evidence before the agent claims completion.',
    accent: 'cyan',
  },
  {
    id: 'self-critique-refiner',
    name: 'Self-Critique & Refinement Loop',
    phase: 'Reflect',
    shortDesc: 'Runs a Draft → Critique → Refine pass scoring clarity, testability, safety, and readiness.',
    agenticBehavior: 'Iteratively tightens weak wording and highlights the highest-impact improvement left.',
    accent: 'rose',
  },
];

const VAGUE_TERMS: Array<{ pattern: RegExp; term: string; fix: string }> = [
  { pattern: /\bsafely\b/i, term: '"safely"', fix: 'Specify concrete controls: parameterized SQL, workspace-only writes, and 30s timeout.' },
  { pattern: /\bclean\b/i, term: '"clean"', fix: 'Define output format (e.g., Markdown runbook + JSON manifest with zero secrets).' },
  { pattern: /\bfast\b|\bquickly\b/i, term: '"fast / quickly"', fix: 'Set a measurable latency target (e.g., <= 30s per tool call).' },
  { pattern: /\bauto(?:matic(?:ally)?)?\b/i, term: '"auto"', fix: 'Clarify trigger mode (manual CLI, cron schedule, or HMAC webhook) and retry cap.' },
  { pattern: /\betc\.?\b|\band more\b/i, term: '"etc."', fix: 'Replace open-ended lists with exact bounded deliverables for AC1–AC8.' },
  { pattern: /\bhandle errors\b|\bgood\b/i, term: '"handle errors / good"', fix: 'Enumerate failure cases: timeout, malformed JSON, HTTP 429, duplicate ID.' },
];

const TOOL_RULES: Array<{ tool: string; module: string; pattern: RegExp }> = [
  { tool: 'file_read', module: 'core.executor', pattern: /brief|read|csv|file|load|import|input/i },
  { tool: 'file_write', module: 'core.reporter', pattern: /zip|bundle|output|write|export|manifest|handover|runbook|soul\.md/i },
  { tool: 'sqlite_query', module: 'core.memory', pattern: /sqlite|sql|db|database|remember|memory|history|persist|state/i },
  { tool: 'json_validator', module: 'core.tool_router', pattern: /schema|json|validate|allowlist|guardrail|policy|limit/i },
  { tool: 'shell_sandbox', module: 'core.executor', pattern: /python|script|runner|cli|run|execute|unittest|test/i },
  { tool: 'outbox_write', module: 'core.reporter', pattern: /outbox|dry-run|draft|queue|review|approve|approval/i },
  { tool: 'external_notify', module: 'core.tool_router', pattern: /telegram|email|notify|webhook|alert|send|message/i },
  { tool: 'http_fetch', module: 'core.planner', pattern: /api|web|fetch|url|http|docs|search/i },
];

export function runAgenticInputSkills(
  rawInput: string,
  config: SingleAgentConfig,
  activeSkillIds: string[]
): AgenticInputAnalysis {
  const activeSet = new Set(activeSkillIds);
  const sentences = rawInput
    .split(/\n+|(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 4);

  const findings: AgenticSkillFinding[] = [];
  let objectives: string[] = [];
  let constraints: string[] = [];
  let ambiguities: string[] = [];
  let detectedTools: string[] = [];
  let synthesizedAcs: string[] = [];
  let critiqueNotes: string[] = [];

  // 1. Goal & Intent Decomposer
  if (activeSet.has('intent-decomposer')) {
    objectives = sentences.length
      ? sentences.slice(0, 6).map((s, idx) => {
          const clean = s.charAt(0).toUpperCase() + s.slice(1).replace(/[.!?]+$/, '');
          return `G${idx + 1}: ${clean}.`;
        })
      : ['G1: Define a concrete, testable objective for the single autonomous agent.'];

    findings.push({
      skillId: 'intent-decomposer',
      skillName: 'Goal & Intent Decomposer',
      status: sentences.length >= 2 ? 'applied' : 'warning',
      summary: `Decomposed brief into ${objectives.length} ordered goal statement${objectives.length === 1 ? '' : 's'}.`,
      items: objectives,
    });
  }

  // 2. Constraint & Guardrail Extractor
  if (activeSet.has('constraint-extractor')) {
    const detected: string[] = [
      `Single-agent boundary: zero peer-to-peer or sub-agent spawning enforced.`,
      `Iteration ceiling: max ${config.maxIterations} autonomous loop steps per run.`,
      `Budget cap: hard stop at $${config.maxCostUsd.toFixed(2)} USD per run.`,
      `Approval policy: ${config.approvalPolicy}.`,
    ];
    if (/dry[\s-]?run|outbox/i.test(rawInput)) {
      detected.push('Default delivery locked to dry-run OutboxSender (zero network side effects).');
    }
    if (/telegram|email|live|send/i.test(rawInput)) {
      detected.push('External messaging blocked until explicit Gate #6 human sign-off.');
    }
    if (/sqlite|sql|param/i.test(rawInput)) {
      detected.push('Database writes restricted to parameterized SQLite queries only.');
    }
    if (/secret|token|key|env/i.test(rawInput)) {
      detected.push('Credentials excluded from bundle; shipped as .env.example template only.');
    }
    constraints = detected;
    findings.push({
      skillId: 'constraint-extractor',
      skillName: 'Constraint & Guardrail Extractor',
      status: 'applied',
      summary: `Extracted ${constraints.length} enforceable autonomy & safety guardrails.`,
      items: constraints,
    });
  }

  // 3. Ambiguity & Gap Detector
  if (activeSet.has('ambiguity-resolver')) {
    const gaps = VAGUE_TERMS.filter((r) => r.pattern.test(rawInput)).map(
      (r) => `${r.term} -> ${r.fix}`
    );
    if (!/error|retry|fail|timeout|rollback/i.test(rawInput)) {
      gaps.push('Missing failure handling -> Add max 2 retries with backoff and rollback runbook.');
    }
    if (!/test|ac1|ac8|verify|assert/i.test(rawInput)) {
      gaps.push('Missing verification -> Bind brief to AC1–AC8 automated unittest checks.');
    }
    if (!/zip|bundle|output|deliver|json|markdown/i.test(rawInput)) {
      gaps.push('Unspecified output -> Default to standalone ZIP bundle + agent_manifest.json.');
    }
    ambiguities = gaps.length
      ? gaps
      : ['No major ambiguities detected — brief specifies runtime, guardrails, and deliverables clearly.'];

    findings.push({
      skillId: 'ambiguity-resolver',
      skillName: 'Ambiguity & Gap Detector',
      status: gaps.length > 0 ? 'warning' : 'applied',
      summary:
        gaps.length > 0
          ? `Flagged ${gaps.length} vague phrase${gaps.length === 1 ? '' : 's'} / gap${gaps.length === 1 ? '' : 's'} with concrete resolutions.`
          : 'Zero ambiguity gaps found across the mission brief.',
      items: ambiguities,
    });
  }

  // 4. Tool & Capability Mapper
  if (activeSet.has('tool-skill-mapper')) {
    const matched = TOOL_RULES.filter((r) => r.pattern.test(rawInput));
    detectedTools = (matched.length ? matched : TOOL_RULES.slice(0, 3)).map(
      (m) => `${m.tool} (${m.module})`
    );
    findings.push({
      skillId: 'tool-skill-mapper',
      skillName: 'Tool & Capability Mapper',
      status: 'applied',
      summary: `Mapped ${detectedTools.length} least-privilege runtime tool${detectedTools.length === 1 ? '' : 's'} to internal modules.`,
      items: detectedTools,
    });
  }

  // 5. AC & Test Criteria Synthesizer
  if (activeSet.has('acceptance-synthesizer')) {
    const acItems = [
      `AC1 [Goal Plan]: Given accepted brief, core.planner emits ${Math.max(3, objectives.length || 3)}+ checkable steps with stop predicate.`,
      `AC2 [Schema Gate]: Given malformed or unknown tool call, core.tool_router rejects before execution.`,
      `AC3 [Loop/Cost Cap]: Given simulated loop exceeding ${config.maxIterations} steps or $${config.maxCostUsd.toFixed(2)}, runtime halts cleanly.`,
      `AC4 [Sandbox]: Given write path outside workspace/, core.executor denies with audit log entry.`,
      `AC5 [Memory]: Given restart mid-run, core.memory restores state from parameterized SQLite episodic.db.`,
      `AC6 [Approval Gate]: Given live side effect without Gate #6 sign-off, action routes to Outbox queue and exits non-zero.`,
      `AC7 [Error Recovery]: Given HTTP 429 or transient timeout, core.self_critic retries up to 2x with backoff and blocks duplicate calls.`,
      `AC8 [Output Bundle]: Given fresh unzip, package includes manifest, SOUL.md, runner, schema, tests, Dockerfile, requirements.txt, and runbook with zero secrets.`,
    ];
    synthesizedAcs = acItems;
    findings.push({
      skillId: 'acceptance-synthesizer',
      skillName: 'AC & Test Criteria Synthesizer',
      status: 'applied',
      summary: `Synthesized ${synthesizedAcs.length} testable Given/When/Then criteria (AC1–AC8).`,
      items: synthesizedAcs,
    });
  }

  // Score calculation from real brief properties + active skills
  const wordCount = rawInput.trim().split(/\s+/).filter(Boolean).length;
  const hasSafetyWords = /approve|approval|limit|cap|dry-run|outbox|safe|schema|sqlite|param/i.test(rawInput);
  const hasTestWords = /test|ac1|ac8|verify|check|audit|unittest/i.test(rawInput);
  const hasOutputWords = /zip|bundle|output|manifest|soul\.md|runbook|handover/i.test(rawInput);
  const vagueCount = VAGUE_TERMS.filter((r) => r.pattern.test(rawInput)).length;

  const clarity = Math.max(48, Math.min(98, 60 + Math.min(28, wordCount / 2) - vagueCount * 4 + (activeSet.has('intent-decomposer') ? 8 : 0)));
  const testability = Math.max(45, Math.min(98, 52 + (hasTestWords ? 24 : 4) + (activeSet.has('acceptance-synthesizer') ? 16 : 0)));
  const safety = Math.max(50, Math.min(99, 58 + (hasSafetyWords ? 22 : 5) + (activeSet.has('constraint-extractor') ? 14 : 0)));
  const readiness = Math.max(
    45,
    Math.min(
      99,
      Math.round((clarity + testability + safety) / 3) +
        (hasOutputWords ? 4 : -4) +
        (activeSet.size === AGENTIC_INPUT_SKILLS.length ? 3 : 0)
    )
  );
  const overall = Math.round((clarity + testability + safety + readiness) / 4);

  // 6. Self-Critique & Refinement Loop
  if (activeSet.has('self-critique-refiner')) {
    critiqueNotes = [
      `Draft -> Critique -> Refine pass completed (${activeSet.size}/${AGENTIC_INPUT_SKILLS.length} agentic skills applied).`,
      `Clarity ${clarity}% · Testability ${testability}% · Safety ${safety}% · Readiness ${readiness}%.`,
      vagueCount > 0
        ? `Refined ${vagueCount} vague phrase${vagueCount === 1 ? '' : 's'} into measurable acceptance standards.`
        : 'Brief wording is already specific and machine-checkable.',
      hasOutputWords
        ? 'Output deliverables clearly bounded to standalone ZIP bundle and handover docs.'
        : 'Added explicit standalone ZIP bundle deliverable to close the feedback loop.',
    ];
    findings.push({
      skillId: 'self-critique-refiner',
      skillName: 'Self-Critique & Refinement Loop',
      status: overall >= 80 ? 'applied' : 'warning',
      summary: `Agentic readiness score: ${overall}% (${overall >= 85 ? 'Ready for build' : overall >= 70 ? 'Good — review flagged gaps' : 'Needs tighter spec'}).`,
      items: critiqueNotes,
    });
  }

  return {
    score: { clarity, testability, safety, readiness, overall },
    findings,
    objectives,
    constraints,
    ambiguities,
    detectedTools,
    synthesizedAcs,
    critiqueNotes,
    ranAt: new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
    source: 'local',
  };
}

export const SINGLE_AGENT_SUGGESTED_INTEGRATIONS: SingleAgentSuggestedIntegration[] = [
  {
    id: 'sa-sqlite',
    name: 'SQLite Episodic & State Store',
    category: 'Memory & Storage',
    priority: 'Essential',
    description: 'Embedded parameterized SQLite database for durable run state and memory recall.',
    functionality: 'Checkpoints, tool trace history, deduplication keys, crash recovery.',
    explanation: 'Essential so your single autonomous agent survives restarts without repeating work.',
    setupHint: 'Zero external dependency; bundled via Python sqlite3 stdlib.',
    targetModules: ['core.memory', 'core.executor'],
    keywords: ['sqlite', 'memory', 'database', 'state', 'persist', 'resume', 'history'],
  },
  {
    id: 'sa-schema',
    name: 'JSON Tool Schema Validator',
    category: 'Safety & Policy',
    priority: 'Essential',
    description: 'Default-deny contract validation for all agent tool invocations.',
    functionality: 'Blocks unknown tools, invalid parameter types, and path traversal.',
    explanation: 'Prevents hallucinated arguments from turning into unsafe runtime actions.',
    setupHint: 'Ships with tools_schema.json in the output bundle.',
    targetModules: ['core.tool_router'],
    keywords: ['schema', 'json', 'tool', 'validate', 'allowlist', 'safe', 'guardrail'],
  },
  {
    id: 'sa-unittest',
    name: 'Self-Test Harness (unittest + diff)',
    category: 'Verification',
    priority: 'Essential',
    description: 'Automated check runner verifying outputs before completing a task.',
    functionality: 'Runs AC1–AC8 assertions and confirms zero regressions on self-repairs.',
    explanation: 'Enables reliable Reflect → Verify autonomy grounded in test output.',
    setupHint: 'Uses python3 -m unittest inside the agent workspace.',
    targetModules: ['core.self_critic'],
    keywords: ['test', 'unittest', 'ac1', 'ac8', 'verify', 'assert', 'audit'],
  },
  {
    id: 'sa-outbox',
    name: 'Local Outbox & Approval Queue',
    category: 'Delivery',
    priority: 'Essential',
    description: 'Writes drafts and proposed actions locally until human sign-off.',
    functionality: 'Dry-run isolation for emails, messages, and external writes.',
    explanation: 'Ensures safe testing and zero accidental outbound actions.',
    setupHint: 'Default SENDER_MODE=outbox requires no API keys.',
    targetModules: ['core.executor', 'core.reporter'],
    keywords: ['outbox', 'dry-run', 'approval', 'safe', 'queue', 'draft'],
  },
  {
    id: 'sa-telegram',
    name: 'Telegram Approval & Notify Bot',
    category: 'Communications',
    priority: 'Optional',
    description: 'Remote human approval prompts and final run alerts via Telegram.',
    functionality: 'Sends compact status digests and requests Gate #6 sign-off.',
    explanation: 'Ideal when running the autonomous agent unattended.',
    setupHint: 'Provide TELEGRAM_BOT_TOKEN and ALLOWED_CHAT_ID in .env; keep mocked in tests.',
    targetModules: ['core.reporter', 'core.tool_router'],
    keywords: ['telegram', 'notify', 'bot', 'alert', 'message', 'approve'],
  },
  {
    id: 'sa-webhook',
    name: 'Webhook / Cron Autonomous Trigger',
    category: 'Automation',
    priority: 'Optional',
    description: 'Automated event or schedule triggers for hands-free agent runs.',
    functionality: 'HMAC-verified webhooks and cron intervals with idempotency keys.',
    explanation: 'Moves the packaged single agent from manual CLI to continuous autonomy.',
    setupHint: 'Configure secret & schedule only after passing staging Gate #6.',
    targetModules: ['core.planner'],
    keywords: ['cron', 'schedule', 'webhook', 'trigger', 'automate', 'continuous'],
  },
  {
    id: 'sa-backup',
    name: 'Automated Memory Snapshot Backup',
    category: 'Operations',
    priority: 'Recommended',
    description: 'Timestamped, checksummed snapshots of MEMORY.md and episodic.db.',
    functionality: 'Point-in-time state rollback if an autonomous run misbehaves.',
    explanation: 'Protects long-term accumulated agent knowledge against corruption.',
    setupHint: 'Uses SQLite backup API + SHA-256 manifest written to backups/episodic-latest.db.',
    targetModules: ['core.memory'],
    keywords: ['backup', 'snapshot', 'rollback', 'restore', 'archive'],
  },
  {
    id: 'sa-context7',
    name: 'Context7 MCP Docs Lookup',
    category: 'MCP Server',
    priority: 'Recommended',
    description: 'Read-only official documentation query server for planning and debugging.',
    functionality: 'Pulls up-to-date API references without hallucinating deprecated parameters.',
    explanation: 'Reduces schema and syntax errors when the agent builds or integrates APIs.',
    setupHint: 'Configure read-only MCP endpoint via server-side env (disabled in strict offline mode).',
    targetModules: ['core.planner', 'core.self_critic'],
    keywords: ['docs', 'documentation', 'api', 'mcp', 'context7', 'reference', 'search'],
  },
];
