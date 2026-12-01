import crypto from 'node:crypto';
import type express from 'express';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { z } from 'zod';
import { extractBearerToken, verifyAdminToken } from './adminAuth.ts';
import {
  FirstyApiError,
  getConnectionStatus,
  getEsimDetails,
  getEsimInstallLinks,
  getEsimUsage,
  listCatalogPackages,
  listCatalogVariants,
  listEsimPackages,
  listProfiles,
  listWebhooks,
  orderEsim,
  orderEsimPackage,
} from './firstyClient.ts';
import { resolvePublicAppBaseUrl } from './telegramBot.ts';
import {
  SANDBOX_PLAN_REFERENCE,
  SANDBOX_VARIANT,
  TOP_UP_URL,
  type McpServerStatus,
  type McpToolInfo,
} from '../types/firsty.ts';

const SERVER_NAME = 'highfish-firsty-mcp';
const SERVER_VERSION = '1.0.0';
const REFERENCE_REGEX = /^[A-Za-z0-9_-]{4,64}$/;

const SANDBOX_NOTICE = `This is a sandbox eSIM (esimVariant "${SANDBOX_VARIANT}") — it cannot be installed on a phone and provides no real mobile data. Add credit at ${TOP_UP_URL} to unlock real eSIMs.`;

export const MCP_TOOL_CATALOG: McpToolInfo[] = [
  {
    name: 'firsty_get_status',
    title: 'Get Firsty Account Status',
    description: 'Check live Firsty API connection, account name, clientReference, and 25-eSIM test quota.',
    readOnly: true,
    defaultArgs: {},
  },
  {
    name: 'firsty_list_esims',
    title: 'List eSIM Profiles',
    description: 'List provisioned eSIM profiles with ICCID, variant, status, and reference IDs.',
    readOnly: true,
    defaultArgs: { limit: 25 },
  },
  {
    name: 'firsty_get_esim_details',
    title: 'Get eSIM Details & QR Links',
    description:
      'Fetch full eSIM metadata, attached packages, LPA activation code, SM-DP+, Matching ID, and iOS/Android install URLs.',
    readOnly: true,
    defaultArgs: {
      profileReference: '6123650000000001',
      esimReference: '',
    },
  },
  {
    name: 'firsty_get_esim_usage',
    title: 'Get Real-Time eSIM Usage',
    description: 'Fetch live data consumption, remaining allowance, and per-package usage counters.',
    readOnly: true,
    defaultArgs: {
      profileReference: '6123650000000001',
      esimReference: '',
    },
  },
  {
    name: 'firsty_list_catalog_packages',
    title: 'List Catalog Packages',
    description: 'List Firsty data plans available in the catalog (use SG050GB030DGLN on sandbox eSIMs).',
    readOnly: true,
    defaultArgs: { limit: 25 },
  },
  {
    name: 'firsty_list_esim_variants',
    title: 'List eSIM Variants',
    description: 'List available Firsty eSIM variants (sandbox vs paid variants).',
    readOnly: true,
    defaultArgs: {},
  },
  {
    name: 'firsty_order_sandbox_esim',
    title: 'Order Free Sandbox eSIM',
    description:
      'Order a free sandbox eSIM (esimVariant: "sandbox" only; counts toward the 25-eSIM test quota) and optionally attach the 50 GB test plan (SG050GB030DGLN). Paid real eSIMs are blocked via MCP.',
    readOnly: false,
    defaultArgs: {
      externalProfileId: '',
      attachSandboxPlan: true,
    },
  },
  {
    name: 'firsty_order_sandbox_package',
    title: 'Attach 50 GB Plan to Sandbox eSIM',
    description:
      'Attach SG050GB030DGLN (50 GB / 30d) to an existing sandbox eSIM. Rejects non-sandbox eSIMs so MCP calls cannot charge the balance.',
    readOnly: false,
    defaultArgs: {
      profileReference: '',
      esimReference: '',
      externalTransactionId: '',
    },
  },
  {
    name: 'firsty_list_webhooks',
    title: 'List Firsty Webhooks',
    description: 'List configured Firsty webhook endpoints on the account.',
    readOnly: true,
    defaultArgs: {},
  },
];

