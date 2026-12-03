import { AlertTriangle } from 'lucide-react';

export const USAGE_ALERT_THRESHOLD_PERCENT = 90;

export function calculateUsagePercent(
  used: number,
  total: number,
  unlimited = false
): number | null {
  const safeUsed = Number.isFinite(used) ? Math.max(0, used) : 0;
  const safeTotal = Number.isFinite(total) ? Math.max(0, total) : 0;
  if (unlimited || safeTotal <= 0) return null;
  return Math.min(100, Math.max(0, (safeUsed / safeTotal) * 100));
}

export function isOverUsageThreshold(
  used: number,
  total: number,
  unlimited = false,
  threshold = USAGE_ALERT_THRESHOLD_PERCENT
): boolean {
  const pct = calculateUsagePercent(used, total, unlimited);
  return pct !== null && pct > threshold;
}

interface DataUsageProgressBarProps {
  used: number;
  total: number;
  remaining?: number;
  unit?: string;
  unlimited?: boolean;
  label?: string;
  sublabel?: string;
  compact?: boolean;
  alertThreshold?: number;
  forceAlert?: boolean;
  alertDetail?: string;
}

export function formatUsageAmount(value: number, unit?: string): string {
  const safeValue = Number.isFinite(value) ? Math.max(0, value) : 0;
  const normalizedUnit = (unit || 'mb').toLowerCase();

  if (normalizedUnit === 'mb') {
    if (safeValue >= 1024) {
      const gb = safeValue / 1024;
      const decimals = Number.isInteger(gb) ? 0 : 2;
      return `${gb.toLocaleString(undefined, { maximumFractionDigits: decimals })} GB`;
    }
    return `${safeValue.toLocaleString(undefined, { maximumFractionDigits: 1 })} MB`;
  }

  if (normalizedUnit === 'gb') {
    return `${safeValue.toLocaleString(undefined, { maximumFractionDigits: 2 })} GB`;
  }

  if (normalizedUnit === 'seconds' || normalizedUnit === 'sec') {
    const mins = safeValue / 60;
    return `${mins.toLocaleString(undefined, { maximumFractionDigits: 1 })} min`;
  }

  return `${safeValue.toLocaleString(undefined, { maximumFractionDigits: 1 })} ${normalizedUnit.toUpperCase()}`;
}

