import { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import {
  SANDBOX_PLAN_REFERENCE,
  type EsimVariantItem,
  type FirstyErrorPayload,
  type PackagePlan,
} from '../types/firsty';

interface PlanCatalogViewProps {
  packages: PackagePlan[];
  variants: EsimVariantItem[];
  loading: boolean;
  error: FirstyErrorPayload | null;
}

function formatAllowance(plan: PackagePlan): string {
  const a = plan.allowance;
  if (a?.unlimited) return 'Unlimited';
  if (a && typeof a.count === 'number') {
    const unit = a.unit.toLowerCase();
    if (unit === 'mb' && a.count >= 1024) {
      return `${(a.count / 1024).toFixed(a.count % 1024 === 0 ? 0 : 1)} GB`;
    }
    return `${a.count.toLocaleString()} ${a.unit.toUpperCase()}`;
  }
  if (typeof plan.capacityMb === 'number') {
    return plan.capacityMb >= 1024
      ? `${(plan.capacityMb / 1024).toFixed(plan.capacityMb % 1024 === 0 ? 0 : 1)} GB`
      : `${plan.capacityMb} MB`;
  }
  return '—';
}

function formatValidity(plan: PackagePlan): string {
  if (!plan.validity) return '—';
  if (plan.validity.unit === 'indefinite') return 'Indefinite';
  const unit = plan.validity.count === 1 ? plan.validity.unit : `${plan.validity.unit}s`;
  return `${plan.validity.count} ${unit}`;
}

export function PlanCatalogView({ packages, variants, loading, error }: PlanCatalogViewProps) {
  const [search, setSearch] = useState('');
  const [onlySandboxReady, setOnlySandboxReady] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return packages.filter((plan) => {
      if (onlySandboxReady && plan.planReference !== SANDBOX_PLAN_REFERENCE) {
        return false;
      }
      if (!q) return true;
      return (
        plan.planReference.toLowerCase().includes(q) ||
        plan.name.toLowerCase().includes(q) ||
        (plan.coverage?.regionName || '').toLowerCase().includes(q) ||
        (plan.coverage?.countryCodes || []).some((c) => c.toLowerCase().includes(q))
      );
    });
  }, [packages, search, onlySandboxReady]);

  return (
    <div className="space-y-6">
      {/* Available eSIM Variants */}
      <section className="bg-surface border border-line rounded-2xl lg:rounded-md overflow-hidden">
        <div className="px-5 py-3.5 border-b border-line flex items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-ink">Available eSIM Variants</h2>
            <p className="text-xs text-ink-muted mt-0.5">
              Live response from <code className="font-mono">GET /catalog/esim-variants</code>. Name one explicitly on every <code className="font-mono">POST /esims</code> order.
            </p>
          </div>
          <span className="text-xs font-mono text-ink-muted tabular-nums shrink-0">
            {variants.length} variants
          </span>
        </div>

        <div className="divide-y divide-line-subtle">
          {loading && variants.length === 0 ? (
            <div className="p-5">
              <div className="h-4 bg-surface-muted animate-pulse rounded w-1/2" />
            </div>
          ) : variants.length === 0 ? (
            <div className="p-5 text-xs text-ink-muted">No eSIM variants returned.</div>
          ) : (
            variants.map((v) => (
              <div
                key={v.esimVariant}
                className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
              >
                <div>
                  <span className="font-mono font-semibold text-ink">{v.esimVariant}</span>
                  <span className="mx-2 text-ink-muted">·</span>
                  <span className="font-medium text-ink-secondary">{v.name}</span>
                  {v.description && (
                    <span className="text-ink-muted"> — {v.description}</span>
                  )}
                </div>
                <div className="text-ink-muted font-mono whitespace-nowrap">
                  type: {v.type} · {v.local ? 'local' : 'roaming'}
                  {v.esimVariant === 'sandbox' ? ' · free test only' : ''}
                </div>
              </div>
            ))
          )}
        </div>
      </section>

      {error && (
        <div className="bg-danger-bg border border-danger-border rounded-xl lg:rounded-md p-4 text-sm text-danger">
          <p className="font-semibold">
            {error.title} (HTTP {error.status})
          </p>
          {error.detail && <p className="mt-1 text-xs opacity-90">{error.detail}</p>}
        </div>
      )}

      {/* Package Plans Catalog */}
      <section className="bg-surface border border-line rounded-2xl lg:rounded-md overflow-hidden">
        <div className="p-4 border-b border-line flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search plan ref, name, region, or country..."
              className="w-full min-h-[44px] rounded-xl lg:rounded-md border border-line bg-canvas pl-9 pr-3 py-2 text-sm text-ink placeholder:text-ink-muted focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
            />
          </div>

          <div className="flex items-center gap-1 p-1 bg-surface-muted rounded-xl lg:rounded-md self-start sm:self-auto">
            <button
              type="button"
              onClick={() => setOnlySandboxReady(false)}
              className={`px-3 py-1.5 min-h-[38px] lg:min-h-0 text-xs font-medium rounded-lg lg:rounded transition-colors whitespace-nowrap ${
                !onlySandboxReady
                  ? 'bg-surface text-ink shadow-xs'
                  : 'text-ink-muted hover:text-ink'
              }`}
            >
              All Plans ({packages.length})
            </button>
            <button
              type="button"
              onClick={() => setOnlySandboxReady(true)}
              className={`px-3 py-1.5 min-h-[38px] lg:min-h-0 text-xs font-medium rounded-lg lg:rounded transition-colors whitespace-nowrap ${
                onlySandboxReady
                  ? 'bg-surface text-ink shadow-xs'
                  : 'text-ink-muted hover:text-ink'
              }`}
            >
              Sandbox Compatible
            </button>
          </div>
        </div>

        {/* Mobile plan cards (< md) */}
        <div className="md:hidden divide-y divide-line-subtle">
          {loading && packages.length === 0 ? (
            <div className="p-5 space-y-3">
              <div className="h-4 bg-surface-muted animate-pulse rounded w-2/3" />
              <div className="h-4 bg-surface-muted animate-pulse rounded w-1/2" />
            </div>
          ) : filtered.length === 0 ? (
            <div className="p-8 text-center text-xs text-ink-muted">
              No plans matched your filter.
            </div>
          ) : (
            filtered.map((plan) => {
              const isSandboxPlan = plan.planReference === SANDBOX_PLAN_REFERENCE;
              const countries = plan.coverage?.countryCodes || [];
              return (
                <div
                  key={plan.planReference}
                  className={`p-4 space-y-1.5 ${isSandboxPlan ? 'bg-accent-soft' : ''}`}
                >
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="font-mono text-xs font-semibold text-ink">
                      {plan.planReference}
                    </span>
                    <span className="font-mono text-xs font-medium text-ink tabular-nums">
                      {formatAllowance(plan)} · {formatValidity(plan)}
                    </span>
                  </div>
                  <p className="text-xs text-ink-secondary">{plan.name}</p>
                  <div className="flex items-center justify-between gap-2 text-[11px] pt-0.5">
                    <span className="text-ink-muted">
                      {plan.coverage?.regionName || plan.countryCode || '—'}
                      {countries.length > 0 ? ` (${countries.length} countries)` : ''}
                    </span>
                    {isSandboxPlan ? (
                      <span className="font-medium text-success">Sandbox compatible</span>
                    ) : (
                      <span className="text-ink-muted">Real eSIMs only</span>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Desktop table (md+) */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-line bg-surface-muted/60 text-xs font-medium text-ink-muted">
                <th className="py-2.5 px-4">Plan Reference</th>
                <th className="py-2.5 px-4">Plan Name</th>
                <th className="py-2.5 px-4">Allowance</th>
                <th className="py-2.5 px-4">Validity</th>
                <th className="py-2.5 px-4">Coverage</th>
                <th className="py-2.5 px-4">Sandbox Support</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line-subtle text-xs">
              {loading && packages.length === 0 ? (
                Array.from({ length: 5 }).map((_, i) => (
                  <tr key={i}>
                    <td colSpan={6} className="py-3.5 px-4">
                      <div className="h-4 bg-surface-muted animate-pulse rounded w-2/3" />
                    </td>
                  </tr>
                ))
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 px-4 text-center text-ink-muted">
                    No plans matched your filter.
                  </td>
                </tr>
              ) : (
                filtered.map((plan) => {
                  const isSandboxPlan = plan.planReference === SANDBOX_PLAN_REFERENCE;
                  const countries = plan.coverage?.countryCodes || [];
                  return (
                    <tr
                      key={plan.planReference}
                      className={isSandboxPlan ? 'bg-accent-soft' : 'hover:bg-surface-muted/50'}
                    >
                      <td className="py-3 px-4 font-mono font-medium text-ink whitespace-nowrap">
                        {plan.planReference}
                      </td>
                      <td className="py-3 px-4 text-ink-secondary">{plan.name}</td>
                      <td className="py-3 px-4 font-mono tabular-nums text-ink whitespace-nowrap">
                        {formatAllowance(plan)}
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums text-ink-secondary whitespace-nowrap">
                        {formatValidity(plan)}
                      </td>
                      <td className="py-3 px-4 text-ink-secondary">
                        <span>{plan.coverage?.regionName || plan.countryCode || '—'}</span>
                        {countries.length > 0 && (
                          <span className="ml-1.5 font-mono text-[11px] text-ink-muted">
                            ({countries.length <= 4 ? countries.join(', ') : `${countries.length} countries`})
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        {isSandboxPlan ? (
                          <span className="font-medium text-success">Supported on sandbox eSIMs</span>
                        ) : (
                          <span className="text-ink-muted">Real eSIMs only</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
