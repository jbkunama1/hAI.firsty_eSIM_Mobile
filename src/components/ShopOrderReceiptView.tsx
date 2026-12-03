import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Copy,
  Loader2,
  Palette,
  RefreshCw,
  Wifi,
} from 'lucide-react';
import { ApiClientError, fetchPublicOrderReceipt } from '../lib/api';
import { THEMES, type ThemeId } from '../lib/themes';
import type { PublicOrderReceiptResponse } from '../types/firsty';
import { QrCodeCanvas } from './QrCodeCanvas';
import { DataUsageProgressBar } from './DataUsageProgressBar';

interface ShopOrderReceiptViewProps {
  orderToken: string;
  activeTheme: ThemeId;
  storefrontOnly?: boolean;
  onOpenThemePicker: () => void;
  onNavigate: (path: string) => void;
}

export function ShopOrderReceiptView({
  orderToken,
  activeTheme,
  storefrontOnly = false,
  onOpenThemePicker,
  onNavigate,
}: ShopOrderReceiptViewProps) {
  const [receipt, setReceipt] = useState<PublicOrderReceiptResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [pollCount, setPollCount] = useState(0);

  const currentTheme = THEMES.find((t) => t.id === activeTheme) || THEMES[0];

  const loadReceipt = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      setError(null);
      try {
        const data = await fetchPublicOrderReceipt(orderToken);
        setReceipt(data);
      } catch (err) {
        if (!silent) {
          setError(err instanceof ApiClientError ? err.message : 'Could not load order receipt.');
        }
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [orderToken]
  );

  useEffect(() => {
    setPollCount(0);
    void loadReceipt(false);
  }, [loadReceipt]);

  // Auto-poll briefly when returning from Stripe while payment/eSIM provisioning settles
  useEffect(() => {
    const order = receipt?.order;
    if (!order) return;
    const isSettling =
      order.paymentStatus === 'pending' ||
      (order.paymentStatus === 'paid' && order.fulfillmentStatus === 'pending');
    if (!isSettling || pollCount >= 6) return;

    const timer = window.setTimeout(() => {
      setPollCount((c) => c + 1);
      void loadReceipt(true);
    }, 2500);
    return () => window.clearTimeout(timer);
  }, [receipt, pollCount, loadReceipt]);

  const handleCopyReceiptLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 1800);
    } catch {
      setCopiedLink(false);
    }
  };

  const dataTotal = receipt?.usage?.totals?.data;

  return (
    <div className="min-h-screen bg-canvas text-ink flex flex-col">
      <header className="sticky top-0 z-30 h-16 px-4 sm:px-6 lg:px-8 bg-surface/92 backdrop-blur-md border-b border-line flex items-center justify-between gap-4">
        <button
          type="button"
          onClick={() => onNavigate(storefrontOnly ? '/' : '/shop')}
          className="inline-flex items-center gap-2 text-xs font-medium text-ink-secondary hover:text-ink min-h-[40px]"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Storefront</span>
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void loadReceipt()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] text-xs font-medium text-ink-secondary bg-canvas border border-line rounded-lg lg:rounded-md hover:bg-surface-muted disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={onOpenThemePicker}
            className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] text-xs font-medium text-ink-secondary bg-canvas border border-line rounded-lg lg:rounded-md hover:bg-surface-muted"
          >
            <Palette className="w-3.5 h-3.5 text-accent" />
            <span className="hidden sm:inline">{currentTheme.name}</span>
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-3xl w-full mx-auto px-4 sm:px-6 py-8 space-y-6">
        {loading && !receipt ? (
          <div className="bg-surface border border-line rounded-2xl lg:rounded-md p-10 flex items-center justify-center gap-2 text-sm text-ink-muted">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>Loading your eSIM order receipt...</span>
          </div>
        ) : error ? (
          <div className="bg-danger-bg border border-danger-border rounded-2xl lg:rounded-md p-6 space-y-3 text-sm text-danger">
            <p className="font-semibold">Receipt unavailable</p>
            <p className="text-xs">{error}</p>
          </div>
        ) : receipt ? (
          <>
            {/* Order Confirmation Header */}
            <section className="bg-surface border border-line rounded-2xl lg:rounded-md p-6 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="space-y-1">
                  <div className="inline-flex items-center gap-2 text-xs font-semibold text-success">
                    {receipt.order.fulfillmentStatus === 'provisioned' ? (
                      <CheckCircle2 className="w-4 h-4" />
                    ) : (
                      <Wifi className="w-4 h-4 text-accent" />
                    )}
                    <span>
                      {receipt.order.fulfillmentStatus === 'provisioned'
                        ? 'Order Confirmed & eSIM Provisioned'
                        : receipt.order.fulfillmentStatus === 'failed'
                          ? 'Provisioning Issue'
                          : 'Order Received — Finalizing Provisioning'}
                    </span>
                  </div>
                  <h1 className="text-xl font-bold text-ink">{receipt.order.productName}</h1>
                  <p className="text-xs text-ink-muted font-mono">
                    Order {receipt.order.id} · {receipt.order.customerName} ({receipt.order.customerEmail})
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => void handleCopyReceiptLink()}
                  className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] text-xs font-medium text-ink-secondary bg-canvas border border-line rounded-lg lg:rounded-md hover:bg-surface-muted shrink-0"
                >
                  {copiedLink ? (
                    <Check className="w-3.5 h-3.5 text-success" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>{copiedLink ? 'Receipt Link Copied' : 'Copy Receipt Link'}</span>
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 border-t border-line-subtle pt-4 text-xs">
                <div>
                  <p className="text-[11px] text-ink-muted">Payment</p>
                  <p className="mt-0.5 font-semibold text-ink">
                    {receipt.order.paymentProvider === 'sandbox_demo'
                      ? 'Free Demo'
                      : `${(receipt.order.amountCents / 100).toFixed(2)} ${receipt.order.currency}`}
                  </p>
                  {receipt.order.paymentProvider === 'stripe' && (
                    <p
                      className={`text-[11px] ${
                        receipt.order.paymentStatus === 'paid'
                          ? 'text-success'
                          : receipt.order.paymentStatus === 'failed'
                            ? 'text-danger'
                            : 'text-warning'
                      }`}
                    >
                      {receipt.order.paymentStatus === 'paid'
                        ? 'Paid via Stripe'
                        : receipt.order.paymentStatus === 'failed'
                          ? 'Payment failed / expired'
                          : 'Confirming with Stripe…'}
                    </p>
                  )}
                </div>
                <div>
                  <p className="text-[11px] text-ink-muted">Variant</p>
                  <p className="mt-0.5 font-mono text-ink">{receipt.order.esimVariant}</p>
                </div>
                <div>
                  <p className="text-[11px] text-ink-muted">Plan Reference</p>
                  <p className="mt-0.5 font-mono text-ink">{receipt.order.planReference}</p>
                </div>
                <div>
                  <p className="text-[11px] text-ink-muted">ICCID</p>
                  <p className="mt-0.5 font-mono text-ink truncate">
                    {receipt.order.iccid || 'Pending'}
                  </p>
                </div>
              </div>

              {receipt.order.errorMessage && (
                <div className="bg-warning-bg border border-warning-border rounded-lg px-3.5 py-2.5 text-xs text-warning flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{receipt.order.errorMessage}</span>
                </div>
              )}
            </section>

            {/* QR Code & Install Links */}
            {receipt.installLinks && (
              <section className="bg-surface border border-line rounded-2xl lg:rounded-md p-6 space-y-4">
                <div>
                  <h2 className="text-sm font-semibold text-ink">eSIM QR Code &amp; Install Links</h2>
                  <p className="mt-0.5 text-xs text-ink-muted">
                    Bookmark this private receipt link to return to your QR code and live data usage anytime.
                  </p>
                </div>
                <QrCodeCanvas
                  activationCode={receipt.installLinks.activationCode}
                  esimVariant={receipt.installLinks.esimVariant}
                  installLinks={receipt.installLinks}
                />
              </section>
            )}

            {/* Live Data Usage */}
            {receipt.usage && (
              <section className="bg-surface border border-line rounded-2xl lg:rounded-md p-6 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-semibold text-ink">Live Data Usage</h2>
                    <p className="mt-0.5 text-xs text-ink-muted">
                      Real-time usage counters from Firsty for ICCID {receipt.usage.iccid}.
                    </p>
                  </div>
                </div>

                {dataTotal ? (
                  <DataUsageProgressBar
                    used={dataTotal.used}
                    total={dataTotal.total}
                    remaining={dataTotal.remaining}
                    unit={dataTotal.unit}
                    unlimited={dataTotal.unlimited}
                    label="Total Data Allowance"
                    sublabel={`${receipt.usage.packages.length} active package(s)`}
                  />
                ) : receipt.usage.packages.length > 0 ? (
                  <div className="space-y-3">
                    {receipt.usage.packages.map((pkg) => (
                      <DataUsageProgressBar
                        key={pkg.packageReference}
                        used={pkg.usage.used}
                        total={pkg.usage.total}
                        remaining={pkg.usage.remaining}
                        unit={pkg.usage.unit}
                        unlimited={pkg.usage.unlimited}
                        label={pkg.packageReference}
                        sublabel={pkg.type}
                      />
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-ink-secondary">
                    No active package usage reported yet. Refresh in a few seconds once provisioning finishes.
                  </p>
                )}
              </section>
            )}
          </>
        ) : null}
      </main>
    </div>
  );
}
