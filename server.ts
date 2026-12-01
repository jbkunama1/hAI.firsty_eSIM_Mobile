import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import {
  claimAdminPasscode,
  extractBearerToken,
  getAdminAuthStatus,
  issueAdminToken,
  requireAdmin,
  revokeAdminToken,
  verifyAdminPasscode,
} from './src/server/adminAuth.ts';
import {
  createWebhook,
  deleteWebhook,
  FirstyApiError,
  getConnectionStatus,
  getEsimDetails,
  getEsimInstallLinks,
  getEsimUsage,
  listCatalogPackages,
  listCatalogVariants,
  listEsimPackages,
  listProfiles,
  listWebhookEventTypes,
  listWebhooks,
  orderEsim,
  orderEsimPackage,
  updateEsimLifecycle,
} from './src/server/firstyClient.ts';
import {
  SANDBOX_PLAN_REFERENCE,
  SANDBOX_VARIANT,
  type EsimLifecycleOperation,
  type OrderEsimResponse,
} from './src/types/firsty.ts';
import {
  deleteTelegramWebhook,
  getTelegramStatus,
  handleTelegramWebhookUpdate,
  registerTelegramWebhook,
  sendTelegramMessage,
  verifyTelegramWebhookSecret,
} from './src/server/telegramBot.ts';
import {
  getMcpServerStatus,
  handleMcpMethodNotAllowed,
  handleMcpPost,
  requireMcpAuth,
} from './src/server/mcpServer.ts';

const PORT = Number(process.env.PORT) || 3000;
const REFERENCE_REGEX = /^[A-Za-z0-9_-]{4,64}$/;
const VARIANT_REGEX = /^[a-z0-9_-]{1,50}$/;
const PLAN_REF_REGEX = /^[A-Za-z0-9_-]{2,64}$/;

const LIFECYCLE_OPERATIONS = new Set<EsimLifecycleOperation>([
  'activate',
  'suspend',
  'reactivate',
  'terminate',
]);

function isValidReference(value: unknown): value is string {
  return typeof value === 'string' && REFERENCE_REGEX.test(value);
}

