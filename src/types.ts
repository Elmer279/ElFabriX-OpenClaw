export type NavSection =
  | 'dashboard'
  | 'elfabrix'
  | 'alstein'
  | 'internal-chat'
  | 'calendar'
  | 'notes'
  | 'mcp-notebooklm'
  | 'weather'
  | 'news'
  | 'telegram'
  | 'diagnostics'
  | 'efx-mod-i'
  | 'agents'
  | 'applications'
  | 'app-application'
  | 'webapp-application'
  | 'datasphere'
  | 'workflows'
  | 'tasks'
  | 'routing'
  | 'evaluations'
  | 'tools'
  | 'api'
  | 'logs'
  | 'settings'
  | 'provider-discovery'
  | 'arch-agent-core'
  | 'arch-agent-management'
  | 'arch-skills-tools'
  | 'arch-integrations'
  | 'arch-automation'
  | 'arch-channels'
  | 'arch-security'
  | 'arch-monitoring'
  | 'arch-storage'
  | 'arch-development'
  | `portfolio-${string}`
  | `webapp-${string}`
  | `app-project-${string}`;

export type AgentRole =
  | 'Orchestrator'
  | 'Engineering'
  | 'Research'
  | 'Operations'
  | 'Security'
  | 'Content';

export type AgentStatus = 'Active' | 'Idle' | 'Paused' | 'Degraded';

export type ModelProvider =
  | 'Automatic'
  | 'FreeLLMAPI'
  | 'Groq'
  | 'Cohere'
  | 'NVIDIA NIM'
  | 'Agnes'
  | 'BlazeAPI'
  | 'Gemini'
  | 'Mistral'
  | 'OpenRouter'
  | 'Ollama'
  | 'Google'
  | 'Anthropic'
  | 'OpenAI'
  | 'Meta'
  | 'DeepSeek';

export interface AgentSkill {
  id: string;
  name: string;
  openClawSkill: string;
  purpose: string;
}

export interface AgentMemoryEntry {
  id: string;
  title: string;
  detail: string;
  kind: 'decision' | 'lesson' | 'context' | 'verification';
  recordedAt: string;
}

export interface AgentBuiltInMemory {
  enabled: boolean;
  filePath: string;
  dailyLogPath: string;
  scope: 'Global' | 'Workspace' | 'Session';
  retention: string;
  entries: AgentMemoryEntry[];
}

export type OpenClawLoopStep =
  | 'Analyze'
  | 'Plan'
  | 'Execute'
  | 'Observe'
  | 'Evaluate'
  | 'Correct'
  | 'Validate'
  | 'Report';

export interface AgenticLoopConfig {
  enabled: boolean;
  steps: OpenClawLoopStep[];
  autonomyLevel: 'Approval-Gated' | 'Bounded-Autonomous' | 'Supervised';
  approvalGate: string;
  maxSelfCorrectRetries: number;
}

export interface AgentRecord {
  id: string;
  name: string;
  codename: string;
  role: AgentRole;
  status: AgentStatus;
  provider: ModelProvider;
  model: string;
  temperature: number;
  concurrency: number;
  tasksCompleted: number;
  successRate: number;
  avgLatencySec: number;
  monthlyTokensM: number;
  monthlyCostUsd: number;
  lastActive: string;
  owner: string;
  systemPrompt: string;
  tools: string[];
  memoryScope: 'Global' | 'Workspace' | 'Session';
  isAgentic?: boolean;
  primaryTask?: string;
  skills?: AgentSkill[];
  integrations?: string[];
  builtInMemory?: AgentBuiltInMemory;
  agenticLoop?: AgenticLoopConfig;
}

export type TaskStatus = 'Completed' | 'Running' | 'Queued' | 'Retrying' | 'Failed';
export type TaskPriority = 'High' | 'Normal' | 'Low';

export interface AgentTask {
  id: string;
  title: string;
  agentId: string;
  agentName: string;
  workflowName: string;
  status: TaskStatus;
  priority: TaskPriority;
  tokensUsed: number;
  durationSec: number;
  createdAt: string;
  summary: string;
}

export interface WorkflowStep {
  id: string;
  label: string;
  agentId: string;
  agentName: string;
  role: AgentRole;
  action: string;
  status: 'Completed' | 'Running' | 'Pending';
}

export interface WorkflowPipeline {
  id: string;
  name: string;
  category: 'Engineering' | 'Research' | 'Operations' | 'Security' | 'Discovery' | 'Mobile';
  description: string;
  schedule: string;
  lastRun: string;
  avgDurationMin: number;
  passRate: number;
  runsCount: number;
  steps: WorkflowStep[];
  isRunning?: boolean;
}

export interface ScheduledRun {
  id: string;
  day: string;
  month: string;
  title: string;
  detail: string;
  category: 'Training' | 'Pipeline' | 'Audit' | 'Sync';
  workflowId: string;
}

export interface ActivityEvent {
  id: string;
  title: string;
  detail: string;
  time: string;
  kind: 'deploy' | 'complete' | 'route' | 'schedule' | 'alert';
  actor: string;
}

