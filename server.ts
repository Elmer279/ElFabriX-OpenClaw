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

let cachedAudioAiKey: string | null = null;
let cachedAudioAi: GoogleGenAI | null = null;

function getAudioGeminiClient(apiKey: string): GoogleGenAI {
  if (!cachedAudioAi || cachedAudioAiKey !== apiKey) {
    cachedAudioAiKey = apiKey;
    cachedAudioAi = new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return cachedAudioAi;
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
      const mergeById = <T extends { id: string }>(savedList: T[] | undefined, seedList: T[]): T[] => {
        if (!Array.isArray(savedList) || savedList.length === 0) return seedList;
        const existingIds = new Set(savedList.map((item) => item.id));
        const missing = seedList.filter((item) => !existingIds.has(item.id));
        return [...missing, ...savedList];
      };
      const loadedNotifications = Array.isArray(parsed.notifications)
        ? parsed.notifications.map((n) =>
            (n as { section?: string }).section === 'spend'
              ? { ...n, section: 'app-application' as const }
              : n
          )
        : fallback.notifications;
      return {
        settings: loadedSettings,
        agents: mergeById(parsed.agents, fallback.agents),
        applications: Array.isArray(parsed.applications)
          ? parsed.applications
          : fallback.applications,
        tasks: mergeById(parsed.tasks, fallback.tasks),
        workflows: mergeById(parsed.workflows, fallback.workflows),
        activity: Array.isArray(parsed.activity) ? parsed.activity : fallback.activity,
        routes: Array.isArray(parsed.routes) ? parsed.routes : fallback.routes,
        tools: mergeById(parsed.tools, fallback.tools),
        notifications: loadedNotifications,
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

  // AI-Powered Single Autonomous Agent Brief Enhancer (Tab A: Agent Brief)
  app.post('/api/single-agent/enhance-brief', async (req: Request, res: Response) => {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      res.status(503).json({
        error: 'Gemini API key is not configured on the server. Using local heuristics instead.',
      });
      return;
    }

    const body = req.body as {
      rawInput?: unknown;
      config?: Record<string, unknown>;
      enabledSkills?: unknown;
    };

    const rawInput = typeof body.rawInput === 'string' ? body.rawInput.trim() : '';
    if (!rawInput || rawInput.length > 8000) {
      res.status(400).json({ error: 'Please provide between 1 and 8,000 characters for the agent brief.' });
      return;
    }

    const cfg = body.config && typeof body.config === 'object' ? body.config : {};
    const agentName = typeof cfg.agentName === 'string' ? cfg.agentName.slice(0, 100) : 'Autonomous Desk Agent';
    const agentId = typeof cfg.agentId === 'string' ? cfg.agentId.slice(0, 100) : 'autonomous-desk-agent';
    const autonomyMode = typeof cfg.autonomyMode === 'string' ? cfg.autonomyMode.slice(0, 60) : 'Autonomous w/ Guardrails';
    const maxIterations = typeof cfg.maxIterations === 'number' && Number.isFinite(cfg.maxIterations) ? Math.min(50, Math.max(3, Math.round(cfg.maxIterations))) : 12;
    const maxCostUsd = typeof cfg.maxCostUsd === 'number' && Number.isFinite(cfg.maxCostUsd) ? Math.min(100, Math.max(0.25, cfg.maxCostUsd)) : 2.5;
    const approvalPolicy = typeof cfg.approvalPolicy === 'string' ? cfg.approvalPolicy.slice(0, 80) : 'Always Ask Before Side Effects';
    const enabledSkills = Array.isArray(body.enabledSkills)
      ? body.enabledSkills.filter((x): x is string => typeof x === 'string' && x.trim().length > 0).slice(0, 10)
      : [];

    const systemInstruction = `You are a Principal AI Agent Architect specializing in SINGLE, self-contained autonomous agents (strictly zero sub-agent spawning).
Analyze the user's raw brief and configuration, apply the enabled agentic input skills, and return a concrete, testable, security-hardened specification.
Rules:
1. Never propose spawning peer or child sub-agents.
2. Map detected tools exclusively to the 6 internal modules: core.planner, core.memory, core.tool_router, core.executor, core.self_critic, core.reporter.
3. Synthesize ALL 8 acceptance criteria (AC1 through AC8): AC1 Goal Plan, AC2 Schema Gate, AC3 Loop/Cost Cap, AC4 Sandbox, AC5 Persistent Memory, AC6 Approval Gate, AC7 Error Recovery, AC8 Standalone Output Bundle.
4. Score clarity, testability, safety, readiness, and overall honestly from 0 to 100 based on the brief's real specificity.
5. Format enhancedSpec cleanly in plain text sections: Title, Executive Summary, Standardized Mission Requirements, Decomposed Sub-Goals, Enforceable Guardrails, Mapped Least-Privilege Tools, Acceptance Criteria (AC1–AC8), Ambiguity Resolutions, and AI Recommendations (Optional).
6. Output strictly valid JSON matching the schema.`;

    const promptText = [
      `AGENT CONFIGURATION:`,
      `- Name: ${agentName} (${agentId})`,
      `- Autonomy Mode: ${autonomyMode}`,
      `- Max Iterations: ${maxIterations}`,
      `- Cost Cap: $${maxCostUsd.toFixed(2)} USD`,
      `- Approval Policy: ${approvalPolicy}`,
      `- Enabled Skills: ${enabledSkills.join(', ') || 'all 6 default skills'}`,
      ``,
      `RAW MISSION BRIEF:`,
      rawInput,
    ].join('\n');

    const schema = {
      type: 'object',
      properties: {
        score: {
          type: 'object',
          properties: {
            clarity: { type: 'integer' },
            testability: { type: 'integer' },
            safety: { type: 'integer' },
            readiness: { type: 'integer' },
            overall: { type: 'integer' },
          },
          required: ['clarity', 'testability', 'safety', 'readiness', 'overall'],
        },
        objectives: { type: 'array', items: { type: 'string' } },
        constraints: { type: 'array', items: { type: 'string' } },
        ambiguities: { type: 'array', items: { type: 'string' } },
        detectedTools: { type: 'array', items: { type: 'string' } },
        synthesizedAcs: { type: 'array', items: { type: 'string' } },
        critiqueNotes: { type: 'array', items: { type: 'string' } },
        enhancedSpec: { type: 'string' },
      },
      required: [
        'score',
        'objectives',
        'constraints',
        'ambiguities',
        'detectedTools',
        'synthesizedAcs',
        'critiqueNotes',
        'enhancedSpec',
      ],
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
        res.status(502).json({ error: 'The AI returned an empty brief analysis. Please try again.' });
        return;
      }

      const parsed = JSON.parse(rawJson) as Record<string, any>;
      if (!parsed || typeof parsed.enhancedSpec !== 'string' || !parsed.score) {
        res.status(502).json({ error: 'The AI response did not match the expected schema.' });
        return;
      }

      const clampScore = (v: unknown) => Math.max(0, Math.min(100, Math.round(Number(v) || 0)));
      const cleanList = (arr: unknown, limit = 10) =>
        Array.isArray(arr)
          ? arr.filter((x): x is string => typeof x === 'string' && x.trim().length > 0).map((x) => x.trim().slice(0, 400)).slice(0, limit)
          : [];

      const score = {
        clarity: clampScore(parsed.score.clarity),
        testability: clampScore(parsed.score.testability),
        safety: clampScore(parsed.score.safety),
        readiness: clampScore(parsed.score.readiness),
        overall: clampScore(parsed.score.overall),
      };

      logActivity('Single-agent brief enhanced', `${agentId} · ${score.overall}% readiness`, 'route', 'Gemini AI');
      persistState();

      res.json({
        source: 'gemini',
        model: 'gemini-helium',
        score,
        objectives: cleanList(parsed.objectives, 8),
        constraints: cleanList(parsed.constraints, 10),
        ambiguities: cleanList(parsed.ambiguities, 10),
        detectedTools: cleanList(parsed.detectedTools, 12),
        synthesizedAcs: cleanList(parsed.synthesizedAcs, 8),
        critiqueNotes: cleanList(parsed.critiqueNotes, 8),
        enhancedSpec: parsed.enhancedSpec.trim().slice(0, 16000),
        ranAt: new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
      });
    } catch (err: any) {
      const msg = err?.message || 'Failed to enhance single-agent brief.';
      const status = Number(err?.status ?? 502);
      res.status(status >= 400 && status < 600 ? status : 502).json({ error: msg });
    }
  });

  // AI-Powered Brief Enhancer for App Project Application (Tab A: App Brief)
  app.post('/api/mobile/enhance-brief', async (req: Request, res: Response) => {
    const apiKey = process.env.GEMINI_API_KEY || process.env.GEMINI_API_KEY2;
    if (!apiKey) {
      res.status(503).json({
        error: 'Gemini API key is not configured on the server. Using local heuristics instead.',
      });
      return;
    }

    const body = req.body as {
      rawInput?: unknown;
      config?: {
        appName?: unknown;
        bundleId?: unknown;
        platformTarget?: unknown;
        techStack?: unknown;
        minAndroidApi?: unknown;
        minIosVersion?: unknown;
        releaseTrack?: unknown;
      };
      enabledSkills?: unknown;
    };

    const rawInput = typeof body.rawInput === 'string' ? body.rawInput.trim() : '';
    if (!rawInput || rawInput.length > 16000) {
      res.status(400).json({ error: 'Provide an app brief between 1 and 16,000 characters.' });
      return;
    }

    const cfg = body.config ?? {};
    const appName = typeof cfg.appName === 'string' ? cfg.appName.slice(0, 80) : 'Mobile App';
    const bundleId = typeof cfg.bundleId === 'string' ? cfg.bundleId.slice(0, 80) : 'com.example.app';
    const platformTarget = typeof cfg.platformTarget === 'string' ? cfg.platformTarget.slice(0, 60) : 'Android & Apple (Cross-Platform)';
    const techStack = typeof cfg.techStack === 'string' ? cfg.techStack.slice(0, 50) : 'React Native (Expo)';
    const minAndroidApi = typeof cfg.minAndroidApi === 'number' ? cfg.minAndroidApi : 26;
    const minIosVersion = typeof cfg.minIosVersion === 'string' ? cfg.minIosVersion.slice(0, 12) : '16.0';
    const releaseTrack = typeof cfg.releaseTrack === 'string' ? cfg.releaseTrack.slice(0, 40) : 'Internal / TestFlight';

    const schema = {
      type: 'object',
      properties: {
        score: {
          type: 'object',
          properties: {
            uxClarity: { type: 'integer' },
            storeCompliance: { type: 'integer' },
            testability: { type: 'integer' },
            buildability: { type: 'integer' },
            overall: { type: 'integer' },
          },
          required: ['uxClarity', 'storeCompliance', 'testability', 'buildability', 'overall'],
        },
        screensAndGoals: { type: 'array', items: { type: 'string' } },
        storePolicies: { type: 'array', items: { type: 'string' } },
        platformGaps: { type: 'array', items: { type: 'string' } },
        mappedNativeApis: { type: 'array', items: { type: 'string' } },
        synthesizedAcs: { type: 'array', items: { type: 'string' } },
        critiqueNotes: { type: 'array', items: { type: 'string' } },
        enhancedBrief: { type: 'string' },
      },
      required: [
        'score',
        'screensAndGoals',
        'storePolicies',
        'platformGaps',
        'mappedNativeApis',
        'synthesizedAcs',
        'critiqueNotes',
        'enhancedBrief',
      ],
    };

    const ai = getGeminiClient(apiKey);
    const retryOnTransient = async <T,>(fn: () => Promise<T>): Promise<T> => {
      try {
        return await fn();
      } catch (firstErr: any) {
        const status = Number(firstErr?.status ?? firstErr?.code ?? 0);
        if (status === 429 || (status >= 500 && status < 600)) {
          await new Promise((resolve) => setTimeout(resolve, 800));
          return await fn();
        }
        throw firstErr;
      }
    };

    try {
      const interaction = await retryOnTransient(() =>
        ai.interactions.create({
          model: 'gemini-helium',
          system_instruction:
            'You are a Principal Android & Apple Mobile Architect. Analyze the raw mobile app brief and produce structured UX flows, Play Store / App Store policy rules (including PrivacyInfo.xcprivacy, account deletion, Sign in with Apple parity), platform gaps, native SDK mappings (passkeys, attestation, SQLite, FCM/APNs, RevenueCat, OTA flags, widgets, i18n, Edge AI, MobSF/OSV scan), AC1–AC8 device QA assertions, critique notes, integer readiness scores (0–100), and a polished enhancedBrief.',
          input: [
            `App Name: ${appName}`,
            `Bundle ID: ${bundleId}`,
            `Platform Target: ${platformTarget}`,
            `Tech Stack: ${techStack}`,
            `Min OS Baseline: Android API ${minAndroidApi}+ / Apple iOS ${minIosVersion}+`,
            `Release Track: ${releaseTrack}`,
            `Enabled Skills: ${Array.isArray(body.enabledSkills) ? body.enabledSkills.join(', ') : 'all 6'}`,
            '',
            'RAW APP BRIEF:',
            rawInput,
          ].join('\n'),
          store: false,
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema,
          },
        })
      );

      const rawJson = interaction.output_text?.trim();
      if (!rawJson) {
        res.status(502).json({ error: 'Gemini returned an empty response for mobile brief analysis.' });
        return;
      }

      const parsed = JSON.parse(rawJson) as {
        score?: { uxClarity?: number; storeCompliance?: number; testability?: number; buildability?: number; overall?: number };
        screensAndGoals?: string[];
        storePolicies?: string[];
        platformGaps?: string[];
        mappedNativeApis?: string[];
        synthesizedAcs?: string[];
        critiqueNotes?: string[];
        enhancedBrief?: string;
      };

      const clamp = (n: unknown, fallback = 75) =>
        typeof n === 'number' && Number.isFinite(n) ? Math.min(100, Math.max(0, Math.round(n))) : fallback;

      const uxClarity = clamp(parsed.score?.uxClarity);
      const storeCompliance = clamp(parsed.score?.storeCompliance);
      const testability = clamp(parsed.score?.testability);
      const buildability = clamp(parsed.score?.buildability);
      const overall = clamp(
        parsed.score?.overall,
        Math.round((uxClarity + storeCompliance + testability + buildability) / 4)
      );

      const toArr = (v: unknown) =>
        Array.isArray(v)
          ? v.filter((x): x is string => typeof x === 'string' && x.trim().length > 0).slice(0, 10)
          : [];

      const screensAndGoals = toArr(parsed.screensAndGoals);
      const storePolicies = toArr(parsed.storePolicies);
      const platformGaps = toArr(parsed.platformGaps);
      const mappedNativeApis = toArr(parsed.mappedNativeApis);
      const synthesizedAcs = toArr(parsed.synthesizedAcs);
      const critiqueNotes = toArr(parsed.critiqueNotes);

      res.json({
        source: 'gemini',
        score: { uxClarity, storeCompliance, testability, buildability, overall },
        screensAndGoals,
        storePolicies,
        platformGaps,
        mappedNativeApis,
        synthesizedAcs,
        critiqueNotes,
        enhancedBrief:
          typeof parsed.enhancedBrief === 'string' && parsed.enhancedBrief.trim()
            ? parsed.enhancedBrief.trim()
            : '',
        ranAt: new Date().toLocaleTimeString('en-US', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        }),
      });
    } catch (err: any) {
      const msg = err?.message || 'Failed to enhance mobile app brief.';
      const status = Number(err?.status ?? 502);
      res.status(status >= 400 && status < 600 ? status : 502).json({ error: msg });
    }
  });

  // AI-Powered Store Review, Privacy & ASO Agent for App Project Application (Tab I: Review Agent)
  app.post('/api/mobile/review-agent', async (req: Request, res: Response) => {
    const apiKey = process.env.GEMINI_API_KEY || process.env.GEMINI_API_KEY2;
    if (!apiKey) {
      res.status(503).json({
        error: 'Gemini API key is not configured on the server. Using local compliance audit instead.',
      });
      return;
    }

    const body = req.body as {
      mode?: unknown;
      question?: unknown;
      appDomain?: unknown;
      acceptedInput?: unknown;
      config?: Record<string, unknown>;
      enabledIntegrations?: unknown;
      gates?: unknown;
      acs?: unknown;
    };

    const allowedModes = ['privacy', 'aso', 'risk'] as const;
    const mode = typeof body.mode === 'string' && (allowedModes as readonly string[]).includes(body.mode)
      ? (body.mode as (typeof allowedModes)[number])
      : null;
    if (!mode) {
      res.status(400).json({ error: 'Invalid mode. Use "privacy", "aso", or "risk".' });
      return;
    }

    const question = typeof body.question === 'string' ? body.question.trim().slice(0, 1200) : '';
    const appDomain = typeof body.appDomain === 'string' ? body.appDomain.trim().slice(0, 120) : 'app.example.com';
    const acceptedInput = typeof body.acceptedInput === 'string' ? body.acceptedInput.trim().slice(0, 4000) : '';

    const cfg = body.config ?? {};
    const appName = typeof cfg.appName === 'string' ? cfg.appName.slice(0, 80) : 'Mobile App';
    const bundleId = typeof cfg.bundleId === 'string' ? cfg.bundleId.slice(0, 80) : 'com.example.app';
    const platformTarget = typeof cfg.platformTarget === 'string' ? cfg.platformTarget.slice(0, 60) : 'Android & Apple (Cross-Platform)';
    const techStack = typeof cfg.techStack === 'string' ? cfg.techStack.slice(0, 50) : 'React Native (Expo)';
    const minAndroidApi = typeof cfg.minAndroidApi === 'number' ? cfg.minAndroidApi : 26;
    const minIosVersion = typeof cfg.minIosVersion === 'string' ? cfg.minIosVersion.slice(0, 12) : '16.0';
    const releaseTrack = typeof cfg.releaseTrack === 'string' ? cfg.releaseTrack.slice(0, 40) : 'Internal / TestFlight';

    const integrationsList = Array.isArray(body.enabledIntegrations)
      ? body.enabledIntegrations.slice(0, 40).map((ig: any) => ({
          name: typeof ig?.name === 'string' ? ig.name.slice(0, 80) : 'SDK',
          category: typeof ig?.category === 'string' ? ig.category.slice(0, 50) : '',
          dataSafety: typeof ig?.dataSafety === 'string' ? ig.dataSafety.slice(0, 160) : '',
          privacyLabel: typeof ig?.privacyLabel === 'string' ? ig.privacyLabel.slice(0, 160) : '',
          envKeys: Array.isArray(ig?.envKeys) ? ig.envKeys.slice(0, 6).filter((k: unknown): k is string => typeof k === 'string') : [],
        }))
      : [];

    const gatesList = Array.isArray(body.gates)
      ? body.gates.slice(0, 10).map((g: any) => `Gate #${Number(g?.stage ?? 0)} ${String(g?.title ?? '').slice(0, 60)}: ${String(g?.status ?? '').slice(0, 30)}`)
      : [];

    const acsList = Array.isArray(body.acs)
      ? body.acs.slice(0, 12).map((a: any) => `${String(a?.id ?? '').slice(0, 10)} (${String(a?.category ?? '').slice(0, 40)}): ${String(a?.verdict ?? '').slice(0, 20)}`)
      : [];

    const schema = {
      type: 'object',
      properties: {
        headline: { type: 'string' },
        summary: { type: 'string' },
        readinessScore: { type: 'integer' },
        checklist: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              id: { type: 'string' },
              label: { type: 'string' },
              detail: { type: 'string' },
            },
            required: ['id', 'label', 'detail'],
          },
        },
        playStoreDraft: { type: 'string' },
        appleStoreDraft: { type: 'string' },
        risks: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              severity: { type: 'string', enum: ['High', 'Medium', 'Low'] },
              title: { type: 'string' },
              mitigation: { type: 'string' },
            },
            required: ['severity', 'title', 'mitigation'],
          },
        },
        nextSteps: {
          type: 'array',
          items: { type: 'string' },
        },
      },
      required: ['headline', 'summary', 'readinessScore', 'checklist', 'playStoreDraft', 'appleStoreDraft', 'risks', 'nextSteps'],
    };

    const modeInstruction =
      mode === 'privacy'
        ? 'Focus on Google Play Data Safety answers, Apple App Store Privacy Nutrition Labels, PrivacyInfo.xcprivacy required-reason APIs, Guideline 5.1.1(v) account deletion, Sign in with Apple parity, and permission justification strings.'
        : mode === 'aso'
        ? 'Focus on App Store Optimization (ASO): store title, subtitle, short description, compelling bulleted long description, keyword bank, and concise What\'s New release notes for both Google Play and Apple App Store.'
        : 'Focus on pre-submission QA & rejection risk triage: incomplete staging gates, failed/pending AC1–AC8 checks, missing signing/env configuration, attestation/deep-link pitfalls, and concrete mitigations.';

    const ai = new GoogleGenAI({ apiKey });
    const runWithRetry = async <T,>(fn: () => Promise<T>): Promise<T> => {
      try {
        return await fn();
      } catch (firstErr: any) {
        const status = Number(firstErr?.status ?? firstErr?.code ?? 0);
        if (status === 429 || (status >= 500 && status < 600)) {
          await new Promise((resolve) => setTimeout(resolve, 800));
          return await fn();
        }
        throw firstErr;
      }
    };

    try {
      const interaction = await runWithRetry(() =>
        ai.interactions.create({
          model: 'gemini-helium',
          system_instruction: `You are a Senior Mobile App Store Review, Privacy Compliance, and ASO Agent specializing in Google Play Console and Apple App Store Connect submissions. ${modeInstruction} Ground every recommendation strictly in the provided app config, enabled SDKs, gates, and QA matrix.`,
          input: [
            `Mode: ${mode}`,
            `App Name: ${appName}`,
            `Bundle ID: ${bundleId}`,
            `Production Domain: ${appDomain}`,
            `Platform Target: ${platformTarget}`,
            `Tech Stack: ${techStack}`,
            `Min OS: Android API ${minAndroidApi}+ / iOS ${minIosVersion}+`,
            `Release Track: ${releaseTrack}`,
            question ? `User Focus: ${question}` : '',
            '',
            'Enabled Native SDKs:',
            ...integrationsList.map(
              (ig) =>
                `- ${ig.name} (${ig.category})${ig.dataSafety ? ` | Play Data Safety: ${ig.dataSafety}` : ''}${ig.privacyLabel ? ` | Apple Privacy: ${ig.privacyLabel}` : ''}${ig.envKeys.length ? ` | Env: ${ig.envKeys.join(', ')}` : ''}`
            ),
            '',
            'Staging Gates:',
            ...gatesList,
            '',
            'Device QA (AC1–AC8):',
            ...acsList,
            acceptedInput ? `\nAccepted App Brief:\n${acceptedInput}` : '',
          ]
            .filter(Boolean)
            .join('\n'),
          store: false,
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema,
          },
        })
      );

      const rawJson = interaction.output_text?.trim();
      if (!rawJson) {
        res.status(502).json({ error: 'Empty response from Store Review Agent.' });
        return;
      }

      const parsed = JSON.parse(rawJson);
      const score = Number.isFinite(Number(parsed.readinessScore))
        ? Math.max(0, Math.min(100, Math.round(Number(parsed.readinessScore))))
        : 72;

      res.json({
        source: 'gemini',
        mode,
        headline: typeof parsed.headline === 'string' ? parsed.headline : `${appName} Store Review Report`,
        summary: typeof parsed.summary === 'string' ? parsed.summary : '',
        readinessScore: score,
        checklist: Array.isArray(parsed.checklist) ? parsed.checklist.slice(0, 10) : [],
        playStoreDraft: typeof parsed.playStoreDraft === 'string' ? parsed.playStoreDraft : '',
        appleStoreDraft: typeof parsed.appleStoreDraft === 'string' ? parsed.appleStoreDraft : '',
        risks: Array.isArray(parsed.risks) ? parsed.risks.slice(0, 8) : [],
        nextSteps: Array.isArray(parsed.nextSteps)
          ? parsed.nextSteps.filter((s: unknown): s is string => typeof s === 'string').slice(0, 6)
          : [],
        ranAt: new Date().toLocaleTimeString('en-US', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        }),
      });
    } catch (err: any) {
      const status = Number(err?.status ?? 502);
      res.status(status >= 400 && status < 600 ? status : 502).json({
        error: 'Unable to run the Store Review Agent right now. Please try again.',
      });
    }
  });

  // AI-Powered Store Deploy Messaging Agent for App Project Application (Tab G: Store Deploy)
  app.post('/api/mobile/deploy-agent/message', async (req: Request, res: Response) => {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      res.status(503).json({
        error: 'Gemini API key is not configured on the server. Please check Settings > Secrets to attach a key.',
      });
      return;
    }

    const body = req.body as {
      message?: unknown;
      history?: unknown;
      context?: Record<string, unknown>;
    };

    const userMessage = typeof body.message === 'string' ? body.message.trim() : '';
    if (!userMessage || userMessage.length > 4000) {
      res.status(400).json({ error: 'Please enter a message between 1 and 4,000 characters.' });
      return;
    }

    const rawHistory = Array.isArray(body.history) ? body.history.slice(-12) : [];
    const safeHistory = rawHistory
      .filter((item): item is { role: string; text: string } => {
        if (!item || typeof item !== 'object') return false;
        const rec = item as Record<string, unknown>;
        return (rec.role === 'user' || rec.role === 'agent') && typeof rec.text === 'string' && rec.text.trim().length > 0;
      })
      .map((item) => ({
        role: item.role,
        text: item.text.trim().slice(0, 1500),
      }));

    const ctx = body.context && typeof body.context === 'object' ? body.context : {};
    const safeContext = {
      appName: typeof ctx.appName === 'string' ? ctx.appName.slice(0, 100) : 'Mobile App',
      bundleId: typeof ctx.bundleId === 'string' ? ctx.bundleId.slice(0, 120) : 'com.example.app',
      platformTarget: typeof ctx.platformTarget === 'string' ? ctx.platformTarget.slice(0, 80) : 'Android + iOS',
      techStack: typeof ctx.techStack === 'string' ? ctx.techStack.slice(0, 80) : 'React Native / Expo',
      minAndroidApi: typeof ctx.minAndroidApi === 'number' ? ctx.minAndroidApi : 26,
      minIosVersion: typeof ctx.minIosVersion === 'string' ? ctx.minIosVersion.slice(0, 20) : '15.0',
      target: typeof ctx.target === 'string' ? ctx.target : 'eas-both',
      env: typeof ctx.env === 'string' ? ctx.env : 'internal',
      destination: typeof ctx.destination === 'string' ? ctx.destination.slice(0, 200) : 'eas://production-matrix',
      autoDeployEnabled: typeof ctx.autoDeployEnabled === 'boolean' ? ctx.autoDeployEnabled : true,
      branch: typeof ctx.branch === 'string' ? ctx.branch.slice(0, 100) : 'main',
      triggerMode: typeof ctx.triggerMode === 'string' ? ctx.triggerMode : 'push',
      autoBumpVersion: typeof ctx.autoBumpVersion === 'boolean' ? ctx.autoBumpVersion : true,
      rolloutPct: typeof ctx.rolloutPct === 'number' ? ctx.rolloutPct : 10,
      appDomain: typeof ctx.appDomain === 'string' ? ctx.appDomain.slice(0, 160) : 'app.elfabrix.io',
      configTab: typeof ctx.configTab === 'string' ? ctx.configTab : 'github',
      gate6Approved: typeof ctx.gate6Approved === 'boolean' ? ctx.gate6Approved : false,
      deployStatus: typeof ctx.deployStatus === 'string' ? ctx.deployStatus : 'idle',
    };

    const systemInstruction = `You are the Store Deploy Release Agent inside the "App Project Application" (Android & Apple Mobile App Development Studio, Tab G: Store Deploy).

Your responsibilities:
1. Answer EVERY user query accurately, clearly, and thoroughly — including questions about Google Play Console, Apple App Store Connect, TestFlight, EAS Build/Submit, Fastlane, GitHub Actions CI/CD, app signing, deep links (assetlinks.json / apple-app-site-association), privacy/account deletion requirements, staged rollouts, Gate #6 approval, debugging, or general mobile release strategy.
2. IMPLEMENT every requested deployment configuration change directly by returning structured fields in "actions". Only include action fields the user actually asked to change or that are directly implied by their command (omit unchanged fields).
3. Available action fields (all optional):
   - target: "google-play" | "apple-testflight" | "eas-both" | "simulator"
   - env: "internal" | "production"
   - destination: string (e.g., "play://production", "appstoreconnect://testflight")
   - autoDeployEnabled: boolean
   - branch: string (Git branch name, no spaces)
   - triggerMode: "push" | "tag" | "schedule" | "manual"
   - autoBumpVersion: boolean
   - rolloutPct: 10 | 25 | 50 | 100
   - appDomain: string (hostname only, e.g., "app.example.com")
   - configTab: "github" | "eas" | "fastlane"
   - runDryRun: boolean (set true only when user asks to run/start/trigger a deploy or dry-run)
   - openTab: "output" | "quality" | "gates" (set only when user asks to jump to another tab)
   - appName: string (only if user explicitly asks to rename the app)
   - bundleId: string (only if user explicitly asks to change bundle/package ID)
4. Safety rule: NEVER claim to have bypassed or approved Gate #6 human approval. If env is set to "production" and gate6Approved is false, remind the user to click the "Approve Gate #6" button to unlock live store submission.
5. In "reply", clearly answer the user's question and confirm what you implemented. In "implementedSummary", list concise human-readable summaries of each change returned in "actions" (empty array if no config change was needed).
6. Output strictly valid JSON matching the schema.`;

    const conversationBlock = safeHistory.length
      ? ['CONVERSATION HISTORY:', ...safeHistory.map((m) => `${m.role === 'user' ? 'USER' : 'AGENT'}: ${m.text}`)].join('\n')
      : '';

    const promptText = [
      'CURRENT STORE DEPLOY CONFIGURATION:',
      JSON.stringify(safeContext, null, 2),
      conversationBlock,
      'LATEST USER MESSAGE:',
      userMessage,
    ]
      .filter(Boolean)
      .join('\n\n');

    const schema = {
      type: 'object',
      properties: {
        reply: {
          type: 'string',
          description: 'Direct, helpful, thorough answer to the user query plus confirmation of any implemented changes.',
        },
        actions: {
          type: 'object',
          properties: {
            target: { type: 'string', enum: ['google-play', 'apple-testflight', 'eas-both', 'simulator'] },
            env: { type: 'string', enum: ['internal', 'production'] },
            destination: { type: 'string' },
            autoDeployEnabled: { type: 'boolean' },
            branch: { type: 'string' },
            triggerMode: { type: 'string', enum: ['push', 'tag', 'schedule', 'manual'] },
            autoBumpVersion: { type: 'boolean' },
            rolloutPct: { type: 'integer', enum: [10, 25, 50, 100] },
            appDomain: { type: 'string' },
            configTab: { type: 'string', enum: ['github', 'eas', 'fastlane'] },
            runDryRun: { type: 'boolean' },
            openTab: { type: 'string', enum: ['output', 'quality', 'gates'] },
            appName: { type: 'string' },
            bundleId: { type: 'string' },
          },
        },
        implementedSummary: {
          type: 'array',
          items: { type: 'string' },
          description: 'Short bullet labels describing each action implemented in the UI.',
        },
      },
      required: ['reply', 'actions', 'implementedSummary'],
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
        res.status(502).json({ error: 'The agent returned an empty response. Please try again.' });
        return;
      }

      const parsed = JSON.parse(rawJson) as {
        reply?: unknown;
        actions?: Record<string, unknown>;
        implementedSummary?: unknown;
      };

      const reply = typeof parsed.reply === 'string' && parsed.reply.trim()
        ? parsed.reply.trim()
        : 'I reviewed your request.';

      const rawActions = parsed.actions && typeof parsed.actions === 'object' ? parsed.actions : {};
      const validTargets = new Set(['google-play', 'apple-testflight', 'eas-both', 'simulator']);
      const validEnvs = new Set(['internal', 'production']);
      const validTriggers = new Set(['push', 'tag', 'schedule', 'manual']);
      const validRollouts = new Set([10, 25, 50, 100]);
      const validConfigTabs = new Set(['github', 'eas', 'fastlane']);
      const validOpenTabs = new Set(['output', 'quality', 'gates']);

      const cleanActions: Record<string, unknown> = {};
      if (typeof rawActions.target === 'string' && validTargets.has(rawActions.target)) {
        cleanActions.target = rawActions.target;
      }
      if (typeof rawActions.env === 'string' && validEnvs.has(rawActions.env)) {
        cleanActions.env = rawActions.env;
      }
      if (typeof rawActions.destination === 'string' && rawActions.destination.trim()) {
        cleanActions.destination = rawActions.destination.trim().slice(0, 180);
      }
      if (typeof rawActions.autoDeployEnabled === 'boolean') {
        cleanActions.autoDeployEnabled = rawActions.autoDeployEnabled;
      }
      if (typeof rawActions.branch === 'string' && rawActions.branch.trim()) {
        cleanActions.branch = rawActions.branch.trim().replace(/\s+/g, '-').slice(0, 80);
      }
      if (typeof rawActions.triggerMode === 'string' && validTriggers.has(rawActions.triggerMode)) {
        cleanActions.triggerMode = rawActions.triggerMode;
      }
      if (typeof rawActions.autoBumpVersion === 'boolean') {
        cleanActions.autoBumpVersion = rawActions.autoBumpVersion;
      }
      if (typeof rawActions.rolloutPct === 'number' && validRollouts.has(rawActions.rolloutPct)) {
        cleanActions.rolloutPct = rawActions.rolloutPct;
      }
      if (typeof rawActions.appDomain === 'string' && rawActions.appDomain.trim()) {
        cleanActions.appDomain = rawActions.appDomain
          .trim()
          .replace(/^https?:\/\//i, '')
          .replace(/\/+$/, '')
          .slice(0, 140);
      }
      if (typeof rawActions.configTab === 'string' && validConfigTabs.has(rawActions.configTab)) {
        cleanActions.configTab = rawActions.configTab;
      }
      if (rawActions.runDryRun === true) {
        cleanActions.runDryRun = true;
      }
      if (typeof rawActions.openTab === 'string' && validOpenTabs.has(rawActions.openTab)) {
        cleanActions.openTab = rawActions.openTab;
      }
      if (typeof rawActions.appName === 'string' && rawActions.appName.trim()) {
        cleanActions.appName = rawActions.appName.trim().slice(0, 80);
      }
      if (typeof rawActions.bundleId === 'string' && /^[a-zA-Z0-9._-]+$/.test(rawActions.bundleId.trim())) {
        cleanActions.bundleId = rawActions.bundleId.trim().slice(0, 120);
      }

      const implementedSummary = Array.isArray(parsed.implementedSummary)
        ? parsed.implementedSummary
            .filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
            .slice(0, 12)
        : [];

      if (Object.keys(cleanActions).length > 0) {
        logActivity(
          'Store Deploy Agent applied changes',
          `${safeContext.bundleId} · ${implementedSummary.length || Object.keys(cleanActions).length} update(s)`,
          'deploy',
          'Store Deploy Agent'
        );
        persistState();
      }

      res.json({
        reply,
        actions: cleanActions,
        implementedSummary,
        timestamp: new Date().toISOString(),
      });
    } catch (err: any) {
      const msg = err?.message || 'Failed to reach the Store Deploy Agent.';
      const status = Number(err?.status ?? 502);
      res.status(status >= 400 && status < 600 ? status : 502).json({
        error: msg,
      });
    }
  });

  // AI-Powered Reference-Compliant Project Blueprint Generator for Multi-Agent Project Application
  app.post('/api/multi-agent/generate-blueprint', async (req: Request, res: Response) => {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      res.status(503).json({
        error: 'Gemini API key is not configured on the server. Please check Settings > Secrets to attach a key.',
      });
      return;
    }

    const body = req.body as {
      rawInput?: unknown;
      enabledIntegrations?: unknown;
    };

    const rawInput = typeof body.rawInput === 'string' ? body.rawInput.trim() : '';
    if (rawInput.length < 10 || rawInput.length > 12000) {
      res.status(400).json({ error: 'Please provide a project brief between 10 and 12,000 characters.' });
      return;
    }

    const enabledIntegrations = Array.isArray(body.enabledIntegrations)
      ? body.enabledIntegrations.filter((x): x is string => typeof x === 'string' && x.trim().length > 0).slice(0, 20)
      : [];

    const systemInstruction = `You are the OpenClaw Multi-Agent Project Application Architect inside ElFabriX.

YOUR MANDATORY COMPLIANCE RULES (Structure & Content Style Compliance):
1. FOLLOW THE REFERENCE STRUCTURE: Replicate the exact OpenClaw Multi-Agent Project Application structure, sequence of sections, headings, subheadings, organization, and level of detail from beginning to end:
   - Main Agent + 7 specialist agents: office-director, office-researcher, office-architect, office-builder, office-assessor, office-publisher, office-deployer.
   - 10-stage workflow pipeline ending with Gate #8 Human Release Approval before Production deployment.
   - AC1 through AC8 acceptance criteria with testable requirements, edge-case coverage, and assigned specialist owner.
   - All 7 workspace artifacts: workspace/01_plan.md, workspace/02_research.md, workspace/03_design.md, workspace/04_build_notes.md, workspace/05_assessment.md, workspace/06_handover.md, workspace/07_deploy_manifest.json.
   - Enhanced Specification MUST use these exact section headers in order:
     "Title: <Project Title>"
     "Executive Summary:"
     "Standardized Requirements:"
     "Technical Specifications (OpenClaw Context):"
     "Acceptance Criteria & Guardrails:"
     "AI Recommendations (Clearly Labeled — Optional):"
2. MAINTAIN THE CONTENT STYLE: Crisp, authoritative, technical, testable sentences. Short operational steps, explicit safety guardrails, exact schemas/commands, zero hype, zero placeholders like "TBD".
3. PRESERVE THE COMPLETE FRAMEWORK: Include all 8 ACs (AC1–AC8), all 7 workspace artifacts, and tailored first assignments for ALL 7 OpenClaw specialist agent IDs (office-director, office-researcher, office-architect, office-builder, office-assessor, office-publisher, office-deployer).
4. ADAPT 100% TO THE USER'S PROJECT: Do NOT copy the reference "Inquiry Desk", "sample_inquiries.csv", "rules.json", "templates.json", "OutboxSender", or "TelegramSender" content unless the user's brief specifically asks for them! Independently develop original entities, schemas, workflow states, package layout, test cases, env variable placeholders (no real secrets!), rollback command, and operational instructions strictly tailored to the user's submitted project.
5. CONSISTENCY FROM BEGINNING TO END: The projectTitle, primaryRuntime, dataModelSummary, workflowStates, packageLayout, AC1–AC8, artifacts, envTemplate, rollbackCommand, and all 7 specialist assignments must be mutually consistent and reference the exact same entities, module names, and terminology throughout.
6. Output strictly valid JSON matching the schema.`;

    const promptText = [
      'USER SUBMITTED PROJECT BRIEF:',
      rawInput,
      '',
      enabledIntegrations.length > 0
        ? `CURRENTLY ENABLED OPTIONAL INTEGRATIONS:\n${enabledIntegrations.map((i) => `- ${i}`).join('\n')}`
        : 'CURRENTLY ENABLED OPTIONAL INTEGRATIONS: Recommend appropriate project-specific options.',
      '',
      'Generate the complete, original, project-specific OpenClaw Multi-Agent Project Application blueprint mirroring the reference structure and technical writing style from start to finish.',
    ].join('\n');

    const schema = {
      type: 'object',
      properties: {
        projectTitle: { type: 'string', description: 'Concise official project title matching the user brief' },
        projectSlug: { type: 'string', description: 'Lowercase kebab-case slug derived from projectTitle' },
        projectSummary: { type: 'string', description: 'One concise paragraph executive summary in reference style' },
        primaryRuntime: { type: 'string', description: 'Recommended runtime/stack tailored to the user project' },
        dataModelSummary: { type: 'string', description: 'Primary tables/entities/collections schema summary line' },
        workflowStates: { type: 'string', description: 'Arrow-separated lifecycle state sequence, e.g. draft -> queued -> approved -> completed' },
        packageLayout: { type: 'string', description: 'Concise source module layout tailored to the project' },
        enhancedSpec: {
          type: 'string',
          description: 'Full multi-section specification using the exact headers: Title:, Executive Summary:, Standardized Requirements:, Technical Specifications (OpenClaw Context):, Acceptance Criteria & Guardrails:, AI Recommendations (Clearly Labeled — Optional):',
        },
        acceptanceCriteria: {
          type: 'array',
          description: 'Exactly 8 acceptance criteria (AC1 through AC8)',
          items: {
            type: 'object',
            properties: {
              id: { type: 'string', description: 'AC1..AC8' },
              category: { type: 'string' },
              requirement: { type: 'string' },
              testCoverage: { type: 'string', description: 'Concrete edge cases and negative tests' },
              owner: {
                type: 'string',
                enum: [
                  'office-director',
                  'office-researcher',
                  'office-architect',
                  'office-builder',
                  'office-assessor',
                  'office-publisher',
                  'office-deployer',
                ],
              },
            },
            required: ['id', 'category', 'requirement', 'testCoverage', 'owner'],
          },
        },
        artifacts: {
          type: 'object',
          properties: {
            planMd: { type: 'string', description: 'Full markdown body for workspace/01_plan.md' },
            researchMd: { type: 'string', description: 'Full markdown body for workspace/02_research.md' },
            designMd: { type: 'string', description: 'Full markdown body for workspace/03_design.md' },
            buildNotesMd: { type: 'string', description: 'Full markdown body for workspace/04_build_notes.md' },
            assessmentMd: { type: 'string', description: 'Full markdown body for workspace/05_assessment.md' },
            handoverMd: { type: 'string', description: 'Full markdown body for workspace/06_handover.md' },
            deployManifestNote: { type: 'string', description: 'Concise operational note for workspace/07_deploy_manifest.json' },
          },
          required: ['planMd', 'researchMd', 'designMd', 'buildNotesMd', 'assessmentMd', 'handoverMd', 'deployManifestNote'],
        },
        rollbackCommand: { type: 'string', description: 'Concrete rollback CLI command tailored to the project stack' },
        envTemplate: { type: 'string', description: 'Clean .env.example template with empty secret placeholders only' },
        specialistAssignments: {
          type: 'object',
          properties: {
            'office-director': { type: 'string' },
            'office-researcher': { type: 'string' },
            'office-architect': { type: 'string' },
            'office-builder': { type: 'string' },
            'office-assessor': { type: 'string' },
            'office-publisher': { type: 'string' },
            'office-deployer': { type: 'string' },
          },
          required: [
            'office-director',
            'office-researcher',
            'office-architect',
            'office-builder',
            'office-assessor',
            'office-publisher',
            'office-deployer',
          ],
        },
      },
      required: [
        'projectTitle',
        'projectSlug',
        'projectSummary',
        'primaryRuntime',
        'dataModelSummary',
        'workflowStates',
        'packageLayout',
        'enhancedSpec',
        'acceptanceCriteria',
        'artifacts',
        'rollbackCommand',
        'envTemplate',
        'specialistAssignments',
      ],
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
        res.status(502).json({ error: 'The AI returned an empty blueprint response. Please try again.' });
        return;
      }

      const parsed = JSON.parse(rawJson);
      if (!parsed || typeof parsed !== 'object' || !parsed.projectTitle || !parsed.enhancedSpec) {
        res.status(502).json({ error: 'The AI response did not match the expected Multi-Agent blueprint structure.' });
        return;
      }

      logActivity(
        'Tailored Multi-Agent blueprint generated',
        `${String(parsed.projectTitle).slice(0, 60)} · ${Array.isArray(parsed.acceptanceCriteria) ? parsed.acceptanceCriteria.length : 8} ACs`,
        'route',
        'Main Agent'
      );
      persistState();

      res.json({
        source: 'gemini',
        model: 'gemini-helium',
        generatedAt: new Date().toISOString(),
        ...parsed,
      });
    } catch (err: any) {
      const msg = err?.message || 'Failed to generate tailored project blueprint.';
      const status = Number(err?.status ?? 502);
      res.status(status >= 400 && status < 600 ? status : 502).json({
        error: msg,
      });
    }
  });

  // Helper: validate public http/https URLs before passing to url_context or storing citations
  const toSafePublicHttpUrl = (raw: string): string | null => {
    try {
      const parsed = new URL(raw.trim());
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
      if (parsed.username || parsed.password) return null;
      const host = parsed.hostname.toLowerCase();
      if (
        host === 'localhost' ||
        host.endsWith('.localhost') ||
        host.endsWith('.local') ||
        host === '0.0.0.0' ||
        host === '::1' ||
        /^127\./.test(host) ||
        /^10\./.test(host) ||
        /^192\.168\./.test(host) ||
        /^169\.254\./.test(host) ||
        /^172\.(1[6-9]|2\d|3[01])\./.test(host) ||
        /^\[?(fe80:|fc|fd|::)/i.test(host)
      ) {
        return null;
      }
      return parsed.toString();
    } catch {
      return null;
    }
  };

  // Dedicated Project Scout Agent: searches & scrapes the web for unique or hybrid Multi-Agent projects
  app.post('/api/multi-agent/scout-projects', async (req: Request, res: Response) => {
    const apiKey = process.env.GEMINI_API_KEY2;
    if (!apiKey) {
      res.status(503).json({
        error: 'GEMINI_API_KEY2 is not configured on the server. Please add GEMINI_API_KEY2 in Settings > Secrets.',
      });
      return;
    }

    const body = req.body as {
      query?: unknown;
      mode?: unknown;
      count?: unknown;
      targetUrls?: unknown;
      existingNames?: unknown;
    };

    const query = typeof body.query === 'string' ? body.query.trim().slice(0, 300) : '';
    const mode: 'mixed' | 'unique' | 'hybrid' =
      body.mode === 'unique' || body.mode === 'hybrid' ? body.mode : 'mixed';
    const rawCount = typeof body.count === 'number' ? Math.round(body.count) : 3;
    const count = Math.min(5, Math.max(1, Number.isFinite(rawCount) ? rawCount : 3));

    const safeTargetUrls = Array.isArray(body.targetUrls)
      ? Array.from(
          new Set(
            body.targetUrls
              .filter((u): u is string => typeof u === 'string')
              .map(toSafePublicHttpUrl)
              .filter((u): u is string => Boolean(u))
          )
        ).slice(0, 8)
      : [];

    const existingNames = Array.isArray(body.existingNames)
      ? body.existingNames
          .filter((n): n is string => typeof n === 'string' && n.trim().length > 0)
          .map((n) => n.trim().slice(0, 100))
          .slice(0, 60)
      : [];

    const ai = getGeminiClient(apiKey);

    const retryOnTransient = async <T,>(fn: () => Promise<T>): Promise<T> => {
      try {
        return await fn();
      } catch (firstErr: any) {
        const status = Number(firstErr?.status ?? firstErr?.code ?? 0);
        if (status === 429 || (status >= 500 && status < 600)) {
          await new Promise((resolve) => setTimeout(resolve, 900));
          return await fn();
        }
        throw firstErr;
      }
    };

    try {
      // Step 1: Search the live web & scrape any target URLs using Google Search + URL Context
      const researchTools: Array<{ type: 'google_search' } | { type: 'url_context' }> = [
        { type: 'google_search' },
        ...(safeTargetUrls.length > 0 ? [{ type: 'url_context' as const }] : []),
      ];

      const searchTopic =
        query ||
        'innovative real-world multi-agent AI applications, autonomous agent workflows, open-source multi-agent systems GitHub CrewAI AutoGen LangGraph OpenClaw';

      const researchPrompt = [
        `Search the web thoroughly for real, current multi-agent AI projects, architectures, open-source repositories, and workflow patterns related to: ${searchTopic}.`,
        safeTargetUrls.length > 0
          ? `\nAlso read and scrape key project ideas, features, and multi-agent architectures from these specific web pages:\n${safeTargetUrls.map((u) => `- ${u}`).join('\n')}`
          : '',
        `\nFocus on extracting concrete project concepts, multi-agent roles, real-world problems solved, data sources, orchestration patterns, and hybrid combinations that could unite two or more distinct multi-agent systems.`,
        `Summarize at least ${Math.max(4, count + 2)} distinct findings with specific technical details and source references.`,
      ]
        .filter(Boolean)
        .join('\n');

      const researchInteraction = await retryOnTransient(() =>
        ai.interactions.create({
          model: 'gemini-helium',
          system_instruction:
            'You are the Project Scout Web Researcher. Search the live web and extract concrete, verifiable details about multi-agent AI applications, open-source projects, workflows, and integration patterns. Cite sources accurately and focus on distinctive, buildable ideas.',
          input: researchPrompt,
          tools: researchTools,
          store: false,
        })
      );

      const researchSummary = researchInteraction.output_text?.trim() || '';
      const sourcesByUrl = new Map<string, { title: string; url: string }>();

      for (const step of researchInteraction.steps ?? []) {
        if (step.type === 'model_output') {
          for (const block of step.content ?? []) {
            if (block.type === 'text') {
              for (const ann of block.annotations ?? []) {
                if (ann.type === 'url_citation' && ann.url) {
                  const safeUrl = toSafePublicHttpUrl(ann.url);
                  if (safeUrl && !sourcesByUrl.has(safeUrl)) {
                    const hostFallback = (() => {
                      try {
                        return new URL(safeUrl).hostname.replace(/^www\./, '');
                      } catch {
                        return 'Web Source';
                      }
                    })();
                    sourcesByUrl.set(safeUrl, {
                      url: safeUrl,
                      title: (ann.title || hostFallback).trim().slice(0, 100),
                    });
                  }
                }
              }
            }
          }
        }
      }

      // Ensure user-provided URLs that were scraped appear if citations missed them
      for (const u of safeTargetUrls) {
        if (!sourcesByUrl.has(u)) {
          try {
            sourcesByUrl.set(u, { url: u, title: new URL(u).hostname.replace(/^www\./, '') });
          } catch {
            // ignore
          }
        }
      }

      const webSources = Array.from(sourcesByUrl.values()).slice(0, 16);

      if (!researchSummary && webSources.length === 0) {
        res.status(502).json({
          error: 'Web search returned no usable multi-agent project findings. Try broadening your topic.',
        });
        return;
      }

      // Step 2: Synthesize unique projects and/or hybrid combinations into strict JSON with rich descriptions
      const modeRule =
        mode === 'unique'
          ? `Every single suggested project MUST have kind: "unique" — a standalone, original multi-agent application concept.`
          : mode === 'hybrid'
          ? `Every single suggested project MUST have kind: "hybrid" — a creative combination merging 2 or 3 distinct multi-agent applications into one cohesive platform (populate combinedFrom with the exact source application concepts combined).`
          : `Include a smart mix of both kind: "unique" standalone innovations AND kind: "hybrid" combinations uniting 2 or 3 different multi-agent applications (populate combinedFrom whenever kind is "hybrid").`;

      const synthesisSchema = {
        type: 'object',
        properties: {
          searchSummary: {
            type: 'string',
            description: 'One concise sentence summarizing what trends/sources were scraped from the web.',
          },
          projects: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                name: { type: 'string', description: 'Crisp, memorable project name (3-60 chars)' },
                kind: { type: 'string', enum: ['unique', 'hybrid'] },
                description: {
                  type: 'string',
                  description:
                    'Detailed 2-4 sentence description explaining the problem solved, how the multi-agent team collaborates, key workflow, and real-world value.',
                },
                combinedFrom: {
                  type: 'array',
                  items: { type: 'string' },
                  description: 'For hybrid projects, list 2-3 source multi-agent application patterns combined. Empty array for unique projects.',
                },
                workflowName: { type: 'string', description: 'Concise orchestration pipeline name (e.g. Triage -> Verify -> Escalate)' },
                suggestedAgents: {
                  type: 'array',
                  items: { type: 'string' },
                  description: '3-5 concise specialist agent roles involved in this project',
                },
                estimatedBudgetUsd: {
                  type: 'integer',
                  description: 'Realistic monthly operational budget in USD (between 400 and 5000)',
                },
                sourceUrls: {
                  type: 'array',
                  items: { type: 'string' },
                  description: '1-3 relevant URLs copied verbatim from the provided WEB SOURCES list.',
                },
              },
              required: [
                'name',
                'kind',
                'description',
                'combinedFrom',
                'workflowName',
                'suggestedAgents',
                'estimatedBudgetUsd',
                'sourceUrls',
              ],
            },
          },
        },
        required: ['searchSummary', 'projects'],
      };

      const synthesisInput = [
        `USER SEARCH FOCUS: ${query || 'Open discovery across emerging multi-agent AI applications'}`,
        `REQUESTED PROJECT COUNT: Exactly ${count} projects`,
        `MODE RULE: ${modeRule}`,
        existingNames.length > 0
          ? `EXISTING PROJECTS IN PORTFOLIO (DO NOT DUPLICATE OR CLOSELY REPHRASE):\n${existingNames.map((n) => `- ${n}`).join('\n')}`
          : '',
        '',
        'LIVE WEB RESEARCH & SCRAPED FINDINGS:',
        researchSummary.slice(0, 14000),
        '',
        webSources.length > 0
          ? `VERIFIED WEB SOURCES (copy relevant URLs verbatim into sourceUrls):\n${webSources.map((s) => `- ${s.title}: ${s.url}`).join('\n')}`
          : 'VERIFIED WEB SOURCES: None attached.',
        '',
        `Return strictly valid JSON with exactly ${count} projects. Every project MUST include a clear, substantive description (2-4 sentences).`,
      ]
        .filter(Boolean)
        .join('\n');

      const synthesisInteraction = await retryOnTransient(() =>
        ai.interactions.create({
          model: 'gemini-helium',
          system_instruction:
            'You are the Project Scout Agent for an OpenClaw Multi-Agent Project Application studio. Synthesize live web research into buildable, distinctive multi-agent project proposals. Never duplicate existing portfolio projects. Never invent fake URLs—only cite URLs present in the VERIFIED WEB SOURCES list.',
          input: synthesisInput,
          store: false,
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: synthesisSchema,
          },
        })
      );

      const rawJson = synthesisInteraction.output_text?.trim();
      if (!rawJson) {
        res.status(502).json({ error: 'Project Scout returned an empty synthesis response. Please try again.' });
        return;
      }

      const parsed = JSON.parse(rawJson) as {
        searchSummary?: string;
        projects?: Array<{
          name?: string;
          kind?: string;
          description?: string;
          combinedFrom?: string[];
          workflowName?: string;
          suggestedAgents?: string[];
          estimatedBudgetUsd?: number;
          sourceUrls?: string[];
        }>;
      };

      const validSourceMap = new Map(webSources.map((s) => [s.url, s]));
      const existingLower = new Set(existingNames.map((n) => n.toLowerCase()));

      const sanitizedProjects = (Array.isArray(parsed.projects) ? parsed.projects : [])
        .map((p, idx) => {
          const name = typeof p.name === 'string' ? p.name.trim().slice(0, 80) : '';
          const description = typeof p.description === 'string' ? p.description.trim() : '';
          if (!name || !description || existingLower.has(name.toLowerCase())) return null;
          existingLower.add(name.toLowerCase());

          const kind: 'unique' | 'hybrid' =
            mode === 'unique'
              ? 'unique'
              : mode === 'hybrid'
              ? 'hybrid'
              : p.kind === 'hybrid'
              ? 'hybrid'
              : 'unique';

          const combinedFrom = Array.isArray(p.combinedFrom)
            ? p.combinedFrom.filter((c): c is string => typeof c === 'string' && c.trim().length > 0).slice(0, 4)
            : [];

          const suggestedAgents = Array.isArray(p.suggestedAgents)
            ? p.suggestedAgents.filter((a): a is string => typeof a === 'string' && a.trim().length > 0).slice(0, 6)
            : [];

          const citedSources = (Array.isArray(p.sourceUrls) ? p.sourceUrls : [])
            .map((u) => (typeof u === 'string' ? toSafePublicHttpUrl(u) : null))
            .filter((u): u is string => Boolean(u && validSourceMap.has(u)))
            .map((u) => validSourceMap.get(u!)!)
            .slice(0, 3);

          const fallbackSources =
            citedSources.length > 0 ? citedSources : webSources.slice(0, 2);

          const budget =
            typeof p.estimatedBudgetUsd === 'number' && Number.isFinite(p.estimatedBudgetUsd)
              ? Math.min(8000, Math.max(400, Math.round(p.estimatedBudgetUsd / 50) * 50))
              : 1400;

          return {
            id: `scout-${Date.now()}-${idx}`,
            name,
            kind,
            description,
            combinedFrom,
            workflowName:
              typeof p.workflowName === 'string' && p.workflowName.trim()
                ? p.workflowName.trim().slice(0, 80)
                : 'Scout -> Orchestrate -> Verify',
            suggestedAgents,
            estimatedBudgetUsd: budget,
            sourceUrls: fallbackSources,
          };
        })
        .filter((x): x is NonNullable<typeof x> => Boolean(x))
        .slice(0, count);

      if (sanitizedProjects.length === 0) {
        res.status(502).json({
          error: 'Could not generate new unique projects outside your current list. Try a different topic.',
        });
        return;
      }

      logActivity(
        'Project Scout scraped & suggested projects',
        `${sanitizedProjects.length} ${mode} suggestion(s) from ${webSources.length} web source(s)`,
        'route',
        'Project Scout'
      );
      persistState();

      res.json({
        searchedAt: new Date().toISOString(),
        query: query || 'Open multi-agent project discovery',
        mode,
        searchSummary:
          typeof parsed.searchSummary === 'string' && parsed.searchSummary.trim()
            ? parsed.searchSummary.trim()
            : `Scraped ${webSources.length} live web source(s) to synthesize ${sanitizedProjects.length} multi-agent project suggestions.`,
        webSources,
        projects: sanitizedProjects,
      });
    } catch (err: any) {
      const msg = err?.message || 'Project Scout failed to search and synthesize projects.';
      const status = Number(err?.status ?? 502);
      res.status(status >= 400 && status < 600 ? status : 502).json({
        error: msg,
      });
    }
  });

  // Separate Single-Agent Discovery Scout: searches & scrapes the live web for unique autonomous agents
  // or hybrid combinations of multiple multi-agent apps consolidated into ONE cohesive Agent
  app.post('/api/single-agent/scout-agents', async (req: Request, res: Response) => {
    const apiKey = process.env.GEMINI_API_KEY2 || process.env.GEMINI_API_KEY;
    if (!apiKey) {
      res.status(503).json({
        error:
          'No Gemini API key is configured on the server. Please add GEMINI_API_KEY or GEMINI_API_KEY2 in Settings > Secrets.',
      });
      return;
    }

    const body = req.body as {
      query?: unknown;
      mode?: unknown;
      focus?: unknown;
      count?: unknown;
      targetUrls?: unknown;
      existingNames?: unknown;
    };

    const query = typeof body.query === 'string' ? body.query.trim().slice(0, 300) : '';
    const focus = typeof body.focus === 'string' ? body.focus.trim().slice(0, 80) : '';
    const mode: 'mixed' | 'unique' | 'hybrid' =
      body.mode === 'unique' || body.mode === 'hybrid' ? body.mode : 'mixed';
    const rawCount = typeof body.count === 'number' ? Math.round(body.count) : 3;
    const count = Math.min(5, Math.max(1, Number.isFinite(rawCount) ? rawCount : 3));

    const safeTargetUrls = Array.isArray(body.targetUrls)
      ? Array.from(
          new Set(
            body.targetUrls
              .filter((u): u is string => typeof u === 'string')
              .map(toSafePublicHttpUrl)
              .filter((u): u is string => Boolean(u))
          )
        ).slice(0, 8)
      : [];

    const existingNames = Array.isArray(body.existingNames)
      ? body.existingNames
          .filter((n): n is string => typeof n === 'string' && n.trim().length > 0)
          .map((n) => n.trim().slice(0, 100))
          .slice(0, 60)
      : [];

    const ai = getGeminiClient(apiKey);

    const retryOnTransient = async <T,>(fn: () => Promise<T>): Promise<T> => {
      try {
        return await fn();
      } catch (firstErr: any) {
        const status = Number(firstErr?.status ?? firstErr?.code ?? 0);
        if (status === 429 || (status >= 500 && status < 600)) {
          await new Promise((resolve) => setTimeout(resolve, 900));
          return await fn();
        }
        throw firstErr;
      }
    };

    try {
      const researchTools: Array<{ type: 'google_search' } | { type: 'url_context' }> = [
        { type: 'google_search' },
        ...(safeTargetUrls.length > 0 ? [{ type: 'url_context' as const }] : []),
      ];

      const topicParts = [
        query ||
          'autonomous single-agent AI tools, open-source agent projects GitHub, and multi-agent AI apps that can be consolidated into one unified autonomous agent',
        focus ? `focus area: ${focus}` : '',
      ].filter(Boolean);

      const researchPrompt = [
        `Search the live web thoroughly for real, current autonomous AI agent projects, open-source repositories, and multi-agent workflow systems related to: ${topicParts.join(' | ')}.`,
        safeTargetUrls.length > 0
          ? `\nAlso read and scrape concrete capabilities, tools, memory patterns, and workflows from these specific web pages:\n${safeTargetUrls.map((u) => `- ${u}`).join('\n')}`
          : '',
        `\nEvaluate BOTH:`,
        `1. Unique standalone single-agent projects worth running as one autonomous runtime.`,
        `2. Hybrid combinations of 2–3 distinct multi-agent apps whose roles can be unified and integrated inside ONE cohesive single Agent (shared memory, single tool-calling loop, internal planner/critic pass).`,
        `Summarize at least ${Math.max(4, count + 2)} distinct findings with concrete technical details and source links.`,
      ]
        .filter(Boolean)
        .join('\n');

      const researchInteraction = await retryOnTransient(() =>
        ai.interactions.create({
          model: 'gemini-helium',
          system_instruction:
            'You are the Agent Discovery Scout Web Researcher. Search and scrape the live web for autonomous AI agent projects and multi-agent systems that can be integrated into a single cohesive Agent runtime. Cite sources accurately and focus on practical, buildable ideas.',
          input: researchPrompt,
          tools: researchTools,
          store: false,
        })
      );

      const researchSummary = researchInteraction.output_text?.trim() || '';
      const sourcesByUrl = new Map<string, { title: string; url: string }>();

      for (const step of researchInteraction.steps ?? []) {
        if (step.type === 'model_output') {
          for (const block of step.content ?? []) {
            if (block.type === 'text') {
              for (const ann of block.annotations ?? []) {
                if (ann.type === 'url_citation' && ann.url) {
                  const safeUrl = toSafePublicHttpUrl(ann.url);
                  if (safeUrl && !sourcesByUrl.has(safeUrl)) {
                    const hostFallback = (() => {
                      try {
                        return new URL(safeUrl).hostname.replace(/^www\./, '');
                      } catch {
                        return 'Web Source';
                      }
                    })();
                    sourcesByUrl.set(safeUrl, {
                      url: safeUrl,
                      title: (ann.title || hostFallback).trim().slice(0, 100),
                    });
                  }
                }
              }
            }
          }
        }
      }

      for (const u of safeTargetUrls) {
        if (!sourcesByUrl.has(u)) {
          try {
            sourcesByUrl.set(u, { url: u, title: new URL(u).hostname.replace(/^www\./, '') });
          } catch {
            // ignore
          }
        }
      }

      const webSources = Array.from(sourcesByUrl.values()).slice(0, 16);

      if (!researchSummary && webSources.length === 0) {
        res.status(502).json({
          error:
            'Web search returned no usable autonomous agent findings. Try broadening your topic or adding a target URL.',
        });
        return;
      }

      const modeRule =
        mode === 'unique'
          ? `Every proposal MUST have kind: "unique" — a standalone, original single autonomous Agent project.`
          : mode === 'hybrid'
          ? `Every proposal MUST have kind: "hybrid" — a hybrid combination merging 2 or 3 multi-agent apps into ONE single cohesive Agent (populate combinedFrom with the exact source multi-agent apps being unified).`
          : `Include a smart mix of BOTH kind: "unique" standalone single-agent innovations AND kind: "hybrid" combinations unifying 2 or 3 multi-agent apps into ONE cohesive Agent.`;

      const synthesisSchema = {
        type: 'object',
        properties: {
          searchSummary: {
            type: 'string',
            description:
              'One concise sentence summarizing what live web sources and consolidation patterns were scraped.',
          },
          agents: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                name: {
                  type: 'string',
                  description: 'Crisp single-agent application name (3-60 chars)',
                },
                kind: { type: 'string', enum: ['unique', 'hybrid'] },
                description: {
                  type: 'string',
                  description:
                    'Clear 2-4 sentence description explaining the problem solved, how the single autonomous Agent runs end-to-end, its tool loop, and real-world value.',
                },
                combinedFrom: {
                  type: 'array',
                  items: { type: 'string' },
                  description:
                    'For hybrid proposals, list 2-3 source multi-agent apps/patterns being unified into one Agent. Empty array for unique proposals.',
                },
                consolidationStrategy: {
                  type: 'string',
                  description:
                    'One concise sentence describing how multiple multi-agent roles collapse into one unified Agent (single loop, shared episodic memory, internal self-check).',
                },
                workflowName: {
                  type: 'string',
                  description:
                    'Concise single-agent loop label (e.g. Observe -> Plan -> Act -> Verify)',
                },
                suggestedCapabilities: {
                  type: 'array',
                  items: { type: 'string' },
                  description: '3-5 unified internal tools/skills absorbed by this single Agent',
                },
                estimatedBudgetUsd: {
                  type: 'integer',
                  description: 'Realistic monthly operational budget in USD (between 300 and 4500)',
                },
                sourceUrls: {
                  type: 'array',
                  items: { type: 'string' },
                  description:
                    '1-3 relevant URLs copied verbatim from the provided WEB SOURCES list.',
                },
              },
              required: [
                'name',
                'kind',
                'description',
                'combinedFrom',
                'consolidationStrategy',
                'workflowName',
                'suggestedCapabilities',
                'estimatedBudgetUsd',
                'sourceUrls',
              ],
            },
          },
        },
        required: ['searchSummary', 'agents'],
      };

      const synthesisInput = [
        `USER SEARCH FOCUS: ${query || 'Open discovery for unique single agents and multi-agent apps unified into one Agent'}`,
        focus ? `DOMAIN LENS: ${focus}` : '',
        `REQUESTED COUNT: Exactly ${count} proposals`,
        `MODE RULE: ${modeRule}`,
        existingNames.length > 0
          ? `EXISTING APPLICATIONS IN LIST (DO NOT DUPLICATE OR CLOSELY REPHRASE):\n${existingNames.map((n) => `- ${n}`).join('\n')}`
          : '',
        '',
        'LIVE WEB RESEARCH & SCRAPED FINDINGS:',
        researchSummary.slice(0, 14000),
        '',
        webSources.length > 0
          ? `VERIFIED WEB SOURCES (copy relevant URLs verbatim into sourceUrls):\n${webSources.map((s) => `- ${s.title}: ${s.url}`).join('\n')}`
          : 'VERIFIED WEB SOURCES: None attached.',
        '',
        `Return strictly valid JSON with exactly ${count} proposals designed to run as ONE integrated Agent. Every proposal MUST include a clear 2-4 sentence description and a concise consolidationStrategy.`,
      ]
        .filter(Boolean)
        .join('\n');

      const synthesisInteraction = await retryOnTransient(() =>
        ai.interactions.create({
          model: 'gemini-helium',
          system_instruction:
            'You are the Agent Discovery Scout for the Single Autonomous Agent studio. Synthesize live web research into buildable, distinctive single-agent applications—including hybrid combinations that unify multiple multi-agent apps into ONE cohesive Agent. Never duplicate existing portfolio items. Never invent fake URLs—only cite URLs present in the VERIFIED WEB SOURCES list.',
          input: synthesisInput,
          store: false,
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: synthesisSchema,
          },
        })
      );

      const rawJson = synthesisInteraction.output_text?.trim();
      if (!rawJson) {
        res.status(502).json({
          error: 'Agent Discovery Scout returned an empty synthesis response. Please try again.',
        });
        return;
      }

      const parsed = JSON.parse(rawJson) as {
        searchSummary?: string;
        agents?: Array<{
          name?: string;
          kind?: string;
          description?: string;
          combinedFrom?: string[];
          consolidationStrategy?: string;
          workflowName?: string;
          suggestedCapabilities?: string[];
          estimatedBudgetUsd?: number;
          sourceUrls?: string[];
        }>;
      };

      const validSourceMap = new Map(webSources.map((s) => [s.url, s]));
      const existingLower = new Set(existingNames.map((n) => n.toLowerCase()));

      const sanitizedAgents = (Array.isArray(parsed.agents) ? parsed.agents : [])
        .map((p, idx) => {
          const name = typeof p.name === 'string' ? p.name.trim().slice(0, 80) : '';
          const description = typeof p.description === 'string' ? p.description.trim() : '';
          if (!name || !description || existingLower.has(name.toLowerCase())) return null;
          existingLower.add(name.toLowerCase());

          const kind: 'unique' | 'hybrid' =
            mode === 'unique'
              ? 'unique'
              : mode === 'hybrid'
              ? 'hybrid'
              : p.kind === 'hybrid'
              ? 'hybrid'
              : 'unique';

          const combinedFrom = Array.isArray(p.combinedFrom)
            ? p.combinedFrom
                .filter((c): c is string => typeof c === 'string' && c.trim().length > 0)
                .map((c) => c.trim().slice(0, 80))
                .slice(0, 4)
            : [];

          const suggestedCapabilities = Array.isArray(p.suggestedCapabilities)
            ? p.suggestedCapabilities
                .filter((c): c is string => typeof c === 'string' && c.trim().length > 0)
                .map((c) => c.trim().slice(0, 60))
                .slice(0, 6)
            : [];

          const citedSources = (Array.isArray(p.sourceUrls) ? p.sourceUrls : [])
            .map((u) => (typeof u === 'string' ? toSafePublicHttpUrl(u) : null))
            .filter((u): u is string => Boolean(u && validSourceMap.has(u)))
            .map((u) => validSourceMap.get(u!)!)
            .slice(0, 3);

          const fallbackSources =
            citedSources.length > 0 ? citedSources : webSources.slice(0, 2);

          const budget =
            typeof p.estimatedBudgetUsd === 'number' && Number.isFinite(p.estimatedBudgetUsd)
              ? Math.min(4500, Math.max(300, Math.round(p.estimatedBudgetUsd / 50) * 50))
              : 750;

          return {
            id: `agent-scout-${Date.now()}-${idx}`,
            name,
            kind,
            description,
            combinedFrom,
            consolidationStrategy:
              typeof p.consolidationStrategy === 'string' && p.consolidationStrategy.trim()
                ? p.consolidationStrategy.trim().slice(0, 260)
                : 'Consolidates planning, tool execution, memory, and self-verification inside one autonomous runtime loop.',
            workflowName:
              typeof p.workflowName === 'string' && p.workflowName.trim()
                ? p.workflowName.trim().slice(0, 80)
                : 'Observe -> Plan -> Execute -> Verify',
            suggestedCapabilities,
            estimatedBudgetUsd: budget,
            sourceUrls: fallbackSources,
          };
        })
        .filter((x): x is NonNullable<typeof x> => Boolean(x))
        .slice(0, count);

      if (sanitizedAgents.length === 0) {
        res.status(502).json({
          error:
            'Could not generate new unified agents outside your current list. Try a different topic or lens.',
        });
        return;
      }

      logActivity(
        'Agent Discovery Scout scraped & discovered agents',
        `${sanitizedAgents.length} ${mode} single-agent proposal(s) from ${webSources.length} web source(s)`,
        'route',
        'Agent Discovery Scout'
      );
      persistState();

      res.json({
        searchedAt: new Date().toISOString(),
        query: query || 'Autonomous single-agent discovery',
        mode,
        focus: focus || 'All Domains',
        searchSummary:
          typeof parsed.searchSummary === 'string' && parsed.searchSummary.trim()
            ? parsed.searchSummary.trim()
            : `Scraped ${webSources.length} live web source(s) to synthesize ${sanitizedAgents.length} unified single-agent proposal(s).`,
        webSources,
        agents: sanitizedAgents,
      });
    } catch (err: any) {
      const msg =
        err?.message || 'Agent Discovery Scout failed to search and synthesize single agents.';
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
      ...(typeof body.suggestedBy === 'string' && body.suggestedBy.trim()
        ? { suggestedBy: body.suggestedBy.trim().slice(0, 80) }
        : {}),
      ...(body.suggestionKind === 'unique' || body.suggestionKind === 'hybrid'
        ? { suggestionKind: body.suggestionKind }
        : {}),
      ...(Array.isArray(body.combinedFrom)
        ? {
            combinedFrom: body.combinedFrom
              .filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
              .map((x) => x.trim().slice(0, 80))
              .slice(0, 5),
          }
        : {}),
      ...(body.applicationType === 'single' ||
      body.applicationType === 'multi' ||
      body.applicationType === 'mobile'
        ? { applicationType: body.applicationType }
        : {}),
      ...(Array.isArray(body.sourceUrls)
        ? {
            sourceUrls: body.sourceUrls
              .filter(
                (s): s is { title: string; url: string } =>
                  Boolean(s && typeof s.url === 'string' && toSafePublicHttpUrl(s.url))
              )
              .map((s) => ({
                title:
                  typeof s.title === 'string' && s.title.trim()
                    ? s.title.trim().slice(0, 100)
                    : 'Web Source',
                url: toSafePublicHttpUrl(s.url)!,
              }))
              .slice(0, 5),
          }
        : {}),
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

  // ElFabriX Orb: Real AI instruction answering & multi-agent routing
  app.post('/api/elfabrix/orb', async (req: Request, res: Response) => {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      res.status(503).json({
        error: 'Gemini API key is not configured on the server. Please check Settings > Secrets to attach a key.',
      });
      return;
    }

    const body = req.body as {
      instruction?: unknown;
      targetAgent?: unknown;
      language?: unknown;
      history?: unknown;
      context?: Record<string, unknown>;
    };

    const instruction = typeof body.instruction === 'string' ? body.instruction.trim() : '';
    if (!instruction || instruction.length > 4000) {
      res.status(400).json({ error: 'Please provide an instruction between 1 and 4,000 characters.' });
      return;
    }

    const validTargets = new Set(['auto', 'all', 'admin', 'finance', 'marketing', 'it']);
    const targetAgent =
      typeof body.targetAgent === 'string' && validTargets.has(body.targetAgent)
        ? body.targetAgent
        : 'auto';

    const validLanguages = new Set(['English', 'Filipino', 'Taglish']);
    const language =
      typeof body.language === 'string' && validLanguages.has(body.language)
        ? body.language
        : 'Taglish';

    const rawHistory = Array.isArray(body.history) ? body.history.slice(-10) : [];
    const safeHistory = rawHistory
      .filter((item): item is { role: string; text: string } => {
        if (!item || typeof item !== 'object') return false;
        const rec = item as Record<string, unknown>;
        return (
          (rec.role === 'user' || rec.role === 'orb') &&
          typeof rec.text === 'string' &&
          rec.text.trim().length > 0
        );
      })
      .map((item) => ({
        role: item.role,
        text: item.text.trim().slice(0, 1200),
      }));

    const ctx = body.context && typeof body.context === 'object' ? body.context : {};
    const agentsSummary = Array.isArray(ctx.agents)
      ? ctx.agents.slice(0, 6).map((a: any) => ({
          id: typeof a?.id === 'string' ? a.id.slice(0, 20) : '',
          name: typeof a?.name === 'string' ? a.name.slice(0, 40) : '',
          status: typeof a?.status === 'string' ? a.status.slice(0, 20) : '',
          currentTask: typeof a?.currentTask === 'string' ? a.currentTask.slice(0, 180) : '',
          progress: typeof a?.progress === 'number' ? a.progress : 0,
        }))
      : [];
    const pendingList = Array.isArray(ctx.pendingApprovals)
      ? ctx.pendingApprovals.slice(0, 10).map((p: any) => ({
          action: typeof p?.requestedAction === 'string' ? p.requestedAction.slice(0, 140) : '',
          agent: typeof p?.requestingAgent === 'string' ? p.requestingAgent.slice(0, 40) : '',
          category: typeof p?.category === 'string' ? p.category.slice(0, 40) : '',
        }))
      : [];
    const scheduleList = Array.isArray(ctx.schedule)
      ? ctx.schedule.slice(0, 12).map((s: any) => ({
          title: typeof s?.title === 'string' ? s.title.slice(0, 120) : '',
          time: typeof s?.time === 'string' ? s.time.slice(0, 30) : '',
          completed: Boolean(s?.completed),
        }))
      : [];
    const currentTime = typeof ctx.manilaTime === 'string' ? ctx.manilaTime.slice(0, 80) : '';

    const systemInstruction = `You are the ElFabriX Command Center AI Orb speaking directly to Project Owner Sir Elmer (Developer & Chief Executive, Asia/Manila).

Response rules:
1. Language: Reply naturally in ${language}. Keep replies concise, crisp, warm, and voice-friendly (2 to 4 short sentences unless Sir Elmer asks for a detailed breakdown or list). No markdown bullets or asterisks inside "reply" so it sounds clean when spoken aloud.
2. Context honesty: Ground status answers strictly in the provided snapshot (note it reflects Phase 1 workspace data where applicable). Never invent external email contents, bank balances, live server telemetry, or claim to have actually sent an email, published a post, deleted files, bought anything, or accessed passwords.
3. Multi-agent routing: Assign relevant head agents exclusively from ["admin", "finance", "marketing", "it"]. If targetAgent is not "auto", respect Sir Elmer's selected target ("all" means all 4).
4. Approval policy (Section 9): If the instruction requests sending external messages/emails, posting/publishing publicly, deleting/removing files or records, making purchases/payments, changing system config/installing software, or accessing credentials/passwords/API keys, set requiresApproval=true, pick the matching approvalCategory, and tell Sir Elmer it has been queued in Pending Approvals for his explicit authorization.
5. Schedule updates: Only set scheduleAddition when Sir Elmer explicitly asks to add a reminder, briefing, meeting, or schedule item for today.
6. Output strictly valid JSON matching the schema.`;

    const promptText = [
      `CURRENT TIME (Asia/Manila): ${currentTime || 'Unknown'}`,
      `SELECTED TARGET AGENT: ${targetAgent}`,
      `HEAD AGENTS SNAPSHOT: ${JSON.stringify(agentsSummary)}`,
      `PENDING APPROVALS (${pendingList.length}): ${JSON.stringify(pendingList)}`,
      `TODAY'S SCHEDULE: ${JSON.stringify(scheduleList)}`,
      safeHistory.length
        ? `RECENT CONVERSATION:\n${safeHistory.map((m) => `${m.role === 'user' ? 'SIR ELMER' : 'ELFABRIX ORB'}: ${m.text}`).join('\n')}`
        : '',
      `SIR ELMER'S INSTRUCTION:\n${instruction}`,
    ]
      .filter(Boolean)
      .join('\n\n');

    const schema = {
      type: 'object',
      properties: {
        reply: { type: 'string' },
        assignedAgents: {
          type: 'array',
          items: { type: 'string', enum: ['admin', 'finance', 'marketing', 'it'] },
        },
        requiresApproval: { type: 'boolean' },
        approvalCategory: {
          type: 'string',
          enum: [
            'External Message',
            'Deletion',
            'Public Post',
            'Purchase',
            'Credential Access',
            'System Change',
          ],
        },
        actionSummary: { type: 'string' },
        shouldUpdateAgents: { type: 'boolean' },
        scheduleAddition: {
          type: 'object',
          properties: {
            title: { type: 'string' },
            time: { type: 'string' },
            kind: { type: 'string', enum: ['Event', 'Meeting', 'Reminder', 'Task'] },
          },
          required: ['title', 'time', 'kind'],
        },
      },
      required: ['reply', 'assignedAgents', 'requiresApproval', 'actionSummary', 'shouldUpdateAgents'],
    };

    const ai = getGeminiClient(apiKey);
    const runCall = async () =>
      ai.interactions.create({
        model: 'gemini-helium',
        system_instruction: systemInstruction,
        input: promptText,
        generation_config: { thinking_level: 'low' },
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
          await new Promise((resolve) => setTimeout(resolve, 800));
          interaction = await runCall();
        } else {
          throw firstErr;
        }
      }

      const rawJson = interaction.output_text?.trim();
      if (!rawJson) {
        res.status(502).json({ error: 'The Orb received an empty AI response. Please try again.' });
        return;
      }

      const parsed = JSON.parse(rawJson) as Record<string, any>;
      const validAgentSet = new Set(['admin', 'finance', 'marketing', 'it']);
      const validApprovalCats = new Set([
        'External Message',
        'Deletion',
        'Public Post',
        'Purchase',
        'Credential Access',
        'System Change',
      ]);

      const rawAssigned = Array.isArray(parsed.assignedAgents)
        ? parsed.assignedAgents.filter((a: unknown): a is string => typeof a === 'string' && validAgentSet.has(a))
        : [];
      const assignedAgents =
        targetAgent === 'all'
          ? ['admin', 'finance', 'marketing', 'it']
          : targetAgent !== 'auto' && validAgentSet.has(targetAgent)
            ? [targetAgent]
            : rawAssigned.length > 0
              ? rawAssigned
              : ['admin'];

      const requiresApproval = Boolean(parsed.requiresApproval);
      const approvalCategory =
        requiresApproval &&
        typeof parsed.approvalCategory === 'string' &&
        validApprovalCats.has(parsed.approvalCategory)
          ? parsed.approvalCategory
          : requiresApproval
            ? 'External Message'
            : undefined;

      let scheduleAddition: { title: string; time: string; kind: 'Event' | 'Meeting' | 'Reminder' | 'Task' } | undefined;
      if (parsed.scheduleAddition && typeof parsed.scheduleAddition === 'object') {
        const sa = parsed.scheduleAddition as Record<string, unknown>;
        const title = typeof sa.title === 'string' ? sa.title.trim().slice(0, 120) : '';
        const time = typeof sa.time === 'string' ? sa.time.trim().slice(0, 30) : '';
        const kind =
          sa.kind === 'Event' || sa.kind === 'Meeting' || sa.kind === 'Reminder' || sa.kind === 'Task'
            ? sa.kind
            : 'Reminder';
        if (title && time) {
          scheduleAddition = { title, time, kind };
        }
      }

      const reply =
        typeof parsed.reply === 'string' && parsed.reply.trim()
          ? parsed.reply.trim().slice(0, 2000)
          : 'Instruction received, Sir Elmer.';
      const actionSummary =
        typeof parsed.actionSummary === 'string' && parsed.actionSummary.trim()
          ? parsed.actionSummary.trim().slice(0, 160)
          : 'Answered Sir Elmer’s instruction.';

      logActivity('ElFabriX Orb answered', actionSummary, 'route', 'ElFabriX Orb');
      persistState();

      res.json({
        source: 'gemini',
        model: 'gemini-helium',
        reply,
        assignedAgents,
        requiresApproval,
        ...(approvalCategory ? { approvalCategory } : {}),
        actionSummary,
        shouldUpdateAgents: Boolean(parsed.shouldUpdateAgents),
        ...(scheduleAddition ? { scheduleAddition } : {}),
      });
    } catch (err: any) {
      const status = Number(err?.status ?? err?.code ?? 502);
      const message =
        status === 403 || status === 400
          ? 'Could not reach Gemini with the current API key. Please check Settings > Secrets.'
          : status === 429
            ? 'AI rate limit reached. Please wait a moment and try again.'
            : 'Unable to reach the ElFabriX Orb AI service right now. Please try again.';
      res.status(status >= 400 && status < 600 ? status : 502).json({ error: message });
    }
  });

  // ElFabriX Orb: Audio transcription fallback for browsers without Web Speech API
  app.post(
    '/api/elfabrix/orb/transcribe',
    express.json({ limit: '8mb' }),
    async (req: Request, res: Response) => {
      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey) {
        res.status(503).json({
          error: 'Gemini API key is not configured on the server. Please check Settings > Secrets to attach a key.',
        });
        return;
      }

      const body = req.body as { audioBase64?: unknown; mimeType?: unknown };
      const audioBase64 = typeof body.audioBase64 === 'string' ? body.audioBase64.trim() : '';
      const rawMime = typeof body.mimeType === 'string' ? body.mimeType.split(';')[0].trim().toLowerCase() : '';
      const allowedMimes = new Set([
        'audio/webm',
        'audio/mp4',
        'audio/ogg',
        'audio/wav',
        'audio/x-wav',
        'audio/mpeg',
        'audio/mp3',
      ]);
      const mimeType = allowedMimes.has(rawMime) ? (rawMime === 'audio/x-wav' ? 'audio/wav' : rawMime) : 'audio/webm';

      if (!audioBase64 || audioBase64.length < 100 || audioBase64.length > 7_000_000) {
        res.status(400).json({ error: 'Please record a short audio clip before sending.' });
        return;
      }

      try {
        const audioAi = getAudioGeminiClient(apiKey);
        const interaction = await audioAi.interactions.create({
          model: 'gemini-3.5-transcribe',
          input: [
            {
              type: 'audio',
              data: audioBase64,
              mime_type: mimeType,
            },
            {
              type: 'text',
              text: 'Transcribe the spoken instruction verbatim. Return only the spoken words.',
            },
          ],
          store: false,
        });

        const transcript = interaction.output_text?.trim() ?? '';
        res.json({ transcript });
      } catch (err: any) {
        const status = Number(err?.status ?? err?.code ?? 502);
        res.status(status >= 400 && status < 600 ? status : 502).json({
          error: 'Could not transcribe the voice clip. Try speaking again or typing your instruction.',
        });
      }
    }
  );

  // ElFabriX Orb: Natural spoken response (TTS returning WAV audio)
  app.post('/api/elfabrix/orb/speak', async (req: Request, res: Response) => {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      res.status(503).json({ error: 'Gemini API key is not configured on the server.' });
      return;
    }

    const body = req.body as { text?: unknown; language?: unknown };
    const text = typeof body.text === 'string' ? body.text.trim().slice(0, 1200) : '';
    if (!text) {
      res.status(400).json({ error: 'Missing text to speak.' });
      return;
    }

    const langCode = body.language === 'Filipino' ? 'fil-PH' : 'en-US';
    try {
      const audioAi = getAudioGeminiClient(apiKey);
      const interaction = await audioAi.interactions.create({
        model: 'gemini-3.8-flash-lite-tts',
        input: [
          {
            type: 'text',
            text,
            annotations: [
              {
                type: 'speech_metadata',
                style: 'Calm, confident, executive assistant tone',
              },
            ],
          },
        ],
        response_format: { type: 'audio' },
        generation_config: {
          speech_config: [
            {
              language: langCode,
              voice: 'Kore',
            },
          ],
        },
        store: false,
      });

      const audioData = interaction.output_audio?.data;
      if (!audioData) {
        res.status(502).json({ error: 'No audio returned from speech synthesizer.' });
        return;
      }

      res.json({
        audioBase64: audioData,
        mimeType: interaction.output_audio?.mime_type || 'audio/wav',
      });
    } catch (err: any) {
      const status = Number(err?.status ?? err?.code ?? 502);
      res.status(status >= 400 && status < 600 ? status : 502).json({
        error: 'Speech synthesis unavailable right now.',
      });
    }
  });

  // Reset endpoint
  app.post('/api/reset', (_req: Request, res: Response) => {
    state = createInitialState();
    persistState();
    res.json({ ok: true, state });
  });

  // Dedicated Instructions PDF endpoint (works reliably inside sandboxed preview iframes)
  app.get('/api/instructions-pdf', (req: Request, res: Response) => {
    const filename = 'Multi_Agent_Project_Application_Complete_Instructions.pdf';
    const candidates = [
      path.resolve(__dirname, 'public', filename),
      path.resolve(__dirname, 'dist', filename),
    ];
    const pdfPath = candidates.find((p) => fs.existsSync(p));
    if (!pdfPath) {
      res.status(404).json({ error: 'Instructions PDF file not found on the server.' });
      return;
    }
    const isDownload = req.query.download === '1';
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader(
      'Content-Disposition',
      `${isDownload ? 'attachment' : 'inline'}; filename="${filename}"`
    );
    fs.createReadStream(pdfPath).pipe(res);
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
