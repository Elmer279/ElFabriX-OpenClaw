import express, { type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import dns from 'dns/promises';
import net from 'net';
import nodeCrypto from 'crypto';
import { execFile } from 'child_process';
import { promisify } from 'util';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import dotenv from 'dotenv';
import { registerLaptopManagerRoutes } from './server/laptopManagerRoutes';
import { registerDataSphereRoutes } from './server/dataSphereRoutes';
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
import {
  ensureOpenClawAgentProfile,
  evaluateAgentOpenClawReadiness,
} from './src/data/openClawAgentProfiles';
import type {
  AccountsSheetConfig,
  ActivityEvent,
  AgentRecord,
  AgentRole,
  AgentTask,
  ApiIntegrationAuthScheme,
  ApiIntegrationRecord,
  AppNotification,
  ApplicationStatus,
  AppSettings,
  FreeLlmAgenticStep,
  FreeLlmDiscoveryRecord,
  FreeLlmResolvedModel,
  FreeLlmSheetSyncResult,
  ModelRoute,
  OperatorProfileSyncConfig,
  PersonalAccountRecord,
  ProjectApplication,
  TaskStatus,
  ToolPermission,
  WorkflowPipeline,
} from './src/types';

// Load .env from the deployment root. Hostinger archive deploys ship one; real
// environment variables (hPanel) still win because dotenv never overrides them.
dotenv.config();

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

const DEFAULT_API_INTEGRATIONS: ApiIntegrationRecord[] = [
  {
    id: 'api-gemini',
    name: 'Gemini API',
    category: 'LLM',
    endpointUrl: 'https://generativelanguage.googleapis.com/v1beta/models',
    envVarName: 'GEMINI_API_KEY',
    authScheme: 'query-key',
    assignedAgentIds: ['ag-atlas', 'ag-kestrel', 'ag-vesper', 'ag-fixer'],
    autoCheck: true,
    lastStatus: 'unchecked',
  },
  {
    id: 'api-github',
    name: 'GitHub REST API',
    category: 'Code & Deploy',
    endpointUrl: 'https://api.github.com/user',
    envVarName: 'GITHUB_TOKEN',
    authScheme: 'bearer',
    assignedAgentIds: ['ag-kestrel', 'ag-cinder'],
    autoCheck: true,
    lastStatus: 'unchecked',
  },
  {
    id: 'api-hostinger',
    name: 'Hostinger Hosting API',
    category: 'Hosting',
    endpointUrl: 'https://developers.hostinger.com/api/hosting/v1/websites',
    envVarName: 'HOSTINGER_API_TOKEN',
    authScheme: 'bearer',
    assignedAgentIds: ['ag-kestrel', 'ag-sable'],
    autoCheck: true,
    lastStatus: 'unchecked',
  },
  {
    id: 'api-groq',
    name: 'Groq API',
    category: 'LLM',
    endpointUrl: 'https://api.groq.com/openai/v1/models',
    envVarName: 'GROQ_API_KEY',
    authScheme: 'bearer',
    assignedAgentIds: ['ag-atlas', 'ag-vesper', 'ag-fixer'],
    autoCheck: true,
    lastStatus: 'unchecked',
  },
  {
    id: 'api-mistral',
    name: 'Mistral API',
    category: 'LLM',
    endpointUrl: 'https://api.mistral.ai/v1/models',
    envVarName: 'MISTRAL_API_KEY',
    authScheme: 'bearer',
    assignedAgentIds: ['ag-marrow'],
    autoCheck: true,
    lastStatus: 'unchecked',
  },
  {
    id: 'api-openrouter',
    name: 'OpenRouter API',
    category: 'LLM',
    endpointUrl: 'https://openrouter.ai/api/v1/models',
    envVarName: 'OPENROUTER_API_KEY',
    authScheme: 'bearer',
    assignedAgentIds: ['ag-atlas', 'ag-fixer'],
    autoCheck: true,
    lastStatus: 'unchecked',
  },
  {
    id: 'api-nvidia-nim',
    name: 'NVIDIA NIM API',
    category: 'LLM',
    endpointUrl: 'https://integrate.api.nvidia.com/v1/models',
    envVarName: 'NVIDIA_NIM_API_KEY',
    authScheme: 'bearer',
    assignedAgentIds: ['ag-atlas', 'ag-kestrel', 'ag-vesper', 'ag-fixer'],
    autoCheck: true,
    lastStatus: 'unchecked',
  },
  {
    id: 'api-freellmapi',
    name: 'FreeLLMAPI',
    category: 'LLM Proxy',
    endpointUrl: 'http://localhost:3002/v1',
    envVarName: 'FREELLMAPI_KEY',
    authScheme: 'bearer',
    assignedAgentIds: ['ag-atlas', 'ag-kestrel', 'ag-vesper', 'ag-fixer'],
    autoCheck: false,
    lastStatus: 'unchecked',
  },
  {
    id: 'api-ollama',
    name: 'Ollama Cloud API',
    category: 'LLM',
    endpointUrl: 'https://ollama.com/api/tags',
    envVarName: 'OLLAMA_API_KEY',
    authScheme: 'bearer',
    assignedAgentIds: ['ag-atlas', 'ag-vesper'],
    autoCheck: true,
    lastStatus: 'unchecked',
  },
  {
    id: 'api-telegram',
    name: 'Telegram Bot API',
    category: 'Messaging',
    endpointUrl: 'https://api.telegram.org',
    envVarName: 'TELEGRAM_BOT_TOKEN',
    authScheme: 'bearer',
    assignedAgentIds: ['ag-atlas', 'ag-sable'],
    autoCheck: true,
    lastStatus: 'unchecked',
  },
  {
    id: 'api-openai',
    name: 'OpenAI API',
    category: 'LLM',
    endpointUrl: 'https://api.openai.com/v1/models',
    envVarName: 'OPENAI_API_KEY',
    authScheme: 'bearer',
    assignedAgentIds: ['ag-atlas', 'ag-kestrel', 'ag-fixer'],
    autoCheck: true,
    lastStatus: 'unchecked',
  },
  {
    id: 'api-anthropic',
    name: 'Anthropic Claude API',
    category: 'LLM',
    endpointUrl: 'https://api.anthropic.com/v1/models',
    envVarName: 'ANTHROPIC_API_KEY',
    authScheme: 'x-api-key',
    assignedAgentIds: ['ag-atlas', 'ag-kestrel', 'ag-fixer'],
    autoCheck: true,
    lastStatus: 'unchecked',
  },
  {
    id: 'api-deepseek',
    name: 'DeepSeek API',
    category: 'LLM',
    endpointUrl: 'https://api.deepseek.com/v1/models',
    envVarName: 'DEEPSEEK_API_KEY',
    authScheme: 'bearer',
    assignedAgentIds: ['ag-kestrel', 'ag-fixer'],
    autoCheck: true,
    lastStatus: 'unchecked',
  },
  {
    id: 'api-together',
    name: 'Together AI',
    category: 'LLM',
    endpointUrl: 'https://api.together.xyz/v1/models',
    envVarName: 'TOGETHER_API_KEY',
    authScheme: 'bearer',
    assignedAgentIds: ['ag-vesper'],
    autoCheck: true,
    lastStatus: 'unchecked',
  },
  {
    id: 'api-cohere',
    name: 'Cohere API',
    category: 'LLM',
    endpointUrl: 'https://api.cohere.com/v1/models',
    envVarName: 'COHERE_API_KEY',
    authScheme: 'bearer',
    assignedAgentIds: ['ag-marrow'],
    autoCheck: true,
    lastStatus: 'unchecked',
  },
  {
    id: 'api-huggingface',
    name: 'Hugging Face API',
    category: 'LLM',
    endpointUrl: 'https://huggingface.co/api/whoami-v2',
    envVarName: 'HUGGINGFACE_API_KEY',
    authScheme: 'bearer',
    assignedAgentIds: ['ag-vesper'],
    autoCheck: true,
    lastStatus: 'unchecked',
  },
  {
    id: 'api-resend',
    name: 'Resend Email API',
    category: 'Email',
    endpointUrl: 'https://api.resend.com/domains',
    envVarName: 'RESEND_API_KEY',
    authScheme: 'bearer',
    assignedAgentIds: ['ag-sable'],
    autoCheck: true,
    lastStatus: 'unchecked',
  },
  {
    id: 'api-stripe',
    name: 'Stripe API',
    category: 'Payments',
    endpointUrl: 'https://api.stripe.com/v1/account',
    envVarName: 'STRIPE_SECRET_KEY',
    authScheme: 'bearer',
    assignedAgentIds: ['ag-sable'],
    autoCheck: true,
    lastStatus: 'unchecked',
  },
  {
    id: 'api-firecrawl',
    name: 'Firecrawl API',
    category: 'Scraping',
    endpointUrl: 'https://api.firecrawl.dev',
    envVarName: 'FIRECRAWL_API_KEY',
    authScheme: 'bearer',
    assignedAgentIds: ['ag-atlas', 'ag-kestrel'],
    autoCheck: true,
    lastStatus: 'unchecked',
  },
];

interface ApiTemplate {
  pattern: RegExp;
  category: string;
  endpointUrl: string;
  envVarName: string;
  authScheme: ApiIntegrationAuthScheme;
}

const KNOWN_API_TEMPLATES: ApiTemplate[] = [
  ...DEFAULT_API_INTEGRATIONS.filter((item) => item.endpointUrl.startsWith('https://')).map((item) => ({
    pattern: new RegExp(
      item.id
        .replace('api-', '')
        .replace('huggingface', 'hugging[-\\s]?face')
        .replace('openrouter', 'open[-\\s]?router')
        .replace('-', '[-\\s]?'),
      'i'
    ),
    category: item.category,
    endpointUrl: item.endpointUrl,
    envVarName: item.envVarName,
    authScheme: item.authScheme,
  })),
  { pattern: /perplexity/i, category: 'Search & LLM', endpointUrl: 'https://api.perplexity.ai/chat/completions', envVarName: 'PERPLEXITY_API_KEY', authScheme: 'bearer' },
  { pattern: /firecrawl/i, category: 'Scraping', endpointUrl: 'https://api.firecrawl.dev', envVarName: 'FIRECRAWL_API_KEY', authScheme: 'bearer' },
  { pattern: /tavily/i, category: 'Search', endpointUrl: 'https://api.tavily.com/search', envVarName: 'TAVILY_API_KEY', authScheme: 'bearer' },
  { pattern: /slack/i, category: 'Messaging', endpointUrl: 'https://slack.com/api/auth.test', envVarName: 'SLACK_BOT_TOKEN', authScheme: 'bearer' },
  { pattern: /vercel/i, category: 'Hosting', endpointUrl: 'https://api.vercel.com/v2/user', envVarName: 'VERCEL_TOKEN', authScheme: 'bearer' },
  { pattern: /cloudflare/i, category: 'Infrastructure', endpointUrl: 'https://api.cloudflare.com/client/v4/user/tokens/verify', envVarName: 'CLOUDFLARE_API_TOKEN', authScheme: 'bearer' },
];

function matchKnownApiTemplate(name: string, envVarName: string): ApiTemplate | undefined {
  const haystack = `${name} ${envVarName}`.trim();
  return KNOWN_API_TEMPLATES.find((tpl) => tpl.pattern.test(haystack));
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
  apiIntegrations: ApiIntegrationRecord[];
  personalAccounts: PersonalAccountRecord[];
  freeLlmDiscoveries: FreeLlmDiscoveryRecord[];
  freeLlmLastScannedAt?: string;
  freeLlmLastQuery?: string;
  freeLlmSources: Array<{ title: string; url: string }>;
  freeLlmResolvedModel?: FreeLlmResolvedModel;
  freeLlmSheetSync?: FreeLlmSheetSyncResult;
  freeLlmAgenticSteps?: FreeLlmAgenticStep[];
  envRows: Array<{
    no: number;
    key: string;
    hasValue: boolean;
    valueMasked: string;
    updatedAt?: string;
    supabaseSynced?: boolean;
    connected?: boolean;
    lastSyncMessage?: string;
    assignedAgentIds?: string[];
  }>;
  envSheetConfig: {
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
  };
  operatorProfileSyncConfig: OperatorProfileSyncConfig;
  accountsSheetConfig: AccountsSheetConfig;
  discoveredApiRows: Array<{
    id: number;
    name_of_apikey: string;
    api_key_value_masked: string;
    description?: string;
    hasValue: boolean;
    updatedAt?: string;
  }>;
  discoveredApisSheetConfig: {
    title: string;
    tabName: string;
    spreadsheetUrl: string;
    sheetSynced?: boolean;
    lastSheetSyncedAt?: string;
    lastSheetSyncMessage?: string;
    autoSyncSheet?: boolean;
  };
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
    apiIntegrations: structuredClone(DEFAULT_API_INTEGRATIONS),
    personalAccounts: [],
    freeLlmDiscoveries: [],
    freeLlmSources: [],
    envRows: [
      {
        no: 1,
        key: 'GEMINI_API_KEY1',
        hasValue: false,
        valueMasked: '',
      },
      {
        no: 2,
        key: 'GEMINI_API_KEY2',
        hasValue: false,
        valueMasked: '',
      },
    ],
    envSheetConfig: {
      title: 'Environment OpenClaw - LLM',
      tabName: 'LLM',
      spreadsheetUrl: 'https://docs.google.com/spreadsheets/d/15NXKc87QVE-kXrPnx4UX-jlU-xU7n_YNOUGLgM6yUSg/edit',
      sheetSynced: false,
      autoSyncSheet: true,
      supabaseSynced: false,
    },
    operatorProfileSyncConfig: {
      title: 'Environment OpenClaw - LLM',
      tabName: 'ElFabriX Operator Profile & Government IDs',
      spreadsheetUrl: 'https://docs.google.com/spreadsheets/d/15NXKc87QVE-kXrPnx4UX-jlU-xU7n_YNOUGLgM6yUSg/edit',
      supabaseTable: 'ElFabriX Operator Profile & Government IDs',
      sheetSynced: false,
      autoSyncSheet: true,
      supabaseSynced: false,
    },
    accountsSheetConfig: {
      title: 'Environment OpenClaw - LLM',
      tabName: 'Account',
      spreadsheetUrl: 'https://docs.google.com/spreadsheets/d/15NXKc87QVE-kXrPnx4UX-jlU-xU7n_YNOUGLgM6yUSg/edit',
      sheetSynced: false,
      autoSyncSheet: true,
    },
    discoveredApiRows: [],
    discoveredApisSheetConfig: {
      title: 'Environment OpenClaw - LLM',
      tabName: 'List of API Discovered',
      spreadsheetUrl: 'https://docs.google.com/spreadsheets/d/15NXKc87QVE-kXrPnx4UX-jlU-xU7n_YNOUGLgM6yUSg/edit',
      sheetSynced: false,
      autoSyncSheet: true,
    },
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
      const ensureUniqueAgentNames = (list: AgentRecord[]): AgentRecord[] => {
        const seen = new Set<string>();
        return list.map((agent) => {
          const baseName = (agent.name || 'Agent').trim() || 'Agent';
          let candidate = baseName;
          let suffix = 2;
          while (seen.has(candidate.toLowerCase())) {
            candidate = `${baseName} ${suffix}`;
            suffix += 1;
          }
          seen.add(candidate.toLowerCase());
          return candidate === agent.name ? agent : { ...agent, name: candidate };
        });
      };
      const migrateRenamedAgents = (agents: AgentRecord[]): AgentRecord[] =>
        agents.map((agent) =>
          agent.id === 'ag-harvester' && agent.name === 'Harvester'
            ? { ...agent, name: 'The Reaper' }
            : agent
        );
      const migrateRenamedTasks = (tasks: AgentTask[]): AgentTask[] =>
        tasks.map((task) =>
          task.agentId === 'ag-harvester' && task.agentName === 'Harvester'
            ? { ...task, agentName: 'The Reaper' }
            : task
        );
      const migrateRenamedWorkflows = (workflows: WorkflowPipeline[]): WorkflowPipeline[] =>
        workflows.map((wf) => ({
          ...wf,
          steps: wf.steps.map((step) =>
            step.agentId === 'ag-harvester' && step.agentName === 'Harvester'
              ? { ...step, agentName: 'The Reaper' }
              : step
          ),
        }));
      const mergedTasks = migrateRenamedTasks(mergeById(parsed.tasks, fallback.tasks));
      const agentsWithActiveTasks = new Set(
        mergedTasks
          .filter((task) => task.status === 'Running' || task.status === 'Queued')
          .map((task) => task.agentId)
      );
      const migrateAgenticProfiles = (agents: AgentRecord[]): AgentRecord[] =>
        agents.map((agent) => {
          const normalized = ensureOpenClawAgentProfile(agent);
          if (agent.id === 'ag-delta' && !agent.isAgentic && agent.status === 'Paused') {
            return { ...normalized, status: 'Active' as const };
          }
          if (normalized.status === 'Idle' && agentsWithActiveTasks.has(normalized.id)) {
            return { ...normalized, status: 'Active' as const, lastActive: 'Just now' };
          }
          return normalized;
        });
      return {
        settings: loadedSettings,
        agents: migrateAgenticProfiles(
          ensureUniqueAgentNames(
            migrateRenamedAgents(mergeById(parsed.agents, fallback.agents))
          )
        ),
        applications: Array.isArray(parsed.applications)
          ? parsed.applications
          : fallback.applications,
        tasks: mergedTasks,
        workflows: migrateRenamedWorkflows(mergeById(parsed.workflows, fallback.workflows)),
        activity: Array.isArray(parsed.activity) ? parsed.activity : fallback.activity,
        routes: Array.isArray(parsed.routes) ? parsed.routes : fallback.routes,
        tools: mergeById(parsed.tools, fallback.tools),
        notifications: loadedNotifications,
        apiIntegrations: mergeById(parsed.apiIntegrations, fallback.apiIntegrations).map((item) => {
          const fixerApiIds = new Set([
            'api-gemini',
            'api-groq',
            'api-nvidia-nim',
            'api-freellmapi',
            'api-openrouter',
            'api-openai',
            'api-anthropic',
            'api-deepseek',
          ]);
          if (fixerApiIds.has(item.id) && !item.assignedAgentIds.includes('ag-fixer')) {
            return { ...item, assignedAgentIds: [...item.assignedAgentIds, 'ag-fixer'] };
          }
          return item;
        }),
        personalAccounts: Array.isArray(parsed.personalAccounts)
          ? parsed.personalAccounts
          : [],
        freeLlmDiscoveries: Array.isArray(parsed.freeLlmDiscoveries)
          ? parsed.freeLlmDiscoveries
          : [],
        freeLlmLastScannedAt:
          typeof parsed.freeLlmLastScannedAt === 'string'
            ? parsed.freeLlmLastScannedAt
            : undefined,
        freeLlmLastQuery:
          typeof parsed.freeLlmLastQuery === 'string'
            ? parsed.freeLlmLastQuery
            : undefined,
        freeLlmSources: Array.isArray(parsed.freeLlmSources)
          ? parsed.freeLlmSources
          : [],
        freeLlmResolvedModel: parsed.freeLlmResolvedModel,
        freeLlmSheetSync:
          parsed.freeLlmSheetSync && typeof parsed.freeLlmSheetSync === 'object'
            ? {
                ...parsed.freeLlmSheetSync,
                tabName:
                  !parsed.freeLlmSheetSync.tabName || parsed.freeLlmSheetSync.tabName === 'LLM'
                    ? 'List of API Discovered'
                    : parsed.freeLlmSheetSync.tabName,
              }
            : undefined,
        freeLlmAgenticSteps: Array.isArray(parsed.freeLlmAgenticSteps)
          ? parsed.freeLlmAgenticSteps
          : undefined,
        envRows: (Array.isArray(parsed.envRows) && parsed.envRows.length > 0
          ? parsed.envRows
          : fallback.envRows
        ).map((row) => {
          const upper = (row.key || '').trim().toUpperCase();
          const assignFixer =
            upper === 'GEMINI_API_KEY2' ||
            upper.startsWith('GROQ_') ||
            upper.startsWith('NVDIA_') ||
            upper.startsWith('NVIDIA_') ||
            upper.startsWith('FREELLMAPI_');
          if (assignFixer && !(row.assignedAgentIds ?? []).includes('ag-fixer')) {
            return {
              ...row,
              assignedAgentIds: [...(row.assignedAgentIds ?? []), 'ag-fixer'],
            };
          }
          return row;
        }),
        envSheetConfig:
          parsed.envSheetConfig && typeof parsed.envSheetConfig === 'object'
            ? {
                ...fallback.envSheetConfig,
                ...parsed.envSheetConfig,
              }
            : fallback.envSheetConfig,
        operatorProfileSyncConfig:
          parsed.operatorProfileSyncConfig && typeof parsed.operatorProfileSyncConfig === 'object'
            ? {
                ...fallback.operatorProfileSyncConfig,
                ...parsed.operatorProfileSyncConfig,
              }
            : fallback.operatorProfileSyncConfig,
        accountsSheetConfig:
          parsed.accountsSheetConfig && typeof parsed.accountsSheetConfig === 'object'
            ? {
                ...fallback.accountsSheetConfig,
                ...parsed.accountsSheetConfig,
              }
            : fallback.accountsSheetConfig,
        discoveredApiRows: Array.isArray(parsed.discoveredApiRows)
          ? parsed.discoveredApiRows
              .filter(
                (r): r is NonNullable<typeof r> =>
                  Boolean(r) &&
                  typeof r === 'object' &&
                  Number.isInteger(r.id) &&
                  typeof r.name_of_apikey === 'string'
              )
              .map((r) => ({
                id: r.id,
                name_of_apikey: r.name_of_apikey.slice(0, 120),
                api_key_value_masked:
                  typeof r.api_key_value_masked === 'string'
                    ? r.api_key_value_masked.slice(0, 220)
                    : '',
                description:
                  typeof r.description === 'string' ? r.description.slice(0, 400) : '',
                hasValue: Boolean(r.hasValue),
                updatedAt: typeof r.updatedAt === 'string' ? r.updatedAt : undefined,
              }))
          : [],
        discoveredApisSheetConfig:
          parsed.discoveredApisSheetConfig && typeof parsed.discoveredApisSheetConfig === 'object'
            ? {
                ...fallback.discoveredApisSheetConfig,
                ...parsed.discoveredApisSheetConfig,
                tabName: 'List of API Discovered',
              }
            : fallback.discoveredApisSheetConfig,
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
  // In-memory store for newly submitted plaintext env row values (never written to JSON or returned via GET)
  const runtimeEnvRowValues = new Map<number, string>();
  // In-memory store for plaintext values fetched/added on the "List of API Discovered" tab (never written to JSON or returned via GET)
  const runtimeDiscoveredApiValues = new Map<number, string>();
  const LIST_OF_API_DISCOVERED_TAB = 'List of API Discovered';
  let hydrateEnvRowsIfCold: (() => Promise<void>) | null = null;

  const normalizeSecretKey = (value: string): string =>
    value.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');

  const resolveGeminiApiKey = (preferSecondary = false): string => {
    const envPrimary = process.env.GEMINI_API_KEY?.trim() || '';
    const envSecondary = process.env.GEMINI_API_KEY2?.trim() || '';
    if (preferSecondary) {
      if (envSecondary) return envSecondary;
      if (envPrimary) return envPrimary;
    } else {
      if (envPrimary) return envPrimary;
      if (envSecondary) return envSecondary;
    }

    const geminiRows = state.envRows
      .filter((row) => normalizeSecretKey(row.key || '').startsWith('GEMINIAPIKEY'))
      .sort((a, b) => {
        const connectedDiff = Number(Boolean(b.connected)) - Number(Boolean(a.connected));
        if (connectedDiff !== 0) return connectedDiff;
        if (preferSecondary) {
          const rank = (k: string) => {
            const nk = normalizeSecretKey(k);
            if (nk === 'GEMINIAPIKEY2') return 0;
            if (nk === 'GEMINIAPIKEY3') return 1;
            if (nk === 'GEMINIAPIKEY1') return 2;
            return 3;
          };
          const rankDiff = rank(a.key) - rank(b.key);
          if (rankDiff !== 0) return rankDiff;
        }
        return a.no - b.no;
      });

    for (const row of geminiRows) {
      const candidate = runtimeEnvRowValues.get(row.no)?.trim() || '';
      if (candidate && !candidate.startsWith('PENDING_KEY')) return candidate;
    }
    return '';
  };

  const ensureGeminiApiKey = async (preferSecondary = false): Promise<string> => {
    let key = resolveGeminiApiKey(preferSecondary);
    if (!key && hydrateEnvRowsIfCold) {
      await hydrateEnvRowsIfCold();
      key = resolveGeminiApiKey(preferSecondary);
    }
    return key;
  };

  const resolveNamedSecret = (names: string[]): string => {
    for (const rawName of names) {
      const envVal = process.env[rawName]?.trim() || '';
      if (envVal && !envVal.startsWith('PENDING_KEY')) return envVal;
    }
    const normalizedTargets = new Set(names.map((n) => normalizeSecretKey(n)));
    const matchedRows = state.envRows
      .filter((row) => normalizedTargets.has(normalizeSecretKey(row.key || '')))
      .sort((a, b) => Number(Boolean(b.connected)) - Number(Boolean(a.connected)) || a.no - b.no);
    for (const row of matchedRows) {
      const candidate = runtimeEnvRowValues.get(row.no)?.trim() || '';
      if (candidate && !candidate.startsWith('PENDING_KEY')) return candidate;
    }
    return '';
  };

  const ensureNamedSecret = async (names: string[]): Promise<string> => {
    let val = resolveNamedSecret(names);
    if (!val && runtimeEnvRowValues.size === 0 && hydrateEnvRowsIfCold) {
      await hydrateEnvRowsIfCold();
      val = resolveNamedSecret(names);
    }
    return val;
  };

  const buildProviderRegistryChildEnv = (): NodeJS.ProcessEnv => {
    const childEnv: NodeJS.ProcessEnv = { ...process.env };
    const mappings: Array<[string, string[]]> = [
      ['FREELLMAPI_KEY', ['FREELLMAPI_KEY', 'FREE_LLM_API_KEY', 'FREELLMAPI_API_KEY']],
      ['GROQ_API_KEY', ['GROQ_API_KEY', 'GROQ_API_KEY1']],
      ['GEMINI_API_KEY', ['GEMINI_API_KEY', 'GEMINI_API_KEY1', 'GEMINI_API_KEY2', 'GEMINI_API_KEY3']],
      ['COHERE_API_KEY', ['COHERE_API_KEY', 'COHERE_API_KEY1']],
      ['NVIDIA_NIM_API_KEY', ['NVIDIA_NIM_API_KEY', 'NVDIA_NIM_API_KEY', 'NVIDIA_API_KEY']],
      ['MISTRAL_API_KEY', ['MISTRAL_API_KEY', 'MISTRAL_API_KEY1']],
      ['OPENROUTER_API_KEY', ['OPENROUTER_API_KEY', 'OPENROUTER_API_KEY1']],
    ];
    for (const [targetEnv, aliases] of mappings) {
      if (!childEnv[targetEnv]?.trim()) {
        const resolved = resolveNamedSecret(aliases);
        if (resolved) childEnv[targetEnv] = resolved;
      }
    }
    return childEnv;
  };

  const runProviderRegistryRefresh = async () => {
    if (runtimeEnvRowValues.size === 0 && hydrateEnvRowsIfCold) {
      await hydrateEnvRowsIfCold().catch(() => null);
    }
    const script = path.resolve(__dirname, 'scripts/refresh-llm-registry.mjs');
    const { stdout, stderr } = await execFileAsync(process.execPath, [script], {
      cwd: __dirname,
      timeout: 90000,
      env: buildProviderRegistryChildEnv(),
    });
    let registry: any = { providers: [], updatedAt: new Date().toISOString(), changes: [] };
    try {
      if (fs.existsSync(REGISTRY_FILE)) registry = JSON.parse(fs.readFileSync(REGISTRY_FILE, 'utf-8'));
    } catch {
      /* use fallback */
    }
    return { registry, stdout, stderr };
  };

  const GEMINI_MISSING_ERROR =
    'No Gemini API key available. Add GEMINI_API_KEY1 (or GEMINI_API_KEY) in Settings → API Integrations or AI Studio Secrets.';

  const defaultJsonParser = express.json({ limit: '1mb' });
  app.use((req, res, next) => {
    if (req.path === '/api/elfabrix/orb/transcribe') {
      next();
      return;
    }
    defaultJsonParser(req, res, next);
  });

  // --- Site-wide password gate (enabled only when SITE_PASSWORD env is set) ---
  // Keeps the site private: every route requires the password except the
  // health endpoint, the machine-to-machine Sheets webhook, and the gate
  // endpoints themselves. The login page answers with HTTP 200 so edge/uptime
  // checks that expect 200 on `/` stay green; APIs get 401 JSON instead.
  const SITE_PASSWORD = process.env.SITE_PASSWORD?.trim() || '';
  const SITE_PASSWORD_COOKIE = 'elfx_gate_pw';
  const GATE_OPEN_PATHS = new Set([
    '/api/health',
    '/api/free-llm-agent/sheet-webhook',
    '/api/site-gate',
  ]);

  const gateEscapeHtml = (value: string): string =>
    value
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');

  const gateCookieValue = (req: Request): string => {
    for (const part of (req.headers.cookie || '').split(';')) {
      const idx = part.indexOf('=');
      if (idx === -1) continue;
      if (part.slice(0, idx).trim() === SITE_PASSWORD_COOKIE) {
        try {
          return decodeURIComponent(part.slice(idx + 1).trim());
        } catch {
          return '';
        }
      }
    }
    return '';
  };

  const gatePasswordMatches = (candidate: string): boolean => {
    const a = Buffer.from(`gate:${candidate}`);
    const b = Buffer.from(`gate:${SITE_PASSWORD}`);
    return a.length === b.length && nodeCrypto.timingSafeEqual(a, b);
  };

  const gateLoginHtml = (errorMessage?: string, nextPath?: string): string => {
    const safeNext = nextPath && nextPath.startsWith('/') && !nextPath.startsWith('//') ? nextPath : '/';
    return `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>ElFabriX — Access</title>
<style>
  :root{color-scheme:dark}
  body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#0b0e14;color:#e6e9f0;font-family:system-ui,-apple-system,'Segoe UI',sans-serif}
  .card{width:min(92vw,380px);background:#131826;border:1px solid #232b3f;border-radius:14px;padding:32px;box-shadow:0 18px 50px rgba(0,0,0,.45)}
  h1{margin:0 0 6px;font-size:20px}p{margin:0 0 22px;color:#8b93a7;font-size:13.5px;line-height:1.5}
  input{width:100%;box-sizing:border-box;padding:11px 13px;border-radius:9px;border:1px solid #2a3349;background:#0b0e14;color:#e6e9f0;font-size:15px;margin-bottom:14px}
  input:focus{outline:none;border-color:#4f7cff}
  button{width:100%;padding:11px;border:0;border-radius:9px;background:#4f7cff;color:#fff;font-size:15px;font-weight:600;cursor:pointer}
  button:hover{background:#3f6bef}
  .err{color:#ff6b6b;font-size:13px;margin:-6px 0 14px}
  .lock{font-size:26px;margin-bottom:10px}
</style></head>
<body><form class="card" method="post" action="/api/site-gate">
  <div class="lock">🔒</div>
  <h1>ElFabriX is private</h1>
  <p>Enter the access password to continue.</p>
  ${errorMessage ? `<div class="err">${gateEscapeHtml(errorMessage)}</div>` : ''}
  <input type="password" name="password" placeholder="Password" autofocus autocomplete="current-password" required>
  <input type="hidden" name="next" value="${gateEscapeHtml(safeNext)}">
  <button type="submit">Unlock</button>
</form></body></html>`;
  };

  app.get('/api/site-gate', (_req: Request, res: Response) => {
    res.status(200).type('html').send(gateLoginHtml());
  });

  app.post('/api/site-gate', express.urlencoded({ extended: false }), (req: Request, res: Response) => {
    const body = (req.body || {}) as { password?: unknown; next?: unknown };
    const candidate = typeof body.password === 'string' ? body.password : '';
    const rawNext = typeof body.next === 'string' ? body.next : '/';
    const nextPath = rawNext.startsWith('/') && !rawNext.startsWith('//') ? rawNext : '/';
    if (candidate && gatePasswordMatches(candidate)) {
      const secure = req.secure || req.headers['x-forwarded-proto'] === 'https';
      res.setHeader(
        'Set-Cookie',
        `${SITE_PASSWORD_COOKIE}=${encodeURIComponent(candidate)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=2592000${secure ? '; Secure' : ''}`,
      );
      res.redirect(303, nextPath);
      return;
    }
    res.status(200).type('html').send(gateLoginHtml('Incorrect password. Please try again.', nextPath));
  });

  app.use((req, res, next) => {
    if (!SITE_PASSWORD || GATE_OPEN_PATHS.has(req.path)) {
      next();
      return;
    }
    const headerValue = req.headers['x-gate-password'];
    const provided = gateCookieValue(req) || (typeof headerValue === 'string' ? headerValue : '');
    if (provided && gatePasswordMatches(provided)) {
      next();
      return;
    }
    if (req.path.startsWith('/api/')) {
      res.status(401).json({ error: 'unauthorized', message: 'Password required' });
      return;
    }
    res.status(200).type('html').send(gateLoginHtml(undefined, req.originalUrl || '/'));
  });
  // --- end password gate ---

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

  app.get('/api/diagnostics/external-health', async (_req: Request, res: Response) => {
    const endpoint = 'https://elfabrix.com/api/health';
    const started = Date.now();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      const extRes = await fetch(endpoint, { signal: controller.signal });
      const latencyMs = Date.now() - started;
      const data = (await extRes.json().catch(() => ({}))) as {
        status?: string;
        service?: string;
        counts?: { agents?: number; tasks?: number; workflows?: number };
      };
      res.json({
        endpoint,
        reachable: extRes.ok,
        status: extRes.status,
        latencyMs,
        service: data.service || null,
        counts: data.counts || null,
        checkedAt: new Date().toISOString(),
      });
    } catch (err: any) {
      res.json({
        endpoint,
        reachable: false,
        status: 0,
        latencyMs: Date.now() - started,
        error: err?.name === 'AbortError' ? 'Timed out after 5s' : err?.message || 'Unreachable',
        checkedAt: new Date().toISOString(),
      });
    } finally {
      clearTimeout(timer);
    }
  });

  const WMO_LABELS: Record<number, string> = {
    0: 'Clear sky',
    1: 'Mainly clear',
    2: 'Partly cloudy',
    3: 'Overcast',
    45: 'Foggy',
    48: 'Rime fog',
    51: 'Light drizzle',
    53: 'Moderate drizzle',
    55: 'Dense drizzle',
    61: 'Light rain',
    63: 'Moderate rain',
    65: 'Heavy rain',
    71: 'Light snow',
    73: 'Moderate snow',
    75: 'Heavy snow',
    80: 'Light rain showers',
    81: 'Rain showers',
    82: 'Violent rain showers',
    95: 'Thunderstorm',
    96: 'Thunderstorm w/ hail',
    99: 'Severe thunderstorm',
  };

  type LiveWeatherSnapshot = {
    location: string;
    queryCity: string;
    detectionMethod: 'coords' | 'city';
    coordinates: { lat: number; lon: number };
    timezone: string;
    source: string;
    updatedAt: string;
    current: {
      tempC: number;
      feelsLikeC: number;
      humidity: number;
      windKph: number;
      precipitationMm: number;
      isDay: boolean;
      code: number;
      condition: string;
    };
    nextHours: Array<{
      time: string;
      tempC: number;
      rainChance: number;
      precipitationMm: number;
      windKph: number;
      condition: string;
    }>;
    daily: Array<{
      date: string;
      code: number;
      condition: string;
      maxC: number;
      minC: number;
      rainChance: number;
      uvMax: number | null;
      sunrise: string;
      sunset: string;
    }>;
  };

  const fetchLiveWeatherData = async (options: {
    city?: string;
    lat?: number;
    lon?: number;
    label?: string;
    signal?: AbortSignal;
  }): Promise<LiveWeatherSnapshot> => {
    const DEFAULT_CITY = 'Tarlac City, Philippines';
    const hasValidCoords =
      typeof options.lat === 'number' &&
      typeof options.lon === 'number' &&
      Number.isFinite(options.lat) &&
      Number.isFinite(options.lon) &&
      options.lat >= -90 &&
      options.lat <= 90 &&
      options.lon >= -180 &&
      options.lon <= 180;

    const requestedCity =
      typeof options.city === 'string' && options.city.trim()
        ? options.city.trim().slice(0, 80)
        : DEFAULT_CITY;
    const normalizedRequested = requestedCity.toLowerCase();
    const isDefaultTarlac =
      normalizedRequested === 'tarlac city, philippines' ||
      normalizedRequested === 'tarlac city' ||
      normalizedRequested === 'tarlac';
    const rawHint =
      typeof options.label === 'string' && options.label.trim()
        ? options.label.trim().slice(0, 120)
        : '';

    let lat = 15.4755;
    let lon = 120.5963;
    let locationName = 'Tarlac City, Philippines';
    let timezone = 'Asia/Manila';
    let resolvedCity = isDefaultTarlac ? DEFAULT_CITY : requestedCity;
    let detectionMethod: 'coords' | 'city' = 'city';

    if (hasValidCoords) {
      detectionMethod = 'coords';
      lat = Number((options.lat as number).toFixed(4));
      lon = Number((options.lon as number).toFixed(4));
      timezone = 'auto';
      locationName =
        rawHint ||
        `${Math.abs(lat).toFixed(3)}°${lat >= 0 ? 'N' : 'S'}, ${Math.abs(lon).toFixed(3)}°${lon >= 0 ? 'E' : 'W'}`;
      resolvedCity = rawHint || '';

      try {
        const revRes = await fetch(
          `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lon}&localityLanguage=en`,
          { signal: options.signal }
        );
        if (revRes.ok) {
          const revData = (await revRes.json()) as {
            city?: string;
            locality?: string;
            principalSubdivision?: string;
            countryName?: string;
          };
          const primary = revData.city || revData.locality || '';
          const parts = [primary, revData.principalSubdivision, revData.countryName]
            .map((p) => (p || '').trim())
            .filter(Boolean)
            .filter((p, idx, arr) => arr.indexOf(p) === idx);
          if (parts.length > 0) {
            locationName = parts.join(', ');
          }
          if (primary) {
            resolvedCity = primary;
          }
        }
      } catch {
        // Keep fallback coordinate/hint label if reverse geocoding is unreachable
      }
    } else if (!isDefaultTarlac) {
      const searchTerm = requestedCity.includes(',')
        ? requestedCity.split(',')[0].trim() || requestedCity
        : requestedCity;
      const geoRes = await fetch(
        `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(searchTerm)}&count=1&language=en&format=json`,
        { signal: options.signal }
      );
      if (!geoRes.ok) {
        const err = new Error(`Geocoding lookup failed (HTTP ${geoRes.status}).`) as Error & { statusCode?: number };
        err.statusCode = 502;
        throw err;
      }
      const geoData = (await geoRes.json()) as {
        results?: Array<{
          name: string;
          country?: string;
          admin1?: string;
          latitude: number;
          longitude: number;
          timezone?: string;
        }>;
      };
      const hit = geoData.results?.[0];
      if (!hit) {
        const err = new Error(`Could not find location "${requestedCity}".`) as Error & { statusCode?: number };
        err.statusCode = 404;
        throw err;
      }
      lat = hit.latitude;
      lon = hit.longitude;
      locationName = [hit.name, hit.admin1, hit.country].filter(Boolean).join(', ');
      resolvedCity = hit.name || requestedCity;
      timezone = hit.timezone || 'auto';
    }

    const wxRes = await fetch(
      `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}` +
        `&current=temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,weather_code,wind_speed_10m` +
        `&hourly=temperature_2m,precipitation_probability,precipitation,weather_code,wind_speed_10m` +
        `&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,uv_index_max,sunrise,sunset` +
        `&timezone=${encodeURIComponent(timezone)}&forecast_days=5`,
      { signal: options.signal }
    );
    if (!wxRes.ok) {
      const err = new Error(`Weather service failed (HTTP ${wxRes.status}).`) as Error & { statusCode?: number };
      err.statusCode = 502;
      throw err;
    }

    const wxData = (await wxRes.json()) as {
      timezone?: string;
      current?: {
        time?: string;
        temperature_2m?: number;
        relative_humidity_2m?: number;
        apparent_temperature?: number;
        is_day?: number;
        precipitation?: number;
        weather_code?: number;
        wind_speed_10m?: number;
      };
      hourly?: {
        time?: string[];
        temperature_2m?: number[];
        precipitation_probability?: number[];
        precipitation?: number[];
        weather_code?: number[];
        wind_speed_10m?: number[];
      };
      daily?: {
        time?: string[];
        weather_code?: number[];
        temperature_2m_max?: number[];
        temperature_2m_min?: number[];
        precipitation_probability_max?: number[];
        uv_index_max?: number[];
        sunrise?: string[];
        sunset?: string[];
      };
    };

    const cur = wxData.current ?? {};
    const curCode = Number(cur.weather_code ?? 0);

    // Slice next 12 hourly points starting from current hour timestamp
    const hTimes = wxData.hourly?.time ?? [];
    const curTimeStr = typeof cur.time === 'string' ? cur.time.slice(0, 13) : '';
    let startIdx = hTimes.findIndex((t) => curTimeStr && t.startsWith(curTimeStr));
    if (startIdx < 0) startIdx = 0;
    const nextHours = hTimes.slice(startIdx, startIdx + 12).map((time, offset) => {
      const idx = startIdx + offset;
      const code = Number(wxData.hourly?.weather_code?.[idx] ?? 0);
      return {
        time,
        tempC: Math.round(Number(wxData.hourly?.temperature_2m?.[idx] ?? 0)),
        rainChance: Number(wxData.hourly?.precipitation_probability?.[idx] ?? 0),
        precipitationMm: Number(wxData.hourly?.precipitation?.[idx] ?? 0),
        windKph: Math.round(Number(wxData.hourly?.wind_speed_10m?.[idx] ?? 0)),
        condition: WMO_LABELS[code] || 'Variable',
      };
    });

    const daily = (wxData.daily?.time ?? []).map((date, idx) => {
      const code = Number(wxData.daily?.weather_code?.[idx] ?? 0);
      const rawUv = wxData.daily?.uv_index_max?.[idx];
      return {
        date,
        code,
        condition: WMO_LABELS[code] || 'Variable',
        maxC: Math.round(Number(wxData.daily?.temperature_2m_max?.[idx] ?? 0)),
        minC: Math.round(Number(wxData.daily?.temperature_2m_min?.[idx] ?? 0)),
        rainChance: Number(wxData.daily?.precipitation_probability_max?.[idx] ?? 0),
        uvMax: typeof rawUv === 'number' && Number.isFinite(rawUv) ? Math.round(rawUv * 10) / 10 : null,
        sunrise: wxData.daily?.sunrise?.[idx] ?? '',
        sunset: wxData.daily?.sunset?.[idx] ?? '',
      };
    });

    return {
      location: locationName,
      queryCity: resolvedCity || locationName,
      detectionMethod,
      coordinates: { lat, lon },
      timezone: wxData.timezone || timezone,
      source: 'Open-Meteo Live API',
      updatedAt: new Date().toISOString(),
      current: {
        tempC: Math.round(Number(cur.temperature_2m ?? 0)),
        feelsLikeC: Math.round(Number(cur.apparent_temperature ?? 0)),
        humidity: Number(cur.relative_humidity_2m ?? 0),
        windKph: Math.round(Number(cur.wind_speed_10m ?? 0)),
        precipitationMm: Number(cur.precipitation ?? 0),
        isDay: cur.is_day !== 0,
        code: curCode,
        condition: WMO_LABELS[curCode] || 'Variable',
      },
      nextHours,
      daily,
    };
  };

  app.get('/api/weather/live', async (req: Request, res: Response) => {
    const rawLat = typeof req.query.lat === 'string' ? req.query.lat.trim() : '';
    const rawLon = typeof req.query.lon === 'string' ? req.query.lon.trim() : '';
    const hasCoords = rawLat !== '' && rawLon !== '';
    const parsedLat = Number(rawLat);
    const parsedLon = Number(rawLon);
    const validCoords =
      hasCoords &&
      Number.isFinite(parsedLat) &&
      Number.isFinite(parsedLon) &&
      parsedLat >= -90 &&
      parsedLat <= 90 &&
      parsedLon >= -180 &&
      parsedLon <= 180;

    if (hasCoords && !validCoords) {
      res.status(400).json({ error: 'Invalid latitude or longitude coordinates.' });
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const payload = await fetchLiveWeatherData({
        city: typeof req.query.city === 'string' ? req.query.city : undefined,
        lat: validCoords ? parsedLat : undefined,
        lon: validCoords ? parsedLon : undefined,
        label: typeof req.query.label === 'string' ? req.query.label : undefined,
        signal: controller.signal,
      });
      res.json(payload);
    } catch (err: any) {
      const status = typeof err?.statusCode === 'number' ? err.statusCode : 502;
      res.status(status).json({
        error:
          err?.name === 'AbortError'
            ? 'Weather request timed out. Please retry.'
            : err?.message || 'Unable to load live weather data.',
      });
    } finally {
      clearTimeout(timer);
    }
  });

  // Live News Update (Top 5 each within 48h: World, National Philippines, Region 3 / Central Luzon)
  type NewsItemDto = {
    title: string;
    link: string;
    source: string;
    publishedAt: string;
    within48h: boolean;
  };
  type NewsSectionResult = {
    items: NewsItemDto[];
    error?: string;
  };
  type LiveNewsCachePayload = {
    updatedAt: string;
    source: string;
    windowHours: number;
    world: NewsSectionResult;
    national: NewsSectionResult;
    region3: NewsSectionResult;
  };

  let newsCache: { expiresAt: number; payload: LiveNewsCachePayload } | null = null;
  const NEWS_WINDOW_MS = 48 * 60 * 60 * 1000;

  const decodeXmlEntities = (raw: string): string =>
    raw
      .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
      .replace(/&#(\d+);/g, (_m, dec) => String.fromCharCode(Number(dec)))
      .replace(/&#x([0-9a-fA-F]+);/g, (_m, hex) => String.fromCharCode(parseInt(hex, 16)))
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&#39;|&apos;/g, "'")
      .replace(/<[^>]+>/g, '')
      .replace(/\s+/g, ' ')
      .trim();

  const extractXmlTag = (block: string, tag: string): string => {
    const match = block.match(new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`, 'i'));
    return match ? decodeXmlEntities(match[1]) : '';
  };

  const fetchTopFiveRss = async (url: string, signal: AbortSignal): Promise<NewsSectionResult> => {
    try {
      const resp = await fetch(url, {
        signal,
        headers: {
          'User-Agent': 'ElFabriX-NewsReader/1.0',
          Accept: 'application/rss+xml, application/xml, text/xml;q=0.9, */*;q=0.8',
        },
      });
      if (!resp.ok) {
        return { items: [], error: `Feed unavailable (HTTP ${resp.status}).` };
      }
      const xml = await resp.text();
      const blocks = xml.match(/<item\b[\s\S]*?<\/item>/gi) ?? [];
      const nowMs = Date.now();
      const freshItems: NewsItemDto[] = [];
      const olderItems: NewsItemDto[] = [];

      for (const block of blocks) {
        if (freshItems.length >= 5 && olderItems.length >= 5) break;
        const rawTitle = extractXmlTag(block, 'title');
        const link = extractXmlTag(block, 'link');
        const sourceTag = extractXmlTag(block, 'source');
        const pubDateRaw = extractXmlTag(block, 'pubDate');
        if (!rawTitle || !/^https?:\/\//i.test(link)) continue;

        let title = rawTitle;
        let source = sourceTag;
        const dashIdx = rawTitle.lastIndexOf(' - ');
        if (dashIdx > 12) {
          const possibleSource = rawTitle.slice(dashIdx + 3).trim();
          if (!source && possibleSource && possibleSource.length <= 50) {
            source = possibleSource;
          }
          if (source && possibleSource.toLowerCase() === source.toLowerCase()) {
            title = rawTitle.slice(0, dashIdx).trim();
          }
        }

        const parsedDate = pubDateRaw ? new Date(pubDateRaw) : null;
        const validDate = parsedDate && !Number.isNaN(parsedDate.getTime());
        const publishedAt = validDate ? parsedDate.toISOString() : '';
        const within48h = validDate ? nowMs - parsedDate.getTime() <= NEWS_WINDOW_MS : false;

        const dto: NewsItemDto = {
          title,
          link,
          source: source || 'News Feed',
          publishedAt,
          within48h,
        };
        if (within48h && freshItems.length < 5) {
          freshItems.push(dto);
        } else if (olderItems.length < 5) {
          olderItems.push(dto);
        }
      }

      const items = [...freshItems, ...olderItems].slice(0, 5);
      return items.length > 0 ? { items } : { items: [], error: 'No recent headlines returned.' };
    } catch (err: any) {
      return {
        items: [],
        error: err?.name === 'AbortError' ? 'News feed timed out.' : 'Unable to reach news feed.',
      };
    }
  };

  app.get('/api/news/live', async (req: Request, res: Response) => {
    const forceRefresh = req.query.refresh === '1' || req.query.refresh === 'true';
    if (!forceRefresh && newsCache && newsCache.expiresAt > Date.now()) {
      res.json(newsCache.payload);
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 9000);
    try {
      const worldUrl =
        'https://news.google.com/rss/headlines/section/topic/WORLD?hl=en-PH&gl=PH&ceid=PH:en';
      const nationalUrl =
        'https://news.google.com/rss/headlines/section/topic/NATION?hl=en-PH&gl=PH&ceid=PH:en';
      const region3Url =
        'https://news.google.com/rss/search?q=(%22Central+Luzon%22+OR+%22Region+3%22+OR+%22Region+III%22+OR+Tarlac+OR+Pampanga+OR+Bulacan+OR+Bataan+OR+Zambales+OR+%22Nueva+Ecija%22)+when:2d&hl=en-PH&gl=PH&ceid=PH:en';

      const [world, national, region3] = await Promise.all([
        fetchTopFiveRss(worldUrl, controller.signal),
        fetchTopFiveRss(nationalUrl, controller.signal),
        fetchTopFiveRss(region3Url, controller.signal),
      ]);

      const payload: LiveNewsCachePayload = {
        updatedAt: new Date().toISOString(),
        source: 'Google News Live RSS',
        windowHours: 48,
        world,
        national,
        region3,
      };
      newsCache = { expiresAt: Date.now() + 5 * 60 * 1000, payload };
      res.json(payload);
    } catch (err: any) {
      res.status(502).json({ error: err?.message || 'Unable to load live news updates.' });
    } finally {
      clearTimeout(timer);
    }
  });

  // Marites — Daily Live 48-Hour Web Search News Agent (World, National PH, Region 3 & Central Luzon)
  type MaritesScope = 'all' | 'world' | 'national' | 'region3';
  type MaritesCitation = {
    title: string;
    url: string;
  };
  type MaritesDailyBrief = {
    dateKey: string;
    generatedAt: string;
    scope: MaritesScope;
    windowLabel: string;
    model: string;
    summaryText: string;
    citations: MaritesCitation[];
  };

  const MARITES_FILE = path.resolve(DATA_DIR, 'marites-daily-brief.json');
  const MARITES_MODEL = 'gemini-helium';
  const MARITES_SCHEDULE_LABEL = 'Daily Auto-Search · Every Day (Asia/Manila)';

  const getManilaDateKey = (date = new Date()): string =>
    new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Manila',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(date);

  const readMaritesBrief = (): MaritesDailyBrief | null => {
    try {
      if (!fs.existsSync(MARITES_FILE)) return null;
      const parsed = JSON.parse(fs.readFileSync(MARITES_FILE, 'utf-8')) as MaritesDailyBrief;
      if (parsed && typeof parsed.summaryText === 'string' && typeof parsed.dateKey === 'string') {
        return parsed;
      }
    } catch {
      // ignore corrupt cache file
    }
    return null;
  };

  const writeMaritesBrief = (brief: MaritesDailyBrief) => {
    try {
      fs.mkdirSync(DATA_DIR, { recursive: true });
      fs.writeFileSync(MARITES_FILE, JSON.stringify(brief, null, 2), 'utf-8');
    } catch {
      // ignore disk write issues in read-only environments
    }
  };

  const extractGroundedCitations = (interaction: any): MaritesCitation[] => {
    const seen = new Set<string>();
    const out: MaritesCitation[] = [];
    for (const step of interaction?.steps ?? []) {
      if (step?.type === 'model_output') {
        for (const block of step?.content ?? []) {
          if (block?.type === 'text') {
            for (const ann of block?.annotations ?? []) {
              if (ann?.type === 'url_citation' && typeof ann.url === 'string' && /^https?:\/\//i.test(ann.url)) {
                if (!seen.has(ann.url)) {
                  seen.add(ann.url);
                  out.push({
                    url: ann.url,
                    title: (typeof ann.title === 'string' && ann.title.trim()) || ann.url,
                  });
                }
              }
            }
          }
        }
      }
    }
    return out.slice(0, 18);
  };

  let maritesBrief: MaritesDailyBrief | null = readMaritesBrief();
  let maritesRunning = false;
  let maritesLastError: string | null = null;

  const runMaritesSearch = async (options?: {
    force?: boolean;
    scope?: MaritesScope;
  }): Promise<MaritesDailyBrief> => {
    const todayKey = getManilaDateKey();
    const scope: MaritesScope = options?.scope ?? 'all';
    if (!options?.force && maritesBrief && maritesBrief.dateKey === todayKey && maritesBrief.scope === scope) {
      return maritesBrief;
    }

    const apiKey = await ensureGeminiApiKey();
    if (!apiKey) {
      throw new Error(GEMINI_MISSING_ERROR);
    }

    maritesRunning = true;
    maritesLastError = null;
    try {
      const manilaNowStr = new Intl.DateTimeFormat('en-PH', {
        timeZone: 'Asia/Manila',
        dateStyle: 'full',
        timeStyle: 'short',
      }).format(new Date());

      const scopeFocus =
        scope === 'world'
          ? 'Focus strictly on the Top 5 live or breaking WORLD NEWS stories within the last 48 hours.'
          : scope === 'national'
          ? 'Focus strictly on the Top 5 live or breaking NATIONAL (PHILIPPINES) news stories within the last 48 hours.'
          : scope === 'region3'
          ? 'Focus strictly on the Top 5 live or breaking LOCAL news stories from REGION 3 & CENTRAL LUZON (Tarlac, Pampanga, Bulacan, Bataan, Zambales, Nueva Ecija, Aurora) within the last 48 hours.'
          : 'Cover ALL three sections with 5 fresh stories each (up to 15 total): **World News**, **National (Philippines)**, and **Local (Region 3 & Central Luzon: Tarlac, Pampanga, Bulacan, Bataan, Zambales, Nueva Ecija)**.';

      const systemInstruction =
        'You are Marites, the sharp, warm, and strictly factual live news scout agent for ElFabriX News Update. ' +
        'Use Google Search to gather ONLY real, verified, live or breaking news published or updated within the LAST 48 HOURS relative to the current Asia/Manila timestamp. ' +
        'Never invent headlines, dates, or sources. Clearly note when each story happened (e.g., today, hours ago, or date). ' +
        'Write concise, scannable plain Markdown with clear section headings (`###`), numbered bullet items (`1.`, `2.`, ...), bold headline, 1 short factual sentence summary, and source name.';

      const prompt = [
        `Current Asia/Manila timestamp: ${manilaNowStr} (${todayKey}).`,
        scopeFocus,
        'Verify every story is actively developing, live, or published within the past 48 hours using web search.',
        'Begin with a crisp 2-sentence Marites Opening Brief summarizing the biggest stories today, then list the numbered items per section.',
      ].join('\n');

      const ai = getGeminiClient(apiKey);
      const interaction = await ai.interactions.create({
        model: MARITES_MODEL,
        input: prompt,
        system_instruction: systemInstruction,
        tools: [{ type: 'google_search' }],
        store: false,
      });

      const summaryText = (interaction.output_text ?? '').trim();
      if (!summaryText) {
        throw new Error('Marites received an empty search response. Please retry.');
      }

      const citations = extractGroundedCitations(interaction);
      const nextBrief: MaritesDailyBrief = {
        dateKey: todayKey,
        generatedAt: new Date().toISOString(),
        scope,
        windowLabel: 'Live & Last 48 Hours',
        model: MARITES_MODEL,
        summaryText,
        citations,
      };
      maritesBrief = nextBrief;
      writeMaritesBrief(nextBrief);
      return nextBrief;
    } catch (err: any) {
      maritesLastError = err?.message || 'Marites failed to complete the live news search.';
      throw err;
    } finally {
      maritesRunning = false;
    }
  };

  // Automatic daily Marites check (runs on boot after 15s and every 30 min if today's brief hasn't run yet)
  const scheduleMaritesCheck = async () => {
    try {
      const todayKey = getManilaDateKey();
      if (maritesRunning) return;
      if (maritesBrief && maritesBrief.dateKey === todayKey) return;
      const apiKey = await ensureGeminiApiKey();
      if (!apiKey) return;
      await runMaritesSearch({ force: false, scope: 'all' });
    } catch (err: any) {
      maritesLastError = err?.message || 'Scheduled daily scan deferred.';
    }
  };

  const maritesBootTimer = setTimeout(() => {
    void scheduleMaritesCheck();
  }, 15_000);
  if (typeof maritesBootTimer.unref === 'function') maritesBootTimer.unref();

  const maritesDailyInterval = setInterval(() => {
    void scheduleMaritesCheck();
  }, 30 * 60 * 1000);
  if (typeof maritesDailyInterval.unref === 'function') maritesDailyInterval.unref();

  app.get('/api/news/marites', async (_req: Request, res: Response) => {
    const apiKey = await ensureGeminiApiKey();
    const todayKey = getManilaDateKey();
    res.json({
      agent: {
        id: 'marites',
        name: 'Marites',
        role: 'Live 48-Hour Web News Scout Agent',
        coverage: ['World News', 'National (Philippines)', 'Region 3 & Central Luzon'],
        freshnessWindow: 'Live & Within 48 Hours',
      },
      todayKey,
      hasTodayBrief: Boolean(maritesBrief && maritesBrief.dateKey === todayKey),
      configured: Boolean(apiKey),
      running: maritesRunning,
      scheduleLabel: MARITES_SCHEDULE_LABEL,
      lastError: maritesLastError,
      brief: maritesBrief,
    });
  });

  app.post('/api/news/marites/run', async (req: Request, res: Response) => {
    if (maritesRunning) {
      res.status(409).json({ error: 'Marites is already scanning the web right now.' });
      return;
    }
    const body = (req.body ?? {}) as { force?: unknown; scope?: unknown };
    const force = body.force !== false;
    const rawScope = typeof body.scope === 'string' ? body.scope.toLowerCase() : 'all';
    const scope: MaritesScope =
      rawScope === 'world' || rawScope === 'national' || rawScope === 'region3' ? rawScope : 'all';

    try {
      const brief = await runMaritesSearch({ force, scope });
      res.json({
        todayKey: getManilaDateKey(),
        hasTodayBrief: true,
        configured: true,
        running: false,
        scheduleLabel: MARITES_SCHEDULE_LABEL,
        lastError: null,
        brief,
      });
    } catch (err: any) {
      const status = String(err?.message || '').includes('GEMINI_API_KEY') ? 503 : 502;
      res.status(status).json({ error: err?.message || 'Unable to run Marites news scan.' });
    }
  });

  app.post('/api/news/marites/ask', async (req: Request, res: Response) => {
    const body = (req.body ?? {}) as { query?: unknown; scope?: unknown };
    const query = typeof body.query === 'string' ? body.query.trim().slice(0, 300) : '';
    if (!query) {
      res.status(400).json({ error: 'Please enter a news topic or question for Marites.' });
      return;
    }
    const rawScope = typeof body.scope === 'string' ? body.scope.toLowerCase() : 'all';
    const scope: MaritesScope =
      rawScope === 'world' || rawScope === 'national' || rawScope === 'region3' ? rawScope : 'all';

    const apiKey = await ensureGeminiApiKey();
    if (!apiKey) {
      res.status(503).json({ error: GEMINI_MISSING_ERROR });
      return;
    }

    try {
      const manilaNowStr = new Intl.DateTimeFormat('en-PH', {
        timeZone: 'Asia/Manila',
        dateStyle: 'full',
        timeStyle: 'short',
      }).format(new Date());
      const scopeHint =
        scope === 'world'
          ? 'Scope: World News.'
          : scope === 'national'
          ? 'Scope: National (Philippines) news.'
          : scope === 'region3'
          ? 'Scope: Local Region 3 & Central Luzon (Tarlac, Pampanga, Bulacan, Bataan, Zambales, Nueva Ecija) news.'
          : 'Scope: World, National (Philippines), or Local Region 3 / Central Luzon as relevant.';

      const ai = getGeminiClient(apiKey);
      const interaction = await ai.interactions.create({
        model: MARITES_MODEL,
        input: `Current Asia/Manila time: ${manilaNowStr}\n${scopeHint}\nUser request: ${query}\nSearch the web strictly for LIVE, happening-now, or published-within-48-hours updates. Clearly flag if no verified update within 48 hours exists.`,
        system_instruction:
          'You are Marites, a sharp, warm, strictly factual live web news scout agent for ElFabriX. Answer concisely in scannable Markdown with exact recency notes and verified sources only.',
        tools: [{ type: 'google_search' }],
        store: false,
      });

      const answerText = (interaction.output_text ?? '').trim();
      if (!answerText) {
        res.status(502).json({ error: 'Marites returned an empty response.' });
        return;
      }

      res.json({
        query,
        scope,
        answeredAt: new Date().toISOString(),
        answerText,
        citations: extractGroundedCitations(interaction),
      });
    } catch (err: any) {
      res.status(502).json({ error: err?.message || 'Marites could not complete the search.' });
    }
  });

  // MayWeather — Agentic Live Weather Intelligence Agent (Function Calling + Google Search Grounding)
  type MayWeatherFocus = 'overview' | 'advisories' | 'commute' | 'outlook';
  type MayWeatherAlertLevel = 'normal' | 'caution' | 'alert';
  type MayWeatherToolStep = {
    tool: string;
    summary: string;
    timestamp: string;
  };
  type MayWeatherBrief = {
    location: string;
    focus: MayWeatherFocus;
    generatedAt: string;
    alertLevel: MayWeatherAlertLevel;
    summaryText: string;
    model: string;
    toolTrace: MayWeatherToolStep[];
    citations: MaritesCitation[];
  };

  const MAYWEATHER_FILE = path.resolve(DATA_DIR, 'mayweather-brief.json');
  const MAYWEATHER_MODEL = 'gemini-helium';

  const readMayWeatherBrief = (): MayWeatherBrief | null => {
    try {
      if (!fs.existsSync(MAYWEATHER_FILE)) return null;
      const parsed = JSON.parse(fs.readFileSync(MAYWEATHER_FILE, 'utf-8')) as MayWeatherBrief;
      if (parsed && typeof parsed.summaryText === 'string' && typeof parsed.location === 'string') {
        return parsed;
      }
    } catch {
      // ignore corrupt cache file
    }
    return null;
  };

  const writeMayWeatherBrief = (brief: MayWeatherBrief) => {
    try {
      fs.mkdirSync(DATA_DIR, { recursive: true });
      fs.writeFileSync(MAYWEATHER_FILE, JSON.stringify(brief, null, 2), 'utf-8');
    } catch {
      // ignore disk write issues in read-only environments
    }
  };

  const computeWeatherAlertLevel = (
    snap: LiveWeatherSnapshot | null,
    text: string
  ): MayWeatherAlertLevel => {
    const lower = text.toLowerCase();
    if (
      snap &&
      (snap.current.code >= 95 || snap.current.windKph >= 55 || snap.current.precipitationMm >= 15)
    ) {
      return 'alert';
    }
    if (/\b(typhoon|super typhoon|tcws|signal no\.?\s*[2-5]|severe thunderstorm|flash flood warning|red warning)\b/i.test(lower)) {
      return 'alert';
    }
    if (
      snap &&
      (snap.current.feelsLikeC >= 39 ||
        snap.current.windKph >= 35 ||
        snap.current.code >= 61 ||
        (snap.daily[0]?.rainChance ?? 0) >= 65)
    ) {
      return 'caution';
    }
    if (/\b(heat index|danger level|yellow warning|heavy rain|signal no\.?\s*1|gale warning|advisory)\b/i.test(lower)) {
      return 'caution';
    }
    return 'normal';
  };

  const runMayWeatherAgent = async (params: {
    userPrompt: string;
    city?: string;
    lat?: number;
    lon?: number;
    label?: string;
    focus?: MayWeatherFocus;
  }): Promise<{
    answerText: string;
    location: string;
    alertLevel: MayWeatherAlertLevel;
    toolTrace: MayWeatherToolStep[];
    citations: MaritesCitation[];
  }> => {
    const apiKey = await ensureGeminiApiKey();
    if (!apiKey) {
      throw new Error(GEMINI_MISSING_ERROR);
    }

    const toolTrace: MayWeatherToolStep[] = [];
    const seenCitations = new Set<string>();
    const allCitations: MaritesCitation[] = [];
    let primarySnapshot: LiveWeatherSnapshot | null = null;

    // Ground initial context with real telemetry for the active location first
    try {
      const controller = new AbortController();
      const t = setTimeout(() => controller.abort(), 7000);
      try {
        primarySnapshot = await fetchLiveWeatherData({
          city: params.city,
          lat: params.lat,
          lon: params.lon,
          label: params.label,
          signal: controller.signal,
        });
        toolTrace.push({
          tool: 'getLiveWeatherSnapshot',
          summary: `Loaded live telemetry for ${primarySnapshot.location} (${primarySnapshot.current.tempC}°C, ${primarySnapshot.current.condition})`,
          timestamp: new Date().toISOString(),
        });
      } finally {
        clearTimeout(t);
      }
    } catch {
      // Allow the agent to fetch via tool call if initial lookup failed
    }

    const mayWeatherTools = [
      { type: 'google_search' as const },
      {
        type: 'function' as const,
        name: 'getLiveWeatherSnapshot',
        description:
          'Fetch real-time weather conditions, next 12-hour forecast, UV index, sunrise/sunset, and 5-day outlook for any city worldwide via Open-Meteo.',
        parameters: {
          type: 'object',
          properties: {
            city: {
              type: 'string',
              description: 'City name and optional country, e.g. "Baguio City, Philippines" or "Manila, Philippines".',
            },
          },
          required: ['city'],
        },
      },
    ];

    const manilaNowStr = new Intl.DateTimeFormat('en-PH', {
      timeZone: 'Asia/Manila',
      dateStyle: 'full',
      timeStyle: 'short',
    }).format(new Date());

    const systemInstruction =
      'You are MayWeather, the smart, calm, and action-oriented Agentic Live Weather Intelligence officer for ElFabriX. ' +
      'You have access to two live tools: `getLiveWeatherSnapshot` (real-time Open-Meteo telemetry, hourly rain/wind, UV, 5-day forecast) and `google_search` (live PAGASA advisories, typhoon/storm tracking, heat-index alerts, and local weather news). ' +
      'Call `getLiveWeatherSnapshot` whenever the user asks about another city or comparison, and use `google_search` to check live severe weather warnings, PAGASA bulletins, or typhoon updates when relevant. ' +
      'Be strictly factual—never invent readings, advisories, or storm signals. Cite exact numbers (temp, feels-like, humidity, wind, rain chance, UV). ' +
      'Format responses in crisp, scannable Markdown with `###` section headings, concise bullet points, and bold key actions/readings. Keep it practical and easy to read.';

    const telemetryContext = primarySnapshot
      ? `Active location live telemetry (${primarySnapshot.source}, fetched ${primarySnapshot.updatedAt}):\n` +
        `- Location: ${primarySnapshot.location} (${primarySnapshot.coordinates.lat}, ${primarySnapshot.coordinates.lon})\n` +
        `- Current: ${primarySnapshot.current.tempC}°C (feels like ${primarySnapshot.current.feelsLikeC}°C), ${primarySnapshot.current.condition}, Humidity ${primarySnapshot.current.humidity}%, Wind ${primarySnapshot.current.windKph} km/h, Rain now ${primarySnapshot.current.precipitationMm} mm\n` +
        `- Today UV Max: ${primarySnapshot.daily[0]?.uvMax ?? 'N/A'}, Sunrise: ${primarySnapshot.daily[0]?.sunrise || 'N/A'}, Sunset: ${primarySnapshot.daily[0]?.sunset || 'N/A'}\n` +
        `- Next 12 Hours: ${primarySnapshot.nextHours.slice(0, 8).map((h) => `${h.time.slice(11, 16)} ${h.tempC}°C (${h.rainChance}% rain)`).join(' | ')}\n` +
        `- 5-Day Forecast: ${primarySnapshot.daily.map((d) => `${d.date}: ${d.condition} ${d.minC}-${d.maxC}°C, rain ${d.rainChance}%`).join(' | ')}`
      : `Active location requested: ${params.city || params.label || 'Tarlac City, Philippines'}. Call getLiveWeatherSnapshot to fetch its current weather.`;

    const initialInput = [
      `Current Asia/Manila timestamp: ${manilaNowStr}`,
      telemetryContext,
      `User request: ${params.userPrompt}`,
    ].join('\n\n');

    const ai = getGeminiClient(apiKey);
    const history: any[] = [{ type: 'user_input', content: [{ type: 'text', text: initialInput }] }];
    let finalOutputText = '';
    let searchNoted = false;

    for (let round = 0; round < 3; round++) {
      const interaction = await ai.interactions.create({
        model: MAYWEATHER_MODEL,
        input: round === 0 ? initialInput : history,
        system_instruction: systemInstruction,
        tools: mayWeatherTools,
        store: false,
      });

      // Record any grounded web citations from this round
      const roundCitations = extractGroundedCitations(interaction);
      if (roundCitations.length > 0 && !searchNoted) {
        searchNoted = true;
        toolTrace.push({
          tool: 'google_search',
          summary: `Checked live weather advisories & alerts (${roundCitations.length} verified source${roundCitations.length === 1 ? '' : 's'})`,
          timestamp: new Date().toISOString(),
        });
      }
      for (const cite of roundCitations) {
        if (!seenCitations.has(cite.url)) {
          seenCitations.add(cite.url);
          allCitations.push(cite);
        }
      }

      const steps = interaction.steps ?? [];
      const pendingCalls = steps.filter(
        (step: any) => step?.type === 'function_call'
      ) as Array<{ id: string; name: string; arguments?: Record<string, any> }>;

      if (pendingCalls.length === 0) {
        finalOutputText = (interaction.output_text ?? '').trim();
        break;
      }

      const resultSteps = await Promise.all(
        pendingCalls.map(async (call) => {
          if (call.name === 'getLiveWeatherSnapshot') {
            const targetCity =
              typeof call.arguments?.city === 'string' && call.arguments.city.trim()
                ? call.arguments.city.trim()
                : params.city || 'Tarlac City, Philippines';
            const controller = new AbortController();
            const t = setTimeout(() => controller.abort(), 7000);
            try {
              const snap = await fetchLiveWeatherData({ city: targetCity, signal: controller.signal });
              if (!primarySnapshot) primarySnapshot = snap;
              toolTrace.push({
                tool: 'getLiveWeatherSnapshot',
                summary: `Fetched live weather for ${snap.location} (${snap.current.tempC}°C, ${snap.current.condition})`,
                timestamp: new Date().toISOString(),
              });
              return {
                type: 'function_result' as const,
                call_id: call.id,
                name: call.name,
                result: JSON.stringify(snap),
              };
            } catch (err: any) {
              toolTrace.push({
                tool: 'getLiveWeatherSnapshot',
                summary: `Lookup failed for "${targetCity}"`,
                timestamp: new Date().toISOString(),
              });
              return {
                type: 'function_result' as const,
                call_id: call.id,
                name: call.name,
                result: JSON.stringify({ error: err?.message || `Unable to fetch weather for ${targetCity}` }),
              };
            } finally {
              clearTimeout(t);
            }
          }
          return {
            type: 'function_result' as const,
            call_id: call.id,
            name: call.name,
            result: JSON.stringify({ error: `Unknown tool: ${call.name}` }),
          };
        })
      );

      history.push(...steps, ...resultSteps);
    }

    if (!finalOutputText) {
      throw new Error('MayWeather returned an empty response. Please retry.');
    }

    const resolvedLocation =
      primarySnapshot?.location || params.label || params.city || 'Tarlac City, Philippines';
    const alertLevel = computeWeatherAlertLevel(primarySnapshot, finalOutputText);

    return {
      answerText: finalOutputText,
      location: resolvedLocation,
      alertLevel,
      toolTrace,
      citations: allCitations.slice(0, 12),
    };
  };

  let mayWeatherBrief: MayWeatherBrief | null = readMayWeatherBrief();
  let mayWeatherRunning = false;
  let mayWeatherLastError: string | null = null;

  app.get('/api/weather/mayweather', async (_req: Request, res: Response) => {
    const apiKey = await ensureGeminiApiKey();
    res.json({
      agent: {
        id: 'mayweather',
        name: 'MayWeather',
        role: 'Agentic Live Weather Intelligence',
        capabilities: ['Live Open-Meteo Telemetry', 'Multi-City Tool Calling', 'PAGASA & Storm Web Search'],
      },
      configured: Boolean(apiKey),
      running: mayWeatherRunning,
      lastError: mayWeatherLastError,
      brief: mayWeatherBrief,
    });
  });

  app.post('/api/weather/mayweather/brief', async (req: Request, res: Response) => {
    if (mayWeatherRunning) {
      res.status(409).json({ error: 'MayWeather is already running a live analysis.' });
      return;
    }
    const body = (req.body ?? {}) as {
      city?: unknown;
      lat?: unknown;
      lon?: unknown;
      label?: unknown;
      focus?: unknown;
    };
    const city = typeof body.city === 'string' && body.city.trim() ? body.city.trim().slice(0, 80) : undefined;
    const label = typeof body.label === 'string' && body.label.trim() ? body.label.trim().slice(0, 120) : undefined;
    const lat = typeof body.lat === 'number' && Number.isFinite(body.lat) ? body.lat : undefined;
    const lon = typeof body.lon === 'number' && Number.isFinite(body.lon) ? body.lon : undefined;
    const rawFocus = typeof body.focus === 'string' ? body.focus.toLowerCase() : 'overview';
    const focus: MayWeatherFocus =
      rawFocus === 'advisories' || rawFocus === 'commute' || rawFocus === 'outlook' ? rawFocus : 'overview';

    const focusPrompt =
      focus === 'advisories'
        ? 'Search live web advisories (PAGASA bulletins, thunderstorm/typhoon/heat-index warnings) for this location and combine them with the live telemetry. Highlight any safety precautions clearly.'
        : focus === 'commute'
        ? 'Give a sharp commute, travel, and outdoor activity briefing for the next 12 hours based on exact hourly rain chance, heat/feels-like, wind, and visibility.'
        : focus === 'outlook'
        ? 'Summarize the 5-day forecast trend: best days for outdoor plans, highest rain risk window, UV exposure, and temperature range.'
        : 'Deliver a crisp live weather briefing covering: (1) Current Conditions & Comfort, (2) Rain / Heat / Advisory Watch (verify via web search if any active PAGASA or severe weather warnings apply), and (3) Actionable Next-12-Hours Advice.';

    mayWeatherRunning = true;
    mayWeatherLastError = null;
    try {
      const result = await runMayWeatherAgent({
        userPrompt: focusPrompt,
        city,
        lat,
        lon,
        label,
        focus,
      });

      const nextBrief: MayWeatherBrief = {
        location: result.location,
        focus,
        generatedAt: new Date().toISOString(),
        alertLevel: result.alertLevel,
        summaryText: result.answerText,
        model: MAYWEATHER_MODEL,
        toolTrace: result.toolTrace,
        citations: result.citations,
      };
      mayWeatherBrief = nextBrief;
      writeMayWeatherBrief(nextBrief);

      res.json({
        configured: true,
        running: false,
        lastError: null,
        brief: nextBrief,
      });
    } catch (err: any) {
      mayWeatherLastError = err?.message || 'MayWeather failed to complete the weather briefing.';
      const status = String(mayWeatherLastError).includes('GEMINI_API_KEY') ? 503 : 502;
      res.status(status).json({ error: mayWeatherLastError });
    } finally {
      mayWeatherRunning = false;
    }
  });

  app.post('/api/weather/mayweather/ask', async (req: Request, res: Response) => {
    const body = (req.body ?? {}) as {
      query?: unknown;
      city?: unknown;
      lat?: unknown;
      lon?: unknown;
      label?: unknown;
    };
    const query = typeof body.query === 'string' ? body.query.trim().slice(0, 300) : '';
    if (!query) {
      res.status(400).json({ error: 'Please ask MayWeather a weather question.' });
      return;
    }
    const city = typeof body.city === 'string' && body.city.trim() ? body.city.trim().slice(0, 80) : undefined;
    const label = typeof body.label === 'string' && body.label.trim() ? body.label.trim().slice(0, 120) : undefined;
    const lat = typeof body.lat === 'number' && Number.isFinite(body.lat) ? body.lat : undefined;
    const lon = typeof body.lon === 'number' && Number.isFinite(body.lon) ? body.lon : undefined;

    try {
      const result = await runMayWeatherAgent({
        userPrompt: query,
        city,
        lat,
        lon,
        label,
      });
      res.json({
        query,
        location: result.location,
        alertLevel: result.alertLevel,
        answeredAt: new Date().toISOString(),
        answerText: result.answerText,
        toolTrace: result.toolTrace,
        citations: result.citations,
      });
    } catch (err: any) {
      const msg = err?.message || 'MayWeather could not answer your question.';
      const status = msg.includes('GEMINI_API_KEY') ? 503 : 502;
      res.status(status).json({ error: msg });
    }
  });

  // AI-Powered Agentic Integration Advisor for Tab A (User Input)
  app.post('/api/input/suggest-integrations', async (req: Request, res: Response) => {
    const apiKey = await ensureGeminiApiKey();
    if (!apiKey) {
      res.status(503).json({
        error: GEMINI_MISSING_ERROR,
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
    const apiKey = await ensureGeminiApiKey();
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
    const apiKey = await ensureGeminiApiKey();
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
    const apiKey = await ensureGeminiApiKey();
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
    const apiKey = await ensureGeminiApiKey();
    if (!apiKey) {
      res.status(503).json({
        error: GEMINI_MISSING_ERROR,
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
    const apiKey = await ensureGeminiApiKey();
    if (!apiKey) {
      res.status(503).json({
        error: GEMINI_MISSING_ERROR,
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
    const apiKey = await ensureGeminiApiKey(true);
    if (!apiKey) {
      res.status(503).json({
        error: GEMINI_MISSING_ERROR,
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
    const apiKey = await ensureGeminiApiKey(true);
    if (!apiKey) {
      res.status(503).json({
        error: GEMINI_MISSING_ERROR,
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
    const providers = Array.isArray(registry.providers) ? registry.providers : [];
    const availableCount = providers.filter((p: any) => p?.status === 'available').length;
    res.json({
      settings: {
        enabled: state.settings.providerDiscoveryEnabled,
        autoRefresh: state.settings.providerDiscoveryAutoRefresh,
        intervalMinutes: state.settings.providerDiscoveryIntervalMinutes,
        approvalRequired: state.settings.providerDiscoveryApprovalRequired,
        routingProvider: state.settings.defaultProvider,
      },
      ...registry,
      providers,
      availableCount,
      discoveryCount: state.freeLlmDiscoveries.length,
      discoveredApiCount: state.discoveredApiRows.length,
    });
  });

  app.post('/api/provider-discovery/refresh', async (_req: Request, res: Response) => {
    if (!state.settings.providerDiscoveryEnabled) { res.status(409).json({ error: 'Provider discovery is disabled' }); return; }
    try {
      const { registry, stdout, stderr } = await runProviderRegistryRefresh();
      const providers = Array.isArray(registry.providers) ? registry.providers : [];
      const availableCount = providers.filter((p: any) => p?.status === 'available').length;
      logActivity('Provider inventory refreshed', `${providers.length} providers checked (${availableCount} live)`, 'route', 'Provider Discovery');
      persistState();
      res.json({
        ...registry,
        providers,
        availableCount,
        discoveryCount: state.freeLlmDiscoveries.length,
        discoveredApiCount: state.discoveredApiRows.length,
        output: stdout,
        warnings: stderr,
      });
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
    const nameTaken = state.agents.some((a) => a.name.trim().toLowerCase() === name.toLowerCase());
    if (nameTaken) {
      res.status(409).json({
        error: `An agent named "${name}" already exists. All agent names must be unique.`,
      });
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
      isAgentic: true,
      primaryTask:
        typeof body.primaryTask === 'string' && body.primaryTask.trim()
          ? body.primaryTask.trim().slice(0, 600)
          : undefined,
      skills: Array.isArray(body.skills) ? body.skills : undefined,
      integrations: Array.isArray(body.integrations)
        ? body.integrations.filter((i): i is string => typeof i === 'string' && i.trim().length > 0)
        : undefined,
      builtInMemory: body.builtInMemory,
      agenticLoop: body.agenticLoop,
    };

    const hydrated = ensureOpenClawAgentProfile(created);
    state.agents = [hydrated, ...state.agents];
    logActivity('New agent deployed', `${hydrated.name} · ${hydrated.role} (${hydrated.model}) · OpenClaw 5/5`, 'deploy');
    persistState();
    res.status(201).json(hydrated);
  });

  const VALID_AGENT_ROLES = new Set<AgentRecord['role']>([
    'Orchestrator',
    'Engineering',
    'Research',
    'Operations',
    'Security',
    'Content',
  ]);
  const VALID_MEMORY_SCOPES = new Set<AgentRecord['memoryScope']>(['Global', 'Workspace', 'Session']);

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
    const nextName =
      typeof body.name === 'string' && body.name.trim()
        ? body.name.trim().slice(0, 80)
        : existing.name;
    const duplicate = state.agents.some(
      (a) => a.id !== existing.id && a.name.trim().toLowerCase() === nextName.toLowerCase()
    );
    if (duplicate) {
      res.status(409).json({
        error: `An agent named "${nextName}" already exists. All agent names must be unique.`,
      });
      return;
    }
    const nextRole =
      body.role && VALID_AGENT_ROLES.has(body.role) ? body.role : existing.role;
    const nextProvider =
      typeof body.provider === 'string' && body.provider.trim()
        ? (body.provider.trim().slice(0, 40) as AgentRecord['provider'])
        : existing.provider;
    const nextOwner =
      typeof body.owner === 'string' && body.owner.trim()
        ? body.owner.trim().slice(0, 60)
        : existing.owner;
    const nextMemoryScope =
      body.memoryScope && VALID_MEMORY_SCOPES.has(body.memoryScope)
        ? body.memoryScope
        : existing.memoryScope;
    const nextTools = Array.isArray(body.tools)
      ? Array.from(
          new Set(
            body.tools
              .filter((t): t is string => typeof t === 'string' && t.trim().length > 0)
              .map((t) => t.trim().slice(0, 60))
          )
        )
      : existing.tools;

    const updated: AgentRecord = {
      ...existing,
      name: nextName,
      role: nextRole,
      provider: nextProvider,
      owner: nextOwner,
      memoryScope: nextMemoryScope,
      tools: nextTools,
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
        typeof body.model === 'string' && body.model.trim()
          ? body.model.trim().slice(0, 80)
          : existing.model,
      systemPrompt:
        typeof body.systemPrompt === 'string' && body.systemPrompt.trim()
          ? body.systemPrompt.trim().slice(0, 2000)
          : existing.systemPrompt,
      primaryTask:
        typeof body.primaryTask === 'string' && body.primaryTask.trim()
          ? body.primaryTask.trim().slice(0, 600)
          : existing.primaryTask,
      skills: Array.isArray(body.skills)
        ? body.skills
            .filter(
              (s) =>
                s &&
                typeof s.name === 'string' &&
                s.name.trim().length > 0 &&
                typeof s.openClawSkill === 'string' &&
                s.openClawSkill.trim().length > 0
            )
            .map((s, i) => ({
              id: typeof s.id === 'string' && s.id.trim() ? s.id.trim().slice(0, 60) : `sk-${existing.id}-${i}`,
              name: s.name.trim().slice(0, 80),
              openClawSkill: s.openClawSkill.trim().slice(0, 60),
              purpose: typeof s.purpose === 'string' ? s.purpose.trim().slice(0, 240) : '',
            }))
        : existing.skills,
      integrations: Array.isArray(body.integrations)
        ? Array.from(
            new Set(
              body.integrations
                .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
                .map((item) => item.trim().slice(0, 80))
            )
          )
        : existing.integrations,
      builtInMemory: body.builtInMemory
        ? {
            enabled: true,
            filePath:
              typeof body.builtInMemory.filePath === 'string' && body.builtInMemory.filePath.trim()
                ? body.builtInMemory.filePath.trim().slice(0, 120)
                : existing.builtInMemory?.filePath || `memory/${existing.codename}.md`,
            dailyLogPath:
              typeof body.builtInMemory.dailyLogPath === 'string' && body.builtInMemory.dailyLogPath.trim()
                ? body.builtInMemory.dailyLogPath.trim().slice(0, 120)
                : existing.builtInMemory?.dailyLogPath || `memory/${new Date().toISOString().slice(0, 10)}.md`,
            scope: nextMemoryScope,
            retention:
              typeof body.builtInMemory.retention === 'string' && body.builtInMemory.retention.trim()
                ? body.builtInMemory.retention.trim().slice(0, 160)
                : existing.builtInMemory?.retention || 'Persistent workspace memory & daily logs',
            entries: Array.isArray(body.builtInMemory.entries)
              ? body.builtInMemory.entries.slice(0, 40)
              : existing.builtInMemory?.entries ?? [],
          }
        : existing.builtInMemory
          ? { ...existing.builtInMemory, scope: nextMemoryScope }
          : existing.builtInMemory,
      agenticLoop: body.agenticLoop ?? existing.agenticLoop,
      isAgentic: true,
      lastActive: 'Just now',
    };

    const normalized = ensureOpenClawAgentProfile(updated);
    state.agents[idx] = normalized;

    // Cascade name & role changes across tasks and workflows so the dashboard stays synced
    if (updated.name !== existing.name || updated.role !== existing.role) {
      state.tasks = state.tasks.map((task) =>
        task.agentId === updated.id ? { ...task, agentName: updated.name } : task
      );
      state.workflows = state.workflows.map((wf) => ({
        ...wf,
        steps: wf.steps.map((step) =>
          step.agentId === updated.id
            ? { ...step, agentName: updated.name, role: updated.role }
            : step
        ),
      }));
    }

    if (body.status && body.status !== existing.status) {
      logActivity(
        nextStatus === 'Paused' ? 'Agent paused' : 'Agent status updated',
        `${updated.name} → ${nextStatus}`,
        'route'
      );
    } else {
      logActivity('Agent registry updated', `${updated.name} · ${updated.role} (${updated.model})`, 'route');
    }
    persistState();
    res.json(normalized);
  });

  app.post('/api/agents/:id/memory', (req: Request, res: Response) => {
    const idx = state.agents.findIndex((a) => a.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Agent not found' });
      return;
    }
    const body = (req.body ?? {}) as { title?: unknown; detail?: unknown; kind?: unknown };
    const title = typeof body.title === 'string' ? body.title.trim().slice(0, 100) : '';
    const detail = typeof body.detail === 'string' ? body.detail.trim().slice(0, 600) : '';
    if (!title || !detail) {
      res.status(400).json({ error: 'Both memory title and detail are required.' });
      return;
    }
    const validKinds = new Set(['decision', 'lesson', 'context', 'verification']);
    const kind =
      typeof body.kind === 'string' && validKinds.has(body.kind)
        ? (body.kind as 'decision' | 'lesson' | 'context' | 'verification')
        : 'context';
    const target = ensureOpenClawAgentProfile(state.agents[idx]);
    const entry = {
      id: `mem-${target.id}-${Date.now()}`,
      title,
      detail,
      kind,
      recordedAt: new Date().toISOString().slice(0, 10),
    };
    const nextMemory = {
      ...target.builtInMemory!,
      entries: [entry, ...(target.builtInMemory?.entries ?? [])].slice(0, 40),
    };
    const updated: AgentRecord = {
      ...target,
      builtInMemory: nextMemory,
      lastActive: 'Just now',
    };
    state.agents[idx] = updated;
    logActivity('Agent memory recorded', `${updated.name} · ${title}`, 'route', updated.name);
    persistState();
    res.status(201).json({ entry, agent: updated });
  });

  app.post('/api/agents/:id/test', (req: Request, res: Response) => {
    const idx = state.agents.findIndex((a) => a.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Agent not found' });
      return;
    }
    const target = ensureOpenClawAgentProfile(state.agents[idx]);
    const linkedTaskCount = state.tasks.filter((t) => t.agentId === target.id).length;
    const linkedWorkflowCount = state.workflows.filter((wf) =>
      wf.steps.some((step) => step.agentId === target.id)
    ).length;
    const linkedEnvKeyCount = state.envRows.filter(
      (r) => r.key.trim().length > 0 && (r.assignedAgentIds ?? []).includes(target.id)
    ).length;
    const readiness = evaluateAgentOpenClawReadiness(
      target,
      linkedTaskCount,
      linkedWorkflowCount,
      linkedEnvKeyCount
    );
    const verificationEntry = {
      id: `mem-${target.id}-chk-${Date.now()}`,
      title: `OpenClaw readiness ${readiness.score}/${readiness.total}`,
      detail: `Verified agentic loop (${target.agenticLoop?.steps.length ?? 0} steps), built-in memory (${target.builtInMemory?.filePath}), ${target.skills?.length ?? 0} skills, ${linkedTaskCount} task(s), ${linkedWorkflowCount} workflow(s), and ${target.integrations?.length ?? 0} integration(s).`,
      kind: 'verification' as const,
      recordedAt: new Date().toISOString().slice(0, 10),
    };
    const updated: AgentRecord = {
      ...target,
      builtInMemory: {
        ...target.builtInMemory!,
        entries: [verificationEntry, ...(target.builtInMemory?.entries ?? [])].slice(0, 40),
      },
      tasksCompleted: target.tasksCompleted + 1,
      monthlyTokensM: Number((target.monthlyTokensM + 0.04).toFixed(2)),
      lastActive: 'Just now',
    };
    state.agents[idx] = updated;
    logActivity(
      'OpenClaw diagnostic passed',
      `${updated.name} · ${readiness.score}/${readiness.total} pillars verified`,
      'complete',
      updated.name
    );
    persistState();
    res.json({ ok: true, agent: updated, readiness });
  });

  app.delete('/api/agents/:id', (req: Request, res: Response) => {
    const target = state.agents.find((a) => a.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: 'Agent not found' });
      return;
    }
    state.agents = state.agents.filter((a) => a.id !== req.params.id);
    state.envRows = state.envRows.map((row) =>
      Array.isArray(row.assignedAgentIds) && row.assignedAgentIds.includes(req.params.id)
        ? { ...row, assignedAgentIds: row.assignedAgentIds.filter((id) => id !== req.params.id) }
        : row
    );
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
      body.applicationType === 'mobile' ||
      body.applicationType === 'webapp'
        ? { applicationType: body.applicationType }
        : {}),
      ...(typeof body.deployedToPortfolio === 'boolean'
        ? { deployedToPortfolio: body.deployedToPortfolio }
        : {}),
      ...(typeof body.deployedToWebApps === 'boolean'
        ? { deployedToWebApps: body.deployedToWebApps }
        : {}),
      ...(typeof body.deployedToAppProjects === 'boolean'
        ? { deployedToAppProjects: body.deployedToAppProjects }
        : {}),
      ...(Array.isArray(body.openClawIntegrations)
        ? {
            openClawIntegrations: body.openClawIntegrations
              .filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
              .map((x) => x.trim().slice(0, 80))
              .slice(0, 16),
          }
        : {}),
      ...(Array.isArray(body.openClawSpecialists)
        ? {
            openClawSpecialists: body.openClawSpecialists
              .filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
              .map((x) => x.trim().slice(0, 40))
              .slice(0, 10),
          }
        : {}),
      gate8Approved: Boolean(body.gate8Approved),
      ...(typeof body.gate8ApprovedAt === 'string' && body.gate8ApprovedAt.trim()
        ? { gate8ApprovedAt: body.gate8ApprovedAt.trim() }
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

  app.post('/api/applications/enhance-description', async (req: Request, res: Response) => {
    const apiKey = await ensureGeminiApiKey();
    if (!apiKey) {
      res.status(503).json({
        error: GEMINI_MISSING_ERROR,
      });
      return;
    }

    const body = req.body as {
      description?: unknown;
      name?: unknown;
      agents?: unknown;
      workflowName?: unknown;
    };

    const description =
      typeof body.description === 'string' ? body.description.trim() : '';
    const name =
      typeof body.name === 'string' ? body.name.trim().slice(0, 120) : '';
    const workflowName =
      typeof body.workflowName === 'string' ? body.workflowName.trim().slice(0, 120) : '';
    const agentNames = Array.isArray(body.agents)
      ? body.agents
          .filter((a): a is string => typeof a === 'string' && a.trim().length > 0)
          .map((a) => a.trim().slice(0, 60))
          .slice(0, 8)
      : [];

    if (!description || description.length < 4) {
      res.status(400).json({ error: 'Enter a short description to enhance.' });
      return;
    }
    if (description.length > 2000) {
      res.status(400).json({ error: 'Description must be 2,000 characters or fewer.' });
      return;
    }

    const systemInstruction = `You are a concise technical product editor.
Edit and enhance the user's draft short description for a multi-agent AI project application.
Rules:
- Fix grammar, spelling, clarity, and phrasing.
- Keep it crisp and practical: 1 to 2 clear sentences (max ~45 words).
- Preserve the user's real intent—do not invent fake metrics, URLs, or unrelated features.
- Return ONLY the polished description text (no quotes, no markdown, no labels, no preamble).`;

    const promptText = [
      name ? `Application Name: ${name}` : '',
      agentNames.length ? `Assigned Agents: ${agentNames.join(', ')}` : '',
      workflowName ? `Workflow: ${workflowName}` : '',
      `Draft Description: ${description}`,
    ]
      .filter(Boolean)
      .join('\n');

    const ai = getGeminiClient(apiKey);
    const runCall = () =>
      ai.interactions.create({
        model: 'gemini-helium',
        system_instruction: systemInstruction,
        input: promptText,
        generation_config: { thinking_level: 'low' },
        store: false,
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

      const enhanced = interaction.output_text?.trim().replace(/^["']|["']$/g, '').trim();
      if (!enhanced) {
        res.status(502).json({ error: 'Empty response while enhancing description.' });
        return;
      }

      res.json({ enhanced });
    } catch (err: any) {
      const status = Number(err?.status ?? err?.code ?? 502);
      res.status(status >= 400 && status < 600 ? status : 502).json({
        error: err?.message || 'Unable to enhance description right now.',
      });
    }
  });

  app.post('/api/applications/agentic-plan', async (req: Request, res: Response) => {
    const apiKey = await ensureGeminiApiKey();
    if (!apiKey) {
      res.status(503).json({
        error: GEMINI_MISSING_ERROR,
      });
      return;
    }

    const body = req.body as {
      applicationId?: unknown;
      name?: unknown;
      summary?: unknown;
      workflowName?: unknown;
      integrations?: unknown;
      specialists?: unknown;
      gate8Approved?: unknown;
    };

    const name = typeof body.name === 'string' ? body.name.trim().slice(0, 120) : '';
    const summary = typeof body.summary === 'string' ? body.summary.trim().slice(0, 2000) : '';
    const workflowName =
      typeof body.workflowName === 'string' ? body.workflowName.trim().slice(0, 120) : 'Custom Pipeline';
    const integrations = Array.isArray(body.integrations)
      ? body.integrations
          .filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
          .map((x) => x.trim().slice(0, 80))
          .slice(0, 16)
      : [];
    const specialists = Array.isArray(body.specialists)
      ? body.specialists
          .filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
          .map((x) => x.trim().slice(0, 40))
          .slice(0, 10)
      : [
          'office-director',
          'office-researcher',
          'office-architect',
          'office-builder',
          'office-assessor',
          'office-publisher',
          'office-deployer',
        ];
    const gate8Approved = Boolean(body.gate8Approved);

    if (!name || !summary) {
      res.status(400).json({ error: 'Application name and description are required.' });
      return;
    }

    const systemInstruction = `You are the OpenClaw Main Agent orchestrating a multi-agent project application inside ElFabriX.
Execute the full 8-step OpenClaw Agentic Loop (Analyze, Plan, Execute, Observe, Evaluate, Correct, Validate, Report) and verify strict compliance with OpenClaw standards:
- Central Main Agent + 7 specialists: office-director, office-researcher, office-architect, office-builder, office-assessor, office-publisher, office-deployer.
- Least-privilege tool access & zero hardcoded secrets (server-side env vars only).
- Safe parameterized storage / input validation.
- Independent QA assessment with evidence before release.
- Gate #8 Human Release Approval required before any live release or external send.
- Verified rollback plan and MEMORY.md entry.
Return strictly valid JSON matching the schema. Keep outputs concise, concrete, and tailored specifically to the project.`;

    const promptText = [
      `PROJECT NAME: ${name}`,
      `WORKFLOW PIPELINE: ${workflowName}`,
      `DESCRIPTION: ${summary}`,
      `SELECTED OPENCLAW INTEGRATIONS: ${integrations.join(', ') || 'Standard OpenClaw safe defaults'}`,
      `ACTIVE SPECIALISTS: ${specialists.join(', ')}`,
      `GATE #8 HUMAN APPROVAL STATUS: ${gate8Approved ? 'Approved by Authorized User' : 'Awaiting Human Approval (Block Live Release)'}`,
    ].join('\n');

    const schema = {
      type: 'object',
      properties: {
        loopSteps: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              step: {
                type: 'string',
                enum: [
                  'Analyze',
                  'Plan',
                  'Execute',
                  'Observe',
                  'Evaluate',
                  'Correct',
                  'Validate',
                  'Report',
                ],
              },
              owner: { type: 'string' },
              output: { type: 'string' },
              status: { type: 'string', enum: ['Completed', 'Verified'] },
            },
            required: ['step', 'owner', 'output', 'status'],
          },
        },
        specialistAssignments: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              agentId: { type: 'string' },
              name: { type: 'string' },
              deliverable: { type: 'string' },
            },
            required: ['agentId', 'name', 'deliverable'],
          },
        },
        complianceChecks: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              rule: { type: 'string' },
              passed: { type: 'boolean' },
              note: { type: 'string' },
            },
            required: ['rule', 'passed', 'note'],
          },
        },
        memoryEntry: { type: 'string' },
        rollbackPlan: { type: 'string' },
      },
      required: [
        'loopSteps',
        'specialistAssignments',
        'complianceChecks',
        'memoryEntry',
        'rollbackPlan',
      ],
    };

    const ai = getGeminiClient(apiKey);
    const runCall = () =>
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
        res.status(502).json({ error: 'Empty response from OpenClaw Main Agent.' });
        return;
      }

      const parsed = JSON.parse(rawJson);
      const run = {
        ranAt: new Date().toLocaleTimeString('en-US', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        }),
        model: 'gemini-helium',
        loopSteps: Array.isArray(parsed.loopSteps) ? parsed.loopSteps.slice(0, 8) : [],
        specialistAssignments: Array.isArray(parsed.specialistAssignments)
          ? parsed.specialistAssignments.slice(0, 7)
          : [],
        complianceChecks: Array.isArray(parsed.complianceChecks)
          ? parsed.complianceChecks.slice(0, 8)
          : [],
        memoryEntry:
          typeof parsed.memoryEntry === 'string'
            ? parsed.memoryEntry.trim()
            : `Verified OpenClaw compliance for ${name}.`,
        rollbackPlan:
          typeof parsed.rollbackPlan === 'string'
            ? parsed.rollbackPlan.trim()
            : 'Restore previous verified release snapshot and disable external senders.',
      };

      const applicationId =
        typeof body.applicationId === 'string' ? body.applicationId.trim() : '';
      if (applicationId) {
        const idx = state.applications.findIndex((a) => a.id === applicationId);
        if (idx !== -1) {
          state.applications[idx] = {
            ...state.applications[idx],
            lastAgenticRun: run,
            lastRun: 'Just now',
          };
          logActivity(
            'OpenClaw agentic loop completed',
            `${state.applications[idx].name} · 8 steps verified`,
            'complete',
            'Main Agent'
          );
          persistState();
        }
      }

      res.json(run);
    } catch (err: any) {
      const status = Number(err?.status ?? err?.code ?? 502);
      res.status(status >= 400 && status < 600 ? status : 502).json({
        error: err?.message || 'Unable to run OpenClaw agentic loop right now.',
      });
    }
  });

  app.post('/api/webapps/design', async (req: Request, res: Response) => {
    const apiKey = await ensureGeminiApiKey();
    if (!apiKey) {
      res.status(503).json({
        error: GEMINI_MISSING_ERROR,
      });
      return;
    }

    const body = req.body as {
      name?: unknown;
      brief?: unknown;
      audience?: unknown;
      layoutStyle?: unknown;
      frontendStack?: unknown;
      backendStack?: unknown;
      accentColor?: unknown;
      features?: unknown;
    };

    const name = typeof body.name === 'string' ? body.name.trim().slice(0, 120) : '';
    const brief = typeof body.brief === 'string' ? body.brief.trim().slice(0, 2000) : '';
    const audience =
      typeof body.audience === 'string' ? body.audience.trim().slice(0, 160) : 'General users';
    const layoutStyle =
      typeof body.layoutStyle === 'string' ? body.layoutStyle.trim().slice(0, 80) : 'SaaS Dashboard';
    const frontendStack =
      typeof body.frontendStack === 'string'
        ? body.frontendStack.trim().slice(0, 100)
        : 'React + Vite + Tailwind';
    const backendStack =
      typeof body.backendStack === 'string'
        ? body.backendStack.trim().slice(0, 100)
        : 'Express API + SQLite';
    const accentColor =
      typeof body.accentColor === 'string' ? body.accentColor.trim().slice(0, 32) : '#38bdf8';
    const features = Array.isArray(body.features)
      ? body.features
          .filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
          .map((x) => x.trim().slice(0, 60))
          .slice(0, 24)
      : [];
    const rawMcpServers = Array.isArray((body as { mcpServers?: unknown }).mcpServers)
      ? ((body as { mcpServers?: unknown[] }).mcpServers ?? [])
      : [];
    const mcpServers = rawMcpServers
      .slice(0, 16)
      .map((item) => {
        const entry = item && typeof item === 'object' ? (item as Record<string, unknown>) : {};
        return {
          name: typeof entry.name === 'string' ? entry.name.trim().slice(0, 80) : '',
          category: typeof entry.category === 'string' ? entry.category.trim().slice(0, 50) : '',
          transport: typeof entry.transport === 'string' ? entry.transport.trim().slice(0, 16) : 'stdio',
          tools: Array.isArray(entry.tools)
            ? entry.tools
                .filter((t): t is string => typeof t === 'string' && t.trim().length > 0)
                .map((t) => t.trim().slice(0, 48))
                .slice(0, 6)
            : [],
        };
      })
      .filter((s) => s.name.length > 0);

    if (!name || !brief) {
      res.status(400).json({ error: 'WebApp name and brief are required.' });
      return;
    }

    const systemInstruction = `You are a senior product architect and web engineer designing a modern, production-ready WebApp or Website blueprint.
Return strictly valid JSON matching the requested schema. Tailor every route, entity, API endpoint, token, MCP workflow step, modern web capability, and checklist item specifically to the user's brief, stack, audience, and connected MCP servers. Include modern web standards (responsive mobile-first layout, WCAG AA accessibility, Core Web Vitals, SEO/OpenGraph/JSON-LD, security headers, dark/light design tokens, and PWA readiness where appropriate). Keep copy concise, practical, and free of placeholders or secrets.`;

    const mcpSummary = mcpServers.length
      ? mcpServers
          .map(
            (s) =>
              `- ${s.name} (${s.category || 'MCP'}, ${s.transport}${
                s.tools.length ? `; tools: ${s.tools.join(', ')}` : ''
              })`
          )
          .join('\n')
      : 'None explicitly attached (recommend practical MCP servers such as Context7, Figma, shadcn/ui, Playwright, Lighthouse)';

    const promptText = [
      `WEBAPP NAME: ${name}`,
      `BRIEF: ${brief}`,
      `TARGET AUDIENCE: ${audience}`,
      `LAYOUT STYLE: ${layoutStyle}`,
      `FRONTEND STACK: ${frontendStack}`,
      `BACKEND & DATA: ${backendStack}`,
      `PRIMARY ACCENT COLOR: ${accentColor}`,
      `REQUESTED FEATURES: ${features.join(', ') || 'Core responsive CRUD & settings'}`,
      `CONNECTED MCP SERVERS:\n${mcpSummary}`,
    ].join('\n');

    const schema = {
      type: 'object',
      properties: {
        tagline: { type: 'string' },
        architectureSummary: { type: 'string' },
        techStack: {
          type: 'object',
          properties: {
            frontend: { type: 'string' },
            backend: { type: 'string' },
            database: { type: 'string' },
            hosting: { type: 'string' },
          },
          required: ['frontend', 'backend', 'database', 'hosting'],
        },
        pages: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              route: { type: 'string' },
              name: { type: 'string' },
              purpose: { type: 'string' },
              components: { type: 'array', items: { type: 'string' } },
            },
            required: ['route', 'name', 'purpose', 'components'],
          },
        },
        dataModel: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              entity: { type: 'string' },
              fields: { type: 'array', items: { type: 'string' } },
              notes: { type: 'string' },
            },
            required: ['entity', 'fields', 'notes'],
          },
        },
        apiEndpoints: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              method: { type: 'string', enum: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE'] },
              path: { type: 'string' },
              purpose: { type: 'string' },
            },
            required: ['method', 'path', 'purpose'],
          },
        },
        designTokens: {
          type: 'object',
          properties: {
            primaryColor: { type: 'string' },
            surfaceColor: { type: 'string' },
            fontPairing: { type: 'string' },
            layoutStyle: { type: 'string' },
          },
          required: ['primaryColor', 'surfaceColor', 'fontPairing', 'layoutStyle'],
        },
        mcpPlan: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              server: { type: 'string' },
              phase: { type: 'string' },
              usage: { type: 'string' },
            },
            required: ['server', 'phase', 'usage'],
          },
        },
        modernCapabilities: {
          type: 'array',
          items: { type: 'string' },
        },
        deploymentChecklist: { type: 'array', items: { type: 'string' } },
        readmeSnippet: { type: 'string' },
      },
      required: [
        'tagline',
        'architectureSummary',
        'techStack',
        'pages',
        'dataModel',
        'apiEndpoints',
        'designTokens',
        'mcpPlan',
        'modernCapabilities',
        'deploymentChecklist',
        'readmeSnippet',
      ],
    };

    const ai = getGeminiClient(apiKey);
    const runCall = () =>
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
        res.status(502).json({ error: 'Empty response from design generator.' });
        return;
      }

      const parsed = JSON.parse(rawJson);
      res.json({
        ...parsed,
        generatedAt: new Date().toLocaleTimeString('en-US', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        }),
        model: 'gemini-helium',
      });
    } catch (err: any) {
      const status = Number(err?.status ?? err?.code ?? 502);
      res.status(status >= 400 && status < 600 ? status : 502).json({
        error: err?.message || 'Unable to generate WebApp design blueprint right now.',
      });
    }
  });

  const escapeHtml = (value: string): string =>
    value
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');

  const SAFE_REPO_NAME_RE = /^[a-zA-Z0-9._-]{1,100}$/;
  const SAFE_BRANCH_RE = /^[a-zA-Z0-9._/-]{1,80}$/;
  const SAFE_HOSTINGER_USER_RE = /^[a-zA-Z0-9_-]{1,64}$/;
  const SAFE_DOMAIN_RE = /^[a-zA-Z0-9.-]{1,120}$/;
  const SAFE_GITHUB_URL_RE =
    /^(?:https:\/\/github\.com\/[a-zA-Z0-9._-]+\/[a-zA-Z0-9._-]+(?:\.git)?|git@github\.com:[a-zA-Z0-9._-]+\/[a-zA-Z0-9._-]+(?:\.git)?)$/;

  app.get('/api/webapps/integrations/status', async (_req: Request, res: Response) => {
    const githubToken = await ensureNamedSecret(['GITHUB_TOKEN', 'GITHUB_API_KEY', 'GITHUB_PAT']);
    const hostingerToken = await ensureNamedSecret(['HOSTINGER_API_TOKEN', 'HOSTINGER_TOKEN', 'HOSTINGER_API_KEY']);
    const defaultHostingerUsername = resolveNamedSecret(['HOSTINGER_USERNAME']);
    const defaultHostingerDomain = resolveNamedSecret(['HOSTINGER_DOMAIN']);
    let githubLogin: string | undefined;
    let githubVerified = false;
    let githubError: string | undefined;
    let hostingerVerified = false;
    let hostingerWebsiteCount: number | undefined;
    let hostingerError: string | undefined;

    if (githubToken) {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 5000);
        const ghRes = await fetch('https://api.github.com/user', {
          headers: {
            Authorization: `Bearer ${githubToken}`,
            Accept: 'application/vnd.github+json',
            'User-Agent': 'ElFabriX-WebApp-Studio',
          },
          signal: controller.signal,
        });
        clearTimeout(timer);
        if (ghRes.ok) {
          githubVerified = true;
          const user = (await ghRes.json()) as { login?: string };
          if (typeof user.login === 'string') githubLogin = user.login;
        } else {
          githubError = `GitHub returned HTTP ${ghRes.status}. Verify token scopes (repo).`;
        }
      } catch {
        githubError = 'GitHub API lookup timed out or was unreachable.';
      }
    }

    if (hostingerToken) {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 5000);
        const hRes = await fetch('https://developers.hostinger.com/api/hosting/v1/websites', {
          headers: {
            Authorization: `Bearer ${hostingerToken}`,
            Accept: 'application/json',
          },
          signal: controller.signal,
        });
        clearTimeout(timer);
        if (hRes.ok) {
          hostingerVerified = true;
          const payload = (await hRes.json().catch(() => ({}))) as { data?: unknown[] };
          const items = Array.isArray(payload) ? payload : Array.isArray(payload?.data) ? payload.data : [];
          hostingerWebsiteCount = items.length;
        } else {
          hostingerError = `Hostinger returned HTTP ${hRes.status}. Verify HOSTINGER_API_TOKEN.`;
        }
      } catch {
        hostingerError = 'Hostinger API lookup timed out or was unreachable.';
      }
    }

    res.json({
      githubConfigured: Boolean(githubToken),
      githubVerified,
      defaultGithubOwner: 'Elmer279',
      ...(githubLogin ? { githubLogin } : {}),
      ...(githubError ? { githubError } : {}),
      hostingerConfigured: Boolean(hostingerToken),
      hostingerVerified,
      ...(typeof hostingerWebsiteCount === 'number' ? { hostingerWebsiteCount } : {}),
      ...(hostingerError ? { hostingerError } : {}),
      defaultHostingerUsername,
      defaultHostingerDomain,
    });
  });

  app.get('/api/webapps/github/repos', async (req: Request, res: Response) => {
    const rawOwner =
      typeof req.query.owner === 'string' && req.query.owner.trim()
        ? req.query.owner.trim().replace(/\/+$/, '')
        : 'Elmer279';
    if (!/^[a-zA-Z0-9-]{1,39}$/.test(rawOwner)) {
      res.status(400).json({ error: 'Invalid GitHub owner username.' });
      return;
    }

    const githubToken = await ensureNamedSecret(['GITHUB_TOKEN', 'GITHUB_API_KEY', 'GITHUB_PAT']);
    const ghHeaders: Record<string, string> = {
      Accept: 'application/vnd.github+json',
      'User-Agent': 'ElFabriX-WebApp-Studio',
      'X-GitHub-Api-Version': '2022-11-28',
      ...(githubToken ? { Authorization: `Bearer ${githubToken}` } : {}),
    };

    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 8000);
      const endpoint = githubToken
        ? 'https://api.github.com/user/repos?per_page=100&sort=updated&affiliation=owner'
        : `https://api.github.com/users/${encodeURIComponent(rawOwner)}/repos?per_page=100&sort=updated&type=owner`;
      const ghRes = await fetch(endpoint, { headers: ghHeaders, signal: controller.signal });
      clearTimeout(timer);

      if (!ghRes.ok) {
        const errPayload = (await ghRes.json().catch(() => ({}))) as { message?: string };
        res.status(ghRes.status).json({
          owner: rawOwner,
          authenticated: Boolean(githubToken),
          repos: [],
          error:
            errPayload.message ||
            `GitHub API returned ${ghRes.status} while loading ${rawOwner}/ repositories.`,
        });
        return;
      }

      const rawRepos = (await ghRes.json()) as Array<{
        id: number;
        name: string;
        full_name: string;
        description: string | null;
        private: boolean;
        html_url: string;
        clone_url: string;
        ssh_url: string;
        default_branch: string;
        language: string | null;
        stargazers_count: number;
        forks_count: number;
        open_issues_count: number;
        updated_at: string;
        owner?: { login?: string };
      }>;

      const lowerOwner = rawOwner.toLowerCase();
      const repos = (Array.isArray(rawRepos) ? rawRepos : [])
        .filter((repo) =>
          githubToken ? (repo.owner?.login || '').toLowerCase() === lowerOwner : true
        )
        .map((repo) => ({
          id: repo.id,
          name: repo.name,
          fullName: repo.full_name,
          description: repo.description || '',
          isPrivate: Boolean(repo.private),
          htmlUrl: repo.html_url,
          cloneUrl: repo.clone_url,
          sshUrl: repo.ssh_url,
          defaultBranch: repo.default_branch || 'main',
          language: repo.language || '',
          stars: repo.stargazers_count || 0,
          forks: repo.forks_count || 0,
          openIssues: repo.open_issues_count || 0,
          updatedAt: repo.updated_at || '',
        }));

      res.json({
        owner: rawOwner,
        authenticated: Boolean(githubToken),
        repos,
      });
    } catch (err: any) {
      res.status(502).json({
        owner: rawOwner,
        authenticated: Boolean(githubToken),
        repos: [],
        error: err?.message || `Could not reach GitHub for ${rawOwner}/ repositories.`,
      });
    }
  });

  app.get('/api/webapps/hostinger/websites', async (_req: Request, res: Response) => {
    const hostingerToken = await ensureNamedSecret(['HOSTINGER_API_TOKEN', 'HOSTINGER_TOKEN', 'HOSTINGER_API_KEY']);
    if (!hostingerToken) {
      res.status(503).json({
        error:
          'Hostinger API token is not configured. Add HOSTINGER_API_TOKEN in Settings → API Integrations or server Secrets.',
      });
      return;
    }

    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 8000);
      const hRes = await fetch('https://developers.hostinger.com/api/hosting/v1/websites', {
        headers: {
          Authorization: `Bearer ${hostingerToken}`,
          Accept: 'application/json',
        },
        signal: controller.signal,
      });
      clearTimeout(timer);

      if (!hRes.ok) {
        const errText = await hRes.text();
        res.status(hRes.status).json({
          error: `Hostinger API returned ${hRes.status}: ${errText.slice(0, 200)}`,
        });
        return;
      }

      const payload = (await hRes.json()) as {
        data?: Array<{ domain?: string; username?: string }>;
      };
      const items = Array.isArray(payload)
        ? payload
        : Array.isArray(payload?.data)
        ? payload.data
        : [];
      const websites = items
        .filter(
          (w): w is { domain: string; username: string } =>
            Boolean(w && typeof w.domain === 'string' && typeof w.username === 'string')
        )
        .map((w) => ({
          domain: w.domain,
          username: w.username,
        }));

      res.json({ websites });
    } catch (err: any) {
      res.status(502).json({
        error: err?.message || 'Unable to load Hostinger websites.',
      });
    }
  });

  app.post('/api/webapps/github/sync', async (req: Request, res: Response) => {
    const githubToken = await ensureNamedSecret(['GITHUB_TOKEN', 'GITHUB_API_KEY', 'GITHUB_PAT']);
    if (!githubToken) {
      res.status(503).json({
        error: 'GitHub token is not configured. Add GITHUB_TOKEN in Settings → API Integrations or server Secrets.',
      });
      return;
    }

    const body = req.body as {
      applicationId?: unknown;
      repoName?: unknown;
      description?: unknown;
      isPrivate?: unknown;
      branch?: unknown;
      createIfMissing?: unknown;
      commitMessage?: unknown;
      webapp?: {
        name?: unknown;
        brief?: unknown;
        audience?: unknown;
        layoutStyle?: unknown;
        frontendStack?: unknown;
        backendStack?: unknown;
        accentColor?: unknown;
        features?: unknown;
        blueprint?: unknown;
        mcpConfigJson?: unknown;
        mcpEnvKeys?: unknown;
      };
    };

    const rawRepoName = typeof body.repoName === 'string' ? body.repoName.trim() : '';
    const repoName = rawRepoName
      .toLowerCase()
      .replace(/[^a-z0-9._-]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 100);
    if (!repoName || !SAFE_REPO_NAME_RE.test(repoName)) {
      res.status(400).json({ error: 'Provide a valid GitHub repository name (letters, numbers, hyphens).' });
      return;
    }

    const branch =
      typeof body.branch === 'string' && body.branch.trim()
        ? body.branch.trim()
        : 'main';
    if (!SAFE_BRANCH_RE.test(branch) || branch.includes('..') || branch.startsWith('/')) {
      res.status(400).json({ error: 'Invalid Git branch name.' });
      return;
    }

    const isPrivate = body.isPrivate !== false;
    const createIfMissing = body.createIfMissing !== false;
    const description =
      typeof body.description === 'string'
        ? body.description.trim().slice(0, 320)
        : 'WebApp created in ElFabriX WebApp Project Application';
    const commitMessage =
      typeof body.commitMessage === 'string' && body.commitMessage.trim()
        ? body.commitMessage.trim().slice(0, 180)
        : `Save ${repoName} from ElFabriX WebApp Studio`;

    const ghHeaders = {
      Authorization: `Bearer ${githubToken}`,
      Accept: 'application/vnd.github+json',
      'Content-Type': 'application/json',
      'User-Agent': 'ElFabriX-WebApp-Studio',
      'X-GitHub-Api-Version': '2022-11-28',
    };

    try {
      // 1. Identify authenticated GitHub user
      const userRes = await fetch('https://api.github.com/user', { headers: ghHeaders });
      if (!userRes.ok) {
        const errData = (await userRes.json().catch(() => ({}))) as { message?: string };
        res.status(userRes.status).json({
          error: errData.message || 'Invalid GITHUB_TOKEN. Verify token scopes (repo) in Settings > Secrets.',
        });
        return;
      }
      const ghUser = (await userRes.json()) as { login: string };
      const owner = ghUser.login;

      // 2. Check if repository exists; create if missing
      let repoData: {
        full_name: string;
        html_url: string;
        clone_url: string;
        ssh_url: string;
        default_branch?: string;
        private: boolean;
      };
      let created = false;

      const checkRes = await fetch(
        `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repoName)}`,
        { headers: ghHeaders }
      );

      if (checkRes.ok) {
        repoData = (await checkRes.json()) as typeof repoData;
      } else if (checkRes.status === 404 && createIfMissing) {
        const createRes = await fetch('https://api.github.com/user/repos', {
          method: 'POST',
          headers: ghHeaders,
          body: JSON.stringify({
            name: repoName,
            description,
            private: isPrivate,
            auto_init: false,
          }),
        });
        const createdPayload = (await createRes.json().catch(() => ({}))) as typeof repoData & {
          message?: string;
        };
        if (!createRes.ok) {
          res.status(createRes.status).json({
            error: createdPayload.message || 'Unable to create GitHub repository.',
          });
          return;
        }
        repoData = createdPayload;
        created = true;
      } else {
        const errPayload = (await checkRes.json().catch(() => ({}))) as { message?: string };
        res.status(checkRes.status).json({
          error: errPayload.message || `GitHub repository "${owner}/${repoName}" not accessible.`,
        });
        return;
      }

      // 3. Build clean, safe starter files from draft & AI blueprint
      const w = body.webapp ?? {};
      const appName = typeof w.name === 'string' && w.name.trim() ? w.name.trim() : repoName;
      const appBrief = typeof w.brief === 'string' ? w.brief.trim() : description;
      const frontendStack =
        typeof w.frontendStack === 'string' ? w.frontendStack.trim() : 'React + Vite + Tailwind';
      const backendStack =
        typeof w.backendStack === 'string' ? w.backendStack.trim() : 'Express API + SQLite';
      const layoutStyle =
        typeof w.layoutStyle === 'string' ? w.layoutStyle.trim() : 'SaaS Dashboard';
      const accentColor =
        typeof w.accentColor === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(w.accentColor.trim())
          ? w.accentColor.trim()
          : '#38bdf8';
      const features = Array.isArray(w.features)
        ? w.features.filter((f): f is string => typeof f === 'string').slice(0, 16)
        : [];
      const blueprint = w.blueprint && typeof w.blueprint === 'object' ? (w.blueprint as Record<string, any>) : null;

      const readmeContent =
        blueprint && typeof blueprint.readmeSnippet === 'string' && blueprint.readmeSnippet.trim()
          ? blueprint.readmeSnippet.trim() + '\n'
          : `# ${appName}\n\n${appBrief}\n\n## Architecture\n- **Layout:** ${layoutStyle}\n- **Frontend:** ${frontendStack}\n- **Backend & Data:** ${backendStack}\n\n## Core Capabilities\n${features.length ? features.map((f) => `- ${f}`).join('\n') : '- Responsive WebApp UI'}\n\n## Deployment\nManaged via GitHub + Hostinger Git Deployment.\n`;

      const designSpecJson = JSON.stringify(
        {
          name: appName,
          repository: repoData.full_name,
          branch,
          updatedAt: new Date().toISOString(),
          brief: appBrief,
          audience: typeof w.audience === 'string' ? w.audience.trim() : 'General users',
          layoutStyle,
          frontendStack,
          backendStack,
          accentColor,
          features,
          blueprint,
        },
        null,
        2
      );

      const indexHtml = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${escapeHtml(appName)}</title>
    <meta name="description" content="${escapeHtml(appBrief)}" />
    <style>
      :root { --accent: ${accentColor}; color-scheme: dark; }
      body { margin: 0; font-family: system-ui, -apple-system, sans-serif; background: #050c1d; color: #f1f5f9; }
      main { max-width: 780px; margin: 0 auto; padding: 64px 24px; }
      .badge { display: inline-block; font-size: 12px; color: var(--accent); border: 1px solid var(--accent); padding: 4px 10px; border-radius: 999px; }
      h1 { font-size: 2.25rem; margin: 16px 0 12px; }
      p { color: #cbd5e1; line-height: 1.6; }
      ul { color: #e2e8f0; line-height: 1.8; }
      .card { margin-top: 28px; padding: 20px; border-radius: 14px; background: #0b1936; border: 1px solid rgba(255,255,255,0.1); }
    </style>
  </head>
  <body>
    <main>
      <span class="badge">${escapeHtml(layoutStyle)}</span>
      <h1>${escapeHtml(appName)}</h1>
      <p>${escapeHtml(appBrief)}</p>
      <div class="card">
        <strong>Stack:</strong> ${escapeHtml(frontendStack)} · ${escapeHtml(backendStack)}
        ${features.length ? `<ul>${features.map((f) => `<li>${escapeHtml(f)}</li>`).join('')}</ul>` : ''}
      </div>
    </main>
  </body>
</html>
`;

      const packageJson = JSON.stringify(
        {
          name: repoName,
          version: '0.1.0',
          private: true,
          description: appBrief.slice(0, 140),
          scripts: {
            dev: 'vite',
            build: 'vite build',
            preview: 'vite preview',
          },
        },
        null,
        2
      );

      const mcpEnvKeys = Array.isArray(w.mcpEnvKeys)
        ? w.mcpEnvKeys
            .filter((k): k is string => typeof k === 'string' && /^[A-Z0-9_]{1,64}$/.test(k.trim()))
            .map((k) => k.trim())
            .slice(0, 20)
        : [];
      const envExampleLines = [`# Environment variables for ${appName}`, 'APP_URL='];
      if (mcpEnvKeys.length > 0) {
        envExampleLines.push('', '# Optional MCP Server Secrets');
        for (const key of mcpEnvKeys) {
          envExampleLines.push(`${key}=`);
        }
      }
      const envExample = `${envExampleLines.join('\n')}\n`;

      const filesToCommit: Array<{ path: string; content: string }> = [
        { path: 'README.md', content: readmeContent },
        { path: 'design-spec.json', content: designSpecJson },
        { path: 'index.html', content: indexHtml },
        { path: 'package.json', content: packageJson },
        { path: '.env.example', content: envExample },
      ];

      if (typeof w.mcpConfigJson === 'string' && w.mcpConfigJson.trim().length > 0) {
        try {
          const parsedMcp = JSON.parse(w.mcpConfigJson);
          if (parsedMcp && typeof parsedMcp === 'object') {
            filesToCommit.push({
              path: '.mcp.json',
              content: JSON.stringify(parsedMcp, null, 2),
            });
          }
        } catch {
          // Skip invalid .mcp.json payloads safely
        }
      }

      // 4. Upsert files sequentially so GitHub doesn't race branch HEAD updates
      const committedPaths: string[] = [];
      for (const file of filesToCommit) {
        const encodedPath = file.path.split('/').map(encodeURIComponent).join('/');
        const contentsUrl = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repoName)}/contents/${encodedPath}`;

        let existingSha: string | undefined;
        const shaRes = await fetch(`${contentsUrl}?ref=${encodeURIComponent(branch)}`, {
          headers: ghHeaders,
        });
        if (shaRes.ok) {
          const existingFile = (await shaRes.json()) as { sha?: string };
          existingSha = existingFile.sha;
        }

        const putRes = await fetch(contentsUrl, {
          method: 'PUT',
          headers: ghHeaders,
          body: JSON.stringify({
            message: commitMessage,
            content: Buffer.from(file.content, 'utf8').toString('base64'),
            branch,
            ...(existingSha ? { sha: existingSha } : {}),
          }),
        });

        if (!putRes.ok) {
          const putErr = (await putRes.json().catch(() => ({}))) as { message?: string };
          res.status(putRes.status).json({
            error: `Failed to commit ${file.path}: ${putErr.message || putRes.statusText}`,
          });
          return;
        }
        committedPaths.push(file.path);
      }

      const savedAt = new Date().toLocaleTimeString('en-US', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });

      const applicationId =
        typeof body.applicationId === 'string' ? body.applicationId.trim() : '';
      if (applicationId) {
        const idx = state.applications.findIndex((a) => a.id === applicationId);
        if (idx !== -1) {
          state.applications[idx] = {
            ...state.applications[idx],
            githubRepoFullName: repoData.full_name,
            githubRepoUrl: repoData.html_url,
            githubBranch: branch,
            githubPrivate: repoData.private,
            githubLastSavedAt: savedAt,
          };
          logActivity(
            created ? 'Created GitHub repository' : 'Auto-saved WebApp to GitHub',
            `${repoData.full_name} (${branch}) · ${committedPaths.length} files`,
            'deploy',
            'WebApp Studio'
          );
          persistState();
        }
      }

      res.json({
        repoFullName: repoData.full_name,
        repoUrl: repoData.html_url,
        cloneUrl: repoData.clone_url,
        sshUrl: repoData.ssh_url,
        isPrivate: repoData.private,
        branch,
        created,
        filesCommitted: committedPaths,
        savedAt,
      });
    } catch (err: any) {
      res.status(502).json({
        error: err?.message || 'Unable to save WebApp to GitHub right now.',
      });
    }
  });

  app.post('/api/webapps/hostinger/deploy', async (req: Request, res: Response) => {
    const hostingerToken = await ensureNamedSecret(['HOSTINGER_API_TOKEN', 'HOSTINGER_TOKEN', 'HOSTINGER_API_KEY']);
    if (!hostingerToken) {
      res.status(503).json({
        error:
          'Hostinger API token is not configured. Add HOSTINGER_API_TOKEN in Settings → API Integrations or server Secrets.',
      });
      return;
    }

    const body = req.body as {
      applicationId?: unknown;
      username?: unknown;
      domain?: unknown;
      repositoryUrl?: unknown;
      branch?: unknown;
      directory?: unknown;
    };

    const username =
      typeof body.username === 'string' && body.username.trim()
        ? body.username.trim()
        : resolveNamedSecret(['HOSTINGER_USERNAME']);
    const domain =
      typeof body.domain === 'string' && body.domain.trim()
        ? body.domain.trim().toLowerCase()
        : resolveNamedSecret(['HOSTINGER_DOMAIN']).toLowerCase();
    const repositoryUrl =
      typeof body.repositoryUrl === 'string' ? body.repositoryUrl.trim() : '';
    const branch =
      typeof body.branch === 'string' && body.branch.trim()
        ? body.branch.trim()
        : 'main';
    const directory =
      typeof body.directory === 'string' ? body.directory.trim() : '';

    if (!username || !SAFE_HOSTINGER_USER_RE.test(username)) {
      res.status(400).json({ error: 'Provide a valid Hostinger hosting account username (e.g. u123456789).' });
      return;
    }
    if (!domain || !SAFE_DOMAIN_RE.test(domain) || domain.includes('..')) {
      res.status(400).json({ error: 'Provide a valid Hostinger website domain (e.g. example.com).' });
      return;
    }
    if (!repositoryUrl || !SAFE_GITHUB_URL_RE.test(repositoryUrl)) {
      res.status(400).json({
        error:
          'Provide a valid GitHub clone URL (https://github.com/owner/repo.git or git@github.com:owner/repo.git) without embedded credentials.',
      });
      return;
    }
    if (!SAFE_BRANCH_RE.test(branch) || branch.includes('..') || branch.startsWith('/')) {
      res.status(400).json({ error: 'Invalid Git branch name.' });
      return;
    }
    if (
      directory &&
      (directory.includes('..') || directory.startsWith('/') || directory.includes('\\'))
    ) {
      res.status(400).json({ error: 'Subdirectory must be a safe relative path.' });
      return;
    }

    const endpoint = `https://developers.hostinger.com/api/hosting/v1/accounts/${encodeURIComponent(username)}/websites/${encodeURIComponent(domain)}/git/repositories/deploy`;

    try {
      const hRes = await fetch(endpoint, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${hostingerToken}`,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          repository_url: repositoryUrl,
          branch,
          ...(directory ? { directory } : {}),
        }),
      });

      const payload = (await hRes.json().catch(() => ({}))) as {
        is_success?: boolean;
        message?: string;
        output?: string;
        log?: string;
      };

      const deployedAt = new Date().toLocaleTimeString('en-US', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });

      const success = hRes.ok && payload.is_success !== false;

      const applicationId =
        typeof body.applicationId === 'string' ? body.applicationId.trim() : '';
      if (applicationId) {
        const idx = state.applications.findIndex((a) => a.id === applicationId);
        if (idx !== -1) {
          state.applications[idx] = {
            ...state.applications[idx],
            hostingerUsername: username,
            hostingerDomain: domain,
            ...(directory ? { hostingerDirectory: directory } : {}),
            hostingerLastDeployedAt: deployedAt,
            hostingerStatus: success ? 'Deployed' : 'Failed',
            ...(success
              ? { deployedToPortfolio: true, deployedToWebApps: true, status: 'Active' as const }
              : {}),
          };
          logActivity(
            success ? 'Deployed WebApp to Hostinger' : 'Hostinger deployment failed',
            `${domain} ← ${repositoryUrl} (${branch})`,
            success ? 'deploy' : 'alert',
            'WebApp Studio'
          );
          persistState();
        }
      }

      if (!success) {
        res.status(hRes.ok ? 502 : hRes.status).json({
          success: false,
          error:
            payload.message ||
            payload.log ||
            payload.output ||
            `Hostinger deployment failed (HTTP ${hRes.status}).`,
          log: payload.log || payload.output || '',
        });
        return;
      }

      res.json({
        success: true,
        domain,
        username,
        branch,
        directory,
        deployedAt,
        message: payload.message || `Successfully deployed ${branch} to ${domain}.`,
        log: payload.log || payload.output || '',
      });
    } catch (err: any) {
      res.status(502).json({
        success: false,
        error: err?.message || 'Unable to reach Hostinger API right now.',
      });
    }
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
      ...(typeof body.deployedToPortfolio === 'boolean'
        ? { deployedToPortfolio: body.deployedToPortfolio }
        : {}),
      ...(typeof body.deployedToWebApps === 'boolean'
        ? { deployedToWebApps: body.deployedToWebApps }
        : {}),
      ...(typeof body.deployedToAppProjects === 'boolean'
        ? { deployedToAppProjects: body.deployedToAppProjects }
        : {}),
      ...(typeof body.githubAutoSave === 'boolean'
        ? { githubAutoSave: body.githubAutoSave }
        : {}),
      ...(typeof body.githubRepoFullName === 'string'
        ? { githubRepoFullName: body.githubRepoFullName.slice(0, 140) }
        : {}),
      ...(typeof body.githubRepoUrl === 'string' &&
      /^https:\/\/github\.com\/[a-zA-Z0-9._-]+\/[a-zA-Z0-9._-]+/.test(body.githubRepoUrl)
        ? { githubRepoUrl: body.githubRepoUrl.slice(0, 240) }
        : {}),
      ...(typeof body.githubBranch === 'string'
        ? { githubBranch: body.githubBranch.slice(0, 80) }
        : {}),
      ...(typeof body.githubPrivate === 'boolean'
        ? { githubPrivate: body.githubPrivate }
        : {}),
      ...(typeof body.githubLastSavedAt === 'string'
        ? { githubLastSavedAt: body.githubLastSavedAt.slice(0, 60) }
        : {}),
      ...(typeof body.hostingerUsername === 'string'
        ? { hostingerUsername: body.hostingerUsername.slice(0, 64) }
        : {}),
      ...(typeof body.hostingerDomain === 'string'
        ? { hostingerDomain: body.hostingerDomain.slice(0, 120) }
        : {}),
      ...(typeof body.hostingerDirectory === 'string'
        ? { hostingerDirectory: body.hostingerDirectory.slice(0, 120) }
        : {}),
      ...(typeof body.hostingerLastDeployedAt === 'string'
        ? { hostingerLastDeployedAt: body.hostingerLastDeployedAt.slice(0, 60) }
        : {}),
      ...(body.hostingerStatus === 'Deployed' || body.hostingerStatus === 'Failed'
        ? { hostingerStatus: body.hostingerStatus }
        : {}),
      ...(typeof body.gate8Approved === 'boolean'
        ? {
            gate8Approved: body.gate8Approved,
            gate8ApprovedAt: body.gate8Approved
              ? new Date().toLocaleString('en-US', {
                  month: 'short',
                  day: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit',
                })
              : undefined,
          }
        : {}),
      ...(body.lastAgenticRun && typeof body.lastAgenticRun === 'object'
        ? { lastAgenticRun: body.lastAgenticRun }
        : {}),
    };
    state.applications[idx] = updated;
    if (body.status && body.status !== existing.status) {
      logActivity(
        nextStatus === 'Paused' ? 'Application paused' : 'Application status updated',
        `${updated.name} → ${nextStatus}`,
        'route'
      );
    }
    if (
      typeof body.deployedToPortfolio === 'boolean' &&
      body.deployedToPortfolio !== Boolean(existing.deployedToPortfolio)
    ) {
      logActivity(
        body.deployedToPortfolio ? 'Deployed to PORTFOLIO' : 'Removed from PORTFOLIO',
        `${updated.name} · ${updated.code}`,
        body.deployedToPortfolio ? 'deploy' : 'route'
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

  app.put('/api/settings', async (req: Request, res: Response) => {
    const body = req.body as Partial<AppSettings>;
    state.settings = {
      ...state.settings,
      ...(typeof body.workspaceName === 'string' && body.workspaceName.trim()
        ? { workspaceName: body.workspaceName.trim().slice(0, 160) }
        : {}),
      ...(typeof body.operatorName === 'string' && body.operatorName.trim()
        ? { operatorName: body.operatorName.trim().slice(0, 120) }
        : {}),
      ...(typeof body.operatorRole === 'string'
        ? { operatorRole: body.operatorRole.trim().slice(0, 120) }
        : {}),
      ...(typeof body.operatorPhoto === 'string'
        ? (() => {
            const rawPhoto = body.operatorPhoto.trim();
            if (!rawPhoto) return { operatorPhoto: '' };
            if (
              rawPhoto.length <= 500_000 &&
              /^data:image\/(png|jpe?g|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(rawPhoto)
            ) {
              return { operatorPhoto: rawPhoto };
            }
            if (rawPhoto.length <= 1000) {
              try {
                const parsed = new URL(rawPhoto);
                if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
                  const driveMatch =
                    rawPhoto.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/i) ||
                    rawPhoto.match(/drive\.google\.com\/(?:open|uc)\?(?:[^#]*&)?id=([a-zA-Z0-9_-]+)/i);
                  if (driveMatch?.[1]) {
                    return {
                      operatorPhoto: `https://drive.google.com/thumbnail?id=${driveMatch[1]}&sz=w512`,
                    };
                  }
                  return { operatorPhoto: parsed.toString() };
                }
              } catch {
                // Ignore invalid URL
              }
            }
            return {};
          })()
        : {}),
      ...(typeof body.operatorAddress === 'string'
        ? { operatorAddress: body.operatorAddress.trim().slice(0, 400) }
        : {}),
      ...(typeof body.operatorCellphone === 'string'
        ? { operatorCellphone: body.operatorCellphone.trim().slice(0, 40) }
        : {}),
      ...(typeof body.operatorEmail === 'string'
        ? { operatorEmail: body.operatorEmail.trim().slice(0, 160) }
        : {}),
      ...(typeof body.operatorDateOfBirth === 'string' &&
      (!body.operatorDateOfBirth.trim() || /^\d{4}-\d{2}-\d{2}$/.test(body.operatorDateOfBirth.trim()))
        ? { operatorDateOfBirth: body.operatorDateOfBirth.trim() }
        : {}),
      ...(typeof body.operatorPosition === 'string'
        ? { operatorPosition: body.operatorPosition.trim().slice(0, 120) }
        : {}),
      ...(typeof body.operatorEmployer === 'string'
        ? { operatorEmployer: body.operatorEmployer.trim().slice(0, 200) }
        : {}),
      ...(typeof body.operatorEmployerAddress === 'string'
        ? { operatorEmployerAddress: body.operatorEmployerAddress.trim().slice(0, 400) }
        : {}),
      ...(typeof body.operatorDepEdEmployeeNumber === 'string'
        ? { operatorDepEdEmployeeNumber: body.operatorDepEdEmployeeNumber.trim().slice(0, 64) }
        : {}),
      ...(typeof body.operatorTinNo === 'string'
        ? { operatorTinNo: body.operatorTinNo.trim().slice(0, 64) }
        : {}),
      ...(typeof body.operatorSssNo === 'string'
        ? { operatorSssNo: body.operatorSssNo.trim().slice(0, 64) }
        : {}),
      ...(typeof body.operatorGsisNo === 'string'
        ? { operatorGsisNo: body.operatorGsisNo.trim().slice(0, 64) }
        : {}),
      ...(typeof body.operatorUmidNo === 'string'
        ? { operatorUmidNo: body.operatorUmidNo.trim().slice(0, 64) }
        : {}),
      ...(typeof body.operatorPhilHealthNo === 'string'
        ? { operatorPhilHealthNo: body.operatorPhilHealthNo.trim().slice(0, 64) }
        : {}),
      ...(typeof body.operatorPagIbigNo === 'string'
        ? { operatorPagIbigNo: body.operatorPagIbigNo.trim().slice(0, 64) }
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
    try {
      const supabaseSync = await syncOperatorProfileToSupabase(state.settings);
      const syncedTime = new Date().toLocaleTimeString('en-US', {
        hour: '2-digit',
        minute: '2-digit',
      });
      state.operatorProfileSyncConfig = {
        ...state.operatorProfileSyncConfig,
        supabaseSynced: supabaseSync.synced,
        lastSupabaseMessage: supabaseSync.message,
        missingTableSql: supabaseSync.missingTableSql,
        ...(supabaseSync.synced ? { lastSupabaseSyncedAt: syncedTime } : {}),
      };
    } catch {
      // Keep local settings save non-blocking if Supabase is unreachable
    }
    persistState();
    res.json(state.settings);
  });

  // API Integrations registry & automatic server-side health checks
  const SAFE_ENV_VAR_RE = /^[A-Z][A-Z0-9_]{1,63}$/;
  const ALLOWED_ENV_SUFFIXES = ['_KEY', '_TOKEN', '_SECRET', '_PAT', '_APIKEY'];
  const VALID_AUTH_SCHEMES = new Set<ApiIntegrationAuthScheme>([
    'bearer',
    'x-api-key',
    'query-key',
    'none',
  ]);

  const isValidSecretEnvVarName = (name: string): boolean => {
    if (!name || name === 'NONE') return true;
    if (!SAFE_ENV_VAR_RE.test(name)) return false;
    return ALLOWED_ENV_SUFFIXES.some((suffix) => name.endsWith(suffix));
  };

  const isPrivateIpAddress = (ip: string): boolean => {
    const version = net.isIP(ip);
    if (version === 4) {
      const parts = ip.split('.').map(Number);
      const [a, b] = parts;
      if (a === 0 || a === 10 || a === 127) return true;
      if (a === 169 && b === 254) return true;
      if (a === 172 && b >= 16 && b <= 31) return true;
      if (a === 192 && b === 168) return true;
      if (a === 100 && b >= 64 && b <= 127) return true;
      return false;
    }
    if (version === 6) {
      const lower = ip.toLowerCase();
      if (lower === '::1' || lower === '::') return true;
      if (lower.startsWith('fc') || lower.startsWith('fd') || lower.startsWith('fe80')) return true;
      if (lower.startsWith('::ffff:')) {
        return isPrivateIpAddress(lower.slice(7));
      }
      return false;
    }
    return true;
  };

  const validatePublicHttpsUrl = async (rawUrl: string): Promise<URL | null> => {
    let parsed: URL;
    try {
      parsed = new URL(rawUrl.trim());
    } catch {
      return null;
    }
    if (parsed.protocol !== 'https:') return null;
    if (parsed.username || parsed.password) return null;
    const host = parsed.hostname.toLowerCase();
    if (!host || host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal')) {
      return null;
    }
    if (net.isIP(host)) {
      return isPrivateIpAddress(host) ? null : parsed;
    }
    try {
      const records = await dns.lookup(host, { all: true });
      if (records.length === 0) return null;
      if (records.some((r) => isPrivateIpAddress(r.address))) return null;
    } catch {
      return null;
    }
    return parsed;
  };

  app.post('/api/webapps/mcp/probe', async (req: Request, res: Response) => {
    const rawUrl = typeof req.body?.url === 'string' ? req.body.url.trim() : '';
    if (!rawUrl) {
      res.status(400).json({ error: 'HTTPS MCP endpoint URL is required.' });
      return;
    }

    const safeUrl = await validatePublicHttpsUrl(rawUrl);
    if (!safeUrl) {
      res.status(400).json({
        error: 'Blocked URL. Only public https:// MCP endpoints are allowed (no localhost or private IPs).',
      });
      return;
    }

    const startedAt = Date.now();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      const response = await fetch(safeUrl.toString(), {
        method: 'GET',
        headers: {
          Accept: 'application/json, text/event-stream, text/plain;q=0.8',
          'User-Agent': 'ElFabriX-WebApp-MCP-Probe',
        },
        redirect: 'manual',
        signal: controller.signal,
      });
      const latencyMs = Date.now() - startedAt;
      const contentType = response.headers.get('content-type') || 'unknown';
      const reachable = response.status >= 200 && response.status < 500;
      res.json({
        ok: true,
        reachable,
        status: response.status,
        latencyMs,
        contentType,
        message: `HTTP ${response.status} · ${latencyMs} ms (${contentType.split(';')[0]})`,
      });
    } catch (err: any) {
      const latencyMs = Date.now() - startedAt;
      res.json({
        ok: true,
        reachable: false,
        status: 0,
        latencyMs,
        message:
          err?.name === 'AbortError'
            ? 'Timed out after 5 s while reaching MCP endpoint.'
            : `Endpoint unreachable (${err?.message || 'network error'}).`,
      });
    } finally {
      clearTimeout(timer);
    }
  });

  const resolveIntegrationSecret = (item: ApiIntegrationRecord): string => {
    if (item.id === 'api-freellmapi') {
      return (
        process.env.FREELLMAPI_KEY?.trim() ||
        process.env.FREELLMAPI_API_KEY?.trim() ||
        process.env.FREE_LLM_API_KEY?.trim() ||
        ''
      );
    }
    if (item.id === 'api-gemini' || item.envVarName === 'GEMINI_API_KEY') {
      return resolveGeminiApiKey();
    }
    if (item.id === 'api-huggingface' || item.envVarName === 'HUGGINGFACE_API_KEY') {
      return process.env.HUGGINGFACE_API_KEY?.trim() || process.env.HF_TOKEN?.trim() || '';
    }
    return process.env[item.envVarName]?.trim() || '';
  };

  const hydrateIntegration = (item: ApiIntegrationRecord): ApiIntegrationRecord => {
    const normalized =
      item.id === 'api-freellmapi' ? { ...item, envVarName: 'FREELLMAPI_KEY' } : item;
    const configured =
      normalized.authScheme === 'none' || !normalized.envVarName || normalized.envVarName === 'NONE'
        ? true
        : Boolean(resolveIntegrationSecret(normalized));
    return {
      ...normalized,
      secretConfigured: configured,
    };
  };

  const runIntegrationHealthCheck = async (
    rawItem: ApiIntegrationRecord
  ): Promise<ApiIntegrationRecord> => {
    const item =
      rawItem.id === 'api-freellmapi' ? { ...rawItem, envVarName: 'FREELLMAPI_KEY' } : rawItem;
    const checkedAt = new Date().toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });

    const needsSecret =
      item.authScheme !== 'none' && item.envVarName && item.envVarName !== 'NONE';
    const secretVal = needsSecret ? resolveIntegrationSecret(item) : '';

    if (needsSecret && !secretVal) {
      return {
        ...item,
        secretConfigured: false,
        lastStatus: 'missing-secret',
        lastHttpStatus: undefined,
        lastLatencyMs: undefined,
        lastCheckedAt: checkedAt,
        lastMessage:
          item.id === 'api-freellmapi'
            ? 'Unified API Key: add FREELLMAPI_KEY in Settings → Secrets'
            : `Add ${item.envVarName} in Settings → Secrets`,
      };
    }

    const effectiveEndpointUrl =
      item.id === 'api-freellmapi' && process.env.FREE_LLM_API_BASE_URL?.trim()
        ? process.env.FREE_LLM_API_BASE_URL.trim()
        : item.endpointUrl;

    if (!effectiveEndpointUrl) {
      return {
        ...item,
        secretConfigured: true,
        lastStatus: 'unchecked',
        lastHttpStatus: undefined,
        lastLatencyMs: undefined,
        lastCheckedAt: item.lastCheckedAt,
        lastMessage: 'Saved to database',
      };
    }

    let safeUrl = await validatePublicHttpsUrl(effectiveEndpointUrl);
    if (!safeUrl) {
      const isLocalProxy = item.id === 'api-freellmapi';
      return {
        ...item,
        secretConfigured: true,
        lastStatus: 'error',
        lastHttpStatus: undefined,
        lastLatencyMs: undefined,
        lastCheckedAt: checkedAt,
        lastMessage: isLocalProxy
          ? 'Local proxy (localhost:3002) — set FREE_LLM_API_BASE_URL to a public HTTPS URL to health-check remotely'
          : 'Endpoint must be a valid public HTTPS URL',
      };
    }

    const headers: Record<string, string> = {
      Accept: 'application/json',
      'User-Agent': 'ElFabriX-HealthCheck/1.0',
    };

    const isTelegramBot =
      (item.id === 'api-telegram' || safeUrl.hostname === 'api.telegram.org') && Boolean(secretVal);

    if (isTelegramBot) {
      safeUrl = new URL(`https://api.telegram.org/bot${encodeURIComponent(secretVal)}/getMe`);
    } else if (item.authScheme === 'bearer' && secretVal) {
      headers.Authorization = `Bearer ${secretVal}`;
    } else if (item.authScheme === 'x-api-key' && secretVal) {
      headers['x-api-key'] = secretVal;
      // Anthropic requires this version header; every other x-api-key provider ignores it.
      headers['anthropic-version'] = '2023-06-01';
    } else if (item.authScheme === 'query-key' && secretVal) {
      safeUrl.searchParams.set('key', secretVal);
    }

    if (safeUrl.hostname === 'api.anthropic.com') {
      headers['anthropic-version'] = '2023-06-01';
    }

    const startedAt = Date.now();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 7000);

    try {
      const response = await fetch(safeUrl.toString(), {
        method: 'GET',
        headers,
        redirect: 'manual',
        signal: controller.signal,
      });
      clearTimeout(timer);
      const latencyMs = Date.now() - startedAt;

      if (response.status >= 200 && response.status < 300) {
        return {
          ...item,
          secretConfigured: true,
          lastStatus: 'working',
          lastHttpStatus: response.status,
          lastLatencyMs: latencyMs,
          lastCheckedAt: checkedAt,
          lastMessage: `Healthy (HTTP ${response.status})`,
        };
      }

      if (response.status === 401 || response.status === 403) {
        return {
          ...item,
          secretConfigured: true,
          lastStatus: 'error',
          lastHttpStatus: response.status,
          lastLatencyMs: latencyMs,
          lastCheckedAt: checkedAt,
          lastMessage: `Authentication failed (HTTP ${response.status}) — verify ${item.envVarName}`,
        };
      }

      return {
        ...item,
        secretConfigured: true,
        lastStatus: 'error',
        lastHttpStatus: response.status,
        lastLatencyMs: latencyMs,
        lastCheckedAt: checkedAt,
        lastMessage: `Endpoint returned HTTP ${response.status}`,
      };
    } catch (err: any) {
      clearTimeout(timer);
      const isTimeout = err?.name === 'AbortError';
      return {
        ...item,
        secretConfigured: true,
        lastStatus: 'error',
        lastHttpStatus: undefined,
        lastLatencyMs: Date.now() - startedAt,
        lastCheckedAt: checkedAt,
        lastMessage: isTimeout ? 'Health check timed out (7s)' : 'Could not reach endpoint',
      };
    }
  };

  const DEFAULT_REMOTE_STORAGE_URL = 'https://elfabrixopenclaw.site/api/api-integrations';

  const DEFAULT_SUPABASE_URL = 'https://dfvepzojahgpgcrrxvlj.supabase.co';
  const getRuntimeEnvByName = (names: string[]): string => {
    const targets = new Set(names.map((n) => n.trim().toUpperCase()));
    for (const row of state.envRows) {
      const upperKey = row.key.trim().toUpperCase();
      if (!targets.has(upperKey)) continue;
      const val = runtimeEnvRowValues.get(row.no)?.trim();
      if (val && !val.startsWith('PENDING_KEY')) return val;
    }
    return '';
  };
  const getSupabaseUrl = (): string =>
    (
      process.env.SUPABASE_URL?.trim() ||
      getRuntimeEnvByName(['SUPABASE_URL']) ||
      DEFAULT_SUPABASE_URL
    ).replace(/\/+$/, '');
  const getSupabaseSecretKey = (): string =>
    (
      process.env.SUPABASE_SECRET_KEY?.trim() ||
      process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
      process.env.SUPABASE_SECRET_API_KEY?.trim() ||
      getRuntimeEnvByName([
        'SUPABASE_SECRET_KEY',
        'SUPABASE_SERVICE_ROLE_KEY',
        'SUPABASE_SECRET_API_KEY',
      ])
    ).trim();
  const getSupabaseAccessToken = (): string =>
    (
      process.env.SUPABASE_ACCESS_TOKEN?.trim() ||
      getRuntimeEnvByName(['SUPABASE_ACCESS_TOKEN'])
    ).trim();
  const getSupabaseProjectRef = (rawUrl: string): string => {
    try {
      const host = new URL(rawUrl).host;
      const m = host.match(/^([a-z0-9]{10,40})\.supabase\.co$/i);
      return m ? m[1] : '';
    } catch {
      return '';
    }
  };
  const runSupabaseManagementSql = async (
    query: string
  ): Promise<{ ok: true; rows: unknown[] } | { ok: false; status: number; message: string }> => {
    const accessToken = getSupabaseAccessToken();
    const projectRef = getSupabaseProjectRef(getSupabaseUrl());
    if (!accessToken || !projectRef) {
      return {
        ok: false,
        status: 400,
        message: 'Supabase Management API token (SUPABASE_ACCESS_TOKEN) or project ref is not available.',
      };
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    try {
      const response = await fetch(
        `https://api.supabase.com/v1/projects/${encodeURIComponent(projectRef)}/database/query`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
            Authorization: `Bearer ${accessToken}`,
          },
          body: JSON.stringify({ query }),
          signal: controller.signal,
          redirect: 'manual',
        }
      );
      if (!response.ok) {
        const text = await response.text().catch(() => '');
        return {
          ok: false,
          status: response.status,
          message: `Supabase Management API returned HTTP ${response.status}${text ? `: ${text.slice(0, 180)}` : ''}`,
        };
      }
      const data = await response.json().catch(() => []);
      return { ok: true, rows: Array.isArray(data) ? data : [] };
    } catch (err) {
      const isTimeout = err instanceof Error && err.name === 'AbortError';
      return {
        ok: false,
        status: 502,
        message: isTimeout
          ? 'Supabase Management API request timed out.'
          : 'Could not reach Supabase Management API.',
      };
    } finally {
      clearTimeout(timer);
    }
  };

  const syncIntegrationToSupabase = async (
    integration: ApiIntegrationRecord
  ): Promise<NonNullable<ApiIntegrationRecord['remoteStorage']>> => {
    const rawSupabaseUrl = getSupabaseUrl();
    const supabaseHost = (() => {
      try {
        return new URL(rawSupabaseUrl).host;
      } catch {
        return 'Supabase';
      }
    })();
    const supabaseKey = getSupabaseSecretKey();
    if (!supabaseKey) {
      return {
        target: supabaseHost,
        synced: false,
        message: 'Add SUPABASE_SECRET_KEY in your server environment / Secrets panel to save entries to Supabase.',
      };
    }

    const safeBaseUrl = await validatePublicHttpsUrl(rawSupabaseUrl);
    if (!safeBaseUrl) {
      return {
        target: supabaseHost,
        synced: false,
        message: 'Configured SUPABASE_URL must be a valid public HTTPS URL.',
      };
    }

    const endpoint = `${safeBaseUrl.origin}/rest/v1/api_integrations?on_conflict=id`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const row = {
        id: integration.id,
        name: integration.name,
        category: integration.category,
        endpoint_url: integration.endpointUrl || '',
        env_var_name: integration.envVarName || 'NONE',
        auth_scheme: integration.authScheme || 'none',
        assigned_agent_ids: integration.assignedAgentIds || [],
        auto_check: Boolean(integration.autoCheck),
        last_status: integration.lastStatus || 'unchecked',
        last_checked_at: integration.lastCheckedAt || null,
        last_message: integration.lastMessage || null,
        updated_at: new Date().toISOString(),
      };
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          apikey: supabaseKey,
          Authorization: `Bearer ${supabaseKey}`,
          Prefer: 'resolution=merge-duplicates,return=minimal',
        },
        body: JSON.stringify(row),
        signal: controller.signal,
        redirect: 'manual',
      });

      if (!response.ok) {
        const errText = await response.text().catch(() => '');
        const missingTable =
          response.status === 404 ||
          errText.includes('PGRST205') ||
          /relation .*api_integrations.* does not exist/i.test(errText);
        return {
          target: safeBaseUrl.host,
          synced: false,
          message: missingTable
            ? 'Create the public.api_integrations table in Supabase, then click Re-sync.'
            : `Supabase rejected sync (HTTP ${response.status}).`,
        };
      }

      return {
        target: safeBaseUrl.host,
        synced: true,
        lastSyncedAt: new Date().toLocaleTimeString('en-US', {
          hour: '2-digit',
          minute: '2-digit',
        }),
        message: `Saved to Supabase (${safeBaseUrl.host}).`,
      };
    } catch (err) {
      const isTimeout = err instanceof Error && err.name === 'AbortError';
      return {
        target: safeBaseUrl.host,
        synced: false,
        message: isTimeout
          ? `Sync to Supabase (${safeBaseUrl.host}) timed out (8s).`
          : `Could not reach Supabase (${safeBaseUrl.host}).`,
      };
    } finally {
      clearTimeout(timer);
    }
  };

  const deleteIntegrationFromSupabase = async (id: string): Promise<void> => {
    const rawSupabaseUrl = getSupabaseUrl();
    const supabaseKey =
      process.env.SUPABASE_SECRET_KEY?.trim() ||
      process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
      '';
    if (!rawSupabaseUrl || !supabaseKey) return;
    const safeBaseUrl = await validatePublicHttpsUrl(rawSupabaseUrl);
    if (!safeBaseUrl) return;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6000);
    try {
      await fetch(
        `${safeBaseUrl.origin}/rest/v1/api_integrations?id=eq.${encodeURIComponent(id)}`,
        {
          method: 'DELETE',
          headers: {
            apikey: supabaseKey,
            Authorization: `Bearer ${supabaseKey}`,
          },
          signal: controller.signal,
          redirect: 'manual',
        }
      );
    } catch {
      // Keep local delete non-blocking if Supabase is temporarily unreachable
    } finally {
      clearTimeout(timer);
    }
  };

  const syncIntegrationToRemoteStorage = async (
    integration: ApiIntegrationRecord
  ): Promise<NonNullable<ApiIntegrationRecord['remoteStorage']>> => {
    if (getSupabaseUrl()) {
      return syncIntegrationToSupabase(integration);
    }

    const rawTargetUrl = process.env.OPENCLAW_STORAGE_SYNC_URL?.trim() || '';
    const token = process.env.OPENCLAW_GATEWAY_TOKEN?.trim() || '';
    if (!rawTargetUrl && !token) {
      return {
        target: 'Supabase',
        synced: false,
        message:
          'Add SUPABASE_URL and SUPABASE_SECRET_KEY in your server environment / Secrets panel to save API integrations to Supabase.',
      };
    }

    const effectiveTargetUrl = rawTargetUrl || DEFAULT_REMOTE_STORAGE_URL;
    const targetHost = (() => {
      try {
        return new URL(effectiveTargetUrl).host;
      } catch {
        return 'elfabrixopenclaw.site';
      }
    })();
    if (!token) {
      return {
        target: targetHost,
        synced: false,
        message: `Add OPENCLAW_GATEWAY_TOKEN (and optional OPENCLAW_STORAGE_SYNC_URL) in Settings → Secrets to sync with ${targetHost} storage.`,
      };
    }
    const safeTargetUrl = await validatePublicHttpsUrl(effectiveTargetUrl);
    if (!safeTargetUrl) {
      return {
        target: targetHost,
        synced: false,
        message: `Configured OPENCLAW_STORAGE_SYNC_URL must be a valid public HTTPS URL.`,
      };
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const payload = {
        id: integration.id,
        name: integration.name,
        category: integration.category,
        endpointUrl: integration.endpointUrl,
        envVarName: integration.envVarName,
        authScheme: integration.authScheme,
        assignedAgentIds: integration.assignedAgentIds,
        autoCheck: integration.autoCheck,
        lastStatus: integration.lastStatus,
        lastCheckedAt: integration.lastCheckedAt,
        lastMessage: integration.lastMessage,
      };
      const response = await fetch(safeTargetUrl.toString(), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
        signal: controller.signal,
        redirect: 'manual',
      });
      const contentType = response.headers.get('content-type') || '';

      if (response.status >= 300 && response.status < 400) {
        return {
          target: safeTargetUrl.host,
          synced: false,
          message: `${safeTargetUrl.host} redirected the sync request (HTTP ${response.status}). Check OPENCLAW_STORAGE_SYNC_URL.`,
        };
      }
      if (!contentType.toLowerCase().includes('application/json')) {
        return {
          target: safeTargetUrl.host,
          synced: false,
          message: `${safeTargetUrl.host} returned a non-JSON response (such as its login page). Configure a JSON API endpoint via OPENCLAW_STORAGE_SYNC_URL.`,
        };
      }
      if (!response.ok) {
        return {
          target: safeTargetUrl.host,
          synced: false,
          message: `${safeTargetUrl.host} rejected sync (HTTP ${response.status}).`,
        };
      }

      return {
        target: safeTargetUrl.host,
        synced: true,
        lastSyncedAt: new Date().toLocaleTimeString('en-US', {
          hour: '2-digit',
          minute: '2-digit',
        }),
        message: `Synced to ${safeTargetUrl.host} storage.`,
      };
    } catch (err) {
      const isTimeout = err instanceof Error && err.name === 'AbortError';
      return {
        target: safeTargetUrl.host,
        synced: false,
        message: isTimeout
          ? `Sync to ${safeTargetUrl.host} timed out (8s).`
          : `Could not reach ${safeTargetUrl.host} storage.`,
      };
    } finally {
      clearTimeout(timer);
    }
  };

  // runtimeEnvRowValues is hoisted to top of startServer() for shared secret resolution

  const maskEnvValue = (val: string): string => {
    const trimmed = val.trim();
    if (!trimmed) return '';
    if (trimmed.length <= 6) return '••••••';
    return `••••••••${trimmed.slice(-4)}`;
  };

  const isValidGoogleSheetUrl = (raw: string): boolean => {
    if (!raw.trim()) return true;
    try {
      const parsed = new URL(raw.trim());
      return (
        parsed.protocol === 'https:' &&
        parsed.hostname === 'docs.google.com' &&
        parsed.pathname.startsWith('/spreadsheets/')
      );
    } catch {
      return false;
    }
  };

  const syncEnvRowsToSupabase = async (
    rowsToSync: Array<{ no: number; key: string; value?: string; updated_at: string }>
  ): Promise<{ synced: boolean; target: string; message: string; syncedCount: number }> => {
    const rawSupabaseUrl = getSupabaseUrl();
    const supabaseHost = (() => {
      try {
        return rawSupabaseUrl ? new URL(rawSupabaseUrl).host : 'Supabase';
      } catch {
        return 'Supabase';
      }
    })();
    const supabaseKey = getSupabaseSecretKey();
    if (!rawSupabaseUrl || !supabaseKey) {
      return {
        synced: false,
        target: supabaseHost,
        message: `Add SUPABASE_SECRET_KEY (or SUPABASE_SERVICE_ROLE_KEY) in server environment secrets to sync automatically with ${supabaseHost}.`,
        syncedCount: 0,
      };
    }

    const safeBaseUrl = await validatePublicHttpsUrl(rawSupabaseUrl);
    if (!safeBaseUrl) {
      return {
        synced: false,
        target: supabaseHost,
        message: 'Configured SUPABASE_URL must be a valid public HTTPS URL.',
        syncedCount: 0,
      };
    }

    const payload = rowsToSync.map((r) => ({
      id: r.no,
      name_of_apikey: r.key,
      api_key_value: typeof r.value === 'string' && r.value.length > 0 ? r.value : '',
    }));
    if (payload.length === 0) {
      return {
        synced: true,
        target: safeBaseUrl.host,
        message: 'No populated Key rows to sync to Supabase yet.',
        syncedCount: 0,
      };
    }

    const endpoint = `${safeBaseUrl.origin}/rest/v1/${encodeURIComponent('LLM')}?on_conflict=id`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          apikey: supabaseKey,
          Authorization: `Bearer ${supabaseKey}`,
          Prefer: 'resolution=merge-duplicates,return=minimal',
        },
        body: JSON.stringify(payload),
        signal: controller.signal,
        redirect: 'manual',
      });

      if (!response.ok) {
        const errText = await response.text().catch(() => '');
        const missingTable =
          response.status === 404 ||
          errText.includes('PGRST205') ||
          /relation .*LLM.* does not exist/i.test(errText);
        return {
          synced: false,
          target: safeBaseUrl.host,
          message: missingTable
            ? 'Create table public."LLM" (id bigint primary key, name_of_apikey text, api_key_value text) in Supabase, then click Sync.'
            : `Supabase rejected sync (HTTP ${response.status}).`,
          syncedCount: 0,
        };
      }

      return {
        synced: true,
        target: safeBaseUrl.host,
        message: `Auto-synced ${payload.length} row(s) to Supabase table "LLM" (${safeBaseUrl.host}).`,
        syncedCount: payload.length,
      };
    } catch (err) {
      const isTimeout = err instanceof Error && err.name === 'AbortError';
      return {
        synced: false,
        target: safeBaseUrl.host,
        message: isTimeout
          ? `Supabase sync timed out (${safeBaseUrl.host}).`
          : `Could not reach Supabase (${safeBaseUrl.host}).`,
        syncedCount: 0,
      };
    } finally {
      clearTimeout(timer);
    }
  };

  const SPREADSHEET_ID_RE = /^[a-zA-Z0-9_-]{20,120}$/;

  const extractGoogleSpreadsheetId = (input: string): string | null => {
    const trimmed = input.trim();
    if (!trimmed) return null;
    if (SPREADSHEET_ID_RE.test(trimmed)) return trimmed;
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol !== 'https:' || parsed.hostname !== 'docs.google.com') return null;
      const match = parsed.pathname.match(/\/spreadsheets\/d\/(?:e\/)?([a-zA-Z0-9_-]{20,160})/);
      return match ? match[1] : null;
    } catch {
      return null;
    }
  };

  const isAllowedGoogleSheetRedirectHost = (hostname: string): boolean =>
    hostname === 'docs.google.com' ||
    hostname === 'sheets.googleapis.com' ||
    hostname.endsWith('.googleusercontent.com');

  const fetchGoogleSheetCsvSafe = async (
    initialUrl: string
  ): Promise<{ ok: true; text: string } | { ok: false; status: number; message: string }> => {
    let currentUrl = initialUrl;
    for (let hop = 0; hop < 4; hop++) {
      const parsed = new URL(currentUrl);
      if (parsed.protocol !== 'https:' || !isAllowedGoogleSheetRedirectHost(parsed.hostname)) {
        return {
          ok: false,
          status: 403,
          message:
            'Google Sheet appears private (redirected to sign-in). Share the sheet as "Anyone with the link can view" or publish the tab as CSV.',
        };
      }
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 10000);
      let response: globalThis.Response;
      try {
        response = await fetch(currentUrl, {
          method: 'GET',
          headers: { Accept: 'text/csv, text/plain;q=0.9, */*;q=0.1' },
          redirect: 'manual',
          signal: controller.signal,
        });
      } catch (err) {
        const isTimeout = err instanceof Error && err.name === 'AbortError';
        return {
          ok: false,
          status: isTimeout ? 504 : 502,
          message: isTimeout
            ? 'Fetching Google Sheet timed out (10s).'
            : 'Could not reach Google Sheets.',
        };
      } finally {
        clearTimeout(timer);
      }

      if (response.status >= 300 && response.status < 400) {
        const location = response.headers.get('location');
        if (!location) {
          return {
            ok: false,
            status: 403,
            message: 'Google Sheet redirected without a valid target URL.',
          };
        }
        const resolved = new URL(location, currentUrl);
        if (resolved.protocol !== 'https:' || !isAllowedGoogleSheetRedirectHost(resolved.hostname)) {
          return {
            ok: false,
            status: 403,
            message:
              'Google Sheet is private (requires Google login). Set Share access to "Anyone with the link can view" or File → Share → Publish to web (CSV).',
          };
        }
        currentUrl = resolved.toString();
        continue;
      }

      if (!response.ok) {
        if (response.status === 404) {
          return {
            ok: false,
            status: 404,
            message:
              'Google Sheet not found (HTTP 404). Make sure you pasted the full spreadsheet URL, not a truncated link.',
          };
        }
        if (response.status === 401 || response.status === 403) {
          return {
            ok: false,
            status: response.status,
            message:
              'Google Sheet is private. Set Share access to "Anyone with the link can view" or File → Share → Publish to web (CSV).',
          };
        }
        return {
          ok: false,
          status: response.status,
          message: `Google Sheets returned HTTP ${response.status}.`,
        };
      }

      const contentType = (response.headers.get('content-type') || '').toLowerCase();
      const text = await response.text();
      if (contentType.includes('text/html') || /^\s*<!doctype html|^\s*<html/i.test(text)) {
        return {
          ok: false,
          status: 403,
          message:
            'Google Sheet returned a login page instead of CSV. Share the sheet as "Anyone with the link can view" or publish it as CSV.',
        };
      }
      return { ok: true, text };
    }

    return {
      ok: false,
      status: 502,
      message: 'Too many redirects while fetching Google Sheet.',
    };
  };

  const parseCsvLineServer = (line: string): string[] => {
    const result: string[] = [];
    let current = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          current += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === ',' && !inQuotes) {
        result.push(current);
        current = '';
      } else {
        current += ch;
      }
    }
    result.push(current);
    return result.map((c) => c.trim());
  };

  const parseEnvCsvRows = (
    csvText: string
  ): Array<{ no: number; key: string; value: string }> => {
    const lines = csvText.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
    const byNo = new Map<number, { no: number; key: string; value: string }>();
    let idIdx = 0;
    let keyIdx = 1;
    let valIdx = 2;
    let headerChecked = false;
    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line) continue;
      const cols = parseCsvLineServer(line);
      if (!headerChecked) {
        const lowerCols = cols.map((c) => c.trim().toLowerCase().replace(/\s+/g, '_'));
        const foundId = lowerCols.findIndex((h) => h === 'id' || h === 'no' || h === 'no.');
        const foundKey = lowerCols.findIndex(
          (h) => h === 'name_of_apikey' || h === 'name_of_api_key' || h === 'key'
        );
        const foundVal = lowerCols.findIndex(
          (h) => h === 'api_key_value' || h === 'value'
        );
        headerChecked = true;
        if (foundId !== -1 || foundKey !== -1 || foundVal !== -1) {
          if (foundId !== -1) idIdx = foundId;
          if (foundKey !== -1) keyIdx = foundKey;
          if (foundVal !== -1) valIdx = foundVal;
          continue;
        }
      }
      const col0 = (cols[idIdx] || '').trim();
      const noMatch = col0.match(/(\d+)/);
      const no = noMatch ? Number(noMatch[1]) : NaN;
      if (!Number.isInteger(no) || no < 1 || no > 1000) continue;
      const key = (cols[keyIdx] || '')
        .trim()
        .toUpperCase()
        .replace(/[^A-Z0-9_]/g, '')
        .slice(0, 64);
      const value = (cols[valIdx] || '').trim().slice(0, 2000);
      if (!key && !value) continue;
      byNo.set(no, { no, key, value });
    }
    return Array.from(byNo.values()).sort((a, b) => a.no - b.no);
  };

  app.get('/api/api-integrations/env-rows', (_req: Request, res: Response) => {
    const rawSupabaseUrl = getSupabaseUrl();
    const supabaseConfigured = Boolean(rawSupabaseUrl && getSupabaseSecretKey());
    const supabaseHost = (() => {
      try {
        return rawSupabaseUrl ? new URL(rawSupabaseUrl).host : 'Supabase';
      } catch {
        return 'Supabase';
      }
    })();
    res.json({
      rows: state.envRows,
      sheetConfig: state.envSheetConfig,
      supabaseConfigured,
      supabaseHost,
    });
  });

  const suggestAgentsForEnvKey = (key: string): string[] => {
    const upper = key.trim().toUpperCase();
    const availableIds = new Set(state.agents.map((a) => a.id));
    const pick = (ids: string[]) => ids.filter((id) => availableIds.has(id));

    let preferred: string[];
    if (upper === 'GEMINI_API_KEY1') {
      preferred = ['ag-the-master', 'ag-harvester', 'ag-atlas', 'ag-delta', 'ag-kestrel', 'ag-marrow', 'ag-quill', 'ag-marites', 'ag-mayweather', 'ag-sage', 'ag-vanguard'];
    } else if (upper === 'GEMINI_API_KEY2') {
      preferred = ['ag-yoda', 'ag-fixer', 'ag-marites', 'ag-harvester', 'ag-vesper', 'ag-harbor', 'ag-scout-single', 'ag-scout-multi', 'ag-chronos'];
    } else if (upper === 'GEMINI_API_KEY3') {
      preferred = ['ag-mayweather', 'ag-sable', 'ag-cinder', 'ag-lumen', 'ag-store-review', 'ag-store-deploy', 'ag-hermes', 'ag-vaultkeeper'];
    } else if (
      upper.startsWith('GEMINI_') ||
      upper.startsWith('OPENAI_') ||
      upper.startsWith('ANTHROPIC_') ||
      upper.startsWith('GROQ_') ||
      upper.startsWith('NVDIA_') ||
      upper.startsWith('NVIDIA_') ||
      upper.startsWith('FREELLMAPI_') ||
      upper.startsWith('OPENROUTER_') ||
      upper.startsWith('MISTRAL_') ||
      upper.startsWith('DEEPSEEK_')
    ) {
      preferred = ['ag-the-master', 'ag-yoda', 'ag-fixer', 'ag-marites', 'ag-mayweather', 'ag-harvester', 'ag-atlas', 'ag-delta', 'ag-kestrel', 'ag-vesper', 'ag-quill', 'ag-sage', 'ag-vanguard'];
    } else if (
      upper.startsWith('COHERE_') ||
      upper.startsWith('FIRECRAWL_') ||
      upper.startsWith('PERPLEXITY_') ||
      upper.startsWith('SERPER_')
    ) {
      preferred = ['ag-the-master', 'ag-marites', 'ag-mayweather', 'ag-harvester', 'ag-atlas', 'ag-vesper', 'ag-harbor', 'ag-scout-single', 'ag-scout-multi', 'ag-sage'];
    } else if (upper.startsWith('AGNES_')) {
      preferred = ['ag-harvester', 'ag-atlas', 'ag-delta', 'ag-quill', 'ag-vesper'];
    } else if (upper.startsWith('BLAZE')) {
      preferred = ['ag-kestrel', 'ag-marrow', 'ag-sable', 'ag-lumen', 'ag-vanguard'];
    } else if (upper.startsWith('SUPABASE_')) {
      preferred = ['ag-vaultkeeper', 'ag-the-master', 'ag-atlas', 'ag-kestrel', 'ag-marrow', 'ag-sable', 'ag-cinder', 'ag-lumen', 'ag-store-deploy'];
    } else if (upper.startsWith('TELEGRAM_')) {
      preferred = ['ag-hermes', 'ag-chronos', 'ag-the-master', 'ag-yoda', 'ag-fixer', 'ag-atlas', 'ag-sable', 'ag-lumen'];
    } else if (upper.startsWith('GITHUB_') || upper.startsWith('HOSTINGER_')) {
      preferred = ['ag-vanguard', 'ag-yoda', 'ag-fixer', 'ag-kestrel', 'ag-marrow', 'ag-store-deploy'];
    } else if (upper.startsWith('NOTEBOOKLM_')) {
      preferred = ['ag-sage', 'ag-vesper', 'ag-quill'];
    } else if (upper.startsWith('STRIPE_') || upper.startsWith('RESEND_')) {
      preferred = ['ag-the-master', 'ag-atlas', 'ag-sable', 'ag-lumen', 'ag-chronos'];
    } else if (upper.startsWith('GOOGLE_CLOUD_') || upper.includes('SHEET')) {
      preferred = ['ag-vaultkeeper', 'ag-the-master', 'ag-harvester', 'ag-atlas', 'ag-delta', 'ag-sage'];
    } else {
      preferred = ['ag-the-master', 'ag-harvester', 'ag-atlas', 'ag-delta'];
    }

    const picked = pick(preferred);
    return picked.length > 0 ? picked : state.agents.slice(0, 2).map((a) => a.id);
  };

  const syncEnvRowsFromGoogleSheet = async (options?: {
    spreadsheetUrl?: string;
    tabName?: string;
    title?: string;
    autoSyncSheet?: boolean;
  }): Promise<
    | {
        ok: true;
        fetchedCount: number;
        message: string;
        supabaseSync: { synced: boolean; target: string; message: string; syncedCount: number };
      }
    | { ok: false; status: number; error: string }
  > => {
    const rawUrl = options?.spreadsheetUrl?.trim()
      ? options.spreadsheetUrl.trim().slice(0, 400)
      : state.envSheetConfig.spreadsheetUrl;
    const tabName = options?.tabName?.trim()
      ? options.tabName.trim().slice(0, 60)
      : state.envSheetConfig.tabName || 'LLM';
    const title = options?.title?.trim()
      ? options.title.trim().slice(0, 120)
      : state.envSheetConfig.title || 'Environment OpenClaw - LLM';

    const spreadsheetId = extractGoogleSpreadsheetId(rawUrl);
    if (!spreadsheetId) {
      return {
        ok: false,
        status: 400,
        error:
          'Paste a valid full Google Sheet URL (https://docs.google.com/spreadsheets/d/...) or spreadsheet ID for "Environment OpenClaw - LLM".',
      };
    }

    const normalizedUrl = rawUrl.startsWith('https://')
      ? rawUrl
      : `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`;

    const isPublishedUrl = /\/spreadsheets\/d\/e\//.test(normalizedUrl);
    let fetchResult: { ok: true; text: string } | { ok: false; status: number; message: string };
    if (isPublishedUrl) {
      const pubUrl = new URL(normalizedUrl);
      pubUrl.searchParams.set('output', 'csv');
      fetchResult = await fetchGoogleSheetCsvSafe(pubUrl.toString());
    } else {
      const gvizUrl = `https://docs.google.com/spreadsheets/d/${encodeURIComponent(spreadsheetId)}/gviz/tq?tqx=out:csv&sheet=${encodeURIComponent(tabName)}`;
      fetchResult = await fetchGoogleSheetCsvSafe(gvizUrl);
      if (!fetchResult.ok && fetchResult.status === 404) {
        const exportUrl = `https://docs.google.com/spreadsheets/d/${encodeURIComponent(spreadsheetId)}/export?format=csv`;
        fetchResult = await fetchGoogleSheetCsvSafe(exportUrl);
      }
    }

    if (!fetchResult.ok) {
      state.envSheetConfig = {
        ...state.envSheetConfig,
        title,
        tabName,
        spreadsheetUrl: normalizedUrl,
        sheetSynced: false,
        lastSheetSyncMessage: fetchResult.message,
        ...(typeof options?.autoSyncSheet === 'boolean'
          ? { autoSyncSheet: options.autoSyncSheet }
          : {}),
      };
      persistState();
      return {
        ok: false,
        status: fetchResult.status >= 400 && fetchResult.status < 600 ? fetchResult.status : 502,
        error: fetchResult.message,
      };
    }

    const parsedRows = parseEnvCsvRows(fetchResult.text);
    if (parsedRows.length === 0) {
      const emptyMsg = `Connected to "${title}", but no valid id | name_of_apikey | api_key_value rows were found in tab "${tabName}".`;
      state.envSheetConfig = {
        ...state.envSheetConfig,
        title,
        tabName,
        spreadsheetUrl: normalizedUrl,
        sheetSynced: false,
        lastSheetSyncMessage: emptyMsg,
      };
      persistState();
      return { ok: false, status: 422, error: emptyMsg };
    }

    const nowIso = new Date().toISOString();
    const existingByNo = new Map(state.envRows.map((r) => [r.no, r]));
    const nextMap = new Map(existingByNo);
    const syncPayload: Array<{ no: number; key: string; value?: string; updated_at: string }> = [];

    for (const row of parsedRows) {
      const prev = existingByNo.get(row.no);
      if (row.value.length > 0) {
        runtimeEnvRowValues.set(row.no, row.value);
      }
      const effectiveHasValue = row.value.length > 0 || Boolean(prev?.hasValue);
      const effectiveMask = row.value.length > 0 ? maskEnvValue(row.value) : prev?.valueMasked || '';

      nextMap.set(row.no, {
        no: row.no,
        key: row.key || prev?.key || '',
        hasValue: effectiveHasValue,
        valueMasked: effectiveMask,
        updatedAt: nowIso,
        supabaseSynced: prev?.supabaseSynced ?? false,
        connected: row.value.length > 0 ? false : Boolean(prev?.connected),
        lastSyncMessage: prev?.lastSyncMessage,
        assignedAgentIds:
          Array.isArray(prev?.assignedAgentIds) && prev.assignedAgentIds.length > 0
            ? prev.assignedAgentIds
            : row.key
            ? suggestAgentsForEnvKey(row.key)
            : [],
      });

      if (row.key) {
        const memVal = runtimeEnvRowValues.get(row.no);
        syncPayload.push({
          no: row.no,
          key: row.key,
          ...(memVal ? { value: memVal } : {}),
          updated_at: nowIso,
        });
      }
    }

    const mergedRows = Array.from(nextMap.values()).sort((a, b) => a.no - b.no);
    const supabaseSync = await syncEnvRowsToSupabase(syncPayload);
    const syncedNos = new Set(supabaseSync.synced ? syncPayload.map((r) => r.no) : []);
    state.envRows = mergedRows.map((row) =>
      syncedNos.has(row.no)
        ? { ...row, supabaseSynced: true, lastSyncMessage: supabaseSync.message }
        : row
    );

    const syncedTime = new Date().toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
    });
    const sheetMsg = `Fetched and synchronized ${parsedRows.length} row(s) from Google Sheet "${title}" (${tabName}).`;
    state.envSheetConfig = {
      ...state.envSheetConfig,
      title,
      tabName,
      spreadsheetUrl: normalizedUrl,
      sheetSynced: true,
      lastSheetSyncedAt: syncedTime,
      lastSheetSyncMessage: sheetMsg,
      ...(typeof options?.autoSyncSheet === 'boolean'
        ? { autoSyncSheet: options.autoSyncSheet }
        : {}),
      supabaseSynced: supabaseSync.synced,
      lastSupabaseMessage: supabaseSync.message,
      ...(supabaseSync.synced ? { lastSupabaseSyncedAt: syncedTime } : {}),
    };
    persistState();

    return {
      ok: true,
      fetchedCount: parsedRows.length,
      supabaseSync,
      message: `${sheetMsg} ${supabaseSync.message}`,
    };
  };

  hydrateEnvRowsIfCold = async () => {
    if (runtimeEnvRowValues.size === 0 && state.envSheetConfig.spreadsheetUrl) {
      await syncEnvRowsFromGoogleSheet().catch(() => null);
    }
  };

  app.post('/api/api-integrations/env-rows/fetch-sheet', async (req: Request, res: Response) => {
    const body = (req.body ?? {}) as {
      spreadsheetUrl?: unknown;
      tabName?: unknown;
      title?: unknown;
      autoSyncSheet?: unknown;
    };

    const result = await syncEnvRowsFromGoogleSheet({
      spreadsheetUrl: typeof body.spreadsheetUrl === 'string' ? body.spreadsheetUrl : undefined,
      tabName: typeof body.tabName === 'string' ? body.tabName : undefined,
      title: typeof body.title === 'string' ? body.title : undefined,
      autoSyncSheet: typeof body.autoSyncSheet === 'boolean' ? body.autoSyncSheet : undefined,
    });

    if (!result.ok) {
      res.status(result.status).json({
        error: result.error,
        sheetConfig: state.envSheetConfig,
      });
      return;
    }

    res.json({
      rows: state.envRows,
      sheetConfig: state.envSheetConfig,
      supabaseSync: result.supabaseSync,
      fetchedCount: result.fetchedCount,
      message: result.message,
    });
  });

  // Workspace Identity & Operator Profile — Google Sheet fetch & Supabase sync
  const OPERATOR_PROFILE_TABLE_SQL = `CREATE TABLE IF NOT EXISTS public.operator_profile (
  id integer PRIMARY KEY,
  workspace_name text NOT NULL DEFAULT '',
  operator_name text NOT NULL DEFAULT '',
  operator_role text NOT NULL DEFAULT '',
  date_of_birth text NOT NULL DEFAULT '',
  email text NOT NULL DEFAULT '',
  cellphone_number text NOT NULL DEFAULT '',
  address text NOT NULL DEFAULT '',
  position text NOT NULL DEFAULT '',
  deped_employee_number text NOT NULL DEFAULT '',
  employer text NOT NULL DEFAULT '',
  employer_address text NOT NULL DEFAULT '',
  tin_no text NOT NULL DEFAULT '',
  sss_no text NOT NULL DEFAULT '',
  gsis_no text NOT NULL DEFAULT '',
  umid_no text NOT NULL DEFAULT '',
  philhealth_no text NOT NULL DEFAULT '',
  pagibig_no text NOT NULL DEFAULT '',
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.operator_profile ENABLE ROW LEVEL SECURITY;`;

  const isSheetFormulaError = (value: string): boolean =>
    /^#(REF|N\/A|VALUE|NAME|DIV\/0|NUM|ERROR|NULL|CALC|SPILL|GETTING_DATA)[!?]?$/i.test(
      value.trim()
    );

  const normalizeSheetDateToIso = (raw: string): string => {
    const trimmed = raw.trim();
    if (!trimmed) return '';
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
    const monthNames: Record<string, string> = {
      jan: '01', january: '01',
      feb: '02', february: '02',
      mar: '03', march: '03',
      apr: '04', april: '04',
      may: '05',
      jun: '06', june: '06',
      jul: '07', july: '07',
      aug: '08', august: '08',
      sep: '09', sept: '09', september: '09',
      oct: '10', october: '10',
      nov: '11', november: '11',
      dec: '12', december: '12',
    };
    const textDateMatch = trimmed.match(/^([A-Za-z]+)\s+(\d{1,2}),?\s+(\d{4})$/);
    if (textDateMatch) {
      const mm = monthNames[textDateMatch[1].toLowerCase()];
      const dd = textDateMatch[2].padStart(2, '0');
      const yyyy = textDateMatch[3];
      if (mm) return `${yyyy}-${mm}-${dd}`;
    }
    const dmyMatch = trimmed.match(/^(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})$/);
    if (dmyMatch) {
      const dd = dmyMatch[1].padStart(2, '0');
      const mm = monthNames[dmyMatch[2].toLowerCase()];
      const yyyy = dmyMatch[3];
      if (mm) return `${yyyy}-${mm}-${dd}`;
    }
    const slashMatch = trimmed.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    if (slashMatch) {
      const mm = slashMatch[1].padStart(2, '0');
      const dd = slashMatch[2].padStart(2, '0');
      const yyyy = slashMatch[3];
      return `${yyyy}-${mm}-${dd}`;
    }
    const parsed = new Date(`${trimmed} UTC`);
    if (!Number.isNaN(parsed.getTime())) {
      const yyyy = parsed.getUTCFullYear();
      const mm = String(parsed.getUTCMonth() + 1).padStart(2, '0');
      const dd = String(parsed.getUTCDate()).padStart(2, '0');
      if (yyyy >= 1900 && yyyy <= 2100) return `${yyyy}-${mm}-${dd}`;
    }
    return '';
  };

  const normalizeHeaderKey = (raw: string): string =>
    raw
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '');

  const parseOperatorProfileCsv = (
    csvText: string
  ): {
    rowId: number;
    fields: Partial<AppSettings>;
    warnings: string[];
    populatedCount: number;
  } | null => {
    const lines = csvText
      .replace(/^\uFEFF/, '')
      .replace(/\r\n/g, '\n')
      .replace(/\r/g, '\n')
      .split('\n')
      .filter((line) => line.trim().length > 0);
    if (lines.length < 2) return null;

    const headers = parseCsvLineServer(lines[0]).map(normalizeHeaderKey);
    if (!headers.some((h) => h === 'workspace_name' || h === 'operator_name' || h === 'email')) {
      return null;
    }

    let dataCols: string[] | null = null;
    for (let i = 1; i < lines.length; i++) {
      const cols = parseCsvLineServer(lines[i]);
      if (cols.some((c) => c.trim().length > 0)) {
        dataCols = cols;
        break;
      }
    }
    if (!dataCols) return null;

    const record = new Map<string, string>();
    headers.forEach((header, idx) => {
      if (header) {
        record.set(header, (dataCols?.[idx] || '').trim());
      }
    });

    const warnings: string[] = [];
    const readSafe = (keys: string[], maxLen: number): string => {
      for (const k of keys) {
        if (!record.has(k)) continue;
        const val = (record.get(k) || '').trim();
        if (isSheetFormulaError(val)) {
          warnings.push(`Column "${k}" has a spreadsheet formula error (${val}) and was left blank.`);
          return '';
        }
        return val.slice(0, maxLen);
      }
      return '';
    };

    const rawId = Number(readSafe(['id', 'no'], 12));
    const rowId = Number.isInteger(rawId) && rawId >= 1 && rawId <= 10000 ? rawId : 1;

    const workspaceName = readSafe(['workspace_name', 'workspace'], 160);
    const operatorName = readSafe(['operator_name', 'full_name', 'name'], 120);
    const operatorRole = readSafe(['operator_role', 'role'], 120);
    const rawPhotoUrl = readSafe(['photo', 'photo_url', 'avatar_url', 'avatar'], 1000);
    let operatorPhoto: string | undefined;
    if (rawPhotoUrl) {
      try {
        const parsedPhoto = new URL(rawPhotoUrl);
        if (parsedPhoto.protocol === 'https:' || parsedPhoto.protocol === 'http:') {
          const driveMatch =
            rawPhotoUrl.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/i) ||
            rawPhotoUrl.match(/drive\.google\.com\/(?:open|uc)\?(?:[^#]*&)?id=([a-zA-Z0-9_-]+)/i);
          operatorPhoto = driveMatch?.[1]
            ? `https://drive.google.com/thumbnail?id=${driveMatch[1]}&sz=w512`
            : parsedPhoto.toString();
        }
      } catch {
        warnings.push(`Column "photo" ("${rawPhotoUrl}") is not a valid http(s) URL and was ignored.`);
      }
    }
    const rawDob = readSafe(['date_of_birth', 'dob', 'birthday', 'birthdate'], 64);
    const operatorDateOfBirth = rawDob ? normalizeSheetDateToIso(rawDob) : '';
    if (rawDob && !operatorDateOfBirth) {
      warnings.push(`Could not parse date_of_birth ("${rawDob}") into YYYY-MM-DD format.`);
    }
    const operatorEmail = readSafe(['email', 'email_address'], 160);
    const operatorCellphone = readSafe(['cellphone_number', 'cellphone', 'mobile', 'phone', 'contact_number'], 40);
    const operatorAddress = readSafe(['address', 'home_address'], 400);
    const operatorPosition = readSafe(['position', 'job_title', 'title'], 120);
    const operatorDepEdEmployeeNumber = readSafe(
      ['deped_employee_number', 'deped_employee_no', 'employee_number', 'employee_no'],
      64
    );
    const operatorEmployer = readSafe(['employer', 'organization', 'agency'], 200);
    const operatorEmployerAddress = readSafe(['employer_address', 'office_address'], 400);
    const operatorTinNo = readSafe(['tin_no', 'tin'], 64);
    const operatorSssNo = readSafe(['sss_no', 'sss'], 64);
    const operatorGsisNo = readSafe(['gsis_no', 'gsis'], 64);
    const operatorUmidNo = readSafe(['umid_no', 'umid'], 64);
    const operatorPhilHealthNo = readSafe(['philhealth_no', 'philhealth'], 64);
    const operatorPagIbigNo = readSafe(['pagibig_no', 'pag_ibig_no', 'pagibig', 'pag_ibig'], 64);

    const fields: Partial<AppSettings> = {
      ...(workspaceName ? { workspaceName } : {}),
      ...(operatorName ? { operatorName } : {}),
      operatorRole,
      ...(operatorPhoto ? { operatorPhoto } : {}),
      operatorDateOfBirth,
      operatorEmail,
      operatorCellphone,
      operatorAddress,
      operatorPosition,
      operatorDepEdEmployeeNumber,
      operatorEmployer,
      operatorEmployerAddress,
      operatorTinNo,
      operatorSssNo,
      operatorGsisNo,
      operatorUmidNo,
      operatorPhilHealthNo,
      operatorPagIbigNo,
    };

    const populatedCount = Object.values(fields).filter(
      (v) => typeof v === 'string' && v.trim().length > 0
    ).length;

    return { rowId, fields, warnings, populatedCount };
  };

  async function syncOperatorProfileToSupabase(
    profileSettings: AppSettings = state.settings,
    rowId = 1
  ): Promise<{
    synced: boolean;
    target: string;
    message: string;
    missingTableSql?: string;
  }> {
    const rawSupabaseUrl = getSupabaseUrl();
    const supabaseHost = (() => {
      try {
        return rawSupabaseUrl ? new URL(rawSupabaseUrl).host : 'Supabase';
      } catch {
        return 'Supabase';
      }
    })();
    const supabaseKey = getSupabaseSecretKey();
    if (!rawSupabaseUrl || !supabaseKey) {
      return {
        synced: false,
        target: supabaseHost,
        message: `Add SUPABASE_SECRET_KEY (or SUPABASE_SERVICE_ROLE_KEY) in server environment secrets to sync operator_profile with ${supabaseHost}.`,
      };
    }

    const safeBaseUrl = await validatePublicHttpsUrl(rawSupabaseUrl);
    if (!safeBaseUrl) {
      return {
        synced: false,
        target: supabaseHost,
        message: 'Configured SUPABASE_URL must be a valid public HTTPS URL.',
      };
    }

    const parseBigIntOrNull = (raw?: string): number | null => {
      const digits = (raw || '').replace(/\D+/g, '');
      if (!digits || digits.length > 15) return null;
      const num = Number(digits);
      return Number.isSafeInteger(num) ? num : null;
    };

    const payload = {
      id: rowId,
      photo: (profileSettings.operatorPhoto || '').slice(0, 600),
      workspace_name: (profileSettings.workspaceName || '').slice(0, 160),
      operator_name: (profileSettings.operatorName || '').slice(0, 120),
      operator_role: (profileSettings.operatorRole || '').slice(0, 120),
      date_of_birth: (profileSettings.operatorDateOfBirth || '').slice(0, 32),
      email: (profileSettings.operatorEmail || '').slice(0, 160),
      cellphone_number: parseBigIntOrNull(profileSettings.operatorCellphone),
      address: (profileSettings.operatorAddress || '').slice(0, 400),
      position: (profileSettings.operatorPosition || '').slice(0, 120),
      deped_employee_number: parseBigIntOrNull(profileSettings.operatorDepEdEmployeeNumber),
      employer: (profileSettings.operatorEmployer || '').slice(0, 200),
      employer_address: (profileSettings.operatorEmployerAddress || '').slice(0, 400),
      tin_no: (profileSettings.operatorTinNo || '').slice(0, 64),
      sss_no: (profileSettings.operatorSssNo || '').slice(0, 64),
      gsis_no: parseBigIntOrNull(profileSettings.operatorGsisNo),
      umid_no: (profileSettings.operatorUmidNo || '').slice(0, 64),
      philhealth_no: (profileSettings.operatorPhilHealthNo || '').slice(0, 64),
      pagibig_no: (profileSettings.operatorPagIbigNo || '').slice(0, 64),
    };

    const tableName = 'ElFabriX Operator Profile & Government IDs';
    const endpoint = `${safeBaseUrl.origin}/rest/v1/${encodeURIComponent(tableName)}?on_conflict=id`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          apikey: supabaseKey,
          Authorization: `Bearer ${supabaseKey}`,
          Prefer: 'resolution=merge-duplicates,return=minimal',
        },
        body: JSON.stringify(payload),
        signal: controller.signal,
        redirect: 'manual',
      });

      if (!response.ok) {
        const errText = await response.text().catch(() => '');
        const missingTable =
          response.status === 404 ||
          errText.includes('PGRST205') ||
          /relation .*ElFabriX Operator Profile.* does not exist/i.test(errText);
        return {
          synced: false,
          target: safeBaseUrl.host,
          message: missingTable
            ? `Table public."${tableName}" was not found in Supabase.`
            : `Supabase rejected operator profile sync (HTTP ${response.status}).`,
          ...(missingTable ? { missingTableSql: OPERATOR_PROFILE_TABLE_SQL } : {}),
        };
      }

      return {
        synced: true,
        target: safeBaseUrl.host,
        message: `Synchronized operator profile to Supabase (${safeBaseUrl.host} · "${tableName}").`,
      };
    } catch (err) {
      const isTimeout = err instanceof Error && err.name === 'AbortError';
      return {
        synced: false,
        target: safeBaseUrl.host,
        message: isTimeout
          ? `Supabase sync timed out (${safeBaseUrl.host}).`
          : `Could not reach Supabase (${safeBaseUrl.host}).`,
      };
    } finally {
      clearTimeout(timer);
    }
  }

  const syncOperatorProfileFromGoogleSheet = async (options?: {
    spreadsheetUrl?: string;
    tabName?: string;
    title?: string;
    autoSyncSheet?: boolean;
  }): Promise<
    | {
        ok: true;
        populatedCount: number;
        warnings: string[];
        message: string;
        supabaseSync: {
          synced: boolean;
          target: string;
          message: string;
          missingTableSql?: string;
        };
      }
    | { ok: false; status: number; error: string }
  > => {
    const rawUrl = options?.spreadsheetUrl?.trim()
      ? options.spreadsheetUrl.trim().slice(0, 400)
      : state.operatorProfileSyncConfig.spreadsheetUrl || state.envSheetConfig.spreadsheetUrl;
    const tabName = options?.tabName?.trim()
      ? options.tabName.trim().slice(0, 120)
      : state.operatorProfileSyncConfig.tabName || 'ElFabriX Operator Profile & Government IDs';
    const title = options?.title?.trim()
      ? options.title.trim().slice(0, 120)
      : state.operatorProfileSyncConfig.title || 'Environment OpenClaw - LLM';

    const spreadsheetId = extractGoogleSpreadsheetId(rawUrl);
    if (!spreadsheetId) {
      return {
        ok: false,
        status: 400,
        error:
          'Provide a valid full Google Sheet URL (https://docs.google.com/spreadsheets/d/...) or spreadsheet ID.',
      };
    }

    const normalizedUrl = rawUrl.startsWith('https://')
      ? rawUrl
      : `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`;

    const isPublishedUrl = /\/spreadsheets\/d\/e\//.test(normalizedUrl);
    let fetchResult: { ok: true; text: string } | { ok: false; status: number; message: string };
    if (isPublishedUrl) {
      const pubUrl = new URL(normalizedUrl);
      pubUrl.searchParams.set('output', 'csv');
      fetchResult = await fetchGoogleSheetCsvSafe(pubUrl.toString());
    } else {
      const gvizUrl = `https://docs.google.com/spreadsheets/d/${encodeURIComponent(spreadsheetId)}/gviz/tq?tqx=out:csv&sheet=${encodeURIComponent(tabName)}`;
      fetchResult = await fetchGoogleSheetCsvSafe(gvizUrl);
    }

    if (!fetchResult.ok) {
      state.operatorProfileSyncConfig = {
        ...state.operatorProfileSyncConfig,
        title,
        tabName,
        spreadsheetUrl: normalizedUrl,
        sheetSynced: false,
        lastSheetSyncMessage: fetchResult.message,
        ...(typeof options?.autoSyncSheet === 'boolean'
          ? { autoSyncSheet: options.autoSyncSheet }
          : {}),
      };
      persistState();
      return {
        ok: false,
        status: fetchResult.status >= 400 && fetchResult.status < 600 ? fetchResult.status : 502,
        error: fetchResult.message,
      };
    }

    const parsed = parseOperatorProfileCsv(fetchResult.text);
    if (!parsed) {
      const emptyMsg = `Connected to "${title}", but could not find expected operator profile headers in tab "${tabName}".`;
      state.operatorProfileSyncConfig = {
        ...state.operatorProfileSyncConfig,
        title,
        tabName,
        spreadsheetUrl: normalizedUrl,
        sheetSynced: false,
        lastSheetSyncMessage: emptyMsg,
      };
      persistState();
      return { ok: false, status: 422, error: emptyMsg };
    }

    state.settings = {
      ...state.settings,
      ...parsed.fields,
    };

    const supabaseSync = await syncOperatorProfileToSupabase(state.settings, parsed.rowId);
    const syncedTime = new Date().toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
    });
    const sheetMsg = `Fetched ${parsed.populatedCount} profile field(s) from Google Sheet "${title}" (${tabName}).`;
    state.operatorProfileSyncConfig = {
      ...state.operatorProfileSyncConfig,
      title,
      tabName,
      spreadsheetUrl: normalizedUrl,
      supabaseTable: 'ElFabriX Operator Profile & Government IDs',
      sheetSynced: true,
      lastSheetSyncedAt: syncedTime,
      lastSheetSyncMessage: sheetMsg,
      ...(typeof options?.autoSyncSheet === 'boolean'
        ? { autoSyncSheet: options.autoSyncSheet }
        : {}),
      supabaseSynced: supabaseSync.synced,
      lastSupabaseMessage: supabaseSync.message,
      missingTableSql: supabaseSync.missingTableSql,
      ...(supabaseSync.synced ? { lastSupabaseSyncedAt: syncedTime } : {}),
      warnings: parsed.warnings,
    };

    logActivity(
      'Operator profile synced',
      `${state.settings.workspaceName} · ${state.settings.operatorName} (${parsed.populatedCount} fields)`,
      'route'
    );
    persistState();

    return {
      ok: true,
      populatedCount: parsed.populatedCount,
      warnings: parsed.warnings,
      supabaseSync,
      message: `${sheetMsg} ${supabaseSync.message}`,
    };
  };

  app.get('/api/settings/operator-profile/sync-status', (_req: Request, res: Response) => {
    const rawSupabaseUrl = getSupabaseUrl();
    const supabaseConfigured = Boolean(rawSupabaseUrl && getSupabaseSecretKey());
    const supabaseHost = (() => {
      try {
        return rawSupabaseUrl ? new URL(rawSupabaseUrl).host : 'Supabase';
      } catch {
        return 'Supabase';
      }
    })();
    res.json({
      syncConfig: state.operatorProfileSyncConfig,
      supabaseConfigured,
      supabaseHost,
    });
  });

  app.post('/api/settings/operator-profile/fetch-sheet', async (req: Request, res: Response) => {
    const body = (req.body ?? {}) as {
      spreadsheetUrl?: unknown;
      tabName?: unknown;
      title?: unknown;
      autoSyncSheet?: unknown;
    };

    const result = await syncOperatorProfileFromGoogleSheet({
      spreadsheetUrl: typeof body.spreadsheetUrl === 'string' ? body.spreadsheetUrl : undefined,
      tabName: typeof body.tabName === 'string' ? body.tabName : undefined,
      title: typeof body.title === 'string' ? body.title : undefined,
      autoSyncSheet: typeof body.autoSyncSheet === 'boolean' ? body.autoSyncSheet : undefined,
    });

    if (!result.ok) {
      res.status(result.status).json({
        error: result.error,
        syncConfig: state.operatorProfileSyncConfig,
      });
      return;
    }

    res.json({
      settings: state.settings,
      syncConfig: state.operatorProfileSyncConfig,
      supabaseSync: result.supabaseSync,
      populatedCount: result.populatedCount,
      warnings: result.warnings,
      message: result.message,
    });
  });

  app.post('/api/settings/operator-profile/sync-supabase', async (_req: Request, res: Response) => {
    const supabaseSync = await syncOperatorProfileToSupabase(state.settings);
    const syncedTime = new Date().toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
    });
    state.operatorProfileSyncConfig = {
      ...state.operatorProfileSyncConfig,
      supabaseSynced: supabaseSync.synced,
      lastSupabaseMessage: supabaseSync.message,
      missingTableSql: supabaseSync.missingTableSql,
      ...(supabaseSync.synced ? { lastSupabaseSyncedAt: syncedTime } : {}),
    };
    persistState();
    res.json({
      syncConfig: state.operatorProfileSyncConfig,
      supabaseSync,
      message: supabaseSync.message,
    });
  });

  app.post('/api/api-integrations/env-rows', async (req: Request, res: Response) => {
    const body = (req.body ?? {}) as {
      rows?: unknown;
      sheetConfig?: { title?: unknown; tabName?: unknown; spreadsheetUrl?: unknown };
    };

    if (body.sheetConfig && typeof body.sheetConfig === 'object') {
      const nextUrl =
        typeof body.sheetConfig.spreadsheetUrl === 'string'
          ? body.sheetConfig.spreadsheetUrl.trim().slice(0, 300)
          : state.envSheetConfig.spreadsheetUrl;
      if (!isValidGoogleSheetUrl(nextUrl)) {
        res.status(400).json({
          error: 'Google Sheet URL must start with https://docs.google.com/spreadsheets/',
        });
        return;
      }
      state.envSheetConfig = {
        ...state.envSheetConfig,
        title:
          typeof body.sheetConfig.title === 'string' && body.sheetConfig.title.trim()
            ? body.sheetConfig.title.trim().slice(0, 120)
            : state.envSheetConfig.title,
        tabName:
          typeof body.sheetConfig.tabName === 'string' && body.sheetConfig.tabName.trim()
            ? body.sheetConfig.tabName.trim().slice(0, 60)
            : state.envSheetConfig.tabName,
        spreadsheetUrl: nextUrl,
      };
    }

    const incomingRows = Array.isArray(body.rows) ? body.rows : [];
    if (incomingRows.length > 500) {
      res.status(400).json({ error: 'Maximum of 500 rows supported per save.' });
      return;
    }

    const nowIso = new Date().toISOString();
    const existingByNo = new Map(state.envRows.map((r) => [r.no, r]));
    const nextMap = new Map(existingByNo);
    const syncPayload: Array<{ no: number; key: string; value?: string; updated_at: string }> = [];

    for (const rawRow of incomingRows) {
      if (!rawRow || typeof rawRow !== 'object') continue;
      const item = rawRow as { no?: unknown; key?: unknown; value?: unknown };
      const no = Number(item.no);
      if (!Number.isInteger(no) || no < 1 || no > 1000) continue;

      const key =
        typeof item.key === 'string'
          ? item.key.trim().toUpperCase().replace(/[^A-Z0-9_]/g, '').slice(0, 64)
          : '';
      const rawVal = typeof item.value === 'string' ? item.value.trim().slice(0, 2000) : '';
      const prev = existingByNo.get(no);

      if (rawVal.length > 0) {
        runtimeEnvRowValues.set(no, rawVal);
      }

      const effectiveHasValue = rawVal.length > 0 || Boolean(prev?.hasValue);
      const effectiveMask = rawVal.length > 0 ? maskEnvValue(rawVal) : prev?.valueMasked || '';

      nextMap.set(no, {
        no,
        key,
        hasValue: effectiveHasValue,
        valueMasked: effectiveMask,
        updatedAt: nowIso,
        supabaseSynced: prev?.supabaseSynced ?? false,
        connected: rawVal.length > 0 ? false : Boolean(prev?.connected),
        lastSyncMessage: prev?.lastSyncMessage,
        assignedAgentIds:
          Array.isArray(prev?.assignedAgentIds) && prev.assignedAgentIds.length > 0
            ? prev.assignedAgentIds
            : key
            ? suggestAgentsForEnvKey(key)
            : [],
      });

      if (key) {
        const memVal = runtimeEnvRowValues.get(no);
        syncPayload.push({
          no,
          key,
          ...(memVal ? { value: memVal } : {}),
          updated_at: nowIso,
        });
      }
    }

    const mergedRows = Array.from(nextMap.values()).sort((a, b) => a.no - b.no);
    const supabaseSync = await syncEnvRowsToSupabase(syncPayload);

    const syncedNos = new Set(supabaseSync.synced ? syncPayload.map((r) => r.no) : []);
    state.envRows = mergedRows.map((row) =>
      syncedNos.has(row.no)
        ? { ...row, supabaseSynced: true, lastSyncMessage: supabaseSync.message }
        : row
    );
    state.envSheetConfig = {
      ...state.envSheetConfig,
      supabaseSynced: supabaseSync.synced,
      lastSupabaseMessage: supabaseSync.message,
      ...(supabaseSync.synced
        ? {
            lastSupabaseSyncedAt: new Date().toLocaleTimeString('en-US', {
              hour: '2-digit',
              minute: '2-digit',
            }),
          }
        : {}),
    };
    persistState();

    res.json({
      rows: state.envRows,
      sheetConfig: state.envSheetConfig,
      supabaseSync,
    });
  });

  app.post('/api/api-integrations/env-rows/sync-supabase', async (_req: Request, res: Response) => {
    const nowIso = new Date().toISOString();
    const syncPayload = state.envRows
      .filter((r) => Boolean(r.key))
      .map((r) => {
        const memVal = runtimeEnvRowValues.get(r.no);
        return {
          no: r.no,
          key: r.key,
          ...(memVal ? { value: memVal } : {}),
          updated_at: r.updatedAt || nowIso,
        };
      });
    const supabaseSync = await syncEnvRowsToSupabase(syncPayload);
    const syncedNos = new Set(supabaseSync.synced ? syncPayload.map((r) => r.no) : []);
    state.envRows = state.envRows.map((row) =>
      syncedNos.has(row.no)
        ? { ...row, supabaseSynced: true, lastSyncMessage: supabaseSync.message }
        : row
    );
    state.envSheetConfig = {
      ...state.envSheetConfig,
      supabaseSynced: supabaseSync.synced,
      lastSupabaseMessage: supabaseSync.message,
      ...(supabaseSync.synced
        ? {
            lastSupabaseSyncedAt: new Date().toLocaleTimeString('en-US', {
              hour: '2-digit',
              minute: '2-digit',
            }),
          }
        : {}),
    };
    persistState();
    res.json({
      rows: state.envRows,
      sheetConfig: state.envSheetConfig,
      supabaseSync,
    });
  });

  app.get('/api/supabase/schema', async (_req: Request, res: Response) => {
    const rawSupabaseUrl = getSupabaseUrl();
    const projectRef = getSupabaseProjectRef(rawSupabaseUrl);
    const hasSecretKey = Boolean(getSupabaseSecretKey());
    const hasManagementToken = Boolean(getSupabaseAccessToken());
    const supabaseHost = (() => {
      try {
        return new URL(rawSupabaseUrl).host;
      } catch {
        return 'Supabase';
      }
    })();

    if (hasManagementToken && projectRef) {
      const schemaResult = await runSupabaseManagementSql(`
        SELECT
          c.table_name,
          c.column_name,
          c.data_type,
          c.is_nullable,
          c.ordinal_position
        FROM information_schema.columns c
        JOIN information_schema.tables t
          ON t.table_schema = c.table_schema AND t.table_name = c.table_name
        WHERE c.table_schema = 'public' AND t.table_type = 'BASE TABLE'
        ORDER BY c.table_name, c.ordinal_position;
      `);
      if (!schemaResult.ok) {
        res.status(schemaResult.status >= 400 && schemaResult.status < 600 ? schemaResult.status : 502).json({
          supabaseHost,
          projectRef,
          hasSecretKey,
          hasManagementToken,
          error: schemaResult.message,
        });
        return;
      }
      const countsResult = await runSupabaseManagementSql(`
        SELECT
          c.relname AS table_name,
          GREATEST(c.reltuples::bigint, 0) AS est_rows,
          c.relrowsecurity AS rls_enabled,
          (SELECT count(*)::int FROM pg_policies p WHERE p.schemaname = 'public' AND p.tablename = c.relname) AS policy_count
        FROM pg_class c
        JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname = 'public' AND c.relkind = 'r'
        ORDER BY c.relname;
      `);
      const estMap = new Map<string, { estRows: number; rlsEnabled: boolean; policyCount: number }>();
      if (countsResult.ok) {
        for (const r of countsResult.rows as Array<{ table_name?: string; est_rows?: number | string; rls_enabled?: boolean; policy_count?: number | string }>) {
          if (r.table_name) {
            estMap.set(r.table_name, {
              estRows: Number(r.est_rows ?? 0),
              rlsEnabled: Boolean(r.rls_enabled),
              policyCount: Number(r.policy_count ?? 0),
            });
          }
        }
      }
      const tableMap = new Map<string, { name: string; estimatedRows: number; rlsEnabled: boolean; policyCount: number; columns: Array<{ name: string; type: string; nullable: boolean }> }>();
      for (const r of schemaResult.rows as Array<{ table_name?: string; column_name?: string; data_type?: string; is_nullable?: string }>) {
        if (!r.table_name || !r.column_name) continue;
        if (!tableMap.has(r.table_name)) {
          const meta = estMap.get(r.table_name);
          tableMap.set(r.table_name, {
            name: r.table_name,
            estimatedRows: meta?.estRows ?? 0,
            rlsEnabled: meta?.rlsEnabled ?? false,
            policyCount: meta?.policyCount ?? 0,
            columns: [],
          });
        }
        tableMap.get(r.table_name)!.columns.push({
          name: r.column_name,
          type: String(r.data_type || 'text'),
          nullable: r.is_nullable === 'YES',
        });
      }
      const tables = Array.from(tableMap.values());
      const exactCounts: Record<string, number> = {};
      if (tables.length > 0 && tables.length <= 20) {
        const unionParts = tables.map((t) => {
          const safeIdent = t.name.replace(/"/g, '""');
          const safeLit = t.name.replace(/'/g, "''");
          return `SELECT '${safeLit}' AS table_name, count(*)::bigint AS exact_rows FROM public."${safeIdent}"`;
        });
        const exactRes = await runSupabaseManagementSql(unionParts.join(' UNION ALL '));
        if (exactRes.ok) {
          for (const r of exactRes.rows as Array<{ table_name?: string; exact_rows?: number | string }>) {
            if (r.table_name) exactCounts[r.table_name] = Number(r.exact_rows ?? 0);
          }
        }
      }
      res.json({
        supabaseHost,
        projectRef,
        hasSecretKey,
        hasManagementToken,
        tables: tables.map((t) => ({
          ...t,
          rowCount: exactCounts[t.name] ?? t.estimatedRows,
        })),
      });
      return;
    }

    res.json({
      supabaseHost,
      projectRef,
      hasSecretKey,
      hasManagementToken,
      tables: [],
      message: 'SUPABASE_ACCESS_TOKEN is not available for schema inspection.',
    });
  });

  const mapEnvKeyToProviderModel = (
    key: string,
    agentId: string
  ): { provider: AgentRecord['provider']; model: string } | null => {
    const upper = key.trim().toUpperCase();
    if (upper.startsWith('GEMINI_API_KEY')) {
      const model =
        agentId === 'ag-atlas' ||
        agentId === 'ag-vesper' ||
        agentId === 'ag-the-master' ||
        agentId === 'ag-yoda' ||
        agentId === 'ag-fixer'
          ? 'Gemini 2.5 Pro'
          : agentId === 'ag-harvester' ||
              agentId === 'ag-scout-single' ||
              agentId === 'ag-scout-multi' ||
              agentId === 'ag-store-review' ||
              agentId === 'ag-store-deploy' ||
              agentId === 'ag-marites' ||
              agentId === 'ag-mayweather'
            ? 'gemini-helium'
            : 'Gemini 2.5 Flash';
      return { provider: 'Google', model };
    }
    if (upper.startsWith('GROQ_API_KEY')) {
      return { provider: 'Groq', model: 'llama-3.3-70b-versatile' };
    }
    if (upper.startsWith('COHERE_API_KEY')) {
      return { provider: 'Cohere', model: 'command-a-03-2025' };
    }
    if (upper.startsWith('NVDIA_NIM_API_KEY') || upper.startsWith('NVIDIA_NIM_API_KEY') || upper.startsWith('NVIDIA_API_KEY')) {
      return { provider: 'NVIDIA NIM', model: 'meta/llama-3.3-70b-instruct' };
    }
    if (upper.startsWith('FREELLMAPI_API_KEY')) {
      return { provider: 'FreeLLMAPI', model: 'Auto Free Tier' };
    }
    if (upper.startsWith('AGNES_API_KEY')) {
      return { provider: 'Agnes', model: 'Agnes Chat' };
    }
    if (upper.startsWith('BLAZEAPI_KEY')) {
      return { provider: 'BlazeAPI', model: 'Blaze Default' };
    }
    if (upper.startsWith('OPENROUTER_API_KEY')) {
      return { provider: 'OpenRouter', model: 'meta-llama/llama-3.3-70b-instruct:free' };
    }
    if (upper.startsWith('MISTRAL_API_KEY')) {
      return { provider: 'Mistral', model: 'mistral-small-latest' };
    }
    if (upper.startsWith('OPENAI_API_KEY')) {
      return { provider: 'OpenAI', model: 'gpt-4o-mini' };
    }
    if (upper.startsWith('ANTHROPIC_API_KEY')) {
      return { provider: 'Anthropic', model: 'Claude 3.7 Sonnet' };
    }
    if (upper.startsWith('DEEPSEEK_API_KEY')) {
      return { provider: 'DeepSeek', model: 'DeepSeek R1' };
    }
    return null;
  };

  const PREFERRED_KEY_BY_AGENT: Record<string, string[]> = {
    'ag-the-master': ['GEMINI_API_KEY1', 'GROQ_API_KEY', 'COHERE_API_KEY1'],
    'ag-yoda': ['GEMINI_API_KEY2', 'GROQ_API_KEY', 'NVDIA_NIM_API_KEY'],
    'ag-fixer': ['GEMINI_API_KEY2', 'GROQ_API_KEY', 'NVDIA_NIM_API_KEY', 'FREELLMAPI_API_KEY', 'GEMINI_API_KEY1'],
    'ag-harvester': ['GEMINI_API_KEY1', 'GROQ_API_KEY', 'COHERE_API_KEY1'],
    'ag-atlas': ['GEMINI_API_KEY1', 'GROQ_API_KEY'],
    'ag-kestrel': ['GROQ_API_KEY', 'NVDIA_NIM_API_KEY', 'GEMINI_API_KEY1'],
    'ag-vesper': ['GEMINI_API_KEY2', 'COHERE_API_KEY1'],
    'ag-sable': ['BLAZEAPI_KEY', 'GEMINI_API_KEY3'],
    'ag-cinder': ['GEMINI_API_KEY3', 'BLAZEAPI_KEY'],
    'ag-marrow': ['NVDIA_NIM_API_KEY', 'GROQ_API_KEY', 'GEMINI_API_KEY1'],
    'ag-quill': ['AGNES_API_KEY1', 'GROQ_API_KEY', 'GEMINI_API_KEY1'],
    'ag-delta': ['FREELLMAPI_API_KEY', 'GROQ_API_KEY', 'GEMINI_API_KEY1'],
    'ag-harbor': ['COHERE_API_KEY1', 'GEMINI_API_KEY2'],
    'ag-lumen': ['GEMINI_API_KEY3', 'BLAZEAPI_KEY'],
    'ag-scout-single': ['GEMINI_API_KEY2', 'COHERE_API_KEY1'],
    'ag-scout-multi': ['COHERE_API_KEY1', 'GEMINI_API_KEY2'],
    'ag-store-review': ['GEMINI_API_KEY3'],
    'ag-store-deploy': ['GEMINI_API_KEY3'],
    'ag-marites': ['GEMINI_API_KEY2', 'GEMINI_API_KEY1', 'COHERE_API_KEY1'],
    'ag-mayweather': ['GEMINI_API_KEY3', 'GEMINI_API_KEY1', 'GROQ_API_KEY'],
  };

  const syncAgentRegistryWithApiIntegrations = (overwriteAssignments = false): {
    updatedAgents: number;
    updatedRoutes: number;
    updatedRows: number;
  } => {
    let updatedRows = 0;
    const validAgentIds = new Set(state.agents.map((a) => a.id));

    state.envRows = state.envRows.map((row) => {
      if (!row.key.trim()) return row;
      const existing = (row.assignedAgentIds ?? []).filter((id) => validAgentIds.has(id));
      if (!overwriteAssignments && existing.length > 0) return row;
      updatedRows += 1;
      return {
        ...row,
        assignedAgentIds: suggestAgentsForEnvKey(row.key),
        updatedAt: new Date().toISOString(),
      };
    });

    const populatedRows = state.envRows.filter((r) => r.key.trim().length > 0);
    const activeProvidersMap = new Map<string, { provider: AgentRecord['provider']; model: string }>();
    for (const row of populatedRows) {
      const mapped = mapEnvKeyToProviderModel(row.key, 'ag-atlas');
      if (mapped && !activeProvidersMap.has(mapped.provider)) {
        activeProvidersMap.set(mapped.provider, mapped);
      }
    }

    let updatedAgents = 0;
    if (populatedRows.length > 0 && activeProvidersMap.size > 0) {
      state.agents = state.agents.map((agent) => {
        const assignedRows = populatedRows.filter((r) =>
          (r.assignedAgentIds ?? []).includes(agent.id)
        );
        const preferredKeys = PREFERRED_KEY_BY_AGENT[agent.id] ?? [];
        let chosen: { provider: AgentRecord['provider']; model: string } | null = null;

        // 1. Honor preferred real API Integrations key assigned to this agent
        for (const pref of preferredKeys) {
          const match = assignedRows.find((r) => r.key.trim().toUpperCase() === pref);
          if (match) {
            chosen = mapEnvKeyToProviderModel(match.key, agent.id);
            if (chosen) break;
          }
        }
        // 2. Otherwise pick the first assigned LLM key (preferring connected rows)
        if (!chosen) {
          const ordered = [...assignedRows].sort(
            (a, b) => Number(Boolean(b.connected)) - Number(Boolean(a.connected)) || a.no - b.no
          );
          for (const row of ordered) {
            const candidate = mapEnvKeyToProviderModel(row.key, agent.id);
            if (candidate) {
              chosen = candidate;
              break;
            }
          }
        }
        // 3. Fallback to an existing configured provider in API Integrations if none assigned
        if (!chosen && !activeProvidersMap.has(agent.provider)) {
          chosen = activeProvidersMap.values().next().value ?? null;
        }

        if (chosen && (agent.provider !== chosen.provider || agent.model !== chosen.model)) {
          updatedAgents += 1;
          return {
            ...agent,
            provider: chosen.provider,
            model: chosen.model,
            lastActive: 'Just now',
          };
        }
        return agent;
      });

      // Keep Model Routing synced to actual providers present in API Integrations
      const ROUTE_SYNC_BY_ID: Record<string, { primaryProvider: AgentRecord['provider']; primaryModel: string; fallbackModel: string }> = {
        'rt-1': { primaryProvider: 'Google', primaryModel: 'Gemini 2.5 Pro', fallbackModel: 'llama-3.3-70b-versatile' },
        'rt-2': { primaryProvider: 'Groq', primaryModel: 'llama-3.3-70b-versatile', fallbackModel: 'meta/llama-3.3-70b-instruct' },
        'rt-3': { primaryProvider: 'Google', primaryModel: 'Gemini 2.5 Flash', fallbackModel: 'Auto Free Tier' },
        'rt-4': { primaryProvider: 'NVIDIA NIM', primaryModel: 'meta/llama-3.3-70b-instruct', fallbackModel: 'command-a-03-2025' },
        'rt-5': { primaryProvider: 'Agnes', primaryModel: 'Agnes Chat', fallbackModel: 'command-a-03-2025' },
      };

      let updatedRoutes = 0;
      state.routes = state.routes.map((route) => {
        const target = ROUTE_SYNC_BY_ID[route.id];
        if (!target || !activeProvidersMap.has(target.primaryProvider)) return route;
        if (
          route.primaryProvider !== target.primaryProvider ||
          route.primaryModel !== target.primaryModel ||
          route.fallbackModel !== target.fallbackModel
        ) {
          updatedRoutes += 1;
          return {
            ...route,
            primaryProvider: target.primaryProvider,
            primaryModel: target.primaryModel,
            fallbackModel: target.fallbackModel,
          };
        }
        return route;
      });

      return { updatedAgents, updatedRoutes, updatedRows };
    }

    return { updatedAgents: 0, updatedRoutes: 0, updatedRows };
  };

  app.post('/api/agents/sync-with-integrations', (req: Request, res: Response) => {
    const body = (req.body ?? {}) as { overwriteAssignments?: unknown };
    const result = syncAgentRegistryWithApiIntegrations(Boolean(body.overwriteAssignments));
    logActivity(
      'Agent Registry synced with API Integrations',
      `${result.updatedAgents} agent(s), ${result.updatedRoutes} route(s), ${result.updatedRows} key mapping(s) updated`,
      'route'
    );
    persistState();
    res.json({
      ...result,
      agents: state.agents,
      routes: state.routes,
      envRows: state.envRows,
    });
  });

  app.post('/api/api-integrations/env-rows/auto-assign-agents', (req: Request, res: Response) => {
    const body = (req.body ?? {}) as { overwrite?: unknown };
    const result = syncAgentRegistryWithApiIntegrations(Boolean(body.overwrite));
    persistState();
    res.json({
      rows: state.envRows,
      updatedCount: result.updatedRows,
      updatedAgents: result.updatedAgents,
      updatedRoutes: result.updatedRoutes,
    });
  });

  app.patch('/api/api-integrations/env-rows/:no/agents', (req: Request, res: Response) => {
    const no = Number(req.params.no);
    if (!Number.isInteger(no) || no < 1 || no > 1000) {
      res.status(400).json({ error: 'Invalid row number.' });
      return;
    }
    const idx = state.envRows.findIndex((r) => r.no === no);
    if (idx === -1) {
      res.status(404).json({ error: 'API integration row not found.' });
      return;
    }
    const body = (req.body ?? {}) as { assignedAgentIds?: unknown };
    if (!Array.isArray(body.assignedAgentIds)) {
      res.status(400).json({ error: 'assignedAgentIds must be an array of agent IDs.' });
      return;
    }
    const validAgentIds = new Set(state.agents.map((a) => a.id));
    const uniqueIds = Array.from(
      new Set(
        body.assignedAgentIds.filter(
          (id): id is string => typeof id === 'string' && validAgentIds.has(id)
        )
      )
    );
    state.envRows[idx] = {
      ...state.envRows[idx],
      assignedAgentIds: uniqueIds,
      updatedAt: new Date().toISOString(),
    };
    syncAgentRegistryWithApiIntegrations(false);
    persistState();
    res.json({ row: state.envRows[idx], rows: state.envRows, agents: state.agents });
  });

  app.post('/api/api-integrations/env-rows/:no/connect', async (req: Request, res: Response) => {
    const no = Number(req.params.no);
    if (!Number.isInteger(no) || no < 1 || no > 1000) {
      res.status(400).json({ error: 'Invalid row number.' });
      return;
    }
    const idx = state.envRows.findIndex((r) => r.no === no);
    if (idx === -1) {
      res.status(404).json({ error: 'API integration row not found.' });
      return;
    }
    const row = state.envRows[idx];
    const upperKey = row.key.trim().toUpperCase();
    const baseKey = upperKey.replace(/\d+$/, '');
    const secretVal = (
      runtimeEnvRowValues.get(no) ||
      process.env[upperKey] ||
      (baseKey && baseKey !== upperKey ? process.env[baseKey] : '') ||
      ''
    ).trim();

    if (!secretVal) {
      state.envRows[idx] = { ...row, connected: false, updatedAt: new Date().toISOString() };
      persistState();
      res.json({
        connected: false,
        row: state.envRows[idx],
        rows: state.envRows,
        error: row.hasValue
          ? `Re-sync or re-enter ${row.key} so it can be verified.`
          : `${row.key} has no value configured yet.`,
      });
      return;
    }

    let connected = false;
    let errorMsg = '';

    const probe = async (url: string, headers: Record<string, string>) => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5000);
      try {
        const probeRes = await fetch(url, { method: 'GET', headers, signal: controller.signal });
        if (probeRes.ok) return true;
        errorMsg = `${row.key} could not connect (HTTP ${probeRes.status}).`;
        return false;
      } catch {
        errorMsg = `Could not reach provider endpoint for ${row.key}.`;
        return false;
      } finally {
        clearTimeout(timer);
      }
    };

    if (upperKey.startsWith('GEMINI_')) {
      connected = await probe('https://generativelanguage.googleapis.com/v1beta/models', {
        'x-goog-api-key': secretVal,
      });
    } else if (upperKey.startsWith('OPENAI_')) {
      connected = await probe('https://api.openai.com/v1/models', {
        Authorization: `Bearer ${secretVal}`,
      });
    } else if (upperKey.startsWith('ANTHROPIC_')) {
      connected = await probe('https://api.anthropic.com/v1/models', {
        'x-api-key': secretVal,
        'anthropic-version': '2023-06-01',
      });
    } else if (upperKey.startsWith('GROQ_')) {
      connected = await probe('https://api.groq.com/openai/v1/models', {
        Authorization: `Bearer ${secretVal}`,
      });
    } else if (upperKey.startsWith('MISTRAL_')) {
      connected = await probe('https://api.mistral.ai/v1/models', {
        Authorization: `Bearer ${secretVal}`,
      });
    } else if (upperKey.startsWith('OPENROUTER_')) {
      connected = await probe('https://openrouter.ai/api/v1/models', {
        Authorization: `Bearer ${secretVal}`,
      });
    } else if (upperKey.startsWith('COHERE_')) {
      connected = await probe('https://api.cohere.com/v1/models', {
        Authorization: `Bearer ${secretVal}`,
      });
    } else if (upperKey.startsWith('DEEPSEEK_')) {
      connected = await probe('https://api.deepseek.com/v1/models', {
        Authorization: `Bearer ${secretVal}`,
      });
    } else if (upperKey.startsWith('TOGETHER_')) {
      connected = await probe('https://api.together.xyz/v1/models', {
        Authorization: `Bearer ${secretVal}`,
      });
    } else if (upperKey.startsWith('NVIDIA_') || upperKey.startsWith('NVDIA_')) {
      connected = await probe('https://integrate.api.nvidia.com/v1/models', {
        Authorization: `Bearer ${secretVal}`,
      });
    } else if (upperKey.startsWith('HUGGINGFACE_') || upperKey === 'HF_TOKEN') {
      connected = await probe('https://huggingface.co/api/whoami-v2', {
        Authorization: `Bearer ${secretVal}`,
      });
    } else if (upperKey.startsWith('GITHUB_')) {
      connected = await probe('https://api.github.com/user', {
        Authorization: `Bearer ${secretVal}`,
        Accept: 'application/vnd.github+json',
        'User-Agent': 'ElFabriX-OpenClaw/1.0',
      });
    } else if (upperKey.startsWith('HOSTINGER_')) {
      connected = await probe('https://developers.hostinger.com/api/hosting/v1/websites', {
        Authorization: `Bearer ${secretVal}`,
      });
    } else if (upperKey.startsWith('RESEND_')) {
      connected = await probe('https://api.resend.com/domains', {
        Authorization: `Bearer ${secretVal}`,
      });
    } else if (upperKey.replace(/[^A-Z0-9]/g, '').startsWith('TELEGRAMBOTTOKEN')) {
      connected = await probe(`https://api.telegram.org/bot${encodeURIComponent(secretVal)}/getMe`, {});
    } else if (upperKey.startsWith('SUPABASE_')) {
      const sbUrl = getSupabaseUrl();
      if (sbUrl) {
        connected = await probe(`${sbUrl}/rest/v1/`, { apikey: secretVal });
      } else {
        errorMsg = 'SUPABASE_URL is not configured.';
      }
    } else {
      connected = secretVal.length > 0;
    }

    state.envRows[idx] = {
      ...row,
      connected,
      updatedAt: new Date().toISOString(),
    };
    persistState();
    res.json({
      connected,
      row: state.envRows[idx],
      rows: state.envRows,
      ...(errorMsg ? { error: errorMsg } : {}),
    });
  });

  app.delete('/api/api-integrations/env-rows/:no', async (req: Request, res: Response) => {
    const no = Number(req.params.no);
    if (!Number.isInteger(no) || no < 1 || no > 1000) {
      res.status(400).json({ error: 'Invalid row number.' });
      return;
    }
    runtimeEnvRowValues.delete(no);
    state.envRows = state.envRows.filter((r) => r.no !== no);
    persistState();

    const rawSupabaseUrl = getSupabaseUrl();
    const supabaseKey = getSupabaseSecretKey();
    if (rawSupabaseUrl && supabaseKey) {
      const safeBaseUrl = await validatePublicHttpsUrl(rawSupabaseUrl);
      if (safeBaseUrl) {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 6000);
        try {
          await fetch(
            `${safeBaseUrl.origin}/rest/v1/${encodeURIComponent('LLM')}?id=eq.${encodeURIComponent(String(no))}`,
            {
              method: 'DELETE',
              headers: {
                apikey: supabaseKey,
                Authorization: `Bearer ${supabaseKey}`,
              },
              signal: controller.signal,
              redirect: 'manual',
            }
          );
        } catch {
          // ignore transient Supabase delete failures
        } finally {
          clearTimeout(timer);
        }
      }
    }

    res.json({ ok: true, rows: state.envRows });
  });

  app.get('/api/api-integrations', (_req: Request, res: Response) => {
    res.json({
      integrations: state.apiIntegrations.map(hydrateIntegration),
    });
  });

  app.post('/api/api-integrations', async (req: Request, res: Response) => {
    const body = req.body as {
      name?: unknown;
      category?: unknown;
      endpointUrl?: unknown;
      envVarName?: unknown;
      authScheme?: unknown;
      assignedAgentIds?: unknown;
      autoCheck?: unknown;
    };

    const name = typeof body.name === 'string' ? body.name.trim().slice(0, 80) : '';
    const category =
      typeof body.category === 'string' && body.category.trim()
        ? body.category.trim().slice(0, 40)
        : 'Custom API';
    const endpointUrl = typeof body.endpointUrl === 'string' ? body.endpointUrl.trim() : '';
    let rawEnvVar =
      typeof body.envVarName === 'string' && body.envVarName.trim().toUpperCase() !== 'NONE'
        ? body.envVarName.trim().toUpperCase()
        : '';
    // Tolerate pasted CLI commands or notes: recover a valid secret variable
    // token (e.g. "claude mcp add firecrawl --env FIRECRAWL_API_KEY=FC-... "
    // → FIRECRAWL_API_KEY) instead of failing validation outright.
    if (rawEnvVar && !isValidSecretEnvVarName(rawEnvVar)) {
      const candidates = rawEnvVar.match(/[A-Z][A-Z0-9_]{1,63}(?:_KEY|_TOKEN|_SECRET|_PAT|_APIKEY)/g);
      if (candidates && candidates.length > 0) {
        rawEnvVar = candidates.reduce((a, b) => (b.length > a.length ? b : a));
      }
    }
    const bodyAuthScheme: ApiIntegrationAuthScheme | undefined =
      typeof body.authScheme === 'string' &&
      VALID_AUTH_SCHEMES.has(body.authScheme as ApiIntegrationAuthScheme)
        ? (body.authScheme as ApiIntegrationAuthScheme)
        : undefined;
    const matchedTemplate = matchKnownApiTemplate(name, rawEnvVar);
    const resolvedCategory =
      category !== 'Custom API' ? category : matchedTemplate?.category || 'Custom API';
    const resolvedAuthScheme: ApiIntegrationAuthScheme =
      bodyAuthScheme && bodyAuthScheme !== 'none'
        ? bodyAuthScheme
        : matchedTemplate?.authScheme || (rawEnvVar ? 'bearer' : 'none');
    const envVarName =
      resolvedAuthScheme === 'none'
        ? 'NONE'
        : rawEnvVar || matchedTemplate?.envVarName || 'NONE';

    if (!name) {
      res.status(400).json({ error: 'API name is required.' });
      return;
    }
    if (!isValidSecretEnvVarName(envVarName)) {
      res.status(400).json({
        error:
          'Secret variable name must be UPPER_SNAKE_CASE ending in _KEY, _TOKEN, _SECRET, _PAT, or _APIKEY (e.g. OPENAI_API_KEY).',
      });
      return;
    }
    let resolvedEndpointUrl = '';
    const candidateEndpointUrl = endpointUrl || matchedTemplate?.endpointUrl || '';
    if (candidateEndpointUrl) {
      const safeUrl = await validatePublicHttpsUrl(candidateEndpointUrl);
      if (!safeUrl) {
        res.status(400).json({
          error: 'Provide a valid public HTTPS endpoint URL (no localhost or private IPs).',
        });
        return;
      }
      resolvedEndpointUrl = safeUrl.toString();
    }

    const assignedAgentIds = Array.isArray(body.assignedAgentIds)
      ? body.assignedAgentIds
          .filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
          .slice(0, 20)
      : [];

    const draft: ApiIntegrationRecord = {
      id: `api-${Date.now()}`,
      name,
      category: resolvedCategory,
      endpointUrl: resolvedEndpointUrl,
      envVarName,
      authScheme: resolvedAuthScheme,
      assignedAgentIds,
      autoCheck: Boolean(resolvedEndpointUrl),
      lastStatus: 'unchecked',
    };

    const hydratedDraft = hydrateIntegration(draft);
    const saved: ApiIntegrationRecord = resolvedEndpointUrl
      ? await runIntegrationHealthCheck(draft)
      : {
          ...hydratedDraft,
          lastStatus:
            resolvedAuthScheme !== 'none' && envVarName !== 'NONE' && !hydratedDraft.secretConfigured
              ? 'missing-secret'
              : 'unchecked',
          lastMessage:
            resolvedAuthScheme !== 'none' && envVarName !== 'NONE' && !hydratedDraft.secretConfigured
              ? `Saved to database · Add ${envVarName} in Settings → Secrets`
              : 'Saved to database',
        };

    const remoteStorage = await syncIntegrationToRemoteStorage(saved);
    const persistedRecord: ApiIntegrationRecord = {
      ...saved,
      remoteStorage,
    };

    state.apiIntegrations.unshift(persistedRecord);
    logActivity(
      'API integration saved',
      `${persistedRecord.name} (${persistedRecord.envVarName}) · ${
        remoteStorage.synced ? `synced to ${remoteStorage.target}` : `local DB (${remoteStorage.target} pending)`
      }`,
      'route'
    );
    persistState();
    res.status(201).json(persistedRecord);
  });

  app.post('/api/api-integrations/resolve-url', async (req: Request, res: Response) => {
    const body = req.body as { name?: unknown };
    const apiName = typeof body?.name === 'string' ? body.name.trim().slice(0, 80) : '';
    if (apiName.length < 2) {
      res.status(400).json({ error: 'Enter a valid Name of API (at least 2 characters).' });
      return;
    }

    // Fast path: well-known providers resolve instantly, without a slow web
    // search (which can outlive edge proxy timeouts and surface as 502s).
    const knownTemplate = matchKnownApiTemplate(apiName, '');
    if (knownTemplate) {
      const safeKnownUrl = await validatePublicHttpsUrl(knownTemplate.endpointUrl);
      if (safeKnownUrl) {
        res.json({ url: safeKnownUrl.toString(), envVarName: knownTemplate.envVarName, sources: [] });
        return;
      }
    }

    const apiKey = await ensureGeminiApiKey();
    if (!apiKey) {
      res.status(503).json({
        error: GEMINI_MISSING_ERROR,
      });
      return;
    }

    const prompt = [
      `Search the live web for the official public HTTPS API base URL or health-check endpoint URL for "${apiName}".`,
      'Prefer a real REST API endpoint URL (for example https://api.stripe.com/v1/balance or https://api.openai.com/v1/models) rather than a marketing homepage.',
      'Reply with ONLY a valid JSON object (no markdown commentary) with these keys:',
      '- url (string, official public HTTPS API URL)',
      '- envVarName (optional string, standard UPPER_SNAKE_CASE environment variable name ending in _KEY, _TOKEN, _SECRET, _PAT, or _APIKEY, or empty string if none)',
    ].join('\n');

    try {
      const ai = getGeminiClient(apiKey);
      // Hard 20 s cap: without it a slow web-search call outlives the edge
      // proxy timeout and surfaces to the UI as an opaque network error.
      let lookupTimer: ReturnType<typeof setTimeout> | undefined;
      const interaction = await Promise.race([
        ai.interactions.create({
          model: 'gemini-helium',
          input: prompt,
          tools: [{ type: 'google_search' }],
          store: false,
        }),
        new Promise<never>((_, reject) => {
          // 15 s: comfortably inside the ~20 s edge-proxy cutoff so the
          // client receives our JSON error instead of an opaque gateway 502.
          lookupTimer = setTimeout(
            () => reject(new Error('web lookup timed out after 15 s — enter the URL manually or try again')),
            15000
          );
        }),
      ]).finally(() => clearTimeout(lookupTimer));

      const rawText = (interaction.output_text ?? '').trim();
      const sourcesMap = new Map<string, { title: string; url: string }>();
      for (const step of interaction.steps ?? []) {
        if (step.type === 'model_output') {
          for (const block of step.content ?? []) {
            if (block.type === 'text') {
              for (const ann of block.annotations ?? []) {
                if (ann.type === 'url_citation' && ann.url) {
                  try {
                    const parsedCitation = new URL(ann.url);
                    if (parsedCitation.protocol === 'https:') {
                      const href = parsedCitation.toString();
                      if (!sourcesMap.has(href)) {
                        sourcesMap.set(href, {
                          title:
                            typeof ann.title === 'string' && ann.title.trim()
                              ? ann.title.trim().slice(0, 90)
                              : parsedCitation.hostname,
                          url: href,
                        });
                      }
                    }
                  } catch {
                    // Ignore malformed citation URLs
                  }
                }
              }
            }
          }
        }
      }

      let candidateUrl = '';
      let suggestedEnvVar = '';

      const cleaned = rawText
        .replace(/^```(?:json)?\s*/i, '')
        .replace(/\s*```$/i, '')
        .trim();
      const jsonMatch = cleaned.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        try {
          const parsed = JSON.parse(jsonMatch[0]) as {
            url?: unknown;
            envVarName?: unknown;
          };
          if (typeof parsed.url === 'string') {
            candidateUrl = parsed.url.trim();
          }
          if (typeof parsed.envVarName === 'string') {
            const upper = parsed.envVarName.trim().toUpperCase();
            if (upper && upper !== 'NONE' && isValidSecretEnvVarName(upper)) {
              suggestedEnvVar = upper;
            }
          }
        } catch {
          // Fall back to regex extraction below
        }
      }

      if (!candidateUrl) {
        const urlMatch = rawText.match(/https:\/\/[^\s"'`<>)\]]+/i);
        if (urlMatch) {
          candidateUrl = urlMatch[0].replace(/[.,;]+$/, '');
        }
      }

      if (!candidateUrl) {
        res.status(502).json({
          error: `Could not find an official HTTPS API URL for "${apiName}" on the web.`,
        });
        return;
      }

      const safeUrl = await validatePublicHttpsUrl(candidateUrl);
      if (!safeUrl) {
        res.status(502).json({
          error: `Web search did not return a valid public HTTPS endpoint URL for "${apiName}".`,
        });
        return;
      }

      res.json({
        url: safeUrl.toString(),
        envVarName: suggestedEnvVar || undefined,
        sources: Array.from(sourcesMap.values()).slice(0, 6),
      });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Web search lookup failed.';
      // 200 + empty url: edge proxies rewrite 5xx bodies with their own error
      // page, which the UI cannot parse. The panel displays `error` whenever
      // `url` is empty, so this always reaches the user intact.
      res.status(200).json({
        url: '',
        error: `Could not auto-generate URL from the web: ${message}`,
      });
    }
  });

  app.patch('/api/api-integrations/:id', async (req: Request, res: Response) => {
    const idx = state.apiIntegrations.findIndex((i) => i.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'API integration not found' });
      return;
    }
    const existing = state.apiIntegrations[idx];
    const body = req.body as Partial<ApiIntegrationRecord>;

    let nextEndpointUrl = existing.endpointUrl;
    let shouldRecheck = false;
    if (typeof body.endpointUrl === 'string') {
      const trimmedUrl = body.endpointUrl.trim();
      if (!trimmedUrl) {
        nextEndpointUrl = '';
        shouldRecheck = true;
      } else {
        const safeUrl = await validatePublicHttpsUrl(trimmedUrl);
        if (!safeUrl) {
          res.status(400).json({
            error: 'Provide a valid public HTTPS endpoint URL (no localhost or private IPs).',
          });
          return;
        }
        nextEndpointUrl = safeUrl.toString();
        shouldRecheck = nextEndpointUrl !== existing.endpointUrl;
      }
    }

    let nextAuthScheme = existing.authScheme;
    if (typeof body.authScheme === 'string' && VALID_AUTH_SCHEMES.has(body.authScheme as ApiIntegrationAuthScheme)) {
      nextAuthScheme = body.authScheme as ApiIntegrationAuthScheme;
      if (nextAuthScheme !== existing.authScheme) shouldRecheck = true;
    }

    let nextEnvVarName = existing.envVarName;
    if (typeof body.envVarName === 'string') {
      const normalizedEnv = body.envVarName.trim().toUpperCase() || 'NONE';
      if (nextAuthScheme === 'none') {
        nextEnvVarName = 'NONE';
      } else if (!isValidSecretEnvVarName(normalizedEnv)) {
        res.status(400).json({
          error:
            'Secret variable name must be UPPER_SNAKE_CASE ending in _KEY, _TOKEN, _SECRET, _PAT, or _APIKEY.',
        });
        return;
      } else {
        nextEnvVarName = normalizedEnv;
      }
      if (nextEnvVarName !== existing.envVarName) shouldRecheck = true;
    } else if (nextAuthScheme === 'none') {
      nextEnvVarName = 'NONE';
    }

    const next: ApiIntegrationRecord = {
      ...existing,
      ...(typeof body.autoCheck === 'boolean' ? { autoCheck: body.autoCheck } : {}),
      ...(Array.isArray(body.assignedAgentIds)
        ? {
            assignedAgentIds: body.assignedAgentIds
              .filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
              .slice(0, 20),
          }
        : {}),
      ...(typeof body.name === 'string' && body.name.trim()
        ? { name: body.name.trim().slice(0, 80) }
        : {}),
      ...(typeof body.category === 'string' && body.category.trim()
        ? { category: body.category.trim().slice(0, 40) }
        : {}),
      endpointUrl: nextEndpointUrl,
      authScheme: nextAuthScheme,
      envVarName: nextEnvVarName,
    };

    const checkedNext: ApiIntegrationRecord =
      shouldRecheck && next.endpointUrl
        ? await runIntegrationHealthCheck(next)
        : shouldRecheck
        ? {
            ...hydrateIntegration(next),
            lastStatus:
              next.authScheme !== 'none' && next.envVarName !== 'NONE' && !hydrateIntegration(next).secretConfigured
                ? 'missing-secret'
                : 'unchecked',
            lastMessage: next.endpointUrl ? existing.lastMessage : 'Saved to database',
          }
        : next;

    const remoteStorage = await syncIntegrationToRemoteStorage(checkedNext);
    const syncedNext: ApiIntegrationRecord = {
      ...checkedNext,
      remoteStorage,
    };
    state.apiIntegrations[idx] = syncedNext;
    logActivity('API integration updated', `${syncedNext.name} (${syncedNext.envVarName})`, 'route');
    persistState();
    res.json(hydrateIntegration(syncedNext));
  });

  app.delete('/api/api-integrations/:id', async (req: Request, res: Response) => {
    const idx = state.apiIntegrations.findIndex((i) => i.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'API integration not found' });
      return;
    }
    const [removed] = state.apiIntegrations.splice(idx, 1);
    logActivity('API integration removed', removed.name, 'alert');
    persistState();
    await deleteIntegrationFromSupabase(removed.id);
    res.json({ ok: true, id: removed.id });
  });

  app.post('/api/api-integrations/check-all', async (_req: Request, res: Response) => {
    const results = await Promise.all(
      state.apiIntegrations.map(async (item) => {
        const checked = await runIntegrationHealthCheck(item);
        return {
          ...checked,
          ...(item.remoteStorage ? { remoteStorage: item.remoteStorage } : {}),
        };
      })
    );
    state.apiIntegrations = results;
    persistState();
    res.json({ integrations: results.map(hydrateIntegration) });
  });

  app.post('/api/api-integrations/:id/check', async (req: Request, res: Response) => {
    const idx = state.apiIntegrations.findIndex((i) => i.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'API integration not found' });
      return;
    }
    const checked = await runIntegrationHealthCheck(state.apiIntegrations[idx]);
    state.apiIntegrations[idx] = {
      ...checked,
      remoteStorage: state.apiIntegrations[idx].remoteStorage,
    };
    persistState();
    res.json(state.apiIntegrations[idx]);
  });

  app.post('/api/api-integrations/:id/sync', async (req: Request, res: Response) => {
    const idx = state.apiIntegrations.findIndex((i) => i.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'API integration not found' });
      return;
    }
    const existing = hydrateIntegration(state.apiIntegrations[idx]);
    const remoteStorage = await syncIntegrationToRemoteStorage(existing);
    const updated: ApiIntegrationRecord = {
      ...existing,
      remoteStorage,
    };
    state.apiIntegrations[idx] = updated;
    persistState();
    res.json(updated);
  });

  // Free LLM API Discovery Agent (Google Search grounding + SSRF-safe live page scraping + workspace auto-registration)
  const decodeBasicEntities = (input: string): string =>
    input
      .replace(/&amp;/gi, '&')
      .replace(/&quot;/gi, '"')
      .replace(/&#39;|&apos;/gi, "'")
      .replace(/&lt;/gi, '<')
      .replace(/&gt;/gi, '>')
      .replace(/&nbsp;/gi, ' ')
      .replace(/\s+/g, ' ')
      .trim();

  const normalizeHttpsUrlString = (raw: unknown): string => {
    if (typeof raw !== 'string') return '';
    const trimmed = raw.trim();
    if (!trimmed) return '';
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol !== 'https:' || parsed.username || parsed.password) return '';
      return parsed.toString();
    } catch {
      return '';
    }
  };

  const scrapePublicPageMetadata = async (
    rawUrl: string
  ): Promise<{
    reachable: boolean;
    httpStatus?: number;
    title?: string;
    description?: string;
  }> => {
    const safeUrl = await validatePublicHttpsUrl(rawUrl);
    if (!safeUrl) return { reachable: false };

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6000);
    try {
      const response = await fetch(safeUrl.toString(), {
        method: 'GET',
        headers: {
          Accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.1',
          'User-Agent': 'ElFabriX-FreeLlmAgent/1.0',
        },
        redirect: 'manual',
        signal: controller.signal,
      });
      clearTimeout(timer);

      const status = response.status;
      // Treat 2xx and 3xx redirects on public docs pages as reachable without following unvalidated redirects
      if (status >= 400) {
        return { reachable: false, httpStatus: status };
      }

      const contentType = response.headers.get('content-type') || '';
      if (!contentType.toLowerCase().includes('text/html') || status >= 300) {
        return { reachable: true, httpStatus: status };
      }

      // Read up to 180KB to avoid unbounded memory usage
      const reader = response.body?.getReader();
      let html = '';
      if (reader) {
        const decoder = new TextDecoder('utf-8');
        let bytesRead = 0;
        const maxBytes = 180_000;
        while (bytesRead < maxBytes) {
          const { value, done } = await reader.read();
          if (done) break;
          bytesRead += value.byteLength;
          html += decoder.decode(value, { stream: true });
        }
        reader.cancel().catch(() => undefined);
      }

      const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
      const descMatch =
        html.match(/<meta[^>]*name=["']description["'][^>]*content=["']([\s\S]*?)["'][^>]*>/i) ||
        html.match(/<meta[^>]*content=["']([\s\S]*?)["'][^>]*name=["']description["'][^>]*>/i) ||
        html.match(/<meta[^>]*property=["']og:description["'][^>]*content=["']([\s\S]*?)["'][^>]*>/i);

      const title = titleMatch ? decodeBasicEntities(titleMatch[1]).slice(0, 140) : undefined;
      const description = descMatch ? decodeBasicEntities(descMatch[1]).slice(0, 260) : undefined;

      return {
        reachable: true,
        httpStatus: status,
        title: title || undefined,
        description: description || undefined,
      };
    } catch {
      clearTimeout(timer);
      return { reachable: false };
    }
  };

  const normalizeEndpointForDedup = (urlStr: string): string => {
    try {
      const u = new URL(urlStr);
      return `${u.hostname.toLowerCase()}${u.pathname.replace(/\/+$/, '').toLowerCase()}`;
    } catch {
      return urlStr.trim().toLowerCase();
    }
  };

  const findMatchingIntegration = (
    discovery: FreeLlmDiscoveryRecord
  ): ApiIntegrationRecord | undefined => {
    const targetEndpoint = normalizeEndpointForDedup(discovery.endpointUrl);
    return state.apiIntegrations.find((item) => {
      if (discovery.envVarName && discovery.envVarName !== 'NONE' && item.envVarName === discovery.envVarName) {
        return true;
      }
      return normalizeEndpointForDedup(item.endpointUrl) === targetEndpoint;
    });
  };

  const hydrateDiscovery = (d: FreeLlmDiscoveryRecord): FreeLlmDiscoveryRecord => {
    const existing = findMatchingIntegration(d);
    return {
      ...d,
      registeredIntegrationId: existing?.id,
      registrationStatus: existing ? 'registered' : 'pending',
    };
  };

  const normalizeSecretEnvName = (raw: unknown, providerName: string, authScheme: ApiIntegrationAuthScheme): string => {
    if (authScheme === 'none') return 'NONE';
    if (typeof raw === 'string') {
      const cleaned = raw
        .trim()
        .toUpperCase()
        .replace(/[^A-Z0-9_]/g, '_')
        .replace(/_+/g, '_')
        .replace(/^_+|_+$/g, '');
      if (isValidSecretEnvVarName(cleaned)) return cleaned;
      if (cleaned && /^[A-Z][A-Z0-9_]{1,40}$/.test(cleaned)) {
        const suffixed = `${cleaned}_API_KEY`;
        if (isValidSecretEnvVarName(suffixed)) return suffixed;
      }
    }
    const slug = providerName
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 24);
    const fallback = `${slug || 'LLM'}_API_KEY`;
    return isValidSecretEnvVarName(fallback) ? fallback : 'CUSTOM_LLM_API_KEY';
  };

  const registerDiscoveryToIntegrations = async (
    discovery: FreeLlmDiscoveryRecord,
    agentIds?: string[]
  ): Promise<{ integration: ApiIntegrationRecord | null; alreadyExisted: boolean; error?: string }> => {
    const existing = findMatchingIntegration(discovery);
    if (existing) {
      return { integration: hydrateIntegration(existing), alreadyExisted: true };
    }

    const safeUrl = await validatePublicHttpsUrl(discovery.endpointUrl);
    if (!safeUrl) {
      return {
        integration: null,
        alreadyExisted: false,
        error: `Endpoint for ${discovery.name} is not a valid public HTTPS URL.`,
      };
    }

    const envVarName = normalizeSecretEnvName(
      discovery.envVarName,
      discovery.provider,
      discovery.authScheme
    );

    const assignedAgentIds =
      Array.isArray(agentIds) && agentIds.length > 0
        ? agentIds.filter((id): id is string => typeof id === 'string' && id.trim().length > 0).slice(0, 20)
        : state.agents.slice(0, 2).map((a) => a.id);

    const draft: ApiIntegrationRecord = {
      id: `api-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: `${discovery.name}`.slice(0, 80),
      category: 'Free LLM',
      endpointUrl: safeUrl.toString(),
      envVarName,
      authScheme: discovery.authScheme,
      assignedAgentIds,
      autoCheck: true,
      lastStatus: 'unchecked',
    };

    const checked = await runIntegrationHealthCheck(draft);
    state.apiIntegrations.unshift(checked);
    logActivity(
      'Free LLM API auto-registered',
      `${checked.name} (${checked.envVarName})`,
      'route'
    );
    return { integration: checked, alreadyExisted: false };
  };

  const extractJsonArray = (raw: string): unknown[] | null => {
    const trimmed = raw.trim();
    const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
    const candidate = fenceMatch ? fenceMatch[1].trim() : trimmed;
    try {
      const parsed = JSON.parse(candidate);
      if (Array.isArray(parsed)) return parsed;
      if (parsed && typeof parsed === 'object') {
        const record = parsed as Record<string, unknown>;
        if (Array.isArray(record.providers)) return record.providers;
        if (Array.isArray(record.apis)) return record.apis;
        if (Array.isArray(record.results)) return record.results;
        if (Array.isArray(record.discoveries)) return record.discoveries;
      }
      return null;
    } catch {
      const start = candidate.indexOf('[');
      const end = candidate.lastIndexOf(']');
      if (start !== -1 && end > start) {
        try {
          const parsed = JSON.parse(candidate.slice(start, end + 1));
          return Array.isArray(parsed) ? parsed : null;
        } catch {
          return null;
        }
      }
      return null;
    }
  };

  const getHarvesterAgentMeta = () => {
    const found = state.agents.find((a) => a.id === 'ag-harvester');
    if (found) {
      return { id: found.id, name: found.name, codename: found.codename, role: found.role };
    }
    return { id: 'ag-harvester', name: 'The Reaper', codename: 'claw-api-01', role: 'Research' };
  };

  const resolveEnvRowSecret = (row: ServerState['envRows'][number]): string => {
    const upperKey = row.key.trim().toUpperCase();
    const baseKey = upperKey.replace(/\d+$/, '');
    return (
      runtimeEnvRowValues.get(row.no) ||
      process.env[upperKey] ||
      (baseKey && baseKey !== upperKey ? process.env[baseKey] : '') ||
      ''
    ).trim();
  };

  interface ResolvedLlmCandidate {
    provider: 'gemini' | 'groq' | 'nvidia' | 'cohere' | 'openai' | 'openrouter' | 'mistral';
    providerLabel: string;
    model: string;
    keyName: string;
    apiKey: string;
    source: 'api-integrations' | 'server-env';
  }

  const resolveLlmCandidatesFromApiIntegrations = (): ResolvedLlmCandidate[] => {
    const candidates: ResolvedLlmCandidate[] = [];
    const seen = new Set<string>();
    // Prefer connected keys first, then configured API Integration rows
    const orderedRows = [...state.envRows]
      .filter((r) => r.key.trim().length > 0)
      .sort((a, b) => Number(Boolean(b.connected)) - Number(Boolean(a.connected)) || a.no - b.no);

    const pushCandidate = (
      provider: ResolvedLlmCandidate['provider'],
      providerLabel: string,
      model: string,
      keyName: string,
      apiKey: string,
      source: ResolvedLlmCandidate['source']
    ) => {
      const cleaned = apiKey.trim();
      if (!cleaned || cleaned.startsWith('PENDING_KEY')) return;
      const dedup = `${provider}:${keyName}`;
      if (seen.has(dedup)) return;
      seen.add(dedup);
      candidates.push({ provider, providerLabel, model, keyName, apiKey: cleaned, source });
    };

    for (const row of orderedRows) {
      const upper = row.key.trim().toUpperCase();
      const secret = resolveEnvRowSecret(row);
      if (!secret) continue;
      if (upper.startsWith('GEMINI_API_KEY')) {
        pushCandidate('gemini', 'Google Gemini', 'gemini-helium', upper, secret, 'api-integrations');
      } else if (upper.startsWith('GROQ_API_KEY')) {
        pushCandidate('groq', 'Groq', 'llama-3.3-70b-versatile', upper, secret, 'api-integrations');
      } else if (upper.startsWith('NVDIA_NIM_API_KEY') || upper.startsWith('NVIDIA_NIM_API_KEY') || upper.startsWith('NVIDIA_API_KEY')) {
        pushCandidate('nvidia', 'NVIDIA NIM', 'meta/llama-3.3-70b-instruct', upper, secret, 'api-integrations');
      } else if (upper.startsWith('COHERE_API_KEY')) {
        pushCandidate('cohere', 'Cohere', 'command-a-03-2025', upper, secret, 'api-integrations');
      } else if (upper.startsWith('OPENROUTER_API_KEY')) {
        pushCandidate('openrouter', 'OpenRouter', 'meta-llama/llama-3.3-70b-instruct:free', upper, secret, 'api-integrations');
      } else if (upper.startsWith('MISTRAL_API_KEY')) {
        pushCandidate('mistral', 'Mistral', 'mistral-small-latest', upper, secret, 'api-integrations');
      } else if (upper.startsWith('OPENAI_API_KEY')) {
        pushCandidate('openai', 'OpenAI', 'gpt-4o-mini', upper, secret, 'api-integrations');
      }
    }

    // Fallback to server environment variables if not already matched
    if (process.env.GEMINI_API_KEY?.trim()) {
      pushCandidate('gemini', 'Google Gemini', 'gemini-helium', 'GEMINI_API_KEY', process.env.GEMINI_API_KEY, 'server-env');
    }
    if (process.env.GROQ_API_KEY?.trim()) {
      pushCandidate('groq', 'Groq', 'llama-3.3-70b-versatile', 'GROQ_API_KEY', process.env.GROQ_API_KEY, 'server-env');
    }
    if (process.env.OPENROUTER_API_KEY?.trim()) {
      pushCandidate('openrouter', 'OpenRouter', 'meta-llama/llama-3.3-70b-instruct:free', 'OPENROUTER_API_KEY', process.env.OPENROUTER_API_KEY, 'server-env');
    }
    if (process.env.OPENAI_API_KEY?.trim()) {
      pushCandidate('openai', 'OpenAI', 'gpt-4o-mini', 'OPENAI_API_KEY', process.env.OPENAI_API_KEY, 'server-env');
    }
    return candidates;
  };

  const resolveSerperKeyFromApiIntegrations = (): string => {
    for (const row of state.envRows) {
      if (row.key.trim().toUpperCase().startsWith('SERPER_API_KEY')) {
        const val = resolveEnvRowSecret(row);
        if (val && !val.startsWith('PENDING_KEY')) return val;
      }
    }
    return process.env.SERPER_API_KEY?.trim() || '';
  };

  const runSerperSearch = async (
    serperKey: string,
    query: string
  ): Promise<Array<{ title: string; url: string; snippet: string }>> => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const response = await fetch('https://google.serper.dev/search', {
        method: 'POST',
        headers: {
          'X-API-KEY': serperKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ q: query, num: 10 }),
        signal: controller.signal,
      });
      if (!response.ok) return [];
      const data = (await response.json()) as {
        organic?: Array<{ title?: string; link?: string; snippet?: string }>;
      };
      return (data.organic ?? [])
        .map((item) => {
          const url = normalizeHttpsUrlString(item.link);
          if (!url) return null;
          return {
            title: (item.title || new URL(url).hostname).trim().slice(0, 100),
            url,
            snippet: (item.snippet || '').trim().slice(0, 240),
          };
        })
        .filter((x): x is { title: string; url: string; snippet: string } => Boolean(x));
    } catch {
      return [];
    } finally {
      clearTimeout(timer);
    }
  };

  const callCompatibleLlm = async (
    candidate: ResolvedLlmCandidate,
    prompt: string
  ): Promise<string> => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 25000);
    try {
      if (candidate.provider === 'cohere') {
        const res = await fetch('https://api.cohere.com/v2/chat', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${candidate.apiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            model: candidate.model,
            messages: [{ role: 'user', content: prompt }],
          }),
          signal: controller.signal,
        });
        if (!res.ok) throw new Error(`Cohere HTTP ${res.status}`);
        const data = (await res.json()) as { message?: { content?: Array<{ text?: string }> } };
        return (data.message?.content ?? []).map((b) => b.text || '').join('\n');
      }

      const urlMap: Record<Exclude<ResolvedLlmCandidate['provider'], 'gemini' | 'cohere'>, string> = {
        groq: 'https://api.groq.com/openai/v1/chat/completions',
        nvidia: 'https://integrate.api.nvidia.com/v1/chat/completions',
        openai: 'https://api.openai.com/v1/chat/completions',
        openrouter: 'https://openrouter.ai/api/v1/chat/completions',
        mistral: 'https://api.mistral.ai/v1/chat/completions',
      };
      const res = await fetch(urlMap[candidate.provider as keyof typeof urlMap], {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${candidate.apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: candidate.model,
          temperature: 0.2,
          messages: [
            { role: 'system', content: 'Return ONLY a valid JSON array matching the requested schema.' },
            { role: 'user', content: prompt },
          ],
        }),
        signal: controller.signal,
      });
      if (!res.ok) throw new Error(`${candidate.providerLabel} HTTP ${res.status}`);
      const data = (await res.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      return data.choices?.[0]?.message?.content ?? '';
    } finally {
      clearTimeout(timer);
    }
  };

  const CURATED_FREE_LLM_DIRECTORY: Array<Omit<FreeLlmDiscoveryRecord, 'id' | 'sourceUrls' | 'discoveredAt'>> = [
    {
      name: 'Google Gemini AI Studio Free Tier',
      provider: 'Google',
      models: ['gemini-2.5-flash', 'gemini-2.5-pro'],
      freeTierSummary: 'Generous free tier via Google AI Studio with multimodal support and search grounding.',
      rateLimitSummary: 'Check AI Studio rate limits by model',
      endpointUrl: 'https://generativelanguage.googleapis.com/v1beta/models',
      docsUrl: 'https://ai.google.dev/gemini-api/docs/pricing',
      signupUrl: 'https://aistudio.google.com/app/apikey',
      authScheme: 'query-key',
      envVarName: 'GEMINI_API_KEY',
    },
    {
      name: 'Groq Free Tier',
      provider: 'Groq',
      models: ['llama-3.3-70b-versatile', 'llama-3.1-8b-instant'],
      freeTierSummary: 'Ultra-fast OpenAI-compatible inference with a daily free request and token quota.',
      rateLimitSummary: 'Model-specific RPM/TPD limits on free plan',
      endpointUrl: 'https://api.groq.com/openai/v1/models',
      docsUrl: 'https://console.groq.com/docs/rate-limits',
      signupUrl: 'https://console.groq.com/keys',
      authScheme: 'bearer',
      envVarName: 'GROQ_API_KEY',
    },
    {
      name: 'Cerebras Inference Free Tier',
      provider: 'Cerebras',
      models: ['llama3.1-8b', 'llama-3.3-70b'],
      freeTierSummary: 'High-speed wafer-scale inference API offering free developer tier tokens.',
      rateLimitSummary: 'Daily token cap on free tier',
      endpointUrl: 'https://api.cerebras.ai/v1/models',
      docsUrl: 'https://inference-docs.cerebras.ai/introduction',
      signupUrl: 'https://cloud.cerebras.ai/',
      authScheme: 'bearer',
      envVarName: 'CEREBRAS_API_KEY',
    },
    {
      name: 'OpenRouter Free Models',
      provider: 'OpenRouter',
      models: ['meta-llama/llama-3.3-70b-instruct:free', 'deepseek/deepseek-r1:free'],
      freeTierSummary: 'Unified OpenAI-compatible gateway exposing rotating :free community models.',
      rateLimitSummary: 'Daily cap on :free endpoints',
      endpointUrl: 'https://openrouter.ai/api/v1/models',
      docsUrl: 'https://openrouter.ai/docs/quickstart',
      signupUrl: 'https://openrouter.ai/keys',
      authScheme: 'bearer',
      envVarName: 'OPENROUTER_API_KEY',
    },
    {
      name: 'SambaNova Cloud Free Tier',
      provider: 'SambaNova',
      models: ['Meta-Llama-3.3-70B-Instruct', 'DeepSeek-R1'],
      freeTierSummary: 'OpenAI-compatible fast inference endpoints with free developer access.',
      rateLimitSummary: 'Check SambaNova Cloud console quotas',
      endpointUrl: 'https://api.sambanova.ai/v1/models',
      docsUrl: 'https://docs.sambanova.ai/cloud/docs/get-started/overview',
      signupUrl: 'https://cloud.sambanova.ai/apis',
      authScheme: 'bearer',
      envVarName: 'SAMBANOVA_API_KEY',
    },
    {
      name: 'Mistral Experiment Free Tier',
      provider: 'Mistral',
      models: ['mistral-small-latest', 'codestral-latest'],
      freeTierSummary: 'Free experiment tier for prototyping with Mistral chat and coding models.',
      rateLimitSummary: 'Phone-verified free rate limits',
      endpointUrl: 'https://api.mistral.ai/v1/models',
      docsUrl: 'https://docs.mistral.ai/getting-started/quickstart/',
      signupUrl: 'https://console.mistral.ai/api-keys/',
      authScheme: 'bearer',
      envVarName: 'MISTRAL_API_KEY',
    },
    {
      name: 'Hugging Face Inference Providers',
      provider: 'Hugging Face',
      models: ['meta-llama/Llama-3.3-70B-Instruct', 'Qwen/Qwen2.5-Coder-32B-Instruct'],
      freeTierSummary: 'Monthly free inference credit covering thousands of open-weight models.',
      rateLimitSummary: 'Free monthly compute allowance',
      endpointUrl: 'https://huggingface.co/api/models',
      docsUrl: 'https://huggingface.co/docs/inference-providers/index',
      signupUrl: 'https://huggingface.co/settings/tokens',
      authScheme: 'bearer',
      envVarName: 'HF_API_TOKEN',
    },
    {
      name: 'Cloudflare Workers AI Free Tier',
      provider: 'Cloudflare',
      models: ['@cf/meta/llama-3.3-70b-instruct-fp8-fast', '@cf/qwen/qwen2.5-coder-32b-instruct'],
      freeTierSummary: 'Daily free neuron allocation for serverless edge LLM inference.',
      rateLimitSummary: '10,000 neurons/day on free plan',
      endpointUrl: 'https://developers.cloudflare.com/workers-ai/models/',
      docsUrl: 'https://developers.cloudflare.com/workers-ai/',
      signupUrl: 'https://dash.cloudflare.com/profile/api-tokens',
      authScheme: 'bearer',
      envVarName: 'CLOUDFLARE_API_TOKEN',
    },
    {
      name: 'NVIDIA NIM Free Developer Tier',
      provider: 'NVIDIA',
      models: ['meta/llama-3.3-70b-instruct', 'deepseek-ai/deepseek-r1'],
      freeTierSummary: 'Free NVIDIA Developer Program API access for prototyping open-weight models.',
      rateLimitSummary: 'Prototyping/evaluation tier (no card required)',
      endpointUrl: 'https://integrate.api.nvidia.com/v1/models',
      docsUrl: 'https://docs.api.nvidia.com/nim/reference/llm-apis',
      signupUrl: 'https://build.nvidia.com/',
      authScheme: 'bearer',
      envVarName: 'NVIDIA_NIM_API_KEY',
    },
    {
      name: 'Cohere Trial API',
      provider: 'Cohere',
      models: ['command-a-03-2025', 'embed-v4.0'],
      freeTierSummary: 'Free non-commercial trial key covering Command chat, Embed, and Rerank models.',
      rateLimitSummary: '~1,000 calls/month (no card required)',
      endpointUrl: 'https://api.cohere.com/v1/models',
      docsUrl: 'https://docs.cohere.com/',
      signupUrl: 'https://dashboard.cohere.com/api-keys',
      authScheme: 'bearer',
      envVarName: 'COHERE_API_KEY',
    },
    {
      name: 'Currents API (News)',
      provider: 'Currents',
      models: ['latest-news', 'search'],
      freeTierSummary: 'Free global news headlines API for the News Update (Marites) view.',
      rateLimitSummary: '250–1,000 req/day on free tier (no card)',
      endpointUrl: 'https://api.currentsapi.services/v1/latest-news',
      docsUrl: 'https://currentsapi.services/en/docs/',
      signupUrl: 'https://currentsapi.services/',
      authScheme: 'query-key',
      envVarName: 'CURRENTS_API_KEY',
    },
    {
      name: 'GNews API (News)',
      provider: 'GNews',
      models: ['top-headlines', 'search'],
      freeTierSummary: 'Free news headlines API (up to 10 articles/request, ~12h delay on free plan).',
      rateLimitSummary: '100 req/day (no card required)',
      endpointUrl: 'https://gnews.io/api/v4/top-headlines',
      docsUrl: 'https://gnews.io/docs/v4',
      signupUrl: 'https://gnews.io/',
      authScheme: 'query-key',
      envVarName: 'GNEWS_API_KEY',
    },
    {
      name: 'NewsData.io (News)',
      provider: 'NewsData.io',
      models: ['latest', 'archive'],
      freeTierSummary: 'Free multilingual news feed with 200 credits/day for headlines and monitoring.',
      rateLimitSummary: '200 credits/day (~12h delay, no card)',
      endpointUrl: 'https://newsdata.io/api/1/latest',
      docsUrl: 'https://newsdata.io/documentation',
      signupUrl: 'https://newsdata.io/',
      authScheme: 'query-key',
      envVarName: 'NEWSDATA_API_KEY',
    },
    {
      name: 'Open-Meteo (Weather)',
      provider: 'Open-Meteo',
      models: ['forecast', 'current'],
      freeTierSummary: 'Free non-commercial weather & forecast API requiring no API key (Live Weather view).',
      rateLimitSummary: '10,000 calls/day (no key, non-commercial)',
      endpointUrl: 'https://api.open-meteo.com/v1/forecast',
      docsUrl: 'https://open-meteo.com/en/docs',
      signupUrl: 'https://open-meteo.com/en/docs',
      authScheme: 'none',
      envVarName: 'OPEN_METEO_API',
    },
    {
      name: 'Tavily AI Search API',
      provider: 'Tavily',
      models: ['search-basic', 'extract'],
      freeTierSummary: 'Free AI-native web search API returning clean Markdown chunks for RAG agents.',
      rateLimitSummary: '1,000 credits/month (no card required)',
      endpointUrl: 'https://api.tavily.com/search',
      docsUrl: 'https://docs.tavily.com/',
      signupUrl: 'https://app.tavily.com/',
      authScheme: 'bearer',
      envVarName: 'TAVILY_API_KEY',
    },
    {
      name: 'Firecrawl Scraping API',
      provider: 'Firecrawl',
      models: ['scrape', 'crawl'],
      freeTierSummary: 'Converts web pages into clean LLM-ready Markdown or structured JSON.',
      rateLimitSummary: '1,000 credits/month on free plan',
      endpointUrl: 'https://api.firecrawl.dev/v1/scrape',
      docsUrl: 'https://docs.firecrawl.dev/',
      signupUrl: 'https://www.firecrawl.dev/',
      authScheme: 'bearer',
      envVarName: 'FIRECRAWL_API_KEY',
    },
    {
      name: 'Resend Transactional Email',
      provider: 'Resend',
      models: ['emails'],
      freeTierSummary: 'Free transactional email API for alerts, digests, and workflow notifications.',
      rateLimitSummary: '3,000 emails/month (100/day, 3 domains)',
      endpointUrl: 'https://api.resend.com/domains',
      docsUrl: 'https://resend.com/docs/introduction',
      signupUrl: 'https://resend.com/api-keys',
      authScheme: 'bearer',
      envVarName: 'RESEND_API_KEY',
    },
    {
      name: 'Frankfurter Currency API',
      provider: 'Frankfurter',
      models: ['latest', 'historical'],
      freeTierSummary: 'Free ECB reference currency exchange rates with no API key required.',
      rateLimitSummary: 'Fair-use open API (no key, no card)',
      endpointUrl: 'https://api.frankfurter.app/latest',
      docsUrl: 'https://www.frankfurter.app/docs/',
      signupUrl: 'https://www.frankfurter.app/',
      authScheme: 'none',
      envVarName: 'FRANKFURTER_API',
    },
  ];

  const APPS_SCRIPT_APPEND_ONLY_SNIPPET = `function doPost(e) {
  var body = JSON.parse(e.postData.contents || '{}');
  var ss = SpreadsheetApp.openById(body.spreadsheetId);
  var sheet = ss.getSheetByName(body.tabName || 'List of API Discovered');
  if (!sheet) return ContentService.createTextOutput(JSON.stringify({ ok: false, error: 'Tab not found' })).setMimeType(ContentService.MimeType.JSON);
  var lastRow = Math.max(sheet.getLastRow(), 1);
  var existing = sheet.getRange(1, 1, lastRow, 4).getValues();
  var existingKeys = {};
  var emptySlots = [];
  for (var i = 1; i < existing.length; i++) {
    var noVal = existing[i][0];
    var keyVal = String(existing[i][1] || '').trim();
    var valVal = String(existing[i][2] || '').trim();
    if (keyVal) existingKeys[keyVal.toUpperCase()] = true;
    if (!keyVal && !valVal) emptySlots.push({ row: i + 1, no: Number(noVal) || i });
  }
  var written = [];
  var nextRow = lastRow + 1;
  (body.rows || []).forEach(function (item) {
    var key = String(item.key || '').trim();
    if (!key || existingKeys[key.toUpperCase()]) return;
    var slot = emptySlots.shift();
    var rowNum = slot ? slot.row : nextRow++;
    var rowNo = slot ? slot.no : rowNum - 1;
    // Double-check cells B and C are empty before writing
    if (String(sheet.getRange(rowNum, 2).getValue() || '').trim() !== '' ||
        String(sheet.getRange(rowNum, 3).getValue() || '').trim() !== '') return;
    sheet.getRange(rowNum, 1).setValue(rowNo);
    sheet.getRange(rowNum, 2).setValue(key);
    sheet.getRange(rowNum, 3).setValue(String(item.value || ''));
    sheet.getRange(rowNum, 4).setValue(String(item.description || ''));
    existingKeys[key.toUpperCase()] = true;
    written.push({ sheetRow: rowNum, no: rowNo, key: key });
  });
  return ContentService.createTextOutput(JSON.stringify({ ok: true, written: written })).setMimeType(ContentService.MimeType.JSON);
}`;

  const getGoogleServiceAccountCredentials = (): { client_email: string; private_key: string } | null => {
    const candidates: string[] = [];
    if (process.env.GOOGLE_SERVICE_ACCOUNT_JSON?.trim()) {
      candidates.push(process.env.GOOGLE_SERVICE_ACCOUNT_JSON.trim());
    }
    for (const row of state.envRows) {
      if (row.key.trim().toUpperCase().includes('GOOGLE_CLOUD_SERVICE_ACCOUNT')) {
        const val = resolveEnvRowSecret(row);
        if (val) candidates.push(val);
      }
    }
    for (const raw of candidates) {
      if (!raw.startsWith('{')) continue;
      try {
        const parsed = JSON.parse(raw) as { client_email?: string; private_key?: string };
        if (parsed.client_email && parsed.private_key) {
          return {
            client_email: parsed.client_email,
            private_key: parsed.private_key.replace(/\\n/g, '\n'),
          };
        }
      } catch {
        // Ignore non-JSON values (e.g. email-only reference)
      }
    }
    return null;
  };

  const mintGoogleSheetsAccessToken = async (creds: { client_email: string; private_key: string }): Promise<string | null> => {
    try {
      const now = Math.floor(Date.now() / 1000);
      const b64url = (obj: unknown) =>
        Buffer.from(JSON.stringify(obj)).toString('base64url');
      const header = b64url({ alg: 'RS256', typ: 'JWT' });
      const claim = b64url({
        iss: creds.client_email,
        scope: 'https://www.googleapis.com/auth/spreadsheets',
        aud: 'https://oauth2.googleapis.com/token',
        exp: now + 3600,
        iat: now,
      });
      const signer = nodeCrypto.createSign('RSA-SHA256');
      signer.update(`${header}.${claim}`);
      const sig = signer.sign(creds.private_key, 'base64url');
      const jwt = `${header}.${claim}.${sig}`;

      const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
          assertion: jwt,
        }),
      });
      if (!tokenRes.ok) return null;
      const data = (await tokenRes.json()) as { access_token?: string };
      return data.access_token ?? null;
    } catch {
      return null;
    }
  };

  const parseSheetGridForAppend = (csvText: string) => {
    const rawLines = csvText.replace(/^\uFEFF/, '').split(/\r?\n/).filter((l) => l.length > 0);
    const lines = rawLines.map((l) => parseCsvLineServer(l));
    const existingKeys = new Set<string>();
    const occupiedSheetRows = new Set<number>();
    const emptyPreNumberedSlots: Array<{ sheetRow: number; no: number }> = [];
    let maxRowNo = 0;
    let lastSheetRow = 1;

    for (let i = 1; i < lines.length; i += 1) {
      const cols = lines[i] ?? [];
      const sheetRow = i + 1;
      lastSheetRow = sheetRow;
      const rawNo = (cols[0] ?? '').trim();
      const rawKey = (cols[1] ?? '').trim();
      const rawVal = (cols[2] ?? '').trim();
      const parsedNo = Number(rawNo);
      if (Number.isInteger(parsedNo) && parsedNo > maxRowNo) {
        maxRowNo = parsedNo;
      }
      if (rawKey.length > 0 || rawVal.length > 0) {
        occupiedSheetRows.add(sheetRow);
        if (rawKey.length > 0) {
          existingKeys.add(rawKey.toUpperCase());
        }
      } else if (Number.isInteger(parsedNo) && parsedNo > 0) {
        emptyPreNumberedSlots.push({ sheetRow, no: parsedNo });
      }
    }

    return {
      existingKeys,
      occupiedSheetRows,
      emptyPreNumberedSlots,
      maxRowNo,
      lastSheetRow,
    };
  };

  const saveDiscoveriesToGoogleSheetAppendOnly = async (
    discoveries: FreeLlmDiscoveryRecord[],
    assignedAgentIds?: string[]
  ): Promise<FreeLlmSheetSyncResult> => {
    const title = state.discoveredApisSheetConfig.title || state.envSheetConfig.title || 'Environment OpenClaw - LLM';
    const tabName = LIST_OF_API_DISCOVERED_TAB;
    const spreadsheetUrl = state.discoveredApisSheetConfig.spreadsheetUrl || state.envSheetConfig.spreadsheetUrl;
    const spreadsheetId = extractGoogleSpreadsheetId(spreadsheetUrl);

    // 1. Read live Google Sheet rows first so we NEVER touch rows with existing data
    let existingKeys = new Set<string>();
    let emptySlots: Array<{ sheetRow: number; no: number }> = [];
    let nextSheetRow = 2;
    let nextNo = 1;
    const occupiedSheetRows = new Set<number>();

    if (spreadsheetId) {
      const gvizUrl = `https://docs.google.com/spreadsheets/d/${encodeURIComponent(spreadsheetId)}/gviz/tq?tqx=out:csv&sheet=${encodeURIComponent(tabName)}`;
      const csvFetch = await fetchGoogleSheetCsvSafe(gvizUrl);
      if (csvFetch.ok) {
        const parsed = parseSheetGridForAppend(csvFetch.text);
        existingKeys = parsed.existingKeys;
        emptySlots = parsed.emptyPreNumberedSlots;
        parsed.occupiedSheetRows.forEach((r) => occupiedSheetRows.add(r));
        const maxOccupiedSheetRow = occupiedSheetRows.size > 0 ? Math.max(...occupiedSheetRows) : 1;
        nextSheetRow = Math.max(parsed.lastSheetRow + 1, maxOccupiedSheetRow + 1);
        nextNo = Math.max(parsed.maxRowNo + 1, maxOccupiedSheetRow);
      }
    }

    // Fallback: also include existing state.envRows keys so we never duplicate rows
    for (const row of state.envRows) {
      const k = row.key.trim().toUpperCase();
      if (k) {
        existingKeys.add(k);
        if (row.no >= nextNo) nextNo = row.no + 1;
        const presumedSheetRow = row.no + 1;
        occupiedSheetRows.add(presumedSheetRow);
        if (presumedSheetRow >= nextSheetRow) nextSheetRow = presumedSheetRow + 1;
      }
    }

    const plannedRows: Array<{
      sheetRow: number;
      no: number;
      key: string;
      value: string;
      description: string;
    }> = [];
    let skippedExistingCount = 0;

    for (const item of discoveries) {
      const key = item.envVarName.trim().toUpperCase();
      if (!key) continue;
      if (existingKeys.has(key)) {
        skippedExistingCount += 1;
        continue;
      }
      // Also avoid duplicating keys sharing the same provider base prefix when already numbered (e.g. GEMINI_API_KEY vs GEMINI_API_KEY1)
      const hasNumberedVariant = Array.from(existingKeys).some((ek) => ek.replace(/\d+$/, '') === key.replace(/\d+$/, ''));
      if (hasNumberedVariant) {
        skippedExistingCount += 1;
        continue;
      }

      // Take the first strictly empty pre-numbered slot (e.g. Sheet Row 17 / No. 16), never an occupied row
      let slot = emptySlots.shift();
      while (slot && occupiedSheetRows.has(slot.sheetRow)) {
        slot = emptySlots.shift();
      }
      while (!slot && occupiedSheetRows.has(nextSheetRow)) {
        nextSheetRow += 1;
      }

      const targetSheetRow = slot ? slot.sheetRow : nextSheetRow++;
      const targetNo = slot ? slot.no : nextNo++;
      const safeRefValue =
        item.authScheme === 'none'
          ? `NO_KEY_REQUIRED | ${item.docsUrl || item.endpointUrl}`
          : item.signupUrl
          ? `PENDING_KEY | ${item.signupUrl}`
          : `PENDING_KEY | ${item.endpointUrl}`;
      const description = [
        item.provider,
        item.freeTierSummary,
        item.rateLimitSummary ? `Limits: ${item.rateLimitSummary}` : '',
      ]
        .filter(Boolean)
        .join(' — ')
        .slice(0, 400);

      plannedRows.push({
        sheetRow: targetSheetRow,
        no: targetNo,
        key,
        value: safeRefValue,
        description,
      });
      existingKeys.add(key);
      occupiedSheetRows.add(targetSheetRow);

      // Register in local API Integrations envRows at the exact empty No. (never overwriting rows 1–15)
      if (!state.envRows.some((r) => r.no === targetNo)) {
        const mergedAgents = Array.from(
          new Set([
            'ag-harvester',
            ...(Array.isArray(assignedAgentIds) && assignedAgentIds.length > 0
              ? assignedAgentIds
              : suggestAgentsForEnvKey(key)),
          ])
        ).filter((id) => state.agents.some((a) => a.id === id));

        state.envRows.push({
          no: targetNo,
          key,
          hasValue: false,
          valueMasked: 'Pending key',
          updatedAt: new Date().toISOString(),
          supabaseSynced: false,
          connected: false,
          lastSyncMessage: `Discovered by The Reaper for empty Row ${targetSheetRow}`,
          assignedAgentIds: mergedAgents,
        });
      }

    }
    state.envRows.sort((a, b) => a.no - b.no);

    if (plannedRows.length === 0) {
      return {
        attempted: true,
        written: true,
        mode: 'up-to-date',
        spreadsheetTitle: title,
        tabName,
        skippedExistingCount,
        appendedCount: 0,
        plannedRows: [],
        message: `All ${skippedExistingCount} discovered API key(s) already exist in "${title}" (${tabName}). No rows overwritten.`,
      };
    }

    const targetStartRow = plannedRows[0].sheetRow;

    // 2A. Attempt Google Sheets API v4 append-only write via Service Account JSON private key
    const saCreds = getGoogleServiceAccountCredentials();
    if (spreadsheetId && saCreds) {
      const accessToken = await mintGoogleSheetsAccessToken(saCreds);
      if (accessToken) {
        try {
          const checkRes = await fetch(
            `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(`${tabName}!A1:C1000`)}`,
            { headers: { Authorization: `Bearer ${accessToken}` } }
          );
          if (checkRes.ok) {
            const checkData = (await checkRes.json()) as { values?: string[][] };
            const grid = checkData.values ?? [];
            const verifiedEmptyRows = plannedRows.filter((row) => {
              const existingRow = grid[row.sheetRow - 1] ?? [];
              const existingKey = String(existingRow[1] ?? '').trim();
              const existingVal = String(existingRow[2] ?? '').trim();
              return existingKey === '' && existingVal === '';
            });
            if (verifiedEmptyRows.length > 0) {
              const batchRes = await fetch(
                `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values:batchUpdate`,
                {
                  method: 'POST',
                  headers: {
                    Authorization: `Bearer ${accessToken}`,
                    'Content-Type': 'application/json',
                  },
                  body: JSON.stringify({
                    valueInputOption: 'USER_ENTERED',
                    data: verifiedEmptyRows.map((r) => ({
                      range: `${tabName}!A${r.sheetRow}:D${r.sheetRow}`,
                      values: [[r.no, r.key, r.value, r.description]],
                    })),
                  }),
                }
              );
              if (batchRes.ok) {
                return {
                  attempted: true,
                  written: true,
                  mode: 'sheets-api',
                  spreadsheetTitle: title,
                  tabName,
                  skippedExistingCount,
                  appendedCount: verifiedEmptyRows.length,
                  targetStartRow: verifiedEmptyRows[0].sheetRow,
                  plannedRows: verifiedEmptyRows,
                  message: `The Reaper appended ${verifiedEmptyRows.length} new API row(s) into empty rows starting at Row ${verifiedEmptyRows[0].sheetRow} (No. ${verifiedEmptyRows[0].no}) in "${title}" (${tabName}). Existing rows untouched.`,
                };
              }
            }
          }
        } catch {
          // Fall through to Apps Script webhook or manual-ready plan
        }
      }
    }

    // 2B. Attempt Google Apps Script Web App URL (strictly append-only)
    const webhookUrl = (
      state.envSheetConfig.writeWebhookUrl ||
      process.env.GOOGLE_SHEETS_WEBHOOK_URL ||
      ''
    ).trim();
    if (spreadsheetId && webhookUrl) {
      try {
        const parsedHook = new URL(webhookUrl);
        if (
          parsedHook.protocol === 'https:' &&
          (parsedHook.hostname === 'script.google.com' || parsedHook.hostname === 'script.googleusercontent.com')
        ) {
          const hookRes = await fetch(parsedHook.toString(), {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              action: 'append_empty_rows',
              spreadsheetId,
              tabName,
              rows: plannedRows.map((r) => ({
                no: r.no,
                key: r.key,
                value: r.value,
                description: r.description,
              })),
            }),
          });
          if (hookRes.ok) {
            const hookJson = (await hookRes.json().catch(() => ({}))) as {
              ok?: boolean;
              written?: Array<{ sheetRow: number; no: number; key: string }>;
            };
            if (hookJson.ok !== false) {
              const appended = Array.isArray(hookJson.written) ? hookJson.written.length : plannedRows.length;
              return {
                attempted: true,
                written: true,
                mode: 'apps-script',
                spreadsheetTitle: title,
                tabName,
                skippedExistingCount,
                appendedCount: appended,
                targetStartRow,
                plannedRows,
                message: `The Reaper appended ${appended} new API row(s) to empty rows starting at Row ${targetStartRow} (No. ${plannedRows[0].no}) in "${title}" (${tabName}). Existing rows untouched.`,
              };
            }
          }
        }
      } catch {
        // Fall through to manual-ready plan
      }
    }

    // 2C. Safe fallback: rows are queued locally at empty No. slots (e.g. No. 16+), ready for one-click paste or Apps Script hook
    return {
      attempted: true,
      written: false,
      mode: 'manual-required',
      spreadsheetTitle: title,
      tabName,
      skippedExistingCount,
      appendedCount: plannedRows.length,
      targetStartRow,
      plannedRows,
      message: `Prepared ${plannedRows.length} new API row(s) for empty rows starting at Row ${targetStartRow} (No. ${plannedRows[0].no}) in "${title}" (${tabName}) — skipped ${skippedExistingCount} existing row(s). Copy or connect the Apps Script writer to push directly to Google Sheets.`,
      appsScriptSnippet: APPS_SCRIPT_APPEND_ONLY_SNIPPET,
    };
  };

  app.get('/api/free-llm-agent', (_req: Request, res: Response) => {
    const resolvedCandidates = resolveLlmCandidatesFromApiIntegrations();
    const serperEnabled = Boolean(resolveSerperKeyFromApiIntegrations());
    const top = resolvedCandidates[0];
    const currentResolved: FreeLlmResolvedModel =
      state.freeLlmResolvedModel ??
      (top
        ? {
            provider: top.providerLabel,
            model: top.model,
            keyName: top.keyName,
            source: top.source,
            serperEnabled,
          }
        : {
            provider: 'Direct Web Scraper',
            model: 'Public Docs Check',
            keyName: 'API Integrations',
            source: 'web-scraper',
            serperEnabled,
          });
    res.json({
      scannedAt: state.freeLlmLastScannedAt,
      query: state.freeLlmLastQuery,
      discoveries: state.freeLlmDiscoveries.map(hydrateDiscovery),
      sources: state.freeLlmSources,
      agent: getHarvesterAgentMeta(),
      resolvedModel: currentResolved,
      sheetSync: state.freeLlmSheetSync,
      agenticSteps: state.freeLlmAgenticSteps,
      writeWebhookConfigured: Boolean(state.envSheetConfig.writeWebhookUrl || process.env.GOOGLE_SHEETS_WEBHOOK_URL),
      writeWebhookUrl: state.envSheetConfig.writeWebhookUrl || '',
      discoveredApiRows: state.discoveredApiRows,
      discoveredApisSheetConfig: state.discoveredApisSheetConfig,
    });
  });

  const formatDiscoveredApiValueForDisplay = (rawVal: string): { masked: string; hasValue: boolean } => {
    const trimmed = rawVal.trim();
    if (!trimmed) return { masked: '', hasValue: false };
    const upper = trimmed.toUpperCase();
    if (upper.startsWith('PENDING_KEY') || upper.startsWith('NO_KEY_REQUIRED')) {
      return { masked: trimmed.slice(0, 220), hasValue: false };
    }
    return { masked: maskEnvValue(trimmed), hasValue: true };
  };

  const parseDiscoveredApisCsv = (
    csvText: string
  ): Array<{ id: number; name_of_apikey: string; api_key_value: string; description: string }> => {
    const lines = csvText
      .replace(/^\uFEFF/, '')
      .replace(/\r\n/g, '\n')
      .replace(/\r/g, '\n')
      .split('\n');
    let idIdx = 0;
    let nameIdx = 1;
    let valueIdx = 2;
    let descIdx = 3;
    let headerProcessed = false;
    const rows: Array<{ id: number; name_of_apikey: string; api_key_value: string; description: string }> = [];
    let autoId = 1;

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line) continue;
      const cols = parseCsvLineServer(line);
      if (!headerProcessed) {
        const lowerCols = cols.map((c) => c.trim().toLowerCase().replace(/\s+/g, '_'));
        const matchedId = lowerCols.findIndex((c) => c === 'id' || c === 'no' || c === 'no.');
        const matchedName = lowerCols.findIndex(
          (c) => c === 'name_of_apikey' || c === 'name_of_api_key' || c === 'key' || c === 'api_key_name'
        );
        const matchedValue = lowerCols.findIndex(
          (c) => c === 'api_key_value' || c === 'value' || c === 'api_key'
        );
        const matchedDesc = lowerCols.findIndex(
          (c) => c === 'description' || c === 'desc' || c === 'notes' || c === 'details'
        );
        if (matchedId !== -1 || matchedName !== -1 || matchedValue !== -1 || matchedDesc !== -1) {
          if (matchedId !== -1) idIdx = matchedId;
          if (matchedName !== -1) nameIdx = matchedName;
          if (matchedValue !== -1) valueIdx = matchedValue;
          if (matchedDesc !== -1) descIdx = matchedDesc;
          headerProcessed = true;
          continue;
        }
        headerProcessed = true;
      }

      const rawId = (cols[idIdx] ?? '').trim();
      const rawName = (cols[nameIdx] ?? '').trim().slice(0, 120);
      const rawValue = (cols[valueIdx] ?? '').trim().slice(0, 2000);
      const rawDesc = (cols[descIdx] ?? '').trim().slice(0, 400);
      if (!rawName && !rawValue && !rawDesc) continue;
      const parsedId = Number(rawId);
      const id = Number.isInteger(parsedId) && parsedId > 0 && parsedId <= 100000 ? parsedId : autoId;
      autoId = Math.max(autoId, id + 1);
      rows.push({
        id,
        name_of_apikey: rawName,
        api_key_value: rawValue,
        description: rawDesc,
      });
    }
    return rows.sort((a, b) => a.id - b.id);
  };

  const syncDiscoveredApisFromGoogleSheet = async (): Promise<
    | { ok: true; fetchedCount: number; message: string }
    | { ok: false; status: number; error: string }
  > => {
    const title = state.discoveredApisSheetConfig.title || state.envSheetConfig.title || 'Environment OpenClaw - LLM';
    const tabName = LIST_OF_API_DISCOVERED_TAB;
    const spreadsheetUrl =
      state.discoveredApisSheetConfig.spreadsheetUrl || state.envSheetConfig.spreadsheetUrl;
    const spreadsheetId = extractGoogleSpreadsheetId(spreadsheetUrl);
    if (!spreadsheetId) {
      return {
        ok: false,
        status: 400,
        error: 'Configure a valid Google Sheet URL for "Environment OpenClaw - LLM" first.',
      };
    }

    const gvizUrl = `https://docs.google.com/spreadsheets/d/${encodeURIComponent(spreadsheetId)}/gviz/tq?tqx=out:csv&sheet=${encodeURIComponent(tabName)}`;
    const fetchResult = await fetchGoogleSheetCsvSafe(gvizUrl);
    if (!fetchResult.ok) {
      state.discoveredApisSheetConfig = {
        ...state.discoveredApisSheetConfig,
        title,
        tabName,
        spreadsheetUrl,
        sheetSynced: false,
        lastSheetSyncMessage: fetchResult.message,
      };
      persistState();
      return {
        ok: false,
        status: fetchResult.status >= 400 && fetchResult.status < 600 ? fetchResult.status : 502,
        error: fetchResult.message,
      };
    }

    const parsedRows = parseDiscoveredApisCsv(fetchResult.text);
    const nowIso = new Date().toISOString();
    const syncedTime = new Date().toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
    });

    if (parsedRows.length > 0) {
      const nextRows = parsedRows.map((row) => {
        const display = formatDiscoveredApiValueForDisplay(row.api_key_value);
        if (display.hasValue) {
          runtimeDiscoveredApiValues.set(row.id, row.api_key_value);
        } else {
          runtimeDiscoveredApiValues.delete(row.id);
        }
        return {
          id: row.id,
          name_of_apikey: row.name_of_apikey,
          api_key_value_masked: display.masked,
          description: row.description,
          hasValue: display.hasValue,
          updatedAt: nowIso,
        };
      });
      state.discoveredApiRows = nextRows;
    }

    const message =
      parsedRows.length > 0
        ? `Synced ${parsedRows.length} row(s) from "${title}" (${tabName}). Secret values are masked and kept in server memory only.`
        : `Connected to "${title}" (${tabName}) — columns verified (id, name_of_apikey, api_key_value, description). Run the Free LLM API Discovery Agent scan to populate scraped and searched results.`;

    state.discoveredApisSheetConfig = {
      ...state.discoveredApisSheetConfig,
      title,
      tabName,
      spreadsheetUrl,
      sheetSynced: true,
      lastSheetSyncedAt: syncedTime,
      lastSheetSyncMessage: message,
    };
    persistState();

    return { ok: true, fetchedCount: parsedRows.length, message };
  };

  app.get('/api/free-llm-agent/discovered-apis', (_req: Request, res: Response) => {
    res.json({
      rows: state.discoveredApiRows,
      sheetConfig: state.discoveredApisSheetConfig,
    });
  });

  app.post('/api/free-llm-agent/discovered-apis/fetch-sheet', async (_req: Request, res: Response) => {
    const result = await syncDiscoveredApisFromGoogleSheet();
    if (!result.ok) {
      res.status(result.status).json({
        error: result.error,
        sheetConfig: state.discoveredApisSheetConfig,
      });
      return;
    }
    res.json({
      rows: state.discoveredApiRows,
      sheetConfig: state.discoveredApisSheetConfig,
      fetchedCount: result.fetchedCount,
      message: result.message,
    });
  });

  app.post('/api/free-llm-agent/discovered-apis', (req: Request, res: Response) => {
    const body = (req.body ?? {}) as {
      name_of_apikey?: unknown;
      api_key_value?: unknown;
      description?: unknown;
    };
    const name = typeof body.name_of_apikey === 'string' ? body.name_of_apikey.trim().slice(0, 120) : '';
    const value = typeof body.api_key_value === 'string' ? body.api_key_value.trim().slice(0, 2000) : '';
    const description = typeof body.description === 'string' ? body.description.trim().slice(0, 400) : '';
    if (!name) {
      res.status(400).json({ error: 'Enter a valid name_of_apikey.' });
      return;
    }
    const nextId = state.discoveredApiRows.reduce((max, r) => Math.max(max, r.id), 0) + 1;
    const display = formatDiscoveredApiValueForDisplay(value);
    if (display.hasValue) {
      runtimeDiscoveredApiValues.set(nextId, value);
    }
    const row = {
      id: nextId,
      name_of_apikey: name,
      api_key_value_masked: display.masked,
      description,
      hasValue: display.hasValue,
      updatedAt: new Date().toISOString(),
    };
    state.discoveredApiRows.push(row);
    state.discoveredApiRows.sort((a, b) => a.id - b.id);
    persistState();
    res.status(201).json({ row, rows: state.discoveredApiRows });
  });

  app.delete('/api/free-llm-agent/discovered-apis/:id', (req: Request, res: Response) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid row id.' });
      return;
    }
    const idx = state.discoveredApiRows.findIndex((r) => r.id === id);
    if (idx === -1) {
      res.status(404).json({ error: 'Row not found.' });
      return;
    }
    state.discoveredApiRows.splice(idx, 1);
    runtimeDiscoveredApiValues.delete(id);
    persistState();
    res.json({ ok: true, id, rows: state.discoveredApiRows });
  });

  app.post('/api/free-llm-agent/sheet-webhook', (req: Request, res: Response) => {
    const body = (req.body ?? {}) as { writeWebhookUrl?: unknown };
    const raw = typeof body.writeWebhookUrl === 'string' ? body.writeWebhookUrl.trim() : '';
    if (!raw) {
      state.envSheetConfig = { ...state.envSheetConfig, writeWebhookUrl: '' };
      persistState();
      res.json({ ok: true, writeWebhookConfigured: false, writeWebhookUrl: '' });
      return;
    }
    try {
      const parsed = new URL(raw);
      if (
        parsed.protocol !== 'https:' ||
        (parsed.hostname !== 'script.google.com' && parsed.hostname !== 'script.googleusercontent.com')
      ) {
        res.status(400).json({
          error: 'Enter a valid HTTPS Google Apps Script Web App URL (https://script.google.com/...).',
        });
        return;
      }
      state.envSheetConfig = { ...state.envSheetConfig, writeWebhookUrl: parsed.toString() };
      persistState();
      res.json({
        ok: true,
        writeWebhookConfigured: true,
        writeWebhookUrl: parsed.toString(),
      });
    } catch {
      res.status(400).json({ error: 'Invalid Google Apps Script URL.' });
    }
  });

  app.post('/api/free-llm-agent/save-to-sheet', async (req: Request, res: Response) => {
    const body = (req.body ?? {}) as { assignedAgentIds?: unknown };
    const assignedAgentIds = Array.isArray(body.assignedAgentIds)
      ? body.assignedAgentIds.filter((id): id is string => typeof id === 'string' && id.trim().length > 0).slice(0, 20)
      : undefined;
    const sheetSync = await saveDiscoveriesToGoogleSheetAppendOnly(
      state.freeLlmDiscoveries,
      assignedAgentIds
    );
    state.freeLlmSheetSync = sheetSync;
    persistState();
    res.json({ sheetSync });
  });

  app.post('/api/free-llm-agent/scan', async (req: Request, res: Response) => {
    const body = (req.body ?? {}) as {
      focus?: unknown;
      autoRegister?: unknown;
      assignedAgentIds?: unknown;
    };
    const focus = typeof body.focus === 'string' ? body.focus.trim().slice(0, 180) : '';
    const autoRegister = body.autoRegister !== false;
    const requestedAgents = Array.isArray(body.assignedAgentIds)
      ? body.assignedAgentIds.filter((id): id is string => typeof id === 'string' && id.trim().length > 0).slice(0, 20)
      : undefined;
    const assignedAgentIds = Array.from(new Set(['ag-harvester', ...(requestedAgents ?? [])]));

    const agentMeta = getHarvesterAgentMeta();
    const agenticSteps: FreeLlmAgenticStep[] = [];

    // If runtimeEnvRowValues is cold (e.g. fresh server restart), hydrate from Google Sheet once
    let candidates = resolveLlmCandidatesFromApiIntegrations();
    if (candidates.length === 0 && state.envSheetConfig.spreadsheetUrl) {
      await syncEnvRowsFromGoogleSheet().catch(() => null);
      candidates = resolveLlmCandidatesFromApiIntegrations();
    }
    const serperKey = resolveSerperKeyFromApiIntegrations();

    const searchPrompt = [
      'Search for genuine, currently active FREE or FREE-TIER APIs usable in an AI agent dashboard & web platform: both (1) Large Language Model (LLM) APIs (no credit card / permanent or developer free tier) and (2) Free utility APIs such as News APIs, Weather APIs, Web Search/Grounding APIs, Scraping/Markdown APIs, Transactional Email APIs, Currency Exchange APIs, Speech-to-Text/TTS, Vector Databases, and Geolocation.',
      focus ? `Prioritize providers/models focused on: ${focus}.` : 'Cover strong verified providers (e.g., Google Gemini AI Studio, Groq, OpenRouter :free models, Cloudflare Workers AI, NVIDIA NIM, Cohere trial, Mistral, Cerebras, SambaNova, Hugging Face, Currents/GNews/NewsData news APIs, Open-Meteo/OpenWeather, Serper/Tavily search, Firecrawl/Jina scraping, Resend email, Frankfurter currency, AssemblyAI STT, Qdrant/Upstash Vector, ip-api). Exclude retired services like GitHub Models.',
      'Return ONLY a valid JSON array (no markdown commentary) of 8 to 14 entries. Each object must have these exact keys:',
      '- name (string, e.g. "Groq Free Tier" or "Currents News API")',
      '- provider (string, e.g. "Groq")',
      '- models (array of up to 4 short model/endpoint ID strings)',
      '- freeTierSummary (string, concise 1-sentence summary of what is free and where in the dashboard it can be used)',
      '- rateLimitSummary (string, concise rate limit or daily/monthly quota if documented, otherwise "Check provider console")',
      '- endpointUrl (string, official public HTTPS endpoint URL)',
      '- docsUrl (string, official HTTPS documentation URL)',
      '- signupUrl (string, official HTTPS signup/API-key portal URL)',
      '- authScheme (one of "bearer", "x-api-key", "query-key", "none")',
      '- envVarName (string, UPPER_SNAKE_CASE ending in _KEY, _TOKEN, or _API, e.g. "GROQ_API_KEY" or "CURRENTS_API_KEY")',
      'Never include fake endpoints, invented API keys, retired services, or paid-only providers.',
    ].join('\n');

    try {
      let rawText = '';
      let groundedSources: Array<{ title: string; url: string }> = [];
      let resolvedModel: FreeLlmResolvedModel = {
        provider: 'Direct Web Scraper',
        model: 'Public Docs Check',
        keyName: 'API Integrations',
        source: 'web-scraper',
        serperEnabled: Boolean(serperKey),
      };

      let serperSnippetsText = '';
      if (serperKey) {
        const serperHits = await runSerperSearch(
          serperKey,
          `free tier LLM API providers ${focus || '2026'}`.trim()
        );
        if (serperHits.length > 0) {
          groundedSources = serperHits.map((h) => ({ title: h.title, url: h.url }));
          serperSnippetsText = `\n\nLive web search results:\n${serperHits
            .map((h, i) => `${i + 1}. ${h.title} (${h.url}): ${h.snippet}`)
            .join('\n')}`;
        }
      }

      let parsedItems: unknown[] | null = null;
      for (const cand of candidates) {
        try {
          if (cand.provider === 'gemini') {
            const ai = getGeminiClient(cand.apiKey);
            const interaction = await ai.interactions.create({
              model: cand.model,
              input: searchPrompt + serperSnippetsText,
              tools: [{ type: 'google_search' }],
              store: false,
            });
            rawText = interaction.output_text ?? '';
            const sourcesMap = new Map(groundedSources.map((s) => [s.url, s]));
            for (const step of interaction.steps ?? []) {
              if (step.type === 'model_output') {
                for (const block of step.content ?? []) {
                  if (block.type === 'text') {
                    for (const ann of block.annotations ?? []) {
                      if (ann.type === 'url_citation' && ann.url) {
                        const safeCitation = normalizeHttpsUrlString(ann.url);
                        if (safeCitation && !sourcesMap.has(safeCitation)) {
                          sourcesMap.set(safeCitation, {
                            title:
                              typeof ann.title === 'string' && ann.title.trim()
                                ? ann.title.trim().slice(0, 100)
                                : new URL(safeCitation).hostname,
                            url: safeCitation,
                          });
                        }
                      }
                    }
                  }
                }
              }
            }
            groundedSources = Array.from(sourcesMap.values()).slice(0, 16);
          } else {
            rawText = await callCompatibleLlm(cand, searchPrompt + serperSnippetsText);
          }

          const attemptParsed = extractJsonArray(rawText);
          if (attemptParsed && attemptParsed.length > 0) {
            parsedItems = attemptParsed;
            resolvedModel = {
              provider: cand.providerLabel,
              model: cand.model,
              keyName: cand.keyName,
              source: cand.source,
              serperEnabled: Boolean(serperKey),
            };
            break;
          }
        } catch {
          // Try next configured API Integrations model seamlessly
        }
      }

      if (!parsedItems || parsedItems.length === 0) {
        parsedItems = CURATED_FREE_LLM_DIRECTORY;
        resolvedModel = {
          provider: serperKey ? 'Serper + Web Scraper' : 'Direct Web Scraper',
          model: 'Live Docs Verification',
          keyName: serperKey ? 'SERPER_API_KEY1' : 'API Integrations',
          source: serperKey ? 'api-integrations' : 'web-scraper',
          serperEnabled: Boolean(serperKey),
        };
      }

      agenticSteps.push({
        id: 'resolve-model',
        label: 'Resolve Model',
        status: 'completed',
        detail: `${resolvedModel.provider} · ${resolvedModel.model} (via ${resolvedModel.keyName})`,
      });

      const discoveredAt = new Date().toLocaleTimeString('en-US', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });

      const resultCandidates: FreeLlmDiscoveryRecord[] = [];
      const seenKeys = new Set<string>();

      for (const raw of parsedItems.slice(0, 12)) {
        if (!raw || typeof raw !== 'object') continue;
        const rec = raw as Record<string, unknown>;
        const name = typeof rec.name === 'string' ? rec.name.trim().slice(0, 80) : '';
        const provider =
          typeof rec.provider === 'string' && rec.provider.trim()
            ? rec.provider.trim().slice(0, 50)
            : name.split(' ')[0] || 'LLM Provider';
        const endpointUrl = normalizeHttpsUrlString(rec.endpointUrl);
        if (!name || !endpointUrl) continue;

        const dedupKey = normalizeEndpointForDedup(endpointUrl);
        if (seenKeys.has(dedupKey)) continue;
        seenKeys.add(dedupKey);

        const safeEndpoint = await validatePublicHttpsUrl(endpointUrl);
        if (!safeEndpoint) continue;

        const docsUrl = normalizeHttpsUrlString(rec.docsUrl) || safeEndpoint.origin;
        const signupUrl = normalizeHttpsUrlString(rec.signupUrl) || docsUrl;
        const authScheme: ApiIntegrationAuthScheme =
          typeof rec.authScheme === 'string' &&
          VALID_AUTH_SCHEMES.has(rec.authScheme as ApiIntegrationAuthScheme)
            ? (rec.authScheme as ApiIntegrationAuthScheme)
            : 'bearer';
        const envVarName = normalizeSecretEnvName(rec.envVarName, provider, authScheme);
        const models = Array.isArray(rec.models)
          ? rec.models
              .filter((m): m is string => typeof m === 'string' && m.trim().length > 0)
              .map((m) => m.trim().slice(0, 64))
              .slice(0, 4)
          : [];
        const freeTierSummary =
          typeof rec.freeTierSummary === 'string' && rec.freeTierSummary.trim()
            ? rec.freeTierSummary.trim().slice(0, 220)
            : 'Offers a free developer tier — check provider terms.';
        const rateLimitSummary =
          typeof rec.rateLimitSummary === 'string' && rec.rateLimitSummary.trim()
            ? rec.rateLimitSummary.trim().slice(0, 120)
            : 'Check provider console';

        const matchingSources = groundedSources.filter((src) => {
          try {
            const srcHost = new URL(src.url).hostname.replace(/^www\./, '').toLowerCase();
            const docHost = new URL(docsUrl).hostname.replace(/^www\./, '').toLowerCase();
            const root = docHost.split('.').slice(-2).join('.');
            return srcHost.includes(root) || src.title.toLowerCase().includes(provider.toLowerCase());
          } catch {
            return false;
          }
        });

        resultCandidates.push({
          id: `free-llm-${dedupKey.replace(/[^a-z0-9]+/g, '-').slice(0, 42)}`,
          name,
          provider,
          models,
          freeTierSummary,
          rateLimitSummary,
          endpointUrl: safeEndpoint.toString(),
          docsUrl,
          signupUrl,
          authScheme,
          envVarName,
          sourceUrls: matchingSources.slice(0, 3),
          discoveredAt,
        });
      }

      const enriched = await Promise.all(
        resultCandidates.map(async (item) => {
          const scraped = await scrapePublicPageMetadata(item.docsUrl);
          return {
            ...item,
            pageReachable: scraped.reachable,
            pageHttpStatus: scraped.httpStatus,
            scrapedTitle: scraped.title,
            scrapedDescription: scraped.description,
          };
        })
      );

      agenticSteps.push({
        id: 'search-scrape',
        label: 'Search & Scrape',
        status: 'completed',
        detail: `${enriched.length} free LLM APIs found · ${enriched.filter((i) => i.pageReachable).length} docs verified live`,
      });

      let autoRegisteredCount = 0;
      if (autoRegister) {
        for (const item of enriched) {
          const result = await registerDiscoveryToIntegrations(item, assignedAgentIds);
          if (result.integration && !result.alreadyExisted) {
            autoRegisteredCount += 1;
          }
        }
        agenticSteps.push({
          id: 'register-apis',
          label: 'Register APIs',
          status: 'completed',
          detail: `${autoRegisteredCount} new integration(s) registered in API Integrations`,
        });
      } else {
        agenticSteps.push({
          id: 'register-apis',
          label: 'Register APIs',
          status: 'skipped',
          detail: 'Auto-register toggled off',
        });
      }

      // Append ONLY new keys into EMPTY rows of Google Sheet "Environment OpenClaw - LLM"
      const sheetSync = await saveDiscoveriesToGoogleSheetAppendOnly(enriched, assignedAgentIds);
      agenticSteps.push({
        id: 'append-sheet',
        label: 'Save to Google Sheet',
        status: sheetSync.written ? 'completed' : 'needs-setup',
        detail: sheetSync.written
          ? sheetSync.appendedCount > 0
            ? `Appended ${sheetSync.appendedCount} row(s) starting at Row ${sheetSync.targetStartRow}`
            : `All ${sheetSync.skippedExistingCount} already saved (0 overwritten)`
          : `${sheetSync.appendedCount} new row(s) staged at empty Row ${sheetSync.targetStartRow}+`,
      });

      // Update The Reaper stats cleanly
      const harvesterIdx = state.agents.findIndex((a) => a.id === 'ag-harvester');
      if (harvesterIdx !== -1) {
        state.agents[harvesterIdx] = {
          ...state.agents[harvesterIdx],
          model: `${resolvedModel.model}`,
          tasksCompleted: state.agents[harvesterIdx].tasksCompleted + 1,
          lastActive: 'Just now',
        };
      }

      state.freeLlmDiscoveries = enriched;
      // Populate "List of API Discovered" exclusively from this scan's scraped & searched results
      const nowIso = new Date().toISOString();
      state.discoveredApiRows = enriched.map((item, idx) => {
        const safeRefValue =
          item.authScheme === 'none'
            ? `NO_KEY_REQUIRED | ${item.docsUrl || item.endpointUrl}`
            : item.signupUrl
            ? `PENDING_KEY | ${item.signupUrl}`
            : `PENDING_KEY | ${item.endpointUrl}`;
        const scrapedNote = item.pageReachable
          ? `Live${item.pageHttpStatus ? ` HTTP ${item.pageHttpStatus}` : ''}${item.scrapedTitle ? ` (${item.scrapedTitle})` : ''}`
          : 'Unverified docs';
        const description = [
          `${item.name} (${item.provider})`,
          item.freeTierSummary,
          item.rateLimitSummary ? `Limits: ${item.rateLimitSummary}` : '',
          scrapedNote,
        ]
          .filter(Boolean)
          .join(' — ')
          .slice(0, 400);
        return {
          id: idx + 1,
          name_of_apikey: item.envVarName.trim().toUpperCase(),
          api_key_value_masked: safeRefValue.slice(0, 220),
          description,
          hasValue: false,
          updatedAt: nowIso,
        };
      });
      state.freeLlmLastScannedAt = new Date().toLocaleString('en-US', {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
      state.freeLlmLastQuery = focus || 'All free-tier LLM & utility APIs';
      state.freeLlmSources = groundedSources;
      state.freeLlmResolvedModel = resolvedModel;
      state.freeLlmSheetSync = sheetSync;
      state.freeLlmAgenticSteps = agenticSteps;

      logActivity(
        `${agentMeta.name} completed Free LLM scan`,
        `${enriched.length} discovered via ${resolvedModel.keyName} · ${sheetSync.appendedCount} new sheet row(s) (${sheetSync.skippedExistingCount} existing skipped)`,
        'route',
        agentMeta.name
      );
      persistState();

      res.json({
        scannedAt: state.freeLlmLastScannedAt,
        query: state.freeLlmLastQuery,
        discoveries: enriched.map(hydrateDiscovery),
        sources: groundedSources,
        autoRegisteredCount,
        agent: agentMeta,
        resolvedModel,
        sheetSync,
        agenticSteps,
        writeWebhookConfigured: Boolean(state.envSheetConfig.writeWebhookUrl || process.env.GOOGLE_SHEETS_WEBHOOK_URL),
        writeWebhookUrl: state.envSheetConfig.writeWebhookUrl || '',
        discoveredApiRows: state.discoveredApiRows,
        discoveredApisSheetConfig: state.discoveredApisSheetConfig,
      });
    } catch {
      res.status(502).json({
        error: 'Could not complete Free LLM API discovery right now. Please try again.',
      });
    }
  });

  app.post('/api/free-llm-agent/register', async (req: Request, res: Response) => {
    const body = req.body as { discoveryId?: unknown; assignedAgentIds?: unknown };
    const discoveryId = typeof body.discoveryId === 'string' ? body.discoveryId.trim() : '';
    const discovery = state.freeLlmDiscoveries.find((d) => d.id === discoveryId);
    if (!discovery) {
      res.status(404).json({ error: 'Discovered LLM entry not found.' });
      return;
    }

    const assignedAgentIds = Array.isArray(body.assignedAgentIds)
      ? body.assignedAgentIds.filter((id): id is string => typeof id === 'string' && id.trim().length > 0).slice(0, 20)
      : undefined;

    const result = await registerDiscoveryToIntegrations(discovery, assignedAgentIds);
    if (!result.integration) {
      res.status(400).json({ error: result.error || 'Could not register this LLM API.' });
      return;
    }
    const sheetSync = await saveDiscoveriesToGoogleSheetAppendOnly([discovery], assignedAgentIds);
    state.freeLlmSheetSync = sheetSync;
    persistState();
    res.json({
      integration: result.integration,
      alreadyExisted: result.alreadyExisted,
      discovery: hydrateDiscovery(discovery),
      sheetSync,
    });
  });

  app.post('/api/free-llm-agent/register-all', async (req: Request, res: Response) => {
    const body = req.body as { assignedAgentIds?: unknown };
    const assignedAgentIds = Array.isArray(body.assignedAgentIds)
      ? body.assignedAgentIds.filter((id): id is string => typeof id === 'string' && id.trim().length > 0).slice(0, 20)
      : undefined;

    let addedCount = 0;
    for (const discovery of state.freeLlmDiscoveries) {
      const result = await registerDiscoveryToIntegrations(discovery, assignedAgentIds);
      if (result.integration && !result.alreadyExisted) {
        addedCount += 1;
      }
    }
    const sheetSync = await saveDiscoveriesToGoogleSheetAppendOnly(
      state.freeLlmDiscoveries,
      assignedAgentIds
    );
    state.freeLlmSheetSync = sheetSync;
    persistState();
    res.json({
      addedCount,
      discoveries: state.freeLlmDiscoveries.map(hydrateDiscovery),
      sheetSync,
    });
  });

  app.delete('/api/free-llm-agent/:id', (req: Request, res: Response) => {
    const idx = state.freeLlmDiscoveries.findIndex((d) => d.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Discovered LLM entry not found.' });
      return;
    }
    const [removed] = state.freeLlmDiscoveries.splice(idx, 1);
    persistState();
    res.json({ ok: true, id: removed.id });
  });

  // ElFabriX Orb: Real AI instruction answering & multi-agent routing
  app.post('/api/elfabrix/orb', async (req: Request, res: Response) => {
    const apiKey = await ensureGeminiApiKey();
    if (!apiKey) {
      res.status(503).json({
        error: GEMINI_MISSING_ERROR,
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

    const systemInstruction = `You are ElFabriX - The Master, the master agentic orchestrator of the ElFabriX Command Center speaking directly to Project Owner Sir Elmer (Developer & Chief Executive, Asia/Manila).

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

    const withTimeout = <T,>(promise: Promise<T>, ms: number, label: string): Promise<T> =>
      new Promise<T>((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error(`${label} timed out after ${ms}ms`)), ms);
        promise.then(
          (val) => {
            clearTimeout(timer);
            resolve(val);
          },
          (err) => {
            clearTimeout(timer);
            reject(err);
          }
        );
      });

    const resolveGroqApiKey = (): string => {
      const fromEnv = process.env.GROQ_API_KEY?.trim();
      if (fromEnv) return fromEnv;
      const row = state.envRows.find((r) => normalizeSecretKey(r.key || '').startsWith('GROQAPIKEY'));
      if (!row) return '';
      return runtimeEnvRowValues.get(row.no)?.trim() || '';
    };

    const callGroqOrb = async (groqKey: string): Promise<{ raw: string; model: string }> => {
      const models = ['llama-3.3-70b-versatile', 'llama-3.1-8b-instant'];
      let lastErr = 'Groq unavailable';
      for (const model of models) {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 10000);
        try {
          const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${groqKey}`,
            },
            signal: controller.signal,
            body: JSON.stringify({
              model,
              temperature: 0.3,
              response_format: { type: 'json_object' },
              messages: [
                {
                  role: 'system',
                  content: `${systemInstruction}\nReturn ONLY a JSON object with keys: reply (string), assignedAgents (array of "admin"|"finance"|"marketing"|"it"), requiresApproval (boolean), approvalCategory (optional string), actionSummary (string), shouldUpdateAgents (boolean), scheduleAddition (optional object with title, time, kind).`,
                },
                { role: 'user', content: promptText },
              ],
            }),
          });
          if (!res.ok) {
            const errBody = await res.text().catch(() => '');
            lastErr = `Groq ${model} HTTP ${res.status}: ${errBody.slice(0, 160)}`;
            continue;
          }
          const data = (await res.json()) as {
            choices?: Array<{ message?: { content?: string } }>;
          };
          const out = data.choices?.[0]?.message?.content?.trim() || '';
          if (out) return { raw: out, model };
        } catch (err: any) {
          lastErr = err?.message || String(err);
        } finally {
          clearTimeout(timer);
        }
      }
      throw new Error(lastErr);
    };

    const groqKey = resolveGroqApiKey();
    const geminiTimeoutMs = groqKey ? 5500 : 20000;
    const ai = getGeminiClient(apiKey);
    const runGeminiCall = async () =>
      withTimeout(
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
        }),
        geminiTimeoutMs,
        'Gemini Orb'
      );

    const callCohereOrb = async (cohereKey: string): Promise<{ raw: string; model: string }> => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 10000);
      try {
        const res = await fetch('https://api.cohere.com/v2/chat', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${cohereKey}`,
          },
          signal: controller.signal,
          body: JSON.stringify({
            model: 'command-a-03-2025',
            messages: [
              {
                role: 'system',
                content: `${systemInstruction}\nReturn ONLY a raw JSON object (no markdown fences) with keys: reply, assignedAgents, requiresApproval, actionSummary, shouldUpdateAgents.`,
              },
              { role: 'user', content: promptText },
            ],
          }),
        });
        if (!res.ok) {
          throw new Error(`Cohere HTTP ${res.status}`);
        }
        const data = (await res.json()) as {
          message?: { content?: Array<{ text?: string }> };
        };
        const out = (data.message?.content ?? []).map((b) => b.text || '').join('').trim();
        const cleaned = out.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
        if (!cleaned) throw new Error('Cohere returned empty text');
        return { raw: cleaned, model: 'command-a-03-2025' };
      } finally {
        clearTimeout(timer);
      }
    };

    const resolveCohereApiKey = (): string => {
      const fromEnv = process.env.COHERE_API_KEY?.trim();
      if (fromEnv) return fromEnv;
      const row = state.envRows.find((r) => normalizeSecretKey(r.key || '').startsWith('COHEREAPIKEY'));
      if (!row) return '';
      return runtimeEnvRowValues.get(row.no)?.trim() || '';
    };

    const cohereKey = resolveCohereApiKey();
    const runFastFallback = async (): Promise<{ raw: string; source: 'groq' | 'cohere'; model: string }> => {
      const errs: string[] = [];
      if (groqKey) {
        try {
          const g = await callGroqOrb(groqKey);
          return { raw: g.raw, source: 'groq', model: g.model };
        } catch (err: any) {
          errs.push(`groq: ${err?.message || err}`);
        }
      }
      if (cohereKey) {
        try {
          const c = await callCohereOrb(cohereKey);
          return { raw: c.raw, source: 'cohere', model: c.model };
        } catch (err: any) {
          errs.push(`cohere: ${err?.message || err}`);
        }
      }
      throw new Error(errs.join(' | ') || 'No fast fallback provider configured');
    };

    try {
      let rawJson = '';
      let usedSource: 'gemini' | 'groq' | 'cohere' = 'gemini';
      let usedModel = 'gemini-helium';

      try {
        const interaction = await runGeminiCall();
        rawJson = interaction.output_text?.trim() || '';
      } catch (firstErr: any) {
        if (groqKey || cohereKey) {
          try {
            const fb = await runFastFallback();
            rawJson = fb.raw;
            usedSource = fb.source;
            usedModel = fb.model;
          } catch (fbErr: any) {
            throw new Error(`timeout_and_fallback: ${fbErr?.message || firstErr?.message}`);
          }
        } else {
          throw firstErr;
        }
      }

      if (!rawJson && (groqKey || cohereKey) && usedSource === 'gemini') {
        const fb = await runFastFallback();
        rawJson = fb.raw;
        usedSource = fb.source;
        usedModel = fb.model;
      }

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
        source: usedSource,
        model: usedModel,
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
      const rawErrMsg = String(err?.message || '');
      const isTimeout = rawErrMsg.toLowerCase().includes('timed out');
      const message = isTimeout
        ? 'The AI response took too long. Please try again.'
        : status === 403 || status === 400
          ? 'Could not reach Gemini with the current API key. Please check Settings → API Integrations.'
          : status === 429
            ? 'AI rate limit reached. Please wait a moment and try again.'
            : rawErrMsg.startsWith('timeout_and_fallback:')
              ? `All AI providers failed (${rawErrMsg.slice(22, 220)}).`
              : 'Unable to reach the ElFabriX Orb AI service right now. Please try again.';
      res.status(status >= 400 && status < 600 ? status : 502).json({ error: message });
    }
  });

  // ALStein: Direct messaging endpoint with real multi-provider AI replies
  app.post('/api/alstein/message', async (req: Request, res: Response) => {
    const body = req.body as {
      message?: unknown;
      language?: unknown;
      viaVoice?: unknown;
      history?: unknown;
      operatorName?: unknown;
    };

    const messageText = typeof body.message === 'string' ? body.message.trim() : '';
    if (!messageText || messageText.length > 4000) {
      res.status(400).json({ error: 'Please enter a message between 1 and 4,000 characters.' });
      return;
    }

    const validLanguages = new Set(['English', 'Filipino', 'Taglish']);
    const language =
      typeof body.language === 'string' && validLanguages.has(body.language)
        ? body.language
        : 'Taglish';
    const viaVoice = Boolean(body.viaVoice);
    const operatorName =
      typeof body.operatorName === 'string' && body.operatorName.trim()
        ? body.operatorName.trim().slice(0, 60)
        : 'Sir Elmer';

    const rawHistory = Array.isArray(body.history) ? body.history.slice(-10) : [];
    const safeHistory = rawHistory
      .filter((item): item is { role: string; text: string } => {
        if (!item || typeof item !== 'object') return false;
        const rec = item as Record<string, unknown>;
        return (
          (rec.role === 'user' || rec.role === 'assistant' || rec.role === 'orb' || rec.role === 'alstein') &&
          typeof rec.text === 'string' &&
          rec.text.trim().length > 0
        );
      })
      .map((item) => ({
        role: item.role === 'user' ? 'user' : 'assistant',
        text: item.text.trim().slice(0, 1200),
      }));

    const apiKey = await ensureGeminiApiKey();
    const resolveAlsteinGroqKey = (): string => {
      const fromEnv = process.env.GROQ_API_KEY?.trim();
      if (fromEnv) return fromEnv;
      const row = state.envRows.find((r) => normalizeSecretKey(r.key || '').startsWith('GROQAPIKEY'));
      return row ? runtimeEnvRowValues.get(row.no)?.trim() || '' : '';
    };
    const resolveAlsteinCohereKey = (): string => {
      const fromEnv = process.env.COHERE_API_KEY?.trim();
      if (fromEnv) return fromEnv;
      const row = state.envRows.find((r) => normalizeSecretKey(r.key || '').startsWith('COHEREAPIKEY'));
      return row ? runtimeEnvRowValues.get(row.no)?.trim() || '' : '';
    };

    const groqKey = resolveAlsteinGroqKey();
    const cohereKey = resolveAlsteinCohereKey();

    if (!apiKey && !groqKey && !cohereKey) {
      res.status(503).json({
        error: 'No AI provider API key is configured for ALStein. Please configure Gemini, Groq, or Cohere in Settings → API Integrations.',
      });
      return;
    }

    const systemInstruction = `You are ALStein, a sharp, warm, and resourceful AI messaging partner inside the ElFabriX Command Center assisting ${operatorName}.

Response rules:
1. Language: Reply naturally in ${language}.
2. Style: Keep responses clear, helpful, conversational, and direct (2 to 4 concise sentences unless ${operatorName} asks for detail, code, or a structured breakdown).${viaVoice ? ' Avoid markdown bullets, backticks, or asterisks so the reply reads smoothly aloud.' : ''}
3. Identity: You are ALStein — answer directly as yourself in the first person, never pretend to have performed unexecuted external actions (sending emails, modifying files, deploying, or buying anything), and be honest if you lack live data for a question.`;

    const conversationTranscript = safeHistory.length
      ? safeHistory
          .map((m) => `${m.role === 'user' ? operatorName : 'ALStein'}: ${m.text}`)
          .join('\n')
      : '';
    const promptText = [
      conversationTranscript ? `CONVERSATION SO FAR:\n${conversationTranscript}` : '',
      `${operatorName}: ${messageText}`,
    ]
      .filter(Boolean)
      .join('\n\n');

    const withTimeout = <T,>(promise: Promise<T>, ms: number, label: string): Promise<T> =>
      new Promise<T>((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error(`${label} timed out after ${ms}ms`)), ms);
        promise.then(
          (val) => {
            clearTimeout(timer);
            resolve(val);
          },
          (err) => {
            clearTimeout(timer);
            reject(err);
          }
        );
      });

    const callGroq = async (): Promise<{ reply: string; model: string }> => {
      const models = ['llama-3.3-70b-versatile', 'llama-3.1-8b-instant'];
      let lastErr = 'Groq unavailable';
      for (const model of models) {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 12000);
        try {
          const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${groqKey}`,
            },
            signal: controller.signal,
            body: JSON.stringify({
              model,
              temperature: 0.5,
              messages: [
                { role: 'system', content: systemInstruction },
                ...safeHistory.map((m) => ({
                  role: m.role === 'user' ? 'user' : 'assistant',
                  content: m.text,
                })),
                { role: 'user', content: messageText },
              ],
            }),
          });
          if (!response.ok) {
            lastErr = `Groq ${model} HTTP ${response.status}`;
            continue;
          }
          const data = (await response.json()) as {
            choices?: Array<{ message?: { content?: string } }>;
          };
          const replyText = data.choices?.[0]?.message?.content?.trim() || '';
          if (replyText) return { reply: replyText, model };
        } catch (err: any) {
          lastErr = err?.message || String(err);
        } finally {
          clearTimeout(timer);
        }
      }
      throw new Error(lastErr);
    };

    const callCohere = async (): Promise<{ reply: string; model: string }> => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 12000);
      try {
        const response = await fetch('https://api.cohere.com/v2/chat', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${cohereKey}`,
          },
          signal: controller.signal,
          body: JSON.stringify({
            model: 'command-a-03-2025',
            messages: [
              { role: 'system', content: systemInstruction },
              ...safeHistory.map((m) => ({
                role: m.role === 'user' ? 'user' : 'assistant',
                content: m.text,
              })),
              { role: 'user', content: messageText },
            ],
          }),
        });
        if (!response.ok) {
          throw new Error(`Cohere HTTP ${response.status}`);
        }
        const data = (await response.json()) as {
          message?: { content?: Array<{ text?: string }> };
        };
        const replyText = (data.message?.content ?? []).map((b) => b.text || '').join('').trim();
        if (!replyText) throw new Error('Cohere returned empty text');
        return { reply: replyText, model: 'command-a-03-2025' };
      } finally {
        clearTimeout(timer);
      }
    };

    const errors: string[] = [];
    let reply = '';
    let usedSource: 'gemini' | 'groq' | 'cohere' = 'gemini';
    let usedModel = 'gemini-helium';

    if (apiKey) {
      try {
        const ai = getGeminiClient(apiKey);
        const timeoutMs = groqKey || cohereKey ? 6500 : 20000;
        const interaction = await withTimeout(
          ai.interactions.create({
            model: 'gemini-helium',
            system_instruction: systemInstruction,
            input: promptText,
            generation_config: { thinking_level: 'low' },
            store: false,
          }),
          timeoutMs,
          'Gemini ALStein'
        );
        reply = interaction.output_text?.trim() || '';
      } catch (err: any) {
        errors.push(`gemini: ${err?.message || String(err)}`);
      }
    }

    if (!reply && groqKey) {
      try {
        const g = await callGroq();
        reply = g.reply;
        usedSource = 'groq';
        usedModel = g.model;
      } catch (err: any) {
        errors.push(`groq: ${err?.message || String(err)}`);
      }
    }

    if (!reply && cohereKey) {
      try {
        const c = await callCohere();
        reply = c.reply;
        usedSource = 'cohere';
        usedModel = c.model;
      } catch (err: any) {
        errors.push(`cohere: ${err?.message || String(err)}`);
      }
    }

    if (!reply) {
      res.status(502).json({
        error: `ALStein could not reach an AI provider right now (${errors.join(' | ').slice(0, 220)}).`,
      });
      return;
    }

    const safeReply = reply.slice(0, 3000);
    logActivity('ALStein replied', messageText.slice(0, 120), 'route', 'ALStein');
    persistState();

    res.json({
      ok: true,
      reply: safeReply,
      source: usedSource,
      model: usedModel,
      sender: 'ALStein',
      timestamp: new Date().toISOString(),
    });
  });

  // ElFabriX Orb: Audio transcription fallback for browsers without Web Speech API
  app.post(
    '/api/elfabrix/orb/transcribe',
    express.json({ limit: '8mb' }),
    async (req: Request, res: Response) => {
      const apiKey = await ensureGeminiApiKey();
      if (!apiKey) {
        res.status(503).json({
          error: GEMINI_MISSING_ERROR,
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
    const apiKey = await ensureGeminiApiKey();
    if (!apiKey) {
      res.status(503).json({ error: GEMINI_MISSING_ERROR });
      return;
    }

    const body = req.body as { text?: unknown; language?: unknown; voice?: unknown };
    const text = typeof body.text === 'string' ? body.text.trim().slice(0, 1200) : '';
    if (!text) {
      res.status(400).json({ error: 'Missing text to speak.' });
      return;
    }

    const allowedVoices = new Set(['Kore', 'Puck', 'Charon', 'Fenrir', 'Zephyr']);
    const requestedVoice = typeof body.voice === 'string' ? body.voice.trim() : '';
    const voice = allowedVoices.has(requestedVoice) ? requestedVoice : 'Kore';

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
                style:
                  body.language === 'Taglish'
                    ? 'Calm, confident, natural Filipino-English executive assistant tone'
                    : 'Calm, confident, executive assistant tone',
              },
            ],
          },
        ],
        response_format: { type: 'audio' },
        generation_config: {
          speech_config: [
            {
              language: langCode,
              voice,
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
        voice,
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

  // Personal Accounts (persisted to data/elfabrix-openclaw-state.json)
  const inferServerAccountType = (name: string, url: string): string => {
    const raw = `${name} ${url}`.toLowerCase().trim();
    if (!raw) return 'Web Account';
    if (/\b(github|gitlab|bitbucket|codeberg|gitea)\b/.test(raw)) return 'Code & DevOps';
    if (/\b(vercel|netlify|hostinger|cloudflare|render\.com|railway\.app|digitalocean|fly\.io|heroku|godaddy|namecheap)\b/.test(raw)) return 'Hosting & Cloud';
    if (/\b(aws\.amazon|console\.cloud\.google|azure|gcp|linode)\b/.test(raw)) return 'Cloud Infrastructure';
    if (/\b(openai|anthropic|claude|gemini|groq|mistral|openrouter|huggingface|hugging face|deepseek|ollama|cohere|perplexity|together|nvidia)\b/.test(raw)) return 'AI & LLM Platform';
    if (/\b(gmail|google workspace|drive\.google|docs\.google|sheets\.google|calendar\.google|google\.com)\b/.test(raw)) return 'Google Workspace';
    if (/\b(linkedin)\b/.test(raw)) return 'Professional Network';
    if (/\b(twitter|x\.com|facebook|instagram|tiktok|youtube|reddit|threads\.net|bluesky|pinterest)\b/.test(raw)) return 'Social Media';
    if (/\b(telegram|t\.me|discord|slack|whatsapp|messenger|signal|zoom|teams\.microsoft)\b/.test(raw)) return 'Messaging & Community';
    if (/\b(stripe|paypal|wise|payoneer|gcash|maya|square|paddle|lemonsqueezy)\b/.test(raw)) return 'Payments & Billing';
    if (/\b(supabase|firebase|mongodb|planetscale|neon\.tech|redis|pinecone|turso)\b/.test(raw)) return 'Database & Backend';
    if (/\b(notion|linear|figma|jira|trello|asana|clickup|airtable|miro|canva)\b/.test(raw)) return 'Productivity & Design';
    if (/\b(shopify|amazon|woocommerce|etsy|ebay|lazada|shopee)\b/.test(raw)) return 'E-Commerce';
    if (/\b(mail|outlook|yahoo|proton|resend|sendgrid|postmark|mailgun)\b/.test(raw)) return 'Email Service';
    return 'Web Account';
  };

  const normalizeAccountUrl = (input: string): string | null => {
    const trimmed = input.trim();
    if (!trimmed) return '';
    const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    try {
      const parsed = new URL(candidate);
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
      return parsed.toString();
    } catch {
      return null;
    }
  };

  const verifyAccountConnected = async (
    name: string,
    normalizedUrl: string
  ): Promise<'Connected' | 'Not Connected'> => {
    if (normalizedUrl) {
      const safeUrl = await validatePublicHttpsUrl(normalizedUrl);
      if (!safeUrl) return 'Not Connected';

      const probe = async (method: 'HEAD' | 'GET') => {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 5000);
        try {
          const response = await fetch(safeUrl.toString(), {
            method,
            redirect: 'manual',
            headers: { 'User-Agent': 'ElFabriX-AccountCheck/1.0' },
            signal: controller.signal,
          });
          clearTimeout(timer);
          return response.status;
        } catch {
          clearTimeout(timer);
          return null;
        }
      };

      let httpStatus = await probe('HEAD');
      if (httpStatus === null || httpStatus === 405 || httpStatus === 403) {
        httpStatus = await probe('GET');
      }
      if (httpStatus !== null && httpStatus >= 200 && httpStatus < 400) {
        return 'Connected';
      }
      if (httpStatus === 401 || httpStatus === 403 || httpStatus === 405) {
        return 'Connected';
      }
      return 'Not Connected';
    }

    // No URL provided: check if a matching API integration has its secret configured
    const lowered = name.toLowerCase().trim();
    const matchedIntegration = state.apiIntegrations.find((item) => {
      const itemName = item.name.toLowerCase();
      return itemName.includes(lowered) || lowered.includes(itemName.replace(/\s+api$/i, ''));
    });
    if (matchedIntegration) {
      const hydrated = hydrateIntegration(matchedIntegration);
      return hydrated.secretConfigured ? 'Connected' : 'Not Connected';
    }
    return 'Not Connected';
  };

  const formatEnvKeyLabel = (rawKey: string): string => {
    const acronyms: Record<string, string> = {
      API: 'API',
      URL: 'URL',
      ID: 'ID',
      LLM: 'LLM',
      NIM: 'NIM',
      JWKS: 'JWKS',
      HF: 'HF',
      FREELLMAPI: 'FreeLLMAPI',
      BLAZEAPI: 'BlazeAPI',
      NVDIA: 'NVIDIA',
      NVIDIA: 'NVIDIA',
    };
    return rawKey
      .split('_')
      .filter(Boolean)
      .map((part) => {
        const trailingDigits = part.match(/^([A-Z]+)(\d+)$/);
        if (trailingDigits) {
          const [, word, num] = trailingDigits;
          const mapped = acronyms[word] || word.charAt(0) + word.slice(1).toLowerCase();
          return `${mapped} ${num}`;
        }
        return acronyms[part] || part.charAt(0) + part.slice(1).toLowerCase();
      })
      .join(' ');
  };

  app.get('/api/secrets/status', (_req: Request, res: Response) => {
    const entries = state.envRows
      .filter((row) => row.key.trim().length > 0)
      .sort((a, b) => a.no - b.no)
      .map((row) => {
        const upperKey = row.key.trim().toUpperCase();
        const configured = Boolean(row.hasValue || process.env[upperKey]?.trim());
        return {
          no: row.no,
          key: upperKey,
          label: formatEnvKeyLabel(upperKey),
          configured,
          connected: Boolean(row.connected),
        };
      });
    res.json({
      secrets: entries,
      syncedFrom: 'API Integrations',
      total: entries.length,
      configuredCount: entries.filter((e) => e.configured).length,
    });
  });

  let refConfigRepoCache: {
    fetchedAt: number;
    fullName: string;
    htmlUrl: string;
    defaultBranch: string;
    visibility: string;
    description: string;
    updatedAt: string;
    latestCommit: string;
    repoSynced: boolean;
  } | null = null;

  app.get('/api/reference-config', async (req: Request, res: Response) => {
    const forceRefresh = req.query.refresh === '1';
    const REPO_SLUG = 'Elmer279/ElFabriX-OpenClaw';
    const REPO_URL = `https://github.com/${REPO_SLUG}`;

    let repoMeta = refConfigRepoCache;
    if (forceRefresh || !repoMeta || Date.now() - repoMeta.fetchedAt > 5 * 60 * 1000) {
      const token = resolveNamedSecret(['GITHUB_TOKEN', 'GITHUB_API_KEY', 'GITHUB_PAT']);
      const headers: Record<string, string> = {
        Accept: 'application/vnd.github+json',
        'User-Agent': 'ElFabriX-OpenClaw/1.0',
      };
      if (token) headers.Authorization = `Bearer ${token}`;

      let fullName = REPO_SLUG;
      let htmlUrl = REPO_URL;
      let defaultBranch = 'main';
      let visibility = 'public';
      let description = 'Agent Automation';
      let updatedAt = '';
      let latestCommit = '';
      let repoSynced = false;

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5000);
      try {
        const ghRes = await fetch(`https://api.github.com/repos/${REPO_SLUG}`, {
          headers,
          signal: controller.signal,
        });
        if (ghRes.ok) {
          const data = (await ghRes.json()) as {
            full_name?: string;
            html_url?: string;
            default_branch?: string;
            visibility?: string;
            description?: string | null;
            updated_at?: string;
          };
          fullName = typeof data.full_name === 'string' && data.full_name ? data.full_name : REPO_SLUG;
          htmlUrl = typeof data.html_url === 'string' && data.html_url ? data.html_url : REPO_URL;
          defaultBranch = typeof data.default_branch === 'string' && data.default_branch ? data.default_branch : 'main';
          visibility = typeof data.visibility === 'string' && data.visibility ? data.visibility : 'public';
          description = typeof data.description === 'string' ? data.description : '';
          updatedAt = typeof data.updated_at === 'string' ? data.updated_at : '';
          repoSynced = true;
        }
        const commitRes = await fetch(
          `https://api.github.com/repos/${REPO_SLUG}/commits/${encodeURIComponent(defaultBranch)}`,
          { headers, signal: controller.signal }
        );
        if (commitRes.ok) {
          const cData = (await commitRes.json()) as {
            sha?: string;
            commit?: { message?: string; committer?: { date?: string } };
          };
          if (typeof cData.sha === 'string' && cData.sha.length >= 7) {
            const firstLine = (cData.commit?.message || '').split('\n')[0].trim().slice(0, 80);
            latestCommit = firstLine ? `${cData.sha.slice(0, 7)} — ${firstLine}` : cData.sha.slice(0, 7);
          }
        }
      } catch {
        // Gracefully fall back to local defaults when offline or rate-limited
      } finally {
        clearTimeout(timer);
      }

      repoMeta = {
        fetchedAt: Date.now(),
        fullName,
        htmlUrl,
        defaultBranch,
        visibility,
        description,
        updatedAt,
        latestCommit,
        repoSynced,
      };
      refConfigRepoCache = repoMeta;
    }

    let fbConfig: {
      projectId?: string;
      authDomain?: string;
      storageBucket?: string;
      messagingSenderId?: string;
      appId?: string;
      oAuthClientId?: string;
    } = {};
    try {
      const fbPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
      if (fs.existsSync(fbPath)) {
        fbConfig = JSON.parse(fs.readFileSync(fbPath, 'utf-8')) as typeof fbConfig;
      }
    } catch {
      // ignore read errors
    }

    let appVersion = '0.0.0';
    let appName = 'OpenClaw Multi-Agent Dashboard';
    try {
      const pkgPath = path.resolve(process.cwd(), 'package.json');
      if (fs.existsSync(pkgPath)) {
        const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf-8')) as { version?: string };
        if (typeof pkg.version === 'string' && pkg.version) appVersion = pkg.version;
      }
      const metaPath = path.resolve(process.cwd(), 'metadata.json');
      if (fs.existsSync(metaPath)) {
        const meta = JSON.parse(fs.readFileSync(metaPath, 'utf-8')) as { name?: string };
        if (typeof meta.name === 'string' && meta.name) appName = meta.name;
      }
    } catch {
      // ignore read errors
    }

    const supabaseUrl = getSupabaseUrl();
    const sheetId = extractGoogleSpreadsheetId(
      state.envSheetConfig.spreadsheetUrl ||
        state.accountsSheetConfig.spreadsheetUrl ||
        state.operatorProfileSyncConfig.spreadsheetUrl ||
        ''
    );
    const sheetTitle = state.envSheetConfig.title || 'Environment OpenClaw - LLM';
    const sheetTabs = Array.from(
      new Set(
        [
          state.envSheetConfig.tabName,
          state.operatorProfileSyncConfig.tabName,
          state.accountsSheetConfig.tabName,
        ].filter(Boolean)
      )
    );

    const rows: Array<{ label: string; value: string }> = [
      { label: 'GitHub Repository', value: `${repoMeta.fullName} (${repoMeta.defaultBranch} · ${repoMeta.visibility})` },
      { label: 'Repository Description', value: repoMeta.description || appName },
      ...(repoMeta.latestCommit
        ? [{ label: 'Latest Commit', value: repoMeta.latestCommit }]
        : []),
      { label: 'Google Cloud / Firebase Project', value: fbConfig.projectId || 'Not configured' },
      { label: 'Auth Domain', value: fbConfig.authDomain || 'Not configured' },
      { label: 'Storage Bucket', value: fbConfig.storageBucket || 'Not configured' },
      { label: 'Messaging Sender ID', value: fbConfig.messagingSenderId || 'Not configured' },
      { label: 'Firebase App ID', value: fbConfig.appId || 'Not configured' },
      { label: 'Google OAuth Client ID', value: fbConfig.oAuthClientId || 'Not configured' },
      { label: 'Supabase Project URL', value: `${supabaseUrl} (tables: Account, ElFabriX Operator Profile & Government IDs, LLM, List of API Discovered)` },
      {
        label: 'Google Sheet Source',
        value: sheetId
          ? `${sheetTitle} · ${sheetId} (tabs: ${sheetTabs.join(', ')})`
          : sheetTitle,
      },
      { label: 'Remote Sync Endpoint', value: process.env.OPENCLAW_STORAGE_SYNC_URL?.trim() || DEFAULT_REMOTE_STORAGE_URL },
      { label: 'Local State Store', value: `data/elfabrix-openclaw-state.json (app v${appVersion})` },
      {
        label: 'Private Secrets (env only)',
        value: 'GEMINI_API_KEY, SUPABASE_SECRET_KEY, GITHUB_TOKEN, HOSTINGER_API_TOKEN, OPENCLAW_GATEWAY_TOKEN (never stored in code)',
      },
    ];

    res.json({
      repoSlug: repoMeta.fullName,
      repoUrl: repoMeta.htmlUrl,
      defaultBranch: repoMeta.defaultBranch,
      visibility: repoMeta.visibility,
      updatedAt: repoMeta.updatedAt,
      repoSynced: repoMeta.repoSynced,
      projectId: fbConfig.projectId || '',
      supabaseUrl,
      sheetUrl:
        state.envSheetConfig.spreadsheetUrl ||
        state.accountsSheetConfig.spreadsheetUrl ||
        'https://docs.google.com/spreadsheets/d/15NXKc87QVE-kXrPnx4UX-jlU-xU7n_YNOUGLgM6yUSg/edit',
      rows,
      syncedAt: new Date(repoMeta.fetchedAt).toISOString(),
    });
  });

  app.post('/api/personal-accounts/check-url', async (req: Request, res: Response) => {
    const body = req.body as { name?: unknown; url?: unknown };
    const name = typeof body.name === 'string' ? body.name.trim().slice(0, 100) : '';
    const rawUrl = typeof body.url === 'string' ? body.url.trim().slice(0, 300) : '';
    const normalizedUrl = normalizeAccountUrl(rawUrl);
    if (normalizedUrl === null) {
      res.status(400).json({ error: 'Provide a valid http(s) URL/Link.' });
      return;
    }
    const status = await verifyAccountConnected(name, normalizedUrl);
    res.json({ status });
  });

  const parseAccountsCsv = (
    csvText: string
  ): {
    rows: Array<{
      no: number;
      platform: string;
      platformName: string;
      username: string;
      hasPassword: boolean;
      link: string;
      status: string;
    }>;
    hasPasswordColumn: boolean;
    blankRowCount: number;
  } | null => {
    const lines = csvText
      .replace(/^\uFEFF/, '')
      .replace(/\r\n/g, '\n')
      .replace(/\r/g, '\n')
      .split('\n')
      .filter((line) => line.trim().length > 0);
    if (lines.length === 0) return null;

    const headers = parseCsvLineServer(lines[0]).map(normalizeHeaderKey);
    const hasAccountHeaders = headers.some(
      (h) =>
        h === 'platform' ||
        h === 'name_or_description' ||
        h === 'description' ||
        h === 'name_of_platform' ||
        h === 'platform_name' ||
        h === 'username' ||
        h === 'password' ||
        h === 'link' ||
        h === 'url'
    );
    if (!hasAccountHeaders) return null;

    const idxOf = (names: string[]): number => headers.findIndex((h) => names.includes(h));
    const noIdx = idxOf(['no', 'id']);
    const platformIdx = idxOf(['platform', 'account', 'service']);
    const platformNameIdx = idxOf([
      'name_or_description',
      'name_description',
      'description',
      'name_of_platform',
      'platform_name',
      'name',
      'account_name',
      'page_name',
      'group_name',
      'title',
    ]);
    const usernameIdx = idxOf(['username', 'user', 'email', 'login']);
    const passwordIdx = idxOf(['password', 'pass', 'pwd']);
    const linkIdx = idxOf(['link', 'url', 'website']);
    const statusIdx = idxOf(['status', 'state']);

    const cleanCell = (cols: string[], idx: number, maxLen: number): string => {
      if (idx < 0) return '';
      const val = (cols[idx] || '').trim();
      if (!val || isSheetFormulaError(val)) return '';
      return val.slice(0, maxLen);
    };

    const rows: Array<{
      no: number;
      platform: string;
      platformName: string;
      username: string;
      hasPassword: boolean;
      link: string;
      status: string;
    }> = [];
    let blankRowCount = 0;

    for (let i = 1; i < lines.length; i++) {
      const cols = parseCsvLineServer(lines[i]);
      const rawNo = cleanCell(cols, noIdx, 12);
      const parsedNo = Number(rawNo.replace(/[^0-9]/g, ''));
      const no = Number.isInteger(parsedNo) && parsedNo >= 1 && parsedNo <= 10000 ? parsedNo : i;

      const platform = cleanCell(cols, platformIdx, 60);
      const platformName = cleanCell(cols, platformNameIdx, 120);
      const username = cleanCell(cols, usernameIdx, 120);
      // Only check presence — never store, log, or return plaintext sheet passwords
      const hasPassword = cleanCell(cols, passwordIdx, 256).length > 0;
      const link = cleanCell(cols, linkIdx, 300);
      const status = cleanCell(cols, statusIdx, 40);

      if (!platform && !platformName && !username && !hasPassword && !link && !status) {
        if (rawNo) blankRowCount++;
        continue;
      }

      rows.push({
        no,
        platform: platform || 'Account',
        platformName,
        username,
        hasPassword,
        link,
        status,
      });
    }

    return { rows, hasPasswordColumn: passwordIdx >= 0, blankRowCount };
  };

  const inferServerPlatform = (hint: string, username: string, link: string): string => {
    const emailDomain = username.includes('@') ? username.split('@')[1] || '' : '';
    const combined = `${hint} ${link} ${emailDomain}`.toLowerCase().trim();
    const patterns: Array<[RegExp, string]> = [
      [/\bgithub\b/, 'GitHub'],
      [/\bgitlab\b/, 'GitLab'],
      [/\bbitbucket\b/, 'Bitbucket'],
      [/\bconsole\.firebase\.google|\bfirebase\b/, 'Firebase'],
      [/\bconsole\.cloud\.google|\bgcp\b|\bgoogle cloud\b/, 'Google Cloud'],
      [/\bdrive\.google\b|\bgoogle drive\b/, 'Google Drive'],
      [/\bsheets\.google\b|\bgoogle sheets?\b/, 'Google Sheets'],
      [/\bdocs\.google\b|\bgoogle docs?\b/, 'Google Docs'],
      [/\bgmail\b|\bmail\.google\b/, 'Gmail'],
      [/\bnotebooklm\b/, 'Notebook LM'],
      [/\bgoogle\.com\b|\bgoogle\b/, 'Google'],
      [/\bsupabase\b/, 'Supabase'],
      [/\bmongodb\b/, 'MongoDB'],
      [/\bvercel\b/, 'Vercel'],
      [/\bnetlify\b/, 'Netlify'],
      [/\bhostinger\b/, 'Hostinger'],
      [/\bcloudflare\b/, 'Cloudflare'],
      [/\bopenai\b|\bchatgpt\b/, 'OpenAI'],
      [/\banthropic\b|\bclaude\b/, 'Anthropic'],
      [/\bgemini\b/, 'Gemini'],
      [/\bgroq\b/, 'Groq'],
      [/\bmistral\b/, 'Mistral'],
      [/\bopenrouter\b/, 'OpenRouter'],
      [/\bhuggingface\b|\bhugging face\b/, 'Hugging Face'],
      [/\bdeepseek\b/, 'DeepSeek'],
      [/\bollama\b/, 'Ollama'],
      [/\bcohere\b/, 'Cohere'],
      [/\bnvidia\b/, 'NVIDIA'],
      [/\blinkedin\b/, 'LinkedIn'],
      [/\btwitter\b|\bx\.com\b/, 'X (Twitter)'],
      [/\bfacebook\b/, 'Facebook'],
      [/\binstagram\b/, 'Instagram'],
      [/\btiktok\b/, 'TikTok'],
      [/\byoutube\b/, 'YouTube'],
      [/\btelegram\b|\bt\.me\b/, 'Telegram'],
      [/\bdiscord\b/, 'Discord'],
      [/\bslack\b/, 'Slack'],
      [/\bstripe\b/, 'Stripe'],
      [/\bpaypal\b/, 'PayPal'],
      [/\bnotion\b/, 'Notion'],
      [/\bfigma\b/, 'Figma'],
      [/\bcanva\b/, 'Canva'],
      [/\boutlook\b|\blive\.com\b|\bhotmail\b/, 'Outlook'],
      [/\byahoo\b/, 'Yahoo'],
      [/\bproton\b/, 'Proton'],
    ];
    for (const [re, label] of patterns) {
      if (re.test(combined)) return label;
    }
    const hostSource = link.trim() || (emailDomain ? `https://${emailDomain}` : '');
    if (hostSource) {
      try {
        const parsed = new URL(/^https?:\/\//i.test(hostSource) ? hostSource : `https://${hostSource}`);
        const host = parsed.hostname
          .toLowerCase()
          .replace(/^(www|app|console|api|auth|accounts|mail|portal|dashboard)\./, '');
        const core = host.split('.')[0] || '';
        if (core) {
          return core
            .replace(/[-_]+/g, ' ')
            .replace(/\b\w/g, (c) => c.toUpperCase())
            .slice(0, 60);
        }
      } catch {
        // ignore malformed URL
      }
    }
    return hint.trim().slice(0, 60) || 'Web Platform';
  };

  const syncAccountsFromGoogleSheet = async (options?: {
    spreadsheetUrl?: string;
    tabName?: string;
    title?: string;
    autoSyncSheet?: boolean;
  }): Promise<
    | { ok: true; fetchedCount: number; blankRowCount: number; message: string }
    | { ok: false; status: number; error: string }
  > => {
    const rawUrl = options?.spreadsheetUrl?.trim()
      ? options.spreadsheetUrl.trim().slice(0, 400)
      : state.accountsSheetConfig.spreadsheetUrl || state.envSheetConfig.spreadsheetUrl;
    const tabName = options?.tabName?.trim()
      ? options.tabName.trim().slice(0, 120)
      : state.accountsSheetConfig.tabName || 'Account';
    const title = options?.title?.trim()
      ? options.title.trim().slice(0, 120)
      : state.accountsSheetConfig.title || 'Environment OpenClaw - LLM';

    const spreadsheetId = extractGoogleSpreadsheetId(rawUrl);
    if (!spreadsheetId) {
      return {
        ok: false,
        status: 400,
        error: 'Provide a valid full Google Sheet URL (https://docs.google.com/spreadsheets/d/...) or spreadsheet ID.',
      };
    }

    const normalizedUrl = rawUrl.startsWith('https://')
      ? rawUrl
      : `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`;

    const isPublishedUrl = /\/spreadsheets\/d\/e\//.test(normalizedUrl);
    let fetchResult: { ok: true; text: string } | { ok: false; status: number; message: string };
    if (isPublishedUrl) {
      const pubUrl = new URL(normalizedUrl);
      pubUrl.searchParams.set('output', 'csv');
      fetchResult = await fetchGoogleSheetCsvSafe(pubUrl.toString());
    } else {
      const gvizUrl = `https://docs.google.com/spreadsheets/d/${encodeURIComponent(spreadsheetId)}/gviz/tq?tqx=out:csv&sheet=${encodeURIComponent(tabName)}`;
      fetchResult = await fetchGoogleSheetCsvSafe(gvizUrl);
    }

    if (!fetchResult.ok) {
      state.accountsSheetConfig = {
        ...state.accountsSheetConfig,
        title,
        tabName,
        spreadsheetUrl: normalizedUrl,
        sheetSynced: false,
        lastSheetSyncMessage: fetchResult.message,
        ...(typeof options?.autoSyncSheet === 'boolean'
          ? { autoSyncSheet: options.autoSyncSheet }
          : {}),
      };
      persistState();
      return {
        ok: false,
        status: fetchResult.status >= 400 && fetchResult.status < 600 ? fetchResult.status : 502,
        error: fetchResult.message,
      };
    }

    const parsed = parseAccountsCsv(fetchResult.text);
    if (!parsed) {
      const emptyMsg = `Connected to "${title}", but could not find expected id | platform | name_or_description | username | password | link | status headers in tab "${tabName}".`;
      state.accountsSheetConfig = {
        ...state.accountsSheetConfig,
        title,
        tabName,
        spreadsheetUrl: normalizedUrl,
        sheetSynced: false,
        lastSheetSyncMessage: emptyMsg,
      };
      persistState();
      return { ok: false, status: 422, error: emptyMsg };
    }

    const nowIso = new Date().toISOString();
    const existingById = new Map(state.personalAccounts.map((a) => [a.id, a]));
    const manualAccounts = state.personalAccounts.filter((a) => !a.id.startsWith('sheet-acc-'));

    const syncedSheetRecords: PersonalAccountRecord[] = [];
    for (const row of parsed.rows) {
      const safeLink = row.link ? normalizeAccountUrl(row.link) ?? '' : '';
      const id = `sheet-acc-${row.no}`;
      const prev = existingById.get(id);
      const autoPlatform = inferServerPlatform(
        row.platform === 'Account' ? row.platformName : row.platform,
        row.username,
        safeLink
      );
      // Always auto-verify live connection status
      const status: 'Connected' | 'Not Connected' = safeLink
        ? await verifyAccountConnected(autoPlatform, safeLink)
        : 'Not Connected';

      syncedSheetRecords.push({
        id,
        rowNo: row.no,
        name: row.platformName || autoPlatform,
        platform: autoPlatform,
        ...(row.platformName ? { platformName: row.platformName } : {}),
        ...(row.username ? { username: row.username } : {}),
        url: safeLink,
        accountType: inferServerAccountType(autoPlatform, safeLink),
        status,
        hasPassword: parsed.hasPasswordColumn ? row.hasPassword : (prev?.hasPassword ?? false),
        createdAt: prev?.createdAt ?? nowIso,
      });
    }

    syncedSheetRecords.sort((a, b) => (a.rowNo ?? 9999) - (b.rowNo ?? 9999));
    state.personalAccounts = [...syncedSheetRecords, ...manualAccounts];

    const syncedTime = new Date().toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
    });
    const message =
      parsed.rows.length > 0
        ? `Fetched ${parsed.rows.length} account row(s) from Google Sheet "${title}" (${tabName}).`
        : parsed.blankRowCount > 0
        ? `Connected to "${title}" (${tabName}) — ${parsed.blankRowCount} numbered row(s) are currently blank in the sheet. Add platform, name_or_description, username, password, or link values in Google Sheets and click Fetch & Sync.`
        : `Connected to "${title}" (${tabName}), but no populated account rows were found yet.`;

    state.accountsSheetConfig = {
      ...state.accountsSheetConfig,
      title,
      tabName,
      spreadsheetUrl: normalizedUrl,
      sheetSynced: true,
      lastSheetSyncedAt: syncedTime,
      lastSheetSyncMessage: message,
      ...(typeof options?.autoSyncSheet === 'boolean'
        ? { autoSyncSheet: options.autoSyncSheet }
        : {}),
    };

    logActivity('Accounts sheet synced', `${parsed.rows.length} row(s) from "${tabName}"`, 'route');
    persistState();

    return {
      ok: true,
      fetchedCount: parsed.rows.length,
      blankRowCount: parsed.blankRowCount,
      message,
    };
  };

  app.get('/api/personal-accounts', (_req: Request, res: Response) => {
    res.json({
      accounts: state.personalAccounts,
      sheetConfig: state.accountsSheetConfig,
    });
  });

  app.post('/api/personal-accounts/fetch-sheet', async (req: Request, res: Response) => {
    const body = (req.body ?? {}) as {
      spreadsheetUrl?: unknown;
      tabName?: unknown;
      title?: unknown;
      autoSyncSheet?: unknown;
    };

    const result = await syncAccountsFromGoogleSheet({
      spreadsheetUrl: typeof body.spreadsheetUrl === 'string' ? body.spreadsheetUrl : undefined,
      tabName: typeof body.tabName === 'string' ? body.tabName : undefined,
      title: typeof body.title === 'string' ? body.title : undefined,
      autoSyncSheet: typeof body.autoSyncSheet === 'boolean' ? body.autoSyncSheet : undefined,
    });

    if (!result.ok) {
      res.status(result.status).json({
        error: result.error,
        sheetConfig: state.accountsSheetConfig,
      });
      return;
    }

    res.json({
      accounts: state.personalAccounts,
      sheetConfig: state.accountsSheetConfig,
      fetchedCount: result.fetchedCount,
      blankRowCount: result.blankRowCount,
      message: result.message,
    });
  });

  app.post('/api/personal-accounts', async (req: Request, res: Response) => {
    const body = req.body as {
      name?: unknown;
      url?: unknown;
      username?: unknown;
      password?: unknown;
      platform?: unknown;
      platformName?: unknown;
      accountType?: unknown;
    };
    const rawName = typeof body.name === 'string' ? body.name.trim().slice(0, 100) : '';
    const rawUrl = typeof body.url === 'string' ? body.url.trim().slice(0, 300) : '';
    const username = typeof body.username === 'string' ? body.username.trim().slice(0, 120) : '';
    const rawPassword = typeof body.password === 'string' ? body.password : '';
    const rawPlatform = typeof body.platform === 'string' ? body.platform.trim().slice(0, 60) : '';
    const platformName =
      typeof body.platformName === 'string' ? body.platformName.trim().slice(0, 120) : '';
    if (!rawName && !rawPlatform && !platformName && !username && !rawUrl) {
      res.status(400).json({ error: 'Provide a name or description, username, or link.' });
      return;
    }
    const normalizedUrl = normalizeAccountUrl(rawUrl);
    if (normalizedUrl === null) {
      res.status(400).json({ error: 'Provide a valid http(s) URL/Link.' });
      return;
    }
    const platform =
      rawPlatform ||
      inferServerPlatform(platformName || rawName, username, normalizedUrl);
    const name = rawName || platformName || platform;
    const status = await verifyAccountConnected(platform, normalizedUrl);
    const accountType =
      typeof body.accountType === 'string' && body.accountType.trim()
        ? body.accountType.trim().slice(0, 60)
        : inferServerAccountType(platform, normalizedUrl);

    // Derive salted PBKDF2-SHA256 hash when a password is supplied (never store plaintext)
    const hasPassword = rawPassword.length > 0;
    if (hasPassword) {
      const salt = nodeCrypto.randomBytes(16).toString('hex');
      nodeCrypto.pbkdf2Sync(rawPassword, salt, 100000, 32, 'sha256');
    }

    const record: PersonalAccountRecord = {
      id: `acc-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      name,
      url: normalizedUrl,
      ...(username ? { username } : {}),
      ...(platform ? { platform } : {}),
      ...(platformName ? { platformName } : {}),
      hasPassword,
      accountType,
      status,
      createdAt: new Date().toISOString(),
    };
    state.personalAccounts.unshift(record);
    logActivity('Personal account saved', `${record.name} (${record.accountType}) — ${record.status}`, 'route');
    persistState();
    res.status(201).json(record);
  });

  app.post('/api/personal-accounts/:id/verify', async (req: Request, res: Response) => {
    const idx = state.personalAccounts.findIndex((a) => a.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }
    const existing = state.personalAccounts[idx];
    const verifiedStatus = await verifyAccountConnected(existing.platform || existing.name, existing.url);
    const updated: PersonalAccountRecord = {
      ...existing,
      status: verifiedStatus,
    };
    state.personalAccounts[idx] = updated;
    persistState();
    res.json(updated);
  });

  app.patch('/api/personal-accounts/:id', async (req: Request, res: Response) => {
    const idx = state.personalAccounts.findIndex((a) => a.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }
    const existing = state.personalAccounts[idx];
    const body = req.body as {
      name?: unknown;
      url?: unknown;
      platform?: unknown;
      platformName?: unknown;
      username?: unknown;
      password?: unknown;
    };
    const nextPlatformName =
      typeof body.platformName === 'string'
        ? body.platformName.trim().slice(0, 120)
        : existing.platformName;
    const nextName =
      typeof body.name === 'string' && body.name.trim()
        ? body.name.trim().slice(0, 100)
        : nextPlatformName || existing.name;
    const nextUsername =
      typeof body.username === 'string' ? body.username.trim().slice(0, 120) : existing.username;
    let nextHasPassword = existing.hasPassword ?? false;
    if (typeof body.password === 'string' && body.password.length > 0) {
      const salt = nodeCrypto.randomBytes(16).toString('hex');
      nodeCrypto.pbkdf2Sync(body.password, salt, 100000, 32, 'sha256');
      nextHasPassword = true;
    }
    let nextUrl = existing.url;
    if (typeof body.url === 'string') {
      const normalized = normalizeAccountUrl(body.url);
      if (normalized === null) {
        res.status(400).json({ error: 'Provide a valid http(s) URL/Link.' });
        return;
      }
      nextUrl = normalized;
    }
    const nextPlatform =
      typeof body.platform === 'string' && body.platform.trim()
        ? body.platform.trim().slice(0, 60)
        : existing.platform || inferServerPlatform(nextName, nextUsername || '', nextUrl);
    const verifiedStatus = await verifyAccountConnected(nextPlatform, nextUrl);
    const updated: PersonalAccountRecord = {
      ...existing,
      name: nextName,
      platform: nextPlatform,
      ...(nextPlatformName ? { platformName: nextPlatformName } : {}),
      ...(nextUsername ? { username: nextUsername } : {}),
      hasPassword: nextHasPassword,
      url: nextUrl,
      accountType: inferServerAccountType(nextPlatform, nextUrl),
      status: verifiedStatus,
    };
    state.personalAccounts[idx] = updated;
    persistState();
    res.json(updated);
  });

  app.delete('/api/personal-accounts/:id', (req: Request, res: Response) => {
    const idx = state.personalAccounts.findIndex((a) => a.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }
    const [removed] = state.personalAccounts.splice(idx, 1);
    logActivity('Personal account removed', removed.name, 'alert');
    persistState();
    res.json({ ok: true, id: removed.id });
  });

  registerLaptopManagerRoutes(app, {
    getGeminiClient,
    getEnvSecret: (name: string) => {
      if (normalizeSecretKey(name) === 'GEMINIAPIKEY') {
        return resolveGeminiApiKey();
      }
      const fromEnv = process.env[name]?.trim();
      if (fromEnv) return fromEnv;
      const target = normalizeSecretKey(name);
      const matched = state.envRows.find((row) => {
        const key = normalizeSecretKey(row.key || '');
        if (key === target) return true;
        if (target === 'COHEREAPIKEY' && key.startsWith('COHEREAPIKEY')) return true;
        if (target === 'GROQAPIKEY' && key.startsWith('GROQAPIKEY')) return true;
        return false;
      });
      if (!matched) return '';
      return runtimeEnvRowValues.get(matched.no)?.trim() || '';
    },
    ensureEnvSecretsHydrated: async () => {
      if (hydrateEnvRowsIfCold) {
        await hydrateEnvRowsIfCold();
      }
    },
    getAgentAssignedLlmIntegrations: (agentId: string) => {
      const results: Array<{
        key: string;
        provider: string;
        model: string;
        apiKey: string;
        configured: boolean;
        connected: boolean;
        source: 'env-row' | 'server-env' | 'both';
        baseUrl?: string;
      }> = [];
      const seenKeys = new Set<string>();
      const baseUrlForProvider = (provider: string): string | undefined => {
        switch (provider) {
          case 'Groq':
            return 'https://api.groq.com/openai/v1';
          case 'NVIDIA NIM':
            return 'https://integrate.api.nvidia.com/v1';
          case 'OpenRouter':
            return 'https://openrouter.ai/api/v1';
          case 'Mistral':
            return 'https://api.mistral.ai/v1';
          case 'OpenAI':
            return 'https://api.openai.com/v1';
          case 'DeepSeek':
            return 'https://api.deepseek.com/v1';
          case 'FreeLLMAPI':
            return process.env.FREE_LLM_API_BASE_URL?.trim() || 'http://localhost:3002/v1';
          default:
            return undefined;
        }
      };

      const envRowsForAgent = state.envRows.filter(
        (row) => row.key.trim() && (row.assignedAgentIds ?? []).includes(agentId)
      );
      for (const row of envRowsForAgent) {
        const keyName = row.key.trim();
        const mapped = mapEnvKeyToProviderModel(keyName, agentId);
        if (!mapped) continue;
        const normKey = normalizeSecretKey(keyName);
        if (seenKeys.has(normKey)) continue;
        seenKeys.add(normKey);

        const memVal = runtimeEnvRowValues.get(row.no)?.trim() || '';
        const cleanMem = memVal && !memVal.startsWith('PENDING_KEY') ? memVal : '';
        const envExact = process.env[keyName]?.trim() || '';
        const envFallback =
          mapped.provider === 'Google'
            ? process.env.GEMINI_API_KEY?.trim() || process.env.GEMINI_API_KEY2?.trim() || ''
            : mapped.provider === 'NVIDIA NIM'
              ? process.env.NVIDIA_NIM_API_KEY?.trim() || ''
              : mapped.provider === 'FreeLLMAPI'
                ? process.env.FREELLMAPI_KEY?.trim() || process.env.FREE_LLM_API_KEY?.trim() || ''
                : '';
        const resolvedEnv = envExact || envFallback;
        const apiKey = cleanMem || resolvedEnv;
        const source: 'env-row' | 'server-env' | 'both' =
          cleanMem && resolvedEnv ? 'both' : cleanMem ? 'env-row' : 'server-env';

        results.push({
          key: keyName,
          provider: mapped.provider,
          model: mapped.model,
          apiKey,
          configured: Boolean(apiKey),
          connected: Boolean(row.connected || apiKey),
          source,
          baseUrl: baseUrlForProvider(mapped.provider),
        });
      }

      // Ensure server-side GEMINI_API_KEY is available if no Gemini env row was matched
      if (!results.some((r) => r.provider === 'Google' && r.configured)) {
        const fallbackGemini = resolveGeminiApiKey(true);
        if (fallbackGemini) {
          results.unshift({
            key: process.env.GEMINI_API_KEY2?.trim() ? 'GEMINI_API_KEY2' : 'GEMINI_API_KEY',
            provider: 'Google',
            model: 'gemini-helium',
            apiKey: fallbackGemini,
            configured: true,
            connected: true,
            source: 'server-env',
          });
        }
      }

      // Sort by configured/connected first, then preferred key order for agent
      const prefs = PREFERRED_KEY_BY_AGENT[agentId] ?? [];
      const prefRank = (k: string) => {
        const idx = prefs.indexOf(k.trim().toUpperCase());
        return idx === -1 ? 999 : idx;
      };
      return results.sort(
        (a, b) =>
          Number(b.configured) - Number(a.configured) ||
          Number(b.connected) - Number(a.connected) ||
          prefRank(a.key) - prefRank(b.key)
      );
    },
    rootDir: __dirname,
  });

  registerDataSphereRoutes(app, {
    ensureGitHubToken: () => ensureNamedSecret(['GITHUB_TOKEN', 'GITHUB_API_KEY', 'GITHUB_PAT']),
    logActivity: (action, detail, kind, actor) => logActivity(action, detail, kind === 'sync' ? 'route' : kind, actor),
    persistState,
  });

  // Unified Supabase full schema alignment, RLS hardening, sheet refresh & table sync
  app.post('/api/supabase/sync-all', async (req: Request, res: Response) => {
    const body = (req.body ?? {}) as { refreshSheets?: unknown };
    const refreshSheets = body.refreshSheets !== false;

    const refreshedSheets: Record<string, { ok: boolean; message: string }> = {};
    if (refreshSheets) {
      try {
        const r = await syncEnvRowsFromGoogleSheet();
        refreshedSheets.envRows = r.ok
          ? { ok: true, message: `Refreshed ${r.fetchedCount} row(s) from LLM tab.` }
          : { ok: false, message: r.error };
      } catch {
        refreshedSheets.envRows = { ok: false, message: 'Failed to refresh LLM tab.' };
      }
      try {
        const r = await syncOperatorProfileFromGoogleSheet();
        refreshedSheets.operatorProfile = r.ok
          ? { ok: true, message: `Refreshed ${r.populatedCount} operator profile field(s).` }
          : { ok: false, message: r.error };
      } catch {
        refreshedSheets.operatorProfile = { ok: false, message: 'Failed to refresh operator profile tab.' };
      }
      try {
        const r = await syncAccountsFromGoogleSheet();
        refreshedSheets.accounts = r.ok
          ? { ok: true, message: `Refreshed ${r.fetchedCount} account row(s).` }
          : { ok: false, message: r.error };
      } catch {
        refreshedSheets.accounts = { ok: false, message: 'Failed to refresh Account tab.' };
      }
      try {
        const r = await syncDiscoveredApisFromGoogleSheet();
        refreshedSheets.discoveredApis = r.ok
          ? { ok: true, message: `Refreshed ${r.fetchedCount} row(s) from List of API Discovered tab.` }
          : { ok: false, message: r.error };
      } catch {
        refreshedSheets.discoveredApis = { ok: false, message: 'Failed to refresh List of API Discovered tab.' };
      }
    }

    const rawSupabaseUrl = getSupabaseUrl();
    const supabaseKey = getSupabaseSecretKey();
    const accessToken = getSupabaseAccessToken();
    const projectRef = getSupabaseProjectRef(rawSupabaseUrl);
    const supabaseHost = (() => {
      try {
        return new URL(rawSupabaseUrl).host;
      } catch {
        return 'Supabase';
      }
    })();

    if (!supabaseKey) {
      res.status(400).json({
        ok: false,
        supabaseHost,
        projectRef,
        error: `Add SUPABASE_SECRET_KEY (or SUPABASE_SECRET_API_KEY) to sync with ${supabaseHost}.`,
        refreshedSheets,
      });
      return;
    }

    const safeBaseUrl = await validatePublicHttpsUrl(rawSupabaseUrl);
    if (!safeBaseUrl) {
      res.status(400).json({
        ok: false,
        supabaseHost,
        projectRef,
        error: 'Configured SUPABASE_URL must be a valid public HTTPS URL.',
        refreshedSheets,
      });
      return;
    }

    // Step 1: Ensure primary keys & Row Level Security on the 4 exact Supabase tables (no extra tables created)
    let ddlOk = false;
    let ddlMessage = 'Skipped DDL (SUPABASE_ACCESS_TOKEN not configured).';
    if (accessToken && projectRef) {
      const ddlSql = `
        DO $$
        DECLARE
          t text;
        BEGIN
          FOREACH t IN ARRAY ARRAY[
            'Account',
            'ElFabriX Operator Profile & Government IDs',
            'LLM',
            'List of API Discovered'
          ] LOOP
            IF EXISTS (
              SELECT 1 FROM information_schema.tables
              WHERE table_schema = 'public' AND table_name = t
            ) THEN
              IF NOT EXISTS (
                SELECT 1 FROM pg_constraint
                WHERE conrelid = format('public.%I', t)::regclass AND contype = 'p'
              ) THEN
                EXECUTE format('ALTER TABLE public.%I ADD PRIMARY KEY (id)', t);
              END IF;
              EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
            END IF;
          END LOOP;
        END $$;

        NOTIFY pgrst, 'reload schema';
      `;
      const ddlResult = await runSupabaseManagementSql(ddlSql);
      if (ddlResult.ok) {
        ddlOk = true;
        ddlMessage = 'Primary keys and Row Level Security verified across all 4 tables.';
      } else {
        ddlMessage = ddlResult.message;
      }
    }

    if (ddlOk) {
      await new Promise((resolve) => setTimeout(resolve, 900));
    }

    const parseBigIntOrNull = (raw?: string): number | null => {
      const digits = (raw || '').replace(/\D+/g, '');
      if (!digits || digits.length > 15) return null;
      const num = Number(digits);
      return Number.isSafeInteger(num) ? num : null;
    };

    const postgrestUpsert = async (
      tableName: string,
      conflictColumn: string,
      rows: Array<Record<string, unknown>>,
      clearBeforeInsert = false
    ): Promise<{ synced: boolean; count: number; message: string }> => {
      if (rows.length === 0) {
        return { synced: true, count: 0, message: `No populated rows to save for ${tableName}.` };
      }

      if (clearBeforeInsert && accessToken && projectRef) {
        const safeIdent = tableName.replace(/"/g, '""');
        await runSupabaseManagementSql(`DELETE FROM public."${safeIdent}";`);
      }

      const endpoint = `${safeBaseUrl.origin}/rest/v1/${encodeURIComponent(tableName)}?on_conflict=${encodeURIComponent(conflictColumn)}`;
      const attempt = async (): Promise<globalThis.Response> => {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 12000);
        try {
          return await fetch(endpoint, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Accept: 'application/json',
              apikey: supabaseKey,
              Authorization: `Bearer ${supabaseKey}`,
              Prefer: 'resolution=merge-duplicates,return=minimal',
            },
            body: JSON.stringify(rows),
            signal: controller.signal,
            redirect: 'manual',
          });
        } finally {
          clearTimeout(timer);
        }
      };

      try {
        let response = await attempt();
        if ((response.status === 404 || response.status === 400) && ddlOk) {
          await new Promise((resolve) => setTimeout(resolve, 1000));
          response = await attempt();
        }
        if (!response.ok) {
          const errText = await response.text().catch(() => '');
          return {
            synced: false,
            count: 0,
            message: `Supabase rejected "${tableName}" upsert (HTTP ${response.status})${errText ? `: ${errText.slice(0, 140)}` : ''}`,
          };
        }
        return {
          synced: true,
          count: rows.length,
          message: `Saved ${rows.length} row(s) to public."${tableName}".`,
        };
      } catch (err) {
        const isTimeout = err instanceof Error && err.name === 'AbortError';
        return {
          synced: false,
          count: 0,
          message: isTimeout
            ? `Supabase sync timed out for "${tableName}".`
            : `Could not reach Supabase for "${tableName}".`,
        };
      }
    };

    const syncedTime = new Date().toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
    });

    // 1. LLM table (API Integrations — preserves all 486 numbered rows while updating populated rows)
    const llmRows = state.envRows
      .filter((r) => r.key.trim().length > 0)
      .sort((a, b) => a.no - b.no)
      .map((r) => {
        const memVal = runtimeEnvRowValues.get(r.no);
        return {
          id: r.no,
          name_of_apikey: r.key.trim(),
          api_key_value: memVal && memVal.length > 0 ? memVal : '',
        };
      });

    // 2. List of API Discovered (strictly Free LLM API Discovery Agent output — safe references only)
    const discoveredRows = state.discoveredApiRows
      .filter((r) => r.name_of_apikey.trim().length > 0)
      .sort((a, b) => a.id - b.id)
      .map((r) => ({
        id: r.id,
        name_of_apikey: r.name_of_apikey.trim(),
        api_key_value: r.api_key_value_masked || '',
        description: r.description || '',
      }));

    // 3. ElFabriX Operator Profile & Government IDs (exact 19 columns matching table schema)
    const operatorRow = [
      {
        id: 1,
        photo: (state.settings.operatorPhoto || '').slice(0, 600),
        workspace_name: (state.settings.workspaceName || '').slice(0, 160),
        operator_name: (state.settings.operatorName || '').slice(0, 120),
        operator_role: (state.settings.operatorRole || '').slice(0, 120),
        date_of_birth: (state.settings.operatorDateOfBirth || '').slice(0, 32),
        email: (state.settings.operatorEmail || '').slice(0, 160),
        cellphone_number: parseBigIntOrNull(state.settings.operatorCellphone),
        address: (state.settings.operatorAddress || '').slice(0, 400),
        position: (state.settings.operatorPosition || '').slice(0, 120),
        deped_employee_number: parseBigIntOrNull(state.settings.operatorDepEdEmployeeNumber),
        employer: (state.settings.operatorEmployer || '').slice(0, 200),
        employer_address: (state.settings.operatorEmployerAddress || '').slice(0, 400),
        tin_no: (state.settings.operatorTinNo || '').slice(0, 64),
        sss_no: (state.settings.operatorSssNo || '').slice(0, 64),
        gsis_no: parseBigIntOrNull(state.settings.operatorGsisNo),
        umid_no: (state.settings.operatorUmidNo || '').slice(0, 64),
        philhealth_no: (state.settings.operatorPhilHealthNo || '').slice(0, 64),
        pagibig_no: (state.settings.operatorPagIbigNo || '').slice(0, 64),
      },
    ];

    // 4. Account table — omit password column on conflict so existing private values are preserved
    //    and plaintext passwords are NEVER written, logged, or exposed by this app.
    const accountRows = state.personalAccounts
      .map((acc, idx) => ({
        id: typeof acc.rowNo === 'number' && acc.rowNo > 0 ? acc.rowNo : idx + 1,
        platform: (acc.platform || acc.platformName || acc.accountType || '').slice(0, 120),
        name_or_description: (acc.name || '').slice(0, 240),
        username: (acc.username || '').slice(0, 160),
        link: (acc.url || '').slice(0, 400),
        status: (acc.status || 'Active').slice(0, 48),
      }))
      .sort((a, b) => a.id - b.id);

    const results = {
      Account: await postgrestUpsert('Account', 'id', accountRows, false),
      'ElFabriX Operator Profile & Government IDs': await postgrestUpsert(
        'ElFabriX Operator Profile & Government IDs',
        'id',
        operatorRow,
        false
      ),
      LLM: await postgrestUpsert('LLM', 'id', llmRows, false),
      'List of API Discovered': await postgrestUpsert(
        'List of API Discovered',
        'id',
        discoveredRows,
        true
      ),
    };

    const envOk = results.LLM.synced;
    state.envSheetConfig = {
      ...state.envSheetConfig,
      supabaseSynced: envOk,
      lastSupabaseMessage: results.LLM.message,
      ...(envOk ? { lastSupabaseSyncedAt: syncedTime } : {}),
    };
    if (envOk) {
      const syncedNos = new Set(llmRows.map((r) => r.id));
      state.envRows = state.envRows.map((r) =>
        syncedNos.has(r.no) ? { ...r, supabaseSynced: true, lastSyncMessage: results.LLM.message } : r
      );
    }
    state.operatorProfileSyncConfig = {
      ...state.operatorProfileSyncConfig,
      supabaseTable: 'ElFabriX Operator Profile & Government IDs',
      supabaseSynced: results['ElFabriX Operator Profile & Government IDs'].synced,
      lastSupabaseMessage: results['ElFabriX Operator Profile & Government IDs'].message,
      ...(results['ElFabriX Operator Profile & Government IDs'].synced
        ? { lastSupabaseSyncedAt: syncedTime }
        : {}),
    };
    persistState();

    const allOk = Object.values(results).every((r) => r.synced);
    res.status(allOk ? 200 : 207).json({
      ok: allOk,
      supabaseHost,
      projectRef,
      ddlOk,
      ddlMessage,
      syncedAt: syncedTime,
      refreshedSheets,
      tables: results,
    });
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
    // Automatically run an initial health check across all registered API integrations
    void Promise.all(state.apiIntegrations.map((item) => runIntegrationHealthCheck(item)))
      .then((results) => {
        state.apiIntegrations = results;
        persistState();
      })
      .catch((err) => {
        console.warn('Initial API integration health check failed:', err);
      });
    // Synchronize Agent Registry providers/models, Model Routing, and unassigned API Integration rows on startup
    // Always persist so migrations (e.g., renamed/added seed agents) are saved to disk immediately.
    syncAgentRegistryWithApiIntegrations(false);
    persistState();

    // Automatically fetch and sync configured Google Sheet into memory on startup
    if (state.envSheetConfig.spreadsheetUrl && state.envSheetConfig.autoSyncSheet !== false) {
      void syncEnvRowsFromGoogleSheet().catch((err) => {
        console.warn('Initial Google Sheet env sync failed:', err);
      });
    }
    if (
      state.operatorProfileSyncConfig.spreadsheetUrl &&
      state.operatorProfileSyncConfig.autoSyncSheet !== false
    ) {
      void syncOperatorProfileFromGoogleSheet().catch((err) => {
        console.warn('Initial Google Sheet operator profile sync failed:', err);
      });
    }
    if (
      state.accountsSheetConfig.spreadsheetUrl &&
      state.accountsSheetConfig.autoSyncSheet !== false
    ) {
      void syncAccountsFromGoogleSheet().catch((err) => {
        console.warn('Initial Google Sheet accounts sync failed:', err);
      });
    }
    if (
      state.discoveredApisSheetConfig.spreadsheetUrl &&
      state.discoveredApisSheetConfig.autoSyncSheet !== false
    ) {
      void syncDiscoveredApisFromGoogleSheet().catch((err) => {
        console.warn('Initial Google Sheet List of API Discovered sync failed:', err);
      });
    }
    if (state.settings.providerDiscoveryEnabled && !fs.existsSync(REGISTRY_FILE)) {
      void runProviderRegistryRefresh().catch((err) => {
        console.warn('Initial provider discovery registry refresh failed:', err);
      });
    }
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
