import {
  SANDBOX_VARIANT,
  type ClientOverview,
  type CreatedWebhookEndpoint,
  type EsimDetail,
  type EsimInstallLinks,
  type EsimLifecycleOperation,
  type EsimLifecycleResult,
  type EsimPackageItem,
  type EsimUsageData,
  type EsimVariantItem,
  type FirstyConnectionStatus,
  type FirstyErrorPayload,
  type PackagePlan,
  type ProfileSummary,
  type WebhookEndpoint,
  type WebhookEventTypeItem,
} from '../types/firsty.ts';

const ALLOWED_HOSTS = new Set(['connect.test.firsty.app', 'connect.firsty.app']);
const DEFAULT_BASE_URL = 'https://connect.test.firsty.app/api/v3';
const TOKEN_REFRESH_BUFFER_MS = 5 * 60 * 1000;

interface TokenCache {
  accessToken: string;
  expiresAtMs: number;
  clientId: string;
  baseUrl: string;
}

export class FirstyApiError extends Error {
  public readonly payload: FirstyErrorPayload;

  constructor(payload: FirstyErrorPayload) {
    super(payload.detail || payload.title || `Firsty API error (${payload.status})`);
    this.name = 'FirstyApiError';
    this.payload = payload;
  }
}

let cachedToken: TokenCache | null = null;
let inFlightTokenPromise: Promise<string> | null = null;

export function getFirstyBaseUrl(): string {
  const configured = process.env.FIRSTY_API_BASE_URL?.trim();
  const raw = configured || DEFAULT_BASE_URL;
  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    return DEFAULT_BASE_URL;
  }
  if (parsed.protocol !== 'https:' || !ALLOWED_HOSTS.has(parsed.hostname)) {
    return DEFAULT_BASE_URL;
  }
  return parsed.toString().replace(/\/+$/, '');
}

export function getFirstyEnvironment(): 'test' | 'live' {
  const baseUrl = getFirstyBaseUrl();
  return baseUrl.includes('connect.test.firsty.app') ? 'test' : 'live';
}

function getCredentials(): { clientId: string; clientSecret: string } | null {
  const clientId = process.env.FIRSTY_CLIENT_ID?.trim();
  const clientSecret = process.env.FIRSTY_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) {
    return null;
  }
  return { clientId, clientSecret };
}

async function parseErrorResponse(response: Response): Promise<FirstyErrorPayload> {
  const requestIdHeader =
    response.headers.get('x-request-id') || response.headers.get('request-id') || undefined;
  let parsed: Record<string, unknown> | null = null;
  try {
    parsed = (await response.json()) as Record<string, unknown>;
  } catch {
    parsed = null;
  }

  const title =
    (typeof parsed?.title === 'string' && parsed.title) ||
    (typeof parsed?.error_description === 'string' && parsed.error_description) ||
    (typeof parsed?.error === 'string' && parsed.error) ||
    response.statusText ||
    'Request failed';

  const detail =
    (typeof parsed?.detail === 'string' && parsed.detail) ||
    (typeof parsed?.message === 'string' && parsed.message) ||
    undefined;

  const type = typeof parsed?.type === 'string' ? parsed.type : undefined;
  const requestId =
    (typeof parsed?.requestId === 'string' && parsed.requestId) || requestIdHeader;

  const fieldErrors = Array.isArray(parsed?.fieldErrors)
    ? parsed.fieldErrors
        .filter(
          (entry): entry is { field: string; detail: string } =>
            Boolean(entry) &&
            typeof entry === 'object' &&
            typeof (entry as Record<string, unknown>).field === 'string' &&
            typeof (entry as Record<string, unknown>).detail === 'string'
        )
        .map((entry) => ({ field: entry.field, detail: entry.detail }))
    : undefined;

  return {
    status: response.status,
    title,
    detail,
    type,
    requestId,
    fieldErrors,
  };
}

