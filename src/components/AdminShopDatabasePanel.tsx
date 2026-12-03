import { useCallback, useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  Check,
  Copy,
  CreditCard,
  Database,
  Download,
  ExternalLink,
  Globe,
  Layout,
  Loader2,
  Plus,
  RefreshCw,
  ShoppingBag,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  ApiClientError,
  deleteAdminShopProduct,
  downloadAdminDbExport,
  fetchAdminShopOverview,
  importAdminDbJson,
  importAdminDbSqliteBinary,
  saveAdminShopProduct,
  saveAdminShopSettings,
  seedAdminDemoCatalog,
  syncAdminShopOrder,
  testAdminStripeConnection,
} from '../lib/api';
import {
  CONTINENT_LIST,
  HERO_IMAGE_PRESETS,
  SHOP_ACCENT_PRESETS,
  SHOP_DESIGNS,
} from '../lib/shopDesigns';
import {
  DEFAULT_SHOP_LAYOUT_BLOCKS,
  SANDBOX_PLAN_REFERENCE,
  SANDBOX_VARIANT,
  type AdminShopOverviewResponse,
  type PackagePlan,
  type ShopCheckoutMode,
  type ShopDesignId,
  type ShopFeatureHighlight,
  type ShopProduct,
  type ShopSectionBlock,
  type StripeConnectionTestResult,
} from '../types/firsty';
import { ShopPageBuilder } from './ShopPageBuilder';

interface AdminShopDatabasePanelProps {
  adminToken: string;
  catalogPackages?: PackagePlan[];
  onNavigate: (path: string) => void;
}

