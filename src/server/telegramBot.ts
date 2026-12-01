import crypto from 'node:crypto';
import type express from 'express';
import {
  FirstyApiError,
  getConnectionStatus,
  getEsimInstallLinks,
  getEsimUsage,
  listCatalogPackages,
  listProfiles,
  orderEsim,
  orderEsimPackage,
} from './firstyClient.ts';
import {
  SANDBOX_PLAN_REFERENCE,
  SANDBOX_VARIANT,
  TOP_UP_URL,
  type TelegramBotStatus,
} from '../types/firsty.ts';

const TELEGRAM_API_ORIGIN = 'https://api.telegram.org';
const REFERENCE_REGEX = /^[A-Za-z0-9_-]{4,64}$/;
const CHAT_ID_REGEX = /^-?\d{1,20}$/;

export const TELEGRAM_COMMANDS: Array<{ command: string; description: string }> = [
  { command: '/start', description: 'Welcome message and your Telegram Chat ID' },
  { command: '/myid', description: 'Show your numeric Telegram Chat ID for allowlisting' },
  { command: '/status', description: 'Firsty account connection and 25-eSIM test quota' },
  { command: '/esims', description: 'List eSIM profiles on the highfish AI test account' },
  { command: '/usage <profileRef> <esimRef>', description: 'Real-time data usage for an eSIM' },
  { command: '/qr <profileRef> <esimRef>', description: 'LPA activation code & iOS/Android install links' },
  { command: '/order [externalId]', description: 'Order a free sandbox eSIM + 50 GB test plan' },
  { command: '/plans', description: 'List Firsty catalog plans' },
  { command: '/help', description: 'Show available bot commands' },
];

interface TelegramApiResponse<T> {
  ok: boolean;
  result?: T;
  description?: string;
}

interface TelegramUpdate {
  update_id?: number;
  message?: {
    message_id?: number;
    text?: string;
    chat?: {
      id: number;
      type?: string;
    };
    from?: {
      id?: number;
      username?: string;
      first_name?: string;
    };
  };
}

function getBotToken(): string | null {
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
  return token && token.length > 10 ? token : null;
}

function getWebhookSecret(): string | null {
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET?.trim();
  return secret && secret.length > 0 ? secret : null;
}

export function getAllowedChatIds(): string[] {
  const raw = process.env.TELEGRAM_ALLOWED_CHAT_IDS?.trim();
  if (!raw) return [];
  return Array.from(
    new Set(
      raw
        .split(/[,\s]+/)
        .map((id) => id.trim())
        .filter((id) => CHAT_ID_REGEX.test(id))
    )
  );
}

function constantTimeEqual(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a).digest();
  const hashB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

export function verifyTelegramWebhookSecret(req: express.Request): boolean {
  const expected = getWebhookSecret();
  if (!expected) return false;
  const header = req.header('x-telegram-bot-api-secret-token');
  if (!header || typeof header !== 'string') return false;
  return constantTimeEqual(header, expected);
}

function isSafePublicHttpsUrl(raw: string): boolean {
  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    return false;
  }
  if (parsed.protocol !== 'https:') return false;
  const host = parsed.hostname.toLowerCase();
  if (
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '::1' ||
    host === '0.0.0.0' ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.startsWith('10.') ||
    host.startsWith('192.168.') ||
    host.startsWith('169.254.') ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
  ) {
    return false;
  }
  return true;
}

export function resolvePublicAppBaseUrl(req?: express.Request): string | null {
  const fromEnv = process.env.APP_URL?.trim();
  if (fromEnv && isSafePublicHttpsUrl(fromEnv)) {
    return fromEnv.replace(/\/+$/, '');
  }
  if (req) {
    const protoHeader = (req.header('x-forwarded-proto') || req.protocol || '').split(',')[0].trim();
    const hostHeader = (req.header('x-forwarded-host') || req.header('host') || '').split(',')[0].trim();
    if (protoHeader === 'https' && hostHeader) {
      const candidate = `https://${hostHeader}`;
      if (isSafePublicHttpsUrl(candidate)) {
        return candidate.replace(/\/+$/, '');
      }
    }
  }
  return null;
}

