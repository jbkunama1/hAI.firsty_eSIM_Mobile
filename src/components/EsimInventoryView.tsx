import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  ChevronRight,
  ExternalLink,
  Loader2,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import {
  ApiClientError,
  createEsimPackageOrder,
  fetchEsimDetail,
  fetchEsimInstallLinks,
  fetchEsimPackages,
  fetchEsimUsage,
} from '../lib/api';
import {
  SANDBOX_PLAN_REFERENCE,
  SANDBOX_VARIANT,
  TOP_UP_URL,
  type EsimDetail,
  type EsimInstallLinks,
  type EsimPackageItem,
  type EsimUsageData,
  type FirstyErrorPayload,
  type PackagePlan,
  type ProfileSummary,
} from '../types/firsty';
import {
  calculateUsagePercent,
  DataUsageProgressBar,
  formatUsageAmount,
  USAGE_ALERT_THRESHOLD_PERCENT,
} from './DataUsageProgressBar';
import { QrCodeCanvas } from './QrCodeCanvas';

interface EsimInventoryViewProps {
  profiles: ProfileSummary[];
  loading: boolean;
  error: FirstyErrorPayload | null;
  catalogPackages: PackagePlan[];
  selectedKey: { profileReference: string; esimReference: string } | null;
  onSelect: (profileReference: string, esimReference: string) => void;
  onRefreshProfiles: () => void;
}

function formatDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

interface EsimUsageRowState {
  loading: boolean;
  data: EsimUsageData | null;
  error: string | null;
}

function summarizeDataUsage(usage: EsimUsageData | null): {
  used: number;
  total: number;
  remaining: number;
  unit: string;
  unlimited: boolean;
  hasData: boolean;
} {
  if (!usage) {
    return { used: 0, total: 0, remaining: 0, unit: 'mb', unlimited: false, hasData: false };
  }

  const totalBucket = usage.totals?.data;
  if (totalBucket) {
    return {
      used: totalBucket.used ?? 0,
      total: totalBucket.total ?? 0,
      remaining:
        totalBucket.remaining ?? Math.max(0, (totalBucket.total ?? 0) - (totalBucket.used ?? 0)),
      unit: totalBucket.unit || 'mb',
      unlimited: Boolean(totalBucket.unlimited),
      hasData: true,
    };
  }

  const dataPackages = (usage.packages || []).filter((p) => p.type === 'data');
  if (dataPackages.length === 0) {
    return { used: 0, total: 0, remaining: 0, unit: 'mb', unlimited: false, hasData: false };
  }

  let used = 0;
  let total = 0;
  let remaining = 0;
  let unlimited = false;
  const unit = dataPackages[0].usage?.unit || 'mb';

  for (const pkg of dataPackages) {
    used += pkg.usage?.used ?? 0;
    total += pkg.usage?.total ?? 0;
    remaining +=
      pkg.usage?.remaining ?? Math.max(0, (pkg.usage?.total ?? 0) - (pkg.usage?.used ?? 0));
    if (pkg.usage?.unlimited) {
      unlimited = true;
    }
  }

  return { used, total, remaining, unit, unlimited, hasData: true };
}

interface PackageThresholdAlert {
  packageReference: string;
  percent: number;
  used: number;
  total: number;
  unit: string;
}

interface EsimUsageAlertSummary {
  exceedsThreshold: boolean;
  maxPercent: number | null;
  alertPackages: PackageThresholdAlert[];
}

function evaluateUsageAlerts(
  usage: EsimUsageData | null,
  threshold = USAGE_ALERT_THRESHOLD_PERCENT
): EsimUsageAlertSummary {
  if (!usage) {
    return { exceedsThreshold: false, maxPercent: null, alertPackages: [] };
  }

  const alertPackages: PackageThresholdAlert[] = [];
  let maxPercent: number | null = null;

  for (const pkg of usage.packages || []) {
    if (pkg.type && pkg.type.toLowerCase() !== 'data') continue;
    const used = pkg.usage?.used ?? 0;
    const total = pkg.usage?.total ?? 0;
    const unlimited = Boolean(pkg.usage?.unlimited);
    const pct = calculateUsagePercent(used, total, unlimited);
    if (pct !== null) {
      maxPercent = maxPercent === null ? pct : Math.max(maxPercent, pct);
      if (pct > threshold) {
        alertPackages.push({
          packageReference: pkg.packageReference,
          percent: pct,
          used,
          total,
          unit: pkg.usage?.unit || 'mb',
        });
      }
    }
  }

  const totalBucket = usage.totals?.data;
  if (totalBucket) {
    const pct = calculateUsagePercent(
      totalBucket.used ?? 0,
      totalBucket.total ?? 0,
      Boolean(totalBucket.unlimited)
    );
    if (pct !== null) {
      maxPercent = maxPercent === null ? pct : Math.max(maxPercent, pct);
      if (pct > threshold && alertPackages.length === 0) {
        alertPackages.push({
          packageReference: 'Combined Data',
          percent: pct,
          used: totalBucket.used ?? 0,
          total: totalBucket.total ?? 0,
          unit: totalBucket.unit || 'mb',
        });
      }
    }
  }

  return {
    exceedsThreshold: alertPackages.length > 0,
    maxPercent,
    alertPackages,
  };
}

