import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type FormEvent } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  CreditCard,
  ExternalLink,
  Globe,
  Loader2,
  Lock,
  MapPin,
  Palette,
  RefreshCw,
  Search,
  ShoppingBag,
  Sparkles,
  Wifi,
  X,
} from 'lucide-react';
import {
  ApiClientError,
  fetchPublicShopCatalog,
  submitSandboxDemoCheckout,
  submitStripeCheckout,
} from '../lib/api';
import { SHOP_DESIGNS } from '../lib/shopDesigns';
import { matchTravelPlan } from '../lib/travelMatcher';
import { THEMES, type ThemeId } from '../lib/themes';
import {
  DEFAULT_SHOP_LAYOUT_BLOCKS,
  SANDBOX_VARIANT,
  TOP_UP_URL,
  type PublicShopCatalogResponse,
  type ShopDesignId,
  type ShopProduct,
  type ShopSectionBlock,
} from '../types/firsty';
import { ShopQuickPick } from './ShopQuickPick';

interface ShopStorefrontViewProps {
  activeTheme: ThemeId;
  storefrontOnly?: boolean;
  onOpenThemePicker: () => void;
  onNavigate: (path: string) => void;
}

type DataSizeTier = 'all' | 'light' | 'medium' | 'heavy';
type SortMode = 'featured' | 'price-asc' | 'data-desc';

function formatPrice(cents: number, currency: string): string {
  try {
    return new Intl.NumberFormat(undefined, {
      style: 'currency',
      currency: currency.toUpperCase(),
    }).format(cents / 100);
  } catch {
    return `${(cents / 100).toFixed(2)} ${currency.toUpperCase()}`;
  }
}

function parseDataGb(dataLabel: string): number {
  const lower = dataLabel.toLowerCase();
  if (lower.includes('unlimited')) return 9999;
  const num = Number.parseFloat(lower.replace(/[^0-9.]/g, ''));
  if (!Number.isFinite(num)) return 0;
  if (lower.includes('mb')) return num / 1024;
  return num;
}

function matchesSizeTier(dataLabel: string, tier: DataSizeTier): boolean {
  if (tier === 'all') return true;
  const gb = parseDataGb(dataLabel);
  if (tier === 'light') return gb > 0 && gb <= 5;
  if (tier === 'medium') return gb > 5 && gb <= 25;
  return gb > 25;
}

