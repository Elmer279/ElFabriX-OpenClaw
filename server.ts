import express, { type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { execFile } from 'child_process';
import { promisify } from 'util';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI } from '@google/genai';
import {
  INITIAL_ACTIVITY,
  INITIAL_AGENTS,
  INITIAL_APPLICATIONS,
  INITIAL_EVALS,
  INITIAL_NOTIFICATIONS,
  INITIAL_ROUTES,
  INITIAL_SCHEDULED_RUNS,
  INITIAL_SETTINGS,
  INITIAL_TASKS,
  INITIAL_TOOLS,
  INITIAL_WORKFLOWS,
} from './src/data/seedData';
import type {
  ActivityEvent,
  AgentRecord,
  AgentRole,
  AgentTask,
  AppNotification,
  ApplicationStatus,
  AppSettings,
  ModelRoute,
  ProjectApplication,
  TaskStatus,
  ToolPermission,
  WorkflowPipeline,
} from './src/types';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATA_DIR = path.resolve(__dirname, 'data');
const DATA_FILE = path.resolve(DATA_DIR, 'elfabrix-openclaw-state.json');
const REGISTRY_FILE = path.resolve(DATA_DIR, 'llm-provider-registry.json');
const execFileAsync = promisify(execFile);

function getGeminiClient(apiKey: string): GoogleGenAI {
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

interface ServerState {
  settings: AppSettings;
  agents: AgentRecord[];
  applications: ProjectApplication[];
  tasks: AgentTask[];
  workflows: WorkflowPipeline[];
  activity: ActivityEvent[];
  routes: ModelRoute[];
  tools: ToolPermission[];
  notifications: AppNotification[];
}

function createInitialState(): ServerState {
  return {
    settings: { ...INITIAL_SETTINGS },
    agents: structuredClone(INITIAL_AGENTS),
    applications: structuredClone(INITIAL_APPLICATIONS),
    tasks: structuredClone(INITIAL_TASKS),
    workflows: structuredClone(INITIAL_WORKFLOWS),
    activity: structuredClone(INITIAL_ACTIVITY),
    routes: structuredClone(INITIAL_ROUTES),
    tools: structuredClone(INITIAL_TOOLS),
    notifications: structuredClone(INITIAL_NOTIFICATIONS),
  };
}

function loadState(): ServerState {
  try {
    if (fs.existsSync(DATA_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(DATA_FILE, 'utf-8')) as Partial<ServerState>;
      const fallback = createInitialState();
      const loadedSettings = { ...fallback.settings, ...parsed.settings };
      if (
        loadedSettings.workspaceName === 'OpenClaw' ||
        loadedSettings.workspaceName === 'ElFabriX - OpenClaw'
      ) {
        loadedSettings.workspaceName = 'ElFabriX AI Automation & Development';
      }
      if (!['Automatic', 'FreeLLMAPI', 'Groq', 'Gemini', 'Mistral', 'OpenRouter', 'Ollama'].includes(loadedSettings.defaultProvider)) loadedSettings.defaultProvider = 'Automatic';
      loadedSettings.providerDiscoveryEnabled ??= true;
      loadedSettings.providerDiscoveryAutoRefresh ??= true;
      loadedSettings.providerDiscoveryIntervalMinutes ??= 60;
      loadedSettings.providerDiscoveryApprovalRequired ??= true;
      return {
        settings: loadedSettings,
        agents: Array.isArray(parsed.agents) ? parsed.agents : fallback.agents,
        applications: Array.isArray(parsed.applications)
          ? parsed.applications
          : fallback.applications,
        tasks: Array.isArray(parsed.tasks) ? parsed.tasks : fallback.tasks,
        workflows: Array.isArray(parsed.workflows) ? parsed.workflows : fallback.workflows,
        activity: Array.isArray(parsed.activity) ? parsed.activity : fallback.activity,
        routes: Array.isArray(parsed.routes) ? parsed.routes : fallback.routes,
        tools: Array.isArray(parsed.tools) ? parsed.tools : fallback.tools,
        notifications: Array.isArray(parsed.notifications)
          ? parsed.notifications
          : fallback.notifications,
      };
    }
  } catch (err) {
    console.warn('Could not read persisted state file, using seed data:', err);
  }
  return createInitialState();
}

let state: ServerState = loadState();

function persistState(): void {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(DATA_FILE, JSON.stringify(state, null, 2), 'utf-8');
  } catch (err) {
    console.warn('Failed to persist state file:', err);
  }
}

