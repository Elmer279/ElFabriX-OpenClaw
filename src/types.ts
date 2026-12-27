export type NavSection =
  | 'dashboard'
  | 'elfabrix'
  | 'efx-mod-a'
  | 'efx-mod-b'
  | 'efx-mod-c'
  | 'efx-mod-d'
  | 'efx-mod-e'
  | 'efx-mod-f'
  | 'efx-mod-g'
  | 'efx-mod-h'
  | 'efx-mod-i'
  | 'efx-mod-j'
  | 'efx-mod-k'
  | 'efx-mod-l'
  | 'efx-mod-m'
  | 'efx-mod-n'
  | 'efx-mod-o'
  | 'efx-password-vault'
  | 'efx-music-playlist'
  | 'agents'
  | 'applications'
  | 'agent-application'
  | 'app-application'
  | 'workflows'
  | 'tasks'
  | 'routing'
  | 'evaluations'
  | 'tools'
  | 'api'
  | 'logs'
  | 'settings'
  | 'provider-discovery'
  | 'workspace'
  | 'arch-agent-core'
  | 'arch-agent-management'
  | 'arch-skills-tools'
  | 'arch-integrations'
  | 'arch-automation'
  | 'arch-channels'
  | 'arch-security'
  | 'arch-monitoring'
  | 'arch-storage'
  | 'arch-development';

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
  | 'Gemini'
  | 'Mistral'
  | 'OpenRouter'
  | 'Ollama'
  | 'Google'
  | 'Anthropic'
  | 'OpenAI'
  | 'Meta'
  | 'DeepSeek';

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

export interface AppNotification {
  id: string;
  title: string;
  body: string;
  time: string;
  read: boolean;
  section: NavSection;
}

export type ApplicationStatus = 'Active' | 'Staging' | 'Planning' | 'Paused';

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
  applicationType?: 'single' | 'multi' | 'mobile';
}