function isSafeWebhookUrl(raw: string): boolean {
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

function sendError(res: express.Response, err: unknown): void {
  if (err instanceof FirstyApiError) {
    res.status(err.payload.status >= 400 && err.payload.status < 600 ? err.payload.status : 502).json({
      error: err.payload,
    });
    return;
  }

  res.status(500).json({
    error: {
      status: 500,
      title: 'Internal server error',
      detail: err instanceof Error ? err.message : 'Unexpected server error',
    },
  });
}

async function startServer(): Promise<void> {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '64kb' }));

  // Lightweight container health check (exposes no secrets or account data)
  app.get('/healthz', (_req, res) => {
    res.json({ status: 'ok' });
  });

  // Protect all Firsty API proxy routes behind site-wide authentication
  app.use('/api/firsty', requireAdmin);

  app.get('/api/firsty/status', async (_req, res) => {
    try {
      const status = await getConnectionStatus();
      res.json(status);
    } catch (err) {
      sendError(res, err);
    }
  });

  app.get('/api/firsty/catalog/packages', async (req, res) => {
    try {
      const limitParam = Number(req.query.limit);
      const limit = Number.isFinite(limitParam) && limitParam > 0 ? Math.min(limitParam, 100) : 100;
      const packages = await listCatalogPackages(limit);
      res.json({ data: packages });
    } catch (err) {
      sendError(res, err);
    }
  });

  app.get('/api/firsty/catalog/variants', async (_req, res) => {
    try {
      const variants = await listCatalogVariants();
      res.json({ data: variants });
    } catch (err) {
      sendError(res, err);
    }
  });

  app.get('/api/firsty/profiles', async (req, res) => {
    try {
      const limitParam = Number(req.query.limit);
      const limit = Number.isFinite(limitParam) && limitParam > 0 ? Math.min(limitParam, 100) : 50;
      const profiles = await listProfiles(limit);
      res.json({ data: profiles });
    } catch (err) {
      sendError(res, err);
    }
  });

  app.post('/api/firsty/esims', async (req, res) => {
    try {
      const body = (req.body || {}) as Record<string, unknown>;
      const esimVariant = typeof body.esimVariant === 'string' ? body.esimVariant.trim() : '';

      if (!esimVariant || !VARIANT_REGEX.test(esimVariant)) {
        res.status(400).json({
          error: {
            status: 400,
            title: 'Invalid esimVariant',
            detail:
              'Every eSIM order must explicitly name an esimVariant (for example "sandbox" or "travel_ota").',
          },
        });
        return;
      }

      const isSandbox = esimVariant === SANDBOX_VARIANT;
      if (!isSandbox && body.confirmPaidOrder !== true) {
        res.status(400).json({
          error: {
            status: 400,
            title: 'Paid order confirmation required',
            detail: `Ordering esimVariant "${esimVariant}" charges your Firsty balance. Confirm the paid order explicitly before submitting.`,
          },
        });
        return;
      }

      const rawExternalId =
        typeof body.externalProfileId === 'string' ? body.externalProfileId.trim() : '';
      if (rawExternalId.length > 255) {
        res.status(400).json({
          error: {
            status: 400,
            title: 'Invalid externalProfileId',
            detail: 'externalProfileId must be 255 characters or fewer.',
          },
        });
        return;
      }

      const idempotencyKey =
        typeof body.idempotencyKey === 'string' && body.idempotencyKey.trim().length >= 8
          ? body.idempotencyKey.trim().slice(0, 128)
          : crypto.randomUUID();

      const esim = await orderEsim({
        esimVariant,
        externalProfileId: rawExternalId || undefined,
        idempotencyKey,
      });

      let attachedPackage = null;
      let packageError = null;

      if (body.attachSandboxPlan === true && isSandbox) {
        try {
          attachedPackage = await orderEsimPackage(esim.profileReference, esim.esimReference, {
            planReference: SANDBOX_PLAN_REFERENCE,
            externalTransactionId: rawExternalId
              ? `${rawExternalId}-50gb`
              : `sandbox-${Date.now()}`,
            idempotencyKey: `${idempotencyKey}-pkg`,
          });
        } catch (pkgErr) {
          packageError =
            pkgErr instanceof FirstyApiError
              ? pkgErr.payload
              : {
                  status: 502,
                  title: 'Package attachment failed',
                  detail: pkgErr instanceof Error ? pkgErr.message : 'Unknown error',
                };
        }
      }

      const payload: OrderEsimResponse = {
        esim,
        attachedPackage,
        packageError,
        isSandbox,
      };
      res.status(201).json(payload);
    } catch (err) {
      sendError(res, err);
    }
  });

  app.get('/api/firsty/profiles/:profileReference/esims/:esimReference', async (req, res) => {
    try {
      const { profileReference, esimReference } = req.params;
      if (!isValidReference(profileReference) || !isValidReference(esimReference)) {
        res.status(400).json({
          error: {
            status: 400,
            title: 'Invalid reference format',
            detail: 'profileReference and esimReference must be valid Firsty identifiers.',
          },
        });
        return;
      }

      const detail = await getEsimDetails(profileReference, esimReference);
      res.json({ data: detail });
    } catch (err) {
      sendError(res, err);
    }
  });

  app.get(
    '/api/firsty/profiles/:profileReference/esims/:esimReference/qrcode',
    async (req, res) => {
      try {
        const { profileReference, esimReference } = req.params;
        if (!isValidReference(profileReference) || !isValidReference(esimReference)) {
          res.status(400).json({
            error: {
              status: 400,
              title: 'Invalid reference format',
              detail: 'profileReference and esimReference must be valid Firsty identifiers.',
            },
          });
          return;
        }

        const installLinks = await getEsimInstallLinks(profileReference, esimReference);
        res.json({ data: installLinks });
      } catch (err) {
        sendError(res, err);
      }
    }
  );

  app.get(
    '/api/firsty/profiles/:profileReference/esims/:esimReference/packages',
    async (req, res) => {
      try {
        const { profileReference, esimReference } = req.params;
        if (!isValidReference(profileReference) || !isValidReference(esimReference)) {
          res.status(400).json({
            error: {
              status: 400,
              title: 'Invalid reference format',
            },
          });
          return;
        }

        const packages = await listEsimPackages(profileReference, esimReference);
        res.json({ data: packages });
      } catch (err) {
        sendError(res, err);
      }
    }
  );

  app.post(
    '/api/firsty/profiles/:profileReference/esims/:esimReference/packages',
    async (req, res) => {
      try {
        const { profileReference, esimReference } = req.params;
        if (!isValidReference(profileReference) || !isValidReference(esimReference)) {
          res.status(400).json({
            error: {
              status: 400,
              title: 'Invalid reference format',
            },
          });
          return;
        }

        const body = (req.body || {}) as Record<string, unknown>;
        const planReference =
          typeof body.planReference === 'string' ? body.planReference.trim() : '';

        if (!planReference || !PLAN_REF_REGEX.test(planReference)) {
          res.status(400).json({
            error: {
              status: 400,
              title: 'Invalid planReference',
              detail: 'Provide a valid Firsty planReference (for example SG050GB030DGLN).',
            },
          });
          return;
        }

        const esimDetail = await getEsimDetails(profileReference, esimReference);
        const isSandbox = esimDetail.esimVariant === SANDBOX_VARIANT;

        if (isSandbox && planReference !== SANDBOX_PLAN_REFERENCE) {
          res.status(400).json({
            error: {
              status: 400,
              title: 'Sandbox eSIMs only accept the 50 GB test plan',
              detail: `Use planReference "${SANDBOX_PLAN_REFERENCE}" on sandbox eSIMs; other test plans cannot take packages on sandbox eSIMs yet.`,
            },
          });
          return;
        }

        if (!isSandbox && body.confirmPaidOrder !== true) {
          res.status(400).json({
            error: {
              status: 400,
              title: 'Paid package confirmation required',
              detail:
                'Ordering a package on a real eSIM charges your Firsty balance. Confirm explicitly before submitting.',
            },
          });
          return;
        }

        const externalTransactionId =
          typeof body.externalTransactionId === 'string' && body.externalTransactionId.trim()
            ? body.externalTransactionId.trim().slice(0, 255)
            : undefined;

        const idempotencyKey =
          typeof body.idempotencyKey === 'string' && body.idempotencyKey.trim().length >= 8
            ? body.idempotencyKey.trim().slice(0, 128)
            : crypto.randomUUID();

        const ordered = await orderEsimPackage(profileReference, esimReference, {
          planReference,
          externalTransactionId,
          idempotencyKey,
        });

        res.status(201).json({ data: ordered, isSandbox });
      } catch (err) {
        sendError(res, err);
      }
    }
  );

  app.get(
    '/api/firsty/profiles/:profileReference/esims/:esimReference/usage',
    async (req, res) => {
      try {
        const { profileReference, esimReference } = req.params;
        if (!isValidReference(profileReference) || !isValidReference(esimReference)) {
          res.status(400).json({
            error: {
              status: 400,
              title: 'Invalid reference format',
            },
          });
          return;
        }

        const usage = await getEsimUsage(profileReference, esimReference);
        res.json({ data: usage });
      } catch (err) {
        sendError(res, err);
      }
    }
  );

  app.get('/api/firsty/webhooks', async (_req, res) => {
    try {
      const webhooks = await listWebhooks();
      res.json({ data: webhooks });
    } catch (err) {
      sendError(res, err);
    }
  });

  // --- Admin Auth Routes ---
  app.get('/api/admin/auth/status', (req, res) => {
    res.json(getAdminAuthStatus(req));
  });

  app.post('/api/admin/auth/claim', (req, res) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const passcode = typeof body.passcode === 'string' ? body.passcode : '';
    const result = claimAdminPasscode(passcode);
    if (!result.ok) {
      res.status(400).json({
        error: {
          status: 400,
          title: 'Could not set admin passcode',
          detail: result.error,
        },
      });
      return;
    }
    const session = issueAdminToken();
    res.status(201).json({
      token: session.token,
      expiresAt: session.expiresAt,
      mode: 'claimed',
    });
  });

  app.post('/api/admin/auth/login', (req, res) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const passcode = typeof body.passcode === 'string' ? body.passcode : '';
    if (!passcode || !verifyAdminPasscode(passcode)) {
      res.status(401).json({
        error: {
          status: 401,
          title: 'Invalid admin passcode',
          detail: 'Check your passcode and try again.',
        },
      });
      return;
    }
    const session = issueAdminToken();
    res.json({
      token: session.token,
      expiresAt: session.expiresAt,
    });
  });

  app.post('/api/admin/auth/logout', (req, res) => {
    revokeAdminToken(extractBearerToken(req));
    res.json({ ok: true });
  });

  // --- Admin Privileged Firsty Routes ---
  app.get('/api/admin/firsty/webhook-event-types', requireAdmin, async (_req, res) => {
    try {
      const eventTypes = await listWebhookEventTypes();
      res.json({ data: eventTypes });
    } catch (err) {
      sendError(res, err);
    }
  });

  app.post('/api/admin/firsty/webhooks', requireAdmin, async (req, res) => {
    try {
      const body = (req.body || {}) as Record<string, unknown>;
      const url = typeof body.url === 'string' ? body.url.trim() : '';
      const rawEvents = Array.isArray(body.eventTypes) ? body.eventTypes : [];
      const eventTypes = rawEvents
        .filter((e): e is string => typeof e === 'string' && /^[a-z0-9._-]{2,80}$/i.test(e.trim()))
        .map((e) => e.trim());

      if (!url || url.length > 2048 || !isSafeWebhookUrl(url)) {
        res.status(400).json({
          error: {
            status: 400,
            title: 'Invalid webhook URL',
            detail: 'Provide a public HTTPS destination URL (localhost and private IPs are blocked).',
          },
        });
        return;
      }

      if (eventTypes.length === 0) {
        res.status(400).json({
          error: {
            status: 400,
            title: 'Select at least one webhook event type',
          },
        });
        return;
      }

      const created = await createWebhook({ url, eventTypes });
      res.status(201).json({ data: created });
    } catch (err) {
      sendError(res, err);
    }
  });

  app.delete(
    '/api/admin/firsty/webhooks/:webhookEndpointReference',
    requireAdmin,
    async (req, res) => {
      try {
        const { webhookEndpointReference } = req.params;
        if (!isValidReference(webhookEndpointReference)) {
          res.status(400).json({
            error: {
              status: 400,
              title: 'Invalid webhookEndpointReference',
            },
          });
          return;
        }
        const removed = await deleteWebhook(webhookEndpointReference);
        res.json({ data: removed });
      } catch (err) {
        sendError(res, err);
      }
    }
  );

  app.post(
    '/api/admin/firsty/profiles/:profileReference/esims/:esimReference/lifecycle',
    requireAdmin,
    async (req, res) => {
      try {
        const { profileReference, esimReference } = req.params;
        if (!isValidReference(profileReference) || !isValidReference(esimReference)) {
          res.status(400).json({
            error: {
              status: 400,
              title: 'Invalid reference format',
            },
          });
          return;
        }

        const body = (req.body || {}) as Record<string, unknown>;
        const operation =
          typeof body.operation === 'string' ? (body.operation.trim() as EsimLifecycleOperation) : null;

        if (!operation || !LIFECYCLE_OPERATIONS.has(operation)) {
          res.status(400).json({
            error: {
              status: 400,
              title: 'Invalid lifecycle operation',
              detail: 'Operation must be one of: activate, suspend, reactivate, terminate.',
            },
          });
          return;
        }

        if (operation === 'terminate' && body.confirmTerminate !== true) {
          res.status(400).json({
            error: {
              status: 400,
              title: 'Termination confirmation required',
              detail: 'Terminating an eSIM is permanent and still counts toward your 25-eSIM test quota.',
            },
          });
          return;
        }

        const updated = await updateEsimLifecycle(profileReference, esimReference, operation);
        res.json({ data: updated });
      } catch (err) {
        sendError(res, err);
      }
    }
  );

  // --- Telegram Bot Webhook & Admin Routes ---
  app.post('/api/telegram/webhook', async (req, res) => {
    if (!verifyTelegramWebhookSecret(req)) {
      res.status(401).json({
        error: {
          status: 401,
          title: 'Invalid Telegram webhook secret',
          detail: 'Missing or invalid X-Telegram-Bot-Api-Secret-Token header.',
        },
      });
      return;
    }

    try {
      await handleTelegramWebhookUpdate((req.body || {}) as Record<string, unknown>);
    } catch (err) {
      console.error(
        'Telegram webhook handler error:',
        err instanceof Error ? err.message : 'Unknown error'
      );
    }
    res.json({ ok: true });
  });

  app.get('/api/admin/telegram/status', requireAdmin, async (req, res) => {
    try {
      const status = await getTelegramStatus(req);
      res.json({ data: status });
    } catch (err) {
      sendError(res, err);
    }
  });

  app.post('/api/admin/telegram/webhook/register', requireAdmin, async (req, res) => {
    try {
      const result = await registerTelegramWebhook(req);
      const status = await getTelegramStatus(req);
      res.json({ data: { ...result, status } });
    } catch (err) {
      res.status(400).json({
        error: {
          status: 400,
          title: 'Failed to register Telegram webhook',
          detail: err instanceof Error ? err.message : 'Unexpected error',
        },
      });
    }
  });

  app.delete('/api/admin/telegram/webhook', requireAdmin, async (req, res) => {
    try {
      await deleteTelegramWebhook();
      const status = await getTelegramStatus(req);
      res.json({ data: { ok: true, status } });
    } catch (err) {
      res.status(400).json({
        error: {
          status: 400,
          title: 'Failed to remove Telegram webhook',
          detail: err instanceof Error ? err.message : 'Unexpected error',
        },
      });
    }
  });

  app.post('/api/admin/telegram/test-message', requireAdmin, async (req, res) => {
    try {
      const body = (req.body || {}) as Record<string, unknown>;
      const chatId = typeof body.chatId === 'string' ? body.chatId.trim() : '';
      const message =
        typeof body.message === 'string' && body.message.trim()
          ? body.message.trim()
          : 'highfish AI Firsty Bot test message: connection is active.';
      if (!/^-?\d{1,20}$/.test(chatId)) {
        res.status(400).json({
          error: {
            status: 400,
            title: 'Invalid Telegram chat ID',
            detail: 'Provide a numeric Telegram chat ID (send /myid to your bot to find it).',
          },
        });
        return;
      }
      await sendTelegramMessage(chatId, message);
      res.json({ data: { ok: true } });
    } catch (err) {
      res.status(400).json({
        error: {
          status: 400,
          title: 'Failed to send Telegram test message',
          detail: err instanceof Error ? err.message : 'Unexpected error',
        },
      });
    }
  });

  // --- MCP (Model Context Protocol) Streamable HTTP Server ---
  app.get('/api/admin/mcp/status', requireAdmin, (req, res) => {
    res.json({ data: getMcpServerStatus(req) });
  });

  app.post('/mcp', requireMcpAuth, async (req, res) => {
    await handleMcpPost(req, res);
  });

  app.get('/mcp', requireMcpAuth, handleMcpMethodNotAllowed);
  app.delete('/mcp', requireMcpAuth, handleMcpMethodNotAllowed);

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`highfish AI Firsty server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
