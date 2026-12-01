import type {
  AdminAuthStatus,
  CreatedWebhookEndpoint,
  EsimDetail,
  EsimInstallLinks,
  EsimLifecycleOperation,
  EsimLifecycleResult,
  EsimPackageItem,
  EsimUsageData,
  EsimVariantItem,
  FirstyConnectionStatus,
  FirstyErrorPayload,
  McpServerStatus,
  OrderEsimResponse,
  PackagePlan,
  ProfileSummary,
  TelegramBotStatus,
  WebhookEndpoint,
  WebhookEventTypeItem,
} from '../types/firsty';

export class ApiClientError extends Error {
  public readonly payload: FirstyErrorPayload;

  constructor(payload: FirstyErrorPayload) {
    super(payload.detail || payload.title || 'Request failed');
    this.name = 'ApiClientError';
    this.payload = payload;
  }
}

let inMemorySessionToken: string | null = null;
let unauthorizedHandler: (() => void) | null = null;

export function setSessionToken(token: string | null): void {
  inMemorySessionToken = token;
}

export function setUnauthorizedHandler(handler: (() => void) | null): void {
  unauthorizedHandler = handler;
}

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const existingHeaders = (init?.headers as Record<string, string> | undefined) || {};
  const authHeader: Record<string, string> =
    !existingHeaders.Authorization && inMemorySessionToken
      ? { Authorization: `Bearer ${inMemorySessionToken}` }
      : {};

  const response = await fetch(url, {
    ...init,
    headers: {
      Accept: 'application/json',
      ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
      ...authHeader,
      ...existingHeaders,
    },
  });

  const text = await response.text();
  let parsed: unknown = null;
  if (text) {
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = null;
    }
  }

  if (!response.ok) {
    if (response.status === 401 && !url.startsWith('/api/admin/auth/')) {
      unauthorizedHandler?.();
    }
    const errObj =
      parsed && typeof parsed === 'object' && 'error' in parsed
        ? (parsed as { error: FirstyErrorPayload }).error
        : {
            status: response.status,
            title: response.statusText || 'Request failed',
            detail: typeof text === 'string' && text.length < 300 ? text : undefined,
          };
    throw new ApiClientError(errObj);
  }

  return parsed as T;
}

export async function fetchStatus(): Promise<FirstyConnectionStatus> {
  return requestJson<FirstyConnectionStatus>('/api/firsty/status');
}

export async function fetchCatalogPackages(limit = 100): Promise<PackagePlan[]> {
  const resp = await requestJson<{ data: PackagePlan[] }>(
    `/api/firsty/catalog/packages?limit=${limit}`
  );
  return resp.data;
}

export async function fetchCatalogVariants(): Promise<EsimVariantItem[]> {
  const resp = await requestJson<{ data: EsimVariantItem[] }>('/api/firsty/catalog/variants');
  return resp.data;
}

export async function fetchProfiles(limit = 50): Promise<ProfileSummary[]> {
  const resp = await requestJson<{ data: ProfileSummary[] }>(`/api/firsty/profiles?limit=${limit}`);
  return resp.data;
}