export interface ModelRoute {
  id: string;
  workload: string;
  primaryProvider: ModelProvider;
  primaryModel: string;
  fallbackModel: string;
  maxLatencyMs: number;
  costPer1MTokens: number;
  trafficShare: number;
  autoFallback: boolean;
}

export interface EvaluationMetric {
  id: string;
  suite: string;
  agentName: string;
  role: AgentRole;
  baseline: number;
  current: number;
  casesPassed: number;
  totalCases: number;
  lastEvaluated: string;
}

export interface ToolPermission {
  id: string;
  name: string;
  category: string;
  description: string;
  endpoint: string;
  enabledRoles: Record<AgentRole, boolean>;
  dailyCalls: number;
}

export interface DispatchNotice {
  id: string;
  text: string;
  tag: 'New' | 'Info' | 'Update';
  targetSection: NavSection;
}

export interface AppSettings {
  workspaceName: string;
  operatorName: string;
  operatorRole: string;
  operatorPhoto?: string;
  operatorAddress?: string;
  operatorCellphone?: string;
  operatorEmail?: string;
  operatorDateOfBirth?: string;
  operatorPosition?: string;
  operatorEmployer?: string;
  operatorEmployerAddress?: string;
  operatorDepEdEmployeeNumber?: string;
  operatorTinNo?: string;
  operatorSssNo?: string;
  operatorGsisNo?: string;
  operatorUmidNo?: string;
  operatorPhilHealthNo?: string;
  operatorPagIbigNo?: string;
  defaultProvider: ModelProvider;
  monthlyBudgetUsd: number;
  maxGlobalConcurrency: number;
  autoRetryFailed: boolean;
  emailAlerts: boolean;
  auditRetentionDays: number;
  providerDiscoveryEnabled: boolean;
  providerDiscoveryAutoRefresh: boolean;
  providerDiscoveryIntervalMinutes: number;
  providerDiscoveryApprovalRequired: boolean;
}

export interface OperatorProfileSyncConfig {
  title: string;
  tabName: string;
  spreadsheetUrl: string;
  supabaseTable: string;
  sheetSynced?: boolean;
  lastSheetSyncedAt?: string;
  lastSheetSyncMessage?: string;
  autoSyncSheet?: boolean;
  supabaseSynced?: boolean;
  lastSupabaseSyncedAt?: string;
  lastSupabaseMessage?: string;
  warnings?: string[];
  missingTableSql?: string;
}

export interface AppNotification {
  id: string;
  title: string;
  body: string;
  time: string;
  read: boolean;
  section: NavSection;
}

export type ApplicationStatus = 'Active' | 'Staging' | 'Planning' | 'Paused';

export interface OpenClawComplianceRun {
  ranAt: string;
  model: string;
  loopSteps: Array<{
    step:
      | 'Analyze'
      | 'Plan'
      | 'Execute'
      | 'Observe'
      | 'Evaluate'
      | 'Correct'
      | 'Validate'
      | 'Report';
    owner: string;
    output: string;
    status: 'Completed' | 'Verified';
  }>;
  specialistAssignments: Array<{
    agentId: string;
    name: string;
    deliverable: string;
  }>;
  complianceChecks: Array<{
    rule: string;
    passed: boolean;
    note: string;
  }>;
  memoryEntry: string;
  rollbackPlan: string;
}

export interface ProjectApplication {
  id: string;
  name: string;
  code: string;
  owner: string;
  status: ApplicationStatus;
  summary: string;
  assignedAgentIds: string[];
  workflowId: string;
  workflowName: string;
  completionPct: number;
  tasksCompleted: number;
  totalTasks: number;
  budgetUsd: number;
  spentUsd: number;
  dueDate: string;
  lastRun: string;
  apiEndpoint: string;
  suggestedBy?: string;
  suggestionKind?: 'unique' | 'hybrid';
  combinedFrom?: string[];
  sourceUrls?: Array<{ title: string; url: string }>;
  applicationType?: 'single' | 'multi' | 'mobile' | 'webapp';
  deployedToPortfolio?: boolean;
  deployedToWebApps?: boolean;
  deployedToAppProjects?: boolean;
  openClawIntegrations?: string[];
  openClawSpecialists?: string[];
  gate8Approved?: boolean;
  gate8ApprovedAt?: string;
  lastAgenticRun?: OpenClawComplianceRun;
  githubRepoFullName?: string;
  githubRepoUrl?: string;
  githubBranch?: string;
  githubPrivate?: boolean;
  githubAutoSave?: boolean;
  githubLastSavedAt?: string;
  hostingerUsername?: string;
  hostingerDomain?: string;
  hostingerDirectory?: string;
  hostingerLastDeployedAt?: string;
  hostingerStatus?: 'Deployed' | 'Failed';
}

export type ApiIntegrationAuthScheme = 'bearer' | 'x-api-key' | 'query-key' | 'none';
export type ApiIntegrationHealthStatus = 'working' | 'missing-secret' | 'error' | 'unchecked';

