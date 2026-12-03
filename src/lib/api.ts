import type {
  AdminAuthStatus,
  AdminShopOverviewResponse,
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
  PublicOrderReceiptResponse,
  PublicShopCatalogResponse,
  ShopCheckoutMode,
  ShopDesignId,
  ShopFeatureHighlight,
  ShopOrder,
  ShopProduct,
  ShopSettings,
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

// --- Public Customer Storefront API ---

async function requestPublicJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    ...init,
    headers: {
      Accept: 'application/json',
      ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
      ...((init?.headers as Record<string, string> | undefined) || {}),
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

export async function fetchPublicShopCatalog(): Promise<PublicShopCatalogResponse> {
  const resp = await requestPublicJson<{ data: PublicShopCatalogResponse }>('/api/shop/catalog');
  return resp.data;
}

export async function submitSandboxDemoCheckout(input: {
  productId: string;
  customerName: string;
  customerEmail: string;
}): Promise<{ order: ShopOrder; receiptPath: string }> {
  const resp = await requestPublicJson<{ data: { order: ShopOrder; receiptPath: string } }>(
    '/api/shop/checkout/sandbox',
    {
      method: 'POST',
      body: JSON.stringify(input),
    }
  );
  return resp.data;
}

export async function submitStripeCheckout(input: {
  productId: string;
  customerName: string;
  customerEmail: string;
}): Promise<{ checkoutUrl: string; order: ShopOrder }> {
  const resp = await requestPublicJson<{ data: { checkoutUrl: string; order: ShopOrder } }>(
    '/api/shop/checkout/stripe',
    {
      method: 'POST',
      body: JSON.stringify(input),
    }
  );
  return resp.data;
}

export async function fetchPublicOrderReceipt(
  orderToken: string
): Promise<PublicOrderReceiptResponse> {
  const resp = await requestPublicJson<{ data: PublicOrderReceiptResponse }>(
    `/api/shop/orders/${encodeURIComponent(orderToken)}`
  );
  return resp.data;
}

// --- Admin Shop & SQLite Import/Export API ---

export async function fetchAdminShopOverview(token: string): Promise<AdminShopOverviewResponse> {
  const resp = await requestJson<{ data: AdminShopOverviewResponse }>('/api/admin/shop/overview', {
    headers: adminAuthHeaders(token),
  });
  return resp.data;
}

export async function testAdminStripeConnection(
  token: string
): Promise<import('../types/firsty').StripeConnectionTestResult> {
  const resp = await requestJson<{ data: import('../types/firsty').StripeConnectionTestResult }>(
    '/api/admin/stripe/test',
    {
      method: 'POST',
      headers: adminAuthHeaders(token),
    }
  );
  return resp.data;
}

export async function syncAdminShopOrder(
  token: string,
  orderId: string
): Promise<import('../types/firsty').ShopOrder> {
  const resp = await requestJson<{ data: import('../types/firsty').ShopOrder }>(
    `/api/admin/shop/orders/${encodeURIComponent(orderId)}/sync`,
    {
      method: 'POST',
      headers: adminAuthHeaders(token),
    }
  );
  return resp.data;
}

export async function saveAdminShopSettings(
  token: string,
  input: {
    storeName?: string;
    tagline?: string;
    currency?: string;
    checkoutMode?: ShopCheckoutMode;
    shopEnabled?: boolean;
    designTemplate?: ShopDesignId;
    announcementText?: string;
    heroEyebrow?: string;
    heroHeadline?: string;
    heroCtaLabel?: string;
    heroImageUrl?: string;
    accentColor?: string;
    supportEmail?: string;
    footerNote?: string;
    featureHighlights?: ShopFeatureHighlight[];
    layoutBlocks?: import('../types/firsty').ShopSectionBlock[];
  }
): Promise<ShopSettings> {
  const resp = await requestJson<{ data: ShopSettings }>('/api/admin/shop/settings', {
    method: 'PATCH',
    headers: adminAuthHeaders(token),
    body: JSON.stringify(input),
  });
  return resp.data;
}

export async function seedAdminDemoCatalog(
  token: string
): Promise<{ seededCount: number; totalProducts: number }> {
  const resp = await requestJson<{ data: { seededCount: number; totalProducts: number } }>(
    '/api/admin/shop/seed-demo',
    {
      method: 'POST',
      headers: adminAuthHeaders(token),
    }
  );
  return resp.data;
}

export async function saveAdminShopProduct(
  token: string,
  input: {
    id?: string;
    name: string;
    description: string;
    region: string;
    countriesSummary?: string;
    dataLabel: string;
    validityLabel: string;
    speedLabel?: string;
    badgeText?: string;
    planReference: string;
    esimVariant: string;
    priceCents: number;
    currency: string;
    active: boolean;
    featured: boolean;
    sortOrder?: number;
  }
): Promise<ShopProduct> {
  const resp = await requestJson<{ data: ShopProduct }>('/api/admin/shop/products', {
    method: 'POST',
    headers: adminAuthHeaders(token),
    body: JSON.stringify(input),
  });
  return resp.data;
}

export async function deleteAdminShopProduct(token: string, productId: string): Promise<void> {
  await requestJson<{ data: { ok: boolean } }>(
    `/api/admin/shop/products/${encodeURIComponent(productId)}`,
    {
      method: 'DELETE',
      headers: adminAuthHeaders(token),
    }
  );
}

export async function downloadAdminDbExport(
  token: string,
  format: 'json' | 'sqlite'
): Promise<{ blob: Blob; filename: string }> {
  const url = format === 'json' ? '/api/admin/db/export/json' : '/api/admin/db/export/sqlite';
  const response = await fetch(url, {
    headers: adminAuthHeaders(token),
  });
  if (!response.ok) {
    throw new ApiClientError({
      status: response.status,
      title: `Failed to export ${format.toUpperCase()} database`,
    });
  }
  const blob = await response.blob();
  const dateStr = new Date().toISOString().slice(0, 10);
  const filename =
    format === 'json'
      ? `highfish-sqlite-backup-${dateStr}.json`
      : `highfish-backup-${dateStr}.sqlite`;
  return { blob, filename };
}

export async function importAdminDbJson(
  token: string,
  data: unknown,
  mode: 'merge' | 'replace'
): Promise<{ importedProducts: number; importedOrders: number; updatedSettings: boolean }> {
  const resp = await requestJson<{
    data: { importedProducts: number; importedOrders: number; updatedSettings: boolean };
  }>('/api/admin/db/import/json', {
    method: 'POST',
    headers: adminAuthHeaders(token),
    body: JSON.stringify({ data, mode }),
  });
  return resp.data;
}

export async function importAdminDbSqliteBinary(
  token: string,
  fileBuffer: ArrayBuffer
): Promise<{ productCount: number; orderCount: number }> {
  const response = await fetch('/api/admin/db/import/sqlite', {
    method: 'POST',
    headers: {
      ...adminAuthHeaders(token),
      'Content-Type': 'application/octet-stream',
    },
    body: fileBuffer,
  });

  const text = await response.text();
  let parsed: unknown = null;
  try {
    parsed = text ? JSON.parse(text) : null;
  } catch {
    parsed = null;
  }

  if (!response.ok) {
    const errObj =
      parsed && typeof parsed === 'object' && 'error' in parsed
        ? (parsed as { error: FirstyErrorPayload }).error
        : { status: response.status, title: 'SQLite binary import failed' };
    throw new ApiClientError(errObj);
  }

  return (parsed as { data: { productCount: number; orderCount: number } }).data;
}
