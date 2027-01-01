import type { Express, Request, Response } from 'express';
import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { GoogleGenAI } from '@google/genai';
import {
  DEFAULT_LAPTOP_SCHEDULES,
  DEFAULT_TELEGRAM_SETTINGS,
  LAPTOP_ALLOWLIST_ACTIONS,
  type LaptopActivityLog,
  type LaptopNavId,
  type LaptopRepairTicket,
  type LaptopScheduleItem,
  type LaptopTelegramSettings,
} from '../src/data/laptopManagerData';

interface TelegramPairingState {
  botUsername: string;
  botId: string;
  userId: string;
  pairingCode: string;
  pairingApproved: boolean;
  botDescription: string;
  updatedAt: string;
}

interface TelegramChatMessage {
  id: string;
  direction: 'inbound' | 'outbound' | 'system';
  role?: 'user' | 'assistant' | 'system';
  sender: string;
  text: string;
  timestamp: string;
  status?: string;
}

interface LaptopManagerPersistedState {
  logs: LaptopActivityLog[];
  repairs: LaptopRepairTicket[];
  schedules: LaptopScheduleItem[];
  telegram: LaptopTelegramSettings;
  telegramPairing: TelegramPairingState;
  approvedDirs: string[];
  connectedAgentIds: string[];
  telegramChatMessages: TelegramChatMessage[];
  lastTelegramUpdateId: number;
  telegramAutoReplyEnabled: boolean;
}

const DEFAULT_BOT_DESCRIPTION =
  'I\'m the ElFabriX- The Master. I help with research, analysis, and creative work. When you ask me anything, just say "help" for tools and "read" for files.';

const DEFAULT_TELEGRAM_PAIRING: TelegramPairingState = {
  botUsername: '@Master_ElFabriX_bot',
  botId: '9132285805',
  userId: '8345352256',
  pairingCode: 'W3BLJ25G',
  pairingApproved: false,
  botDescription: DEFAULT_BOT_DESCRIPTION,
  updatedAt: '',
};

const generatePairingCode = (): string => {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  return Array.from(crypto.randomBytes(8), (b) => alphabet[b % alphabet.length]).join('');
};

const VALID_MODULES = new Set<LaptopNavId>([
  'overview',
  'system-monitor',
  'performance',
  'storage',
  'applications',
  'security',
  'battery',
  'network',
  'windows',
  'fix-repair',
  'fixer',
  'command-center',
  'automation',
  'telegram',
  'logs',
  'settings',
]);

const ALLOWLIST_BY_ID = new Map(
  LAPTOP_ALLOWLIST_ACTIONS.map((action) => [action.id, action])
);

const BUNDLE_FILES: Record<string, { fileName: string; contentType: string }> = {
  'laptop_agent.py': {
    fileName: 'laptop_agent.py',
    contentType: 'text/x-python; charset=utf-8',
  },
  'requirements.txt': {
    fileName: 'requirements.txt',
    contentType: 'text/plain; charset=utf-8',
  },
  'README.md': {
    fileName: 'README.md',
    contentType: 'text/markdown; charset=utf-8',
  },
};