function constantTimeEqual(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a).digest();
  const hashB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

function getConfiguredMcpApiKey(): string | null {
  const key = process.env.MCP_API_KEY?.trim();
  return key && key.length > 0 ? key : null;
}

export function requireMcpAuth(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
): void {
  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({
      jsonrpc: '2.0',
      error: {
        code: -32001,
        message: 'Unauthorized: provide Authorization: Bearer <MCP_API_KEY> or an active site session token.',
      },
      id: null,
    });
    return;
  }

  const configuredKey = getConfiguredMcpApiKey();
  if (configuredKey && constantTimeEqual(token, configuredKey)) {
    next();
    return;
  }

  const sessionCheck = verifyAdminToken(token);
  if (sessionCheck.valid) {
    next();
    return;
  }

  res.status(401).json({
    jsonrpc: '2.0',
    error: {
      code: -32001,
      message: 'Unauthorized: invalid or expired Bearer token.',
    },
    id: null,
  });
}

function toolJsonResult(payload: unknown) {
  return {
    content: [
      {
        type: 'text' as const,
        text: JSON.stringify(payload, null, 2),
      },
    ],
  };
}

function toolErrorResult(err: unknown) {
  const message =
    err instanceof FirstyApiError
      ? `Firsty API error (${err.payload.status}): ${err.payload.title}${err.payload.detail ? ` — ${err.payload.detail}` : ''}`
      : err instanceof Error
        ? err.message
        : 'Unexpected error executing MCP tool';

  return {
    isError: true,
    content: [
      {
        type: 'text' as const,
        text: message,
      },
    ],
  };
}

