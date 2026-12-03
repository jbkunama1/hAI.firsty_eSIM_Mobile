export const SANDBOX_VARIANT = 'sandbox';
export const PAID_TRAVEL_VARIANT = 'travel_ota';
export const SANDBOX_PLAN_REFERENCE = 'SG050GB030DGLN';
export const TOP_UP_URL = 'https://partner-area.test.firsty.app/telco-billing/top-up';
export const TEST_API_BASE_URL = 'https://connect.test.firsty.app/api/v3';

export interface FirstyFieldError {
  field: string;
  detail: string;
}

export interface FirstyErrorPayload {
  status: number;
  title: string;
  detail?: string;
  type?: string;
  requestId?: string;
  fieldErrors?: FirstyFieldError[];
}

export interface ClientOverview {
  clientReference: string;
  name: string;
  defaultEsimVariant: string | null;
  defaultLanguageCode: string;
  limits: {
    maxProfiles: number;
  };
}

export interface FirstyConnectionStatus {
  configured: boolean;
  connected: boolean;
  environment: 'test' | 'live';
  apiBaseUrl: string;
  clientIdConfigured: string | null;
  tokenCachedUntil: string | null;
  account: ClientOverview | null;
  profileCount: number | null;
  error?: FirstyErrorPayload;
}

export interface EsimVariantItem {
  esimVariant: string;
  name: string;
  description?: string;
  default?: boolean;
  type: string;
  local: boolean;
}

export interface PackageAllowance {
  unit: string;
  count?: number;
  unlimited?: boolean;
  speedKbps?: number | null;
  throttle?: {
    unlimited?: boolean;
    count?: number;
    speedKbps?: number;
  } | null;
}

export interface PackageValidity {
  unit: string;
  count: number;
}

export interface PackagePlan {
  planReference: string;
  name: string;
  type: string;
  allowance?: PackageAllowance;
  capacityMb?: number | null;
  validity?: PackageValidity;
  renewal?: PackageValidity | null;
  alignment?: string;
  coverage?: {
    regionName: string;
    countryCodes: string[];
  };
  countryCode?: string | null;
  recurring: boolean;
}

export interface EsimSummary {
  profileReference: string;
  externalProfileId: string | null;
  esimReference: string;
  iccid: string;
  eid: string | null;
  esimVariant: string | null;
  status: string;
  lifecycleStatus: string;
  createdAt: string;
  updatedAt: string;
}

export interface ProfileSummary {
  profileReference: string;
  externalProfileId: string | null;
  communicationLanguageCode: string | null;
  esim: EsimSummary;
  createdAt: string;
  updatedAt: string;
}

export interface EsimDetail {
  profileReference: string;
  externalProfileId: string | null;
  esimReference: string;
  iccid: string;
  eid: string | null;
  activationCode: string | null;
  esimVariant: string | null;
  local?: boolean;
  pin1?: string | null;
  puk1?: string | null;
  pin2?: string | null;
  puk2?: string | null;
  status: string;
  lifecycleStatus: string;
  provisioned?: boolean;
  msisdns?: Array<{
    msisdn: string;
    primary?: boolean;
    presented?: boolean;
  }>;
  createdAt: string;
  updatedAt?: string;
}

export interface EsimPackageItem {
  packageReference: string;
  externalTransactionId: string | null;
  externalProfileId: string | null;
  profileReference: string;
  esimReference: string;
  iccid: string;
  planReference: string;
  type: string;
  status: string;
  recurring: boolean;
  activatedAt: string | null;
  expiresAt: string | null;
}

export interface PackageUsageEntry {
  packageReference: string;
  externalTransactionId: string | null;
  type: string;
  usage: {
    total: number;
    used: number;
    remaining: number;
    unit?: string;
    unlimited?: boolean;
  };
}

export interface UsageSummaryBucket {
  total: number;
  used: number;
  remaining: number;
  unit?: string;
  unlimited?: boolean;
}

export interface EsimUsageData {
  profileReference: string;
  esimReference: string;
  iccid: string;
  packages: PackageUsageEntry[];
  totals?: Record<string, UsageSummaryBucket | null>;
}

export interface WebhookEndpoint {
  webhookEndpointReference?: string;
  url?: string;
  enabled?: boolean;
  eventTypes?: string[];
  createdAt?: string;
}

export interface OrderEsimResponse {
  esim: EsimDetail;
  attachedPackage?: EsimPackageItem | null;
  packageError?: FirstyErrorPayload | null;
  isSandbox: boolean;
}

export interface EsimInstallLinks {
  profileReference: string;
  esimReference: string;
  iccid: string;
  esimVariant: string | null;
  isSandbox: boolean;
  activationCode: string | null;
  smdpAddress: string | null;
  matchingId: string | null;
  iosInstallUrl: string | null;
  androidInstallUrl: string | null;
}

export type EsimLifecycleOperation = 'activate' | 'suspend' | 'reactivate' | 'terminate';

export interface EsimLifecycleResult {
  profileReference: string;
  esimReference: string;
  iccid: string;
  status: string;
  lifecycleStatus: string;
}

export interface WebhookEventTypeItem {
  eventType: string;
  description?: string;
}

export interface CreatedWebhookEndpoint extends WebhookEndpoint {
  signingSecret?: string;
}

export interface AdminAuthStatus {
  mode: 'env' | 'claimed' | 'unclaimed';
  authenticated: boolean;
  expiresAt: string | null;
}

export interface TelegramBotStatus {
  configured: boolean;
  connected: boolean;
  webhookSecretConfigured: boolean;
  allowedChatCount: number;
  allowedChatIds: string[];
  bot: {
    id: number;
    username: string;
    firstName: string;
  } | null;
  webhook: {
    url: string;
    pendingUpdateCount: number;
    lastErrorDate: number | null;
    lastErrorMessage: string | null;
  } | null;
  recommendedWebhookUrl: string | null;
  commands: Array<{
    command: string;
    description: string;
  }>;
  error?: string;
}