export interface ApiIntegrationRemoteSync {
  target: string;
  synced: boolean;
  lastSyncedAt?: string;
  message?: string;
}

export interface ApiIntegrationRecord {
  id: string;
  name: string;
  category: string;
  endpointUrl: string;
  envVarName: string;
  authScheme: ApiIntegrationAuthScheme;
  assignedAgentIds: string[];
  autoCheck: boolean;
  secretConfigured?: boolean;
  lastStatus: ApiIntegrationHealthStatus;
  lastHttpStatus?: number;
  lastLatencyMs?: number;
  lastCheckedAt?: string;
  lastMessage?: string;
  remoteStorage?: ApiIntegrationRemoteSync;
}

export interface FreeLlmDiscoveryRecord {
  id: string;
  name: string;
  provider: string;
  models: string[];
  freeTierSummary: string;
  rateLimitSummary: string;
  endpointUrl: string;
  docsUrl: string;
  signupUrl: string;
  authScheme: ApiIntegrationAuthScheme;
  envVarName: string;
  scrapedTitle?: string;
  scrapedDescription?: string;
  pageReachable?: boolean;
  pageHttpStatus?: number;
  sourceUrls: Array<{ title: string; url: string }>;
  discoveredAt: string;
  registeredIntegrationId?: string;
  registrationStatus?: 'registered' | 'pending';
}

export interface FreeLlmResolvedModel {
  provider: string;
  model: string;
  keyName: string;
  source: 'api-integrations' | 'server-env' | 'web-scraper';
  serperEnabled: boolean;
}

export interface FreeLlmSheetRowPlan {
  sheetRow: number;
  no: number;
  key: string;
  value: string;
  description?: string;
}

export interface FreeLlmSheetSyncResult {
  attempted: boolean;
  written: boolean;
  mode: 'sheets-api' | 'apps-script' | 'manual-required' | 'up-to-date';
  spreadsheetTitle: string;
  tabName: string;
  skippedExistingCount: number;
  appendedCount: number;
  targetStartRow?: number;
  plannedRows: FreeLlmSheetRowPlan[];
  message: string;
  appsScriptSnippet?: string;
}

export interface FreeLlmAgenticStep {
  id: string;
  label: string;
  status: 'completed' | 'skipped' | 'needs-setup';
  detail: string;
}

export interface DiscoveredApiKeyRow {
  id: number;
  name_of_apikey: string;
  api_key_value_masked: string;
  description?: string;
  hasValue: boolean;
  updatedAt?: string;
}

export interface DiscoveredApisSheetConfig {
  title: string;
  tabName: string;
  spreadsheetUrl: string;
  sheetSynced?: boolean;
  lastSheetSyncedAt?: string;
  lastSheetSyncMessage?: string;
  autoSyncSheet?: boolean;
}

export interface FreeLlmScanResult {
  scannedAt?: string;
  query?: string;
  discoveries: FreeLlmDiscoveryRecord[];
  sources: Array<{ title: string; url: string }>;
  autoRegisteredCount?: number;
  agent?: {
    id: string;
    name: string;
    codename: string;
    role: string;
  };
  resolvedModel?: FreeLlmResolvedModel;
  sheetSync?: FreeLlmSheetSyncResult;
  agenticSteps?: FreeLlmAgenticStep[];
  writeWebhookConfigured?: boolean;
  writeWebhookUrl?: string;
  discoveredApiRows?: DiscoveredApiKeyRow[];
  discoveredApisSheetConfig?: DiscoveredApisSheetConfig;
}

export type PersonalAccountStatus = 'Connected' | 'Not Connected';

export interface PersonalAccountRecord {
  id: string;
  rowNo?: number;
  name: string;
  url: string;
  username?: string;
  hasPassword?: boolean;
  accountType: string;
  platform?: string;
  platformName?: string;
  status: PersonalAccountStatus;
  createdAt: string;
}

export interface AccountsSheetConfig {
  title: string;
  tabName: string;
  spreadsheetUrl: string;
  sheetSynced?: boolean;
  lastSheetSyncedAt?: string;
  lastSheetSyncMessage?: string;
  autoSyncSheet?: boolean;
}

export interface EnvKeyValueRow {
  no: number;
  key: string;
  hasValue: boolean;
  valueMasked: string;
  updatedAt?: string;
  supabaseSynced?: boolean;
  connected?: boolean;
  lastSyncMessage?: string;
  assignedAgentIds?: string[];
}

export interface EnvSheetConfig {
  title: string;
  tabName: string;
  spreadsheetUrl: string;
  sheetSynced?: boolean;
  lastSheetSyncedAt?: string;
  lastSheetSyncMessage?: string;
  autoSyncSheet?: boolean;
  lastSupabaseSyncedAt?: string;
  lastSupabaseMessage?: string;
  supabaseSynced?: boolean;
  writeWebhookUrl?: string;
}