export async function createEsimOrder(input: {
  esimVariant: string;
  externalProfileId?: string;
  attachSandboxPlan?: boolean;
  confirmPaidOrder?: boolean;
  idempotencyKey?: string;
}): Promise<OrderEsimResponse> {
  return requestJson<OrderEsimResponse>('/api/firsty/esims', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function fetchEsimDetail(
  profileReference: string,
  esimReference: string
): Promise<EsimDetail> {
  const resp = await requestJson<{ data: EsimDetail }>(
    `/api/firsty/profiles/${encodeURIComponent(profileReference)}/esims/${encodeURIComponent(esimReference)}`
  );
  return resp.data;
}

export async function fetchEsimInstallLinks(
  profileReference: string,
  esimReference: string
): Promise<EsimInstallLinks> {
  const resp = await requestJson<{ data: EsimInstallLinks }>(
    `/api/firsty/profiles/${encodeURIComponent(profileReference)}/esims/${encodeURIComponent(esimReference)}/qrcode`
  );
  return resp.data;
}

export async function fetchEsimPackages(
  profileReference: string,
  esimReference: string
): Promise<EsimPackageItem[]> {
  const resp = await requestJson<{ data: EsimPackageItem[] }>(
    `/api/firsty/profiles/${encodeURIComponent(profileReference)}/esims/${encodeURIComponent(esimReference)}/packages`
  );
  return resp.data;
}

export async function createEsimPackageOrder(
  profileReference: string,
  esimReference: string,
  input: {
    planReference: string;
    externalTransactionId?: string;
    confirmPaidOrder?: boolean;
    idempotencyKey?: string;
  }
): Promise<{ data: EsimPackageItem; isSandbox: boolean }> {
  return requestJson<{ data: EsimPackageItem; isSandbox: boolean }>(
    `/api/firsty/profiles/${encodeURIComponent(profileReference)}/esims/${encodeURIComponent(esimReference)}/packages`,
    {
      method: 'POST',
      body: JSON.stringify(input),
    }
  );
}

export async function fetchEsimUsage(
  profileReference: string,
  esimReference: string
): Promise<EsimUsageData> {
  const resp = await requestJson<{ data: EsimUsageData }>(
    `/api/firsty/profiles/${encodeURIComponent(profileReference)}/esims/${encodeURIComponent(esimReference)}/usage`
  );
  return resp.data;
}

export async function fetchWebhooks(): Promise<WebhookEndpoint[]> {
  const resp = await requestJson<{ data: WebhookEndpoint[] }>('/api/firsty/webhooks');
  return resp.data;
}

function adminAuthHeaders(token: string | null): Record<string, string> {
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export async function fetchAdminAuthStatus(token: string | null): Promise<AdminAuthStatus> {
  return requestJson<AdminAuthStatus>('/api/admin/auth/status', {
    headers: adminAuthHeaders(token),
  });
}

export async function claimAdminAccount(
  passcode: string
): Promise<{ token: string; expiresAt: string; mode: 'claimed' }> {
  return requestJson<{ token: string; expiresAt: string; mode: 'claimed' }>(
    '/api/admin/auth/claim',
    {
      method: 'POST',
      body: JSON.stringify({ passcode }),
    }
  );
}

export async function loginAdmin(
  passcode: string
): Promise<{ token: string; expiresAt: string }> {
  return requestJson<{ token: string; expiresAt: string }>('/api/admin/auth/login', {
    method: 'POST',
    body: JSON.stringify({ passcode }),
  });
}

export async function logoutAdmin(token: string | null): Promise<void> {
  await requestJson<{ ok: boolean }>('/api/admin/auth/logout', {
    method: 'POST',
    headers: adminAuthHeaders(token),
  });
}

export async function fetchAdminWebhookEventTypes(
  token: string
): Promise<WebhookEventTypeItem[]> {
  const resp = await requestJson<{ data: WebhookEventTypeItem[] }>(
    '/api/admin/firsty/webhook-event-types',
    {
      headers: adminAuthHeaders(token),
    }
  );
  return resp.data;
}

export async function createAdminWebhook(
  token: string,
  input: { url: string; eventTypes: string[] }
): Promise<CreatedWebhookEndpoint> {
  const resp = await requestJson<{ data: CreatedWebhookEndpoint }>('/api/admin/firsty/webhooks', {
    method: 'POST',
    headers: adminAuthHeaders(token),
    body: JSON.stringify(input),
  });
  return resp.data;
}

export async function deleteAdminWebhook(
  token: string,
  webhookEndpointReference: string
): Promise<WebhookEndpoint> {
  const resp = await requestJson<{ data: WebhookEndpoint }>(
    `/api/admin/firsty/webhooks/${encodeURIComponent(webhookEndpointReference)}`,
    {
      method: 'DELETE',
      headers: adminAuthHeaders(token),
    }
  );
  return resp.data;
}

export async function updateAdminEsimLifecycle(
  token: string,
  profileReference: string,
  esimReference: string,
  operation: EsimLifecycleOperation,
  confirmTerminate = false
): Promise<EsimLifecycleResult> {
  const resp = await requestJson<{ data: EsimLifecycleResult }>(
    `/api/admin/firsty/profiles/${encodeURIComponent(profileReference)}/esims/${encodeURIComponent(esimReference)}/lifecycle`,
    {
      method: 'POST',
      headers: adminAuthHeaders(token),
      body: JSON.stringify({ operation, confirmTerminate }),
    }
  );
  return resp.data;
}

export async function fetchTelegramStatus(): Promise<TelegramBotStatus> {
  const resp = await requestJson<{ data: TelegramBotStatus }>('/api/admin/telegram/status');
  return resp.data;
}

export async function registerTelegramWebhook(): Promise<{
  webhookUrl: string;
  status: TelegramBotStatus;
}> {
  const resp = await requestJson<{ data: { webhookUrl: string; status: TelegramBotStatus } }>(
    '/api/admin/telegram/webhook/register',
    { method: 'POST' }
  );
  return resp.data;
}

export async function removeTelegramWebhook(): Promise<{
  ok: boolean;
  status: TelegramBotStatus;
}> {
  const resp = await requestJson<{ data: { ok: boolean; status: TelegramBotStatus } }>(
    '/api/admin/telegram/webhook',
    { method: 'DELETE' }
  );
  return resp.data;
}

export async function sendTelegramTestMessage(
  chatId: string,
  message?: string
): Promise<{ ok: boolean }> {
  const resp = await requestJson<{ data: { ok: boolean } }>('/api/admin/telegram/test-message', {
    method: 'POST',
    body: JSON.stringify({ chatId, message }),
  });
  return resp.data;
}

export async function fetchMcpStatus(): Promise<McpServerStatus> {
  const resp = await requestJson<{ data: McpServerStatus }>('/api/admin/mcp/status');
  return resp.data;
}

export interface McpJsonRpcResponse {
  jsonrpc?: string;
  id?: string | number | null;
  result?: unknown;
  error?: {
    code: number;
    message: string;
    data?: unknown;
  };
}

export async function callMcpJsonRpc(
  method: string,
  params?: Record<string, unknown>
): Promise<McpJsonRpcResponse> {
  return requestJson<McpJsonRpcResponse>('/mcp', {
    method: 'POST',
    headers: {
      Accept: 'application/json, text/event-stream',
    },
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: Date.now(),
      method,
      ...(params ? { params } : {}),
    }),
  });
}