export function ShopStorefrontView({
  activeTheme,
  storefrontOnly = false,
  onOpenThemePicker,
  onNavigate,
}: ShopStorefrontViewProps) {
  const [catalog, setCatalog] = useState<PublicShopCatalogResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Interactive catalog filters
  const [selectedRegion, setSelectedRegion] = useState<string>('All');
  const [sizeTier, setSizeTier] = useState<DataSizeTier>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortMode, setSortMode] = useState<SortMode>('featured');

  // "Where do you travel, where do you stay?" concrete plan finder
  const [travelInput, setTravelInput] = useState('');
  const [travelSubmitted, setTravelSubmitted] = useState(false);

  // Optional live design override in preview/demo mode (disabled on live customer Port 8112)
  const [previewDesignOverride, setPreviewDesignOverride] = useState<ShopDesignId | null>(() => {
    if (storefrontOnly) return null;
    try {
      const param = new URLSearchParams(window.location.search).get('design') as ShopDesignId | null;
      return param && SHOP_DESIGNS.some((d) => d.id === param) ? param : null;
    } catch {
      return null;
    }
  });

  // Checkout state
  const [selectedProduct, setSelectedProduct] = useState<ShopProduct | null>(null);
  const [checkoutMethod, setCheckoutMethod] = useState<'sandbox_demo' | 'stripe'>('sandbox_demo');
  const [customerName, setCustomerName] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);

  const catalogSectionRef = useRef<HTMLElement | null>(null);
  const tripFinderSectionRef = useRef<HTMLElement | null>(null);
  const quickPickSectionRef = useRef<HTMLDivElement | null>(null);
  const recommendationRef = useRef<HTMLDivElement | null>(null);

  const cancelledStripe = useMemo(() => {
    try {
      return new URLSearchParams(window.location.search).get('cancelled') === '1';
    } catch {
      return false;
    }
  }, []);

  const currentTheme = THEMES.find((t) => t.id === activeTheme) || THEMES[0];

  const loadCatalog = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchPublicShopCatalog();
      setCatalog(data);
    } catch (err) {
      setError(
        err instanceof ApiClientError ? err.message : 'Unable to load storefront plans right now.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadCatalog();
  }, [loadCatalog]);

  const settings = catalog?.settings;
  const activeDesign: ShopDesignId =
    (!storefrontOnly && previewDesignOverride) || settings?.designTemplate || 'atlas-editorial';
  const designMeta = SHOP_DESIGNS.find((d) => d.id === activeDesign) || SHOP_DESIGNS[0];
  const heroImg = settings?.heroImageUrl || designMeta.defaultHeroImage;
  const layoutBlocks: ShopSectionBlock[] =
    settings?.layoutBlocks && settings.layoutBlocks.length > 0
      ? settings.layoutBlocks
      : DEFAULT_SHOP_LAYOUT_BLOCKS;

  const customAccentStyle: CSSProperties | undefined = settings?.accentColor
    ? ({
        '--theme-accent': settings.accentColor,
        '--theme-accent-hover': settings.accentColor,
      } as CSSProperties)
    : undefined;

  const regionsWithCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const p of catalog?.products || []) {
      counts.set(p.region, (counts.get(p.region) || 0) + 1);
    }
    return [
      { region: 'All', count: (catalog?.products || []).length },
      ...Array.from(counts.entries()).map(([region, count]) => ({ region, count })),
    ];
  }, [catalog]);

  const filteredProducts = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    const list = (catalog?.products || []).filter((p) => {
      if (selectedRegion !== 'All' && p.region !== selectedRegion) return false;
      if (!matchesSizeTier(p.dataLabel, sizeTier)) return false;
      if (query) {
        const haystack = `${p.name} ${p.region} ${p.countriesSummary} ${p.dataLabel} ${p.validityLabel} ${p.description}`.toLowerCase();
        if (!haystack.includes(query)) return false;
      }
      return true;
    });

    const sorted = [...list];
    if (sortMode === 'price-asc') {
      sorted.sort((a, b) => a.priceCents - b.priceCents);
    } else if (sortMode === 'data-desc') {
      sorted.sort((a, b) => parseDataGb(b.dataLabel) - parseDataGb(a.dataLabel));
    }
    return sorted;
  }, [catalog, selectedRegion, sizeTier, searchQuery, sortMode]);

  const travelRecommendation = useMemo(
    () => matchTravelPlan(travelInput, catalog?.products || []),
    [travelInput, catalog]
  );

  const recommendedProductId = travelRecommendation?.bestMatch.id ?? null;

  const openCheckout = (product: ShopProduct) => {
    setSelectedProduct(product);
    setCheckoutError(null);
    const isSandboxProduct = product.esimVariant === SANDBOX_VARIANT;
    if (!isSandboxProduct) {
      setCheckoutMethod('stripe');
    } else if (catalog?.settings.checkoutMode === 'stripe' && catalog.stripeReady) {
      setCheckoutMethod('stripe');
    } else {
      setCheckoutMethod('sandbox_demo');
    }
  };

  const scrollToCatalog = () => {
    catalogSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const scrollToTripFinder = () => {
    tripFinderSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const scrollToQuickPick = () => {
    quickPickSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleTravelSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!travelInput.trim()) return;
    setTravelSubmitted(true);
    if (travelRecommendation) {
      setSelectedRegion(travelRecommendation.bestMatch.region);
      setSizeTier('all');
      setSearchQuery('');
      requestAnimationFrame(() => {
        recommendationRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      });
    }
  };

  const applyQuickTripExample = (example: string) => {
    setTravelInput(example);
    setTravelSubmitted(true);
    const rec = matchTravelPlan(example, catalog?.products || []);
    if (rec) {
      setSelectedRegion(rec.bestMatch.region);
      setSizeTier('all');
      setSearchQuery('');
    }
  };

  const pushToPlanInCatalog = (product: ShopProduct) => {
    setSelectedRegion(product.region);
    setSizeTier('all');
    setSearchQuery('');
    requestAnimationFrame(() => {
      const cardEl = document.getElementById(`shop-plan-${product.id}`);
      if (cardEl) {
        cardEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
      } else {
        scrollToCatalog();
      }
    });
  };

  const handleCheckoutSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedProduct) return;
    setCheckoutError(null);
    setSubmitting(true);

    try {
      if (checkoutMethod === 'stripe') {
        const res = await submitStripeCheckout({
          productId: selectedProduct.id,
          customerName: customerName.trim(),
          customerEmail: customerEmail.trim(),
        });
        window.location.assign(res.checkoutUrl);
        return;
      }

      const res = await submitSandboxDemoCheckout({
        productId: selectedProduct.id,
        customerName: customerName.trim(),
        customerEmail: customerEmail.trim(),
      });
      setSelectedProduct(null);
      onNavigate(res.receiptPath);
    } catch (err) {
      setCheckoutError(
        err instanceof ApiClientError
          ? err.message
          : 'Could not complete checkout. Please try again.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const isObsidian = activeDesign === 'obsidian-velocity';
  const highlights = settings?.featureHighlights || [];

  const renderProductCard = (product: ShopProduct, spanFeatured = false) => {
    const isSandbox = product.esimVariant === SANDBOX_VARIANT;
    const isRecommended = recommendedProductId === product.id;
    const showFreeDemoPrice =
      isSandbox && (catalog?.settings.checkoutMode === 'sandbox_demo' || !catalog?.stripeReady);

    const cardSurface = isRecommended
      ? isObsidian
        ? 'bg-zinc-900 border-accent ring-1 ring-accent text-zinc-100'
        : 'bg-surface border-accent ring-1 ring-accent text-ink'
      : isObsidian
        ? 'bg-zinc-900 border-zinc-800 text-zinc-100'
        : 'bg-surface border-line text-ink';
    const mutedText = isObsidian ? 'text-zinc-400' : 'text-ink-muted';
    const secondaryText = isObsidian ? 'text-zinc-300' : 'text-ink-secondary';
    const subtleBorder = isObsidian ? 'border-zinc-800' : 'border-line-subtle';

    return (
      <article
        id={`shop-plan-${product.id}`}
        key={product.id}
        className={`border rounded-2xl lg:rounded-md p-6 flex flex-col justify-between gap-6 transition-transform duration-150 hover:-translate-y-0.5 ${cardSurface} ${
          spanFeatured && product.featured ? 'lg:col-span-2' : ''
        }`}
      >
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <span className={`inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider ${mutedText}`}>
              <Globe className="w-3.5 h-3.5 text-accent shrink-0" />
              <span>{product.region}</span>
            </span>
            {isRecommended ? (
              <span className="text-[11px] font-semibold text-accent whitespace-nowrap">
                Best Match for Your Trip
              </span>
            ) : product.badgeText ? (
              <span className="text-[11px] font-semibold text-accent whitespace-nowrap">
                {product.badgeText}
              </span>
            ) : (
              <span className={`text-[11px] font-mono ${mutedText}`}>
                {product.speedLabel || '5G / LTE'}
              </span>
            )}
          </div>

          <div>
            <h3 className="text-base font-semibold">{product.name}</h3>
            {product.countriesSummary && (
              <p className={`mt-1 text-xs font-medium ${secondaryText}`}>
                {product.countriesSummary}
              </p>
            )}
            <p className={`mt-1.5 text-xs leading-relaxed line-clamp-2 ${mutedText}`}>
              {product.description}
            </p>
          </div>

          <div className={`grid grid-cols-3 gap-2 border-t border-b ${subtleBorder} py-3 text-xs`}>
            <div>
              <p className={`text-[10px] uppercase tracking-wider ${mutedText}`}>Data</p>
              <p className="mt-0.5 font-semibold tabular-nums">{product.dataLabel}</p>
            </div>
            <div>
              <p className={`text-[10px] uppercase tracking-wider ${mutedText}`}>Validity</p>
              <p className="mt-0.5 font-semibold tabular-nums">{product.validityLabel}</p>
            </div>
            <div>
              <p className={`text-[10px] uppercase tracking-wider ${mutedText}`}>Network</p>
              <p className="mt-0.5 font-semibold truncate">{product.speedLabel || '5G / LTE'}</p>
            </div>
          </div>
        </div>

        <div className="space-y-3.5">
          <div className="flex items-baseline justify-between gap-2">
            <div>
              <p className="text-xl font-bold tabular-nums">
                {showFreeDemoPrice
                  ? 'Free Demo'
                  : formatPrice(product.priceCents, product.currency)}
              </p>
              <p className={`text-[11px] font-mono ${mutedText}`}>
                {isSandbox ? 'Sandbox eSIM' : product.esimVariant}
                {showFreeDemoPrice && product.priceCents > 0
                  ? ` · Stripe ${formatPrice(product.priceCents, product.currency)}`
                  : ''}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => openCheckout(product)}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 min-h-[44px] text-xs font-semibold bg-accent hover:bg-accent-hover text-accent-fg rounded-xl lg:rounded-md transition-colors"
          >
            <span>{showFreeDemoPrice ? 'Try Free Sandbox eSIM' : 'Order eSIM'}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </article>
    );
  };

  const firstBlockIsAnnouncement =
    layoutBlocks[0]?.type === 'announcement' && layoutBlocks[0]?.visible;

  const renderAnnouncementBar = (key?: string) => {
    if (!settings?.announcementText && settings?.checkoutMode !== 'sandbox_demo') return null;
    return (
      <div
        key={key}
        className={`border-b px-4 sm:px-6 lg:px-8 py-2 text-xs ${
          isObsidian
            ? 'bg-zinc-900 border-zinc-800 text-zinc-300'
            : 'bg-surface-muted border-line text-ink-secondary'
        }`}
      >
        <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-2">
          <p className="truncate">
            {settings?.announcementText ||
              'No-Payment Sandbox Demo active — sandbox eSIMs cannot be installed on phones.'}
          </p>
          <a
            href={TOP_UP_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 font-medium text-accent hover:underline whitespace-nowrap shrink-0"
          >
            <span>Unlock real eSIMs</span>
            <ExternalLink className="w-3 h-3" />
          </a>
        </div>
      </div>
    );
  };

  const renderHeroSection = (key: string) => (
    <div key={key}>
      {/* === DESIGN 1: ATLAS EDITORIAL HERO === */}
      {activeDesign === 'atlas-editorial' && (
        <section className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 pb-8 lg:py-14">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
            <div className="lg:col-span-6 space-y-5">
              <p className="text-xs font-semibold uppercase tracking-widest text-accent">
                {settings?.heroEyebrow || 'Instant Global eSIM Connectivity'}
              </p>
              <h1 className="text-3xl sm:text-5xl font-bold tracking-tight text-ink leading-[1.08]">
                {settings?.heroHeadline ||
                  'Land connected in 160+ countries without roaming shock.'}
              </h1>
              <p className="text-sm sm:text-base text-ink-secondary leading-relaxed max-w-xl">
                {settings?.tagline}
              </p>
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={scrollToCatalog}
                  className="inline-flex items-center gap-2 px-5 py-3 min-h-[46px] text-xs font-semibold bg-accent hover:bg-accent-hover text-accent-fg rounded-xl lg:rounded-md transition-colors"
                >
                  <span>{settings?.heroCtaLabel || 'Browse Travel Plans'}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
                <span className="text-xs text-ink-muted font-mono">
                  {catalog?.products.length || 0} tariffs · {Math.max(0, regionsWithCounts.length - 1)} regions
                </span>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="aspect-[16/10] w-full overflow-hidden rounded-2xl lg:rounded-md border border-line bg-surface-muted">
                {heroImg && (
                  <img
                    src={heroImg}
                    alt={settings?.storeName || 'Travel eSIM destination'}
                    className="w-full h-full object-cover"
                  />
                )}
              </div>
            </div>
          </div>
        </section>
      )}

      {/* === DESIGN 2: OBSIDIAN VELOCITY HERO === */}
      {activeDesign === 'obsidian-velocity' && (
        <section className="relative overflow-hidden border-b border-zinc-800">
          <div className="relative max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-14 lg:py-20">
            {heroImg && (
              <div className="absolute inset-0 -z-0 overflow-hidden opacity-35">
                <img
                  src={heroImg}
                  alt=""
                  aria-hidden="true"
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-r from-zinc-950 via-zinc-950/85 to-zinc-950/35" />
              </div>
            )}

            <div className="relative z-10 max-w-2xl space-y-5">
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent">
                {settings?.heroEyebrow || 'Instant Global eSIM Connectivity'}
              </p>
              <h1 className="text-3xl sm:text-5xl font-bold tracking-tight text-white leading-[1.06]">
                {settings?.heroHeadline ||
                  'Land connected in 160+ countries without roaming shock.'}
              </h1>
              <p className="text-sm sm:text-base text-zinc-300 leading-relaxed">
                {settings?.tagline}
              </p>
              <div className="pt-2">
                <button
                  type="button"
                  onClick={scrollToCatalog}
                  className="inline-flex items-center gap-2 px-6 py-3.5 min-h-[48px] text-xs font-semibold bg-accent hover:bg-accent-hover text-accent-fg rounded-lg transition-colors"
                >
                  <span>{settings?.heroCtaLabel || 'Browse Travel Plans'}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="relative z-10 mt-10 pt-6 border-t border-zinc-800 grid grid-cols-2 sm:grid-cols-4 gap-4">
              <div>
                <p className="text-xl font-bold text-white tabular-nums">160+</p>
                <p className="text-[11px] text-zinc-400">Supported Countries</p>
              </div>
              <div>
                <p className="text-xl font-bold text-white tabular-nums">
                  {Math.max(1, regionsWithCounts.length - 1)}
                </p>
                <p className="text-[11px] text-zinc-400">Global Regions</p>
              </div>
              <div>
                <p className="text-xl font-bold text-white tabular-nums">5G / LTE</p>
                <p className="text-[11px] text-zinc-400">Tier-1 Carrier Speed</p>
              </div>
              <div>
                <p className="text-xl font-bold text-white tabular-nums">&lt; 30s</p>
                <p className="text-[11px] text-zinc-400">QR Provisioning</p>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* === DESIGN 3: SWISS PRECISION HERO === */}
      {activeDesign === 'swiss-telco' && (
        <section className="border-b border-line bg-surface">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10 lg:py-14 grid grid-cols-1 lg:grid-cols-12 gap-8 items-end">
            <div className="lg:col-span-8 space-y-3">
              <p className="text-xs font-mono uppercase tracking-widest text-accent">
                {settings?.heroEyebrow || 'Instant Global eSIM Connectivity'}
              </p>
              <h1 className="text-3xl sm:text-5xl font-bold tracking-tight text-ink leading-[1.06]">
                {settings?.heroHeadline ||
                  'Land connected in 160+ countries without roaming shock.'}
              </h1>
              <p className="text-sm text-ink-secondary max-w-2xl leading-relaxed">
                {settings?.tagline}
              </p>
            </div>
            <div className="lg:col-span-4 border-t lg:border-t-0 lg:border-l border-line pt-4 lg:pt-0 lg:pl-6 space-y-2 text-xs font-mono">
              <div className="flex justify-between">
                <span className="text-ink-muted">Active Tariffs</span>
                <span className="font-semibold text-ink tabular-nums">
                  {catalog?.products.length ?? 0}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-ink-muted">Continents</span>
                <span className="font-semibold text-ink tabular-nums">
                  {Math.max(0, regionsWithCounts.length - 1)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-ink-muted">Checkout</span>
                <span className="font-semibold text-accent">
                  {settings?.checkoutMode === 'stripe' && catalog?.stripeReady
                    ? 'Stripe Live'
                    : 'Free Sandbox Demo'}
                </span>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* === DESIGN 4: HORIZON BENTO HERO === */}
      {activeDesign === 'horizon-bento' && (
        <section className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 pb-6 space-y-5">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-7 relative overflow-hidden rounded-2xl lg:rounded-md border border-line min-h-[280px] sm:min-h-[360px] bg-surface-muted flex items-end p-6 sm:p-8">
              {heroImg && (
                <>
                  <img
                    src={heroImg}
                    alt={settings?.storeName || 'Travel lounge'}
                    className="absolute inset-0 w-full h-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/30 to-transparent" />
                </>
              )}
              <div className="relative z-10 max-w-xl space-y-2 text-white">
                <p className="text-[11px] font-semibold uppercase tracking-widest text-white/80">
                  {settings?.heroEyebrow || 'Instant Global eSIM Connectivity'}
                </p>
                <h1 className="text-2xl sm:text-4xl font-bold tracking-tight leading-tight">
                  {settings?.heroHeadline ||
                    'Land connected in 160+ countries without roaming shock.'}
                </h1>
              </div>
            </div>

            <div className="lg:col-span-5 bg-surface border border-line rounded-2xl lg:rounded-md p-6 flex flex-col justify-between gap-5">
              <div className="space-y-3">
                <h2 className="text-sm font-semibold text-ink">Find your destination fast</h2>
                <p className="text-xs text-ink-secondary leading-relaxed">{settings?.tagline}</p>
                <div className="relative">
                  <Search className="w-4 h-4 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search Japan, Europe, USA, Dubai, 50 GB..."
                    className="w-full min-h-[44px] pl-9 pr-3 py-2 text-xs bg-canvas border border-line rounded-xl lg:rounded-md text-ink placeholder:text-ink-muted focus:border-accent focus:outline-none"
                  />
                </div>
              </div>

              <button
                type="button"
                onClick={scrollToCatalog}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 min-h-[44px] text-xs font-semibold bg-accent hover:bg-accent-hover text-accent-fg rounded-xl lg:rounded-md"
              >
                <span>{settings?.heroCtaLabel || 'Browse Travel Plans'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Interactive Continent Jump Bento */}
          {regionsWithCounts.length > 2 && (
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
              {regionsWithCounts
                .filter((r) => r.region !== 'All')
                .map((r) => {
                  const active = selectedRegion === r.region;
                  return (
                    <button
                      key={r.region}
                      type="button"
                      onClick={() => {
                        setSelectedRegion(active ? 'All' : r.region);
                        scrollToCatalog();
                      }}
                      className={`text-left p-3.5 rounded-xl lg:rounded-md border transition-colors ${
                        active
                          ? 'border-accent bg-accent-soft text-ink'
                          : 'border-line bg-surface hover:bg-surface-muted text-ink-secondary'
                      }`}
                    >
                      <p className="text-xs font-semibold text-ink truncate">{r.region}</p>
                      <p className="mt-1 text-[11px] font-mono text-ink-muted tabular-nums">
                        {r.count} {r.count === 1 ? 'tariff' : 'tariffs'}
                      </p>
                    </button>
                  );
                })}
            </div>
          )}
        </section>
      )}

      {/* === DESIGN 5: NORDIC MINIMAL HERO === */}
      {activeDesign === 'nordic-minimal' && (
        <section className="max-w-4xl mx-auto px-4 sm:px-6 pt-14 pb-10 text-center space-y-5">
          <p className="text-xs font-medium uppercase tracking-[0.2em] text-accent">
            {settings?.heroEyebrow || 'Instant Global eSIM Connectivity'}
          </p>
          <h1 className="text-3xl sm:text-5xl font-semibold tracking-tight text-ink leading-[1.12]">
            {settings?.heroHeadline ||
              'Land connected in 160+ countries without roaming shock.'}
          </h1>
          <p className="text-sm sm:text-base text-ink-secondary max-w-2xl mx-auto leading-relaxed">
            {settings?.tagline}
          </p>
          <div className="max-w-md mx-auto pt-2 relative">
            <Search className="w-4 h-4 text-ink-muted absolute left-3.5 top-1/2 -translate-y-1/2 mt-1" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search destination, continent, or data size..."
              className="w-full min-h-[46px] pl-10 pr-4 py-2.5 text-sm bg-surface border border-line rounded-xl lg:rounded-md text-ink placeholder:text-ink-muted focus:border-accent focus:outline-none"
            />
          </div>
        </section>
      )}
    </div>
  );

  const renderTripFinderBlock = (block: ShopSectionBlock) => {
    if (loading || !catalog?.settings.shopEnabled || catalog.products.length === 0) return null;
    return (
      <section
        key={block.id}
        ref={tripFinderSectionRef}
        className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-2 pb-4"
      >
        <div
          className={`border rounded-2xl lg:rounded-md p-5 sm:p-6 space-y-4 ${
            isObsidian
              ? 'bg-zinc-900 border-zinc-800 text-zinc-100'
              : 'bg-surface border-line text-ink'
          }`}
        >
          <form onSubmit={handleTravelSubmit} className="space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-1">
              <label
                htmlFor="travel-stay-input"
                className="text-base sm:text-lg font-semibold tracking-tight"
              >
                {block.title?.trim() || 'Where do you travel, where do you stay?'}
              </label>
              <span
                className={`text-xs ${isObsidian ? 'text-zinc-400' : 'text-ink-muted'}`}
              >
                {block.subtitle?.trim() ||
                  'Type a city, country, or trip length — we match the exact plan'}
              </span>
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5">
              <div className="relative flex-1">
                <MapPin
                  className={`w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 ${
                    isObsidian ? 'text-zinc-400' : 'text-accent'
                  }`}
                />
                <input
                  id="travel-stay-input"
                  type="text"
                  value={travelInput}
                  onChange={(e) => {
                    setTravelInput(e.target.value);
                    if (!e.target.value.trim()) setTravelSubmitted(false);
                  }}
                  placeholder="e.g. Tokyo 10 days, Zurich & Rome 2 weeks, New York business trip, Dubai..."
                  className={`w-full min-h-[46px] pl-10 pr-10 py-2.5 text-sm rounded-xl lg:rounded-md border focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20 ${
                    isObsidian
                      ? 'bg-zinc-950 border-zinc-700 text-white placeholder:text-zinc-500'
                      : 'bg-canvas border-line text-ink placeholder:text-ink-muted'
                  }`}
                />
                {travelInput && (
                  <button
                    type="button"
                    onClick={() => {
                      setTravelInput('');
                      setTravelSubmitted(false);
                    }}
                    aria-label="Clear destination"
                    className={`absolute right-2 top-1/2 -translate-y-1/2 p-1.5 rounded-md ${
                      isObsidian
                        ? 'text-zinc-400 hover:text-white'
                        : 'text-ink-muted hover:text-ink'
                    }`}
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              <button
                type="submit"
                disabled={!travelInput.trim()}
                className="inline-flex items-center justify-center gap-2 px-6 py-2.5 min-h-[46px] text-xs font-semibold bg-accent hover:bg-accent-hover disabled:opacity-45 text-accent-fg rounded-xl lg:rounded-md transition-colors whitespace-nowrap shrink-0"
              >
                <span>{block.ctaLabel?.trim() || 'Find My Plan'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>

            {/* Quiet inline trip examples (zero pill clutter) */}
            <div
              className={`flex flex-wrap items-center gap-x-2 gap-y-1 text-xs ${
                isObsidian ? 'text-zinc-400' : 'text-ink-muted'
              }`}
            >
              <span>Try:</span>
              {[
                'Tokyo 10 days',
                'Switzerland & Italy 2 weeks',
                'New York 5 days business',
                'Dubai & Abu Dhabi',
                'Sydney 3 weeks',
                'London & Tokyo',
              ].map((example, idx) => (
                <span key={example} className="inline-flex items-center gap-2">
                  {idx > 0 && <span aria-hidden="true">·</span>}
                  <button
                    type="button"
                    onClick={() => applyQuickTripExample(example)}
                    className="hover:text-accent hover:underline transition-colors text-left"
                  >
                    {example}
                  </button>
                </span>
              ))}
            </div>
          </form>

          {/* Concrete Recommended Plan Spotlight */}
          {travelRecommendation && (
            <div
              ref={recommendationRef}
              className={`pt-4 border-t space-y-4 ${
                isObsidian ? 'border-zinc-800' : 'border-line'
              }`}
            >
              {(() => {
                const best = travelRecommendation.bestMatch;
                const isSandbox = best.esimVariant === SANDBOX_VARIANT;
                const showFreeDemo =
                  isSandbox &&
                  (catalog.settings.checkoutMode === 'sandbox_demo' || !catalog.stripeReady);

                return (
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-semibold text-accent">
                          Recommended Concrete Plan
                        </span>
                        <span className={isObsidian ? 'text-zinc-600' : 'text-line'} aria-hidden="true">
                          ·
                        </span>
                        <span className={isObsidian ? 'text-zinc-300' : 'text-ink-secondary'}>
                          {best.region}
                        </span>
                        {travelRecommendation.detectedDays !== null && (
                          <>
                            <span className={isObsidian ? 'text-zinc-600' : 'text-line'} aria-hidden="true">
                              ·
                            </span>
                            <span className="font-mono text-ink-muted">
                              {travelRecommendation.detectedDays}-day stay detected
                            </span>
                          </>
                        )}
                      </div>

                      <h3 className="text-lg sm:text-xl font-bold tracking-tight">
                        {best.name}
                      </h3>

                      <p
                        className={`text-xs sm:text-sm leading-relaxed max-w-2xl ${
                          isObsidian ? 'text-zinc-300' : 'text-ink-secondary'
                        }`}
                      >
                        {travelRecommendation.reason}
                      </p>

                      <div
                        className={`pt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-mono tabular-nums ${
                          isObsidian ? 'text-zinc-400' : 'text-ink-muted'
                        }`}
                      >
                        <span>
                          Data: <strong className={isObsidian ? 'text-white' : 'text-ink'}>{best.dataLabel}</strong>
                        </span>
                        <span>
                          Validity: <strong className={isObsidian ? 'text-white' : 'text-ink'}>{best.validityLabel}</strong>
                        </span>
                        <span>
                          Network: <strong className={isObsidian ? 'text-white' : 'text-ink'}>{best.speedLabel || '5G / LTE'}</strong>
                        </span>
                        <span>
                          Price:{' '}
                          <strong className={isObsidian ? 'text-white' : 'text-ink'}>
                            {showFreeDemo
                              ? 'Free Demo'
                              : formatPrice(best.priceCents, best.currency)}
                          </strong>
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-col sm:flex-row lg:flex-col items-stretch sm:items-center lg:items-stretch gap-2 shrink-0 lg:min-w-[230px]">
                      <button
                        type="button"
                        onClick={() => openCheckout(best)}
                        className="inline-flex items-center justify-center gap-2 px-5 py-3 min-h-[46px] text-xs font-semibold bg-accent hover:bg-accent-hover text-accent-fg rounded-xl lg:rounded-md transition-colors whitespace-nowrap"
                      >
                        <span>
                          {showFreeDemo ? `Order ${best.name}` : `Get ${best.name}`}
                        </span>
                        <ArrowRight className="w-4 h-4 shrink-0" />
                      </button>

                      <button
                        type="button"
                        onClick={() => pushToPlanInCatalog(best)}
                        className={`inline-flex items-center justify-center gap-1.5 px-4 py-2.5 min-h-[42px] text-xs font-medium rounded-xl lg:rounded-md border transition-colors whitespace-nowrap ${
                          isObsidian
                            ? 'bg-zinc-950 border-zinc-700 text-zinc-200 hover:bg-zinc-800'
                            : 'bg-canvas border-line text-ink-secondary hover:bg-surface-muted hover:text-ink'
                        }`}
                      >
                        <span>
                          {travelSubmitted ? 'Jump to Plan Below' : 'Compare in Catalog'}
                        </span>
                      </button>
                    </div>
                  </div>
                );
              })()}

              {/* Optional 1-line alternative concrete plans */}
              {travelRecommendation.alternatives.length > 0 && (
                <div
                  className={`pt-3 border-t flex flex-wrap items-center gap-x-3 gap-y-2 text-xs ${
                    isObsidian
                      ? 'border-zinc-800 text-zinc-400'
                      : 'border-line-subtle text-ink-muted'
                  }`}
                >
                  <span className="font-medium">Also fits:</span>
                  {travelRecommendation.alternatives.map((alt) => (
                    <button
                      key={alt.id}
                      type="button"
                      onClick={() => openCheckout(alt)}
                      className={`inline-flex items-center gap-1.5 hover:text-accent transition-colors text-left ${
                        isObsidian ? 'text-zinc-200' : 'text-ink-secondary'
                      }`}
                    >
                      <span className="font-medium underline underline-offset-2">{alt.name}</span>
                      <span className="font-mono text-[11px] opacity-80">
                        ({alt.dataLabel} · {alt.validityLabel})
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </section>
    );
  };

  const renderQuickPickBlock = (block: ShopSectionBlock) => {
    if (loading || !catalog?.settings.shopEnabled || catalog.products.length === 0) return null;
    return (
      <div key={block.id} ref={quickPickSectionRef}>
        <ShopQuickPick
          products={catalog.products}
          selectedRegion={selectedRegion}
          checkoutMode={catalog.settings.checkoutMode}
          stripeReady={catalog.stripeReady}
          isObsidian={isObsidian}
          customTitle={block.title}
          customSubtitle={block.subtitle}
          onSelectPlan={openCheckout}
          onJumpToCatalog={pushToPlanInCatalog}
          onClearRegion={() => setSelectedRegion('All')}
        />
      </div>
    );
  };

  const renderCatalogBlock = (block: ShopSectionBlock) => (
    <section
      key={block.id}
      ref={catalogSectionRef}
      className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6"
    >
      {(block.title?.trim() || block.subtitle?.trim()) && (
        <div className="space-y-1">
          {block.title?.trim() && (
            <h2
              className={`text-xl sm:text-2xl font-bold tracking-tight ${
                isObsidian ? 'text-white' : 'text-ink'
              }`}
            >
              {block.title.trim()}
            </h2>
          )}
          {block.subtitle?.trim() && (
            <p className={`text-xs sm:text-sm ${isObsidian ? 'text-zinc-400' : 'text-ink-secondary'}`}>
              {block.subtitle.trim()}
            </p>
          )}
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <div
              key={i}
              className={`border rounded-2xl lg:rounded-md p-6 space-y-4 animate-pulse ${
                isObsidian ? 'bg-zinc-900 border-zinc-800' : 'bg-surface border-line'
              }`}
            >
              <div className="h-3 w-20 bg-surface-muted rounded" />
              <div className="h-5 w-40 bg-surface-muted rounded" />
              <div className="h-12 w-full bg-surface-muted rounded" />
              <div className="h-10 w-full bg-surface-muted rounded" />
            </div>
          ))}
        </div>
      ) : catalog?.settings.shopEnabled ? (
        <>
          {/* Filter Bar: Continents + Search + Data Tier + Sort */}
          <div
            className={`space-y-3 border-b pb-4 ${
              isObsidian ? 'border-zinc-800' : 'border-line'
            }`}
          >
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              {regionsWithCounts.map((item) => {
                const active = selectedRegion === item.region;
                return (
                  <button
                    key={item.region}
                    type="button"
                    onClick={() => setSelectedRegion(item.region)}
                    className={`px-3.5 py-2 min-h-[40px] lg:min-h-[34px] text-xs font-medium rounded-lg lg:rounded-md transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-accent text-accent-fg'
                        : isObsidian
                          ? 'text-zinc-300 hover:bg-zinc-900 hover:text-white'
                          : 'text-ink-secondary hover:bg-surface-muted hover:text-ink'
                    }`}
                  >
                    {item.region} ({item.count})
                  </button>
                );
              })}
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="relative flex-1 max-w-md">
                <Search
                  className={`w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 ${
                    isObsidian ? 'text-zinc-500' : 'text-ink-muted'
                  }`}
                />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Filter by country, continent, or plan (e.g. Japan, 50 GB, Unlimited)..."
                  className={`w-full min-h-[40px] pl-9 pr-3 py-1.5 text-xs rounded-lg lg:rounded-md border focus:border-accent focus:outline-none ${
                    isObsidian
                      ? 'bg-zinc-900 border-zinc-800 text-zinc-100 placeholder:text-zinc-500'
                      : 'bg-surface border-line text-ink placeholder:text-ink-muted'
                  }`}
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Filter by data allowance"
                  value={sizeTier}
                  onChange={(e) => setSizeTier(e.target.value as DataSizeTier)}
                  className={`px-3 py-2 min-h-[40px] text-xs rounded-lg lg:rounded-md border ${
                    isObsidian
                      ? 'bg-zinc-900 border-zinc-800 text-zinc-200'
                      : 'bg-surface border-line text-ink'
                  }`}
                >
                  <option value="all">All Data Sizes</option>
                  <option value="light">Light (1 – 5 GB)</option>
                  <option value="medium">Mid (10 – 25 GB)</option>
                  <option value="heavy">Heavy (50 GB / Unlimited)</option>
                </select>

                <select
                  aria-label="Sort tariffs"
                  value={sortMode}
                  onChange={(e) => setSortMode(e.target.value as SortMode)}
                  className={`px-3 py-2 min-h-[40px] text-xs rounded-lg lg:rounded-md border ${
                    isObsidian
                      ? 'bg-zinc-900 border-zinc-800 text-zinc-200'
                      : 'bg-surface border-line text-ink'
                  }`}
                >
                  <option value="featured">Sort: Featured</option>
                  <option value="price-asc">Price: Low to High</option>
                  <option value="data-desc">Data: High to Low</option>
                </select>
              </div>
            </div>
          </div>

          {/* Empty Search State */}
          {filteredProducts.length === 0 ? (
            <div
              className={`border rounded-2xl lg:rounded-md p-10 text-center space-y-2 ${
                isObsidian
                  ? 'bg-zinc-900 border-zinc-800 text-zinc-300'
                  : 'bg-surface border-line text-ink-secondary'
              }`}
            >
              <p className="text-sm font-medium">No tariffs match your current filters.</p>
              <button
                type="button"
                onClick={() => {
                  setSelectedRegion('All');
                  setSizeTier('all');
                  setSearchQuery('');
                }}
                className="text-xs font-semibold text-accent hover:underline"
              >
                Reset all filters
              </button>
            </div>
          ) : activeDesign === 'swiss-telco' ? (
            /* === SWISS PRECISION: DESKTOP COMPARISON TABLE + MOBILE CARDS === */
            <>
              <div className="hidden lg:block bg-surface border border-line rounded-md overflow-hidden">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-line bg-surface-muted text-[11px] uppercase tracking-wider text-ink-muted">
                      <th className="py-3 px-4 font-semibold">Tariff &amp; Coverage</th>
                      <th className="py-3 px-4 font-semibold">Continent</th>
                      <th className="py-3 px-4 font-semibold">Data</th>
                      <th className="py-3 px-4 font-semibold">Validity</th>
                      <th className="py-3 px-4 font-semibold">Network</th>
                      <th className="py-3 px-4 font-semibold text-right">Price</th>
                      <th className="py-3 px-4 font-semibold text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line-subtle">
                    {filteredProducts.map((product) => {
                      const isSandbox = product.esimVariant === SANDBOX_VARIANT;
                      const showFree =
                        isSandbox &&
                        (catalog.settings.checkoutMode === 'sandbox_demo' ||
                          !catalog.stripeReady);
                      return (
                        <tr
                          id={`shop-plan-${product.id}`}
                          key={product.id}
                          className={`transition-colors ${
                            recommendedProductId === product.id
                              ? 'bg-accent-soft/70'
                              : 'hover:bg-surface-muted/60'
                          }`}
                        >
                          <td className="py-3.5 px-4">
                            <div className="flex items-center gap-2">
                              <span className="font-semibold text-ink">{product.name}</span>
                              {recommendedProductId === product.id ? (
                                <span className="text-[11px] font-semibold text-accent">
                                  · Best Match for Your Trip
                                </span>
                              ) : (
                                product.badgeText && (
                                  <span className="text-[11px] font-medium text-accent">
                                    · {product.badgeText}
                                  </span>
                                )
                              )}
                            </div>
                            <p className="mt-0.5 text-[11px] text-ink-muted">
                              {product.countriesSummary || product.description}
                            </p>
                          </td>
                          <td className="py-3.5 px-4 text-ink-secondary whitespace-nowrap">
                            {product.region}
                          </td>
                          <td className="py-3.5 px-4 font-mono font-semibold text-ink tabular-nums whitespace-nowrap">
                            {product.dataLabel}
                          </td>
                          <td className="py-3.5 px-4 font-mono text-ink-secondary tabular-nums whitespace-nowrap">
                            {product.validityLabel}
                          </td>
                          <td className="py-3.5 px-4 font-mono text-ink-muted whitespace-nowrap">
                            {product.speedLabel || '5G / LTE'}
                          </td>
                          <td className="py-3.5 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                            <p className="font-bold text-ink">
                              {showFree
                                ? 'Free Demo'
                                : formatPrice(product.priceCents, product.currency)}
                            </p>
                            {showFree && product.priceCents > 0 && (
                              <p className="text-[10px] text-ink-muted">
                                Stripe {formatPrice(product.priceCents, product.currency)}
                              </p>
                            )}
                          </td>
                          <td className="py-3.5 px-4 text-right whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => openCheckout(product)}
                              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-accent hover:bg-accent-hover text-accent-fg rounded-md"
                            >
                              <span>Order</span>
                              <ArrowRight className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 lg:hidden">
                {filteredProducts.map((p) => renderProductCard(p, false))}
              </div>
            </>
          ) : (
            /* === EDITORIAL / OBSIDIAN BENTO / HORIZON / NORDIC GRID === */
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {filteredProducts.map((p) =>
                renderProductCard(p, activeDesign === 'obsidian-velocity')
              )}
            </div>
          )}
        </>
      ) : null}
    </section>
  );

  const renderHighlightsBlock = (block: ShopSectionBlock) => {
    if (highlights.length === 0) return null;
    return (
      <section key={block.id} className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div
          className={`pt-8 border-t grid grid-cols-1 md:grid-cols-3 gap-6 ${
            isObsidian ? 'border-zinc-800' : 'border-line'
          }`}
        >
          {highlights.slice(0, 3).map((item, idx) => (
            <div key={`${item.title}-${idx}`} className="space-y-2">
              <p className="font-mono text-xs font-semibold text-accent">0{idx + 1}.</p>
              <h3 className="text-sm font-semibold">{item.title}</h3>
              <p
                className={`text-xs leading-relaxed ${
                  isObsidian ? 'text-zinc-400' : 'text-ink-secondary'
                }`}
              >
                {item.detail}
              </p>
            </div>
          ))}
        </div>
      </section>
    );
  };

  const renderCustomBannerBlock = (block: ShopSectionBlock) => {
    const title = block.title?.trim();
    const subtitle = block.subtitle?.trim();
    const ctaLabel = block.ctaLabel?.trim();
    const ctaTarget = block.ctaTarget || 'catalog';
    if (!title && !subtitle) return null;

    const handleBannerAction = () => {
      if (ctaTarget === 'trip_finder') {
        scrollToTripFinder();
      } else if (ctaTarget === 'quick_pick') {
        scrollToQuickPick();
      } else if (ctaTarget === 'catalog') {
        scrollToCatalog();
      }
    };

    return (
      <section key={block.id} className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
        <div
          className={`border rounded-2xl lg:rounded-md p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-5 ${
            isObsidian
              ? 'bg-zinc-900 border-zinc-800 text-zinc-100'
              : 'bg-surface border-line text-ink'
          }`}
        >
          <div className="space-y-1.5 max-w-2xl">
            {title && <h2 className="text-lg sm:text-xl font-bold tracking-tight">{title}</h2>}
            {subtitle && (
              <p
                className={`text-xs sm:text-sm leading-relaxed ${
                  isObsidian ? 'text-zinc-300' : 'text-ink-secondary'
                }`}
              >
                {subtitle}
              </p>
            )}
          </div>

          {ctaLabel && ctaTarget !== 'none' && (
            ctaTarget === 'top_up' ? (
              <a
                href={TOP_UP_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 px-5 py-3 min-h-[44px] text-xs font-semibold bg-accent hover:bg-accent-hover text-accent-fg rounded-xl lg:rounded-md transition-colors whitespace-nowrap shrink-0"
              >
                <span>{ctaLabel}</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            ) : (
              <button
                type="button"
                onClick={handleBannerAction}
                className="inline-flex items-center justify-center gap-2 px-5 py-3 min-h-[44px] text-xs font-semibold bg-accent hover:bg-accent-hover text-accent-fg rounded-xl lg:rounded-md transition-colors whitespace-nowrap shrink-0"
              >
                <span>{ctaLabel}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )
          )}
        </div>
      </section>
    );
  };

  return (
    <div
      style={customAccentStyle}
      className={`min-h-screen flex flex-col ${
        isObsidian ? 'bg-zinc-950 text-zinc-100' : 'bg-canvas text-ink'
      }`}
    >
      {/* Top Announcement Bar when placed first in Page Editor */}
      {firstBlockIsAnnouncement && renderAnnouncementBar()}

      {/* Storefront Header (clean brand lockup, no subtitle clutter) */}
      <header
        className={`sticky top-0 z-30 h-16 px-4 sm:px-6 lg:px-8 backdrop-blur-md border-b flex items-center justify-between gap-4 ${
          isObsidian
            ? 'bg-zinc-950/90 border-zinc-800'
            : 'bg-surface/92 border-line'
        }`}
      >
        <button
          type="button"
          onClick={() => onNavigate(storefrontOnly ? '/' : '/shop')}
          className="inline-flex items-center gap-2.5 text-left min-w-0"
        >
          <span className="w-8 h-8 rounded-lg bg-accent-soft text-accent flex items-center justify-center shrink-0">
            <Wifi className="w-4 h-4" />
          </span>
          <span className="text-sm sm:text-base font-bold tracking-tight truncate">
            {settings?.storeName || 'highfish AI eSIM Store'}
          </span>
        </button>

        <div className="flex items-center gap-2 shrink-0">
          {!storefrontOnly && settings?.checkoutMode === 'sandbox_demo' && (
            <div className="hidden md:flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-accent shrink-0" />
              <select
                aria-label="Preview storefront marketing design"
                value={activeDesign}
                onChange={(e) => setPreviewDesignOverride(e.target.value as ShopDesignId)}
                className={`px-2.5 py-1.5 text-xs font-medium rounded-md border focus:outline-none focus:border-accent ${
                  isObsidian
                    ? 'bg-zinc-900 border-zinc-700 text-zinc-200'
                    : 'bg-canvas border-line text-ink-secondary'
                }`}
              >
                {SHOP_DESIGNS.map((d) => (
                  <option key={d.id} value={d.id}>
                    Design: {d.name}
                  </option>
                ))}
              </select>
            </div>
          )}
          <button
            type="button"
            onClick={onOpenThemePicker}
            className={`inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] text-xs font-medium rounded-lg lg:rounded-md border transition-colors whitespace-nowrap ${
              isObsidian
                ? 'bg-zinc-900 border-zinc-800 text-zinc-300 hover:bg-zinc-800'
                : 'bg-canvas border-line text-ink-secondary hover:bg-surface-muted'
            }`}
          >
            <Palette className="w-3.5 h-3.5 text-accent" />
            <span className="hidden sm:inline">{currentTheme.name}</span>
          </button>
          {!storefrontOnly && (
            <button
              type="button"
              onClick={() => onNavigate('/')}
              className={`inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] text-xs font-medium rounded-lg lg:rounded-md border transition-colors whitespace-nowrap ${
                isObsidian
                  ? 'bg-zinc-900 border-zinc-800 text-zinc-200 hover:bg-zinc-800'
                  : 'bg-surface border-line text-ink-secondary hover:bg-surface-muted hover:text-ink'
              }`}
            >
              <Lock className="w-3.5 h-3.5" />
              <span>Admin</span>
            </button>
          )}
        </div>
      </header>

      <main className="flex-1 w-full">
        {/* Status & System Notices (always visible regardless of block order) */}
        {(cancelledStripe || error || (!loading && catalog && !catalog.settings.shopEnabled)) && (
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 space-y-4">
            {cancelledStripe && (
              <div className="bg-warning-bg border border-warning-border rounded-xl lg:rounded-md px-4 py-3 text-xs text-warning flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>
                  Stripe checkout was cancelled. No charge was made and no eSIM was provisioned.
                </span>
              </div>
            )}

            {error && (
              <div className="bg-danger-bg border border-danger-border rounded-xl lg:rounded-md p-4 flex items-center justify-between gap-3 text-xs text-danger">
                <span>{error}</span>
                <button
                  type="button"
                  onClick={() => void loadCatalog()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-surface border border-line rounded-md text-ink shrink-0"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Retry</span>
                </button>
              </div>
            )}

            {!loading && catalog && !catalog.settings.shopEnabled && (
              <div className="bg-surface border border-line rounded-2xl lg:rounded-md p-8 text-center space-y-2 text-ink">
                <ShoppingBag className="w-7 h-7 text-ink-muted mx-auto" />
                <h2 className="text-base font-semibold text-ink">Storefront is currently paused</h2>
                <p className="text-sm text-ink-secondary max-w-md mx-auto">
                  Public orders are temporarily closed. Please check back shortly.
                </p>
              </div>
            )}
          </div>
        )}

        {/* Dynamic Page Builder Blocks in Saved Order */}
        {layoutBlocks.map((block, index) => {
          if (!block.visible) return null;
          switch (block.type) {
            case 'announcement':
              return index === 0 ? null : renderAnnouncementBar(block.id);
            case 'hero':
              return renderHeroSection(block.id);
            case 'trip_finder':
              return renderTripFinderBlock(block);
            case 'quick_pick':
              return renderQuickPickBlock(block);
            case 'catalog':
              return renderCatalogBlock(block);
            case 'highlights':
              return renderHighlightsBlock(block);
            case 'custom_banner':
              return renderCustomBannerBlock(block);
            default:
              return null;
          }
        })}
      </main>

      {/* Quiet Editorial Footer */}
      <footer
        className={`border-t px-4 sm:px-6 lg:px-8 py-6 text-xs ${
          isObsidian
            ? 'bg-zinc-950 border-zinc-800 text-zinc-400'
            : 'bg-surface border-line text-ink-muted'
        }`}
      >
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2">
          <span>
            {settings?.footerNote || `${settings?.storeName || 'highfish AI eSIM Store'} · Powered by Firsty`}
          </span>
          <div className="flex items-center gap-4">
            {settings?.supportEmail && (
              <a href={`mailto:${settings.supportEmail}`} className="hover:underline">
                {settings.supportEmail}
              </a>
            )}
            {!storefrontOnly && (
              <button
                type="button"
                onClick={() => onNavigate('/')}
                className="hover:underline text-accent font-medium"
              >
                Admin Console
              </button>
            )}
          </div>
        </div>
      </footer>

      {/* Checkout Modal / Slide-up Drawer */}
      {selectedProduct && (
        <div
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="shop-checkout-title"
        >
          <div className="bg-surface border border-line rounded-t-3xl sm:rounded-md max-w-lg w-full max-h-[92vh] overflow-y-auto p-6 space-y-5 pb-safe text-ink">
            <div className="w-10 h-1.5 bg-line rounded-full mx-auto sm:hidden" aria-hidden="true" />

            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-accent">
                  {selectedProduct.region} · {selectedProduct.dataLabel} /{' '}
                  {selectedProduct.validityLabel}
                </p>
                <h2 id="shop-checkout-title" className="mt-1 text-lg font-semibold text-ink">
                  {selectedProduct.name}
                </h2>
                {selectedProduct.countriesSummary && (
                  <p className="mt-0.5 text-xs text-ink-muted">
                    {selectedProduct.countriesSummary}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setSelectedProduct(null)}
                aria-label="Close checkout"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center text-ink-muted hover:text-ink rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {selectedProduct.esimVariant === SANDBOX_VARIANT && (
              <div className="bg-warning-bg border border-warning-border rounded-xl lg:rounded-md p-3.5 text-xs text-warning space-y-1">
                <p className="font-semibold">Sandbox Test eSIM — will not work on a phone</p>
                <p className="opacity-90 leading-relaxed">
                  Demo orders provision a free Firsty <code className="font-mono">sandbox</code> eSIM with test plan{' '}
                  <code className="font-mono">{selectedProduct.planReference}</code>. It cannot be installed on a real handset and carries no real cellular data. Add credit at{' '}
                  <a
                    href={TOP_UP_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="underline font-semibold"
                  >
                    Firsty Billing
                  </a>{' '}
                  to unlock real eSIMs.
                </p>
              </div>
            )}

            {/* Payment Option Selector */}
            {(() => {
              const stripeOnlyLive =
                storefrontOnly &&
                catalog?.settings.checkoutMode === 'stripe' &&
                Boolean(catalog?.stripeReady);

              if (stripeOnlyLive) {
                return (
                  <div className="p-3.5 rounded-xl lg:rounded-md border border-accent bg-accent-soft text-ink space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold inline-flex items-center gap-1.5">
                        <CreditCard className="w-3.5 h-3.5 text-accent" />
                        <span>Secure Stripe Checkout</span>
                      </span>
                      <span className="text-sm font-bold tabular-nums">
                        {formatPrice(selectedProduct.priceCents, selectedProduct.currency)}
                      </span>
                    </div>
                    <p className="text-[11px] text-ink-secondary">
                      Card, Apple Pay, Google Pay &amp; promo codes · Instant eSIM QR code right after payment.
                    </p>
                  </div>
                );
              }

              return (
                <div className="space-y-2">
                  <p className="text-xs font-medium text-ink-secondary">Checkout Option</p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {selectedProduct.esimVariant === SANDBOX_VARIANT && (
                      <button
                        type="button"
                        onClick={() => setCheckoutMethod('sandbox_demo')}
                        className={`text-left p-3.5 rounded-xl lg:rounded-md border transition-colors ${
                          checkoutMethod === 'sandbox_demo'
                            ? 'border-accent bg-accent-soft text-ink'
                            : 'border-line bg-canvas text-ink-secondary hover:bg-surface-muted'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-ink">No-Payment Demo</span>
                          {checkoutMethod === 'sandbox_demo' && (
                            <CheckCircle2 className="w-4 h-4 text-accent shrink-0" />
                          )}
                        </div>
                        <p className="mt-1 text-[11px] text-ink-muted">
                          $0.00 · Instant sandbox eSIM receipt
                        </p>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => setCheckoutMethod('stripe')}
                      className={`text-left p-3.5 rounded-xl lg:rounded-md border transition-colors ${
                        checkoutMethod === 'stripe'
                          ? 'border-accent bg-accent-soft text-ink'
                          : 'border-line bg-canvas text-ink-secondary hover:bg-surface-muted'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-ink inline-flex items-center gap-1.5">
                          <CreditCard className="w-3.5 h-3.5 text-accent" />
                          <span>Stripe Checkout</span>
                        </span>
                        {checkoutMethod === 'stripe' && (
                          <CheckCircle2 className="w-4 h-4 text-accent shrink-0" />
                        )}
                      </div>
                      <p className="mt-1 text-[11px] text-ink-muted">
                        {catalog?.stripeReady
                          ? `${formatPrice(selectedProduct.priceCents, selectedProduct.currency)} · Card, Apple Pay & Promo Codes`
                          : 'Set STRIPE_SECRET_KEY in Secrets to enable'}
                      </p>
                    </button>
                  </div>
                </div>
              );
            })()}

            <form onSubmit={handleCheckoutSubmit} className="space-y-4">
              <div>
                <label
                  htmlFor="shop-customer-name"
                  className="block text-xs font-medium text-ink-secondary mb-1.5"
                >
                  Full Name
                </label>
                <input
                  id="shop-customer-name"
                  type="text"
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Alex Traveler"
                  className="w-full min-h-[44px] rounded-xl lg:rounded-md border border-line bg-canvas px-3.5 py-2 text-sm text-ink placeholder:text-ink-muted focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
                />
              </div>

              <div>
                <label
                  htmlFor="shop-customer-email"
                  className="block text-xs font-medium text-ink-secondary mb-1.5"
                >
                  Email Address
                </label>
                <input
                  id="shop-customer-email"
                  type="email"
                  required
                  value={customerEmail}
                  onChange={(e) => setCustomerEmail(e.target.value)}
                  placeholder="alex@example.com"
                  className="w-full min-h-[44px] rounded-xl lg:rounded-md border border-line bg-canvas px-3.5 py-2 text-sm text-ink placeholder:text-ink-muted focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
                />
              </div>

              {checkoutError && (
                <p
                  role="alert"
                  className="text-xs text-danger bg-danger-bg border border-danger-border rounded-lg lg:rounded-md px-3.5 py-2.5"
                >
                  {checkoutError}
                </p>
              )}

              <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setSelectedProduct(null)}
                  className="px-4 py-2.5 min-h-[44px] text-xs font-medium text-ink-secondary bg-surface border border-line rounded-xl lg:rounded-md hover:bg-surface-muted"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={
                    submitting ||
                    !customerName.trim() ||
                    !customerEmail.trim() ||
                    (checkoutMethod === 'stripe' && !catalog?.stripeReady)
                  }
                  className="inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[44px] text-xs font-semibold text-accent-fg bg-accent hover:bg-accent-hover disabled:opacity-50 rounded-xl lg:rounded-md"
                >
                  {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>
                    {checkoutMethod === 'stripe'
                      ? `Continue to Stripe (${formatPrice(selectedProduct.priceCents, selectedProduct.currency)})`
                      : 'Provision Free Sandbox eSIM'}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
