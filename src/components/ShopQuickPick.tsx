import { useMemo, useState } from 'react';
import { ArrowRight, Calendar } from 'lucide-react';
import { SANDBOX_VARIANT, type ShopCheckoutMode, type ShopProduct } from '../types/firsty';

type DurationPresetId = 'weekend' | '1-week' | '2-weeks' | '1-month';

interface DurationPreset {
  id: DurationPresetId;
  label: string;
  sublabel: string;
  targetDays: number;
  summary: string;
}

const DURATION_PRESETS: DurationPreset[] = [
  {
    id: 'weekend',
    label: 'Weekend',
    sublabel: '3–5 days',
    targetDays: 4,
    summary: 'Light, fast-install tariffs sized for city breaks, stopovers, and short work trips.',
  },
  {
    id: '1-week',
    label: '1 Week',
    sublabel: '7 days',
    targetDays: 7,
    summary: 'Balanced 7-to-15 day eSIMs for one-week vacations and business travel.',
  },
  {
    id: '2-weeks',
    label: '2 Weeks',
    sublabel: '14–15 days',
    targetDays: 14,
    summary: 'Ideal two-week holiday passes with comfortable data for maps, ride-hailing, and photos.',
  },
  {
    id: '1-month',
    label: '1 Month',
    sublabel: '30 days',
    targetDays: 30,
    summary: 'Full 30-day high-allowance tariffs built for extended travel, rail passes, and remote work.',
  },
];

interface QuickPickItem {
  roleLabel: string;
  product: ShopProduct;
}

interface ShopQuickPickProps {
  products: ShopProduct[];
  selectedRegion: string;
  checkoutMode: ShopCheckoutMode;
  stripeReady: boolean;
  isObsidian: boolean;
  customTitle?: string;
  customSubtitle?: string;
  onSelectPlan: (product: ShopProduct) => void;
  onJumpToCatalog: (product: ShopProduct) => void;
  onClearRegion?: () => void;
}

function parseValidityDays(validityLabel: string): number {
  const lower = validityLabel.toLowerCase();
  const num = Number.parseInt(lower.replace(/[^0-9]/g, ''), 10);
  if (!Number.isFinite(num) || num <= 0) return 30;
  if (lower.includes('week')) return num * 7;
  if (lower.includes('month')) return num * 30;
  return num;
}

function parseDataGb(dataLabel: string): number {
  const lower = dataLabel.toLowerCase();
  if (lower.includes('unlimited')) return 9999;
  const num = Number.parseFloat(lower.replace(/[^0-9.]/g, ''));
  if (!Number.isFinite(num)) return 0;
  if (lower.includes('mb')) return num / 1024;
  return num;
}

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

