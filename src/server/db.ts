import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { z } from 'zod';
import {
  DEFAULT_SHOP_LAYOUT_BLOCKS,
  SANDBOX_PLAN_REFERENCE,
  SANDBOX_VARIANT,
  type ShopBlockCtaTarget,
  type ShopCheckoutMode,
  type ShopDesignId,
  type ShopFeatureHighlight,
  type ShopOrder,
  type ShopProduct,
  type ShopSectionBlock,
  type ShopSectionBlockType,
  type ShopSettings,
  type SqliteJsonExportPayload,
} from '../types/firsty.ts';

const SQLITE_HEADER_MAGIC = Buffer.from('SQLite format 3\0', 'utf8');
const MAX_SQLITE_IMPORT_BYTES = 10 * 1024 * 1024; // 10 MB

const VALID_DESIGNS = new Set<ShopDesignId>([
  'atlas-editorial',
  'obsidian-velocity',
  'swiss-telco',
  'horizon-bento',
  'nordic-minimal',
]);

const VALID_BLOCK_TYPES = new Set<ShopSectionBlockType>([
  'announcement',
  'hero',
  'trip_finder',
  'quick_pick',
  'catalog',
  'highlights',
  'custom_banner',
]);

const VALID_CTA_TARGETS = new Set<ShopBlockCtaTarget>([
  'catalog',
  'trip_finder',
  'quick_pick',
  'top_up',
  'none',
]);

const DEFAULT_HIGHLIGHTS: ShopFeatureHighlight[] = [
  {
    title: 'Instant QR Delivery',
    detail: 'Receive your scannable QR code and one-tap iOS/Android install links seconds after ordering.',
  },
  {
    title: 'Multi-Continent Coverage',
    detail: 'Switch smoothly across 160+ destinations in Europe, the Americas, Asia-Pacific, MENA, and Oceania.',
  },
  {
    title: 'Live Usage & Zero Surprise Fees',
    detail: 'Track remaining megabytes in real time on your private receipt link with prepaid transparency.',
  },
];

const DEFAULT_HERO_IMAGE = '/src/assets/images/hero_atlas_travel_1796166567868.jpg';