export interface McpToolInfo {
  name: string;
  title: string;
  description: string;
  readOnly: boolean;
  defaultArgs: Record<string, unknown>;
}

export interface McpServerStatus {
  serverName: string;
  serverVersion: string;
  transport: 'streamable-http-stateless';
  endpointPath: string;
  endpointUrl: string | null;
  apiKeyConfigured: boolean;
  sessionAuthSupported: boolean;
  tools: McpToolInfo[];
}

export type ShopCheckoutMode = 'sandbox_demo' | 'stripe';

export type ShopDesignId =
  | 'atlas-editorial'
  | 'obsidian-velocity'
  | 'swiss-telco'
  | 'horizon-bento'
  | 'nordic-minimal';

export interface ShopFeatureHighlight {
  title: string;
  detail: string;
}

export type ShopSectionBlockType =
  | 'announcement'
  | 'hero'
  | 'trip_finder'
  | 'quick_pick'
  | 'catalog'
  | 'highlights'
  | 'custom_banner';

export type ShopBlockCtaTarget = 'catalog' | 'trip_finder' | 'quick_pick' | 'top_up' | 'none';

export interface ShopSectionBlock {
  id: string;
  type: ShopSectionBlockType;
  visible: boolean;
  label: string;
  title?: string;
  subtitle?: string;
  ctaLabel?: string;
  ctaTarget?: ShopBlockCtaTarget;
}

export const DEFAULT_SHOP_LAYOUT_BLOCKS: ShopSectionBlock[] = [
  {
    id: 'block-announcement',
    type: 'announcement',
    visible: true,
    label: 'Announcement Bar',
  },
  {
    id: 'block-hero',
    type: 'hero',
    visible: true,
    label: 'Hero Section',
  },
  {
    id: 'block-trip-finder',
    type: 'trip_finder',
    visible: true,
    label: 'Trip Finder',
    title: 'Where do you travel, where do you stay?',
    subtitle: 'Type a city, country, or trip length — we match the exact plan',
    ctaLabel: 'Find My Plan',
  },
  {
    id: 'block-quick-pick',
    type: 'quick_pick',
    visible: true,
    label: 'Quick Pick by Duration',
    title: 'How long is your trip?',
    subtitle: 'Pick a duration to surface top-converting plans instantly.',
  },
  {
    id: 'block-catalog',
    type: 'catalog',
    visible: true,
    label: 'Tariff Catalog & Filters',
    title: '',
    subtitle: '',
  },
  {
    id: 'block-highlights',
    type: 'highlights',
    visible: true,
    label: 'Value Highlights (01–03)',
  },
];

export interface ShopSettings {
  storeName: string;
  tagline: string;
  currency: string;
  checkoutMode: ShopCheckoutMode;
  shopEnabled: boolean;
  designTemplate: ShopDesignId;
  announcementText: string;
  heroEyebrow: string;
  heroHeadline: string;
  heroCtaLabel: string;
  heroImageUrl: string;
  accentColor: string;
  supportEmail: string;
  footerNote: string;
  featureHighlights: ShopFeatureHighlight[];
  layoutBlocks: ShopSectionBlock[];
  updatedAt: string;
}

export interface ShopProduct {
  id: string;
  slug: string;
  name: string;
  description: string;
  region: string;
  countriesSummary: string;
  dataLabel: string;
  validityLabel: string;
  speedLabel: string;
  badgeText: string;
  planReference: string;
  esimVariant: string;
  priceCents: number;
  currency: string;
  active: boolean;
  featured: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface ShopOrder {
  id: string;
  orderToken: string;
  productId: string;
  productName: string;
  planReference: string;
  esimVariant: string;
  customerName: string;
  customerEmail: string;
  amountCents: number;
  currency: string;
  paymentProvider: 'sandbox_demo' | 'stripe';
  paymentStatus: 'demo_free' | 'pending' | 'paid' | 'failed';
  fulfillmentStatus: 'pending' | 'provisioned' | 'failed';
  stripeSessionId: string | null;
  profileReference: string | null;
  esimReference: string | null;
  iccid: string | null;
  packageReference: string | null;
  errorMessage: string | null;
  createdAt: string;
  updatedAt: string;
}

export type StripeKeyMode = 'test' | 'live' | 'invalid_publishable' | 'unset';

export interface StripeIntegrationStatus {
  secretKeyConfigured: boolean;
  webhookSecretConfigured: boolean;
  mode: StripeKeyMode;
  keyHint: string | null;
  recommendedWebhookUrl: string | null;
}

export interface StripeConnectionTestResult {
  ok: boolean;
  mode: 'test' | 'live';
  keyHint: string;
  availableCurrencies: string[];
  webhookSecretConfigured: boolean;
  message: string;
}

export interface PublicShopCatalogResponse {
  settings: ShopSettings;
  stripeReady: boolean;
  products: ShopProduct[];
}

export interface PublicOrderReceiptResponse {
  order: ShopOrder;
  isSandbox: boolean;
  installLinks: EsimInstallLinks | null;
  usage: EsimUsageData | null;
}

export interface AdminShopOverviewResponse {
  settings: ShopSettings;
  stripe: StripeIntegrationStatus;
  products: ShopProduct[];
  orders: ShopOrder[];
  dbStats: {
    dbPath: string;
    fileSizeBytes: number;
    productCount: number;
    orderCount: number;
  };
}

export interface SqliteJsonExportPayload {
  version: 1;
  exportedAt: string;
  settings: ShopSettings;
  products: ShopProduct[];
  orders: ShopOrder[];
}

