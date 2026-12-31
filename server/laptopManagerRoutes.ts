import type { Express, Request, Response } from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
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
  updatedAt: string;
}

interface LaptopManagerPersistedState {
  logs: LaptopActivityLog[];
  repairs: LaptopRepairTicket[];
  schedules: LaptopScheduleItem[];
  telegram: LaptopTelegramSettings;
  telegramPairing: TelegramPairingState;
  approvedDirs: string[];
}

const DEFAULT_TELEGRAM_PAIRING: TelegramPairingState = {
  botUsername: '@Master_ElFabriX_bot',
  botId: '9132285805',
  userId: '8345352256',
  pairingCode: 'W3BLJ25G',
  pairingApproved: false,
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
        },
        approvedDirs:
          Array.isArray(parsed.approvedDirs) && parsed.approvedDirs.length > 0
            ? parsed.approvedDirs.filter((d): d is string => typeof d === 'string').slice(0, 12)
            : ['Downloads', 'Documents', 'Desktop'],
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
      allowlistCount: LAPTOP_ALLOWLIST_ACTIONS.length,
      counts: {
        logs: state.logs.length,
        repairs: state.repairs.length,
        pendingApprovals: state.repairs.filter((r) => r.status === 'Awaiting Approval').length,
        activeSchedules: state.schedules.filter((s) => s.enabled).length,
      },
    });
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

    state.telegramPairing = {
      botUsername: normalizedBot,
      botId,
      userId,
      pairingCode,
      pairingApproved: Boolean(body.pairingApproved ?? state.telegramPairing.pairingApproved),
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

  app.post('/api/laptop-manager/telegram/send', async (req: Request, res: Response) => {
    let botToken = readSecret('TELEGRAM_BOT_TOKEN');
    if (!botToken && opts.ensureEnvSecretsHydrated) {
      await opts.ensureEnvSecretsHydrated();
      botToken = readSecret('TELEGRAM_BOT_TOKEN');
    }
    const rawEnvChatId = readSecret('TELEGRAM_CHAT_ID');
    const safeEnvChatId =
      rawEnvChatId && rawEnvChatId !== state.telegramPairing.botId.trim() ? rawEnvChatId : '';
    const chatId = safeEnvChatId || state.telegramPairing.userId.trim() || '';
    const message = typeof req.body?.message === 'string' ? req.body.message.trim().slice(0, 3500) : '';
    const title = typeof req.body?.title === 'string' ? req.body.title.trim().slice(0, 120) : 'ElFabriX Alert';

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
      const text = `[ElFabriX AI Laptop Manager]\n${title}\n\n${message}`;
      const tgRes = await fetch(`https://api.telegram.org/bot${encodeURIComponent(botToken)}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: chatId,
          text,
          disable_web_page_preview: true,
        }),
      });
      const data = (await tgRes.json().catch(() => ({}))) as { ok?: boolean; description?: string };
      if (!tgRes.ok || !data.ok) {
        appendLog({
          kind: 'telegram',
          severity: 'error',
          actor: 'Telegram Bridge',
          action: `Telegram delivery failed: ${title}`,
          detail: data.description || `HTTP ${tgRes.status}`,
          status: 'Failed',
        });
        res.status(502).json({ error: data.description || 'Telegram Bot API rejected message.' });
        return;
      }

      appendLog({
        kind: 'telegram',
        severity: 'success',
        actor: 'Telegram Bridge',
        action: `Sent Telegram alert: ${title}`,
        detail: message.slice(0, 220),
        status: 'Completed',
      });
      res.json({ ok: true, message: 'Telegram notification delivered.' });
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
    let botToken = readSecret('TELEGRAM_BOT_TOKEN');
    if (!botToken && opts.ensureEnvSecretsHydrated) {
      await opts.ensureEnvSecretsHydrated();
      botToken = readSecret('TELEGRAM_BOT_TOKEN');
    }
    const rawEnvChatId = readSecret('TELEGRAM_CHAT_ID');
    const envChatId =
      rawEnvChatId && rawEnvChatId !== state.telegramPairing.botId.trim() ? rawEnvChatId : '';
    const targetChatId = envChatId || state.telegramPairing.userId.trim() || '';

    type ChatItem = {
      id: string;
      direction: 'inbound' | 'outbound' | 'system';
      sender: string;
      text: string;
      timestamp: string;
      status?: string;
    };

    const loggedMessages: ChatItem[] = state.logs
      .filter((l) => l.kind === 'telegram')
      .slice(0, 40)
      .map((l) => ({
        id: l.id,
        direction: l.action.startsWith('Sent Telegram') ? 'outbound' : 'system',
        sender: l.actor || 'Telegram Bridge',
        text: l.detail ? `${l.action} — ${l.detail}` : l.action,
        timestamp: l.timestamp,
        status: l.status,
      }));

    let inboundMessages: ChatItem[] = [];
    let botReachable = false;
    let notice: string | undefined;

    if (botToken) {
      try {
        const tgRes = await fetch(
          `https://api.telegram.org/bot${encodeURIComponent(botToken)}/getUpdates?limit=25&timeout=0`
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
              from?: { first_name?: string; username?: string };
            };
          }>;
        };
        if (tgRes.ok && data.ok && Array.isArray(data.result)) {
          botReachable = true;
          inboundMessages = data.result
            .filter((u) => {
              if (!u.message?.text) return false;
              if (!targetChatId) return true;
              return String(u.message.chat?.id ?? '') === targetChatId;
            })
            .map((u) => {
              const m = u.message!;
              const senderName =
                m.from?.first_name || (m.from?.username ? `@${m.from.username}` : 'Telegram User');
              return {
                id: `tg-in-${u.update_id}`,
                direction: 'inbound' as const,
                sender: senderName,
                text: m.text || '',
                timestamp: new Date(m.date * 1000).toISOString(),
                status: 'Received',
              };
            });
        } else {
          notice = data.description || 'Could not read Telegram updates.';
        }
      } catch (err: any) {
        notice = err?.message || 'Unable to reach Telegram Bot API.';
      }
    } else {
      notice = 'Open AI Studio Settings (gear icon) → Secrets and add TELEGRAM_BOT_TOKEN (or add it under Settings → API Integrations), then click Refresh.';
    }

    const combined = [...inboundMessages, ...loggedMessages]
      .sort((a, b) => a.timestamp.localeCompare(b.timestamp))
      .slice(-60);

    res.json({
      configured: Boolean(botToken && targetChatId),
      botConfigured: Boolean(botToken),
      chatConfigured: Boolean(targetChatId),
      botReachable,
      botUsername: state.telegramPairing.botUsername || '@Master_ElFabriX_bot',
      chatIdSource: envChatId
        ? 'env'
        : state.telegramPairing.userId.trim()
          ? 'pairing'
          : 'none',
      notice,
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