function nowTimeLabel(): string {
  return new Intl.DateTimeFormat('en-US', {
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date());
}

function logActivity(
  title: string,
  detail: string,
  kind: ActivityEvent['kind'],
  actor = state.settings.operatorName
): ActivityEvent {
  const entry: ActivityEvent = {
    id: `act-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    title,
    detail,
    time: nowTimeLabel(),
    kind,
    actor,
  };
  state.activity = [entry, ...state.activity].slice(0, 60);
  return entry;
}

const VALID_ROLES = new Set<AgentRole>([
  'Orchestrator',
  'Engineering',
  'Research',
  'Operations',
  'Security',
  'Content',
]);

const VALID_TASK_STATUSES = new Set<TaskStatus>([
  'Completed',
  'Running',
  'Queued',
  'Retrying',
  'Failed',
]);

const VALID_AGENT_STATUSES = new Set<AgentRecord['status']>([
  'Active',
  'Idle',
  'Paused',
  'Degraded',
]);

const VALID_APP_STATUSES = new Set<ApplicationStatus>([
  'Active',
  'Staging',
  'Planning',
  'Paused',
]);

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  // Health & API index
  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      status: 'ok',
      service: 'ElFabriX AI Automation & Development API',
      timestamp: new Date().toISOString(),
      counts: {
        agents: state.agents.length,
        tasks: state.tasks.length,
        workflows: state.workflows.length,
      },
    });
  });

  // AI-Powered Agentic Integration Advisor for Tab A (User Input)
  app.post('/api/input/suggest-integrations', async (req: Request, res: Response) => {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      res.status(503).json({
        error: 'Gemini API key is not configured on the server. Please check Settings > Secrets to attach a key.',
      });
      return;
    }

    const body = req.body as { userInput?: unknown; enhancedInput?: unknown };
    const userInput = typeof body.userInput === 'string' ? body.userInput.trim() : '';
    const enhancedInput = typeof body.enhancedInput === 'string' ? body.enhancedInput.trim() : '';

    if (!userInput || userInput.length > 8000) {
      res.status(400).json({ error: 'Please provide between 1 and 8,000 characters of project input.' });
      return;
    }

    const systemInstruction = `You are a Principal Systems Architect, Senior AI Product Strategist, and OpenClaw Integration Specialist operating at the highest level of engineering and product mastery.

Your mission: analyze the user's raw project brief (and optional standardized instructions) and identify 6 to 7 high-value integration elements that will meaningfully enhance the final output product—spanning areas like Intake & Channels, Security & Privacy, Storage & Resilience, Messaging & Approvals, UX & Human Gate, AI & Automation, and Analytics & Reporting.

Strict rules:
1. Write EVERY "question" field in warm, consultative, question-style text speaking directly to the user (e.g., "Would you like to add...?", "Should we include...?", "Would it help your team if we integrated...?").
2. Tie every "description", "explanation", and "functionality" directly to the actual project described in the user's input—be concrete, specific, and insightful (never generic filler).
3. Clearly explain:
   - description: concise overview of what this integration element is.
   - explanation: why it specifically enhances the user's output product, lowers risk, or closes a real gap in their input.
   - functionality: exact technical behavior, data flow, edge cases handled, and operational capabilities it provides.
4. Assign appropriate OpenClaw specialist agents exclusively from: "office-director", "office-researcher", "office-architect", "office-builder", "office-assessor", "office-publisher".
5. Keep setupHint concise, practical, and security-conscious (never suggest committing secrets or bypassing human approvals).
6. Output strictly valid JSON matching the provided schema.`;

    const promptText = [
      'RAW USER INPUT:',
      userInput,
      enhancedInput ? `\nSTANDARDIZED INSTRUCTIONS:\n${enhancedInput.slice(0, 4000)}` : '',
    ]
      .filter(Boolean)
      .join('\n');

    const schema = {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string', description: 'Short kebab-case unique identifier' },
          question: {
            type: 'string',
            description: 'Consultative question-style prompt addressed directly to the user',
          },
          name: { type: 'string', description: 'Concise integration or enhancement element name' },
          category: { type: 'string', description: 'Category such as Security & Privacy or Intake & Channels' },
          priority: { type: 'string', enum: ['Essential', 'Recommended', 'Optional'] },
          impactLevel: { type: 'string', enum: ['Transformative', 'High Impact', 'Value Add'] },
          description: { type: 'string', description: 'What this integration element is' },
          explanation: {
            type: 'string',
            description: 'Why this element elevates the specific output product described by the user',
          },
          functionality: {
            type: 'string',
            description: 'Exact capabilities, workflow behavior, and edge cases handled',
          },
          targetAgents: {
            type: 'array',
            items: { type: 'string' },
            description: 'Relevant OpenClaw specialist agent IDs',
          },
          setupHint: { type: 'string', description: 'Brief security/configuration requirement' },
        },
        required: [
          'id',
          'question',
          'name',
          'category',
          'priority',
          'impactLevel',
          'description',
          'explanation',
          'functionality',
          'targetAgents',
          'setupHint',
        ],
      },
    };

    const ai = getGeminiClient(apiKey);
    const runCall = async () =>
      ai.interactions.create({
        model: 'gemini-helium',
        system_instruction: systemInstruction,
        input: promptText,
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema,
        },
      });

    try {
      let interaction;
      try {
        interaction = await runCall();
      } catch (firstErr: any) {
        const status = Number(firstErr?.status ?? firstErr?.code ?? 0);
        if (status === 429 || (status >= 500 && status < 600)) {
          await new Promise((resolve) => setTimeout(resolve, 900));
          interaction = await runCall();
        } else {
          throw firstErr;
        }
      }

      const rawJson = interaction.output_text?.trim();
      if (!rawJson) {
        res.status(502).json({ error: 'The AI returned an empty response. Please try generating again.' });
        return;
      }

      const parsed = JSON.parse(rawJson);
      if (!Array.isArray(parsed) || parsed.length === 0) {
        res.status(502).json({ error: 'The AI response did not contain any integration suggestions.' });
        return;
      }

      logActivity('AI integrations suggested', `${parsed.length} product enhancements drafted`, 'route', 'Main Agent');
      persistState();
      res.json({
        source: 'gemini',
        model: 'gemini-helium',
        generatedAt: new Date().toISOString(),
        suggestions: parsed,
      });
    } catch (err: any) {
      const msg = err?.message || 'Failed to generate AI integration suggestions.';
      const status = Number(err?.status ?? 502);
      res.status(status >= 400 && status < 600 ? status : 502).json({
        error: msg,
      });
    }
  });

  app.get('/api/provider-discovery/status', (_req: Request, res: Response) => {
    let registry: any = { providers: [], updatedAt: null, changes: [] };
    try { if (fs.existsSync(REGISTRY_FILE)) registry = JSON.parse(fs.readFileSync(REGISTRY_FILE, 'utf-8')); } catch { /* report empty registry */ }
    res.json({ settings: { enabled: state.settings.providerDiscoveryEnabled, autoRefresh: state.settings.providerDiscoveryAutoRefresh, intervalMinutes: state.settings.providerDiscoveryIntervalMinutes, approvalRequired: state.settings.providerDiscoveryApprovalRequired, routingProvider: state.settings.defaultProvider }, ...registry });
  });

  app.post('/api/provider-discovery/refresh', async (_req: Request, res: Response) => {
    if (!state.settings.providerDiscoveryEnabled) { res.status(409).json({ error: 'Provider discovery is disabled' }); return; }
    try {
      const script = path.resolve(__dirname, 'scripts/refresh-llm-registry.mjs');
      const { stdout, stderr } = await execFileAsync(process.execPath, [script], { cwd: __dirname, timeout: 90000, env: process.env });
      let registry: any = { providers: [], updatedAt: new Date().toISOString(), changes: [] };
      try { if (fs.existsSync(REGISTRY_FILE)) registry = JSON.parse(fs.readFileSync(REGISTRY_FILE, 'utf-8')); } catch { /* use fallback */ }
      logActivity('Provider inventory refreshed', `${registry.providers?.length ?? 0} providers checked`, 'route', 'Provider Discovery');
      persistState();
      res.json({ ...registry, output: stdout, warnings: stderr });
    } catch (err: any) {
      res.status(502).json({ error: 'Provider refresh failed', detail: err?.stderr || err?.message || 'Unknown refresh error' });
    }
  });

  app.get('/api/state', (_req: Request, res: Response) => {
    res.json({
      ...state,
      evaluations: INITIAL_EVALS,
      scheduledRuns: INITIAL_SCHEDULED_RUNS,
    });
  });

  app.get('/api/overview', (_req: Request, res: Response) => {
    const activeAgents = state.agents.filter((a) => a.status === 'Active').length;
    const queuedTasks = state.tasks.filter(
      (t) => t.status === 'Queued' || t.status === 'Retrying'
    ).length;
    const totalRuns = state.agents.reduce((sum, a) => sum + a.tasksCompleted, 0);
    const totalSpendUsd = state.agents.reduce((sum, a) => sum + a.monthlyCostUsd, 0);
    const totalTokensM = Number(
      state.agents.reduce((sum, a) => sum + a.monthlyTokensM, 0).toFixed(2)
    );

    res.json({
      workspace: state.settings.workspaceName,
      operator: state.settings.operatorName,
      kpis: {
        totalAgents: state.agents.length,
        activeAgents,
        queuedTasks,
        totalRunsCompleted: totalRuns,
        monthlySpendUsd: totalSpendUsd,
        monthlyBudgetUsd: state.settings.monthlyBudgetUsd,
        totalTokensM,
      },
    });
  });

  // Agents endpoints
  app.get('/api/agents', (req: Request, res: Response) => {
    const { role, status, q } = req.query;
    let items = state.agents;
    if (typeof role === 'string' && role && role !== 'All') {
      items = items.filter((a) => a.role === role);
    }
    if (typeof status === 'string' && status && status !== 'All') {
      items = items.filter((a) => a.status === status);
    }
    if (typeof q === 'string' && q.trim()) {
      const term = q.trim().toLowerCase();
      items = items.filter(
        (a) =>
          a.name.toLowerCase().includes(term) ||
          a.codename.toLowerCase().includes(term) ||
          a.model.toLowerCase().includes(term)
      );
    }
    res.json({ count: items.length, data: items });
  });

  app.get('/api/agents/:id', (req: Request, res: Response) => {
    const agent = state.agents.find((a) => a.id === req.params.id);
    if (!agent) {
      res.status(404).json({ error: 'Agent not found' });
      return;
    }
    res.json(agent);
  });

  app.post('/api/agents', (req: Request, res: Response) => {
    const body = req.body as Partial<AgentRecord>;
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    if (!name || name.length > 80) {
      res.status(400).json({ error: 'Valid agent name (1-80 chars) is required' });
      return;
    }
    const role: AgentRole =
      body.role && VALID_ROLES.has(body.role) ? body.role : 'Engineering';
    const provider = body.provider ?? 'Automatic';
    const model = typeof body.model === 'string' && body.model.trim() ? body.model.trim() : 'Automatic';
    const codename =
      typeof body.codename === 'string' && body.codename.trim()
        ? body.codename.trim()
        : `claw-${role.slice(0, 3).toLowerCase()}-${String(Math.floor(10 + Math.random() * 89))}`;

    const created: AgentRecord = {
      id: `ag-${Date.now()}`,
      name,
      codename,
      role,
      status: body.status && VALID_AGENT_STATUSES.has(body.status) ? body.status : 'Active',
      provider,
      model,
      temperature:
        typeof body.temperature === 'number'
          ? Math.max(0, Math.min(1, body.temperature))
          : 0.2,
      concurrency:
        typeof body.concurrency === 'number'
          ? Math.max(1, Math.min(64, Math.round(body.concurrency)))
          : 6,
      tasksCompleted: 0,
      successRate: 100,
      avgLatencySec: 1.8,
      monthlyTokensM: 0.1,
      monthlyCostUsd: 4,
      lastActive: 'Just now',
      owner: typeof body.owner === 'string' && body.owner.trim() ? body.owner.trim() : 'Platform Core',
      systemPrompt:
        typeof body.systemPrompt === 'string' && body.systemPrompt.trim()
          ? body.systemPrompt.trim()
          : 'Execute delegated tasks cleanly and report concise results.',
      tools: Array.isArray(body.tools) ? body.tools.filter((t): t is string => typeof t === 'string') : ['Vector KB'],
      memoryScope:
        body.memoryScope === 'Global' || body.memoryScope === 'Session'
          ? body.memoryScope
          : 'Workspace',
    };

    state.agents = [created, ...state.agents];
    logActivity('New agent deployed', `${created.name} · ${created.role} (${created.model})`, 'deploy');
    persistState();
    res.status(201).json(created);
  });

  app.patch('/api/agents/:id', (req: Request, res: Response) => {
    const idx = state.agents.findIndex((a) => a.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Agent not found' });
      return;
    }
    const existing = state.agents[idx];
    const body = req.body as Partial<AgentRecord>;
    const nextStatus =
      body.status && VALID_AGENT_STATUSES.has(body.status) ? body.status : existing.status;

    const updated: AgentRecord = {
      ...existing,
      status: nextStatus,
      temperature:
        typeof body.temperature === 'number'
          ? Math.max(0, Math.min(1, body.temperature))
          : existing.temperature,
      concurrency:
        typeof body.concurrency === 'number'
          ? Math.max(1, Math.min(64, Math.round(body.concurrency)))
          : existing.concurrency,
      model:
        typeof body.model === 'string' && body.model.trim() ? body.model.trim() : existing.model,
      systemPrompt:
        typeof body.systemPrompt === 'string' && body.systemPrompt.trim()
          ? body.systemPrompt.trim()
          : existing.systemPrompt,
      lastActive: 'Just now',
    };

    state.agents[idx] = updated;
    if (body.status && body.status !== existing.status) {
      logActivity(
        nextStatus === 'Paused' ? 'Agent paused' : 'Agent status updated',
        `${updated.name} → ${nextStatus}`,
        'route'
      );
    }
    persistState();
    res.json(updated);
  });

  app.post('/api/agents/:id/test', (req: Request, res: Response) => {
    const idx = state.agents.findIndex((a) => a.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Agent not found' });
      return;
    }
    const target = state.agents[idx];
    const updated: AgentRecord = {
      ...target,
      tasksCompleted: target.tasksCompleted + 1,
      monthlyTokensM: Number((target.monthlyTokensM + 0.04).toFixed(2)),
      lastActive: 'Just now',
    };
    state.agents[idx] = updated;
    logActivity('Diagnostic run passed', `${updated.name} · verified tool schema`, 'complete', updated.name);
    persistState();
    res.json({ ok: true, agent: updated });
  });

  app.delete('/api/agents/:id', (req: Request, res: Response) => {
    const target = state.agents.find((a) => a.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: 'Agent not found' });
      return;
    }
    state.agents = state.agents.filter((a) => a.id !== req.params.id);
    logActivity('Agent removed', `${target.name} · ${target.codename}`, 'alert');
    persistState();
    res.json({ deleted: true, id: req.params.id });
  });

  // Tasks endpoints
  app.get('/api/tasks', (req: Request, res: Response) => {
    const { status, agentId } = req.query;
    let items = state.tasks;
    if (typeof status === 'string' && status && status !== 'All') {
      items = items.filter((t) => t.status === status);
    }
    if (typeof agentId === 'string' && agentId) {
      items = items.filter((t) => t.agentId === agentId);
    }
    res.json({ count: items.length, data: items });
  });

  app.post('/api/tasks', (req: Request, res: Response) => {
    const body = req.body as Partial<AgentTask>;
    const title = typeof body.title === 'string' ? body.title.trim() : '';
    if (!title || title.length > 160) {
      res.status(400).json({ error: 'Valid task title (1-160 chars) is required' });
      return;
    }
    const assignedAgent =
      state.agents.find((a) => a.id === body.agentId) ??
      state.agents.find((a) => a.name.toLowerCase() === String(body.agentName ?? '').toLowerCase()) ??
      state.agents[0];

    const created: AgentTask = {
      id: `tsk-${Math.floor(5000 + Math.random() * 4999)}`,
      title,
      agentId: assignedAgent?.id ?? 'ag-atlas',
      agentName: assignedAgent?.name ?? 'Atlas',
      workflowName:
        typeof body.workflowName === 'string' && body.workflowName.trim()
          ? body.workflowName.trim()
          : 'Ad-hoc Run',
      status: 'Queued',
      priority:
        body.priority === 'High' || body.priority === 'Low' ? body.priority : 'Normal',
      tokensUsed: 0,
      durationSec: 0,
      createdAt: nowTimeLabel(),
      summary:
        typeof body.summary === 'string' && body.summary.trim()
          ? body.summary.trim()
          : 'Queued via ElFabriX AI Automation & Development API.',
    };
    state.tasks = [created, ...state.tasks];
    logActivity('Task queued', `${created.title} → ${created.agentName}`, 'schedule');
    persistState();
    res.status(201).json(created);
  });

  app.patch('/api/tasks/:id', (req: Request, res: Response) => {
    const idx = state.tasks.findIndex((t) => t.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Task not found' });
      return;
    }
    const existing = state.tasks[idx];
    const body = req.body as Partial<AgentTask>;
    const nextStatus =
      body.status && VALID_TASK_STATUSES.has(body.status) ? body.status : existing.status;

    const updated: AgentTask = {
      ...existing,
      status: nextStatus,
      tokensUsed: nextStatus === 'Completed' && existing.tokensUsed === 0 ? 6420 : existing.tokensUsed,
    };
    state.tasks[idx] = updated;

    if (nextStatus === 'Completed' && existing.status !== 'Completed') {
      const agIdx = state.agents.findIndex((a) => a.id === updated.agentId);
      if (agIdx !== -1) {
        state.agents[agIdx] = {
          ...state.agents[agIdx],
          tasksCompleted: state.agents[agIdx].tasksCompleted + 1,
          lastActive: 'Just now',
        };
      }
      logActivity('Task completed', `${updated.title} · ${updated.agentName}`, 'complete', updated.agentName);
    }

    persistState();
    res.json(updated);
  });

  app.delete('/api/tasks/:id', (req: Request, res: Response) => {
    const exists = state.tasks.some((t) => t.id === req.params.id);
    if (!exists) {
      res.status(404).json({ error: 'Task not found' });
      return;
    }
    state.tasks = state.tasks.filter((t) => t.id !== req.params.id);
    persistState();
    res.json({ deleted: true, id: req.params.id });
  });

  // Multi-Agent Project Applications endpoints
  app.get('/api/applications', (req: Request, res: Response) => {
    const { status, q } = req.query;
    let items = state.applications;
    if (typeof status === 'string' && status && status !== 'All') {
      items = items.filter((a) => a.status === status);
    }
    if (typeof q === 'string' && q.trim()) {
      const term = q.trim().toLowerCase();
      items = items.filter(
        (a) =>
          a.name.toLowerCase().includes(term) ||
          a.code.toLowerCase().includes(term) ||
          a.owner.toLowerCase().includes(term)
      );
    }
    res.json({ count: items.length, data: items });
  });

  app.post('/api/applications', (req: Request, res: Response) => {
    const body = req.body as Partial<ProjectApplication>;
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    if (!name || name.length > 100) {
      res.status(400).json({ error: 'Valid application name (1-100 chars) is required' });
      return;
    }
    const workflow =
      state.workflows.find((w) => w.id === body.workflowId) ?? state.workflows[0];
    const codeNum = String(state.applications.length + 1).padStart(2, '0');
    const created: ProjectApplication = {
      id: `app-${Date.now()}`,
      name,
      code: `EFX-APP-${codeNum}`,
      owner:
        typeof body.owner === 'string' && body.owner.trim()
          ? body.owner.trim()
          : state.settings.operatorName,
      status:
        body.status && VALID_APP_STATUSES.has(body.status) ? body.status : 'Planning',
      summary:
        typeof body.summary === 'string' && body.summary.trim()
          ? body.summary.trim()
          : 'Coordinated multi-agent project application.',
      assignedAgentIds: Array.isArray(body.assignedAgentIds)
        ? body.assignedAgentIds.filter((id): id is string => typeof id === 'string')
        : [],
      workflowId: workflow?.id ?? '',
      workflowName: workflow?.name ?? 'Custom Pipeline',
      completionPct: 0,
      tasksCompleted: 0,
      totalTasks: 12,
      budgetUsd:
        typeof body.budgetUsd === 'number' && Number.isFinite(body.budgetUsd)
          ? Math.max(200, Math.round(body.budgetUsd))
          : 1200,
      spentUsd: 0,
      dueDate:
        typeof body.dueDate === 'string' && body.dueDate.trim() ? body.dueDate.trim() : 'TBD',
      lastRun: 'Not run yet',
      apiEndpoint: workflow ? `/api/workflows/${workflow.id}/run` : '/api/workflows',
    };
    state.applications = [created, ...state.applications];
    logActivity('Project application created', `${created.name} · ${created.code}`, 'deploy');
    persistState();
    res.status(201).json(created);
  });

  app.patch('/api/applications/:id', (req: Request, res: Response) => {
    const idx = state.applications.findIndex((a) => a.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Project application not found' });
      return;
    }
    const existing = state.applications[idx];
    const body = req.body as Partial<ProjectApplication>;
    const nextStatus =
      body.status && VALID_APP_STATUSES.has(body.status) ? body.status : existing.status;

    const updated: ProjectApplication = {
      ...existing,
      status: nextStatus,
      completionPct:
        typeof body.completionPct === 'number'
          ? Math.max(0, Math.min(100, Math.round(body.completionPct)))
          : existing.completionPct,
    };
    state.applications[idx] = updated;
    if (body.status && body.status !== existing.status) {
      logActivity(
        nextStatus === 'Paused' ? 'Application paused' : 'Application status updated',
        `${updated.name} → ${nextStatus}`,
        'route'
      );
    }
    persistState();
    res.json(updated);
  });

  app.post('/api/applications/:id/launch', (req: Request, res: Response) => {
    const idx = state.applications.findIndex((a) => a.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Project application not found' });
      return;
    }
    const existing = state.applications[idx];
    const nextTasksCompleted = Math.min(existing.totalTasks, existing.tasksCompleted + 1);
    const nextPct = Math.round((nextTasksCompleted / Math.max(existing.totalTasks, 1)) * 100);
    const updated: ProjectApplication = {
      ...existing,
      lastRun: 'Just now',
      tasksCompleted: nextTasksCompleted,
      completionPct: nextPct,
      spentUsd: existing.spentUsd + 18,
    };
    state.applications[idx] = updated;
    logActivity('Project application launched', `${updated.name} · ${updated.workflowName}`, 'complete', 'Atlas');
    persistState();
    res.json({ ok: true, application: updated });
  });

  app.delete('/api/applications/:id', (req: Request, res: Response) => {
    const target = state.applications.find((a) => a.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: 'Project application not found' });
      return;
    }
    state.applications = state.applications.filter((a) => a.id !== req.params.id);
    logActivity('Project application removed', `${target.name} · ${target.code}`, 'alert');
    persistState();
    res.json({ deleted: true, id: req.params.id });
  });

  // Workflows endpoints
  app.get('/api/workflows', (_req: Request, res: Response) => {
    res.json({ count: state.workflows.length, data: state.workflows });
  });

  app.post('/api/workflows/:id/run', (req: Request, res: Response) => {
    const idx = state.workflows.findIndex((w) => w.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Workflow not found' });
      return;
    }
    const wf = state.workflows[idx];
    const updated: WorkflowPipeline = {
      ...wf,
      lastRun: 'Just now',
      runsCount: wf.runsCount + 1,
      steps: wf.steps.map((s) => ({ ...s, status: 'Completed' })),
    };
    state.workflows[idx] = updated;
    logActivity('Workflow completed', `${wf.name} · ${wf.steps.length} agents verified`, 'complete', 'Atlas');
    persistState();
    res.json({ ok: true, workflow: updated });
  });

  // Model Routes endpoints
  app.get('/api/routes', (_req: Request, res: Response) => {
    res.json({ count: state.routes.length, data: state.routes });
  });

  app.patch('/api/routes/:id', (req: Request, res: Response) => {
    const idx = state.routes.findIndex((r) => r.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Route not found' });
      return;
    }
    const existing = state.routes[idx];
    const body = req.body as Partial<ModelRoute>;
    const updated: ModelRoute = {
      ...existing,
      primaryModel:
        typeof body.primaryModel === 'string' && body.primaryModel.trim()
          ? body.primaryModel.trim()
          : existing.primaryModel,
      autoFallback:
        typeof body.autoFallback === 'boolean' ? body.autoFallback : existing.autoFallback,
    };
    state.routes[idx] = updated;
    if (body.primaryModel && body.primaryModel !== existing.primaryModel) {
      logActivity('Model route updated', `${updated.workload} → ${updated.primaryModel}`, 'route');
    }
    persistState();
    res.json(updated);
  });

  // Tools permissions endpoints
  app.get('/api/tools', (_req: Request, res: Response) => {
    res.json({ count: state.tools.length, data: state.tools });
  });

  app.patch('/api/tools/:id', (req: Request, res: Response) => {
    const idx = state.tools.findIndex((t) => t.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Tool not found' });
      return;
    }
    const body = req.body as { role?: AgentRole; enabled?: boolean };
    if (!body.role || !VALID_ROLES.has(body.role)) {
      res.status(400).json({ error: 'Valid role is required' });
      return;
    }
    const existing = state.tools[idx];
    const nextVal =
      typeof body.enabled === 'boolean' ? body.enabled : !existing.enabledRoles[body.role];
    const updated: ToolPermission = {
      ...existing,
      enabledRoles: {
        ...existing.enabledRoles,
        [body.role]: nextVal,
      },
    };
    state.tools[idx] = updated;
    persistState();
    res.json(updated);
  });

  // Activity / Logs endpoints
  app.get('/api/activity', (_req: Request, res: Response) => {
    res.json({ count: state.activity.length, data: state.activity });
  });

  // Notifications
  app.patch('/api/notifications/read-all', (_req: Request, res: Response) => {
    state.notifications = state.notifications.map((n) => ({ ...n, read: true }));
    persistState();
    res.json({ ok: true, data: state.notifications });
  });

  app.patch('/api/notifications/:id/read', (req: Request, res: Response) => {
    state.notifications = state.notifications.map((n) =>
      n.id === req.params.id ? { ...n, read: true } : n
    );
    persistState();
    res.json({ ok: true, data: state.notifications });
  });

  // Settings endpoints
  app.get('/api/settings', (_req: Request, res: Response) => {
    res.json(state.settings);
  });

  app.put('/api/settings', (req: Request, res: Response) => {
    const body = req.body as Partial<AppSettings>;
    state.settings = {
      ...state.settings,
      ...(typeof body.workspaceName === 'string' && body.workspaceName.trim()
        ? { workspaceName: body.workspaceName.trim() }
        : {}),
      ...(typeof body.operatorName === 'string' && body.operatorName.trim()
        ? { operatorName: body.operatorName.trim() }
        : {}),
      ...(typeof body.operatorRole === 'string'
        ? { operatorRole: body.operatorRole.trim() }
        : {}),
      ...(body.defaultProvider ? { defaultProvider: body.defaultProvider } : {}),
      ...(typeof body.monthlyBudgetUsd === 'number'
        ? { monthlyBudgetUsd: Math.max(500, Math.round(body.monthlyBudgetUsd)) }
        : {}),
      ...(typeof body.maxGlobalConcurrency === 'number'
        ? { maxGlobalConcurrency: Math.max(1, Math.round(body.maxGlobalConcurrency)) }
        : {}),
      ...(typeof body.autoRetryFailed === 'boolean'
        ? { autoRetryFailed: body.autoRetryFailed }
        : {}),
      ...(typeof body.emailAlerts === 'boolean' ? { emailAlerts: body.emailAlerts } : {}),
      ...(typeof body.auditRetentionDays === 'number'
        ? { auditRetentionDays: Math.max(7, Math.round(body.auditRetentionDays)) }
        : {}),
    };
    logActivity('Settings updated', `${state.settings.workspaceName} · ${state.settings.operatorName}`, 'route');
    persistState();
    res.json(state.settings);
  });

  // Reset endpoint
  app.post('/api/reset', (_req: Request, res: Response) => {
    state = createInitialState();
    persistState();
    res.json({ ok: true, state });
  });

  // Serve frontend
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (req: Request, res: Response) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ error: 'API endpoint not found' });
        return;
      }
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const PORT = Number(process.env.PORT ?? 3000);
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ElFabriX AI Automation & Development server running at http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