export function DataUsageProgressBar({
  used,
  total,
  remaining,
  unit = 'mb',
  unlimited = false,
  label,
  sublabel,
  compact = false,
  alertThreshold = USAGE_ALERT_THRESHOLD_PERCENT,
  forceAlert = false,
  alertDetail,
}: DataUsageProgressBarProps) {
  const safeUsed = Number.isFinite(used) ? Math.max(0, used) : 0;
  const safeTotal = Number.isFinite(total) ? Math.max(0, total) : 0;
  const safeRemaining =
    typeof remaining === 'number' && Number.isFinite(remaining)
      ? Math.max(0, remaining)
      : Math.max(0, safeTotal - safeUsed);

  const isUnlimited = unlimited || (safeTotal === 0 && safeUsed > 0);
  const hasAllowance = safeTotal > 0;
  const percent = hasAllowance
    ? Math.min(100, Math.max(0, (safeUsed / safeTotal) * 100))
    : 0;
  const displayPercent = Math.round(percent);
  const isCritical = forceAlert || (!isUnlimited && hasAllowance && percent > alertThreshold);

  const statusTone = isCritical
    ? {
        bar: 'bg-danger',
        text: 'text-danger',
        note: percent >= 100 ? 'Depleted' : `>${alertThreshold}% Alert`,
      }
    : !hasAllowance
      ? { bar: 'bg-line', text: 'text-ink-muted', note: '' }
      : percent >= 75
        ? { bar: 'bg-warning', text: 'text-warning', note: 'High usage' }
        : { bar: 'bg-accent', text: 'text-ink-secondary', note: '' };

  if (compact) {
    if (!hasAllowance && !isUnlimited) {
      return <span className="text-[11px] text-ink-muted">No active data</span>;
    }

    return (
      <div className="min-w-[136px] w-full max-w-[215px] space-y-1">
        <div className="flex items-baseline justify-between gap-2 font-mono text-[11px] tabular-nums">
          <span className={`truncate ${isCritical ? 'text-danger font-semibold' : 'text-ink'}`}>
            {isUnlimited
              ? `${formatUsageAmount(safeUsed, unit)} · Unl.`
              : `${formatUsageAmount(safeUsed, unit)} / ${formatUsageAmount(safeTotal, unit)}`}
          </span>
          {!isUnlimited && (
            <span
              className={`shrink-0 inline-flex items-center gap-1 ${
                isCritical ? 'font-bold text-danger' : `font-medium ${statusTone.text}`
              }`}
            >
              {isCritical && <AlertTriangle className="w-3 h-3 shrink-0" aria-hidden="true" />}
              <span>{displayPercent}%</span>
            </span>
          )}
        </div>
        <div
          className={`h-1.5 w-full rounded-full overflow-hidden ${
            isCritical ? 'bg-danger/20' : 'bg-surface-muted'
          }`}
          role="progressbar"
          aria-label={label || 'eSIM data usage'}
          aria-valuenow={isUnlimited ? undefined : displayPercent}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <div
            className={`h-full rounded-full transition-all duration-200 ${
              isUnlimited ? 'bg-accent/60 w-full' : statusTone.bar
            }`}
            style={isUnlimited ? undefined : { width: `${percent}%` }}
          />
        </div>
        {isCritical && (
          <p className="text-[10px] font-semibold text-danger truncate">
            {alertDetail || (percent >= 100 ? 'Data depleted (100%)' : `Exceeds ${alertThreshold}% threshold`)}
          </p>
        )}
      </div>
    );
  }

  return (
    <div
      className={`border rounded-lg lg:rounded-md p-3.5 space-y-2.5 ${
        isCritical
          ? 'border-danger-border bg-danger-bg/60'
          : 'border-line bg-surface'
      }`}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <div className="min-w-0">
          {label && (
            <p
              className={`text-xs font-mono truncate inline-flex items-center gap-1.5 ${
                isCritical ? 'font-semibold text-danger' : 'font-medium text-ink'
              }`}
            >
              {isCritical && <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />}
              <span className="truncate">{label}</span>
            </p>
          )}
          {sublabel && (
            <p className={`text-[11px] mt-0.5 ${isCritical ? 'text-danger/85' : 'text-ink-muted'}`}>
              {sublabel}
            </p>
          )}
        </div>

        <div className="flex items-baseline gap-2 font-mono text-xs tabular-nums shrink-0">
          {isUnlimited ? (
            <span className="text-ink">
              {formatUsageAmount(safeUsed, unit)} used · Unlimited
            </span>
          ) : hasAllowance ? (
            <>
              <span className={`font-medium ${isCritical ? 'text-danger font-semibold' : 'text-ink'}`}>
                {formatUsageAmount(safeUsed, unit)}
              </span>
              <span className={isCritical ? 'text-danger/70' : 'text-ink-muted'}>/</span>
              <span className={isCritical ? 'text-danger/90' : 'text-ink-secondary'}>
                {formatUsageAmount(safeTotal, unit)}
              </span>
              <span className="text-line" aria-hidden="true">
                ·
              </span>
              <span className={`${isCritical ? 'font-bold text-danger' : `font-medium ${statusTone.text}`}`}>
                {displayPercent}%{statusTone.note ? ` (${statusTone.note})` : ''}
              </span>
            </>
          ) : (
            <span className="text-ink-muted">No active allowance</span>
          )}
        </div>
      </div>

      <div
        className={`h-2 w-full rounded-full overflow-hidden ${
          isCritical ? 'bg-danger/20' : 'bg-surface-muted'
        }`}
        role="progressbar"
        aria-label={label || 'Package data usage'}
        aria-valuenow={isUnlimited ? undefined : displayPercent}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        <div
          className={`h-full rounded-full transition-all duration-200 ${
            isUnlimited ? 'bg-accent/60 w-full' : statusTone.bar
          }`}
          style={isUnlimited ? undefined : { width: `${percent}%` }}
        />
      </div>

      {hasAllowance && !isUnlimited && (
        <div
          className={`flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono tabular-nums ${
            isCritical ? 'text-danger font-medium' : 'text-ink-muted'
          }`}
        >
          <span>Consumed: {formatUsageAmount(safeUsed, unit)}</span>
          <span>Remaining: {formatUsageAmount(safeRemaining, unit)}</span>
        </div>
      )}
    </div>
  );
}