function pickPlansForDuration(
  products: ShopProduct[],
  preset: DurationPreset,
  selectedRegion: string
): QuickPickItem[] {
  if (products.length === 0) return [];

  const regionFiltered =
    selectedRegion !== 'All'
      ? products.filter((p) => p.region === selectedRegion)
      : products;

  // Use region plans first; if fewer than 3 exist in that region, allow Global plans as supplemental options
  const pool =
    regionFiltered.length >= 3
      ? regionFiltered
      : [
          ...regionFiltered,
          ...products.filter(
            (p) =>
              p.region === 'Global' && !regionFiltered.some((existing) => existing.id === p.id)
          ),
        ];

  const workingPool = pool.length > 0 ? pool : products;

  // Prefer plans whose validity actually covers the selected trip length
  const covering = workingPool.filter((p) => parseValidityDays(p.validityLabel) >= preset.targetDays);
  const candidates = covering.length > 0 ? covering : workingPool;

  const scoreForBestFit = (p: ShopProduct): number => {
    const days = parseValidityDays(p.validityLabel);
    const gb = parseDataGb(p.dataLabel);
    let score = 0;

    if (selectedRegion !== 'All' && p.region === selectedRegion) score += 40;
    if (days >= preset.targetDays) {
      score += 30;
      const excess = days - preset.targetDays;
      if (excess <= 3) score += 28;
      else if (excess <= 8) score += 18;
      else if (excess <= 16) score += 10;
      else score += 4;
    } else {
      score -= 40;
    }

    if (preset.id === 'weekend' && gb <= 10) score += 10;
    if (preset.id === '1-week' && (gb >= 5 || gb >= 9000)) score += 8;
    if (preset.id === '2-weeks' && gb >= 5 && gb <= 25) score += 12;
    if (preset.id === '1-month' && gb >= 10) score += 14;
    if (p.featured) score += 10;
    score -= p.sortOrder * 0.25;
    return score;
  };

  const ranked = [...candidates].sort((a, b) => scoreForBestFit(b) - scoreForBestFit(a));
  const picked: QuickPickItem[] = [];
  const usedIds = new Set<string>();

  // 1. Best Overall Fit
  if (ranked[0]) {
    picked.push({ roleLabel: 'Top Pick', product: ranked[0] });
    usedIds.add(ranked[0].id);
  }

  // 2. Heavy Data / Unlimited option
  const heavyChoice = [...candidates]
    .filter((p) => !usedIds.has(p.id))
    .sort((a, b) => {
      const gbDiff = parseDataGb(b.dataLabel) - parseDataGb(a.dataLabel);
      if (gbDiff !== 0) return gbDiff;
      return scoreForBestFit(b) - scoreForBestFit(a);
    })[0];

  if (heavyChoice) {
    const isUnlimited = parseDataGb(heavyChoice.dataLabel) >= 9000;
    picked.push({
      roleLabel: isUnlimited ? 'Unlimited Option' : 'High-Data Pick',
      product: heavyChoice,
    });
    usedIds.add(heavyChoice.id);
  }

  // 3. Best Value (lowest price covering the duration)
  const valueChoice = [...candidates]
    .filter((p) => !usedIds.has(p.id))
    .sort((a, b) => {
      if (a.priceCents !== b.priceCents) return a.priceCents - b.priceCents;
      return scoreForBestFit(b) - scoreForBestFit(a);
    })[0];

  if (valueChoice) {
    picked.push({ roleLabel: 'Best Value', product: valueChoice });
    usedIds.add(valueChoice.id);
  }

  return picked;
}

