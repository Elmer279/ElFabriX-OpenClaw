import React, { useEffect, useState } from 'react';
import {
  Bot,
  Brain,
  Check,
  CheckCircle2,
  Cpu,
  KeyRound,
  Pause,
  Pencil,
  Play,
  Plug,
  Plus,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type {
  AgentMemoryEntry,
  AgentRecord,
  AgentRole,
  AgentTask,
  EnvKeyValueRow,
  ModelProvider,
  TaskPriority,
  WorkflowPipeline,
} from '../types';
import {
  evaluateAgentOpenClawReadiness,
  getDefaultIntegrationsForRole,
  getDefaultSkillsForRole,
  OPENCLAW_LOOP_STEPS,
} from '../data/openClawAgentProfiles';

const ROLES: AgentRole[] = [
  'Orchestrator',
  'Engineering',
  'Research',
  'Operations',
  'Security',
  'Content',
];

const PROVIDERS: Partial<Record<ModelProvider, string[]>> = {
  Automatic: ['Auto (API Integrations)'],
  Google: ['gemini-helium', 'Gemini 2.5 Pro', 'Gemini 2.5 Flash'],
  Groq: ['llama-3.3-70b-versatile', 'llama-3.1-8b-instant'],
  Cohere: ['command-a-03-2025', 'command-r-plus-08-2024'],
  'NVIDIA NIM': ['meta/llama-3.3-70b-instruct'],
  Agnes: ['Agnes Chat'],
  BlazeAPI: ['Blaze Default'],
  FreeLLMAPI: ['Auto Free Tier'],
  Anthropic: ['Claude 3.7 Sonnet', 'Claude 3.5 Haiku'],
  OpenAI: ['GPT-4.1', 'GPT-4.1 Mini'],
  Meta: ['Llama 3.3 70B'],
  DeepSeek: ['DeepSeek R1'],
};

const AVAILABLE_TOOLS = [
  'GitHub Repos',
  'Terminal Sandbox',
  'Test Runner',
  'Code Search',
  'Web Browser',
  'SQL Read-Only',
  'Doc Store',
  'Metrics API',
  'Runbook Index',
  'Secret Scanner',
  'Slack Notify',
  'Vector KB',
  'Workflow Bus',
  'Task Queue',
  'Web Search & URL Scraper',
  'EAS / Fastlane Store Submit',
  'Play & App Store Compliance',
];

export function DeployAgentModal({
  open,
  existingAgents = [],
  onClose,
  onDeploy,
}: {
  open: boolean;
  existingAgents?: AgentRecord[];
  onClose: () => void;
  onDeploy: (agent: Omit<AgentRecord, 'id' | 'tasksCompleted' | 'successRate' | 'avgLatencySec' | 'monthlyTokensM' | 'monthlyCostUsd' | 'lastActive'>) => void;
}) {
  const [name, setName] = useState('');
  const [nameError, setNameError] = useState<string | null>(null);
  const [role, setRole] = useState<AgentRole>('Engineering');
  const [provider, setProvider] = useState<ModelProvider>('Google');
  const [model, setModel] = useState(PROVIDERS.Google?.[0] ?? 'Gemini 2.5 Flash');
  const [owner, setOwner] = useState('Platform Core');
  const [concurrency, setConcurrency] = useState(6);
  const [temperature, setTemperature] = useState(0.2);
  const [memoryScope, setMemoryScope] = useState<'Global' | 'Workspace' | 'Session'>('Workspace');
  const [tools, setTools] = useState<string[]>(['Vector KB', 'Task Queue']);
  const [systemPrompt, setSystemPrompt] = useState(
    'Execute delegated tasks cleanly, validate outputs against schemas, and report concise findings.'
  );
  const [primaryTask, setPrimaryTask] = useState(
    'Execute delegated domain tasks through the 8-step OpenClaw loop, record verified lessons in built-in memory, and report outcomes.'
  );
  const [integrationsInput, setIntegrationsInput] = useState(
    'Gemini API, GitHub REST API, Vector KB (MEMORY.md), Task Queue Engine'
  );

  if (!open) return null;

  const toggleTool = (tool: string) => {
    setTools((prev) =>
      prev.includes(tool) ? prev.filter((t) => t !== tool) : [...prev, tool]
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    if (existingAgents.some((a) => a.name.trim().toLowerCase() === trimmed.toLowerCase())) {
      setNameError(`"${trimmed}" is already used. Every agent name must be unique.`);
      return;
    }
    setNameError(null);
    const codename = `claw-${role.slice(0, 3).toLowerCase()}-${String(Math.floor(10 + Math.random() * 89))}`;
    const parsedIntegrations = integrationsInput
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    onDeploy({
      name: trimmed,
      codename,
      role,
      status: 'Active',
      provider,
      model,
      temperature,
      concurrency,
      owner: owner.trim() || 'Platform Core',
      systemPrompt: systemPrompt.trim(),
      tools,
      memoryScope,
      isAgentic: true,
      primaryTask: primaryTask.trim() || systemPrompt.trim(),
      skills: getDefaultSkillsForRole(role),
      integrations:
        parsedIntegrations.length > 0
          ? parsedIntegrations
          : getDefaultIntegrationsForRole(role, tools),
      builtInMemory: {
        enabled: true,
        filePath: `memory/${codename}.md`,
        dailyLogPath: `memory/${new Date().toISOString().slice(0, 10)}.md`,
        scope: memoryScope,
        retention: 'Persistent workspace memory & daily execution logs',
        entries: [
          {
            id: `mem-${codename}-init`,
            title: 'OpenClaw agent provisioned',
            detail: `Initialized ${role} agent with built-in memory and 8-step loop.`,
            kind: 'context',
            recordedAt: new Date().toISOString().slice(0, 10),
          },
        ],
      },
      agenticLoop: {
        enabled: true,
        steps: [...OPENCLAW_LOOP_STEPS],
        autonomyLevel: 'Bounded-Autonomous',
        approvalGate: 'Explicit operator approval required for external side effects or production mutations.',
        maxSelfCorrectRetries: 2,
      },
    });
    setName('');
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-xs">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="deploy-agent-title"
        className="w-full max-w-xl rounded-2xl bg-[#0b1836] border border-sky-400/30 shadow-2xl overflow-hidden"
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/[0.08]">
          <div className="flex items-center gap-2.5">
            <Bot className="w-5 h-5 text-sky-300" />
            <h2 id="deploy-agent-title" className="text-base font-semibold text-white">
              Deploy New Agent
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4 max-h-[80vh] overflow-y-auto">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Agent Name</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (nameError) setNameError(null);
                }}
                placeholder="e.g. Orion"
                className="w-full px-3 py-2 rounded-lg bg-[#07122a] border border-white/15 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
              />
              {nameError && (
                <p className="text-[11px] text-rose-300 mt-1">{nameError}</p>
              )}
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Role</label>
              <select
                value={role}
                onChange={(e) => setRole(e.target.value as AgentRole)}
                className="w-full px-3 py-2 rounded-lg bg-[#07122a] border border-white/15 text-sm text-white focus:outline-none focus:border-sky-400"
              >
                {ROLES.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Provider</label>
              <select
                value={provider}
                onChange={(e) => {
                  const next = e.target.value as ModelProvider;
                  setProvider(next);
                  setModel(PROVIDERS[next]?.[0] ?? '');
                }}
                className="w-full px-3 py-2 rounded-lg bg-[#07122a] border border-white/15 text-sm text-white focus:outline-none focus:border-sky-400"
              >
                {(Object.keys(PROVIDERS) as ModelProvider[]).map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Model</label>
              <select
                value={model}
                onChange={(e) => setModel(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[#07122a] border border-white/15 text-sm text-white focus:outline-none focus:border-sky-400"
              >
                {(PROVIDERS[provider] ?? []).map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Owner Team</label>
              <input
                type="text"
                value={owner}
                onChange={(e) => setOwner(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[#07122a] border border-white/15 text-sm text-white focus:outline-none focus:border-sky-400"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Concurrency</label>
              <input
                type="number"
                min={1}
                max={32}
                value={concurrency}
                onChange={(e) => setConcurrency(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-lg bg-[#07122a] border border-white/15 text-sm text-white tabular-nums focus:outline-none focus:border-sky-400"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Memory Scope</label>
              <select
                value={memoryScope}
                onChange={(e) =>
                  setMemoryScope(e.target.value as 'Global' | 'Workspace' | 'Session')
                }
                className="w-full px-3 py-2 rounded-lg bg-[#07122a] border border-white/15 text-sm text-white focus:outline-none focus:border-sky-400"
              >
                <option value="Global">Global</option>
                <option value="Workspace">Workspace</option>
                <option value="Session">Session</option>
              </select>
            </div>
          </div>

          <div>
            <label className="flex items-center justify-between text-xs font-medium text-slate-300 mb-1">
              <span>Temperature</span>
              <span className="font-mono tabular-nums text-sky-300">{temperature.toFixed(2)}</span>
            </label>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={temperature}
              onChange={(e) => setTemperature(Number(e.target.value))}
              className="w-full accent-sky-500"
            />
          </div>

          <div>
            <p className="text-xs font-medium text-slate-300 mb-2">Allowed Tools</p>
            <div className="flex flex-wrap gap-2">
              {AVAILABLE_TOOLS.map((tool) => {
                const selected = tools.includes(tool);
                return (
                  <button
                    key={tool}
                    type="button"
                    onClick={() => toggleTool(tool)}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                      selected
                        ? 'bg-sky-500/20 border-sky-400/50 text-sky-200'
                        : 'bg-[#07122a] border-white/10 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {tool}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">
              Specific Primary Task
            </label>
            <input
              type="text"
              required
              value={primaryTask}
              onChange={(e) => setPrimaryTask(e.target.value)}
              placeholder="Concrete agentic responsibility..."
              className="w-full px-3 py-2 rounded-lg bg-[#07122a] border border-white/15 text-xs text-slate-100 focus:outline-none focus:border-sky-400"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">
              Usable Integrations (comma-separated)
            </label>
            <input
              type="text"
              value={integrationsInput}
              onChange={(e) => setIntegrationsInput(e.target.value)}
              placeholder="Gemini API, GitHub REST API, Supabase, Telegram Bot API"
              className="w-full px-3 py-2 rounded-lg bg-[#07122a] border border-white/15 text-xs text-slate-100 focus:outline-none focus:border-sky-400"
            />
            <p className="text-[10.5px] text-slate-400 mt-1">
              Auto-provisioned with 8-step OpenClaw loop, built-in memory file, and role-matched OpenClaw skills.
            </p>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">
              System Instructions
            </label>
            <textarea
              rows={3}
              value={systemPrompt}
              onChange={(e) => setSystemPrompt(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-[#07122a] border border-white/15 text-xs text-slate-100 leading-relaxed focus:outline-none focus:border-sky-400"
            />
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-white/[0.08]">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg text-xs font-medium text-slate-300 hover:text-white hover:bg-white/10"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg text-xs font-semibold bg-gradient-to-r from-blue-600 to-sky-500 text-white hover:brightness-110 transition"
            >
              Deploy Agent
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function QueueTaskModal({
  open,
  agents,
  workflows,
  onClose,
  onAddTask,
}: {
  open: boolean;
  agents: AgentRecord[];
  workflows: WorkflowPipeline[];
  onClose: () => void;
  onAddTask: (task: Pick<AgentTask, 'title' | 'agentId' | 'agentName' | 'workflowName' | 'priority' | 'summary'>) => void;
}) {
  const [title, setTitle] = useState('');
  const [agentId, setAgentId] = useState(agents[0]?.id ?? '');
  const [workflowName, setWorkflowName] = useState(workflows[0]?.name ?? 'Ad-hoc Run');
  const [priority, setPriority] = useState<TaskPriority>('Normal');
  const [summary, setSummary] = useState('');

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const target = agents.find((a) => a.id === agentId) ?? agents[0];
    if (!target) return;
    onAddTask({
      title: title.trim(),
      agentId: target.id,
      agentName: target.name,
      workflowName,
      priority,
      summary: summary.trim() || 'Queued manually from OpenClaw control plane.',
    });
    setTitle('');
    setSummary('');
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-xs">
      <div
        role="dialog"
        aria-modal="true"
        className="w-full max-w-md rounded-2xl bg-[#0b1836] border border-violet-400/30 shadow-2xl overflow-hidden"
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/[0.08]">
          <h2 className="text-base font-semibold text-white">Queue Agent Task</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">Task Title</label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Audit billing webhook retry handler"
              className="w-full px-3 py-2 rounded-lg bg-[#07122a] border border-white/15 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-violet-400"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Assign Agent</label>
              <select
                value={agentId}
                onChange={(e) => setAgentId(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[#07122a] border border-white/15 text-sm text-white focus:outline-none focus:border-violet-400"
              >
                {agents.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} ({a.role})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Priority</label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as TaskPriority)}
                className="w-full px-3 py-2 rounded-lg bg-[#07122a] border border-white/15 text-sm text-white focus:outline-none focus:border-violet-400"
              >
                <option value="High">High</option>
                <option value="Normal">Normal</option>
                <option value="Low">Low</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">Workflow</label>
            <select
              value={workflowName}
              onChange={(e) => setWorkflowName(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-[#07122a] border border-white/15 text-sm text-white focus:outline-none focus:border-violet-400"
            >
              {workflows.map((wf) => (
                <option key={wf.id} value={wf.name}>
                  {wf.name}
                </option>
              ))}
              <option value="Ad-hoc Run">Ad-hoc Run</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">Context Note</label>
            <textarea
              rows={2}
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              placeholder="Optional acceptance criteria or source link..."
              className="w-full px-3 py-2 rounded-lg bg-[#07122a] border border-white/15 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-violet-400"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-white/[0.08]">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg text-xs font-medium text-slate-300 hover:text-white hover:bg-white/10"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg text-xs font-semibold bg-gradient-to-r from-violet-600 to-indigo-500 text-white hover:brightness-110"
            >
              Queue Task
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function TriggerWorkflowModal({
  open,
  workflows,
  onClose,
  onTrigger,
}: {
  open: boolean;
  workflows: WorkflowPipeline[];
  onClose: () => void;
  onTrigger: (workflowId: string) => void;
}) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-xs">
      <div
        role="dialog"
        aria-modal="true"
        className="w-full max-w-lg rounded-2xl bg-[#0b1836] border border-emerald-400/30 shadow-2xl overflow-hidden"
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/[0.08]">
          <h2 className="text-base font-semibold text-white">Trigger Workflow Pipeline</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-2.5 max-h-[70vh] overflow-y-auto">
          {workflows.map((wf) => (
            <div
              key={wf.id}
              className="flex items-center justify-between gap-4 p-4 rounded-xl bg-[#08132d] border border-white/10 hover:border-emerald-400/40 transition-colors"
            >
              <div className="min-w-0">
                <p className="text-sm font-semibold text-white">{wf.name}</p>
                <p className="text-xs text-slate-400 mt-0.5 truncate">
                  {wf.category} · {wf.steps.length} agents · {wf.passRate}% pass rate
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  onTrigger(wf.id);
                  onClose();
                }}
                className="px-3.5 py-2 rounded-lg text-xs font-semibold bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 hover:bg-emerald-500/30 whitespace-nowrap shrink-0 flex items-center gap-1.5"
              >
                <Play className="w-3.5 h-3.5" />
                Run Now
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function AgentInspectorDrawer({
  agent,
  allAgents = [],
  workflows = [],
  tasks = [],
  envRows = [],
  onClose,
  onToggleStatus,
  onRunTest,
  onUpdateAgent,
  onAddMemoryEntry,
  onOpenApiIntegrations,
  onDelete,
}: {
  agent: AgentRecord | null;
  allAgents?: AgentRecord[];
  workflows?: WorkflowPipeline[];
  tasks?: AgentTask[];
  envRows?: EnvKeyValueRow[];
  onClose: () => void;
  onToggleStatus: (id: string) => void;
  onRunTest: (id: string) => void;
  onUpdateAgent?: (id: string, patch: Partial<AgentRecord>) => void;
  onAddMemoryEntry?: (
    id: string,
    entry: { title: string; detail: string; kind: AgentMemoryEntry['kind'] }
  ) => void;
  onOpenApiIntegrations?: () => void;
  onDelete: (id: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [draftName, setDraftName] = useState('');
  const [nameError, setNameError] = useState<string | null>(null);
  const [draftRole, setDraftRole] = useState<AgentRole>('Orchestrator');
  const [draftStatus, setDraftStatus] = useState<AgentRecord['status']>('Active');
  const [draftProvider, setDraftProvider] = useState<ModelProvider>('Google');
  const [draftModel, setDraftModel] = useState('');
  const [draftOwner, setDraftOwner] = useState('');
  const [draftConcurrency, setDraftConcurrency] = useState(4);
  const [draftTemperature, setDraftTemperature] = useState(0.2);
  const [draftMemoryScope, setDraftMemoryScope] = useState<AgentRecord['memoryScope']>('Workspace');
  const [draftPrompt, setDraftPrompt] = useState('');
  const [draftPrimaryTask, setDraftPrimaryTask] = useState('');
  const [draftMemoryPath, setDraftMemoryPath] = useState('');
  const [draftIntegrationsText, setDraftIntegrationsText] = useState('');
  const [addingMemory, setAddingMemory] = useState(false);
  const [memTitle, setMemTitle] = useState('');
  const [memDetail, setMemDetail] = useState('');
  const [memKind, setMemKind] = useState<AgentMemoryEntry['kind']>('lesson');

  useEffect(() => {
    setEditing(false);
    setAddingMemory(false);
    setMemTitle('');
    setMemDetail('');
    setNameError(null);
    if (!agent) return;
    setDraftName(agent.name);
    setDraftRole(agent.role);
    setDraftStatus(agent.status);
    setDraftProvider(agent.provider);
    setDraftModel(agent.model);
    setDraftOwner(agent.owner);
    setDraftConcurrency(agent.concurrency);
    setDraftTemperature(agent.temperature);
    setDraftMemoryScope(agent.memoryScope);
    setDraftPrompt(agent.systemPrompt);
    setDraftPrimaryTask(agent.primaryTask ?? agent.systemPrompt);
    setDraftMemoryPath(agent.builtInMemory?.filePath ?? `memory/${agent.codename}.md`);
    setDraftIntegrationsText((agent.integrations ?? []).join(', '));
  }, [agent]);

  if (!agent) return null;

  const linkedWorkflows = workflows.filter((wf) =>
    wf.steps.some((step) => step.agentId === agent.id)
  );
  const linkedTasks = tasks.filter((t) => t.agentId === agent.id);
  const linkedEnvKeys = envRows
    .filter((row) => row.key.trim().length > 0 && (row.assignedAgentIds ?? []).includes(agent.id))
    .sort((a, b) => a.no - b.no);
  const readiness = evaluateAgentOpenClawReadiness(
    agent,
    linkedTasks.length,
    linkedWorkflows.length,
    linkedEnvKeys.length
  );

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!onUpdateAgent) return;
    const nextName = draftName.trim() || agent.name;
    const duplicate = allAgents.some(
      (a) => a.id !== agent.id && a.name.trim().toLowerCase() === nextName.toLowerCase()
    );
    if (duplicate) {
      setNameError(`"${nextName}" is already used. Every agent name must be unique.`);
      return;
    }
    setNameError(null);
    const parsedIntegrations = draftIntegrationsText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    onUpdateAgent(agent.id, {
      name: nextName,
      role: draftRole,
      status: draftStatus,
      provider: draftProvider,
      model: draftModel.trim() || agent.model,
      owner: draftOwner.trim() || agent.owner,
      concurrency: Math.max(1, Math.min(64, Math.round(draftConcurrency))),
      temperature: Math.max(0, Math.min(1, draftTemperature)),
      memoryScope: draftMemoryScope,
      systemPrompt: draftPrompt.trim() || agent.systemPrompt,
      primaryTask: draftPrimaryTask.trim() || agent.primaryTask,
      integrations: parsedIntegrations.length > 0 ? parsedIntegrations : agent.integrations,
      builtInMemory: agent.builtInMemory
        ? {
            ...agent.builtInMemory,
            filePath: draftMemoryPath.trim() || agent.builtInMemory.filePath,
            scope: draftMemoryScope,
          }
        : undefined,
    });
    setEditing(false);
  };

  const handleSaveMemoryNote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!onAddMemoryEntry || !memTitle.trim() || !memDetail.trim()) return;
    onAddMemoryEntry(agent.id, {
      title: memTitle.trim(),
      detail: memDetail.trim(),
      kind: memKind,
    });
    setMemTitle('');
    setMemDetail('');
    setAddingMemory(false);
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/60 backdrop-blur-xs">
      <div className="flex-1" onClick={onClose} aria-hidden="true" />
      <aside className="w-full max-w-md bg-[#0a1632] border-l border-sky-400/25 h-full flex flex-col shadow-2xl">
        <div className="flex items-start justify-between px-6 py-5 border-b border-white/[0.08]">
          <div>
            <p className="text-[11px] font-mono text-sky-300">{agent.codename}</p>
            <h2 className="text-xl font-bold text-white mt-0.5">{agent.name}</h2>
            <p className="text-xs text-slate-400 mt-0.5">
              {agent.role} · {agent.provider} · {agent.model}
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            {onUpdateAgent && (
              <button
                type="button"
                onClick={() => setEditing((v) => !v)}
                aria-label={editing ? 'Cancel editing' : 'Edit agent'}
                className={`p-2 rounded-lg text-xs inline-flex items-center gap-1 transition-colors ${
                  editing
                    ? 'bg-sky-500/20 text-sky-200 border border-sky-400/40'
                    : 'text-slate-400 hover:text-white hover:bg-white/10'
                }`}
              >
                <Pencil className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close inspector"
              className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/10"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
          {editing ? (
            <form onSubmit={handleSaveEdit} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-slate-300 mb-1">Name</label>
                  <input
                    type="text"
                    required
                    value={draftName}
                    onChange={(e) => {
                      setDraftName(e.target.value);
                      if (nameError) setNameError(null);
                    }}
                    className="w-full px-3 py-1.5 rounded-lg bg-[#07122a] border border-white/15 text-xs text-white focus:outline-none focus:border-sky-400"
                  />
                  {nameError && (
                    <p className="text-[10.5px] text-rose-300 mt-1">{nameError}</p>
                  )}
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-300 mb-1">Role</label>
                  <select
                    value={draftRole}
                    onChange={(e) => setDraftRole(e.target.value as AgentRole)}
                    className="w-full px-3 py-1.5 rounded-lg bg-[#07122a] border border-white/15 text-xs text-white focus:outline-none focus:border-sky-400"
                  >
                    {ROLES.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-300 mb-1">Status</label>
                  <select
                    value={draftStatus}
                    onChange={(e) => setDraftStatus(e.target.value as AgentRecord['status'])}
                    className="w-full px-3 py-1.5 rounded-lg bg-[#07122a] border border-white/15 text-xs text-white focus:outline-none focus:border-sky-400"
                  >
                    <option value="Active">Active</option>
                    <option value="Idle">Idle</option>
                    <option value="Paused">Paused</option>
                    <option value="Degraded">Degraded</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-300 mb-1">Owner</label>
                  <input
                    type="text"
                    value={draftOwner}
                    onChange={(e) => setDraftOwner(e.target.value)}
                    className="w-full px-3 py-1.5 rounded-lg bg-[#07122a] border border-white/15 text-xs text-white focus:outline-none focus:border-sky-400"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-300 mb-1">Provider</label>
                  <select
                    value={draftProvider}
                    onChange={(e) => {
                      const next = e.target.value as ModelProvider;
                      setDraftProvider(next);
                      const options = PROVIDERS[next];
                      if (options?.length) setDraftModel(options[0]);
                    }}
                    className="w-full px-3 py-1.5 rounded-lg bg-[#07122a] border border-white/15 text-xs text-white focus:outline-none focus:border-sky-400"
                  >
                    {(Object.keys(PROVIDERS) as ModelProvider[]).map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-300 mb-1">Model</label>
                  <input
                    type="text"
                    value={draftModel}
                    onChange={(e) => setDraftModel(e.target.value)}
                    className="w-full px-3 py-1.5 rounded-lg bg-[#07122a] border border-white/15 text-xs text-white focus:outline-none focus:border-sky-400"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-300 mb-1">Concurrency</label>
                  <input
                    type="number"
                    min={1}
                    max={64}
                    value={draftConcurrency}
                    onChange={(e) => setDraftConcurrency(Number(e.target.value))}
                    className="w-full px-3 py-1.5 rounded-lg bg-[#07122a] border border-white/15 text-xs text-white tabular-nums focus:outline-none focus:border-sky-400"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-300 mb-1">Memory Scope</label>
                  <select
                    value={draftMemoryScope}
                    onChange={(e) => setDraftMemoryScope(e.target.value as AgentRecord['memoryScope'])}
                    className="w-full px-3 py-1.5 rounded-lg bg-[#07122a] border border-white/15 text-xs text-white focus:outline-none focus:border-sky-400"
                  >
                    <option value="Global">Global</option>
                    <option value="Workspace">Workspace</option>
                    <option value="Session">Session</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="flex items-center justify-between text-[11px] font-medium text-slate-300 mb-1">
                  <span>Temperature</span>
                  <span className="font-mono text-sky-300 tabular-nums">{draftTemperature.toFixed(2)}</span>
                </label>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={draftTemperature}
                  onChange={(e) => setDraftTemperature(Number(e.target.value))}
                  className="w-full accent-sky-500"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-300 mb-1">Specific Primary Task</label>
                <input
                  type="text"
                  value={draftPrimaryTask}
                  onChange={(e) => setDraftPrimaryTask(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-lg bg-[#07122a] border border-white/15 text-xs text-white focus:outline-none focus:border-sky-400"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-300 mb-1">Built-In Memory Path</label>
                <input
                  type="text"
                  value={draftMemoryPath}
                  onChange={(e) => setDraftMemoryPath(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-lg bg-[#07122a] border border-white/15 text-xs font-mono text-sky-200 focus:outline-none focus:border-sky-400"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-300 mb-1">Integrations (comma-separated)</label>
                <input
                  type="text"
                  value={draftIntegrationsText}
                  onChange={(e) => setDraftIntegrationsText(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-lg bg-[#07122a] border border-white/15 text-xs text-white focus:outline-none focus:border-sky-400"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-300 mb-1">System Instructions</label>
                <textarea
                  rows={4}
                  value={draftPrompt}
                  onChange={(e) => setDraftPrompt(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-[#07122a] border border-white/15 text-xs text-white focus:outline-none focus:border-sky-400 resize-y"
                />
              </div>
              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setEditing(false)}
                  className="px-3 py-1.5 rounded-lg text-xs text-slate-300 hover:text-white"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-gradient-to-r from-blue-600 to-sky-500 text-white hover:brightness-110"
                >
                  <Check className="w-3.5 h-3.5" />
                  Save Changes
                </button>
              </div>
            </form>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-3">
                <div className="p-3.5 rounded-xl bg-[#07122a] border border-white/[0.08]">
                  <p className="text-[11px] text-slate-400">Success Rate</p>
                  <p className="text-xl font-bold text-white tabular-nums mt-0.5">
                    {agent.successRate}%
                  </p>
                </div>
                <div className="p-3.5 rounded-xl bg-[#07122a] border border-white/[0.08]">
                  <p className="text-[11px] text-slate-400">Tasks Completed</p>
                  <p className="text-xl font-bold text-white tabular-nums mt-0.5">
                    {agent.tasksCompleted.toLocaleString()}
                  </p>
                </div>
                <div className="p-3.5 rounded-xl bg-[#07122a] border border-white/[0.08]">
                  <p className="text-[11px] text-slate-400">Avg Latency</p>
                  <p className="text-xl font-bold text-white tabular-nums mt-0.5">
                    {agent.avgLatencySec}s
                  </p>
                </div>
                <div className="p-3.5 rounded-xl bg-[#07122a] border border-white/[0.08]">
                  <p className="text-[11px] text-slate-400">Concurrency</p>
                  <p className="text-xl font-bold text-white tabular-nums mt-0.5">
                    {agent.concurrency}
                  </p>
                </div>
              </div>

              <div className="space-y-2">
                <p className="text-xs font-semibold text-slate-300">Configuration</p>
                <div className="divide-y divide-white/[0.06] rounded-xl bg-[#07122a] border border-white/[0.08] px-4 text-xs">
                  <div className="py-2.5 flex justify-between">
                    <span className="text-slate-400">Status</span>
                    <span className="font-semibold text-white">{agent.status}</span>
                  </div>
                  <div className="py-2.5 flex justify-between">
                    <span className="text-slate-400">Owner</span>
                    <span className="text-slate-100">{agent.owner}</span>
                  </div>
                  <div className="py-2.5 flex justify-between">
                    <span className="text-slate-400">Memory Scope</span>
                    <span className="text-slate-100">{agent.memoryScope}</span>
                  </div>
                  <div className="py-2.5 flex justify-between">
                    <span className="text-slate-400">Last Active</span>
                    <span className="text-slate-100">{agent.lastActive}</span>
                  </div>
                  <div className="py-2.5 flex justify-between">
                    <span className="text-slate-400">Temperature</span>
                    <span className="font-mono tabular-nums text-slate-100">{agent.temperature}</span>
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-slate-300 inline-flex items-center gap-1.5">
                    <Cpu className="w-3.5 h-3.5 text-emerald-300" />
                    OpenClaw Agentic Readiness
                  </p>
                  <span
                    className={`text-[11px] font-semibold tabular-nums ${
                      readiness.ready ? 'text-emerald-300' : 'text-amber-300'
                    }`}
                  >
                    {readiness.score}/{readiness.total} Verified
                  </span>
                </div>
                <div className="rounded-xl bg-[#07122a] border border-white/[0.08] p-3.5 space-y-2.5">
                  <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                    {[
                      { label: 'Agentic Loop (8-step)', ok: readiness.agentic },
                      { label: 'Built-In Memory', ok: readiness.builtInMemory },
                      { label: 'OpenClaw Skills', ok: readiness.skills },
                      { label: 'Specific Task', ok: readiness.specificTask },
                      { label: 'Usable Integrations', ok: readiness.integrations },
                    ].map((item) => (
                      <div key={item.label} className="flex items-center gap-1.5">
                        <CheckCircle2
                          className={`w-3.5 h-3.5 shrink-0 ${
                            item.ok ? 'text-emerald-400' : 'text-amber-400'
                          }`}
                        />
                        <span className={item.ok ? 'text-slate-200' : 'text-amber-200'}>
                          {item.label}
                        </span>
                      </div>
                    ))}
                  </div>
                  {agent.agenticLoop && (
                    <div className="pt-2 border-t border-white/[0.06] space-y-1">
                      <p className="text-[10.5px] font-mono text-sky-300 leading-relaxed">
                        {agent.agenticLoop.steps.join(' → ')}
                      </p>
                      <p className="text-[10.5px] text-slate-400">
                        Autonomy: <span className="text-slate-200">{agent.agenticLoop.autonomyLevel}</span> · {agent.agenticLoop.approvalGate}
                      </p>
                    </div>
                  )}
                </div>
              </div>

              <div className="space-y-2">
                <p className="text-xs font-semibold text-slate-300">Specific Primary Task</p>
                <p className="text-xs text-slate-200 leading-relaxed p-3.5 rounded-xl bg-[#07122a] border border-sky-400/20">
                  {agent.primaryTask ?? agent.systemPrompt}
                </p>
              </div>

              <div className="space-y-2">
                <p className="text-xs font-semibold text-slate-300 inline-flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-violet-300" />
                  OpenClaw Skills ({agent.skills?.length ?? 0})
                </p>
                <div className="space-y-1.5">
                  {(agent.skills ?? []).map((skill) => (
                    <div
                      key={skill.id}
                      className="px-3 py-2 rounded-lg bg-[#07122a] border border-white/[0.08] text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium text-slate-100">{skill.name}</span>
                        <span className="font-mono text-[10px] text-violet-300 shrink-0">
                          {skill.openClawSkill}
                        </span>
                      </div>
                      {skill.purpose && (
                        <p className="text-[11px] text-slate-400 mt-0.5 leading-snug">
                          {skill.purpose}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-slate-300 inline-flex items-center gap-1.5">
                    <Brain className="w-3.5 h-3.5 text-cyan-300" />
                    Built-In Memory ({agent.builtInMemory?.entries?.length ?? 0})
                  </p>
                  {onAddMemoryEntry && (
                    <button
                      type="button"
                      onClick={() => setAddingMemory((v) => !v)}
                      className="text-[11px] text-sky-300 hover:text-sky-200 inline-flex items-center gap-1"
                    >
                      <Plus className="w-3 h-3" />
                      {addingMemory ? 'Cancel' : 'Add Note'}
                    </button>
                  )}
                </div>
                <div className="rounded-xl bg-[#07122a] border border-white/[0.08] p-3 space-y-2 text-xs">
                  <div className="flex items-center justify-between gap-2 text-[10.5px]">
                    <span className="font-mono text-cyan-300 truncate">
                      {agent.builtInMemory?.filePath ?? `memory/${agent.codename}.md`}
                    </span>
                    <span className="text-slate-400 shrink-0">{agent.memoryScope}</span>
                  </div>
                  <p className="text-[10.5px] text-slate-400">
                    {agent.builtInMemory?.retention ?? 'Persistent workspace memory & daily logs'}
                  </p>
                  {addingMemory && (
                    <form onSubmit={handleSaveMemoryNote} className="pt-2 border-t border-white/[0.08] space-y-2">
                      <input
                        type="text"
                        required
                        value={memTitle}
                        onChange={(e) => setMemTitle(e.target.value)}
                        placeholder="Memory title (e.g. Rate limit fallback)"
                        className="w-full px-2.5 py-1.5 rounded-lg bg-[#0a1632] border border-white/15 text-[11px] text-white focus:outline-none focus:border-sky-400"
                      />
                      <textarea
                        rows={2}
                        required
                        value={memDetail}
                        onChange={(e) => setMemDetail(e.target.value)}
                        placeholder="Decision, lesson, or context to remember..."
                        className="w-full px-2.5 py-1.5 rounded-lg bg-[#0a1632] border border-white/15 text-[11px] text-white focus:outline-none focus:border-sky-400"
                      />
                      <div className="flex items-center justify-between gap-2">
                        <select
                          value={memKind}
                          onChange={(e) => setMemKind(e.target.value as AgentMemoryEntry['kind'])}
                          className="px-2 py-1 rounded bg-[#0a1632] border border-white/15 text-[11px] text-slate-200 focus:outline-none focus:border-sky-400"
                        >
                          <option value="lesson">Lesson</option>
                          <option value="decision">Decision</option>
                          <option value="context">Context</option>
                          <option value="verification">Verification</option>
                        </select>
                        <button
                          type="submit"
                          className="px-3 py-1 rounded-md bg-sky-500/25 border border-sky-400/40 text-[11px] font-medium text-sky-100 hover:bg-sky-500/35"
                        >
                          Save Memory
                        </button>
                      </div>
                    </form>
                  )}
                  <div className="pt-1 space-y-1.5 max-h-40 overflow-y-auto">
                    {(agent.builtInMemory?.entries ?? []).map((entry) => (
                      <div
                        key={entry.id}
                        className="px-2.5 py-2 rounded-lg bg-white/[0.03] border border-white/[0.06]"
                      >
                        <div className="flex items-center justify-between gap-2 text-[10.5px]">
                          <span className="font-semibold text-slate-100 truncate">{entry.title}</span>
                          <span className="font-mono text-slate-400 shrink-0">{entry.kind}</span>
                        </div>
                        <p className="text-[11px] text-slate-400 mt-0.5 leading-snug">
                          {entry.detail}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <p className="text-xs font-semibold text-slate-300 inline-flex items-center gap-1.5">
                  <Plug className="w-3.5 h-3.5 text-sky-300" />
                  Usable Integrations ({agent.integrations?.length ?? 0})
                </p>
                <p className="text-xs text-slate-200 leading-relaxed p-3 rounded-xl bg-[#07122a] border border-white/[0.08]">
                  {(agent.integrations ?? []).length > 0
                    ? agent.integrations!.join(' · ')
                    : 'No integrations assigned yet.'}
                </p>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-slate-300 inline-flex items-center gap-1.5">
                    <KeyRound className="w-3.5 h-3.5 text-amber-300" />
                    Assigned API Keys ({linkedEnvKeys.length})
                  </p>
                  {onOpenApiIntegrations && (
                    <button
                      type="button"
                      onClick={() => {
                        onOpenApiIntegrations();
                        onClose();
                      }}
                      className="text-[11px] text-sky-300 hover:text-sky-200 hover:underline"
                    >
                      Manage Keys
                    </button>
                  )}
                </div>
                {linkedEnvKeys.length > 0 ? (
                  <div className="space-y-1.5">
                    {linkedEnvKeys.map((row) => (
                      <div
                        key={row.no}
                        className="px-3 py-2 rounded-lg bg-[#07122a] border border-white/[0.08] text-xs flex items-center justify-between gap-2"
                      >
                        <span className="font-mono text-amber-200 truncate">
                          #{row.no} {row.key}
                        </span>
                        <span className="flex items-center gap-1.5 shrink-0 text-[10px] font-semibold">
                          <span className={row.hasValue ? 'text-emerald-300' : 'text-amber-200'}>
                            {row.hasValue ? 'Configured' : 'Unset'}
                          </span>
                          {row.connected && (
                            <span className="text-sky-300">· Connected</span>
                          )}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-slate-400">No API keys assigned to this agent yet.</p>
                )}
              </div>

              <div className="space-y-2">
                <p className="text-xs font-semibold text-slate-300">
                  Synced Workflows ({linkedWorkflows.length})
                </p>
                {linkedWorkflows.length > 0 ? (
                  <div className="space-y-1.5">
                    {linkedWorkflows.map((wf) => (
                      <div
                        key={wf.id}
                        className="px-3 py-2 rounded-lg bg-[#07122a] border border-white/[0.08] text-xs flex items-center justify-between gap-2"
                      >
                        <span className="text-slate-100 truncate">{wf.name}</span>
                        <span className="text-[11px] text-sky-300 shrink-0">{wf.category}</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-slate-400">Not assigned to a workflow pipeline yet.</p>
                )}
              </div>

              <div className="space-y-2">
                <p className="text-xs font-semibold text-slate-300">
                  Linked Tasks ({linkedTasks.length})
                </p>
                {linkedTasks.length > 0 ? (
                  <div className="space-y-1.5">
                    {linkedTasks.map((t) => (
                      <div
                        key={t.id}
                        className="px-3 py-2 rounded-lg bg-[#07122a] border border-white/[0.08] text-xs"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-slate-100 truncate">{t.title}</span>
                          <span className="text-[11px] text-slate-300 shrink-0">{t.status}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-slate-400">No active or queued tasks assigned.</p>
                )}
              </div>

              <div className="space-y-2">
                <p className="text-xs font-semibold text-slate-300">Authorized Tools</p>
                <p className="text-xs text-slate-200 leading-relaxed">
                  {agent.tools.length > 0 ? agent.tools.join(' · ') : 'No external tools assigned.'}
                </p>
              </div>

              <div className="space-y-2">
                <p className="text-xs font-semibold text-slate-300">System Instructions</p>
                <p className="text-xs text-slate-300 leading-relaxed p-3.5 rounded-xl bg-[#07122a] border border-white/[0.08]">
                  {agent.systemPrompt}
                </p>
              </div>
            </>
          )}
        </div>

        <div className="p-5 border-t border-white/[0.08] flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => {
              onDelete(agent.id);
              onClose();
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium text-rose-300 hover:bg-rose-500/15 transition-colors"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Remove
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onToggleStatus(agent.id)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold border border-white/15 text-slate-100 hover:bg-white/10"
            >
              {agent.status === 'Paused' ? (
                <>
                  <Play className="w-3.5 h-3.5" /> Resume
                </>
              ) : (
                <>
                  <Pause className="w-3.5 h-3.5" /> Pause
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => onRunTest(agent.id)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-gradient-to-r from-blue-600 to-sky-500 text-white hover:brightness-110"
            >
              <Play className="w-3.5 h-3.5" /> Run Test
            </button>
          </div>
        </div>
      </aside>
    </div>
  );
}