async function callTelegramApi<T>(
  method: string,
  payload?: Record<string, unknown>
): Promise<T> {
  const token = getBotToken();
  if (!token) {
    throw new Error(
      'TELEGRAM_BOT_TOKEN is not configured. Add it in AI Studio Settings -> Secrets.'
    );
  }

  const response = await fetch(`${TELEGRAM_API_ORIGIN}/bot${token}/${method}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify(payload || {}),
  });

  let parsed: TelegramApiResponse<T> | null = null;
  try {
    parsed = (await response.json()) as TelegramApiResponse<T>;
  } catch {
    parsed = null;
  }

  if (!response.ok || !parsed?.ok) {
    throw new Error(parsed?.description || `Telegram API error (HTTP ${response.status})`);
  }

  return parsed.result as T;
}

export async function sendTelegramMessage(chatId: string | number, text: string): Promise<void> {
  const chatIdStr = String(chatId).trim();
  if (!CHAT_ID_REGEX.test(chatIdStr)) {
    throw new Error('Invalid Telegram chat ID. Use a numeric chat ID.');
  }
  const safeText = text.trim().slice(0, 4000);
  if (!safeText) {
    throw new Error('Message text cannot be empty.');
  }
  await callTelegramApi('sendMessage', {
    chat_id: chatIdStr,
    text: safeText,
    disable_web_page_preview: true,
  });
}

export async function getTelegramStatus(req?: express.Request): Promise<TelegramBotStatus> {
  const token = getBotToken();
  const webhookSecretConfigured = Boolean(getWebhookSecret());
  const allowedChatIds = getAllowedChatIds();
  const publicBase = resolvePublicAppBaseUrl(req);
  const recommendedWebhookUrl = publicBase ? `${publicBase}/api/telegram/webhook` : null;

  if (!token) {
    return {
      configured: false,
      connected: false,
      webhookSecretConfigured,
      allowedChatCount: allowedChatIds.length,
      allowedChatIds,
      bot: null,
      webhook: null,
      recommendedWebhookUrl,
      commands: TELEGRAM_COMMANDS,
    };
  }

  try {
    const [me, webhookInfo] = await Promise.all([
      callTelegramApi<{ id: number; username?: string; first_name?: string }>('getMe'),
      callTelegramApi<{
        url?: string;
        pending_update_count?: number;
        last_error_date?: number;
        last_error_message?: string;
      }>('getWebhookInfo'),
    ]);

    return {
      configured: true,
      connected: true,
      webhookSecretConfigured,
      allowedChatCount: allowedChatIds.length,
      allowedChatIds,
      bot: {
        id: me.id,
        username: me.username || 'unknown',
        firstName: me.first_name || 'Bot',
      },
      webhook: {
        url: webhookInfo.url || '',
        pendingUpdateCount: webhookInfo.pending_update_count ?? 0,
        lastErrorDate: webhookInfo.last_error_date ?? null,
        lastErrorMessage: webhookInfo.last_error_message ?? null,
      },
      recommendedWebhookUrl,
      commands: TELEGRAM_COMMANDS,
    };
  } catch (err) {
    return {
      configured: true,
      connected: false,
      webhookSecretConfigured,
      allowedChatCount: allowedChatIds.length,
      allowedChatIds,
      bot: null,
      webhook: null,
      recommendedWebhookUrl,
      commands: TELEGRAM_COMMANDS,
      error: err instanceof Error ? err.message : 'Failed to reach Telegram Bot API',
    };
  }
}

export async function registerTelegramWebhook(req?: express.Request): Promise<{
  webhookUrl: string;
}> {
  const secret = getWebhookSecret();
  if (!secret) {
    throw new Error(
      'TELEGRAM_WEBHOOK_SECRET must be set in AI Studio Settings -> Secrets before registering a webhook.'
    );
  }
  const publicBase = resolvePublicAppBaseUrl(req);
  if (!publicBase) {
    throw new Error(
      'Could not determine a public HTTPS APP_URL for the Telegram webhook. Check APP_URL configuration.'
    );
  }
  const webhookUrl = `${publicBase}/api/telegram/webhook`;
  if (!isSafePublicHttpsUrl(webhookUrl)) {
    throw new Error('Telegram webhooks require a public HTTPS URL.');
  }

  await callTelegramApi('setWebhook', {
    url: webhookUrl,
    secret_token: secret,
    allowed_updates: ['message'],
    drop_pending_updates: false,
  });

  // Register slash command suggestions with Telegram (non-fatal if it fails)
  try {
    await callTelegramApi('setMyCommands', {
      commands: [
        { command: 'status', description: 'Firsty account & 25-eSIM test quota' },
        { command: 'esims', description: 'List highfish AI eSIM profiles' },
        { command: 'usage', description: 'Usage: /usage <profileRef> <esimRef>' },
        { command: 'qr', description: 'Install links: /qr <profileRef> <esimRef>' },
        { command: 'order', description: 'Order a free sandbox eSIM + 50 GB plan' },
        { command: 'plans', description: 'List Firsty catalog plans' },
        { command: 'myid', description: 'Show your Telegram Chat ID' },
        { command: 'help', description: 'Show all bot commands' },
      ],
    });
  } catch {
    // Non-blocking
  }

  return { webhookUrl };
}

export async function deleteTelegramWebhook(): Promise<void> {
  await callTelegramApi('deleteWebhook', { drop_pending_updates: false });
}

function formatDataAmount(amount: number, unit?: string): string {
  const normalizedUnit = (unit || 'MB').toUpperCase();
  if (normalizedUnit === 'MB' && amount >= 1024) {
    return `${(amount / 1024).toFixed(2)} GB`;
  }
  if (normalizedUnit === 'KB' && amount >= 1024 * 1024) {
    return `${(amount / (1024 * 1024)).toFixed(2)} GB`;
  }
  return `${amount.toLocaleString()} ${unit || 'MB'}`;
}

function formatFirstyError(err: unknown): string {
  if (err instanceof FirstyApiError) {
    return `Firsty API error (${err.payload.status}): ${err.payload.title}${err.payload.detail ? ` — ${err.payload.detail}` : ''}`;
  }
  return err instanceof Error ? err.message : 'Unexpected error while calling Firsty API.';
}

async function buildCommandReply(chatId: string, rawText: string): Promise<string> {
  const parts = rawText.trim().split(/\s+/);
  const command = (parts[0] || '').toLowerCase().split('@')[0];
  const args = parts.slice(1);
  const allowedIds = getAllowedChatIds();
  const isAuthorized = allowedIds.length > 0 && allowedIds.includes(chatId);

  if (command === '/myid') {
    return [
      `Your Telegram Chat ID: ${chatId}`,
      isAuthorized
        ? 'Status: Authorized for highfish AI Firsty commands.'
        : 'Status: Not authorized yet. Add this ID to TELEGRAM_ALLOWED_CHAT_IDS in AI Studio Settings -> Secrets.',
    ].join('\n');
  }

  if (command === '/start' || command === '/help') {
    const lines = [
      'highfish AI — Firsty eSIM Bot',
      `Your Chat ID: ${chatId} (${isAuthorized ? 'Authorized' : 'Not allowlisted'})`,
      '',
      'Commands:',
      '/status — Account & 25-eSIM test quota',
      '/esims — List eSIM profiles',
      '/usage <profileRef> <esimRef> — Real-time data usage',
      '/qr <profileRef> <esimRef> — LPA code & iOS/Android install links',
      '/order [externalId] — Order free sandbox eSIM + 50 GB test plan',
      '/plans — Catalog plans',
      '/myid — Show your numeric Chat ID',
    ];
    if (!isAuthorized) {
      lines.push(
        '',
        'Add your Chat ID to TELEGRAM_ALLOWED_CHAT_IDS in Secrets to enable Firsty commands.'
      );
    }
    return lines.join('\n');
  }

  if (!isAuthorized) {
    return [
      'Access denied: this Telegram chat is not allowlisted.',
      `Your Chat ID: ${chatId}`,
      'Add it to TELEGRAM_ALLOWED_CHAT_IDS in AI Studio Settings -> Secrets.',
    ].join('\n');
  }

  try {
    if (command === '/status') {
      const status = await getConnectionStatus();
      if (!status.connected || !status.account) {
        return `Firsty API is not connected: ${status.error?.title || 'Check FIRSTY_CLIENT_ID and FIRSTY_CLIENT_SECRET.'}`;
      }
      return [
        `highfish AI — Firsty (${status.environment.toUpperCase()})`,
        `Account: ${status.account.name} (${status.account.clientReference})`,
        `Test Quota: ${status.profileCount ?? 0} / ${status.account.limits.maxProfiles} eSIMs used`,
        `API: ${status.apiBaseUrl}`,
      ].join('\n');
    }

    if (command === '/esims') {
      const profiles = await listProfiles(25);
      if (profiles.length === 0) {
        return 'No eSIM profiles found on this Firsty test account yet. Send /order to create a free sandbox eSIM.';
      }
      const lines = [`eSIM Inventory (${profiles.length} profiles):`];
      for (const p of profiles.slice(0, 15)) {
        const variant = p.esim.esimVariant || 'unknown';
        lines.push(
          `\n• ${p.esim.iccid} [${variant} · ${p.esim.lifecycleStatus}]`,
          `  profileRef: ${p.profileReference}`,
          `  esimRef: ${p.esim.esimReference}`
        );
      }
      if (profiles.length > 15) {
        lines.push(`\nShowing 15 of ${profiles.length} profiles.`);
      }
      lines.push('\nTip: /usage <profileRef> <esimRef> or /qr <profileRef> <esimRef>');
      return lines.join('\n');
    }

    if (command === '/usage') {
      const [profileRef, esimRef] = args;
      if (!profileRef || !esimRef || !REFERENCE_REGEX.test(profileRef) || !REFERENCE_REGEX.test(esimRef)) {
        return 'Usage: /usage <profileReference> <esimReference>\nRun /esims first to copy the references.';
      }
      const usage = await getEsimUsage(profileRef, esimRef);
      const lines = [
        `Data Usage for ICCID ${usage.iccid}`,
        `Profile: ${usage.profileReference} · eSIM: ${usage.esimReference}`,
      ];
      const dataTotal = usage.totals?.data;
      if (dataTotal) {
        const pct =
          dataTotal.total > 0 ? Math.min(100, Math.round((dataTotal.used / dataTotal.total) * 100)) : 0;
        lines.push(
          `Total Data: ${formatDataAmount(dataTotal.used, dataTotal.unit)} / ${formatDataAmount(dataTotal.total, dataTotal.unit)} (${pct}% used)`,
          `Remaining: ${formatDataAmount(dataTotal.remaining, dataTotal.unit)}`
        );
      }
      if (usage.packages.length === 0) {
        lines.push('Packages: None attached yet.');
      } else {
        lines.push('', `Packages (${usage.packages.length}):`);
        for (const pkg of usage.packages.slice(0, 5)) {
          lines.push(
            `• ${pkg.packageReference} (${pkg.type}): ${formatDataAmount(pkg.usage.used, pkg.usage.unit)} / ${formatDataAmount(pkg.usage.total, pkg.usage.unit)}`
          );
        }
      }
      return lines.join('\n');
    }

    if (command === '/qr') {
      const [profileRef, esimRef] = args;
      if (!profileRef || !esimRef || !REFERENCE_REGEX.test(profileRef) || !REFERENCE_REGEX.test(esimRef)) {
        return 'Usage: /qr <profileReference> <esimReference>\nRun /esims first to copy the references.';
      }
      const links = await getEsimInstallLinks(profileRef, esimRef);
      const lines = [
        `Install Details for ICCID ${links.iccid}`,
        `Variant: ${links.esimVariant || 'unknown'}`,
        links.activationCode ? `LPA: ${links.activationCode}` : 'LPA: Not available yet',
      ];
      if (links.smdpAddress) lines.push(`SM-DP+: ${links.smdpAddress}`);
      if (links.matchingId) lines.push(`Matching ID: ${links.matchingId}`);
      if (links.iosInstallUrl) lines.push(`iOS Install: ${links.iosInstallUrl}`);
      if (links.androidInstallUrl) lines.push(`Android Install: ${links.androidInstallUrl}`);
      if (links.isSandbox) {
        lines.push(
          '',
          `Note: This is a sandbox eSIM (esimVariant "${SANDBOX_VARIANT}") — it cannot be installed on a phone and provides no real data. Add credit at ${TOP_UP_URL} to unlock real eSIMs.`
        );
      }
      return lines.join('\n');
    }

    if (command === '/order') {
      const rawExternalId = args[0]?.trim() || '';
      if (rawExternalId.length > 100) {
        return 'externalProfileId must be 100 characters or fewer.';
      }
      const idempotencyKey = crypto.randomUUID();
      const esim = await orderEsim({
        esimVariant: SANDBOX_VARIANT,
        externalProfileId: rawExternalId || undefined,
        idempotencyKey,
      });

      let pkgLine = '';
      try {
        const pkg = await orderEsimPackage(esim.profileReference, esim.esimReference, {
          planReference: SANDBOX_PLAN_REFERENCE,
          externalTransactionId: rawExternalId ? `${rawExternalId}-50gb` : `tg-${Date.now()}`,
          idempotencyKey: `${idempotencyKey}-pkg`,
        });
        pkgLine = `Attached Plan: ${pkg.planReference} (${pkg.packageReference})`;
      } catch (pkgErr) {
        pkgLine = `Plan attachment note: ${formatFirstyError(pkgErr)}`;
      }

      return [
        `Ordered Free Sandbox eSIM (esimVariant: "${SANDBOX_VARIANT}")`,
        `ICCID: ${esim.iccid}`,
        `profileRef: ${esim.profileReference}`,
        `esimRef: ${esim.esimReference}`,
        pkgLine,
        '',
        `Important: This is a sandbox eSIM that will not work on a phone and carries no real mobile data. Paid real eSIMs (travel_ota) are disabled in Telegram. To unlock real eSIMs, add credit at ${TOP_UP_URL}`,
      ].join('\n');
    }

    if (command === '/plans') {
      const plans = await listCatalogPackages(25);
      if (plans.length === 0) {
        return 'No catalog plans returned from Firsty.';
      }
      const lines = [`Firsty Catalog Plans (${plans.length} shown):`];
      for (const plan of plans.slice(0, 12)) {
        const isSandboxCompatible = plan.planReference === SANDBOX_PLAN_REFERENCE;
        const badge = isSandboxCompatible ? ' [SANDBOX READY]' : '';
        lines.push(`• ${plan.planReference} — ${plan.name}${badge}`);
      }
      lines.push(
        '',
        `Note: On sandbox eSIMs, use only ${SANDBOX_PLAN_REFERENCE} (50 GB / 30d).`
      );
      return lines.join('\n');
    }

    return 'Unknown command. Send /help to see all highfish AI Firsty commands.';
  } catch (err) {
    return formatFirstyError(err);
  }
}

export async function handleTelegramWebhookUpdate(update: TelegramUpdate): Promise<void> {
  const message = update?.message;
  const chatId = message?.chat?.id;
  const text = typeof message?.text === 'string' ? message.text.trim() : '';

  if (typeof chatId !== 'number' || !text) {
    return;
  }

  const reply = await buildCommandReply(String(chatId), text);
  await sendTelegramMessage(chatId, reply);
}