export const FULL_DEMO_TARIFFS: Array<Omit<ShopProduct, 'createdAt' | 'updatedAt'>> = [
  {
    id: 'prod-global-50gb-sandbox',
    slug: 'global-nomad-50gb-30d',
    name: 'Global Nomad 50 GB',
    description:
      'Flagship multi-continent travel tariff for remote workers and long-haul flyers. Sandbox demo provisions SG050GB030DGLN on Firsty test network.',
    region: 'Global',
    countriesSummary: '160+ countries across 6 continents',
    dataLabel: '50 GB',
    validityLabel: '30 Days',
    speedLabel: '5G / LTE',
    badgeText: 'Most Popular',
    planReference: SANDBOX_PLAN_REFERENCE,
    esimVariant: SANDBOX_VARIANT,
    priceCents: 3900,
    currency: 'USD',
    active: true,
    featured: true,
    sortOrder: 1,
  },
  {
    id: 'prod-global-3gb-7d',
    slug: 'global-weekend-3gb-7d',
    name: 'Global Transit 3 GB',
    description:
      'Lightweight connectivity for layovers, maps, ride-hailing, and messaging across international hubs.',
    region: 'Global',
    countriesSummary: '140+ international destinations',
    dataLabel: '3 GB',
    validityLabel: '7 Days',
    speedLabel: '5G / LTE',
    badgeText: 'Short Trip',
    planReference: SANDBOX_PLAN_REFERENCE,
    esimVariant: SANDBOX_VARIANT,
    priceCents: 900,
    currency: 'USD',
    active: true,
    featured: false,
    sortOrder: 2,
  },
  {
    id: 'prod-global-unlimited-15d',
    slug: 'global-unlimited-15d',
    name: 'Global Unlimited 15-Day Pass',
    description:
      'High-speed daily allowance for uninterrupted video calls, navigation, and hotspot work across borders.',
    region: 'Global',
    countriesSummary: '130+ major travel destinations',
    dataLabel: 'Unlimited',
    validityLabel: '15 Days',
    speedLabel: '5G Priority',
    badgeText: 'Unlimited',
    planReference: SANDBOX_PLAN_REFERENCE,
    esimVariant: SANDBOX_VARIANT,
    priceCents: 4400,
    currency: 'USD',
    active: true,
    featured: false,
    sortOrder: 3,
  },
  {
    id: 'prod-europe-10gb-30d',
    slug: 'europe-explorer-10gb-30d',
    name: 'Europe 5G Explorer 10 GB',
    description:
      'Seamless roaming across EU member states plus Switzerland, UK, and Norway on tier-1 5G carriers.',
    region: 'Europe',
    countriesSummary: '38 countries · EU, UK, Switzerland, Norway',
    dataLabel: '10 GB',
    validityLabel: '30 Days',
    speedLabel: '5G / LTE',
    badgeText: 'Best Value',
    planReference: SANDBOX_PLAN_REFERENCE,
    esimVariant: SANDBOX_VARIANT,
    priceCents: 1400,
    currency: 'USD',
    active: true,
    featured: true,
    sortOrder: 4,
  },
  {
    id: 'prod-europe-50gb-sandbox',
    slug: 'europe-power-50gb-30d',
    name: 'Europe Power Traveler 50 GB',
    description:
      'Generous 50 GB European bucket built for multi-city rail trips, tethering, and streaming.',
    region: 'Europe',
    countriesSummary: '38 countries · EU, UK, Switzerland, Balkans',
    dataLabel: '50 GB',
    validityLabel: '30 Days',
    speedLabel: '5G Priority',
    badgeText: 'Heavy Data',
    planReference: SANDBOX_PLAN_REFERENCE,
    esimVariant: SANDBOX_VARIANT,
    priceCents: 2900,
    currency: 'USD',
    active: true,
    featured: false,
    sortOrder: 5,
  },
  {
    id: 'prod-europe-5gb-15d',
    slug: 'europe-city-break-5gb-15d',
    name: 'Europe City Break 5 GB',
    description:
      'Ideal two-week city pass covering London, Paris, Zurich, Rome, Berlin, Madrid, and Amsterdam.',
    region: 'Europe',
    countriesSummary: '38 European countries',
    dataLabel: '5 GB',
    validityLabel: '15 Days',
    speedLabel: '5G / LTE',
    badgeText: '',
    planReference: SANDBOX_PLAN_REFERENCE,
    esimVariant: SANDBOX_VARIANT,
    priceCents: 900,
    currency: 'USD',
    active: true,
    featured: false,
    sortOrder: 6,
  },
  {
    id: 'prod-namerica-20gb-30d',
    slug: 'north-america-20gb-30d',
    name: 'North America 20 GB',
    description:
      'One eSIM covering coast-to-coast United States, Canada, and Mexico with automatic carrier handoff.',
    region: 'North America',
    countriesSummary: 'United States, Canada & Mexico',
    dataLabel: '20 GB',
    validityLabel: '30 Days',
    speedLabel: '5G / LTE',
    badgeText: 'Cross-Border',
    planReference: SANDBOX_PLAN_REFERENCE,
    esimVariant: SANDBOX_VARIANT,
    priceCents: 2200,
    currency: 'USD',
    active: true,
    featured: true,
    sortOrder: 7,
  },
  {
    id: 'prod-us-unlimited-7d',
    slug: 'usa-business-unlimited-7d',
    name: 'USA Business Unlimited 7d',
    description:
      'Short-stay conference and business travel pass with fast 5G data across all 50 US states.',
    region: 'North America',
    countriesSummary: 'United States nationwide 5G',
    dataLabel: 'Unlimited',
    validityLabel: '7 Days',
    speedLabel: '5G Priority',
    badgeText: 'Business',
    planReference: SANDBOX_PLAN_REFERENCE,
    esimVariant: SANDBOX_VARIANT,
    priceCents: 1900,
    currency: 'USD',
    active: true,
    featured: false,
    sortOrder: 8,
  },
  {
    id: 'prod-asia-50gb-sandbox',
    slug: 'asia-pacific-50gb-30d',
    name: 'Asia-Pacific 50 GB',
    description:
      'High-volume regional data spanning East and Southeast Asia with instant arrival activation.',
    region: 'Asia-Pacific',
    countriesSummary: 'Japan, South Korea, Singapore, Thailand, Vietnam +12',
    dataLabel: '50 GB',
    validityLabel: '30 Days',
    speedLabel: '5G / LTE',
    badgeText: 'Most Popular',
    planReference: SANDBOX_PLAN_REFERENCE,
    esimVariant: SANDBOX_VARIANT,
    priceCents: 2800,
    currency: 'USD',
    active: true,
    featured: true,
    sortOrder: 9,
  },
  {
    id: 'prod-asia-jp-kr-5gb',
    slug: 'japan-korea-express-5gb-15d',
    name: 'Japan & Korea Express 5 GB',
    description:
      'Crisp 5G roaming across Tokyo, Kyoto, Osaka, Seoul, and Busan for rail passes and live translation.',
    region: 'Asia-Pacific',
    countriesSummary: 'Japan & South Korea',
    dataLabel: '5 GB',
    validityLabel: '15 Days',
    speedLabel: '5G / LTE',
    badgeText: '',
    planReference: SANDBOX_PLAN_REFERENCE,
    esimVariant: SANDBOX_VARIANT,
    priceCents: 1100,
    currency: 'USD',
    active: true,
    featured: false,
    sortOrder: 10,
  },
  {
    id: 'prod-latam-10gb-30d',
    slug: 'latin-america-10gb-30d',
    name: 'Latin America Connect 10 GB',
    description:
      'Stay online across major South and Central American hubs without buying local SIM cards at each border.',
    region: 'Latin America',
    countriesSummary: 'Brazil, Mexico, Colombia, Chile, Argentina, Peru +10',
    dataLabel: '10 GB',
    validityLabel: '30 Days',
    speedLabel: '4G LTE / 5G',
    badgeText: '16 Countries',
    planReference: SANDBOX_PLAN_REFERENCE,
    esimVariant: SANDBOX_VARIANT,
    priceCents: 2400,
    currency: 'USD',
    active: true,
    featured: false,
    sortOrder: 11,
  },
  {
    id: 'prod-latam-3gb-15d',
    slug: 'caribbean-latam-3gb-15d',
    name: 'Caribbean & LatAm 3 GB',
    description:
      'Compact vacation data tariff for coastal resorts, island hopping, and cruise itineraries.',
    region: 'Latin America',
    countriesSummary: '18 Caribbean & Latin American destinations',
    dataLabel: '3 GB',
    validityLabel: '15 Days',
    speedLabel: '4G LTE',
    badgeText: '',
    planReference: SANDBOX_PLAN_REFERENCE,
    esimVariant: SANDBOX_VARIANT,
    priceCents: 1300,
    currency: 'USD',
    active: true,
    featured: false,
    sortOrder: 12,
  },
  {
    id: 'prod-mena-10gb-30d',
    slug: 'dubai-gulf-mena-10gb-30d',
    name: 'Dubai, Gulf & MENA 10 GB',
    description:
      'Reliable high-speed data for business hubs and stopovers across the Gulf and Eastern Mediterranean.',
    region: 'Middle East & Africa',
    countriesSummary: 'UAE, Saudi Arabia, Qatar, Oman, Jordan, Egypt',
    dataLabel: '10 GB',
    validityLabel: '30 Days',
    speedLabel: '5G / LTE',
    badgeText: 'Gulf 5G',
    planReference: SANDBOX_PLAN_REFERENCE,
    esimVariant: SANDBOX_VARIANT,
    priceCents: 2100,
    currency: 'USD',
    active: true,
    featured: false,
    sortOrder: 13,
  },
  {
    id: 'prod-africa-5gb-15d',
    slug: 'africa-explorer-5gb-15d',
    name: 'Africa Explorer 5 GB',
    description:
      'Prepaid data coverage across key African travel corridors with instant QR onboarding before departure.',
    region: 'Middle East & Africa',
    countriesSummary: 'South Africa, Kenya, Morocco, Tanzania, Egypt',
    dataLabel: '5 GB',
    validityLabel: '15 Days',
    speedLabel: '4G LTE / 5G',
    badgeText: '',
    planReference: SANDBOX_PLAN_REFERENCE,
    esimVariant: SANDBOX_VARIANT,
    priceCents: 1900,
    currency: 'USD',
    active: true,
    featured: false,
    sortOrder: 14,
  },
  {
    id: 'prod-oceania-25gb-30d',
    slug: 'australia-nz-25gb-30d',
    name: 'Australia & New Zealand 25 GB',
    description:
      'High-allowance coastal & road-trip plan covering Sydney, Melbourne, Auckland, and Queenstown.',
    region: 'Oceania',
    countriesSummary: 'Australia & New Zealand nationwide',
    dataLabel: '25 GB',
    validityLabel: '30 Days',
    speedLabel: '5G / LTE',
    badgeText: 'ANZ 5G',
    planReference: SANDBOX_PLAN_REFERENCE,
    esimVariant: SANDBOX_VARIANT,
    priceCents: 2500,
    currency: 'USD',
    active: true,
    featured: false,
    sortOrder: 15,
  },
];

let dbInstance: DatabaseSync | null = null;