async function fetchAccessToken(forceRefresh = false): Promise<string> {
  const creds = getCredentials();
  if (!creds) {
    throw new FirstyApiError({
      status: 503,
      title: 'Firsty credentials are not configured',
      detail:
        'Add FIRSTY_CLIENT_ID and FIRSTY_CLIENT_SECRET in AI Studio Settings -> Secrets, then refresh.',
    });
  }

  const baseUrl = getFirstyBaseUrl();
  const now = Date.now();

  if (
    !forceRefresh &&
    cachedToken &&
    cachedToken.clientId === creds.clientId &&
    cachedToken.baseUrl === baseUrl &&
    cachedToken.expiresAtMs - TOKEN_REFRESH_BUFFER_MS > now
  ) {
    return cachedToken.accessToken;
  }

  if (inFlightTokenPromise && !forceRefresh) {
    return inFlightTokenPromise;
  }

  const promise = (async () => {
    const body = new URLSearchParams({
      grant_type: 'client_credentials',
      client_id: creds.clientId,
      client_secret: creds.clientSecret,
    });

    const response = await fetch(`${baseUrl}/auth/token`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Accept: 'application/json',
      },
      body: body.toString(),
    });

    if (!response.ok) {
      cachedToken = null;
      throw new FirstyApiError(await parseErrorResponse(response));
    }

    const tokenData = (await response.json()) as {
      access_token?: string;
      expires_in?: number;
    };

    if (!tokenData.access_token) {
      throw new FirstyApiError({
        status: 502,
        title: 'Invalid token response from Firsty',
        detail: 'The /auth/token endpoint did not return an access_token.',
      });
    }

    const expiresInSeconds =
      typeof tokenData.expires_in === 'number' && tokenData.expires_in > 0
        ? tokenData.expires_in
        : 86400;

    cachedToken = {
      accessToken: tokenData.access_token,
      expiresAtMs: Date.now() + expiresInSeconds * 1000,
      clientId: creds.clientId,
      baseUrl,
    };

    return cachedToken.accessToken;
  })();

  inFlightTokenPromise = promise;
  try {
    return await promise;
  } finally {
    if (inFlightTokenPromise === promise) {
      inFlightTokenPromise = null;
    }
  }
}