export function registerLaptopManagerRoutes(
  app: Express,
  opts: {
    getGeminiClient: (apiKey: string) => GoogleGenAI;
    getEnvSecret?: (name: string) => string;
    ensureEnvSecretsHydrated?: () => Promise<void>;
    getAgentAssignedLlmIntegrations?: (agentId: string) => Array<{
      key: string;
      provider: string;
      model: string;
      apiKey: string;
      configured: boolean;
      connected: boolean;
      source: 'env-row' | 'server-env' | 'both';
      baseUrl?: string;
    }>;
    rootDir: string;
  }
) {
  const dataDir = path.resolve(opts.rootDir, 'data');
  const stateFile = path.resolve(dataDir, 'laptop-manager-state.json');
  const agentDir = path.resolve(opts.rootDir, 'local-laptop-agent');

  const defaultState = (): LaptopManagerPersistedState => ({
    logs: [
      {
        id: `lm-init-${Date.now()}`,
        timestamp: new Date().toISOString(),
        kind: 'security',
        severity: 'info',
        actor: 'OpenClaw Policy',
        action: 'Safety allowlist initialized',
        detail: `${LAPTOP_ALLOWLIST_ACTIONS.length} allowlisted actions active; arbitrary shell execution is blocked.`,
        status: 'Info',
      },
    ],
    repairs: [],
    schedules: DEFAULT_LAPTOP_SCHEDULES,
    telegram: DEFAULT_TELEGRAM_SETTINGS,
    telegramPairing: DEFAULT_TELEGRAM_PAIRING,
    approvedDirs: ['Downloads', 'Documents', 'Desktop'],
    connectedAgentIds: ['ag-fixer'],
    telegramChatMessages: [],
    lastTelegramUpdateId: 0,
    telegramAutoReplyEnabled: true,
  });

  const loadState = (): LaptopManagerPersistedState => {
    try {
      if (!fs.existsSync(stateFile)) return defaultState();
      const raw = fs.readFileSync(stateFile, 'utf8');
      const parsed = JSON.parse(raw) as Partial<LaptopManagerPersistedState>;
      return {
        logs: Array.isArray(parsed.logs) ? parsed.logs.slice(0, 500) : [],
        repairs: Array.isArray(parsed.repairs) ? parsed.repairs.slice(0, 200) : [],
        schedules: Array.isArray(parsed.schedules) && parsed.schedules.length > 0
          ? parsed.schedules
          : DEFAULT_LAPTOP_SCHEDULES,
        telegram: {
          ...DEFAULT_TELEGRAM_SETTINGS,
          ...(parsed.telegram && typeof parsed.telegram === 'object' ? parsed.telegram : {}),
        },
        telegramPairing: {
          ...DEFAULT_TELEGRAM_PAIRING,
          ...(parsed.telegramPairing && typeof parsed.telegramPairing === 'object'
            ? parsed.telegramPairing
            : {}),
          botDescription:
            typeof parsed.telegramPairing?.botDescription === 'string' &&
            parsed.telegramPairing.botDescription.trim()
              ? parsed.telegramPairing.botDescription.trim().slice(0, 512)
              : DEFAULT_BOT_DESCRIPTION,
        },
        approvedDirs:
          Array.isArray(parsed.approvedDirs) && parsed.approvedDirs.length > 0
            ? parsed.approvedDirs.filter((d): d is string => typeof d === 'string').slice(0, 12)
            : ['Downloads', 'Documents', 'Desktop'],
        connectedAgentIds: Array.isArray(parsed.connectedAgentIds)
          ? parsed.connectedAgentIds.filter((id): id is string => typeof id === 'string').slice(0, 10)
          : ['ag-fixer'],
        telegramChatMessages: Array.isArray(parsed.telegramChatMessages)
          ? parsed.telegramChatMessages.slice(-200)
          : [],
        lastTelegramUpdateId:
          typeof parsed.lastTelegramUpdateId === 'number' && Number.isFinite(parsed.lastTelegramUpdateId)
            ? parsed.lastTelegramUpdateId
            : 0,
        telegramAutoReplyEnabled:
          typeof parsed.telegramAutoReplyEnabled === 'boolean'
            ? parsed.telegramAutoReplyEnabled
            : true,
      };
    } catch {
      return defaultState();
    }
  };

  let state = loadState();

  const persistState = () => {
    try {
      fs.mkdirSync(dataDir, { recursive: true });
      fs.writeFileSync(stateFile, JSON.stringify(state, null, 2), 'utf8');
    } catch {
      // ignore disk write issues in read-only runtimes
    }
  };

  const appendLog = (entry: Omit<LaptopActivityLog, 'id' | 'timestamp'>): LaptopActivityLog => {
    const record: LaptopActivityLog = {
      id: `lm-log-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      timestamp: new Date().toISOString(),
      ...entry,
    };
    state.logs = [record, ...state.logs].slice(0, 500);
    persistState();
    return record;
  };

  const readSecret = (name: string): string => {
    const resolved = opts.getEnvSecret?.(name)?.trim();
    if (resolved) return resolved;
    return process.env[name]?.trim() || '';
  };

  const getTelegramConfig = () => {
    const botConfigured = Boolean(readSecret('TELEGRAM_BOT_TOKEN'));
    const envChatId = readSecret('TELEGRAM_CHAT_ID');
    const pairedUserId = state.telegramPairing.userId.trim();
    return {
      botConfigured,
      chatConfigured: Boolean(envChatId),
      chatIdSource: envChatId ? 'env' : pairedUserId ? 'pairing' : 'none',
    };
  };

  app.get('/api/laptop-manager/status', (_req: Request, res: Response) => {
    const tg = getTelegramConfig();
    res.json({
      telegramConfigured: tg.botConfigured && (tg.chatConfigured || tg.chatIdSource === 'pairing'),
      telegramBotConfigured: tg.botConfigured,
      telegramChatConfigured: tg.chatConfigured,
      telegramChatIdSource: tg.chatIdSource,
      geminiConfigured: Boolean(readSecret('GEMINI_API_KEY')),
      telegramSettings: state.telegram,
      telegramPairing: state.telegramPairing,
      approvedDirs: state.approvedDirs,
      connectedAgentIds: state.connectedAgentIds,
      allowlistCount: LAPTOP_ALLOWLIST_ACTIONS.length,
      counts: {
        logs: state.logs.length,
        repairs: state.repairs.length,
        pendingApprovals: state.repairs.filter((r) => r.status === 'Awaiting Approval').length,
        activeSchedules: state.schedules.filter((s) => s.enabled).length,
      },
    });
  });

  app.put('/api/laptop-manager/local-agent/agents', (req: Request, res: Response) => {
    const rawIds: unknown[] | null = Array.isArray(req.body?.connectedAgentIds)
      ? req.body.connectedAgentIds
      : null;
    if (!rawIds) {
      res.status(400).json({ error: 'connectedAgentIds array is required.' });
      return;
    }
    const sanitized: string[] = Array.from(
      new Set(
        rawIds
          .filter((id): id is string => typeof id === 'string')
          .map((id) => id.trim().slice(0, 60))
          .filter(Boolean)
      )
    ).slice(0, 10);
    state.connectedAgentIds = sanitized;
    persistState();
    appendLog({
      kind: 'telemetry',
      severity: 'info',
      actor: 'Local Agent Bridge',
      action: sanitized.includes('ag-fixer')
        ? 'Connected Fixer (claw-fix-01) to Local Agent'
        : 'Updated Local Agent connected OpenClaw agents',
      detail:
        sanitized.length > 0
          ? `Connected agents: ${sanitized.join(', ')}`
          : 'No OpenClaw agents connected to Local Agent bridge.',
      status: 'Completed',
    });
    res.json({ connectedAgentIds: state.connectedAgentIds });
  });

  app.get('/api/laptop-manager/logs', (req: Request, res: Response) => {
    const kind = typeof req.query.kind === 'string' ? req.query.kind.trim() : '';
    const items = kind && kind !== 'all' ? state.logs.filter((l) => l.kind === kind) : state.logs;
    res.json({ logs: items });
  });

  app.post('/api/laptop-manager/logs', (req: Request, res: Response) => {
    const body = req.body as Partial<LaptopActivityLog>;
    const allowedKinds = new Set([
      'telemetry',
      'diagnosis',
      'repair',
      'approval',
      'command',
      'security',
      'telegram',
      'schedule',
      'file',
    ]);
    const allowedSeverities = new Set(['info', 'success', 'warning', 'error']);
    const allowedStatuses = new Set(['Completed', 'Blocked', 'Pending Approval', 'Failed', 'Info']);

    const action = typeof body.action === 'string' ? body.action.trim().slice(0, 160) : '';
    if (!action) {
      res.status(400).json({ error: 'Log action is required.' });
      return;
    }

    const created = appendLog({
      kind: allowedKinds.has(String(body.kind))
        ? (body.kind as LaptopActivityLog['kind'])
        : 'command',
      severity: allowedSeverities.has(String(body.severity))
        ? (body.severity as LaptopActivityLog['severity'])
        : 'info',
      actor: typeof body.actor === 'string' ? body.actor.trim().slice(0, 64) : 'Dashboard User',
      action,
      detail: typeof body.detail === 'string' ? body.detail.trim().slice(0, 1200) : '',
      status: allowedStatuses.has(String(body.status))
        ? (body.status as LaptopActivityLog['status'])
        : 'Info',
    });
    res.status(201).json({ log: created });
  });

  app.get('/api/laptop-manager/repairs', (_req: Request, res: Response) => {
    res.json({ repairs: state.repairs });
  });

  app.post('/api/laptop-manager/repairs', (req: Request, res: Response) => {
    const body = req.body as Partial<LaptopRepairTicket>;
    const actionId = typeof body.actionId === 'string' ? body.actionId.trim() : '';
    const spec = ALLOWLIST_BY_ID.get(actionId);
    if (!spec) {
      appendLog({
        kind: 'security',
        severity: 'warning',
        actor: 'Safety Gate',
        action: `Blocked unknown repair action: ${actionId || '(empty)'}`,
        detail: 'Action rejected because it is not registered in the validated command allowlist.',
        status: 'Blocked',
      });
      res.status(403).json({ error: 'Action is not in the validated command allowlist.' });
      return;
    }

    const now = new Date().toISOString();
    const ticket: LaptopRepairTicket = {
      id: `lm-fix-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      createdAt: now,
      updatedAt: now,
      title: typeof body.title === 'string' && body.title.trim() ? body.title.trim().slice(0, 140) : spec.label,
      category: spec.category,
      severity:
        body.severity === 'critical' || body.severity === 'high' || body.severity === 'medium' || body.severity === 'low'
          ? body.severity
          : spec.riskLevel === 'requires_approval'
          ? 'high'
          : 'low',
      rootCause:
        typeof body.rootCause === 'string' && body.rootCause.trim()
          ? body.rootCause.trim().slice(0, 500)
          : spec.description,
      actionId: spec.id,
      commandPreview: spec.commandPreview,
      riskLevel: spec.riskLevel,
      status: spec.riskLevel === 'requires_approval' ? 'Awaiting Approval' : 'Detected',
    };

    state.repairs = [ticket, ...state.repairs].slice(0, 200);
    persistState();
    appendLog({
      kind: spec.riskLevel === 'requires_approval' ? 'approval' : 'diagnosis',
      severity: spec.riskLevel === 'requires_approval' ? 'warning' : 'info',
      actor: 'OpenClaw IT Agent',
      action: `Queued repair: ${ticket.title}`,
      detail: `Action ${spec.id} (${spec.riskLevel}) — ${ticket.rootCause}`,
      status: spec.riskLevel === 'requires_approval' ? 'Pending Approval' : 'Info',
    });
    res.status(201).json({ repair: ticket });
  });

  app.patch('/api/laptop-manager/repairs/:id', (req: Request, res: Response) => {
    const idx = state.repairs.findIndex((r) => r.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Repair ticket not found.' });
      return;
    }
    const body = req.body as Partial<LaptopRepairTicket>;
    const allowedStatuses = new Set<LaptopRepairTicket['status']>([
      'Detected',
      'Awaiting Approval',
      'Approved',
      'Running',
      'Verified Fixed',
      'Failed',
      'Rejected',
    ]);
    const current = state.repairs[idx];
    const next: LaptopRepairTicket = {
      ...current,
      updatedAt: new Date().toISOString(),
      status:
        body.status && allowedStatuses.has(body.status) ? body.status : current.status,
      restorePointCreated:
        typeof body.restorePointCreated === 'boolean'
          ? body.restorePointCreated
          : current.restorePointCreated,
      executionOutput:
        typeof body.executionOutput === 'string'
          ? body.executionOutput.slice(0, 4000)
          : current.executionOutput,
      verificationResult:
        typeof body.verificationResult === 'string'
          ? body.verificationResult.slice(0, 1000)
          : current.verificationResult,
    };
    state.repairs[idx] = next;
    persistState();

    appendLog({
      kind: next.status === 'Approved' || next.status === 'Rejected' ? 'approval' : 'repair',
      severity:
        next.status === 'Verified Fixed'
          ? 'success'
          : next.status === 'Failed'
          ? 'error'
          : next.status === 'Rejected'
          ? 'warning'
          : 'info',
      actor: 'OpenClaw IT Agent',
      action: `${next.title} → ${next.status}`,
      detail: next.verificationResult || next.executionOutput?.slice(0, 260) || next.commandPreview,
      status:
        next.status === 'Verified Fixed'
          ? 'Completed'
          : next.status === 'Failed'
          ? 'Failed'
          : next.status === 'Rejected'
          ? 'Blocked'
          : 'Info',
    });

    res.json({ repair: next });
  });

  app.get('/api/laptop-manager/schedules', (_req: Request, res: Response) => {
    res.json({ schedules: state.schedules });
  });

  app.put('/api/laptop-manager/schedules', (req: Request, res: Response) => {
    const incoming = Array.isArray(req.body?.schedules) ? req.body.schedules : null;
    if (!incoming) {
      res.status(400).json({ error: 'Schedules array is required.' });
      return;
    }
    const sanitized: LaptopScheduleItem[] = incoming
      .slice(0, 24)
      .map((item: any) => {
        const actionId = typeof item?.actionId === 'string' && ALLOWLIST_BY_ID.has(item.actionId)
          ? item.actionId
          : 'sys_health_snapshot';
        return {
          id: typeof item?.id === 'string' ? item.id.slice(0, 60) : `sched-${Date.now()}`,
          name: typeof item?.name === 'string' ? item.name.trim().slice(0, 100) : 'Scheduled Task',
          description: typeof item?.description === 'string' ? item.description.trim().slice(0, 260) : '',
          frequencyLabel:
            typeof item?.frequencyLabel === 'string' ? item.frequencyLabel.trim().slice(0, 60) : 'Custom',
          intervalMinutes: Math.max(5, Math.min(43200, Number(item?.intervalMinutes) || 30)),
          actionId,
          enabled: Boolean(item?.enabled),
          notifyTelegram: Boolean(item?.notifyTelegram),
          lastRunAt: typeof item?.lastRunAt === 'string' ? item.lastRunAt : null,
        };
      });
    state.schedules = sanitized;
    persistState();
    appendLog({
      kind: 'schedule',
      severity: 'info',
      actor: 'Dashboard User',
      action: 'Updated automated maintenance schedules',
      detail: `${sanitized.filter((s) => s.enabled).length} of ${sanitized.length} tasks enabled.`,
      status: 'Completed',
    });
    res.json({ schedules: state.schedules });
  });

  app.put('/api/laptop-manager/telegram/settings', (req: Request, res: Response) => {
    const body = req.body as Partial<LaptopTelegramSettings>;
    state.telegram = {
      notifyCriticalErrors: Boolean(body.notifyCriticalErrors ?? state.telegram.notifyCriticalErrors),
      notifyHighResource: Boolean(body.notifyHighResource ?? state.telegram.notifyHighResource),
      notifyLowDisk: Boolean(body.notifyLowDisk ?? state.telegram.notifyLowDisk),
      notifyLowBattery: Boolean(body.notifyLowBattery ?? state.telegram.notifyLowBattery),
      notifySecurityAlerts: Boolean(body.notifySecurityAlerts ?? state.telegram.notifySecurityAlerts),
      notifyRepairResults: Boolean(body.notifyRepairResults ?? state.telegram.notifyRepairResults),
      notifyScheduledReports: Boolean(body.notifyScheduledReports ?? state.telegram.notifyScheduledReports),
      allowAuthorizedCommands: Boolean(body.allowAuthorizedCommands ?? state.telegram.allowAuthorizedCommands),
    };
    persistState();
    res.json({ telegramSettings: state.telegram });
  });

  app.put('/api/laptop-manager/telegram/pairing', (req: Request, res: Response) => {
    const body = (req.body ?? {}) as Partial<TelegramPairingState>;
    const botUsernameRaw =
      typeof body.botUsername === 'string'
        ? body.botUsername.trim()
        : state.telegramPairing.botUsername;
    const normalizedBot = botUsernameRaw
      ? botUsernameRaw.startsWith('@')
        ? botUsernameRaw
        : `@${botUsernameRaw}`
      : '';
    if (normalizedBot && !/^@[a-zA-Z0-9_]{3,64}$/.test(normalizedBot)) {
      res.status(400).json({ error: 'Bot username must contain only letters, numbers, or underscores.' });
      return;
    }

    const botId =
      typeof body.botId === 'string' ? body.botId.trim() : state.telegramPairing.botId;
    if (botId && !/^-?\d{1,20}$/.test(botId)) {
      res.status(400).json({ error: 'Bot ID must be numeric.' });
      return;
    }

    const userId =
      typeof body.userId === 'string' ? body.userId.trim() : state.telegramPairing.userId;
    if (userId && !/^-?\d{1,20}$/.test(userId)) {
      res.status(400).json({ error: 'Telegram user ID must be numeric.' });
      return;
    }
    if (userId && botId && userId === botId) {
      res.status(400).json({
        error: 'Telegram User ID (Chat ID) cannot be the same as the Bot ID—bots cannot message themselves.',
      });
      return;
    }

    const pairingCode =
      typeof body.pairingCode === 'string'
        ? body.pairingCode.trim().slice(0, 32)
        : state.telegramPairing.pairingCode;
    if (pairingCode && !/^[A-Za-z0-9_-]{1,32}$/.test(pairingCode)) {
      res.status(400).json({ error: 'Pairing code contains invalid characters.' });
      return;
    }

    const botDescription =
      typeof body.botDescription === 'string'
        ? body.botDescription.trim().slice(0, 512)
        : state.telegramPairing.botDescription || DEFAULT_BOT_DESCRIPTION;

    state.telegramPairing = {
      botUsername: normalizedBot,
      botId,
      userId,
      pairingCode,
      pairingApproved: Boolean(body.pairingApproved ?? state.telegramPairing.pairingApproved),
      botDescription: botDescription || DEFAULT_BOT_DESCRIPTION,
      updatedAt: new Date().toISOString(),
    };
    appendLog({
      kind: 'telegram',
      severity: 'info',
      actor: 'Telegram Bridge',
      action: `Updated OpenClaw pairing (${normalizedBot || 'Telegram'})`,
      detail: `User ID: ${userId || 'unset'} · Pairing approved: ${state.telegramPairing.pairingApproved ? 'Yes' : 'Pending'}`,
      status: 'Completed',
    });
    persistState();
    res.json({ telegramPairing: state.telegramPairing });
  });

  app.post('/api/laptop-manager/telegram/description', async (req: Request, res: Response) => {
    const rawDesc =
      typeof req.body?.description === 'string'
        ? req.body.description.trim()
        : state.telegramPairing.botDescription || DEFAULT_BOT_DESCRIPTION;
    const description = rawDesc.slice(0, 512);
    if (!description) {
      res.status(400).json({ error: 'Bot description cannot be empty.' });
      return;
    }

    state.telegramPairing = {
      ...state.telegramPairing,
      botDescription: description,
      updatedAt: new Date().toISOString(),
    };
    persistState();

    const { botToken } = await resolveTelegramTarget();
    let telegramSynced = false;
    let syncError: string | undefined;

    if (botToken) {
      try {
        const tgRes = await fetch(
          `https://api.telegram.org/bot${encodeURIComponent(botToken)}/setMyDescription`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ description }),
          }
        );
        const tgData = (await tgRes.json().catch(() => ({}))) as {
          ok?: boolean;
          description?: string;
        };
        if (tgRes.ok && tgData.ok) {
          telegramSynced = true;
        } else {
          syncError = tgData.description || `Telegram HTTP ${tgRes.status}`;
        }
      } catch (err: any) {
        syncError = err?.message || 'Could not reach Telegram Bot API.';
      }
    } else {
      syncError = 'Telegram bot token not configured on server yet.';
    }

    appendLog({
      kind: 'telegram',
      severity: telegramSynced ? 'success' : 'warning',
      actor: 'Telegram Bridge',
      action: telegramSynced
        ? `Synced bot description to ${state.telegramPairing.botUsername || 'Telegram'}`
        : 'Saved bot description locally (Telegram sync pending)',
      detail: syncError ? `${description.slice(0, 120)} · ${syncError}` : description.slice(0, 200),
      status: telegramSynced ? 'Completed' : 'Info',
    });

    res.json({
      ok: true,
      botDescription: description,
      telegramSynced,
      error: syncError,
    });
  });

  app.post('/api/laptop-manager/telegram/pairing/regenerate', (_req: Request, res: Response) => {
    const newCode = generatePairingCode();
    state.telegramPairing = {
      ...state.telegramPairing,
      pairingCode: newCode,
      pairingApproved: false,
      updatedAt: new Date().toISOString(),
    };
    appendLog({
      kind: 'telegram',
      severity: 'info',
      actor: 'Telegram Bridge',
      action: `Regenerated Telegram pairing code (${state.telegramPairing.botUsername || 'Telegram'})`,
      detail: 'Issued a new pairing code; host approval reset to pending.',
      status: 'Completed',
    });
    persistState();
    res.json({ telegramPairing: state.telegramPairing });
  });

  const appendTelegramMessage = (entry: Omit<TelegramChatMessage, 'id' | 'timestamp'>): TelegramChatMessage => {
    const msg: TelegramChatMessage = {
      id: `tg-msg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      timestamp: new Date().toISOString(),
      ...entry,
    };
    state.telegramChatMessages = [...state.telegramChatMessages, msg].slice(-200);
    persistState();
    return msg;
  };

  const resolveTelegramTarget = async () => {
    let botToken = readSecret('TELEGRAM_BOT_TOKEN');
    if (!botToken && opts.ensureEnvSecretsHydrated) {
      await opts.ensureEnvSecretsHydrated();
      botToken = readSecret('TELEGRAM_BOT_TOKEN');
    }
    const rawEnvChatId = readSecret('TELEGRAM_CHAT_ID');
    const envChatId =
      rawEnvChatId && rawEnvChatId !== state.telegramPairing.botId.trim() ? rawEnvChatId : '';
    const targetChatId = envChatId || state.telegramPairing.userId.trim() || '';
    return { botToken, envChatId, targetChatId };
  };

  const sendTelegramText = async (
    botToken: string,
    chatId: string,
    text: string
  ): Promise<{ ok: boolean; description?: string; status?: number }> => {
    const tgRes = await fetch(`https://api.telegram.org/bot${encodeURIComponent(botToken)}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text: text.slice(0, 3900),
        disable_web_page_preview: true,
      }),
    });
    const data = (await tgRes.json().catch(() => ({}))) as { ok?: boolean; description?: string };
    return { ok: Boolean(tgRes.ok && data.ok), description: data.description, status: tgRes.status };
  };

  const generateMasterReply = async (
    userMessage: string,
    source: 'telegram' | 'dashboard'
  ): Promise<string | null> => {
    let apiKey = readSecret('GEMINI_API_KEY');
    if (!apiKey && opts.ensureEnvSecretsHydrated) {
      await opts.ensureEnvSecretsHydrated();
      apiKey = readSecret('GEMINI_API_KEY');
    }
    if (!apiKey) return null;

    const recentHistory = state.telegramChatMessages
      .filter((m) => m.role === 'user' || m.role === 'assistant')
      .slice(-8)
      .map((m) => `${m.sender}: ${m.text}`)
      .join('\n');

    const botDescription = state.telegramPairing.botDescription || DEFAULT_BOT_DESCRIPTION;
    const systemInstruction = `${botDescription}
You are The Master (ElFabriX AI), the central autonomous orchestrator for ElFabriX AI Automation & Development and the ${state.telegramPairing.botUsername || '@Master_ElFabriX_bot'} Telegram assistant.
Respond warmly, clearly, and concisely in plain text (no markdown asterisks or heavy formatting—Telegram displays plain text cleanly).
Help Sir Elmer with research, analysis, creative work, planning, status checks, multi-agent coordination, and instructions.
If the user says "help", briefly list available tools and capabilities. If the user says "read", explain how to share a file name or content for analysis.
Be honest: never fabricate live hardware readings, completed deployments, or database changes that did not occur.
Keep replies under 4 short sentences unless the user asks for details.`;

    const prompt = [
      recentHistory ? `RECENT CONVERSATION:\n${recentHistory}` : '',
      `LATEST MESSAGE (via ${source === 'telegram' ? 'Telegram' : 'ElFabriX Telegram Chat'}): ${userMessage}`,
      'Reply directly as ElFabriX- The Master.',
    ]
      .filter(Boolean)
      .join('\n\n');

    const groqKey = readSecret('GROQ_API_KEY');
    const cohereKey = readSecret('COHERE_API_KEY') || readSecret('COHERE_API_KEY1');

    const callGroq = async (key: string): Promise<string | null> => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 12000);
      try {
        const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${key}`,
          },
          signal: controller.signal,
          body: JSON.stringify({
            model: 'llama-3.3-70b-versatile',
            temperature: 0.3,
            messages: [
              { role: 'system', content: systemInstruction },
              { role: 'user', content: prompt },
            ],
          }),
        });
        if (!res.ok) return null;
        const data = (await res.json()) as {
          choices?: Array<{ message?: { content?: string } }>;
        };
        const out = data.choices?.[0]?.message?.content?.trim() || '';
        return out ? out.slice(0, 3200) : null;
      } finally {
        clearTimeout(timer);
      }
    };

    const callCohere = async (key: string): Promise<string | null> => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 12000);
      try {
        const res = await fetch('https://api.cohere.com/v2/chat', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${key}`,
          },
          signal: controller.signal,
          body: JSON.stringify({
            model: 'command-a-03-2025',
            messages: [
              { role: 'system', content: systemInstruction },
              { role: 'user', content: prompt },
            ],
          }),
        });
        if (!res.ok) return null;
        const data = (await res.json()) as {
          message?: { content?: Array<{ text?: string }> };
        };
        const out = (data.message?.content ?? []).map((b) => b.text || '').join('').trim();
        return out ? out.slice(0, 3200) : null;
      } finally {
        clearTimeout(timer);
      }
    };

    const runFallback = async (): Promise<string | null> => {
      if (groqKey) {
        const g = await callGroq(groqKey).catch(() => null);
        if (g) return g;
      }
      if (cohereKey) {
        const c = await callCohere(cohereKey).catch(() => null);
        if (c) return c;
      }
      return null;
    };

    try {
      const ai = opts.getGeminiClient(apiKey);
      const interaction = await Promise.race([
        ai.interactions.create({
          model: 'gemini-helium',
          system_instruction: systemInstruction,
          input: prompt,
          generation_config: { thinking_level: 'low' },
          store: false,
        }),
        new Promise<never>((_, reject) => {
          const timer = setTimeout(() => reject(new Error('Gemini timed out')), 7000);
          timer.unref?.();
        }),
      ]);
      const text = interaction.output_text?.trim() || '';
      if (text) return text.slice(0, 3200);
    } catch {
      const fb = await runFallback();
      if (fb) return fb;
      throw new Error('The Master AI timed out.');
    }
    return runFallback();
  };

  let isPollingTelegram = false;
  const pollTelegramAndAutoReply = async (): Promise<{ botReachable: boolean; notice?: string }> => {
    if (isPollingTelegram) return { botReachable: true };
    const { botToken, targetChatId } = await resolveTelegramTarget();
    if (!botToken) {
      return {
        botReachable: false,
        notice: 'Open AI Studio Settings (gear icon) → Secrets and add TELEGRAM_BOT_TOKEN (or add it under Settings → API Integrations), then click Refresh.',
      };
    }

    isPollingTelegram = true;
    try {
      const offsetParam = state.lastTelegramUpdateId > 0 ? `&offset=${state.lastTelegramUpdateId + 1}` : '';
      const tgRes = await fetch(
        `https://api.telegram.org/bot${encodeURIComponent(botToken)}/getUpdates?limit=20&timeout=0${offsetParam}`
      );
      const data = (await tgRes.json().catch(() => ({}))) as {
        ok?: boolean;
        description?: string;
        result?: Array<{
          update_id: number;
          message?: {
            message_id: number;
            date: number;
            text?: string;
            chat?: { id?: number | string };
            from?: { first_name?: string; username?: string; is_bot?: boolean };
          };
        }>;
      };

      if (!tgRes.ok || !data.ok || !Array.isArray(data.result)) {
        return {
          botReachable: false,
          notice: data.description || 'Could not read Telegram updates.',
        };
      }

      let maxUpdateId = state.lastTelegramUpdateId;
      const newInbound: Array<{ updateId: number; chatId: string; senderName: string; text: string }> = [];

      for (const u of data.result) {
        if (u.update_id > maxUpdateId) maxUpdateId = u.update_id;
        if (u.update_id <= state.lastTelegramUpdateId) continue;
        const m = u.message;
        if (!m?.text || m.from?.is_bot) continue;
        const chatIdStr = String(m.chat?.id ?? '');
        if (targetChatId && chatIdStr !== targetChatId) continue;
        const senderName =
          m.from?.first_name || (m.from?.username ? `@${m.from.username}` : 'Telegram User');
        newInbound.push({
          updateId: u.update_id,
          chatId: chatIdStr,
          senderName,
          text: m.text.trim(),
        });
      }

      // Advance offset before sending replies so restarts can never double-reply
      if (maxUpdateId > state.lastTelegramUpdateId) {
        state.lastTelegramUpdateId = maxUpdateId;
        persistState();
      }

      for (const item of newInbound) {
        if (!item.text) continue;
        appendTelegramMessage({
          direction: 'outbound',
          role: 'user',
          sender: `${item.senderName} (Telegram)`,
          text: item.text,
          status: 'Received',
        });

        if (state.telegramAutoReplyEnabled) {
          try {
            const reply = await generateMasterReply(item.text, 'telegram');
            if (reply) {
              const sent = await sendTelegramText(
                botToken,
                item.chatId,
                `[The Master · ElFabriX AI]\n${reply}`
              );
              appendTelegramMessage({
                direction: 'inbound',
                role: 'assistant',
                sender: 'The Master (ElFabriX AI)',
                text: reply,
                status: sent.ok ? 'Delivered' : 'Failed',
              });
              appendLog({
                kind: 'telegram',
                severity: sent.ok ? 'success' : 'error',
                actor: 'The Master (ElFabriX AI)',
                action: sent.ok
                  ? `Auto-replied via Telegram to ${item.senderName}`
                  : `Auto-reply delivery failed (${item.senderName})`,
                detail: reply.slice(0, 220),
                status: sent.ok ? 'Completed' : 'Failed',
              });
            }
          } catch (err: any) {
            appendLog({
              kind: 'telegram',
              severity: 'error',
              actor: 'The Master (ElFabriX AI)',
              action: 'Auto-reply generation failed',
              detail: err?.message || 'Gemini request failed',
              status: 'Failed',
            });
          }
        }
      }

      return { botReachable: true };
    } catch (err: any) {
      return {
        botReachable: false,
        notice: err?.message || 'Unable to reach Telegram Bot API.',
      };
    } finally {
      isPollingTelegram = false;
    }
  };

  // Gentle background polling so incoming Telegram messages get answered even when the tab is closed
  const pollTimer = setInterval(() => {
    if (!state.telegramAutoReplyEnabled) return;
    void pollTelegramAndAutoReply();
  }, 8000);
  pollTimer.unref?.();

  app.put('/api/laptop-manager/telegram/auto-reply', (req: Request, res: Response) => {
    state.telegramAutoReplyEnabled = Boolean(req.body?.enabled);
    persistState();
    res.json({ autoReplyEnabled: state.telegramAutoReplyEnabled });
  });

  app.post('/api/laptop-manager/telegram/send', async (req: Request, res: Response) => {
    const { botToken, targetChatId: chatId } = await resolveTelegramTarget();
    const message = typeof req.body?.message === 'string' ? req.body.message.trim().slice(0, 3500) : '';
    const title = typeof req.body?.title === 'string' ? req.body.title.trim().slice(0, 120) : 'ElFabriX Alert';
    const shouldAutoReply = Boolean(req.body?.autoReply) && state.telegramAutoReplyEnabled;

    if (!message) {
      res.status(400).json({ error: 'Notification message is required.' });
      return;
    }

    if (!botToken || !chatId) {
      appendLog({
        kind: 'telegram',
        severity: 'warning',
        actor: 'Telegram Bridge',
        action: `Notification skipped: ${title}`,
        detail: 'Add TELEGRAM_BOT_TOKEN in AI Studio Settings (gear icon) → Secrets (or Settings → API Integrations), then click Refresh.',
        status: 'Failed',
      });
      res.status(503).json({
        error: 'Telegram bot token is missing. Add TELEGRAM_BOT_TOKEN in AI Studio Settings (gear icon) → Secrets or Settings → API Integrations.',
      });
      return;
    }

    try {
      const text = shouldAutoReply
        ? `[${title}]\n${message}`
        : `[ElFabriX AI Laptop Manager]\n${title}\n\n${message}`;
      const sent = await sendTelegramText(botToken, chatId, text);
      if (!sent.ok) {
        appendLog({
          kind: 'telegram',
          severity: 'error',
          actor: 'Telegram Bridge',
          action: `Telegram delivery failed: ${title}`,
          detail: sent.description || `HTTP ${sent.status}`,
          status: 'Failed',
        });
        res.status(502).json({ error: sent.description || 'Telegram Bot API rejected message.' });
        return;
      }

      if (shouldAutoReply) {
        appendTelegramMessage({
          direction: 'outbound',
          role: 'user',
          sender: title,
          text: message,
          status: 'Sent',
        });
      }

      appendLog({
        kind: 'telegram',
        severity: 'success',
        actor: 'Telegram Bridge',
        action: `Sent Telegram alert: ${title}`,
        detail: message.slice(0, 220),
        status: 'Completed',
      });

      let masterReply: string | null = null;
      if (shouldAutoReply) {
        try {
          masterReply = await generateMasterReply(message, 'dashboard');
          if (masterReply) {
            const replySent = await sendTelegramText(
              botToken,
              chatId,
              `[The Master · ElFabriX AI]\n${masterReply}`
            );
            appendTelegramMessage({
              direction: 'inbound',
              role: 'assistant',
              sender: 'The Master (ElFabriX AI)',
              text: masterReply,
              status: replySent.ok ? 'Delivered' : 'Failed',
            });
          }
        } catch (replyErr: any) {
          appendLog({
            kind: 'telegram',
            severity: 'warning',
            actor: 'The Master (ElFabriX AI)',
            action: 'Auto-reply generation failed',
            detail: replyErr?.message || 'Gemini request failed',
            status: 'Failed',
          });
        }
      }

      res.json({
        ok: true,
        message: masterReply
          ? 'Sent to Telegram and answered by The Master (ElFabriX AI).'
          : 'Telegram notification delivered.',
        reply: masterReply,
      });
    } catch (err: any) {
      appendLog({
        kind: 'telegram',
        severity: 'error',
        actor: 'Telegram Bridge',
        action: `Telegram error: ${title}`,
        detail: err?.message || 'Network failure',
        status: 'Failed',
      });
      res.status(502).json({ error: err?.message || 'Could not reach Telegram Bot API.' });
    }
  });

  app.get('/api/laptop-manager/telegram/messages', async (_req: Request, res: Response) => {
    const { botToken, envChatId, targetChatId } = await resolveTelegramTarget();
    const pollResult = await pollTelegramAndAutoReply();

    const chatMessages: TelegramChatMessage[] = state.telegramChatMessages.slice(-80);
    const loggedMessages: TelegramChatMessage[] = state.logs
      .filter((l) => l.kind === 'telegram')
      .filter((l) => !l.action.startsWith('Sent Telegram alert: Internal Chat'))
      .slice(0, 15)
      .map((l) => ({
        id: l.id,
        direction: l.action.startsWith('Sent Telegram') ? 'outbound' : 'system',
        role: 'system',
        sender: l.actor || 'Telegram Bridge',
        text: l.detail ? `${l.action} — ${l.detail}` : l.action,
        timestamp: l.timestamp,
        status: l.status,
      }));

    const combined = [...chatMessages, ...loggedMessages]
      .sort((a, b) => a.timestamp.localeCompare(b.timestamp))
      .slice(-80);

    res.json({
      configured: Boolean(botToken && targetChatId),
      botConfigured: Boolean(botToken),
      chatConfigured: Boolean(targetChatId),
      geminiConfigured: Boolean(readSecret('GEMINI_API_KEY')),
      autoReplyEnabled: state.telegramAutoReplyEnabled,
      botReachable: pollResult.botReachable,
      botUsername: state.telegramPairing.botUsername || '@Master_ElFabriX_bot',
      botDescription: state.telegramPairing.botDescription || DEFAULT_BOT_DESCRIPTION,
      chatIdSource: envChatId
        ? 'env'
        : state.telegramPairing.userId.trim()
          ? 'pairing'
          : 'none',
      notice: pollResult.notice,
      messages: combined,
    });
  });

  app.post('/api/laptop-manager/command', async (req: Request, res: Response) => {
    let apiKey = readSecret('GEMINI_API_KEY');
    if (!apiKey && opts.ensureEnvSecretsHydrated) {
      await opts.ensureEnvSecretsHydrated();
      apiKey = readSecret('GEMINI_API_KEY');
    }
    const userCommand = typeof req.body?.command === 'string' ? req.body.command.trim().slice(0, 1000) : '';
    const telemetry = req.body?.telemetry && typeof req.body.telemetry === 'object' ? req.body.telemetry : null;
    const agentConnected = Boolean(req.body?.agentConnected);

    if (!userCommand) {
      res.status(400).json({ error: 'Command text is required.' });
      return;
    }

    if (!apiKey) {
      res.status(503).json({
        error: 'No Gemini API key available. Add GEMINI_API_KEY1 (or GEMINI_API_KEY) in Settings → API Integrations or AI Studio Secrets.',
      });
      return;
    }

    const allowlistText = LAPTOP_ALLOWLIST_ACTIONS.map(
      (a) => `- ${a.id} [${a.riskLevel}] (${a.category}): ${a.label} — ${a.description}`
    ).join('\n');

    const telemetrySummary = agentConnected && telemetry
      ? JSON.stringify(telemetry).slice(0, 6000)
      : 'NO LIVE LOCAL WINDOWS AGENT CONNECTED. State clearly that live laptop metrics are unavailable until the Python local agent is paired, and recommend the safest diagnostic actions to run once connected. Never fabricate hardware percentages or temperatures.';

    const systemInstruction = `You are Yoda, the agentic Windows IT Administrator, Diagnostics, Fix & Recovery specialist inside ElFabriX AI Laptop Manager.
Your mission is: MONITOR -> DETECT -> ANALYZE -> DIAGNOSE -> RECOMMEND -> REPAIR -> VERIFY -> REPORT.
STRICT SAFETY RULES:
1. NEVER emit arbitrary shell commands. ONLY choose action IDs from the ALLOWLIST below.
2. NEVER invent fake CPU, RAM, disk, battery, or temperature readings. Only reference numbers present in TELEMETRY SNAPSHOT.
3. Mark sensitive system-modifying actions as requiring user approval.
4. Select only actions relevant to the user's request — never dump all repair commands indiscriminately.
Return strictly valid JSON matching the requested schema.`;

    const prompt = [
      `USER COMMAND: ${userCommand}`,
      `LOCAL AGENT CONNECTED: ${agentConnected ? 'YES' : 'NO'}`,
      `TELEMETRY SNAPSHOT:\n${telemetrySummary}`,
      `VALIDATED ACTION ALLOWLIST:\n${allowlistText}`,
    ].join('\n\n');

    const schema = {
      type: 'object',
      properties: {
        module: {
          type: 'string',
          enum: Array.from(VALID_MODULES),
        },
        analysis: { type: 'string' },
        detectedProblem: { type: 'string' },
        recommendedSolution: { type: 'string' },
        proposedActions: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              actionId: { type: 'string' },
              reason: { type: 'string' },
            },
            required: ['actionId', 'reason'],
          },
        },
        verificationResult: { type: 'string' },
      },
      required: [
        'module',
        'analysis',
        'detectedProblem',
        'recommendedSolution',
        'proposedActions',
        'verificationResult',
      ],
    };

    try {
      const ai = opts.getGeminiClient(apiKey);
      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        system_instruction: systemInstruction,
        input: prompt,
        generation_config: { thinking_level: 'low' },
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema,
        },
      });

      const raw = interaction.output_text?.trim();
      if (!raw) {
        res.status(502).json({ error: 'Empty response from OpenClaw AI agent.' });
        return;
      }
      const parsed = JSON.parse(raw) as {
        module?: string;
        analysis?: string;
        detectedProblem?: string;
        recommendedSolution?: string;
        proposedActions?: Array<{ actionId?: string; reason?: string }>;
        verificationResult?: string;
      };

      const validatedActions: Array<{
        actionId: string;
        label: string;
        commandPreview: string;
        riskLevel: 'safe_auto' | 'requires_approval';
        reason: string;
      }> = [];
      const blockedItems: string[] = [];

      for (const candidate of Array.isArray(parsed.proposedActions) ? parsed.proposedActions : []) {
        const id = typeof candidate?.actionId === 'string' ? candidate.actionId.trim() : '';
        const spec = ALLOWLIST_BY_ID.get(id);
        if (!spec) {
          if (id) blockedItems.push(id);
          continue;
        }
        if (validatedActions.some((a) => a.actionId === spec.id)) continue;
        validatedActions.push({
          actionId: spec.id,
          label: spec.label,
          commandPreview: spec.commandPreview,
          riskLevel: spec.riskLevel,
          reason:
            typeof candidate?.reason === 'string' && candidate.reason.trim()
              ? candidate.reason.trim().slice(0, 260)
              : spec.description,
        });
      }

      if (blockedItems.length > 0) {
        appendLog({
          kind: 'security',
          severity: 'warning',
          actor: 'Allowlist Firewall',
          action: `Blocked ${blockedItems.length} non-allowlisted AI proposal(s)`,
          detail: `Stripped: ${blockedItems.join(', ')}`,
          status: 'Blocked',
        });
      }

      const safeModule: LaptopNavId = VALID_MODULES.has(parsed.module as LaptopNavId)
        ? (parsed.module as LaptopNavId)
        : 'fix-repair';

      appendLog({
        kind: 'command',
        severity: 'info',
        actor: 'OpenClaw IT Agent',
        action: userCommand.slice(0, 120),
        detail: `Module: ${safeModule} · ${validatedActions.length} allowlisted action(s) proposed`,
        status: 'Completed',
      });

      res.json({
        id: `lm-cmd-${Date.now()}`,
        timestamp: new Date().toISOString(),
        userCommand,
        module: safeModule,
        analysis: String(parsed.analysis || ''),
        detectedProblem: String(parsed.detectedProblem || ''),
        recommendedSolution: String(parsed.recommendedSolution || ''),
        proposedActions: validatedActions,
        blockedItems,
        executionStatus: agentConnected
          ? 'Ready to execute allowlisted actions on connected laptop'
          : 'Awaiting Local Windows Agent connection for live execution',
        verificationResult: String(parsed.verificationResult || ''),
        sourceModel: 'gemini-helium',
      });
    } catch (err: any) {
      const status = Number(err?.status ?? err?.code ?? 502);
      res.status(status >= 400 && status < 600 ? status : 502).json({
        error: err?.message || 'Unable to process OpenClaw command right now.',
      });
    }
  });

  app.get('/api/laptop-manager/fixer/llm-integrations', async (_req: Request, res: Response) => {
    if (opts.ensureEnvSecretsHydrated) {
      await opts.ensureEnvSecretsHydrated().catch(() => null);
    }
    const items = opts.getAgentAssignedLlmIntegrations
      ? opts.getAgentAssignedLlmIntegrations('ag-fixer')
      : [];
    res.json({
      agentId: 'ag-fixer',
      codename: 'claw-fix-01',
      integrations: items.map((item) => ({
        key: item.key,
        provider: item.provider,
        model: item.model,
        configured: item.configured,
        connected: item.connected,
        source: item.source,
      })),
    });
  });

  app.post('/api/laptop-manager/fixer/run', async (req: Request, res: Response) => {
    if (opts.ensureEnvSecretsHydrated) {
      await opts.ensureEnvSecretsHydrated().catch(() => null);
    }
    const mission =
      typeof req.body?.mission === 'string' ? req.body.mission.trim().slice(0, 1200) : '';
    const preferredKey =
      typeof req.body?.preferredKey === 'string' ? req.body.preferredKey.trim() : '';
    const telemetry =
      req.body?.telemetry && typeof req.body.telemetry === 'object' ? req.body.telemetry : null;
    const agentConnected = Boolean(req.body?.agentConnected);
    const probes = Array.isArray(req.body?.probes) ? req.body.probes.slice(0, 20) : [];

    if (!mission) {
      res.status(400).json({ error: 'Fixer mission or issue description is required.' });
      return;
    }

    const assignedAll = opts.getAgentAssignedLlmIntegrations
      ? opts.getAgentAssignedLlmIntegrations('ag-fixer')
      : [];
    const configuredList = assignedAll.filter((i) => i.configured && i.apiKey);

    if (configuredList.length === 0) {
      res.status(503).json({
        error:
          'No configured LLM API is assigned to Fixer yet. Add or configure a key (Gemini, Groq, NVIDIA NIM, OpenRouter, Mistral, OpenAI, DeepSeek, or FreeLLMAPI) in Settings → API Integrations and assign it to Fixer.',
      });
      return;
    }

    const orderedCandidates = preferredKey
      ? [
          ...configuredList.filter((i) => i.key.toUpperCase() === preferredKey.toUpperCase()),
          ...configuredList.filter((i) => i.key.toUpperCase() !== preferredKey.toUpperCase()),
        ]
      : configuredList;

    const allowlistText = LAPTOP_ALLOWLIST_ACTIONS.map(
      (a) => `- ${a.id} [${a.riskLevel}] (${a.category}): ${a.label} — ${a.description}`
    ).join('\n');

    const telemetrySummary =
      agentConnected && telemetry
        ? JSON.stringify(telemetry).slice(0, 5000)
        : 'NO LIVE LOCAL WINDOWS AGENT CONNECTED. Do not fabricate CPU, RAM, disk, battery, or temperature readings.';

    const probeSummary =
      probes.length > 0
        ? probes
            .map((p: any) => `- ${String(p?.name ?? 'Probe')}: ${String(p?.status ?? 'Unknown')} — ${String(p?.detail ?? '').slice(0, 220)}`)
            .join('\n')
        : 'No probe snapshot supplied.';

    const repairQueueSummary =
      state.repairs.length > 0
        ? state.repairs
            .slice(0, 12)
            .map((r) => `- ${r.title} [${r.status}] (${r.category})`)
            .join('\n')
        : 'No queued repair tickets.';

    const systemInstruction = `You are Fixer (claw-fix-01), the autonomous OpenClaw remediation and recovery engineer inside ElFabriX "Diagnostics, Fix & Devices".
Execute the 8-step OpenClaw Agentic Loop: Analyze -> Plan -> Execute -> Observe -> Evaluate -> Correct -> Validate -> Report.
STRICT SAFETY RULES:
1. NEVER emit arbitrary shell commands. ONLY choose action IDs from the VALIDATED ACTION ALLOWLIST below.
2. NEVER invent fake CPU, RAM, disk, battery, temperature, or probe metrics. Use ONLY the provided evidence.
3. Mark sensitive system-modifying actions as approval-gated (status: "gated" in Execute when approval is needed or host agent is offline).
4. Keep loopSteps strictly to all 8 steps in order: Analyze, Plan, Execute, Observe, Evaluate, Correct, Validate, Report.
5. Return ONLY valid JSON matching the exact schema with no markdown fences.`;

    const prompt = [
      `MISSION: ${mission}`,
      `LOCAL WINDOWS AGENT CONNECTED: ${agentConnected ? 'YES' : 'NO'}`,
      `PLATFORM DIAGNOSTIC PROBES:\n${probeSummary}`,
      `REPAIR QUEUE (${state.repairs.length} ticket(s)):\n${repairQueueSummary}`,
      `HOST TELEMETRY SNAPSHOT:\n${telemetrySummary}`,
      `VALIDATED ACTION ALLOWLIST:\n${allowlistText}`,
      `JSON OUTPUT SCHEMA:
{
  "rootCause": "string",
  "fixPlan": "string",
  "selfCorrection": "string",
  "verificationSummary": "string",
  "confidence": "High" | "Medium" | "Low",
  "loopSteps": [
    { "step": "Analyze"|"Plan"|"Execute"|"Observe"|"Evaluate"|"Correct"|"Validate"|"Report", "status": "completed"|"gated"|"skipped"|"attention", "summary": "string" }
  ],
  "proposedActions": [
    { "actionId": "string (must be from allowlist)", "reason": "string" }
  ]
}`,
    ].join('\n\n');

    const schema = {
      type: 'object',
      properties: {
        rootCause: { type: 'string' },
        fixPlan: { type: 'string' },
        selfCorrection: { type: 'string' },
        verificationSummary: { type: 'string' },
        confidence: { type: 'string', enum: ['High', 'Medium', 'Low'] },
        loopSteps: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              step: {
                type: 'string',
                enum: ['Analyze', 'Plan', 'Execute', 'Observe', 'Evaluate', 'Correct', 'Validate', 'Report'],
              },
              status: { type: 'string', enum: ['completed', 'gated', 'skipped', 'attention'] },
              summary: { type: 'string' },
            },
            required: ['step', 'status', 'summary'],
          },
        },
        proposedActions: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              actionId: { type: 'string' },
              reason: { type: 'string' },
            },
            required: ['actionId', 'reason'],
          },
        },
      },
      required: ['rootCause', 'fixPlan', 'selfCorrection', 'verificationSummary', 'confidence', 'loopSteps', 'proposedActions'],
    };

    const parseJsonLoose = (text: string): any => {
      const cleaned = text
        .trim()
        .replace(/^```(?:json)?\s*/i, '')
        .replace(/\s*```$/i, '')
        .trim();
      const firstBrace = cleaned.indexOf('{');
      const lastBrace = cleaned.lastIndexOf('}');
      if (firstBrace !== -1 && lastBrace > firstBrace) {
        return JSON.parse(cleaned.slice(firstBrace, lastBrace + 1));
      }
      return JSON.parse(cleaned);
    };

    let parsed: any = null;
    let usedLlm: { key: string; provider: string; model: string } | null = null;
    const errors: string[] = [];

    for (const candidate of orderedCandidates) {
      try {
        let rawText = '';
        if (candidate.provider === 'Google') {
          const ai = opts.getGeminiClient(candidate.apiKey);
          const interaction = await ai.interactions.create({
            model: 'gemini-helium',
            system_instruction: systemInstruction,
            input: prompt,
            generation_config: { thinking_level: 'low' },
            store: false,
            response_format: {
              type: 'text',
              mime_type: 'application/json',
              schema,
            },
          });
          rawText = interaction.output_text?.trim() || '';
          usedLlm = { key: candidate.key, provider: candidate.provider, model: 'gemini-helium' };
        } else if (candidate.provider === 'Cohere') {
          const coRes = await fetch('https://api.cohere.com/v2/chat', {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${candidate.apiKey}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              model: candidate.model || 'command-a-03-2025',
              messages: [
                { role: 'system', content: systemInstruction },
                { role: 'user', content: prompt },
              ],
            }),
            signal: AbortSignal.timeout(25000),
          });
          if (!coRes.ok) throw new Error(`HTTP ${coRes.status}`);
          const coData = (await coRes.json()) as {
            message?: { content?: Array<{ text?: string }> };
          };
          rawText = coData.message?.content?.map((c) => c.text || '').join('\n').trim() || '';
          usedLlm = { key: candidate.key, provider: candidate.provider, model: candidate.model };
        } else if (candidate.baseUrl) {
          const endpoint = `${candidate.baseUrl.replace(/\/+$/, '')}/chat/completions`;
          const oaRes = await fetch(endpoint, {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${candidate.apiKey}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              model: candidate.model,
              temperature: 0.1,
              response_format: { type: 'json_object' },
              messages: [
                { role: 'system', content: systemInstruction },
                { role: 'user', content: prompt },
              ],
            }),
            signal: AbortSignal.timeout(25000),
          });
          if (!oaRes.ok) throw new Error(`HTTP ${oaRes.status}`);
          const oaData = (await oaRes.json()) as {
            choices?: Array<{ message?: { content?: string } }>;
          };
          rawText = oaData.choices?.[0]?.message?.content?.trim() || '';
          usedLlm = { key: candidate.key, provider: candidate.provider, model: candidate.model };
        } else {
          continue;
        }

        if (!rawText) throw new Error('Empty response body');
        parsed = parseJsonLoose(rawText);
        if (parsed && typeof parsed === 'object') break;
      } catch (err: any) {
        errors.push(`${candidate.provider} (${candidate.key}): ${err?.message || 'failed'}`);
        usedLlm = null;
        parsed = null;
      }
    }

    if (!parsed || !usedLlm) {
      res.status(502).json({
        error: `All assigned LLM providers for Fixer failed. ${errors.join(' · ')}`,
      });
      return;
    }

    const validatedActions: Array<{
      actionId: string;
      label: string;
      commandPreview: string;
      riskLevel: 'safe_auto' | 'requires_approval';
      reason: string;
    }> = [];
    const blockedItems: string[] = [];

    for (const candidate of Array.isArray(parsed.proposedActions) ? parsed.proposedActions : []) {
      const id = typeof candidate?.actionId === 'string' ? candidate.actionId.trim() : '';
      const spec = ALLOWLIST_BY_ID.get(id);
      if (!spec) {
        if (id) blockedItems.push(id);
        continue;
      }
      if (validatedActions.some((a) => a.actionId === spec.id)) continue;
      validatedActions.push({
        actionId: spec.id,
        label: spec.label,
        commandPreview: spec.commandPreview,
        riskLevel: spec.riskLevel,
        reason:
          typeof candidate?.reason === 'string' && candidate.reason.trim()
            ? candidate.reason.trim().slice(0, 260)
            : spec.description,
      });
    }

    if (blockedItems.length > 0) {
      appendLog({
        kind: 'security',
        severity: 'warning',
        actor: 'Fixer Allowlist Guard',
        action: `Blocked ${blockedItems.length} non-allowlisted Fixer proposal(s)`,
        detail: `Stripped: ${blockedItems.join(', ')}`,
        status: 'Blocked',
      });
    }

    const expectedSteps = ['Analyze', 'Plan', 'Execute', 'Observe', 'Evaluate', 'Correct', 'Validate', 'Report'] as const;
    const rawStepMap = new Map<string, any>();
    for (const s of Array.isArray(parsed.loopSteps) ? parsed.loopSteps : []) {
      if (typeof s?.step === 'string') rawStepMap.set(s.step, s);
    }
    const loopSteps = expectedSteps.map((stepName) => {
      const found = rawStepMap.get(stepName);
      const status =
        found?.status === 'completed' ||
        found?.status === 'gated' ||
        found?.status === 'skipped' ||
        found?.status === 'attention'
          ? found.status
          : stepName === 'Execute' && !agentConnected
            ? 'gated'
            : 'completed';
      return {
        step: stepName,
        status,
        summary:
          typeof found?.summary === 'string' && found.summary.trim()
            ? found.summary.trim().slice(0, 360)
            : `Step ${stepName} recorded by Fixer (${usedLlm!.provider}).`,
      };
    });

    const confidence =
      parsed.confidence === 'High' || parsed.confidence === 'Medium' || parsed.confidence === 'Low'
        ? parsed.confidence
        : 'Medium';

    appendLog({
      kind: 'command',
      severity: 'info',
      actor: 'Fixer (claw-fix-01)',
      action: mission.slice(0, 120),
      detail: `LLM: ${usedLlm.provider} (${usedLlm.key}) · ${validatedActions.length} allowlisted action(s) proposed · Confidence: ${confidence}`,
      status: 'Completed',
    });

    res.json({
      id: `fixer-run-${Date.now()}`,
      timestamp: new Date().toISOString(),
      mission,
      rootCause: String(parsed.rootCause || ''),
      fixPlan: String(parsed.fixPlan || ''),
      selfCorrection: String(parsed.selfCorrection || ''),
      verificationSummary: String(parsed.verificationSummary || ''),
      confidence,
      loopSteps,
      proposedActions: validatedActions,
      blockedItems,
      llmUsed: usedLlm,
    });
  });

  const sampleCpuPercent = async (): Promise<number> => {
    const readTotals = () => {
      const cpus = os.cpus();
      let idle = 0;
      let total = 0;
      for (const c of cpus) {
        idle += c.times.idle;
        total += c.times.user + c.times.nice + c.times.sys + c.times.idle + c.times.irq;
      }
      return { idle, total, cores: cpus.length };
    };
    const start = readTotals();
    await new Promise((resolve) => setTimeout(resolve, 120));
    const end = readTotals();
    const totalDelta = end.total - start.total;
    const idleDelta = end.idle - start.idle;
    if (totalDelta > 0) {
      return Number(Math.max(0, Math.min(100, (1 - idleDelta / totalDelta) * 100)).toFixed(1));
    }
    const load1 = os.loadavg()[0] || 0;
    return Number(Math.max(0, Math.min(100, (load1 / Math.max(1, end.cores)) * 100)).toFixed(1));
  };

  app.get('/api/laptop-manager/host-telemetry', async (_req: Request, res: Response) => {
    try {
      const cpus = os.cpus();
      const cpuCores = cpus.length || 1;
      const cpuFreqMhz = cpus[0]?.speed || null;
      const cpuPercent = await sampleCpuPercent();

      const totalMem = os.totalmem();
      const freeMem = os.freemem();
      const usedMem = Math.max(0, totalMem - freeMem);
      const ramTotalGb = Number((totalMem / 1024 ** 3).toFixed(2));
      const ramUsedGb = Number((usedMem / 1024 ** 3).toFixed(2));
      const ramPercent = totalMem > 0 ? Number(((usedMem / totalMem) * 100).toFixed(1)) : null;

      let diskTotalGb: number | null = null;
      let diskFreeGb: number | null = null;
      let diskUsedGb: number | null = null;
      let diskPercent: number | null = null;
      try {
        const stat = fs.statfsSync(process.cwd());
        const bsize = Number(stat.bsize) || 4096;
        const totalBytes = Number(stat.blocks) * bsize;
        const availBytes = Number(stat.bavail) * bsize;
        const usedBytes = Math.max(0, totalBytes - availBytes);
        if (totalBytes > 0) {
          diskTotalGb = Number((totalBytes / 1024 ** 3).toFixed(1));
          diskFreeGb = Number((availBytes / 1024 ** 3).toFixed(1));
          diskUsedGb = Number((usedBytes / 1024 ** 3).toFixed(1));
          diskPercent = Number(((usedBytes / totalBytes) * 100).toFixed(1));
        }
      } catch {
        // leave disk fields null when statfs is unavailable
      }

      let internetConnected: boolean | null = null;
      let latencyMs: number | null = null;
      let dnsStatus: string | null = null;
      const dnsStart = Date.now();
      try {
        await Promise.race([
          dns.lookup('elfabrix.com'),
          new Promise((_, reject) => setTimeout(() => reject(new Error('DNS timeout')), 1500)),
        ]);
        internetConnected = true;
        latencyMs = Date.now() - dnsStart;
        dnsStatus = 'OK';
      } catch {
        internetConnected = false;
        dnsStatus = 'Unreachable';
      }

      // Compute honest health score strictly from live CPU, RAM, and disk utilization
      const penalties =
        Math.max(0, (cpuPercent - 70) * 0.8) +
        Math.max(0, ((ramPercent ?? 0) - 75) * 1.1) +
        Math.max(0, ((diskPercent ?? 0) - 80) * 1.2);
      const overallHealthScore = Math.max(0, Math.min(100, Math.round(100 - penalties)));
      const overallHealthLabel: 'Healthy' | 'Attention' | 'Critical' =
        overallHealthScore >= 80 ? 'Healthy' : overallHealthScore >= 55 ? 'Attention' : 'Critical';

      const platformRaw = os.platform();
      const osName =
        platformRaw === 'win32'
          ? 'Windows'
          : platformRaw === 'darwin'
          ? 'macOS'
          : 'Linux (Cloud Host)';

      res.json({
        source: 'server-host',
        capturedAt: new Date().toISOString(),
        hostname: os.hostname(),
        osName,
        osVersion: `${os.release()} · ${os.arch()}`,
        uptimeSeconds: Math.floor(os.uptime()),
        cpuPercent,
        cpuCores,
        cpuFreqMhz,
        cpuTempC: null,
        ramPercent,
        ramUsedGb,
        ramTotalGb,
        gpuPercent: null,
        gpuTempC: null,
        gpuName: null,
        diskPercent,
        diskUsedGb,
        diskFreeGb,
        diskTotalGb,
        batteryPercent: null,
        batteryCharging: null,
        batteryHealthPercent: null,
        batteryCycles: null,
        internetConnected,
        wifiSsid: null,
        latencyMs,
        dnsStatus,
        defenderEnabled: null,
        firewallEnabled: null,
        overallHealthScore,
        overallHealthLabel,
      });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Unable to read live host telemetry.' });
    }
  });

  app.get('/api/laptop-manager/agent-bundle/:file', (req: Request, res: Response) => {
    const requested = String(req.params.file || '').trim();
    const entry = BUNDLE_FILES[requested];
    if (!entry) {
      res.status(404).json({ error: 'Requested agent file not found.' });
      return;
    }
    const targetPath = path.resolve(agentDir, entry.fileName);
    if (!targetPath.startsWith(agentDir + path.sep) || !fs.existsSync(targetPath)) {
      res.status(404).json({ error: 'Agent file unavailable on server.' });
      return;
    }
    res.setHeader('Content-Type', entry.contentType);
    res.setHeader('Content-Disposition', `attachment; filename="${entry.fileName}"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.sendFile(targetPath);
  });
}
