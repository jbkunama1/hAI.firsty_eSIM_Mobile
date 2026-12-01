import { useState, type FormEvent } from 'react';
import { AlertTriangle, ArrowRight, ExternalLink, Loader2 } from 'lucide-react';
import { ApiClientError, createEsimOrder } from '../lib/api';
import {
  PAID_TRAVEL_VARIANT,
  SANDBOX_PLAN_REFERENCE,
  SANDBOX_VARIANT,
  TOP_UP_URL,
  type FirstyConnectionStatus,
  type FirstyErrorPayload,
  type OrderEsimResponse,
} from '../types/firsty';
import { QrCodeCanvas } from './QrCodeCanvas';

interface OrderEsimViewProps {
  status: FirstyConnectionStatus | null;
  statusLoading: boolean;
  onOrderComplete: (result: OrderEsimResponse) => void;
  latestOrder: OrderEsimResponse | null;
  onInspectEsim: (profileReference: string, esimReference: string) => void;
}

export function OrderEsimView({
  status,
  statusLoading,
  onOrderComplete,
  latestOrder,
  onInspectEsim,
}: OrderEsimViewProps) {
  const [esimVariant, setEsimVariant] = useState<string>(SANDBOX_VARIANT);
  const [externalProfileId, setExternalProfileId] = useState('');
  const [attachSandboxPlan, setAttachSandboxPlan] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<FirstyErrorPayload | null>(null);
  const [paidConfirmOpen, setPaidConfirmOpen] = useState(false);

  const isSandbox = esimVariant === SANDBOX_VARIANT;
  const maxProfiles = status?.account?.limits?.maxProfiles ?? 25;
  const usedProfiles = status?.profileCount ?? 0;
  const quotaReached = status?.connected === true && usedProfiles >= maxProfiles;

  const submitOrder = async (confirmPaidOrder: boolean) => {
    setSubmitting(true);
    setError(null);
    setPaidConfirmOpen(false);
    try {
      const result = await createEsimOrder({
        esimVariant,
        externalProfileId: externalProfileId.trim() || undefined,
        attachSandboxPlan: isSandbox && attachSandboxPlan,
        confirmPaidOrder,
      });
      onOrderComplete(result);
      setExternalProfileId('');
    } catch (err) {
      if (err instanceof ApiClientError) {
        setError(err.payload);
      } else {
        setError({
          status: 500,
          title: 'Order failed',
          detail: err instanceof Error ? err.message : 'Unexpected error while ordering eSIM.',
        });
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleFormSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!status?.connected) return;
    if (!isSandbox) {
      setPaidConfirmOpen(true);
      return;
    }
    void submitOrder(false);
  };

  return (
    <div className="space-y-6 lg:space-y-8">
      {/* Top 4-column summary strip (2x2 grid on mobile, 4-col on desktop) */}
      <section className="bg-surface border border-line rounded-2xl lg:rounded-md overflow-hidden">
        <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 divide-x divide-line">
          <div className="p-4 lg:p-5">
            <p className="text-xs font-medium text-ink-muted">Firsty Account</p>
            {statusLoading ? (
              <div className="mt-2 h-6 w-28 bg-surface-muted animate-pulse rounded" />
            ) : status?.connected && status.account ? (
              <>
                <p className="mt-1.5 text-sm lg:text-base font-semibold text-ink truncate">
                  {status.account.name}
                </p>
                <p className="mt-1 text-[11px] lg:text-xs text-ink-muted font-mono tabular-nums truncate">
                  Ref {status.account.clientReference}
                </p>
              </>
            ) : (
              <>
                <p className="mt-1.5 text-sm lg:text-base font-semibold text-danger">Not connected</p>
                <p className="mt-1 text-[11px] lg:text-xs text-ink-muted">
                  {status?.configured ? 'Token check failed' : 'Secrets not set'}
                </p>
              </>
            )}
          </div>

          <div className="p-4 lg:p-5">
            <p className="text-xs font-medium text-ink-muted">API Environment</p>
            {statusLoading ? (
              <div className="mt-2 h-6 w-24 bg-surface-muted animate-pulse rounded" />
            ) : (
              <>
                <p className="mt-1.5 text-sm lg:text-base font-semibold text-ink truncate">
                  {status?.environment === 'live' ? 'Live Production' : 'Test Network'}
                </p>
                <p className="mt-1 text-[11px] lg:text-xs text-ink-muted font-mono truncate">
                  connect.test.firsty.app
                </p>
              </>
            )}
          </div>

          <div className="p-4 lg:p-5">
            <p className="text-xs font-medium text-ink-muted">Test eSIM Quota</p>
            {statusLoading ? (
              <div className="mt-2 h-6 w-20 bg-surface-muted animate-pulse rounded" />
            ) : status?.connected ? (
              <>
                <p className="mt-1.5 text-sm lg:text-base font-semibold text-ink font-mono tabular-nums">
                  {usedProfiles} / {maxProfiles}
                </p>
                <p className="mt-1 text-[11px] lg:text-xs text-ink-muted">
                  {Math.max(0, maxProfiles - usedProfiles)} left (incl. terminated)
                </p>
              </>
            ) : (
              <>
                <p className="mt-1.5 text-sm lg:text-base font-semibold text-ink-muted font-mono tabular-nums">
                  — / 25
                </p>
                <p className="mt-1 text-[11px] lg:text-xs text-ink-muted">Waiting for connection</p>
              </>
            )}
          </div>

          <div className="p-4 lg:p-5">
            <p className="text-xs font-medium text-ink-muted">Sandbox Plan</p>
            <p className="mt-1.5 text-sm lg:text-base font-semibold text-ink font-mono tabular-nums truncate">
              {SANDBOX_PLAN_REFERENCE}
            </p>
            <p className="mt-1 text-[11px] lg:text-xs text-ink-muted">50 GB · 30d · Free</p>
          </div>
        </div>
      </section>

      {/* Main 2-column order & result workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Order form */}
        <section className="lg:col-span-5 bg-surface border border-line rounded-2xl lg:rounded-md p-5 lg:p-6">
          <div className="border-b border-line pb-4">
            <h2 className="text-lg font-semibold text-ink">Order Customer eSIM</h2>
            <p className="mt-1 text-sm text-ink-secondary">
              Calls <code className="font-mono text-xs text-ink">POST /esims</code> with an explicit{' '}
              <code className="font-mono text-xs text-ink">esimVariant</code> and an idempotency key.
            </p>
          </div>

          <form onSubmit={handleFormSubmit} className="mt-5 space-y-5">
            <div>
              <label className="block text-xs font-medium text-ink-secondary mb-2">
                eSIM Variant (required on every order)
              </label>
              <div className="grid grid-cols-2 gap-1.5 p-1 bg-surface-muted rounded-xl lg:rounded-md">
                <button
                  type="button"
                  onClick={() => {
                    setEsimVariant(SANDBOX_VARIANT);
                    setError(null);
                  }}
                  className={`px-3 py-2 min-h-[44px] lg:min-h-0 text-xs font-medium rounded-lg lg:rounded transition-colors whitespace-nowrap ${
                    esimVariant === SANDBOX_VARIANT
                      ? 'bg-surface text-ink shadow-xs'
                      : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  sandbox · Free test
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEsimVariant(PAID_TRAVEL_VARIANT);
                    setError(null);
                  }}
                  className={`px-3 py-2 min-h-[44px] lg:min-h-0 text-xs font-medium rounded-lg lg:rounded transition-colors whitespace-nowrap ${
                    esimVariant === PAID_TRAVEL_VARIANT
                      ? 'bg-surface text-ink shadow-xs'
                      : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  travel_ota · Paid real
                </button>
              </div>
            </div>

            <div>
              <label
                htmlFor="external-profile-id"
                className="block text-xs font-medium text-ink-secondary mb-1.5"
              >
                Customer External Profile ID (optional)
              </label>
              <input
                id="external-profile-id"
                type="text"
                value={externalProfileId}
                onChange={(e) => setExternalProfileId(e.target.value)}
                placeholder="e.g. highfish-cust-2026-001"
                maxLength={255}
                className="w-full min-h-[44px] rounded-xl lg:rounded-md border border-line bg-canvas px-3 py-2 text-sm text-ink placeholder:text-ink-muted focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
              />
              <p className="mt-1.5 text-xs text-ink-muted">
                Must be unique per account. Maps the Firsty profile back to your customer record.
              </p>
            </div>

            {isSandbox ? (
              <div className="space-y-3">
                <label className="flex items-start gap-2.5 min-h-[44px] py-1 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={attachSandboxPlan}
                    onChange={(e) => setAttachSandboxPlan(e.target.checked)}
                    className="mt-0.5 h-5 w-5 lg:h-4 lg:w-4 rounded border-line text-accent focus:ring-accent"
                  />
                  <span className="text-sm text-ink-secondary">
                    Immediately attach the 50 GB test plan (
                    <span className="font-mono text-xs text-ink">{SANDBOX_PLAN_REFERENCE}</span>)
                  </span>
                </label>

                <div className="bg-warning-bg border border-warning-border rounded-xl lg:rounded-md p-3.5 text-xs leading-relaxed text-warning">
                  <p className="font-semibold">Sandbox eSIM notice</p>
                  <p className="mt-1 opacity-90">
                    <code className="font-mono">sandbox</code> orders a free sandbox eSIM that cannot be installed on a phone and provides no real data. Only the 50 GB plan (<code className="font-mono">{SANDBOX_PLAN_REFERENCE}</code>) works on sandbox eSIMs. To unlock real eSIMs, add credit in{' '}
                    <a
                      href={TOP_UP_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-semibold underline underline-offset-2"
                    >
                      <span>Firsty Billing</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                    .
                  </p>
                </div>
              </div>
            ) : (
              <div className="bg-danger-bg border border-danger-border rounded-xl lg:rounded-md p-3.5 text-xs leading-relaxed text-danger">
                <p className="font-semibold flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  <span>Paid real eSIM ({PAID_TRAVEL_VARIANT})</span>
                </p>
                <p className="mt-1 opacity-90">
                  Ordering <code className="font-mono">{PAID_TRAVEL_VARIANT}</code> creates a real eSIM and charges your Firsty test balance. Ensure credit has been added at{' '}
                  <a
                    href={TOP_UP_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-semibold underline underline-offset-2"
                  >
                    <span>Firsty Billing</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                  .
                </p>
              </div>
            )}

            {error && (
              <div className="bg-danger-bg border border-danger-border rounded-xl lg:rounded-md p-3.5 text-xs text-danger space-y-1">
                <p className="font-semibold">
                  {error.title} (HTTP {error.status})
                </p>
                {error.detail && <p>{error.detail}</p>}
                {error.fieldErrors && error.fieldErrors.length > 0 && (
                  <ul className="list-disc pl-4 pt-1 space-y-0.5">
                    {error.fieldErrors.map((fe, idx) => (
                      <li key={idx}>
                        <span className="font-mono">{fe.field}</span>: {fe.detail}
                      </li>
                    ))}
                  </ul>
                )}
                {error.requestId && (
                  <p className="font-mono text-[11px] opacity-80 pt-1">
                    Request ID: {error.requestId}
                  </p>
                )}
              </div>
            )}

            <div className="pt-1 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <button
                type="submit"
                disabled={!status?.connected || submitting || quotaReached}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-3 lg:py-2.5 min-h-[48px] lg:min-h-0 text-sm font-medium text-accent-fg bg-accent hover:bg-accent-hover disabled:opacity-45 rounded-xl lg:rounded-md transition-colors whitespace-nowrap"
              >
                {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>
                  {submitting
                    ? 'Provisioning eSIM...'
                    : isSandbox
                      ? 'Order Sandbox eSIM'
                      : 'Order Real eSIM (Paid)'}
                </span>
              </button>

              {quotaReached && (
                <span className="text-xs font-medium text-danger">
                  25-eSIM test quota reached
                </span>
              )}
            </div>
          </form>
        </section>

        {/* Right: Provisioned result */}
        <section className="lg:col-span-7 bg-surface border border-line rounded-2xl lg:rounded-md p-5 lg:p-6">
          <div className="flex items-center justify-between gap-4 border-b border-line pb-4">
            <div>
              <h2 className="text-lg font-semibold text-ink">Provisioned eSIM Output</h2>
              <p className="mt-1 text-sm text-ink-secondary">
                Activation payload returned directly from Firsty Connect v3.
              </p>
            </div>
            {latestOrder && (
              <button
                type="button"
                onClick={() =>
                  onInspectEsim(
                    latestOrder.esim.profileReference,
                    latestOrder.esim.esimReference
                  )
                }
                className="inline-flex items-center gap-1.5 min-h-[44px] lg:min-h-0 text-xs font-medium text-accent hover:underline whitespace-nowrap shrink-0"
              >
                <span>Open in Inventory</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {!latestOrder ? (
            <div className="py-10 lg:py-12 text-center">
              <p className="text-sm font-medium text-ink">No eSIM ordered in this session yet</p>
              <p className="mt-1.5 text-xs text-ink-muted max-w-md mx-auto leading-relaxed">
                Submit the order form to test <code className="font-mono">POST /esims</code>. You will receive the profile reference, ICCID, LPA activation string, QR code, and attached package details here.
              </p>
            </div>
          ) : (
            <div className="mt-5 space-y-6">
              <QrCodeCanvas
                activationCode={latestOrder.esim.activationCode}
                esimVariant={latestOrder.esim.esimVariant}
              />

              <div className="border-t border-line pt-5">
                <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-4 text-sm">
                  <div>
                    <dt className="text-xs font-medium text-ink-muted">Profile Reference</dt>
                    <dd className="mt-1 font-mono text-xs text-ink tabular-nums">
                      {latestOrder.esim.profileReference}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs font-medium text-ink-muted">eSIM Reference</dt>
                    <dd className="mt-1 font-mono text-xs text-ink tabular-nums">
                      {latestOrder.esim.esimReference}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs font-medium text-ink-muted">ICCID</dt>
                    <dd className="mt-1 font-mono text-xs text-ink tabular-nums">
                      {latestOrder.esim.iccid}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs font-medium text-ink-muted">Variant &amp; Lifecycle</dt>
                    <dd className="mt-1 text-xs text-ink">
                      <span className="font-mono">{latestOrder.esim.esimVariant}</span>
                      <span className="mx-1.5 text-ink-muted">·</span>
                      <span>{latestOrder.esim.status}</span>
                      <span className="mx-1.5 text-ink-muted">·</span>
                      <span>{latestOrder.esim.lifecycleStatus}</span>
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs font-medium text-ink-muted">External Profile ID</dt>
                    <dd className="mt-1 font-mono text-xs text-ink">
                      {latestOrder.esim.externalProfileId || '—'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs font-medium text-ink-muted">PIN1 / PUK1</dt>
                    <dd className="mt-1 font-mono text-xs text-ink tabular-nums">
                      {latestOrder.esim.pin1 || '—'} / {latestOrder.esim.puk1 || '—'}
                    </dd>
                  </div>
                </dl>
              </div>

              {latestOrder.attachedPackage && (
                <div className="border-t border-line pt-5">
                  <p className="text-xs font-semibold text-ink">Attached Data Package</p>
                  <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-secondary">
                    <span className="font-mono font-medium text-ink">
                      {latestOrder.attachedPackage.planReference}
                    </span>
                    <span className="text-ink-muted">·</span>
                    <span>Status: {latestOrder.attachedPackage.status}</span>
                    <span className="text-ink-muted">·</span>
                    <span className="font-mono text-ink-muted">
                      Pkg {latestOrder.attachedPackage.packageReference}
                    </span>
                  </div>
                </div>
              )}

              {latestOrder.packageError && (
                <div className="border-t border-line pt-4 text-xs text-danger">
                  <p className="font-medium">
                    eSIM created, but package attachment returned HTTP {latestOrder.packageError.status}:{' '}
                    {latestOrder.packageError.title}
                  </p>
                  {latestOrder.packageError.detail && (
                    <p className="mt-1 opacity-90">{latestOrder.packageError.detail}</p>
                  )}
                </div>
              )}
            </div>
          )}
        </section>
      </div>

      {/* Explicit Paid Order Confirmation Modal / Bottom Sheet */}
      {paidConfirmOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="paid-order-title"
        >
          <div className="bg-surface border border-line rounded-t-3xl sm:rounded-md max-w-md w-full p-6 space-y-4 pb-safe">
            <div className="w-10 h-1.5 bg-line rounded-full mx-auto sm:hidden" aria-hidden="true" />
            <h3 id="paid-order-title" className="text-base font-semibold text-ink">
              Confirm paid real eSIM order
            </h3>
            <p className="text-sm text-ink-secondary leading-relaxed">
              You are about to order <code className="font-mono text-ink">{esimVariant}</code> on Firsty. Real eSIMs are charged directly to your account balance and count toward your 25-eSIM test quota.
            </p>
            <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setPaidConfirmOpen(false)}
                className="px-4 py-2.5 min-h-[44px] text-xs font-medium text-ink-secondary bg-surface border border-line rounded-lg lg:rounded-md hover:bg-surface-muted whitespace-nowrap"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void submitOrder(true)}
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