function createFirstyMcpServer(): McpServer {
  const server = new McpServer({
    name: SERVER_NAME,
    version: SERVER_VERSION,
  });

  server.registerTool(
    'firsty_get_status',
    {
      title: 'Get Firsty Account Status',
      description:
        'Check live Firsty API connection, account overview, clientReference, and remaining profile quota out of 25 test eSIMs.',
      annotations: { readOnlyHint: true },
    },
    async () => {
      try {
        const status = await getConnectionStatus();
        return toolJsonResult(status);
      } catch (err) {
        return toolErrorResult(err);
      }
    }
  );

  server.registerTool(
    'firsty_list_esims',
    {
      title: 'List eSIM Profiles',
      description: 'List provisioned eSIM profiles on the highfish AI Firsty account.',
      inputSchema: {
        limit: z.number().int().min(1).max(100).optional().describe('Maximum number of profiles (1-100, default 25).'),
      },
      annotations: { readOnlyHint: true },
    },
    async ({ limit }) => {
      try {
        const profiles = await listProfiles(limit ?? 25);
        return toolJsonResult({ count: profiles.length, profiles });
      } catch (err) {
        return toolErrorResult(err);
      }
    }
  );

  server.registerTool(
    'firsty_get_esim_details',
    {
      title: 'Get eSIM Details & QR Links',
      description:
        'Fetch full eSIM details, attached packages, LPA activation code, SM-DP+, Matching ID, and Apple/Android install URLs.',
      inputSchema: {
        profileReference: z.string().regex(REFERENCE_REGEX, 'Invalid profileReference'),
        esimReference: z.string().regex(REFERENCE_REGEX, 'Invalid esimReference'),
      },
      annotations: { readOnlyHint: true },
    },
    async ({ profileReference, esimReference }) => {
      try {
        const [detail, installLinks, packages] = await Promise.all([
          getEsimDetails(profileReference, esimReference),
          getEsimInstallLinks(profileReference, esimReference),
          listEsimPackages(profileReference, esimReference),
        ]);
        return toolJsonResult({
          detail,
          installLinks,
          packages,
          notice: detail.esimVariant === SANDBOX_VARIANT ? SANDBOX_NOTICE : undefined,
        });
      } catch (err) {
        return toolErrorResult(err);
      }
    }
  );

  server.registerTool(
    'firsty_get_esim_usage',
    {
      title: 'Get Real-Time eSIM Usage',
      description: 'Fetch real-time consumed, remaining, and total data usage for an eSIM.',
      inputSchema: {
        profileReference: z.string().regex(REFERENCE_REGEX, 'Invalid profileReference'),
        esimReference: z.string().regex(REFERENCE_REGEX, 'Invalid esimReference'),
      },
      annotations: { readOnlyHint: true },
    },
    async ({ profileReference, esimReference }) => {
      try {
        const usage = await getEsimUsage(profileReference, esimReference);
        return toolJsonResult(usage);
      } catch (err) {
        return toolErrorResult(err);
      }
    }
  );

  server.registerTool(
    'firsty_list_catalog_packages',
    {
      title: 'List Catalog Packages',
      description:
        'List available Firsty catalog plans. Note: sandbox eSIMs only accept SG050GB030DGLN (50 GB / 30 days).',
      inputSchema: {
        limit: z.number().int().min(1).max(100).optional().describe('Maximum number of plans (1-100, default 25).'),
      },
      annotations: { readOnlyHint: true },
    },
    async ({ limit }) => {
      try {
        const packages = await listCatalogPackages(limit ?? 25);
        return toolJsonResult({
          sandboxPlanReference: SANDBOX_PLAN_REFERENCE,
          count: packages.length,
          packages,
        });
      } catch (err) {
        return toolErrorResult(err);
      }
    }
  );

  server.registerTool(
    'firsty_list_esim_variants',
    {
      title: 'List eSIM Variants',
      description: 'List Firsty eSIM variants available on the account.',
      annotations: { readOnlyHint: true },
    },
    async () => {
      try {
        const variants = await listCatalogVariants();
        return toolJsonResult({ count: variants.length, variants });
      } catch (err) {
        return toolErrorResult(err);
      }
    }
  );

  server.registerTool(
    'firsty_order_sandbox_esim',
    {
      title: 'Order Free Sandbox eSIM',
      description:
        'Order a free sandbox eSIM (esimVariant: "sandbox" ONLY) and optionally attach the 50 GB test plan (SG050GB030DGLN). Counts toward the 25-eSIM test quota. Paid real eSIMs (travel_ota) cannot be ordered via MCP.',
      inputSchema: {
        externalProfileId: z
          .string()
          .max(255)
          .optional()
          .describe('Optional external customer/profile identifier.'),
        attachSandboxPlan: z
          .boolean()
          .optional()
          .describe('Attach SG050GB030DGLN (50 GB / 30d) after ordering (default: true).'),
      },
      annotations: { readOnlyHint: false, destructiveHint: false },
    },
    async ({ externalProfileId, attachSandboxPlan }) => {
      try {
        const cleanExternalId = externalProfileId?.trim() || undefined;
        const idempotencyKey = crypto.randomUUID();
        const esim = await orderEsim({
          esimVariant: SANDBOX_VARIANT,
          externalProfileId: cleanExternalId,
          idempotencyKey,
        });

        let attachedPackage = null;
        let packageError: string | null = null;

        if (attachSandboxPlan !== false) {
          try {
            attachedPackage = await orderEsimPackage(esim.profileReference, esim.esimReference, {
              planReference: SANDBOX_PLAN_REFERENCE,
              externalTransactionId: cleanExternalId ? `${cleanExternalId}-50gb` : `mcp-${Date.now()}`,
              idempotencyKey: `${idempotencyKey}-pkg`,
            });
          } catch (pkgErr) {
            packageError =
              pkgErr instanceof FirstyApiError
                ? `${pkgErr.payload.title}${pkgErr.payload.detail ? `: ${pkgErr.payload.detail}` : ''}`
                : pkgErr instanceof Error
                  ? pkgErr.message
                  : 'Failed to attach sandbox package';
          }
        }

        return toolJsonResult({
          esimVariant: SANDBOX_VARIANT,
          isSandbox: true,
          notice: SANDBOX_NOTICE,
          topUpUrl: TOP_UP_URL,
          esim,
          attachedPackage,
          packageError,
        });
      } catch (err) {
        return toolErrorResult(err);
      }
    }
  );

  server.registerTool(
    'firsty_order_sandbox_package',
    {
      title: 'Attach 50 GB Plan to Sandbox eSIM',
      description:
        'Attach SG050GB030DGLN (50 GB / 30 days) to an existing sandbox eSIM. Rejects real/paid eSIMs.',
      inputSchema: {
        profileReference: z.string().regex(REFERENCE_REGEX, 'Invalid profileReference'),
        esimReference: z.string().regex(REFERENCE_REGEX, 'Invalid esimReference'),
        externalTransactionId: z.string().max(255).optional(),
      },
      annotations: { readOnlyHint: false, destructiveHint: false },
    },
    async ({ profileReference, esimReference, externalTransactionId }) => {
      try {
        const detail = await getEsimDetails(profileReference, esimReference);
        if (detail.esimVariant !== SANDBOX_VARIANT) {
          return {
            isError: true,
            content: [
              {
                type: 'text' as const,
                text: `Refused: eSIM ${esimReference} has esimVariant "${detail.esimVariant}". Ordering packages on non-sandbox eSIMs is disabled in MCP to protect your Firsty balance.`,
              },
            ],
          };
        }

        const pkg = await orderEsimPackage(profileReference, esimReference, {
          planReference: SANDBOX_PLAN_REFERENCE,
          externalTransactionId: externalTransactionId?.trim() || `mcp-${Date.now()}`,
          idempotencyKey: crypto.randomUUID(),
        });

        return toolJsonResult({
          isSandbox: true,
          notice: SANDBOX_NOTICE,
          topUpUrl: TOP_UP_URL,
          package: pkg,
        });
      } catch (err) {
        return toolErrorResult(err);
      }
    }
  );

  server.registerTool(
    'firsty_list_webhooks',
    {
      title: 'List Firsty Webhooks',
      description: 'List registered Firsty webhook endpoints on the account.',
      annotations: { readOnlyHint: true },
    },
    async () => {
      try {
        const webhooks = await listWebhooks();
        return toolJsonResult({ count: webhooks.length, webhooks });
      } catch (err) {
        return toolErrorResult(err);
      }
    }
  );

  return server;
}