export function getSqliteDbPath(): string {
  const configured = process.env.SQLITE_DB_PATH?.trim();
  if (configured) {
    return path.resolve(configured);
  }
  return path.resolve(process.cwd(), 'data', 'highfish.sqlite');
}

function ensureColumn(
  db: DatabaseSync,
  table: string,
  columnName: string,
  columnDef: string
): void {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>;
  if (!cols.some((c) => c.name === columnName)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${columnName} ${columnDef}`);
  }
}

function initSchema(db: DatabaseSync): void {
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS shop_settings (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      store_name TEXT NOT NULL,
      tagline TEXT NOT NULL,
      currency TEXT NOT NULL,
      checkout_mode TEXT NOT NULL,
      shop_enabled INTEGER NOT NULL DEFAULT 1,
      design_template TEXT NOT NULL DEFAULT 'atlas-editorial',
      announcement_text TEXT NOT NULL DEFAULT '',
      hero_eyebrow TEXT NOT NULL DEFAULT '',
      hero_headline TEXT NOT NULL DEFAULT '',
      hero_cta_label TEXT NOT NULL DEFAULT '',
      hero_image_url TEXT NOT NULL DEFAULT '',
      accent_color TEXT NOT NULL DEFAULT '',
      support_email TEXT NOT NULL DEFAULT '',
      footer_note TEXT NOT NULL DEFAULT '',
      feature_highlights_json TEXT NOT NULL DEFAULT '[]',
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS shop_products (
      id TEXT PRIMARY KEY,
      slug TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      description TEXT NOT NULL,
      region TEXT NOT NULL,
      countries_summary TEXT NOT NULL DEFAULT '',
      data_label TEXT NOT NULL,
      validity_label TEXT NOT NULL,
      speed_label TEXT NOT NULL DEFAULT '5G / LTE',
      badge_text TEXT NOT NULL DEFAULT '',
      plan_reference TEXT NOT NULL,
      esim_variant TEXT NOT NULL,
      price_cents INTEGER NOT NULL,
      currency TEXT NOT NULL,
      active INTEGER NOT NULL DEFAULT 1,
      featured INTEGER NOT NULL DEFAULT 0,
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS shop_orders (
      id TEXT PRIMARY KEY,
      order_token TEXT UNIQUE NOT NULL,
      product_id TEXT NOT NULL,
      product_name TEXT NOT NULL,
      plan_reference TEXT NOT NULL,
      esim_variant TEXT NOT NULL,
      customer_name TEXT NOT NULL,
      customer_email TEXT NOT NULL,
      amount_cents INTEGER NOT NULL,
      currency TEXT NOT NULL,
      payment_provider TEXT NOT NULL,
      payment_status TEXT NOT NULL,
      fulfillment_status TEXT NOT NULL,
      stripe_session_id TEXT,
      profile_reference TEXT,
      esim_reference TEXT,
      iccid TEXT,
      package_reference TEXT,
      error_message TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_shop_orders_created_at ON shop_orders(created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_shop_orders_stripe_session ON shop_orders(stripe_session_id);
  `);

  // Safe forward-compatible migrations for existing SQLite files
  ensureColumn(db, 'shop_settings', 'design_template', "TEXT NOT NULL DEFAULT 'atlas-editorial'");
  ensureColumn(
    db,
    'shop_settings',
    'announcement_text',
    "TEXT NOT NULL DEFAULT 'No-Payment Sandbox Demo active — test instant QR & usage delivery across 7 continents.'"
  );
  ensureColumn(
    db,
    'shop_settings',
    'hero_eyebrow',
    "TEXT NOT NULL DEFAULT 'Instant Global eSIM Connectivity'"
  );
  ensureColumn(
    db,
    'shop_settings',
    'hero_headline',
    "TEXT NOT NULL DEFAULT 'Land connected in 160+ countries without roaming shock.'"
  );
  ensureColumn(db, 'shop_settings', 'hero_cta_label', "TEXT NOT NULL DEFAULT 'Browse Travel Plans'");
  ensureColumn(db, 'shop_settings', 'hero_image_url', `TEXT NOT NULL DEFAULT '${DEFAULT_HERO_IMAGE}'`);
  ensureColumn(db, 'shop_settings', 'accent_color', "TEXT NOT NULL DEFAULT ''");
  ensureColumn(db, 'shop_settings', 'support_email', "TEXT NOT NULL DEFAULT 'support@highfish.ai'");
  ensureColumn(
    db,
    'shop_settings',
    'footer_note',
    "TEXT NOT NULL DEFAULT 'highfish AI · Instant Firsty-powered travel eSIMs'"
  );
  ensureColumn(db, 'shop_settings', 'feature_highlights_json', "TEXT NOT NULL DEFAULT '[]'");
  ensureColumn(db, 'shop_settings', 'layout_blocks_json', "TEXT NOT NULL DEFAULT '[]'");

  ensureColumn(db, 'shop_products', 'countries_summary', "TEXT NOT NULL DEFAULT ''");
  ensureColumn(db, 'shop_products', 'speed_label', "TEXT NOT NULL DEFAULT '5G / LTE'");
  ensureColumn(db, 'shop_products', 'badge_text', "TEXT NOT NULL DEFAULT ''");

  const now = new Date().toISOString();
  const existingSettings = db
    .prepare('SELECT id, feature_highlights_json FROM shop_settings WHERE id = 1')
    .get() as { id?: number; feature_highlights_json?: string } | undefined;

  if (!existingSettings) {
    db.prepare(
      `INSERT INTO shop_settings (
        id, store_name, tagline, currency, checkout_mode, shop_enabled,
        design_template, announcement_text, hero_eyebrow, hero_headline,
        hero_cta_label, hero_image_url, accent_color, support_email,
        footer_note, feature_highlights_json, updated_at
      ) VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      'highfish AI eSIM Store',
      'Order prepaid travel data across 7 continents in seconds. Instant QR code, one-tap iPhone & Android install, and real-time usage.',
      'USD',
      'sandbox_demo',
      1,
      'atlas-editorial',
      'No-Payment Sandbox Demo active — test instant QR & usage delivery across 7 continents.',
      'Instant Global eSIM Connectivity',
      'Land connected in 160+ countries without roaming shock.',
      'Browse Travel Plans',
      DEFAULT_HERO_IMAGE,
      '',
      'support@highfish.ai',
      'highfish AI · Instant Firsty-powered travel eSIMs',
      JSON.stringify(DEFAULT_HIGHLIGHTS),
      now
    );
  } else if (
    !existingSettings.feature_highlights_json ||
    existingSettings.feature_highlights_json === '[]'
  ) {
    db.prepare('UPDATE shop_settings SET feature_highlights_json = ? WHERE id = 1').run(
      JSON.stringify(DEFAULT_HIGHLIGHTS)
    );
  }

  // Seed full 15-tariff catalog when empty, or upgrade the legacy 3-item starter seed automatically
  const countRow = db.prepare('SELECT COUNT(*) as cnt FROM shop_products').get() as {
    cnt: number;
  };
  const ordersRow = db.prepare('SELECT COUNT(*) as cnt FROM shop_orders').get() as {
    cnt: number;
  };
  if (countRow.cnt === 0) {
    seedFullDemoCatalogInternal(db, false);
  } else if (countRow.cnt <= 3 && ordersRow.cnt === 0) {
    seedFullDemoCatalogInternal(db, true);
  }
}

function seedFullDemoCatalogInternal(db: DatabaseSync, overwriteExisting: boolean): number {
  const now = new Date().toISOString();
  const sql = overwriteExisting
    ? `INSERT INTO shop_products (
        id, slug, name, description, region, countries_summary, data_label,
        validity_label, speed_label, badge_text, plan_reference, esim_variant,
        price_cents, currency, active, featured, sort_order, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        name = excluded.name,
        description = excluded.description,
        region = excluded.region,
        countries_summary = excluded.countries_summary,
        data_label = excluded.data_label,
        validity_label = excluded.validity_label,
        speed_label = excluded.speed_label,
        badge_text = excluded.badge_text,
        plan_reference = excluded.plan_reference,
        esim_variant = excluded.esim_variant,
        price_cents = excluded.price_cents,
        currency = excluded.currency,
        active = excluded.active,
        featured = excluded.featured,
        sort_order = excluded.sort_order,
        updated_at = excluded.updated_at`
    : `INSERT OR IGNORE INTO shop_products (
        id, slug, name, description, region, countries_summary, data_label,
        validity_label, speed_label, badge_text, plan_reference, esim_variant,
        price_cents, currency, active, featured, sort_order, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`;

  const stmt = db.prepare(sql);
  let touched = 0;
  for (const p of FULL_DEMO_TARIFFS) {
    const res = stmt.run(
      p.id,
      p.slug,
      p.name,
      p.description,
      p.region,
      p.countriesSummary,
      p.dataLabel,
      p.validityLabel,
      p.speedLabel,
      p.badgeText,
      p.planReference,
      p.esimVariant,
      p.priceCents,
      p.currency,
      p.active ? 1 : 0,
      p.featured ? 1 : 0,
      p.sortOrder,
      now,
      now
    );
    touched += Number(res.changes);
  }
  return touched;
}

export function seedFullDemoCatalog(): { seededCount: number; totalProducts: number } {
  const db = getDb();
  const seededCount = seedFullDemoCatalogInternal(db, true);
  const totalProducts = (
    db.prepare('SELECT COUNT(*) as cnt FROM shop_products').get() as { cnt: number }
  ).cnt;
  return { seededCount, totalProducts };
}

export function getDb(): DatabaseSync {
  if (dbInstance) return dbInstance;
  const dbPath = getSqliteDbPath();
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  const db = new DatabaseSync(dbPath);
  initSchema(db);
  dbInstance = db;
  return dbInstance;
}

function parseHighlights(raw: unknown): ShopFeatureHighlight[] {
  if (typeof raw !== 'string') return DEFAULT_HIGHLIGHTS;
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) return DEFAULT_HIGHLIGHTS;
    return parsed
      .filter(
        (item): item is ShopFeatureHighlight =>
          Boolean(item) &&
          typeof item === 'object' &&
          typeof (item as ShopFeatureHighlight).title === 'string' &&
          typeof (item as ShopFeatureHighlight).detail === 'string'
      )
      .slice(0, 4);
  } catch {
    return DEFAULT_HIGHLIGHTS;
  }
}

function sanitizeLayoutBlocks(raw: unknown): ShopSectionBlock[] {
  if (!Array.isArray(raw) || raw.length === 0) {
    return DEFAULT_SHOP_LAYOUT_BLOCKS.map((b) => ({ ...b }));
  }

  const seenIds = new Set<string>();
  const cleaned: ShopSectionBlock[] = [];

  for (const item of raw.slice(0, 12)) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const type = String(obj.type || '') as ShopSectionBlockType;
    if (!VALID_BLOCK_TYPES.has(type)) continue;

    const rawId = typeof obj.id === 'string' ? obj.id.trim().slice(0, 64) : '';
    const id =
      rawId && /^[A-Za-z0-9_-]{2,64}$/.test(rawId) && !seenIds.has(rawId)
        ? rawId
        : `block-${type}-${cleaned.length + 1}`;
    seenIds.add(id);

    const fallbackDef = DEFAULT_SHOP_LAYOUT_BLOCKS.find((b) => b.type === type);
    const label =
      typeof obj.label === 'string' && obj.label.trim()
        ? obj.label.trim().slice(0, 60)
        : fallbackDef?.label || 'Custom Section';

    const ctaTargetRaw =
      typeof obj.ctaTarget === 'string' ? (obj.ctaTarget.trim() as ShopBlockCtaTarget) : undefined;

    cleaned.push({
      id,
      type,
      visible: typeof obj.visible === 'boolean' ? obj.visible : true,
      label,
      title: typeof obj.title === 'string' ? obj.title.trim().slice(0, 160) : fallbackDef?.title,
      subtitle:
        typeof obj.subtitle === 'string' ? obj.subtitle.trim().slice(0, 320) : fallbackDef?.subtitle,
      ctaLabel:
        typeof obj.ctaLabel === 'string' ? obj.ctaLabel.trim().slice(0, 60) : fallbackDef?.ctaLabel,
      ctaTarget: ctaTargetRaw && VALID_CTA_TARGETS.has(ctaTargetRaw) ? ctaTargetRaw : fallbackDef?.ctaTarget,
    });
  }

  return cleaned.length > 0 ? cleaned : DEFAULT_SHOP_LAYOUT_BLOCKS.map((b) => ({ ...b }));
}

function parseLayoutBlocks(raw: unknown): ShopSectionBlock[] {
  if (typeof raw !== 'string' || !raw.trim() || raw.trim() === '[]') {
    return DEFAULT_SHOP_LAYOUT_BLOCKS.map((b) => ({ ...b }));
  }
  try {
    return sanitizeLayoutBlocks(JSON.parse(raw));
  } catch {
    return DEFAULT_SHOP_LAYOUT_BLOCKS.map((b) => ({ ...b }));
  }
}

function mapSettingsRow(row: Record<string, unknown>): ShopSettings {
  const rawDesign = String(row.design_template || 'atlas-editorial') as ShopDesignId;
  return {
    storeName: String(row.store_name || 'highfish AI eSIM Store'),
    tagline: String(row.tagline || ''),
    currency: String(row.currency || 'USD').toUpperCase(),
    checkoutMode: row.checkout_mode === 'stripe' ? 'stripe' : 'sandbox_demo',
    shopEnabled: Number(row.shop_enabled) === 1,
    designTemplate: VALID_DESIGNS.has(rawDesign) ? rawDesign : 'atlas-editorial',
    announcementText: String(row.announcement_text ?? ''),
    heroEyebrow: String(row.hero_eyebrow || 'Instant Global eSIM Connectivity'),
    heroHeadline: String(
      row.hero_headline || 'Land connected in 160+ countries without roaming shock.'
    ),
    heroCtaLabel: String(row.hero_cta_label || 'Browse Travel Plans'),
    heroImageUrl: String(row.hero_image_url ?? DEFAULT_HERO_IMAGE),
    accentColor: String(row.accent_color || ''),
    supportEmail: String(row.support_email || 'support@highfish.ai'),
    footerNote: String(row.footer_note || 'highfish AI · Instant Firsty-powered travel eSIMs'),
    featureHighlights: parseHighlights(row.feature_highlights_json),
    layoutBlocks: parseLayoutBlocks(row.layout_blocks_json),
    updatedAt: String(row.updated_at || new Date().toISOString()),
  };
}

function mapProductRow(row: Record<string, unknown>): ShopProduct {
  return {
    id: String(row.id),
    slug: String(row.slug),
    name: String(row.name),
    description: String(row.description),
    region: String(row.region),
    countriesSummary: String(row.countries_summary || row.region || ''),
    dataLabel: String(row.data_label),
    validityLabel: String(row.validity_label),
    speedLabel: String(row.speed_label || '5G / LTE'),
    badgeText: String(row.badge_text || ''),
    planReference: String(row.plan_reference),
    esimVariant: String(row.esim_variant),
    priceCents: Number(row.price_cents),
    currency: String(row.currency).toUpperCase(),
    active: Number(row.active) === 1,
    featured: Number(row.featured) === 1,
    sortOrder: Number(row.sort_order),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

function mapOrderRow(row: Record<string, unknown>): ShopOrder {
  return {
    id: String(row.id),
    orderToken: String(row.order_token),
    productId: String(row.product_id),
    productName: String(row.product_name),
    planReference: String(row.plan_reference),
    esimVariant: String(row.esim_variant),
    customerName: String(row.customer_name),
    customerEmail: String(row.customer_email),
    amountCents: Number(row.amount_cents),
    currency: String(row.currency).toUpperCase(),
    paymentProvider: row.payment_provider === 'stripe' ? 'stripe' : 'sandbox_demo',
    paymentStatus: (row.payment_status as ShopOrder['paymentStatus']) || 'pending',
    fulfillmentStatus: (row.fulfillment_status as ShopOrder['fulfillmentStatus']) || 'pending',
    stripeSessionId: row.stripe_session_id ? String(row.stripe_session_id) : null,
    profileReference: row.profile_reference ? String(row.profile_reference) : null,
    esimReference: row.esim_reference ? String(row.esim_reference) : null,
    iccid: row.iccid ? String(row.iccid) : null,
    packageReference: row.package_reference ? String(row.package_reference) : null,
    errorMessage: row.error_message ? String(row.error_message) : null,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

function sanitizeImageUrl(raw: string | undefined, fallback: string): string {
  if (raw === undefined) return fallback;
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('/src/assets/images/') && !trimmed.includes('..')) {
    return trimmed.slice(0, 300);
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:') {
      return parsed.toString().slice(0, 500);
    }
  } catch {
    // Reject invalid URLs
  }
  return fallback;
}

function sanitizeAccentColor(raw: string | undefined, fallback: string): string {
  if (raw === undefined) return fallback;
  const trimmed = raw.trim();
  if (!trimmed) return '';
  return /^#[0-9a-fA-F]{6}$/.test(trimmed) ? trimmed : fallback;
}

export function getShopSettings(): ShopSettings {
  const db = getDb();
  const row = db.prepare('SELECT * FROM shop_settings WHERE id = 1').get() as Record<
    string,
    unknown
  >;
  return mapSettingsRow(row);
}

export function updateShopSettings(input: {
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
  layoutBlocks?: ShopSectionBlock[];
}): ShopSettings {
  const db = getDb();
  const current = getShopSettings();

  const cleanHighlights = Array.isArray(input.featureHighlights)
    ? input.featureHighlights
        .filter(
          (h): h is ShopFeatureHighlight =>
            Boolean(h) && typeof h.title === 'string' && typeof h.detail === 'string'
        )
        .slice(0, 4)
        .map((h) => ({
          title: h.title.trim().slice(0, 80),
          detail: h.detail.trim().slice(0, 220),
        }))
        .filter((h) => h.title.length > 0)
    : current.featureHighlights;

  const cleanLayoutBlocks = Array.isArray(input.layoutBlocks)
    ? sanitizeLayoutBlocks(input.layoutBlocks)
    : current.layoutBlocks;

  const next: ShopSettings = {
    storeName: input.storeName?.trim().slice(0, 80) || current.storeName,
    tagline: input.tagline !== undefined ? input.tagline.trim().slice(0, 300) : current.tagline,
    currency:
      input.currency && /^[A-Za-z]{3}$/.test(input.currency.trim())
        ? input.currency.trim().toUpperCase()
        : current.currency,
    checkoutMode:
      input.checkoutMode === 'stripe' || input.checkoutMode === 'sandbox_demo'
        ? input.checkoutMode
        : current.checkoutMode,
    shopEnabled: typeof input.shopEnabled === 'boolean' ? input.shopEnabled : current.shopEnabled,
    designTemplate:
      input.designTemplate && VALID_DESIGNS.has(input.designTemplate)
        ? input.designTemplate
        : current.designTemplate,
    announcementText:
      input.announcementText !== undefined
        ? input.announcementText.trim().slice(0, 200)
        : current.announcementText,
    heroEyebrow:
      input.heroEyebrow !== undefined
        ? input.heroEyebrow.trim().slice(0, 80)
        : current.heroEyebrow,
    heroHeadline:
      input.heroHeadline !== undefined
        ? input.heroHeadline.trim().slice(0, 160)
        : current.heroHeadline,
    heroCtaLabel:
      input.heroCtaLabel !== undefined
        ? input.heroCtaLabel.trim().slice(0, 50)
        : current.heroCtaLabel,
    heroImageUrl: sanitizeImageUrl(input.heroImageUrl, current.heroImageUrl),
    accentColor: sanitizeAccentColor(input.accentColor, current.accentColor),
    supportEmail:
      input.supportEmail !== undefined
        ? input.supportEmail.trim().slice(0, 120)
        : current.supportEmail,
    footerNote:
      input.footerNote !== undefined ? input.footerNote.trim().slice(0, 180) : current.footerNote,
    featureHighlights: cleanHighlights.length > 0 ? cleanHighlights : current.featureHighlights,
    layoutBlocks: cleanLayoutBlocks,
    updatedAt: new Date().toISOString(),
  };

  db.prepare(
    `UPDATE shop_settings
     SET store_name = ?, tagline = ?, currency = ?, checkout_mode = ?, shop_enabled = ?,
         design_template = ?, announcement_text = ?, hero_eyebrow = ?, hero_headline = ?,
         hero_cta_label = ?, hero_image_url = ?, accent_color = ?, support_email = ?,
         footer_note = ?, feature_highlights_json = ?, layout_blocks_json = ?, updated_at = ?
     WHERE id = 1`
  ).run(
    next.storeName,
    next.tagline,
    next.currency,
    next.checkoutMode,
    next.shopEnabled ? 1 : 0,
    next.designTemplate,
    next.announcementText,
    next.heroEyebrow,
    next.heroHeadline,
    next.heroCtaLabel,
    next.heroImageUrl,
    next.accentColor,
    next.supportEmail,
    next.footerNote,
    JSON.stringify(next.featureHighlights),
    JSON.stringify(next.layoutBlocks),
    next.updatedAt
  );

  return next;
}

export function listShopProducts(onlyActive = false): ShopProduct[] {
  const db = getDb();
  const sql = onlyActive
    ? 'SELECT * FROM shop_products WHERE active = 1 ORDER BY featured DESC, sort_order ASC, created_at ASC'
    : 'SELECT * FROM shop_products ORDER BY featured DESC, sort_order ASC, created_at ASC';
  const rows = db.prepare(sql).all() as Array<Record<string, unknown>>;
  return rows.map(mapProductRow);
}

export function getShopProductById(id: string): ShopProduct | null {
  const db = getDb();
  const row = db.prepare('SELECT * FROM shop_products WHERE id = ?').get(id) as
    | Record<string, unknown>
    | undefined;
  return row ? mapProductRow(row) : null;
}

export interface UpsertProductInput {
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

function makeSlug(name: string): string {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return `${base || 'plan'}-${crypto.randomBytes(3).toString('hex')}`;
}

export function upsertShopProduct(input: UpsertProductInput): ShopProduct {
  const db = getDb();
  const now = new Date().toISOString();
  const existing = input.id ? getShopProductById(input.id) : null;

  const countriesSummary = (input.countriesSummary ?? existing?.countriesSummary ?? input.region)
    .trim()
    .slice(0, 140);
  const speedLabel = (input.speedLabel ?? existing?.speedLabel ?? '5G / LTE').trim().slice(0, 40);
  const badgeText = (input.badgeText ?? existing?.badgeText ?? '').trim().slice(0, 32);

  if (existing) {
    db.prepare(
      `UPDATE shop_products
       SET name = ?, description = ?, region = ?, countries_summary = ?, data_label = ?,
           validity_label = ?, speed_label = ?, badge_text = ?, plan_reference = ?,
           esim_variant = ?, price_cents = ?, currency = ?, active = ?, featured = ?,
           sort_order = ?, updated_at = ?
       WHERE id = ?`
    ).run(
      input.name.trim(),
      input.description.trim(),
      input.region.trim(),
      countriesSummary,
      input.dataLabel.trim(),
      input.validityLabel.trim(),
      speedLabel,
      badgeText,
      input.planReference.trim(),
      input.esimVariant.trim(),
      Math.max(0, Math.round(input.priceCents)),
      input.currency.trim().toUpperCase().slice(0, 3),
      input.active ? 1 : 0,
      input.featured ? 1 : 0,
      input.sortOrder ?? existing.sortOrder,
      now,
      existing.id
    );
    return getShopProductById(existing.id)!;
  }

  const id = `prod-${crypto.randomBytes(6).toString('hex')}`;
  const slug = makeSlug(input.name);
  db.prepare(
    `INSERT INTO shop_products (
      id, slug, name, description, region, countries_summary, data_label, validity_label,
      speed_label, badge_text, plan_reference, esim_variant, price_cents, currency,
      active, featured, sort_order, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    slug,
    input.name.trim(),
    input.description.trim(),
    input.region.trim(),
    countriesSummary,
    input.dataLabel.trim(),
    input.validityLabel.trim(),
    speedLabel,
    badgeText,
    input.planReference.trim(),
    input.esimVariant.trim(),
    Math.max(0, Math.round(input.priceCents)),
    input.currency.trim().toUpperCase().slice(0, 3),
    input.active ? 1 : 0,
    input.featured ? 1 : 0,
    input.sortOrder ?? 20,
    now,
    now
  );
  return getShopProductById(id)!;
}

export function deleteShopProduct(id: string): boolean {
  const db = getDb();
  const result = db.prepare('DELETE FROM shop_products WHERE id = ?').run(id);
  return Number(result.changes) > 0;
}

export function createShopOrder(params: {
  product: ShopProduct;
  customerName: string;
  customerEmail: string;
  amountCents: number;
  paymentProvider: 'sandbox_demo' | 'stripe';
  paymentStatus: ShopOrder['paymentStatus'];
}): ShopOrder {
  const db = getDb();
  const now = new Date().toISOString();
  const id = `ORD-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
  const orderToken = crypto.randomBytes(28).toString('hex');

  db.prepare(
    `INSERT INTO shop_orders (
      id, order_token, product_id, product_name, plan_reference, esim_variant,
      customer_name, customer_email, amount_cents, currency, payment_provider,
      payment_status, fulfillment_status, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?)`
  ).run(
    id,
    orderToken,
    params.product.id,
    params.product.name,
    params.product.planReference,
    params.product.esimVariant,
    params.customerName.trim(),
    params.customerEmail.trim().toLowerCase(),
    Math.max(0, Math.round(params.amountCents)),
    params.product.currency,
    params.paymentProvider,
    params.paymentStatus,
    now,
    now
  );

  return getShopOrderById(id)!;
}

export function getShopOrderById(id: string): ShopOrder | null {
  const db = getDb();
  const row = db.prepare('SELECT * FROM shop_orders WHERE id = ?').get(id) as
    | Record<string, unknown>
    | undefined;
  return row ? mapOrderRow(row) : null;
}

export function getShopOrderByToken(orderToken: string): ShopOrder | null {
  const db = getDb();
  const row = db.prepare('SELECT * FROM shop_orders WHERE order_token = ?').get(orderToken) as
    | Record<string, unknown>
    | undefined;
  return row ? mapOrderRow(row) : null;
}

export function getShopOrderByStripeSession(sessionId: string): ShopOrder | null {
  const db = getDb();
  const row = db.prepare('SELECT * FROM shop_orders WHERE stripe_session_id = ?').get(sessionId) as
    | Record<string, unknown>
    | undefined;
  return row ? mapOrderRow(row) : null;
}

export function updateShopOrder(
  id: string,
  patch: Partial<{
    paymentStatus: ShopOrder['paymentStatus'];
    fulfillmentStatus: ShopOrder['fulfillmentStatus'];
    stripeSessionId: string | null;
    profileReference: string | null;
    esimReference: string | null;
    iccid: string | null;
    packageReference: string | null;
    errorMessage: string | null;
  }>
): ShopOrder | null {
  const db = getDb();
  const current = getShopOrderById(id);
  if (!current) return null;

  const now = new Date().toISOString();
  db.prepare(
    `UPDATE shop_orders
     SET payment_status = ?, fulfillment_status = ?, stripe_session_id = ?,
         profile_reference = ?, esim_reference = ?, iccid = ?,
         package_reference = ?, error_message = ?, updated_at = ?
     WHERE id = ?`
  ).run(
    patch.paymentStatus ?? current.paymentStatus,
    patch.fulfillmentStatus ?? current.fulfillmentStatus,
    patch.stripeSessionId !== undefined ? patch.stripeSessionId : current.stripeSessionId,
    patch.profileReference !== undefined ? patch.profileReference : current.profileReference,
    patch.esimReference !== undefined ? patch.esimReference : current.esimReference,
    patch.iccid !== undefined ? patch.iccid : current.iccid,
    patch.packageReference !== undefined ? patch.packageReference : current.packageReference,
    patch.errorMessage !== undefined ? patch.errorMessage : current.errorMessage,
    now,
    id
  );

  return getShopOrderById(id);
}

export function listShopOrders(limit = 100): ShopOrder[] {
  const db = getDb();
  const safeLimit = Math.min(Math.max(1, limit), 500);
  const rows = db
    .prepare('SELECT * FROM shop_orders ORDER BY created_at DESC LIMIT ?')
    .all(safeLimit) as Array<Record<string, unknown>>;
  return rows.map(mapOrderRow);
}

export function getDbStats(): {
  dbPath: string;
  fileSizeBytes: number;
  productCount: number;
  orderCount: number;
} {
  const db = getDb();
  const dbPath = getSqliteDbPath();
  let fileSizeBytes = 0;
  try {
    fileSizeBytes = fs.statSync(dbPath).size;
  } catch {
    fileSizeBytes = 0;
  }
  const pCount = (db.prepare('SELECT COUNT(*) as cnt FROM shop_products').get() as { cnt: number })
    .cnt;
  const oCount = (db.prepare('SELECT COUNT(*) as cnt FROM shop_orders').get() as { cnt: number })
    .cnt;
  return {
    dbPath,
    fileSizeBytes,
    productCount: pCount,
    orderCount: oCount,
  };
}

// --- Admin Import & Export (JSON + Raw SQLite Binary) ---

export function exportDatabaseJson(): SqliteJsonExportPayload {
  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    settings: getShopSettings(),
    products: listShopProducts(false),
    orders: listShopOrders(500),
  };
}

const ImportSettingsSchema = z.object({
  storeName: z.string().min(1).max(80),
  tagline: z.string().max(300),
  currency: z.string().regex(/^[A-Za-z]{3}$/),
  checkoutMode: z.enum(['sandbox_demo', 'stripe']),
  shopEnabled: z.boolean(),
  designTemplate: z
    .enum([
      'atlas-editorial',
      'obsidian-velocity',
      'swiss-telco',
      'horizon-bento',
      'nordic-minimal',
    ])
    .optional(),
  announcementText: z.string().max(200).optional(),
  heroEyebrow: z.string().max(80).optional(),
  heroHeadline: z.string().max(160).optional(),
  heroCtaLabel: z.string().max(50).optional(),
  heroImageUrl: z.string().max(500).optional(),
  accentColor: z.string().max(20).optional(),
  supportEmail: z.string().max(120).optional(),
  footerNote: z.string().max(180).optional(),
  featureHighlights: z
    .array(z.object({ title: z.string().max(80), detail: z.string().max(220) }))
    .max(4)
    .optional(),
  layoutBlocks: z
    .array(
      z.object({
        id: z.string().min(2).max(64),
        type: z.enum([
          'announcement',
          'hero',
          'trip_finder',
          'quick_pick',
          'catalog',
          'highlights',
          'custom_banner',
        ]),
        visible: z.boolean(),
        label: z.string().max(60),
        title: z.string().max(160).optional(),
        subtitle: z.string().max(320).optional(),
        ctaLabel: z.string().max(60).optional(),
        ctaTarget: z.enum(['catalog', 'trip_finder', 'quick_pick', 'top_up', 'none']).optional(),
      })
    )
    .max(12)
    .optional(),
  updatedAt: z.string().optional(),
});

const ImportProductSchema = z.object({
  id: z.string().min(1).max(80),
  slug: z.string().min(1).max(100),
  name: z.string().min(1).max(120),
  description: z.string().max(500),
  region: z.string().min(1).max(60),
  countriesSummary: z.string().max(140).optional(),
  dataLabel: z.string().min(1).max(40),
  validityLabel: z.string().min(1).max(40),
  speedLabel: z.string().max(40).optional(),
  badgeText: z.string().max(32).optional(),
  planReference: z.string().regex(/^[A-Za-z0-9_-]{2,64}$/),
  esimVariant: z.string().regex(/^[a-z0-9_-]{1,50}$/),
  priceCents: z.number().int().min(0).max(10_000_000),
  currency: z.string().regex(/^[A-Za-z]{3}$/),
  active: z.boolean(),
  featured: z.boolean(),
  sortOrder: z.number().int().min(0).max(10000).default(0),
  createdAt: z.string().optional(),
  updatedAt: z.string().optional(),
});

const ImportOrderSchema = z.object({
  id: z.string().min(1).max(80),
  orderToken: z.string().min(16).max(128),
  productId: z.string().min(1).max(80),
  productName: z.string().min(1).max(120),
  planReference: z.string().min(1).max(64),
  esimVariant: z.string().min(1).max(50),
  customerName: z.string().min(1).max(120),
  customerEmail: z.string().email().max(200),
  amountCents: z.number().int().min(0).max(10_000_000),
  currency: z.string().regex(/^[A-Za-z]{3}$/),
  paymentProvider: z.enum(['sandbox_demo', 'stripe']),
  paymentStatus: z.enum(['demo_free', 'pending', 'paid', 'failed']),
  fulfillmentStatus: z.enum(['pending', 'provisioned', 'failed']),
  stripeSessionId: z.string().max(200).nullable().optional(),
  profileReference: z.string().max(80).nullable().optional(),
  esimReference: z.string().max(80).nullable().optional(),
  iccid: z.string().max(40).nullable().optional(),
  packageReference: z.string().max(80).nullable().optional(),
  errorMessage: z.string().max(500).nullable().optional(),
  createdAt: z.string().optional(),
  updatedAt: z.string().optional(),
});

const ImportPayloadSchema = z.object({
  version: z.literal(1),
  settings: ImportSettingsSchema.optional(),
  products: z.array(ImportProductSchema).max(500).optional(),
  orders: z.array(ImportOrderSchema).max(5000).optional(),
});

export function importDatabaseJson(
  rawPayload: unknown,
  mode: 'merge' | 'replace'
): { importedProducts: number; importedOrders: number; updatedSettings: boolean } {
  const parsed = ImportPayloadSchema.parse(rawPayload);
  const db = getDb();
  const now = new Date().toISOString();

  let importedProducts = 0;
  let importedOrders = 0;
  let updatedSettings = false;

  db.exec('BEGIN IMMEDIATE');
  try {
    if (mode === 'replace') {
      db.exec('DELETE FROM shop_orders; DELETE FROM shop_products;');
    }

    if (parsed.settings) {
      updateShopSettings(parsed.settings);
      updatedSettings = true;
    }

    if (parsed.products) {
      const upsertProd = db.prepare(`
        INSERT INTO shop_products (
          id, slug, name, description, region, countries_summary, data_label,
          validity_label, speed_label, badge_text, plan_reference, esim_variant,
          price_cents, currency, active, featured, sort_order, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          slug = excluded.slug,
          name = excluded.name,
          description = excluded.description,
          region = excluded.region,
          countries_summary = excluded.countries_summary,
          data_label = excluded.data_label,
          validity_label = excluded.validity_label,
          speed_label = excluded.speed_label,
          badge_text = excluded.badge_text,
          plan_reference = excluded.plan_reference,
          esim_variant = excluded.esim_variant,
          price_cents = excluded.price_cents,
          currency = excluded.currency,
          active = excluded.active,
          featured = excluded.featured,
          sort_order = excluded.sort_order,
          updated_at = excluded.updated_at
      `);

      for (const p of parsed.products) {
        upsertProd.run(
          p.id,
          p.slug,
          p.name,
          p.description,
          p.region,
          p.countriesSummary ?? p.region,
          p.dataLabel,
          p.validityLabel,
          p.speedLabel ?? '5G / LTE',
          p.badgeText ?? '',
          p.planReference,
          p.esimVariant,
          p.priceCents,
          p.currency.toUpperCase(),
          p.active ? 1 : 0,
          p.featured ? 1 : 0,
          p.sortOrder,
          p.createdAt || now,
          p.updatedAt || now
        );
        importedProducts += 1;
      }
    }

    if (parsed.orders) {
      const upsertOrder = db.prepare(`
        INSERT INTO shop_orders (
          id, order_token, product_id, product_name, plan_reference, esim_variant,
          customer_name, customer_email, amount_cents, currency, payment_provider,
          payment_status, fulfillment_status, stripe_session_id, profile_reference,
          esim_reference, iccid, package_reference, error_message, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          payment_status = excluded.payment_status,
          fulfillment_status = excluded.fulfillment_status,
          stripe_session_id = excluded.stripe_session_id,
          profile_reference = excluded.profile_reference,
          esim_reference = excluded.esim_reference,
          iccid = excluded.iccid,
          package_reference = excluded.package_reference,
          error_message = excluded.error_message,
          updated_at = excluded.updated_at
      `);

      for (const o of parsed.orders) {
        upsertOrder.run(
          o.id,
          o.orderToken,
          o.productId,
          o.productName,
          o.planReference,
          o.esimVariant,
          o.customerName,
          o.customerEmail.toLowerCase(),
          o.amountCents,
          o.currency.toUpperCase(),
          o.paymentProvider,
          o.paymentStatus,
          o.fulfillmentStatus,
          o.stripeSessionId ?? null,
          o.profileReference ?? null,
          o.esimReference ?? null,
          o.iccid ?? null,
          o.packageReference ?? null,
          o.errorMessage ?? null,
          o.createdAt || now,
          o.updatedAt || now
        );
        importedOrders += 1;
      }
    }

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  return { importedProducts, importedOrders, updatedSettings };
}

export function exportSqliteBinary(): Buffer {
  const db = getDb();
  db.exec('PRAGMA wal_checkpoint(TRUNCATE);');
  const dbPath = getSqliteDbPath();
  return fs.readFileSync(dbPath);
}

export function importSqliteBinary(buffer: Buffer): {
  productCount: number;
  orderCount: number;
} {
  if (!Buffer.isBuffer(buffer) || buffer.length < 100 || buffer.length > MAX_SQLITE_IMPORT_BYTES) {
    throw new Error('Uploaded file must be a valid SQLite database under 10 MB.');
  }
  if (!buffer.subarray(0, SQLITE_HEADER_MAGIC.length).equals(SQLITE_HEADER_MAGIC)) {
    throw new Error('Invalid file format: missing SQLite 3 database header.');
  }

  const dbPath = getSqliteDbPath();
  const tempPath = `${dbPath}.import-${crypto.randomBytes(6).toString('hex')}.tmp`;
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  fs.writeFileSync(tempPath, buffer);

  try {
    const probe = new DatabaseSync(tempPath);
    try {
      const integrity = probe.prepare('PRAGMA quick_check').get() as { quick_check?: string };
      if (integrity?.quick_check !== 'ok') {
        throw new Error('SQLite integrity check failed.');
      }
      const tables = probe
        .prepare("SELECT name FROM sqlite_master WHERE type = 'table'")
        .all() as Array<{ name: string }>;
      const names = new Set(tables.map((t) => t.name));
      if (!names.has('shop_settings') || !names.has('shop_products') || !names.has('shop_orders')) {
        throw new Error(
          'Uploaded SQLite file does not contain the required highfish shop tables (shop_settings, shop_products, shop_orders).'
        );
      }
    } finally {
      probe.close();
    }

    if (dbInstance) {
      dbInstance.close();
      dbInstance = null;
    }
    for (const suffix of ['-wal', '-shm']) {
      const sidecar = `${dbPath}${suffix}`;
      if (fs.existsSync(sidecar)) {
        fs.unlinkSync(sidecar);
      }
    }
    fs.renameSync(tempPath, dbPath);

    const reopened = getDb();
    const productCount = (
      reopened.prepare('SELECT COUNT(*) as cnt FROM shop_products').get() as { cnt: number }
    ).cnt;
    const orderCount = (
      reopened.prepare('SELECT COUNT(*) as cnt FROM shop_orders').get() as { cnt: number }
    ).cnt;

    return { productCount, orderCount };
  } catch (err) {
    if (fs.existsSync(tempPath)) {
      try {
        fs.unlinkSync(tempPath);
      } catch {
        // Ignore cleanup failure
      }
    }
    throw err;
  }
}