type StudioTab = 'designer' | 'tariffs' | 'orders' | 'database';

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function AdminShopDatabasePanel({
  adminToken,
  catalogPackages = [],
  onNavigate,
}: AdminShopDatabasePanelProps) {
  const [studioTab, setStudioTab] = useState<StudioTab>('designer');
  const [overview, setOverview] = useState<AdminShopOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Storefront Visual Designer & Settings state
  const [storeName, setStoreName] = useState('');
  const [tagline, setTagline] = useState('');
  const [currency, setCurrency] = useState('USD');
  const [checkoutMode, setCheckoutMode] = useState<ShopCheckoutMode>('sandbox_demo');
  const [shopEnabled, setShopEnabled] = useState(true);
  const [designTemplate, setDesignTemplate] = useState<ShopDesignId>('atlas-editorial');
  const [announcementText, setAnnouncementText] = useState('');
  const [heroEyebrow, setHeroEyebrow] = useState('');
  const [heroHeadline, setHeroHeadline] = useState('');
  const [heroCtaLabel, setHeroCtaLabel] = useState('');
  const [heroImageUrl, setHeroImageUrl] = useState('');
  const [accentColor, setAccentColor] = useState('');
  const [supportEmail, setSupportEmail] = useState('');
  const [footerNote, setFooterNote] = useState('');
  const [highlights, setHighlights] = useState<ShopFeatureHighlight[]>([]);
  const [layoutBlocks, setLayoutBlocks] = useState<ShopSectionBlock[]>(() =>
    DEFAULT_SHOP_LAYOUT_BLOCKS.map((b) => ({ ...b }))
  );
  const [savingSettings, setSavingSettings] = useState(false);

  // Product / Tariff Editor state
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [prodName, setProdName] = useState('');
  const [prodRegion, setProdRegion] = useState<string>('Europe');
  const [prodCountries, setProdCountries] = useState('');
  const [prodDataLabel, setProdDataLabel] = useState('10 GB');
  const [prodValidityLabel, setProdValidityLabel] = useState('30 Days');
  const [prodSpeedLabel, setProdSpeedLabel] = useState('5G / LTE');
  const [prodBadgeText, setProdBadgeText] = useState('');
  const [prodPlanRef, setProdPlanRef] = useState(SANDBOX_PLAN_REFERENCE);
  const [prodVariant, setProdVariant] = useState(SANDBOX_VARIANT);
  const [prodPriceDollars, setProdPriceDollars] = useState('19.00');
  const [prodDescription, setProdDescription] = useState('');
  const [prodActive, setProdActive] = useState(true);
  const [prodFeatured, setProdFeatured] = useState(false);
  const [savingProduct, setSavingProduct] = useState(false);
  const [seedingDemo, setSeedingDemo] = useState(false);
  const [deletingProductId, setDeletingProductId] = useState<string | null>(null);
  const [tariffFilterRegion, setTariffFilterRegion] = useState<string>('All');

  // SQLite Import/Export state
  const [importMode, setImportMode] = useState<'merge' | 'replace'>('merge');
  const [dbBusy, setDbBusy] = useState<
    'export-json' | 'export-sqlite' | 'import-json' | 'import-sqlite' | null
  >(null);
  const [copiedWebhook, setCopiedWebhook] = useState(false);
  const [testingStripe, setTestingStripe] = useState(false);
  const [stripeTestResult, setStripeTestResult] = useState<StripeConnectionTestResult | null>(null);
  const [syncingOrderId, setSyncingOrderId] = useState<string | null>(null);
  const jsonInputRef = useRef<HTMLInputElement | null>(null);
  const sqliteInputRef = useRef<HTMLInputElement | null>(null);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    try {
      const data = await fetchAdminShopOverview(adminToken);
      setOverview(data);
      setStoreName(data.settings.storeName);
      setTagline(data.settings.tagline);
      setCurrency(data.settings.currency);
      setCheckoutMode(data.settings.checkoutMode);
      setShopEnabled(data.settings.shopEnabled);
      setDesignTemplate(data.settings.designTemplate);
      setAnnouncementText(data.settings.announcementText);
      setHeroEyebrow(data.settings.heroEyebrow);
      setHeroHeadline(data.settings.heroHeadline);
      setHeroCtaLabel(data.settings.heroCtaLabel);
      setHeroImageUrl(data.settings.heroImageUrl);
      setAccentColor(data.settings.accentColor);
      setSupportEmail(data.settings.supportEmail);
      setFooterNote(data.settings.footerNote);
      setHighlights(data.settings.featureHighlights);
      setLayoutBlocks(
        data.settings.layoutBlocks?.length
          ? data.settings.layoutBlocks
          : DEFAULT_SHOP_LAYOUT_BLOCKS.map((b) => ({ ...b }))
      );
    } catch (err) {
      setNotice({
        type: 'error',
        text: err instanceof ApiClientError ? err.message : 'Failed to load SQLite shop data.',
      });
    } finally {
      setLoading(false);
    }
  }, [adminToken]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const handleSaveSettings = async (e?: FormEvent) => {
    if (e) e.preventDefault();
    setSavingSettings(true);
    setNotice(null);
    try {
      await saveAdminShopSettings(adminToken, {
        storeName,
        tagline,
        currency,
        checkoutMode,
        shopEnabled,
        designTemplate,
        announcementText,
        heroEyebrow,
        heroHeadline,
        heroCtaLabel,
        heroImageUrl,
        accentColor,
        supportEmail,
        footerNote,
        featureHighlights: highlights.filter((h) => h.title.trim() && h.detail.trim()),
        layoutBlocks,
      });
      setNotice({
        type: 'success',
        text: 'Storefront layout & design saved to SQLite. Published live on Port 8112 and /shop.',
      });
      await loadOverview();
    } catch (err) {
      setNotice({
        type: 'error',
        text: err instanceof ApiClientError ? err.message : 'Failed to save storefront settings.',
      });
    } finally {
      setSavingSettings(false);
    }
  };

  const handleSelectDesignCard = (id: ShopDesignId) => {
    setDesignTemplate(id);
    const meta = SHOP_DESIGNS.find((d) => d.id === id);
    if (meta?.defaultHeroImage && (!heroImageUrl || heroImageUrl.startsWith('/src/assets/images/'))) {
      setHeroImageUrl(meta.defaultHeroImage);
    }
  };

  const updateHighlight = (index: number, field: 'title' | 'detail', value: string) => {
    setHighlights((prev) =>
      prev.map((item, idx) => (idx === index ? { ...item, [field]: value } : item))
    );
  };

  const resetProductForm = () => {
    setEditingProductId(null);
    setProdName('');
    setProdRegion('Europe');
    setProdCountries('');
    setProdDataLabel('10 GB');
    setProdValidityLabel('30 Days');
    setProdSpeedLabel('5G / LTE');
    setProdBadgeText('');
    setProdPlanRef(SANDBOX_PLAN_REFERENCE);
    setProdVariant(SANDBOX_VARIANT);
    setProdPriceDollars('19.00');
    setProdDescription('');
    setProdActive(true);
    setProdFeatured(false);
  };

  const startEditProduct = (p: ShopProduct) => {
    setEditingProductId(p.id);
    setProdName(p.name);
    setProdRegion(p.region);
    setProdCountries(p.countriesSummary);
    setProdDataLabel(p.dataLabel);
    setProdValidityLabel(p.validityLabel);
    setProdSpeedLabel(p.speedLabel || '5G / LTE');
    setProdBadgeText(p.badgeText || '');
    setProdPlanRef(p.planReference);
    setProdVariant(p.esimVariant);
    setProdPriceDollars((p.priceCents / 100).toFixed(2));
    setProdDescription(p.description);
    setProdActive(p.active);
    setProdFeatured(p.featured);
  };

  const handlePrefillFromFirstyPlan = (planRef: string) => {
    const found = catalogPackages.find((pkg) => pkg.planReference === planRef);
    if (!found) return;
    setProdName(found.name);
    setProdPlanRef(found.planReference);
    const regionName = found.coverage?.regionName || found.countryCode || 'Global';
    setProdRegion(regionName);
    setProdCountries(
      found.coverage?.countryCodes?.length
        ? `${found.coverage.countryCodes.length} countries (${found.coverage.countryCodes.slice(0, 6).join(', ')})`
        : regionName
    );
    if (found.allowance?.unlimited) {
      setProdDataLabel('Unlimited');
    } else if (found.allowance?.count) {
      setProdDataLabel(`${found.allowance.count} ${found.allowance.unit.toUpperCase()}`);
    } else if (found.capacityMb) {
      setProdDataLabel(
        found.capacityMb >= 1024
          ? `${Math.round(found.capacityMb / 1024)} GB`
          : `${found.capacityMb} MB`
      );
    }
    if (found.validity) {
      setProdValidityLabel(`${found.validity.count} ${found.validity.unit}`);
    }
    setProdVariant(found.planReference === SANDBOX_PLAN_REFERENCE ? SANDBOX_VARIANT : 'travel_ota');
  };

  const handleSaveProduct = async (e: FormEvent) => {
    e.preventDefault();
    setSavingProduct(true);
    setNotice(null);
    const parsedPrice = Number.parseFloat(prodPriceDollars);
    const priceCents =
      Number.isFinite(parsedPrice) && parsedPrice >= 0 ? Math.round(parsedPrice * 100) : 0;

    try {
      await saveAdminShopProduct(adminToken, {
        id: editingProductId || undefined,
        name: prodName.trim(),
        description: prodDescription.trim() || `${prodDataLabel} / ${prodValidityLabel} eSIM plan`,
        region: prodRegion.trim(),
        countriesSummary: prodCountries.trim() || prodRegion.trim(),
        dataLabel: prodDataLabel.trim(),
        validityLabel: prodValidityLabel.trim(),
        speedLabel: prodSpeedLabel.trim() || '5G / LTE',
        badgeText: prodBadgeText.trim(),
        planReference: prodPlanRef.trim(),
        esimVariant: prodVariant.trim(),
        priceCents,
        currency,
        active: prodActive,
        featured: prodFeatured,
      });
      setNotice({
        type: 'success',
        text: editingProductId
          ? 'Tariff updated in SQLite.'
          : 'New tariff added to SQLite storefront catalog.',
      });
      resetProductForm();
      await loadOverview();
    } catch (err) {
      setNotice({
        type: 'error',
        text: err instanceof ApiClientError ? err.message : 'Could not save tariff.',
      });
    } finally {
      setSavingProduct(false);
    }
  };

  const handleSeedFullDemo = async () => {
    setSeedingDemo(true);
    setNotice(null);
    try {
      const res = await seedAdminDemoCatalog(adminToken);
      setNotice({
        type: 'success',
        text: `Loaded full multi-continent demo catalog (${res.totalProducts} tariffs across 7 continents).`,
      });
      await loadOverview();
    } catch (err) {
      setNotice({
        type: 'error',
        text: err instanceof ApiClientError ? err.message : 'Could not seed demo tariffs.',
      });
    } finally {
      setSeedingDemo(false);
    }
  };

  const handleDeleteProduct = async (productId: string) => {
    setDeletingProductId(productId);
    setNotice(null);
    try {
      await deleteAdminShopProduct(adminToken, productId);
      setNotice({ type: 'success', text: 'Tariff removed from SQLite.' });
      if (editingProductId === productId) resetProductForm();
      await loadOverview();
    } catch (err) {
      setNotice({
        type: 'error',
        text: err instanceof ApiClientError ? err.message : 'Could not delete tariff.',
      });
    } finally {
      setDeletingProductId(null);
    }
  };

  const handleExport = async (format: 'json' | 'sqlite') => {
    setDbBusy(format === 'json' ? 'export-json' : 'export-sqlite');
    setNotice(null);
    try {
      const { blob, filename } = await downloadAdminDbExport(adminToken, format);
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      setNotice({ type: 'success', text: `Downloaded ${filename}.` });
    } catch (err) {
      setNotice({
        type: 'error',
        text: err instanceof ApiClientError ? err.message : 'Export failed.',
      });
    } finally {
      setDbBusy(null);
    }
  };

  const handleImportJsonFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setDbBusy('import-json');
    setNotice(null);
    try {
      const rawText = await file.text();
      const parsed = JSON.parse(rawText);
      const result = await importAdminDbJson(adminToken, parsed, importMode);
      setNotice({
        type: 'success',
        text: `Imported JSON (${importMode}): ${result.importedProducts} products, ${result.importedOrders} orders${result.updatedSettings ? ', settings updated' : ''}.`,
      });
      await loadOverview();
    } catch (err) {
      setNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'JSON import failed.',
      });
    } finally {
      setDbBusy(null);
    }
  };

  const handleImportSqliteFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setDbBusy('import-sqlite');
    setNotice(null);
    try {
      const buf = await file.arrayBuffer();
      const result = await importAdminDbSqliteBinary(adminToken, buf);
      setNotice({
        type: 'success',
        text: `Restored SQLite database (${result.productCount} products, ${result.orderCount} orders).`,
      });
      await loadOverview();
    } catch (err) {
      setNotice({
        type: 'error',
        text: err instanceof ApiClientError ? err.message : 'SQLite restore failed.',
      });
    } finally {
      setDbBusy(null);
    }
  };

  const stripeWebhookUrl =
    overview?.stripe.recommendedWebhookUrl || `${window.location.origin}/api/stripe/webhook`;

  const handleCopyWebhookUrl = async () => {
    try {
      await navigator.clipboard.writeText(stripeWebhookUrl);
      setCopiedWebhook(true);
      setTimeout(() => setCopiedWebhook(false), 1800);
    } catch {
      setCopiedWebhook(false);
    }
  };

  const handleTestStripeConnection = async () => {
    setTestingStripe(true);
    setStripeTestResult(null);
    setNotice(null);
    try {
      const result = await testAdminStripeConnection(adminToken);
      setStripeTestResult(result);
      setNotice({ type: 'success', text: result.message });
    } catch (err) {
      setNotice({
        type: 'error',
        text: err instanceof ApiClientError ? err.message : 'Stripe connection check failed.',
      });
    } finally {
      setTestingStripe(false);
    }
  };

  const handleEnableStripeCheckoutNow = async () => {
    setSavingSettings(true);
    setNotice(null);
    try {
      await saveAdminShopSettings(adminToken, { checkoutMode: 'stripe' });
      setCheckoutMode('stripe');
      setNotice({
        type: 'success',
        text: 'Stripe Checkout is now active as the default storefront payment method.',
      });
      await loadOverview();
    } catch (err) {
      setNotice({
        type: 'error',
        text: err instanceof ApiClientError ? err.message : 'Could not switch checkout mode.',
      });
    } finally {
      setSavingSettings(false);
    }
  };

  const handleSyncOrder = async (orderId: string) => {
    setSyncingOrderId(orderId);
    setNotice(null);
    try {
      const updated = await syncAdminShopOrder(adminToken, orderId);
      setNotice({
        type: 'success',
        text: `Order ${updated.id} synced — payment: ${updated.paymentStatus}, fulfillment: ${updated.fulfillmentStatus}.`,
      });
      await loadOverview();
    } catch (err) {
      setNotice({
        type: 'error',
        text: err instanceof ApiClientError ? err.message : 'Could not sync order with Stripe.',
      });
    } finally {
      setSyncingOrderId(null);
    }
  };

  const visibleTariffs = (overview?.products || []).filter((p) =>
    tariffFilterRegion === 'All' ? true : p.region === tariffFilterRegion
  );

  const selectedDesignMeta =
    SHOP_DESIGNS.find((d) => d.id === designTemplate) || SHOP_DESIGNS[0];

  const STUDIO_TABS: Array<{ id: StudioTab; label: string; icon: typeof Layout }> = [
    { id: 'designer', label: 'Storefront Designer', icon: Layout },
    { id: 'tariffs', label: `Tariffs (${overview?.products.length ?? 0})`, icon: Globe },
    { id: 'orders', label: `Orders & Stripe (${overview?.orders.length ?? 0})`, icon: CreditCard },
    { id: 'database', label: 'SQLite Import / Export', icon: Database },
  ];

  return (
    <section className="bg-surface border border-line rounded-xl lg:rounded-md overflow-hidden">
      {/* Studio Top Bar */}
      <div className="px-5 py-4 border-b border-line flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <ShoppingBag className="w-5 h-5 text-accent shrink-0 mt-0.5" />
          <div>
            <h2 className="text-base font-semibold text-ink">
              Storefront Builder, Demo Tariffs &amp; SQLite
            </h2>
            <p className="mt-0.5 text-xs text-ink-muted">
              Switch between 5 marketing designs, edit all shop copy live, manage multi-continent tariffs, and back up SQLite.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void loadOverview()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] lg:min-h-[34px] text-xs font-medium text-ink-secondary bg-surface border border-line rounded-lg lg:rounded-md hover:bg-surface-muted disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Sync</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('/shop')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] lg:min-h-[34px] text-xs font-semibold text-accent-fg bg-accent hover:bg-accent-hover rounded-lg lg:rounded-md whitespace-nowrap"
          >
            <span>Open Live Shop</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Sub-Tabs */}
      <div className="px-5 border-b border-line flex items-center gap-1 overflow-x-auto bg-canvas/50">
        {STUDIO_TABS.map((tab) => {
          const Icon = tab.icon;
          const active = studioTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStudioTab(tab.id)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-3 min-h-[44px] text-xs font-semibold border-b-2 transition-colors whitespace-nowrap shrink-0 -mb-px ${
                active
                  ? 'border-accent text-accent'
                  : 'border-transparent text-ink-secondary hover:text-ink'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      <div className="p-5 lg:p-6 space-y-5">
        {notice && (
          <div
            className={`rounded-xl lg:rounded-md border px-4 py-3 text-xs ${
              notice.type === 'success'
                ? 'bg-success-bg border-success-border text-success'
                : 'bg-danger-bg border-danger-border text-danger'
            }`}
          >
            {notice.text}
          </div>
        )}

        {/* ================= TAB 1: VISUAL STOREFRONT DESIGNER ================= */}
        {studioTab === 'designer' && (
          <form onSubmit={handleSaveSettings} className="space-y-6">
            {/* Live Public Port 8112 Info Strip */}
            <div className="border border-line rounded-xl lg:rounded-md px-4 py-3 bg-canvas flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="space-y-0.5">
                <p className="font-semibold text-ink">
                  Dedicated Live Customer Storefront · Port <code className="font-mono text-accent">8112</code>
                </p>
                <p className="text-ink-muted">
                  End-customers access the published storefront directly at <code className="font-mono">http://&lt;host&gt;:8112/</code> with zero admin routes exposed. All changes saved below go live immediately.
                </p>
              </div>
              <button
                type="submit"
                disabled={savingSettings}
                className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[38px] text-xs font-semibold text-accent-fg bg-accent hover:bg-accent-hover disabled:opacity-50 rounded-md whitespace-nowrap shrink-0"
              >
                {savingSettings && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Save &amp; Publish Live</span>
              </button>
            </div>

            {/* 0. Visual Drag-and-Drop Page Builder */}
            <ShopPageBuilder
              blocks={layoutBlocks}
              onChangeBlocks={setLayoutBlocks}
              announcementText={announcementText}
              onChangeAnnouncementText={setAnnouncementText}
              heroEyebrow={heroEyebrow}
              onChangeHeroEyebrow={setHeroEyebrow}
              heroHeadline={heroHeadline}
              onChangeHeroHeadline={setHeroHeadline}
              tagline={tagline}
              onChangeTagline={setTagline}
              heroCtaLabel={heroCtaLabel}
              onChangeHeroCtaLabel={setHeroCtaLabel}
              highlights={highlights}
              onChangeHighlight={updateHighlight}
            />

            {/* 1. Choose One of 5 Top Marketing Designs */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-ink">
                    1. Marketing Storefront Design (5 Templates)
                  </h3>
                  <p className="text-xs text-ink-muted">
                    Click any template to switch layout architecture, hero style, and catalog presentation.
                  </p>
                </div>
                <span className="text-xs font-mono text-accent font-medium">
                  Active: {selectedDesignMeta.name}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                {SHOP_DESIGNS.map((design) => {
                  const selected = designTemplate === design.id;
                  return (
                    <button
                      key={design.id}
                      type="button"
                      onClick={() => handleSelectDesignCard(design.id)}
                      className={`text-left p-3.5 rounded-xl lg:rounded-md border transition-colors flex flex-col justify-between gap-3 ${
                        selected
                          ? 'border-accent bg-accent-soft'
                          : 'border-line bg-canvas hover:bg-surface-muted'
                      }`}
                    >
                      {/* Mini Wireframe Preview */}
                      <div
                        className="w-full h-16 rounded border border-black/10 p-2 flex flex-col justify-between overflow-hidden"
                        style={{ backgroundColor: design.previewPalette.bg }}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span
                            className="h-1.5 w-8 rounded-sm"
                            style={{ backgroundColor: design.previewPalette.ink }}
                          />
                          <span
                            className="h-2 w-4 rounded-sm"
                            style={{ backgroundColor: design.previewPalette.accent }}
                          />
                        </div>
                        <div className="grid grid-cols-3 gap-1">
                          <span
                            className="h-6 rounded-sm border border-black/10"
                            style={{ backgroundColor: design.previewPalette.card }}
                          />
                          <span
                            className="h-6 rounded-sm border border-black/10"
                            style={{ backgroundColor: design.previewPalette.card }}
                          />
                          <span
                            className="h-6 rounded-sm border border-black/10"
                            style={{ backgroundColor: design.previewPalette.card }}
                          />
                        </div>
                      </div>

                      <div>
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-xs font-semibold text-ink">{design.name}</span>
                          {selected && <Check className="w-3.5 h-3.5 text-accent shrink-0" />}
                        </div>
                        <p className="text-[10px] font-medium text-accent mt-0.5">
                          {design.category}
                        </p>
                        <p className="mt-1 text-[11px] text-ink-muted leading-snug line-clamp-3">
                          {design.description}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 2. Live Mini Preview Card */}
            <div className="border border-line rounded-xl lg:rounded-md overflow-hidden bg-canvas">
              <div className="px-4 py-2.5 border-b border-line flex items-center justify-between text-[11px] text-ink-muted">
                <span>Live Hero Preview · {selectedDesignMeta.name}</span>
                <span className="font-mono">/shop</span>
              </div>
              <div
                className={`p-5 grid grid-cols-1 md:grid-cols-12 gap-5 items-center ${
                  designTemplate === 'obsidian-velocity' ? 'bg-zinc-950 text-white' : 'bg-surface text-ink'
                }`}
              >
                <div className="md:col-span-7 space-y-2">
                  <p
                    className="text-[10px] font-semibold uppercase tracking-widest"
                    style={{ color: accentColor || undefined }}
                  >
                    {heroEyebrow || 'Instant Global eSIM Connectivity'}
                  </p>
                  <p className="text-lg font-bold leading-snug">
                    {heroHeadline || 'Land connected in 160+ countries without roaming shock.'}
                  </p>
                  <p
                    className={`text-xs line-clamp-2 ${
                      designTemplate === 'obsidian-velocity' ? 'text-zinc-300' : 'text-ink-secondary'
                    }`}
                  >
                    {tagline}
                  </p>
                  <span
                    className="inline-flex items-center px-3 py-1.5 rounded text-[11px] font-semibold bg-accent text-accent-fg"
                    style={accentColor ? { backgroundColor: accentColor, color: '#ffffff' } : undefined}
                  >
                    {heroCtaLabel || 'Browse Travel Plans'}
                  </span>
                </div>
                {heroImageUrl && designTemplate !== 'swiss-telco' && (
                  <div className="md:col-span-5 aspect-[16/9] rounded overflow-hidden border border-line">
                    <img
                      src={heroImageUrl}
                      alt="Hero preview"
                      className="w-full h-full object-cover"
                    />
                  </div>
                )}
              </div>
            </div>

            {/* 3. Hero Copy & Brand Identity */}
            <div className="space-y-4 border-t border-line pt-5">
              <h3 className="text-sm font-semibold text-ink">2. Storefront Copy &amp; Branding</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-ink-secondary mb-1.5">
                    Store Name
                  </label>
                  <input
                    type="text"
                    required
                    value={storeName}
                    onChange={(e) => setStoreName(e.target.value)}
                    className="w-full min-h-[42px] rounded-lg lg:rounded-md border border-line bg-canvas px-3 py-2 text-xs text-ink"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-ink-secondary mb-1.5">
                    Hero Eyebrow Label
                  </label>
                  <input
                    type="text"
                    value={heroEyebrow}
                    onChange={(e) => setHeroEyebrow(e.target.value)}
                    placeholder="Instant Global eSIM Connectivity"
                    className="w-full min-h-[42px] rounded-lg lg:rounded-md border border-line bg-canvas px-3 py-2 text-xs text-ink"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-ink-secondary mb-1.5">
                    Hero Headline
                  </label>
                  <input
                    type="text"
                    value={heroHeadline}
                    onChange={(e) => setHeroHeadline(e.target.value)}
                    placeholder="Land connected in 160+ countries without roaming shock."
                    className="w-full min-h-[42px] rounded-lg lg:rounded-md border border-line bg-canvas px-3 py-2 text-xs text-ink"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-ink-secondary mb-1.5">
                    Hero Subheadline / Tagline
                  </label>
                  <textarea
                    rows={2}
                    value={tagline}
                    onChange={(e) => setTagline(e.target.value)}
                    className="w-full rounded-lg lg:rounded-md border border-line bg-canvas px-3 py-2 text-xs text-ink"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-ink-secondary mb-1.5">
                    Primary CTA Button Text
                  </label>
                  <input
                    type="text"
                    value={heroCtaLabel}
                    onChange={(e) => setHeroCtaLabel(e.target.value)}
                    placeholder="Browse Travel Plans"
                    className="w-full min-h-[42px] rounded-lg lg:rounded-md border border-line bg-canvas px-3 py-2 text-xs text-ink"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-ink-secondary mb-1.5">
                    Top Announcement Bar (leave blank to hide)
                  </label>
                  <input
                    type="text"
                    value={announcementText}
                    onChange={(e) => setAnnouncementText(e.target.value)}
                    placeholder="No-Payment Sandbox Demo active..."
                    className="w-full min-h-[42px] rounded-lg lg:rounded-md border border-line bg-canvas px-3 py-2 text-xs text-ink"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-ink-secondary mb-1.5">
                    Support Email (Footer)
                  </label>
                  <input
                    type="email"
                    value={supportEmail}
                    onChange={(e) => setSupportEmail(e.target.value)}
                    placeholder="support@highfish.ai"
                    className="w-full min-h-[42px] rounded-lg lg:rounded-md border border-line bg-canvas px-3 py-2 text-xs text-ink"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-ink-secondary mb-1.5">
                    Footer Legal / Brand Note
                  </label>
                  <input
                    type="text"
                    value={footerNote}
                    onChange={(e) => setFooterNote(e.target.value)}
                    className="w-full min-h-[42px] rounded-lg lg:rounded-md border border-line bg-canvas px-3 py-2 text-xs text-ink"
                  />
                </div>
              </div>
            </div>

            {/* 4. Hero Photo & Brand Accent Picker */}
            <div className="space-y-4 border-t border-line pt-5">
              <h3 className="text-sm font-semibold text-ink">3. Hero Visual &amp; Brand Accent</h3>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {HERO_IMAGE_PRESETS.map((preset) => {
                  const active = heroImageUrl === preset.url;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => setHeroImageUrl(preset.url)}
                      className={`text-left rounded-lg border overflow-hidden transition-colors ${
                        active ? 'border-accent ring-2 ring-accent/25' : 'border-line'
                      }`}
                    >
                      <div className="aspect-[16/9] bg-surface-muted overflow-hidden">
                        <img
                          src={preset.url}
                          alt={preset.label}
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <div className="p-2.5 bg-canvas">
                        <p className="text-xs font-semibold text-ink">{preset.label}</p>
                        <p className="text-[11px] text-ink-muted truncate">{preset.description}</p>
                      </div>
                    </button>
                  );
                })}
              </div>

              <div>
                <label className="block text-xs font-medium text-ink-secondary mb-1.5">
                  Or Custom HTTPS Hero Image URL
                </label>
                <input
                  type="text"
                  value={heroImageUrl}
                  onChange={(e) => setHeroImageUrl(e.target.value)}
                  placeholder="https://... or /src/assets/images/..."
                  className="w-full min-h-[40px] rounded-lg lg:rounded-md border border-line bg-canvas px-3 py-2 text-xs font-mono text-ink"
                />
              </div>

              <div className="space-y-2">
                <p className="text-xs font-medium text-ink-secondary">Storefront Accent Color</p>
                <div className="flex flex-wrap items-center gap-2">
                  {SHOP_ACCENT_PRESETS.map((preset) => {
                    const active = accentColor === preset.value;
                    return (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() => setAccentColor(preset.value)}
                        className={`inline-flex items-center gap-2 px-3 py-2 min-h-[38px] text-xs rounded-lg lg:rounded-md border ${
                          active
                            ? 'border-accent bg-accent-soft text-ink font-semibold'
                            : 'border-line bg-canvas text-ink-secondary hover:bg-surface-muted'
                        }`}
                      >
                        {preset.value && (
                          <span
                            className="w-3.5 h-3.5 rounded-sm border border-black/15"
                            style={{ backgroundColor: preset.value }}
                          />
                        )}
                        <span>{preset.label}</span>
                      </button>
                    );
                  })}
                  <label className="inline-flex items-center gap-2 px-3 py-1.5 min-h-[38px] text-xs rounded-lg lg:rounded-md border border-line bg-canvas text-ink-secondary cursor-pointer">
                    <span>Custom</span>
                    <input
                      type="color"
                      value={accentColor || '#1d4ed8'}
                      onChange={(e) => setAccentColor(e.target.value)}
                      className="w-5 h-5 cursor-pointer bg-transparent border-0"
                    />
                  </label>
                </div>
              </div>
            </div>

            {/* 5. Editable 3 Value Highlights */}
            <div className="space-y-3 border-t border-line pt-5">
              <h3 className="text-sm font-semibold text-ink">
                4. Value Proposition Highlights (01 – 03)
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {[0, 1, 2].map((idx) => {
                  const item = highlights[idx] || { title: '', detail: '' };
                  return (
                    <div
                      key={idx}
                      className="border border-line rounded-lg lg:rounded-md p-3.5 bg-canvas space-y-2"
                    >
                      <p className="font-mono text-[11px] font-semibold text-accent">0{idx + 1}.</p>
                      <input
                        type="text"
                        value={item.title}
                        onChange={(e) => updateHighlight(idx, 'title', e.target.value)}
                        placeholder={`Highlight ${idx + 1} title`}
                        className="w-full px-2.5 py-1.5 text-xs bg-surface border border-line rounded text-ink"
                      />
                      <textarea
                        rows={2}
                        value={item.detail}
                        onChange={(e) => updateHighlight(idx, 'detail', e.target.value)}
                        placeholder="Short concrete explanation"
                        className="w-full px-2.5 py-1.5 text-xs bg-surface border border-line rounded text-ink"
                      />
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
              <label className="inline-flex items-center gap-2 text-xs text-ink cursor-pointer">
                <input
                  type="checkbox"
                  checked={shopEnabled}
                  onChange={(e) => setShopEnabled(e.target.checked)}
                  className="h-4 w-4 rounded border-line text-accent"
                />
                <span>Public storefront enabled at /shop</span>
              </label>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onNavigate(`/shop?design=${designTemplate}`)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2.5 min-h-[42px] text-xs font-medium text-ink bg-canvas border border-line rounded-lg lg:rounded-md hover:bg-surface-muted"
                >
                  <span>Preview Template</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </button>
                <button
                  type="submit"
                  disabled={savingSettings}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 min-h-[42px] text-xs font-semibold bg-accent hover:bg-accent-hover text-accent-fg rounded-lg lg:rounded-md disabled:opacity-50"
                >
                  {savingSettings && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Save Storefront Design</span>
                </button>
              </div>
            </div>
          </form>
        )}

        {/* ================= TAB 2: TARIFFS & MULTI-CONTINENT DEMO CATALOG ================= */}
        {studioTab === 'tariffs' && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border border-line rounded-lg lg:rounded-md p-4 bg-canvas">
              <div className="space-y-0.5">
                <h3 className="text-xs font-semibold text-ink">
                  Multi-Continent Demo Catalog Generator
                </h3>
                <p className="text-xs text-ink-muted">
                  Populate 15 ready-made tariffs across 7 continents (Global, Europe, North America, Asia-Pacific, Latin America, Middle East &amp; Africa, Oceania) with 3 GB to Unlimited tiers.
                </p>
              </div>
              <button
                type="button"
                disabled={seedingDemo}
                onClick={() => void handleSeedFullDemo()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] text-xs font-semibold bg-accent hover:bg-accent-hover text-accent-fg rounded-lg lg:rounded-md disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                {seedingDemo ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5" />
                )}
                <span>Load Full 15-Tariff Demo Catalog</span>
              </button>
            </div>

            {/* Add / Edit Tariff Form */}
            <form
              onSubmit={handleSaveProduct}
              className="border border-line rounded-lg lg:rounded-md p-4 bg-canvas space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-xs font-semibold text-ink">
                  {editingProductId ? 'Edit Tariff' : 'Add Custom Tariff'}
                </h3>
                {catalogPackages.length > 0 && (
                  <select
                    aria-label="Prefill from live Firsty catalog"
                    defaultValue=""
                    onChange={(e) => {
                      if (e.target.value) handlePrefillFromFirstyPlan(e.target.value);
                    }}
                    className="px-2.5 py-1.5 text-[11px] bg-surface border border-line rounded text-ink max-w-xs"
                  >
                    <option value="">Quick-fill from Firsty API catalog...</option>
                    {catalogPackages.slice(0, 40).map((pkg) => (
                      <option key={pkg.planReference} value={pkg.planReference}>
                        {pkg.planReference} — {pkg.name}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input
                  type="text"
                  required
                  value={prodName}
                  onChange={(e) => setProdName(e.target.value)}
                  placeholder="Tariff Name (e.g. Japan 5G 10 GB)"
                  className="px-3 py-2 min-h-[40px] text-xs bg-surface border border-line rounded-md text-ink"
                />
                <select
                  value={prodRegion}
                  onChange={(e) => setProdRegion(e.target.value)}
                  className="px-3 py-2 min-h-[40px] text-xs bg-surface border border-line rounded-md text-ink"
                >
                  {CONTINENT_LIST.map((continent) => (
                    <option key={continent} value={continent}>
                      {continent}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={prodCountries}
                  onChange={(e) => setProdCountries(e.target.value)}
                  placeholder="Countries (e.g. 38 EU + UK + Switzerland)"
                  className="px-3 py-2 min-h-[40px] text-xs bg-surface border border-line rounded-md text-ink"
                />

                <input
                  type="text"
                  required
                  value={prodDataLabel}
                  onChange={(e) => setProdDataLabel(e.target.value)}
                  placeholder="Data (e.g. 10 GB or Unlimited)"
                  className="px-3 py-2 min-h-[40px] text-xs bg-surface border border-line rounded-md text-ink"
                />
                <input
                  type="text"
                  required
                  value={prodValidityLabel}
                  onChange={(e) => setProdValidityLabel(e.target.value)}
                  placeholder="Validity (e.g. 15 Days, 30 Days)"
                  className="px-3 py-2 min-h-[40px] text-xs bg-surface border border-line rounded-md text-ink"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={prodSpeedLabel}
                    onChange={(e) => setProdSpeedLabel(e.target.value)}
                    placeholder="5G / LTE"
                    className="px-3 py-2 min-h-[40px] text-xs bg-surface border border-line rounded-md text-ink"
                  />
                  <input
                    type="text"
                    value={prodBadgeText}
                    onChange={(e) => setProdBadgeText(e.target.value)}
                    placeholder="Tag (optional)"
                    className="px-3 py-2 min-h-[40px] text-xs bg-surface border border-line rounded-md text-ink"
                  />
                </div>

                <input
                  type="text"
                  required
                  value={prodPlanRef}
                  onChange={(e) => setProdPlanRef(e.target.value)}
                  placeholder="Firsty planReference (SG050GB030DGLN)"
                  className="px-3 py-2 min-h-[40px] text-xs font-mono bg-surface border border-line rounded-md text-ink"
                />
                <select
                  value={prodVariant}
                  onChange={(e) => setProdVariant(e.target.value)}
                  className="px-3 py-2 min-h-[40px] text-xs font-mono bg-surface border border-line rounded-md text-ink"
                >
                  <option value="sandbox">sandbox (free test)</option>
                  <option value="travel_ota">travel_ota (paid real eSIM)</option>
                </select>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={prodPriceDollars}
                  onChange={(e) => setProdPriceDollars(e.target.value)}
                  placeholder="Stripe price (e.g. 19.00)"
                  className="px-3 py-2 min-h-[40px] text-xs font-mono bg-surface border border-line rounded-md text-ink"
                />

                <input
                  type="text"
                  value={prodDescription}
                  onChange={(e) => setProdDescription(e.target.value)}
                  placeholder="Customer-facing description"
                  className="sm:col-span-3 px-3 py-2 min-h-[40px] text-xs bg-surface border border-line rounded-md text-ink"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <div className="flex flex-wrap items-center gap-4">
                  <label className="inline-flex items-center gap-2 text-xs text-ink cursor-pointer">
                    <input
                      type="checkbox"
                      checked={prodActive}
                      onChange={(e) => setProdActive(e.target.checked)}
                      className="h-4 w-4 rounded border-line text-accent"
                    />
                    <span>Visible in shop</span>
                  </label>
                  <label className="inline-flex items-center gap-2 text-xs text-ink cursor-pointer">
                    <input
                      type="checkbox"
                      checked={prodFeatured}
                      onChange={(e) => setProdFeatured(e.target.checked)}
                      className="h-4 w-4 rounded border-line text-accent"
                    />
                    <span>Featured (Bento highlight)</span>
                  </label>
                </div>

                <div className="flex items-center gap-2">
                  {editingProductId && (
                    <button
                      type="button"
                      onClick={resetProductForm}
                      className="px-3 py-2 text-xs text-ink-secondary bg-surface border border-line rounded-md hover:bg-surface-muted"
                    >
                      Cancel Edit
                    </button>
                  )}
                  <button
                    type="submit"
                    disabled={savingProduct}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] text-xs font-semibold bg-accent hover:bg-accent-hover text-accent-fg rounded-md disabled:opacity-50"
                  >
                    {savingProduct ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Plus className="w-3.5 h-3.5" />
                    )}
                    <span>{editingProductId ? 'Update Tariff' : 'Save Tariff'}</span>
                  </button>
                </div>
              </div>
            </form>

            {/* Region Filter + Stored Tariffs List */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              {['All', ...CONTINENT_LIST].map((region) => (
                <button
                  key={region}
                  type="button"
                  onClick={() => setTariffFilterRegion(region)}
                  className={`px-3 py-1.5 text-xs rounded-md whitespace-nowrap shrink-0 ${
                    tariffFilterRegion === region
                      ? 'bg-accent text-accent-fg font-semibold'
                      : 'bg-canvas border border-line text-ink-secondary hover:text-ink'
                  }`}
                >
                  {region}
                </button>
              ))}
            </div>

            {visibleTariffs.length > 0 && (
              <div className="divide-y divide-line-subtle border border-line rounded-lg lg:rounded-md overflow-hidden">
                {visibleTariffs.map((p) => (
                  <div
                    key={p.id}
                    className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-surface text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-ink">
                        {p.name}{' '}
                        <span className="font-normal text-ink-muted">
                          · {p.region} · {p.dataLabel} / {p.validityLabel}
                        </span>
                        {p.featured && (
                          <span className="ml-2 text-[11px] font-medium text-accent">Featured</span>
                        )}
                      </p>
                      <p className="mt-0.5 text-[11px] text-ink-secondary truncate">
                        {p.countriesSummary || p.description}
                      </p>
                      <p className="mt-0.5 font-mono text-[11px] text-ink-muted">
                        {p.planReference} · {p.esimVariant} · {(p.priceCents / 100).toFixed(2)}{' '}
                        {p.currency} · {p.active ? 'Active' : 'Hidden'}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => startEditProduct(p)}
                        className="px-3 py-1.5 min-h-[36px] text-xs text-ink-secondary bg-canvas border border-line rounded hover:bg-surface-muted"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        disabled={deletingProductId === p.id}
                        onClick={() => void handleDeleteProduct(p.id)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 min-h-[36px] text-xs text-danger bg-danger-bg border border-danger-border rounded hover:opacity-90 disabled:opacity-50"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Delete</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ================= TAB 3: ORDERS & STRIPE ================= */}
        {studioTab === 'orders' && (
          <div className="space-y-5">
            <div className="border border-line rounded-lg lg:rounded-md p-4 sm:p-5 bg-canvas space-y-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <span className="font-semibold text-sm text-ink inline-flex items-center gap-1.5">
                    <CreditCard className="w-4 h-4 text-accent" />
                    <span>Stripe Checkout Configuration</span>
                  </span>
                  <p className="text-ink-muted">
                    Hosted Stripe Checkout (Cards, Apple Pay, Google Pay &amp; Promo Codes) with automatic Firsty eSIM provisioning.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={testingStripe || !overview?.stripe.secretKeyConfigured}
                    onClick={() => void handleTestStripeConnection()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] text-xs font-medium text-ink bg-surface border border-line rounded-md hover:bg-surface-muted disabled:opacity-50"
                  >
                    {testingStripe ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <RefreshCw className="w-3.5 h-3.5" />
                    )}
                    <span>Test Stripe Connection</span>
                  </button>
                  {overview?.stripe.secretKeyConfigured && checkoutMode !== 'stripe' && (
                    <button
                      type="button"
                      disabled={savingSettings}
                      onClick={() => void handleEnableStripeCheckoutNow()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] text-xs font-semibold text-accent-fg bg-accent hover:bg-accent-hover rounded-md disabled:opacity-50"
                    >
                      <span>Enable Stripe Checkout</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Key Status Summary Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="border border-line rounded-md p-3 bg-surface space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] font-semibold text-ink">
                      STRIPE_SECRET_KEY
                    </span>
                    <span
                      className={
                        overview?.stripe.mode === 'live' || overview?.stripe.mode === 'test'
                          ? 'text-success font-semibold'
                          : overview?.stripe.mode === 'invalid_publishable'
                            ? 'text-danger font-semibold'
                            : 'text-warning font-medium'
                      }
                    >
                      {overview?.stripe.mode === 'live'
                        ? 'Configured (Live Mode)'
                        : overview?.stripe.mode === 'test'
                          ? 'Configured (Test Mode)'
                          : overview?.stripe.mode === 'invalid_publishable'
                            ? 'Invalid (Publishable Key)'
                            : 'Not set'}
                    </span>
                  </div>
                  <p className="text-[11px] text-ink-muted">
                    {overview?.stripe.mode === 'invalid_publishable'
                      ? 'Replace pk_... with your secret key (sk_test_... or sk_live_...) in Secrets / Docker env.'
                      : overview?.stripe.keyHint
                        ? `Active key: ${overview.stripe.keyHint} (server-side only)`
                        : 'Add STRIPE_SECRET_KEY in AI Studio Settings → Secrets or Docker/Portainer environment variables.'}
                  </p>
                </div>

                <div className="border border-line rounded-md p-3 bg-surface space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] font-semibold text-ink">
                      STRIPE_WEBHOOK_SECRET
                    </span>
                    <span
                      className={
                        overview?.stripe.webhookSecretConfigured
                          ? 'text-success font-semibold'
                          : 'text-ink-muted font-medium'
                      }
                    >
                      {overview?.stripe.webhookSecretConfigured ? 'Configured' : 'Optional (Recommended)'}
                    </span>
                  </div>
                  <p className="text-[11px] text-ink-muted">
                    {overview?.stripe.webhookSecretConfigured
                      ? 'Webhook signatures are verified on POST /api/stripe/webhook.'
                      : 'Receipt return verifies payment directly with Stripe; add whsec_... for instant background fulfillment.'}
                  </p>
                </div>
              </div>

              {stripeTestResult && (
                <div className="bg-success-bg border border-success-border rounded-md px-3.5 py-2.5 text-xs text-success space-y-0.5">
                  <p className="font-semibold">
                    Stripe API Connected · {stripeTestResult.mode === 'live' ? 'Live Mode' : 'Test Mode'} ({stripeTestResult.keyHint})
                  </p>
                  <p className="opacity-90">
                    {stripeTestResult.message}
                    {stripeTestResult.availableCurrencies.length > 0
                      ? ` Account currencies: ${stripeTestResult.availableCurrencies.join(', ')}.`
                      : ''}
                  </p>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                <div>
                  <label className="block text-[11px] font-medium text-ink-muted mb-1">
                    Default Checkout Mode
                  </label>
                  <select
                    value={checkoutMode}
                    onChange={(e) =>
                      setCheckoutMode(e.target.value === 'stripe' ? 'stripe' : 'sandbox_demo')
                    }
                    className="w-full min-h-[38px] rounded-md border border-line bg-surface px-3 py-1.5 text-xs text-ink"
                  >
                    <option value="sandbox_demo">No-Payment Sandbox Demo</option>
                    <option value="stripe">Stripe Checkout</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-ink-muted mb-1">
                    Store Currency
                  </label>
                  <input
                    type="text"
                    maxLength={3}
                    value={currency}
                    onChange={(e) => setCurrency(e.target.value.toUpperCase())}
                    className="w-full min-h-[38px] rounded-md border border-line bg-surface px-3 py-1.5 text-xs font-mono text-ink"
                  />
                </div>
                <div className="flex items-end">
                  <button
                    type="button"
                    disabled={savingSettings}
                    onClick={() => void handleSaveSettings()}
                    className="w-full min-h-[38px] px-3.5 py-1.5 text-xs font-semibold bg-accent hover:bg-accent-hover text-accent-fg rounded-md disabled:opacity-50"
                  >
                    {savingSettings ? 'Saving...' : 'Save Payment Mode'}
                  </button>
                </div>
              </div>

              <div className="space-y-1.5 pt-1">
                <p className="text-[11px] font-medium text-ink-secondary">
                  Stripe Webhook Endpoint (listen for <code className="font-mono">checkout.session.completed</code>,{' '}
                  <code className="font-mono">checkout.session.async_payment_succeeded</code>,{' '}
                  <code className="font-mono">checkout.session.async_payment_failed</code>,{' '}
                  <code className="font-mono">checkout.session.expired</code>)
                </p>
                <div className="flex items-center gap-2">
                  <code className="flex-1 min-w-0 truncate font-mono text-[11px] bg-code-bg text-code-ink rounded px-2.5 py-1.5">
                    POST {stripeWebhookUrl}
                  </code>
                  <button
                    type="button"
                    onClick={() => void handleCopyWebhookUrl()}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium text-ink-secondary bg-surface border border-line rounded hover:bg-surface-muted shrink-0"
                  >
                    {copiedWebhook ? (
                      <Check className="w-3 h-3 text-success" />
                    ) : (
                      <Copy className="w-3 h-3" />
                    )}
                    <span>{copiedWebhook ? 'Copied' : 'Copy Webhook URL'}</span>
                  </button>
                </div>
              </div>
            </div>

            <div className="space-y-3">
              <h3 className="text-sm font-semibold text-ink">
                Customer Orders Stored in SQLite ({overview?.orders.length ?? 0})
              </h3>
              {!overview || overview.orders.length === 0 ? (
                <p className="text-xs text-ink-muted">
                  No storefront orders recorded yet. Open <code className="font-mono">/shop</code> or Port <code className="font-mono">8112</code> to place an order.
                </p>
              ) : (
                <div className="divide-y divide-line-subtle border border-line rounded-lg lg:rounded-md overflow-hidden">
                  {overview.orders.slice(0, 30).map((order) => {
                    const needsSync =
                      (order.paymentProvider === 'stripe' && order.paymentStatus === 'pending') ||
                      (order.paymentStatus === 'paid' && order.fulfillmentStatus !== 'provisioned');
                    return (
                      <div
                        key={order.id}
                        className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-surface text-xs"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <p className="font-semibold text-ink">
                            {order.id}{' '}
                            <span className="font-normal text-ink-secondary">
                              — {order.productName} ({order.customerName})
                            </span>
                          </p>
                          <p className="font-mono text-[11px] text-ink-muted">
                            {order.customerEmail} · {order.paymentProvider} ({order.paymentStatus}) ·{' '}
                            {order.fulfillmentStatus}
                            {order.iccid ? ` · ICCID ${order.iccid}` : ''}
                          </p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          {needsSync && (
                            <button
                              type="button"
                              disabled={syncingOrderId === order.id}
                              onClick={() => void handleSyncOrder(order.id)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[36px] text-xs font-medium text-ink bg-canvas border border-line rounded hover:bg-surface-muted disabled:opacity-50 whitespace-nowrap"
                            >
                              {syncingOrderId === order.id ? (
                                <Loader2 className="w-3 h-3 animate-spin" />
                              ) : (
                                <RefreshCw className="w-3 h-3" />
                              )}
                              <span>Sync &amp; Fulfill</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onNavigate(`/shop/order/${order.orderToken}`)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 min-h-[36px] text-xs font-medium text-accent bg-accent-soft rounded hover:opacity-90 whitespace-nowrap"
                          >
                            <span>Receipt</span>
                            <ExternalLink className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ================= TAB 4: SQLITE IMPORT & EXPORT ================= */}
        {studioTab === 'database' && (
          <div className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="border border-line rounded-lg lg:rounded-md p-3.5 bg-canvas">
                <p className="text-[11px] font-medium text-ink-muted">SQLite Storage File</p>
                <p className="mt-1 text-xs font-mono text-ink truncate">
                  {overview?.dbStats.dbPath || 'data/highfish.sqlite'}
                </p>
                <p className="mt-0.5 text-[11px] text-ink-muted tabular-nums">
                  Size: {overview ? formatBytes(overview.dbStats.fileSizeBytes) : '—'}
                </p>
              </div>
              <div className="border border-line rounded-lg lg:rounded-md p-3.5 bg-canvas">
                <p className="text-[11px] font-medium text-ink-muted">Stored Tariffs</p>
                <p className="mt-1 text-sm font-semibold text-ink tabular-nums">
                  {overview?.dbStats.productCount ?? '—'}
                </p>
                <p className="mt-0.5 text-[11px] text-ink-muted">Table: shop_products</p>
              </div>
              <div className="border border-line rounded-lg lg:rounded-md p-3.5 bg-canvas">
                <p className="text-[11px] font-medium text-ink-muted">Stored Orders</p>
                <p className="mt-1 text-sm font-semibold text-ink tabular-nums">
                  {overview?.dbStats.orderCount ?? '—'}
                </p>
                <p className="mt-0.5 text-[11px] text-ink-muted">Table: shop_orders</p>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="border border-line rounded-lg lg:rounded-md p-4 bg-canvas space-y-3">
                <h3 className="text-xs font-semibold text-ink">Export Database Backup</h3>
                <p className="text-xs text-ink-muted">
                  Download storefront design, settings, tariffs, and orders as portable JSON or a raw SQLite 3 database file.
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={dbBusy !== null}
                    onClick={() => void handleExport('json')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[44px] lg:min-h-[36px] text-xs font-semibold bg-accent hover:bg-accent-hover text-accent-fg rounded-lg lg:rounded-md disabled:opacity-50"
                  >
                    {dbBusy === 'export-json' ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Download className="w-3.5 h-3.5" />
                    )}
                    <span>Export JSON</span>
                  </button>
                  <button
                    type="button"
                    disabled={dbBusy !== null}
                    onClick={() => void handleExport('sqlite')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[44px] lg:min-h-[36px] text-xs font-medium text-ink bg-surface border border-line hover:bg-surface-muted rounded-lg lg:rounded-md disabled:opacity-50"
                  >
                    {dbBusy === 'export-sqlite' ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Download className="w-3.5 h-3.5" />
                    )}
                    <span>Export .sqlite File</span>
                  </button>
                </div>
              </div>

              <div className="border border-line rounded-lg lg:rounded-md p-4 bg-canvas space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-xs font-semibold text-ink">Import / Restore Backup</h3>
                  <select
                    aria-label="JSON import mode"
                    value={importMode}
                    onChange={(e) =>
                      setImportMode(e.target.value === 'replace' ? 'replace' : 'merge')
                    }
                    className="px-2.5 py-1 text-[11px] font-medium bg-surface border border-line rounded text-ink"
                  >
                    <option value="merge">JSON Mode: Merge (upsert)</option>
                    <option value="replace">JSON Mode: Replace all</option>
                  </select>
                </div>
                <p className="text-xs text-ink-muted">
                  JSON imports validate every field atomically; raw <code className="font-mono">.sqlite</code> uploads run integrity and schema checks before swapping.
                </p>
                <input
                  ref={jsonInputRef}
                  type="file"
                  accept=".json,application/json"
                  onChange={(e) => void handleImportJsonFile(e)}
                  className="hidden"
                />
                <input
                  ref={sqliteInputRef}
                  type="file"
                  accept=".sqlite,.db,application/octet-stream"
                  onChange={(e) => void handleImportSqliteFile(e)}
                  className="hidden"
                />
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={dbBusy !== null}
                    onClick={() => jsonInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[44px] lg:min-h-[36px] text-xs font-medium text-ink bg-surface border border-line hover:bg-surface-muted rounded-lg lg:rounded-md disabled:opacity-50"
                  >
                    {dbBusy === 'import-json' ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Upload className="w-3.5 h-3.5" />
                    )}
                    <span>Import JSON</span>
                  </button>
                  <button
                    type="button"
                    disabled={dbBusy !== null}
                    onClick={() => sqliteInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[44px] lg:min-h-[36px] text-xs font-medium text-warning bg-warning-bg border border-warning-border hover:opacity-90 rounded-lg lg:rounded-md disabled:opacity-50"
                  >
                    {dbBusy === 'import-sqlite' ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Upload className="w-3.5 h-3.5" />
                    )}
                    <span>Restore .sqlite</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