export async function handleMcpPost(req: express.Request, res: express.Response): Promise<void> {
  const server = createFirstyMcpServer();
  const transport = new StreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });

  res.on('close', () => {
    void transport.close();
    void server.close();
  });

  try {
    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);
  } catch (err) {
    if (!res.headersSent) {
      res.status(500).json({
        jsonrpc: '2.0',
        error: {
          code: -32603,
          message: err instanceof Error ? err.message : 'Internal MCP server error',
        },
        id: null,
      });
    }
  }
}

export function handleMcpMethodNotAllowed(_req: express.Request, res: express.Response): void {
  res.status(405).json({
    jsonrpc: '2.0',
    error: {
      code: -32000,
      message: 'Method not allowed. This MCP server runs in stateless Streamable HTTP mode; send POST /mcp.',
    },
    id: null,
  });
}

export function getMcpServerStatus(req?: express.Request): McpServerStatus {
  const publicBase = resolvePublicAppBaseUrl(req);
  return {
    serverName: SERVER_NAME,
    serverVersion: SERVER_VERSION,
    transport: 'streamable-http-stateless',
    endpointPath: '/mcp',
    endpointUrl: publicBase ? `${publicBase}/mcp` : null,
    apiKeyConfigured: Boolean(getConfiguredMcpApiKey()),
    sessionAuthSupported: true,
    tools: MCP_TOOL_CATALOG,
  };
}