export function EsimInventoryView({
  profiles,
  loading,
  error,
  catalogPackages,
  selectedKey,
  onSelect,
  onRefreshProfiles,
}: EsimInventoryViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [variantFilter, setVariantFilter] = useState<'all' | 'sandbox' | 'real'>('all');
  const [alertsOnly, setAlertsOnly] = useState(false);
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);

  const [detail, setDetail] = useState<EsimDetail | null>(null);
  const [installLinks, setInstallLinks] = useState<EsimInstallLinks | null>(null);
  const [packages, setPackages] = useState<EsimPackageItem[]>([]);
  const [usage, setUsage] = useState<EsimUsageData | null>(null);
  const [inspectorLoading, setInspectorLoading] = useState(false);
  const [inspectorError, setInspectorError] = useState<FirstyErrorPayload | null>(null);
  const [usageByEsim, setUsageByEsim] = useState<Record<string, EsimUsageRowState>>({});
  const [usageBatchLoading, setUsageBatchLoading] = useState(false);

  const [selectedPlanRef, setSelectedPlanRef] = useState(SANDBOX_PLAN_REFERENCE);
  const [txId, setTxId] = useState('');
  const [orderingPkg, setOrderingPkg] = useState(false);
  const [pkgSuccessMessage, setPkgSuccessMessage] = useState<string | null>(null);
  const [pkgError, setPkgError] = useState<FirstyErrorPayload | null>(null);
  const [paidPkgConfirmOpen, setPaidPkgConfirmOpen] = useState(false);

  const alertMapByEsim = useMemo(() => {
    const map: Record<string, EsimUsageAlertSummary> = {};
    for (const [esimRef, state] of Object.entries(usageByEsim)) {
      map[esimRef] = evaluateUsageAlerts(state.data);
    }
    return map;
  }, [usageByEsim]);

  const highUsageProfileCount = useMemo(() => {
    return profiles.filter((p) => {
      const ref = p.esim?.esimReference;
      return Boolean(ref && alertMapByEsim[ref]?.exceedsThreshold);
    }).length;
  }, [profiles, alertMapByEsim]);

  const filteredProfiles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return profiles.filter((p) => {
      const variant = p.esim?.esimVariant || '';
      if (variantFilter === 'sandbox' && variant !== SANDBOX_VARIANT) return false;
      if (variantFilter === 'real' && variant === SANDBOX_VARIANT) return false;
      if (alertsOnly) {
        const ref = p.esim?.esimReference;
        if (!ref || !alertMapByEsim[ref]?.exceedsThreshold) return false;
      }
      if (!q) return true;
      return (
        p.profileReference.toLowerCase().includes(q) ||
        (p.externalProfileId || '').toLowerCase().includes(q) ||
        (p.esim?.iccid || '').toLowerCase().includes(q) ||
        (p.esim?.esimReference || '').toLowerCase().includes(q) ||
        variant.toLowerCase().includes(q)
      );
    });
  }, [profiles, searchQuery, variantFilter, alertsOnly, alertMapByEsim]);

  const loadInspector = useCallback(
    async (profileReference: string, esimReference: string) => {
      setInspectorLoading(true);
      setInspectorError(null);
      setPkgError(null);
      setPkgSuccessMessage(null);
      try {
        const [detailData, installLinksData, pkgData, usageData] = await Promise.all([
          fetchEsimDetail(profileReference, esimReference),
          fetchEsimInstallLinks(profileReference, esimReference),
          fetchEsimPackages(profileReference, esimReference),
          fetchEsimUsage(profileReference, esimReference),
        ]);
        setDetail(detailData);
        setInstallLinks(installLinksData);
        setPackages(pkgData);
        setUsage(usageData);
        setUsageByEsim((prev) => ({
          ...prev,
          [esimReference]: { loading: false, data: usageData, error: null },
        }));
        if (detailData.esimVariant === SANDBOX_VARIANT) {
          setSelectedPlanRef(SANDBOX_PLAN_REFERENCE);
        } else if (catalogPackages.length > 0) {
          setSelectedPlanRef(catalogPackages[0].planReference);
        }
      } catch (err) {
        if (err instanceof ApiClientError) {
          setInspectorError(err.payload);
        } else {
          setInspectorError({
            status: 500,
            title: 'Failed to load eSIM details',
            detail: err instanceof Error ? err.message : 'Unexpected error',
          });
        }
      } finally {
        setInspectorLoading(false);
      }
    },
    [catalogPackages]
  );

  const fetchAllEsimsUsage = useCallback(async (profileList: ProfileSummary[]) => {
    const targets = profileList
      .filter((p) => Boolean(p.esim?.esimReference))
      .map((p) => ({
        profileReference: p.profileReference,
        esimReference: p.esim.esimReference,
      }));

    if (targets.length === 0) {
      setUsageByEsim({});
      return;
    }

    setUsageBatchLoading(true);
    setUsageByEsim((prev) => {
      const next: Record<string, EsimUsageRowState> = { ...prev };
      for (const t of targets) {
        next[t.esimReference] = {
          loading: true,
          data: prev[t.esimReference]?.data ?? null,
          error: null,
        };
      }
      return next;
    });

    const BATCH_SIZE = 5;
    for (let i = 0; i < targets.length; i += BATCH_SIZE) {
      const batch = targets.slice(i, i + BATCH_SIZE);
      await Promise.all(
        batch.map(async (target) => {
          try {
            const data = await fetchEsimUsage(target.profileReference, target.esimReference);
            setUsageByEsim((prev) => ({
              ...prev,
              [target.esimReference]: { loading: false, data, error: null },
            }));
          } catch (err) {
            const message =
              err instanceof ApiClientError
                ? err.payload.title
                : err instanceof Error
                  ? err.message
                  : 'Usage unavailable';
            setUsageByEsim((prev) => ({
              ...prev,
              [target.esimReference]: { loading: false, data: null, error: message },
            }));
          }
        })
      );
    }

    setUsageBatchLoading(false);
  }, []);

  useEffect(() => {
    void fetchAllEsimsUsage(profiles);
  }, [profiles, fetchAllEsimsUsage]);

  useEffect(() => {
    if (selectedKey) {
      void loadInspector(selectedKey.profileReference, selectedKey.esimReference);
    } else if (profiles.length > 0 && profiles[0].esim) {
      onSelect(profiles[0].profileReference, profiles[0].esim.esimReference);
    } else {
      setDetail(null);
      setInstallLinks(null);
      setPackages([]);
      setUsage(null);
    }
  }, [selectedKey, profiles, loadInspector, onSelect]);

  const isSelectedSandbox = detail?.esimVariant === SANDBOX_VARIANT;

  const submitPackageOrder = async (confirmPaidOrder: boolean) => {
    if (!detail) return;
    setOrderingPkg(true);
    setPkgError(null);
    setPkgSuccessMessage(null);
    setPaidPkgConfirmOpen(false);
    try {
      const res = await createEsimPackageOrder(detail.profileReference, detail.esimReference, {
        planReference: isSelectedSandbox ? SANDBOX_PLAN_REFERENCE : selectedPlanRef,
        externalTransactionId: txId.trim() || undefined,
        confirmPaidOrder,
      });
      setTxId('');
      setPkgSuccessMessage(
        res.isSandbox
          ? `Attached ${res.data.planReference} (${res.data.packageReference}) to this sandbox eSIM. Reminder: sandbox eSIMs cannot be installed on a phone and provide no real mobile data.`
          : `Attached ${res.data.planReference} (${res.data.packageReference}) successfully.`
      );
      await loadInspector(detail.profileReference, detail.esimReference);
    } catch (err) {
      if (err instanceof ApiClientError) {
        setPkgError(err.payload);
      } else {
        setPkgError({
          status: 500,
          title: 'Package order failed',
          detail: err instanceof Error ? err.message : 'Unexpected error',
        });
      }
    } finally {
      setOrderingPkg(false);
    }
  };

  const handlePackageFormSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!detail) return;
    if (!isSelectedSandbox) {
      setPaidPkgConfirmOpen(true);
      return;
    }
    void submitPackageOrder(false);
  };

  const handleSelectProfile = (profileReference: string, esimReference: string, openMobile = false) => {
    onSelect(profileReference, esimReference);
    if (openMobile) {
      setMobileSheetOpen(true);
    }
  };

  const inspectorBody = !selectedKey ? (
    <div className="py-12 text-center text-sm text-ink-muted">
      Select a profile to inspect its QR code, install links, active packages, and live usage.
    </div>
  ) : inspectorLoading ? (
    <div className="py-12 flex items-center justify-center gap-2 text-sm text-ink-muted">
      <Loader2 className="w-4 h-4 animate-spin" />
      <span>Loading eSIM details, install links, and usage...</span>
    </div>
  ) : inspectorError ? (
    <div className="bg-danger-bg border border-danger-border rounded-lg lg:rounded-md p-4 text-xs text-danger">
      <p className="font-semibold">
        {inspectorError.title} (HTTP {inspectorError.status})
      </p>
      {inspectorError.detail && <p className="mt-1">{inspectorError.detail}</p>}
    </div>
  ) : detail ? (
    <div className="space-y-6">
      <div className="border-b border-line pb-4 flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h2 className="text-base font-semibold text-ink truncate">
            {detail.externalProfileId || detail.profileReference}
          </h2>
          <p className="mt-1 text-xs text-ink-muted font-mono tabular-nums break-all">
            ICCID {detail.iccid} · {detail.esimVariant || 'none'} · {detail.lifecycleStatus}
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadInspector(detail.profileReference, detail.esimReference)}
          className="text-xs font-medium text-accent hover:underline whitespace-nowrap shrink-0 min-h-[40px] lg:min-h-0"
        >
          Refresh usage
        </button>
      </div>

      <QrCodeCanvas
        activationCode={detail.activationCode}
        esimVariant={detail.esimVariant}
        installLinks={installLinks}
        compact
      />

      {/* Real-time Usage section */}
      {(() => {
        const inspectorAlerts = evaluateUsageAlerts(usage);
        return (
          <div className="border-t border-line pt-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <h3 className="text-xs font-semibold text-ink">Real-Time Data Usage</h3>
                {inspectorAlerts.exceedsThreshold && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-danger">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    <span>&gt;{USAGE_ALERT_THRESHOLD_PERCENT}% Alert</span>
                  </span>
                )}
              </div>
              <span className="text-[11px] font-mono text-ink-muted truncate">
                /esims/{detail.esimReference}/usage
              </span>
            </div>

            {inspectorAlerts.exceedsThreshold && (
              <div
                role="alert"
                className="bg-danger-bg border border-danger-border rounded-lg lg:rounded-md px-3.5 py-2.5 text-xs text-danger flex items-start gap-2.5"
              >
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <div className="space-y-0.5 min-w-0">
                  <p className="font-semibold">
                    High Consumption Alert (&gt;{USAGE_ALERT_THRESHOLD_PERCENT}% threshold exceeded)
                  </p>
                  <p className="text-[11px] opacity-90">
                    {inspectorAlerts.alertPackages
                      .map(
                        (a) =>
                          `${a.packageReference}: ${Math.round(a.percent)}% (${formatUsageAmount(a.used, a.unit)} / ${formatUsageAmount(a.total, a.unit)})`
                      )
                      .join(' · ')}
                  </p>
                </div>
              </div>
            )}

            {usage && (usage.totals?.data || (usage.packages && usage.packages.length > 0)) ? (
              <div className="space-y-3">
                {usage.totals?.data && (usage.packages?.length ?? 0) > 1 && (
                  <DataUsageProgressBar
                    used={usage.totals.data.used}
                    total={usage.totals.data.total}
                    remaining={usage.totals.data.remaining}
                    unit={usage.totals.data.unit || 'mb'}
                    unlimited={Boolean(usage.totals.data.unlimited)}
                    label="Total Combined Data"
                    sublabel={`Aggregated across ${usage.packages.length} active packages`}
                    alertThreshold={USAGE_ALERT_THRESHOLD_PERCENT}
                  />
                )}

                {usage.packages.map((entry) => {
                  const total = entry.usage?.total || 0;
                  const used = entry.usage?.used || 0;
                  const remaining = entry.usage?.remaining ?? Math.max(0, total - used);
                  return (
                    <DataUsageProgressBar
                      key={entry.packageReference}
                      used={used}
                      total={total}
                      remaining={remaining}
                      unit={entry.usage?.unit || 'mb'}
                      unlimited={Boolean(entry.usage?.unlimited)}
                      label={entry.packageReference}
                      alertThreshold={USAGE_ALERT_THRESHOLD_PERCENT}
                      sublabel={
                        entry.externalTransactionId
                          ? `Type: ${entry.type} · Tx: ${entry.externalTransactionId}`
                          : `Type: ${entry.type}`
                      }
                    />
                  );
                })}
              </div>
            ) : (
              <p className="text-xs text-ink-muted">
                No active usage reported yet. Attach a package below to see allowance counters.
              </p>
            )}
          </div>
        );
      })()}

      {/* Active packages list */}
      <div className="border-t border-line pt-5 space-y-3">
        <h3 className="text-xs font-semibold text-ink">Packages on This eSIM</h3>
        {packages.length === 0 ? (
          <p className="text-xs text-ink-muted">No packages attached to this eSIM yet.</p>
        ) : (
          <div className="divide-y divide-line-subtle border border-line rounded-lg lg:rounded-md overflow-hidden">
            {packages.map((pkg) => {
              const matchedUsage = usage?.packages?.find(
                (u) => u.packageReference === pkg.packageReference
              );
              const pkgPct =
                matchedUsage && (!matchedUsage.type || matchedUsage.type.toLowerCase() === 'data')
                  ? calculateUsagePercent(
                      matchedUsage.usage?.used ?? 0,
                      matchedUsage.usage?.total ?? 0,
                      Boolean(matchedUsage.usage?.unlimited)
                    )
                  : null;
              const pkgAlert = pkgPct !== null && pkgPct > USAGE_ALERT_THRESHOLD_PERCENT;
              return (
                <div
                  key={pkg.packageReference}
                  className={`px-3.5 py-2.5 text-xs ${
                    pkgAlert ? 'bg-danger-bg/60 border-l-4 border-l-danger' : 'bg-canvas'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className={`font-mono font-medium ${pkgAlert ? 'text-danger' : 'text-ink'}`}>
                      {pkg.planReference}
                    </span>
                    <div className="flex items-center gap-2 shrink-0">
                      {pkgAlert && pkgPct !== null && (
                        <span className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-danger">
                          <AlertTriangle className="w-3 h-3 shrink-0" />
                          <span>{Math.round(pkgPct)}% used</span>
                        </span>
                      )}
                      <span className={pkgAlert ? 'text-danger font-medium' : 'text-ink-secondary'}>
                        {pkg.status}
                      </span>
                    </div>
                  </div>
                  <div
                    className={`mt-1 text-[11px] font-mono tabular-nums ${
                      pkgAlert ? 'text-danger/85' : 'text-ink-muted'
                    }`}
                  >
                    {pkg.packageReference} · Expires {formatDate(pkg.expiresAt)}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Attach new package form */}
      <div className="border-t border-line pt-5 space-y-3">
        <h3 className="text-xs font-semibold text-ink">Attach Package</h3>

        {detail.lifecycleStatus === 'terminated' ? (
          <p className="text-xs text-danger">
            This eSIM is terminated and cannot accept new packages.
          </p>
        ) : (
          <form onSubmit={handlePackageFormSubmit} className="space-y-3">
            {isSelectedSandbox ? (
              <div className="text-xs text-ink-secondary space-y-2">
                <p>
                  Plan locked to{' '}
                  <code className="font-mono font-medium text-ink">{SANDBOX_PLAN_REFERENCE}</code>{' '}
                  (50 GB / 30 days) — other test plans cannot be ordered on sandbox eSIMs yet.
                </p>
                <p className="text-warning">
                  Reminder: this is a sandbox eSIM that will not work on a phone. Add credit at{' '}
                  <a
                    href={TOP_UP_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-semibold underline underline-offset-2"
                  >
                    <span>Firsty Billing</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>{' '}
                  to unlock real eSIMs.
                </p>
              </div>
            ) : (
              <div>
                <label
                  htmlFor="select-plan-ref"
                  className="block text-xs font-medium text-ink-secondary mb-1"
                >
                  Package Plan Reference
                </label>
                <select
                  id="select-plan-ref"
                  value={selectedPlanRef}
                  onChange={(e) => setSelectedPlanRef(e.target.value)}
                  className="w-full min-h-[44px] rounded-lg lg:rounded-md border border-line bg-canvas px-3 py-2 text-xs text-ink focus:border-accent focus:outline-none"
                >
                  {catalogPackages.map((plan) => (
                    <option key={plan.planReference} value={plan.planReference}>
                      {plan.planReference} — {plan.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={txId}
                onChange={(e) => setTxId(e.target.value)}
                placeholder="Optional external transaction ID"
                maxLength={255}
                className="flex-1 min-h-[44px] rounded-lg lg:rounded-md border border-line bg-canvas px-3 py-2 text-xs text-ink placeholder:text-ink-muted focus:border-accent focus:outline-none"
              />
              <button
                type="submit"
                disabled={orderingPkg}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 min-h-[44px] text-xs font-medium text-accent-fg bg-accent hover:bg-accent-hover disabled:opacity-45 rounded-lg lg:rounded-md whitespace-nowrap"
              >
                {orderingPkg && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>
                  {isSelectedSandbox
                    ? `Order ${SANDBOX_PLAN_REFERENCE}`
                    : 'Order Paid Package'}
                </span>
              </button>
            </div>

            {pkgSuccessMessage && (
              <p className="text-xs text-success bg-success-bg border border-success-border rounded-md px-3 py-2">
                {pkgSuccessMessage}
              </p>
            )}

            {pkgError && (
              <div className="text-xs text-danger bg-danger-bg border border-danger-border rounded-md px-3 py-2">
                <p className="font-semibold">
                  {pkgError.title} (HTTP {pkgError.status})
                </p>
                {pkgError.detail && <p className="mt-0.5">{pkgError.detail}</p>}
                {pkgError.requestId && (
                  <p className="mt-0.5 font-mono text-[11px] opacity-80">
                    Request ID: {pkgError.requestId}
                  </p>
                )}
              </div>
            )}
          </form>
        )}
      </div>
    </div>
  ) : null;

  return (
    <div className="space-y-5 lg:space-y-6">
      {/* Toolbar */}
      <div className="bg-surface border border-line rounded-2xl lg:rounded-md p-4 flex flex-col md:flex-row md:items-center justify-between gap-3.5">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search ICCID, profile ref, or customer ID..."
            className="w-full min-h-[44px] rounded-xl lg:rounded-md border border-line bg-canvas pl-9 pr-3 py-2 text-sm text-ink placeholder:text-ink-muted focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
          />
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <div className="flex items-center gap-1 p-1 bg-surface-muted rounded-xl lg:rounded-md">
            {(
              [
                ['all', 'All'],
                ['sandbox', 'Sandbox'],
                ['real', 'Real'],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => setVariantFilter(val)}
                className={`px-3 py-1.5 min-h-[38px] lg:min-h-0 text-xs font-medium rounded-lg lg:rounded transition-colors whitespace-nowrap ${
                  variantFilter === val
                    ? 'bg-surface text-ink shadow-xs'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setAlertsOnly((prev) => !prev)}
            aria-pressed={alertsOnly}
            className={`inline-flex items-center gap-1.5 px-3 py-2 min-h-[44px] lg:min-h-0 text-xs font-medium rounded-xl lg:rounded-md border transition-colors whitespace-nowrap ${
              alertsOnly
                ? 'bg-danger text-white border-danger'
                : highUsageProfileCount > 0
                  ? 'bg-danger-bg text-danger border-danger-border hover:opacity-90'
                  : 'bg-surface text-ink-secondary border-line hover:bg-surface-muted'
            }`}
          >
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            <span>
              Alerts (&gt;{USAGE_ALERT_THRESHOLD_PERCENT}%)
              {highUsageProfileCount > 0 ? ` · ${highUsageProfileCount}` : ''}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              void fetchAllEsimsUsage(profiles);
              if (selectedKey) {
                void loadInspector(selectedKey.profileReference, selectedKey.esimReference);
              }
            }}
            disabled={usageBatchLoading || profiles.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[44px] lg:min-h-0 text-xs font-medium text-ink-secondary bg-surface border border-line rounded-xl lg:rounded-md hover:bg-surface-muted disabled:opacity-50 whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${usageBatchLoading ? 'animate-spin' : ''}`} />
            <span>Refresh Usage</span>
          </button>

          <button
            type="button"
            onClick={onRefreshProfiles}
            className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[44px] lg:min-h-0 text-xs font-medium text-ink-secondary bg-surface border border-line rounded-xl lg:rounded-md hover:bg-surface-muted whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Reload</span>
          </button>
        </div>
      </div>

      {highUsageProfileCount > 0 && (
        <div
          role="alert"
          className="bg-danger-bg border border-danger-border rounded-xl lg:rounded-md px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-danger"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span className="font-medium">
              Consumption Alert: {highUsageProfileCount}{' '}
              {highUsageProfileCount === 1 ? 'eSIM has' : 'eSIMs have'} a data package exceeding{' '}
              {USAGE_ALERT_THRESHOLD_PERCENT}% usage.
            </span>
          </div>
          <button
            type="button"
            onClick={() => setAlertsOnly((prev) => !prev)}
            className="px-3 py-1.5 min-h-[34px] text-xs font-semibold rounded-md border border-danger-border bg-surface text-danger hover:bg-danger hover:text-white transition-colors whitespace-nowrap shrink-0"
          >
            {alertsOnly ? 'Show All eSIMs' : 'Filter Alerts Only'}
          </button>
        </div>
      )}

      {error && (
        <div className="bg-danger-bg border border-danger-border rounded-xl lg:rounded-md p-4 text-sm text-danger">
          <p className="font-semibold">
            {error.title} (HTTP {error.status})
          </p>
          {error.detail && <p className="mt-1 text-xs opacity-90">{error.detail}</p>}
        </div>
      )}

      {/* Mobile & Tablet Touch Card List (< xl) */}
      <section className="xl:hidden space-y-3">
        <div className="flex items-center justify-between px-1">
          <h2 className="text-sm font-semibold text-ink">Ordered Profiles</h2>
          <span className="text-xs text-ink-muted font-mono tabular-nums">
            {filteredProfiles.length} eSIMs
          </span>
        </div>

        {loading && profiles.length === 0 ? (
          <div className="space-y-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="bg-surface border border-line rounded-2xl p-4 space-y-2.5">
                <div className="h-4 w-40 bg-surface-muted animate-pulse rounded" />
                <div className="h-3 w-52 bg-surface-muted animate-pulse rounded" />
                <div className="h-2 w-full bg-surface-muted animate-pulse rounded-full" />
              </div>
            ))}
          </div>
        ) : filteredProfiles.length === 0 ? (
          <div className="bg-surface border border-line rounded-2xl p-8 text-center text-sm text-ink-muted">
            No matching eSIMs found on this Firsty test account.
          </div>
        ) : (
          <div className="space-y-3">
            {filteredProfiles.map((profile) => {
              const esim = profile.esim;
              const rowUsageState = esim?.esimReference ? usageByEsim[esim.esimReference] : undefined;
              const rowSummary = summarizeDataUsage(rowUsageState?.data ?? null);
              const rowAlert = esim?.esimReference ? alertMapByEsim[esim.esimReference] : undefined;
              const isHighUsage = Boolean(rowAlert?.exceedsThreshold);
              const firstAlertPkg = rowAlert?.alertPackages[0];
              return (
                <button
                  key={profile.profileReference}
                  type="button"
                  onClick={() =>
                    esim && handleSelectProfile(profile.profileReference, esim.esimReference, true)
                  }
                  className={`w-full text-left border rounded-2xl p-4 active:scale-[0.99] transition-all space-y-3 ${
                    isHighUsage
                      ? 'bg-danger-bg/50 border-danger-border hover:bg-danger-bg/75'
                      : 'bg-surface border-line hover:bg-surface-muted/40'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p
                        className={`text-sm font-semibold truncate ${
                          isHighUsage ? 'text-danger' : 'text-ink'
                        }`}
                      >
                        {profile.externalProfileId || 'Unnamed profile'}
                      </p>
                      <p className="mt-0.5 font-mono text-[11px] text-ink-muted tabular-nums">
                        {esim?.iccid || profile.profileReference} · {esim?.esimVariant || 'none'}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {isHighUsage ? (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-danger">
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                          <span>&gt;{USAGE_ALERT_THRESHOLD_PERCENT}%</span>
                        </span>
                      ) : (
                        <span
                          className={`text-xs font-medium ${
                            esim?.lifecycleStatus === 'active'
                              ? 'text-success'
                              : esim?.lifecycleStatus === 'terminated'
                                ? 'text-danger'
                                : 'text-ink-secondary'
                          }`}
                        >
                          {esim?.lifecycleStatus || '—'}
                        </span>
                      )}
                      <ChevronRight className="w-4 h-4 text-ink-muted" />
                    </div>
                  </div>

                  <div>
                    {rowUsageState?.loading && !rowUsageState.data ? (
                      <div className="space-y-1.5">
                        <div className="h-3 bg-surface-muted animate-pulse rounded w-28" />
                        <div className="h-1.5 bg-surface-muted animate-pulse rounded-full w-full" />
                      </div>
                    ) : rowUsageState?.error && !rowUsageState.data ? (
                      <span className="text-xs text-danger">Usage unavailable</span>
                    ) : (
                      <DataUsageProgressBar
                        used={rowSummary.used}
                        total={rowSummary.total}
                        remaining={rowSummary.remaining}
                        unit={rowSummary.unit}
                        unlimited={rowSummary.unlimited}
                        label={`Data usage for ${profile.externalProfileId || profile.profileReference}`}
                        alertThreshold={USAGE_ALERT_THRESHOLD_PERCENT}
                        forceAlert={isHighUsage}
                        alertDetail={
                          firstAlertPkg
                            ? `${firstAlertPkg.packageReference}: ${Math.round(firstAlertPkg.percent)}% used`
                            : undefined
                        }
                        compact
                      />
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* Desktop 2-column split (xl+) */}
      <div className="hidden xl:grid xl:grid-cols-12 gap-6 items-start">
        <section className="xl:col-span-6 bg-surface border border-line rounded-md overflow-hidden">
          <div className="px-5 py-3.5 border-b border-line flex items-center justify-between">
            <h2 className="text-sm font-semibold text-ink">Ordered Profiles</h2>
            <span className="text-xs text-ink-muted font-mono tabular-nums">
              {filteredProfiles.length} shown
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-line bg-surface-muted/60 text-xs font-medium text-ink-muted">
                  <th className="py-2.5 px-4">Customer / Profile</th>
                  <th className="py-2.5 px-4">ICCID</th>
                  <th className="py-2.5 px-4">Data Usage</th>
                  <th className="py-2.5 px-4">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line-subtle text-xs">
                {loading && profiles.length === 0 ? (
                  Array.from({ length: 4 }).map((_, i) => (
                    <tr key={i}>
                      <td colSpan={4} className="py-3.5 px-4">
                        <div className="h-4 bg-surface-muted animate-pulse rounded w-3/4" />
                      </td>
                    </tr>
                  ))
                ) : filteredProfiles.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-10 px-4 text-center text-ink-muted">
                      No matching eSIMs found on this Firsty test account.
                    </td>
                  </tr>
                ) : (
                  filteredProfiles.map((profile) => {
                    const esim = profile.esim;
                    const isSelected =
                      selectedKey?.profileReference === profile.profileReference &&
                      selectedKey?.esimReference === esim?.esimReference;
                    const rowUsageState = esim?.esimReference
                      ? usageByEsim[esim.esimReference]
                      : undefined;
                    const rowSummary = summarizeDataUsage(rowUsageState?.data ?? null);
                    const rowAlert = esim?.esimReference
                      ? alertMapByEsim[esim.esimReference]
                      : undefined;
                    const isHighUsage = Boolean(rowAlert?.exceedsThreshold);
                    const firstAlertPkg = rowAlert?.alertPackages[0];
                    return (
                      <tr
                        key={profile.profileReference}
                        onClick={() =>
                          esim && handleSelectProfile(profile.profileReference, esim.esimReference)
                        }
                        className={`cursor-pointer transition-colors ${
                          isHighUsage
                            ? isSelected
                              ? 'bg-danger-bg border-l-4 border-l-danger'
                              : 'bg-danger-bg/55 hover:bg-danger-bg/85 border-l-4 border-l-danger'
                            : isSelected
                              ? 'bg-accent-soft'
                              : 'hover:bg-surface-muted/50'
                        }`}
                      >
                        <td className="py-3 px-4 align-top">
                          <div
                            className={`font-medium truncate max-w-[170px] ${
                              isHighUsage ? 'text-danger font-semibold' : 'text-ink'
                            }`}
                          >
                            {profile.externalProfileId || 'Unnamed profile'}
                          </div>
                          <div className="mt-0.5 font-mono text-[11px] text-ink-muted tabular-nums">
                            {profile.profileReference}
                            {esim?.esimVariant ? ` · ${esim.esimVariant}` : ''}
                          </div>
                        </td>
                        <td className="py-3 px-4 align-top font-mono text-[11px] text-ink-secondary tabular-nums whitespace-nowrap">
                          {esim?.iccid || '—'}
                        </td>
                        <td className="py-3 px-4 align-top">
                          {rowUsageState?.loading && !rowUsageState.data ? (
                            <div className="space-y-1.5 w-32 pt-0.5">
                              <div className="h-3 bg-surface-muted animate-pulse rounded w-24" />
                              <div className="h-1.5 bg-surface-muted animate-pulse rounded-full w-full" />
                            </div>
                          ) : rowUsageState?.error && !rowUsageState.data ? (
                            <span className="text-[11px] text-danger" title={rowUsageState.error}>
                              Usage unavailable
                            </span>
                          ) : (
                            <DataUsageProgressBar
                              used={rowSummary.used}
                              total={rowSummary.total}
                              remaining={rowSummary.remaining}
                              unit={rowSummary.unit}
                              unlimited={rowSummary.unlimited}
                              label={`Data usage for ${profile.externalProfileId || profile.profileReference}`}
                              alertThreshold={USAGE_ALERT_THRESHOLD_PERCENT}
                              forceAlert={isHighUsage}
                              alertDetail={
                                firstAlertPkg
                                  ? `${firstAlertPkg.packageReference}: ${Math.round(firstAlertPkg.percent)}% used`
                                  : undefined
                              }
                              compact
                            />
                          )}
                        </td>
                        <td className="py-3 px-4 align-top whitespace-nowrap">
                          {isHighUsage ? (
                            <div className="inline-flex items-center gap-1 font-semibold text-danger">
                              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                              <span>&gt;{USAGE_ALERT_THRESHOLD_PERCENT}% Usage</span>
                            </div>
                          ) : (
                            <div
                              className={`font-medium ${
                                esim?.lifecycleStatus === 'active'
                                  ? 'text-success'
                                  : esim?.lifecycleStatus === 'terminated'
                                    ? 'text-danger'
                                    : 'text-ink-secondary'
                              }`}
                            >
                              {esim?.lifecycleStatus || '—'}
                            </div>
                          )}
                          <div className="text-[11px] text-ink-muted">
                            {isHighUsage ? esim?.lifecycleStatus || '—' : esim?.status || '—'}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>

        <section className="xl:col-span-6 bg-surface border border-line rounded-md p-6">
          {inspectorBody}
        </section>
      </div>

      {/* Mobile Slide-Up Bottom Sheet Inspector (< xl) */}
      {mobileSheetOpen && (
        <div
          className="xl:hidden fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-end"
          role="dialog"
          aria-modal="true"
          aria-label="eSIM Details"
          onClick={() => setMobileSheetOpen(false)}
        >
          <div
            className="bg-surface border-t border-line rounded-t-3xl w-full max-h-[88vh] flex flex-col pb-safe"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 pt-3 pb-2 border-b border-line shrink-0">
              <div className="w-10 h-1.5 bg-line rounded-full mx-auto mb-2.5" aria-hidden="true" />
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-ink">eSIM Inspector</span>
                <button
                  type="button"
                  onClick={() => setMobileSheetOpen(false)}
                  aria-label="Close eSIM inspector"
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center text-ink-muted hover:text-ink rounded-lg hover:bg-surface-muted"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>
            <div className="p-5 overflow-y-auto flex-1">{inspectorBody}</div>
          </div>
        </div>
      )}

      {/* Paid package confirmation modal */}
      {paidPkgConfirmOpen && detail && (
        <div
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="paid-pkg-title"
        >
          <div className="bg-surface border border-line rounded-t-3xl sm:rounded-md max-w-md w-full p-6 space-y-4 pb-safe">
            <div className="w-10 h-1.5 bg-line rounded-full mx-auto sm:hidden" aria-hidden="true" />
            <h3 id="paid-pkg-title" className="text-base font-semibold text-ink">
              Confirm paid package order
            </h3>
            <p className="text-sm text-ink-secondary leading-relaxed">
              Ordering <code className="font-mono text-ink">{selectedPlanRef}</code> on real eSIM{' '}
              <code className="font-mono text-ink">{detail.iccid}</code> will charge your Firsty account balance.
            </p>
            <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setPaidPkgConfirmOpen(false)}
                className="px-4 py-2.5 min-h-[44px] text-xs font-medium text-ink-secondary bg-surface border border-line rounded-lg lg:rounded-md hover:bg-surface-muted whitespace-nowrap"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void submitPackageOrder(true)}
                className="px-4 py-2.5 min-h-[44px] text-xs font-medium text-white bg-red-700 hover:bg-red-800 rounded-lg lg:rounded-md whitespace-nowrap"
              >
                Confirm &amp; Charge Balance
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