export function ShopQuickPick({
  products,
  selectedRegion,
  checkoutMode,
  stripeReady,
  isObsidian,
  customTitle,
  customSubtitle,
  onSelectPlan,
  onJumpToCatalog,
  onClearRegion,
}: ShopQuickPickProps) {
  const [activeDuration, setActiveDuration] = useState<DurationPresetId>('1-week');

  const currentPreset =
    DURATION_PRESETS.find((d) => d.id === activeDuration) || DURATION_PRESETS[1];

  const picks = useMemo(
    () => pickPlansForDuration(products, currentPreset, selectedRegion),
    [products, currentPreset, selectedRegion]
  );

  if (products.length === 0 || picks.length === 0) return null;

  return (
    <section
      aria-labelledby="quick-pick-heading"
      className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-2 pb-4"
    >
      <div className="space-y-4">
        {/* Header + Segmented Trip Duration Controls */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-medium text-accent">
              <Calendar className="w-3.5 h-3.5 shrink-0" />
              <span>Quick Pick by Trip Duration</span>
              {selectedRegion !== 'All' && (
                <>
                  <span className={isObsidian ? 'text-zinc-600' : 'text-line'} aria-hidden="true">
                    ·
                  </span>
                  <span className={isObsidian ? 'text-zinc-300' : 'text-ink-secondary'}>
                    {selectedRegion}
                  </span>
                  {onClearRegion && (
                    <button
                      type="button"
                      onClick={onClearRegion}
                      className="underline underline-offset-2 text-ink-muted hover:text-accent"
                    >
                      All regions
                    </button>
                  )}
                </>
              )}
            </div>
            <h2
              id="quick-pick-heading"
              className={`text-lg sm:text-xl font-semibold tracking-tight ${
                isObsidian ? 'text-white' : 'text-ink'
              }`}
            >
              {customTitle?.trim() || 'How long is your trip?'}
            </h2>
            <p className={`text-xs sm:text-sm ${isObsidian ? 'text-zinc-400' : 'text-ink-muted'}`}>
              {customSubtitle?.trim() || currentPreset.summary}
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Trip duration"
            className={`inline-flex items-center gap-1 p-1 rounded-xl lg:rounded-md border overflow-x-auto max-w-full ${
              isObsidian
                ? 'bg-zinc-900 border-zinc-800'
                : 'bg-surface-muted border-line'
            }`}
          >
            {DURATION_PRESETS.map((preset) => {
              const active = preset.id === activeDuration;
              return (
                <button
                  key={preset.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveDuration(preset.id)}
                  className={`px-3.5 py-2 min-h-[40px] lg:min-h-[36px] text-xs font-medium rounded-lg lg:rounded-sm transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-accent text-accent-fg'
                      : isObsidian
                        ? 'text-zinc-300 hover:text-white hover:bg-zinc-800'
                        : 'text-ink-secondary hover:text-ink hover:bg-surface'
                  }`}
                >
                  <span>{preset.label}</span>
                  <span
                    className={`ml-1.5 text-[11px] font-mono ${
                      active ? 'opacity-85' : 'opacity-65'
                    }`}
                  >
                    {preset.sublabel}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Suggested Concrete Plans for Selected Duration */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {picks.map(({ roleLabel, product }, index) => {
            const isSandbox = product.esimVariant === SANDBOX_VARIANT;
            const showFreeDemo = isSandbox && (checkoutMode === 'sandbox_demo' || !stripeReady);
            const isPrimaryPick = index === 0;

            return (
              <article
                key={`${activeDuration}-${product.id}`}
                className={`border rounded-2xl lg:rounded-md p-5 flex flex-col justify-between gap-4 transition-colors ${
                  isPrimaryPick
                    ? isObsidian
                      ? 'bg-zinc-900 border-accent text-zinc-100'
                      : 'bg-surface border-accent text-ink'
                    : isObsidian
                      ? 'bg-zinc-900 border-zinc-800 text-zinc-100'
                      : 'bg-surface border-line text-ink'
                }`}
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-accent">{roleLabel}</span>
                    <span className={isObsidian ? 'text-zinc-400' : 'text-ink-muted'}>
                      {product.region}
                    </span>
                  </div>

                  <div>
                    <h3 className="text-base font-semibold tracking-tight">{product.name}</h3>
                    {product.countriesSummary && (
                      <p
                        className={`mt-0.5 text-xs truncate ${
                          isObsidian ? 'text-zinc-400' : 'text-ink-muted'
                        }`}
                      >
                        {product.countriesSummary}
                      </p>
                    )}
                  </div>

                  <div
                    className={`pt-2 border-t flex items-center justify-between gap-2 text-xs font-mono tabular-nums ${
                      isObsidian
                        ? 'border-zinc-800 text-zinc-300'
                        : 'border-line-subtle text-ink-secondary'
                    }`}
                  >
                    <span>
                      {product.dataLabel} · {product.validityLabel}
                    </span>
                    <span className={isObsidian ? 'text-zinc-400' : 'text-ink-muted'}>
                      {product.speedLabel || '5G / LTE'}
                    </span>
                  </div>
                </div>

                <div className="space-y-3">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-lg font-bold tabular-nums">
                      {showFreeDemo
                        ? 'Free Demo'
                        : formatPrice(product.priceCents, product.currency)}
                    </span>
                    {showFreeDemo && product.priceCents > 0 && (
                      <span
                        className={`text-[11px] font-mono tabular-nums ${
                          isObsidian ? 'text-zinc-400' : 'text-ink-muted'
                        }`}
                      >
                        Stripe {formatPrice(product.priceCents, product.currency)}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onSelectPlan(product)}
                      className={`flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 min-h-[44px] lg:min-h-[40px] text-xs font-semibold rounded-xl lg:rounded-md transition-colors whitespace-nowrap ${
                        isPrimaryPick
                          ? 'bg-accent hover:bg-accent-hover text-accent-fg'
                          : isObsidian
                            ? 'bg-zinc-800 hover:bg-zinc-700 text-white'
                            : 'bg-surface-muted hover:bg-accent hover:text-accent-fg text-ink'
                      }`}
                    >
                      <span>{showFreeDemo ? 'Try Free Demo' : 'Get Plan'}</span>
                      <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                    </button>

                    <button
                      type="button"
                      onClick={() => onJumpToCatalog(product)}
                      className={`px-3 py-2.5 min-h-[44px] lg:min-h-[40px] text-xs font-medium rounded-xl lg:rounded-md border transition-colors whitespace-nowrap ${
                        isObsidian
                          ? 'border-zinc-700 text-zinc-300 hover:bg-zinc-800'
                          : 'border-line text-ink-secondary hover:bg-surface-muted hover:text-ink'
                      }`}
                    >
                      Details
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