async function firstyRequest<T>(
  path: string,
  options: {
    method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
    body?: unknown;
    idempotencyKey?: string;
  } = {},
  allowRetryOn401 = true
): Promise<T> {
  const token = await fetchAccessToken(false);
  const baseUrl = getFirstyBaseUrl();
  const headers: Record<string, string> = {
    Authorization: `Bearer ${token}`,
    Accept: 'application/json',
  };

  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (options.idempotencyKey) {
    headers['X-Idempotency-Key'] = options.idempotencyKey;
  }

  const response = await fetch(`${baseUrl}${path}`, {
    method: options.method || 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  if (response.status === 401 && allowRetryOn401) {
    cachedToken = null;
    await fetchAccessToken(true);
    return firstyRequest<T>(path, options, false);
  }

  if (!response.ok) {
    throw new FirstyApiError(await parseErrorResponse(response));
  }

  return (await response.json()) as T;
}

export async function getConnectionStatus(): Promise<FirstyConnectionStatus> {
  const baseUrl = getFirstyBaseUrl();
  const environment = getFirstyEnvironment();
  const creds = getCredentials();

  if (!creds) {
    return {
      configured: false,
      connected: false,
      environment,
      apiBaseUrl: baseUrl,
      clientIdConfigured: null,
      tokenCachedUntil: null,
      account: null,
      profileCount: null,
      error: {
        status: 503,
        title: 'Firsty credentials missing',
        detail:
          'Add FIRSTY_CLIENT_ID and FIRSTY_CLIENT_SECRET in AI Studio Settings -> Secrets so the backend can request Bearer tokens.',
      },
    };
  }

  try {
    const [clientResp, profilesResp] = await Promise.all([
      firstyRequest<{ data: ClientOverview }>('/management/client'),
      firstyRequest<{
        data: ProfileSummary[];
        pagination?: { total?: number; totalItems?: number };
      }>('/profiles?limit=100'),
    ]);

    const profileCount =
      typeof profilesResp.pagination?.total === 'number'
        ? profilesResp.pagination.total
        : typeof profilesResp.pagination?.totalItems === 'number'
          ? profilesResp.pagination.totalItems
          : Array.isArray(profilesResp.data)
            ? profilesResp.data.length
            : null;

    return {
      configured: true,
      connected: true,
      environment,
      apiBaseUrl: baseUrl,
      clientIdConfigured: creds.clientId,
      tokenCachedUntil: cachedToken ? new Date(cachedToken.expiresAtMs).toISOString() : null,
      account: clientResp.data,
      profileCount,
    };
  } catch (err) {
    const payload: FirstyErrorPayload =
      err instanceof FirstyApiError
        ? err.payload
        : {
            status: 502,
            title: 'Could not reach Firsty API',
            detail: err instanceof Error ? err.message : 'Unknown network error',
          };

    return {
      configured: true,
      connected: false,
      environment,
      apiBaseUrl: baseUrl,
      clientIdConfigured: creds.clientId,
      tokenCachedUntil: null,
      account: null,
      profileCount: null,
      error: payload,
    };
  }
}

export async function listCatalogPackages(limit = 100): Promise<PackagePlan[]> {
  const safeLimit = Math.min(Math.max(1, limit), 100);
  const resp = await firstyRequest<{ data: PackagePlan[] }>(`/catalog/packages?limit=${safeLimit}`);
  return Array.isArray(resp.data) ? resp.data : [];
}

export async function listCatalogVariants(): Promise<EsimVariantItem[]> {
  const resp = await firstyRequest<{ data: EsimVariantItem[] }>('/catalog/esim-variants');
  return Array.isArray(resp.data) ? resp.data : [];
}

export async function listProfiles(limit = 50): Promise<ProfileSummary[]> {
  const safeLimit = Math.min(Math.max(1, limit), 100);
  const resp = await firstyRequest<{ data: ProfileSummary[] }>(`/profiles?limit=${safeLimit}`);
  return Array.isArray(resp.data) ? resp.data : [];
}

export async function orderEsim(params: {
  esimVariant: string;
  externalProfileId?: string;
  idempotencyKey?: string;
}): Promise<EsimDetail> {
  const body: Record<string, string> = {
    esimVariant: params.esimVariant,
  };
  if (params.externalProfileId) {
    body.externalProfileId = params.externalProfileId;
  }

  const resp = await firstyRequest<{ data: EsimDetail }>('/esims', {
    method: 'POST',
    body,
    idempotencyKey: params.idempotencyKey,
  });
  return resp.data;
}

export async function getEsimDetails(
  profileReference: string,
  esimReference: string
): Promise<EsimDetail> {
  const resp = await firstyRequest<{ data: EsimDetail }>(
    `/profiles/${encodeURIComponent(profileReference)}/esims/${encodeURIComponent(esimReference)}`
  );
  return resp.data;
}

const SAFE_LPA_REGEX = /^LPA:1\$([A-Za-z0-9.-]+)\$([A-Za-z0-9._-]+)(?:\$[A-Za-z0-9._-]*)?$/;

export async function getEsimInstallLinks(
  profileReference: string,
  esimReference: string
): Promise<EsimInstallLinks> {
  const detail = await getEsimDetails(profileReference, esimReference);
  const rawCode = typeof detail.activationCode === 'string' ? detail.activationCode.trim() : null;
  const match = rawCode ? SAFE_LPA_REGEX.exec(rawCode) : null;

  const smdpAddress = match ? match[1] : null;
  const matchingId = match ? match[2] : null;
  const safeCardData = match ? rawCode : rawCode ? encodeURIComponent(rawCode) : null;

  return {
    profileReference: detail.profileReference,
    esimReference: detail.esimReference,
    iccid: detail.iccid,
    esimVariant: detail.esimVariant,
    isSandbox: detail.esimVariant === SANDBOX_VARIANT,
    activationCode: rawCode,
    smdpAddress,
    matchingId,
    iosInstallUrl: safeCardData
      ? `https://esimsetup.apple.com/esim_qrcode_provisioning?carddata=${safeCardData}`
      : null,
    androidInstallUrl: safeCardData
      ? `https://esimsetup.android.com/esim_qrcode_provisioning?carddata=${safeCardData}`
      : null,
  };
}

export async function listEsimPackages(
  profileReference: string,
  esimReference: string
): Promise<EsimPackageItem[]> {
  const resp = await firstyRequest<{ data: { packages?: EsimPackageItem[] } }>(
    `/profiles/${encodeURIComponent(profileReference)}/esims/${encodeURIComponent(esimReference)}/packages?limit=50`
  );
  return Array.isArray(resp.data?.packages) ? resp.data.packages : [];
}

export async function orderEsimPackage(
  profileReference: string,
  esimReference: string,
  params: {
    planReference: string;
    externalTransactionId?: string;
    idempotencyKey?: string;
  }
): Promise<EsimPackageItem> {
  const body: Record<string, string> = {
    planReference: params.planReference,
  };
  if (params.externalTransactionId) {
    body.externalTransactionId = params.externalTransactionId;
  }

  const resp = await firstyRequest<{ data: EsimPackageItem }>(
    `/profiles/${encodeURIComponent(profileReference)}/esims/${encodeURIComponent(esimReference)}/packages`,
    {
      method: 'POST',
      body,
      idempotencyKey: params.idempotencyKey,
    }
  );
  return resp.data;
}

export async function getEsimUsage(
  profileReference: string,
  esimReference: string
): Promise<EsimUsageData> {
  const resp = await firstyRequest<{ data: EsimUsageData }>(
    `/profiles/${encodeURIComponent(profileReference)}/esims/${encodeURIComponent(esimReference)}/usage`
  );
  return resp.data;
}

export async function listWebhooks(): Promise<WebhookEndpoint[]> {
  const resp = await firstyRequest<{ data: WebhookEndpoint[] }>('/management/webhooks');
  return Array.isArray(resp.data) ? resp.data : [];
}

export async function listWebhookEventTypes(): Promise<WebhookEventTypeItem[]> {
  const resp = await firstyRequest<{ data: WebhookEventTypeItem[] }>(
    '/catalog/webhook-event-types'
  );
  return Array.isArray(resp.data) ? resp.data : [];
}

export async function createWebhook(params: {
  url: string;
  eventTypes: string[];
}): Promise<CreatedWebhookEndpoint> {
  const resp = await firstyRequest<{ data: CreatedWebhookEndpoint }>('/management/webhooks', {
    method: 'POST',
    body: {
      url: params.url,
      eventTypes: params.eventTypes,
    },
  });
  return resp.data;
}

export async function deleteWebhook(webhookEndpointReference: string): Promise<WebhookEndpoint> {
  const resp = await firstyRequest<{ data: WebhookEndpoint }>(
    `/management/webhooks/${encodeURIComponent(webhookEndpointReference)}`,
    {
      method: 'DELETE',
    }
  );
  return resp.data;
}

export async function updateEsimLifecycle(
  profileReference: string,
  esimReference: string,
  operation: EsimLifecycleOperation
): Promise<EsimLifecycleResult> {
  const resp = await firstyRequest<{ data: EsimLifecycleResult }>(
    `/profiles/${encodeURIComponent(profileReference)}/esims/${encodeURIComponent(esimReference)}/lifecycle`,
    {
      method: 'PATCH',
      body: { operation },
    }
  );
  return resp.data;
}
