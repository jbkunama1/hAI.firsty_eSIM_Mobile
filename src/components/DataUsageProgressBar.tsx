interface DataUsageProgressBarProps {
  used: number;
  total: number;
  remaining?: number;
  unit?: string;
  unlimited?: boolean;
  label?: string;
  sublabel?: string;
  compact?: boolean;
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

  const statusTone = !hasAllowance
    ? { bar: 'bg-line', text: 'text-ink-muted', note: '' }
    : percent >= 95
      ? { bar: 'bg-danger', text: 'text-danger', note: percent >= 100 ? 'Depleted' : 'Near limit' }
      : percent >= 75
        ? { bar: 'bg-warning', text: 'text-warning', note: 'High usage' }
        : { bar: 'bg-accent', text: 'text-ink-secondary', note: '' };

  if (compact) {
    if (!hasAllowance && !isUnlimited) {
      return <span className="text-[11px] text-ink-muted">No active data</span>;
    }

    return (
      <div className="min-w-[128px] w-full max-w-[200px] space-y-1">
        <div className="flex items-baseline justify-between gap-2 font-mono text-[11px] tabular-nums">
          <span className="text-ink truncate">
            {isUnlimited
              ? `${formatUsageAmount(safeUsed, unit)} · Unl.`
              : `${formatUsageAmount(safeUsed, unit)} / ${formatUsageAmount(safeTotal, unit)}`}
          </span>
          {!isUnlimited && (
            <span className={`shrink-0 font-medium ${statusTone.text}`}>{displayPercent}%</span>
          )}
        </div>
        <div
          className="h-1.5 w-full bg-surface-muted rounded-full overflow-hidden"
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
      </div>
    );
  }

  return (
    <div className="border border-line rounded-lg lg:rounded-md p-3.5 space-y-2.5 bg-surface">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <div className="min-w-0">
          {label && (
            <p className="text-xs font-medium text-ink font-mono truncate">{label}</p>
          )}
          {sublabel && <p className="text-[11px] text-ink-muted mt-0.5">{sublabel}</p>}
        </div>

        <div className="flex items-baseline gap-2 font-mono text-xs tabular-nums shrink-0">
          {isUnlimited ? (
            <span className="text-ink">
              {formatUsageAmount(safeUsed, unit)} used · Unlimited
            </span>
          ) : hasAllowance ? (
            <>
              <span className="font-medium text-ink">
                {formatUsageAmount(safeUsed, unit)}
              </span>
              <span className="text-ink-muted">/</span>
              <span className="text-ink-secondary">{formatUsageAmount(safeTotal, unit)}</span>
              <span className="text-line" aria-hidden="true">
                ·
              </span>
              <span className={`font-medium ${statusTone.text}`}>
                {displayPercent}%{statusTone.note ? ` (${statusTone.note})` : ''}
              </span>
            </>
          ) : (
            <span className="text-ink-muted">No active allowance</span>
          )}
        </div>
      </div>

      <div
        className="h-2 w-full bg-surface-muted rounded-full overflow-hidden"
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
        <div className="flex items-center justify-between text-[11px] text-ink-muted font-mono tabular-nums">
          <span>Consumed: {formatUsageAmount(safeUsed, unit)}</span>
          <span>Remaining: {formatUsageAmount(safeRemaining, unit)}</span>
        </div>
      )}
    </div>
  );
}
