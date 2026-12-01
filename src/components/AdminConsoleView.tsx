import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  ExternalLink,
  KeyRound,
  Loader2,
  LogOut,
  Plus,
  Shield,
  Trash2,
} from 'lucide-react';
import {
  ApiClientError,
  claimAdminAccount,
  createAdminWebhook,
  deleteAdminWebhook,
  fetchAdminAuthStatus,
  fetchAdminWebhookEventTypes,
  loginAdmin,
  logoutAdmin,
  updateAdminEsimLifecycle,
} from '../lib/api';
import { THEMES, type ThemeId } from '../lib/themes';
import {
  TOP_UP_URL,
  type AdminAuthStatus,
  type CreatedWebhookEndpoint,
  type EsimLifecycleOperation,
  type FirstyConnectionStatus,
  type FirstyErrorPayload,
  type PackagePlan,
  type ProfileSummary,
  type WebhookEndpoint,
  type WebhookEventTypeItem,
} from '../types/firsty';
import { AdminShopDatabasePanel } from './AdminShopDatabasePanel';

interface AdminConsoleViewProps {
  status: FirstyConnectionStatus | null;
  profiles: ProfileSummary[];
  webhooks: WebhookEndpoint[];
  catalogPackages?: PackagePlan[];
  activeTheme: ThemeId;
  onSelectTheme: (themeId: ThemeId) => void;
  adminToken: string | null;
  onAdminTokenChange: (token: string | null) => void;
  onRefreshData: () => void;
  onNavigate: (path: string) => void;
}

export function AdminConsoleView({
  status,
  profiles,
  webhooks,
  catalogPackages = [],
  activeTheme,
  onSelectTheme,
  adminToken,
  onAdminTokenChange,
  onRefreshData,
  onNavigate,
}: AdminConsoleViewProps) {
  const [authStatus, setAuthStatus] = useState<AdminAuthStatus | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [passcodeInput, setPasscodeInput] = useState('');
  const [confirmPasscodeInput, setConfirmPasscodeInput] = useState('');
  const [authSubmitting, setAuthSubmitting] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [lifecycleBusy, setLifecycleBusy] = useState<string | null>(null);
  const [lifecycleNotice, setLifecycleNotice] = useState<string | null>(null);
  const [lifecycleError, setLifecycleError] = useState<FirstyErrorPayload | null>(null);
  const [terminateTarget, setTerminateTarget] = useState<{
    profileReference: string;
    esimReference: string;
    iccid: string;
    label: string;
  } | null>(null);

  const [eventTypes, setEventTypes] = useState<WebhookEventTypeItem[]>([]);
  const [selectedEvents, setSelectedEvents] = useState<string[]>([
    'esim.installed',
    'package.created',
  ]);
  const [webhookUrl, setWebhookUrl] = useState('');
  const [creatingWebhook, setCreatingWebhook] = useState(false);
  const [deletingWebhookRef, setDeletingWebhookRef] = useState<string | null>(null);
  const [createdWebhook, setCreatedWebhook] = useState<CreatedWebhookEndpoint | null>(null);
  const [webhookError, setWebhookError] = useState<FirstyErrorPayload | null>(null);
  const [copiedSecret, setCopiedSecret] = useState(false);

  const loadAuthStatus = useCallback(async () => {
    setAuthLoading(true);
    try {
      const next = await fetchAdminAuthStatus(adminToken);
      setAuthStatus(next);
      if (!next.authenticated && adminToken) {
        onAdminTokenChange(null);
      }
    } catch {
      setAuthStatus({ mode: 'unclaimed', authenticated: false, expiresAt: null });
    } finally {
      setAuthLoading(false);
    }
  }, [adminToken, onAdminTokenChange]);

  useEffect(() => {
    void loadAuthStatus();
  }, [loadAuthStatus]);

  useEffect(() => {
    if (!adminToken || !authStatus?.authenticated || !status?.connected) return;
    let active = true;
    fetchAdminWebhookEventTypes(adminToken)
      .then((list) => {
        if (!active) return;
        setEventTypes(list);
        if (list.length > 0) {
          setSelectedEvents((prev) => {
            const valid = prev.filter((e) => list.some((item) => item.eventType === e));
            return valid.length > 0 ? valid : [list[0].eventType];
          });
        }
      })
      .catch(() => {
        if (active) setEventTypes([]);
      });
    return () => {
      active = false;
    };
  }, [adminToken, authStatus?.authenticated, status?.connected]);

  const handleClaimOrLogin = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    const trimmed = passcodeInput.trim();
    if (!trimmed) {
      setAuthError('Enter a passcode.');
      return;
    }

    if (authStatus?.mode === 'unclaimed') {
      if (trimmed.length < 8) {
        setAuthError('Choose a passcode with at least 8 characters.');
        return;
      }
      if (trimmed !== confirmPasscodeInput.trim()) {
        setAuthError('Passcodes do not match.');
        return;
      }
      setAuthSubmitting(true);
      try {
        const res = await claimAdminAccount(trimmed);
        onAdminTokenChange(res.token);
        setPasscodeInput('');
        setConfirmPasscodeInput('');
        setAuthStatus({ mode: 'claimed', authenticated: true, expiresAt: res.expiresAt });
      } catch (err) {
        setAuthError(err instanceof Error ? err.message : 'Could not set admin passcode.');
      } finally {
        setAuthSubmitting(false);
      }
      return;
    }

    setAuthSubmitting(true);
    try {
      const res = await loginAdmin(trimmed);
      onAdminTokenChange(res.token);
      setPasscodeInput('');
      setAuthStatus((prev) => ({
        mode: prev?.mode || 'env',
        authenticated: true,
        expiresAt: res.expiresAt,
      }));
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Sign-in failed.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleLogout = async () => {
    try {
      await logoutAdmin(adminToken);
    } catch {
      // Clear local session regardless of network response.
    }
    onAdminTokenChange(null);
    setCreatedWebhook(null);
    await loadAuthStatus();
  };

  const runLifecycleOp = async (
    profileReference: string,
    esimReference: string,
    operation: EsimLifecycleOperation,
    confirmTerminate = false
  ) => {
    if (!adminToken) return;
    setLifecycleBusy(`${esimReference}:${operation}`);
    setLifecycleError(null);
    setLifecycleNotice(null);
    setTerminateTarget(null);
    try {
      const result = await updateAdminEsimLifecycle(
        adminToken,
        profileReference,
        esimReference,
        operation,
        confirmTerminate
      );
      setLifecycleNotice(
        `Requested "${operation}" on ICCID ${result.iccid}. Current lifecycle status: ${result.lifecycleStatus}.`
      );
      onRefreshData();
    } catch (err) {
      if (err instanceof ApiClientError) {
        setLifecycleError(err.payload);
      } else {
        setLifecycleError({
          status: 500,
          title: 'Lifecycle update failed',
          detail: err instanceof Error ? err.message : 'Unexpected error',
        });
      }
    } finally {
      setLifecycleBusy(null);
    }
  };

  const toggleEventType = (eventType: string) => {
    setSelectedEvents((prev) =>
      prev.includes(eventType) ? prev.filter((item) => item !== eventType) : [...prev, eventType]
    );
  };

  const handleCreateWebhook = async (e: FormEvent) => {
    e.preventDefault();
    if (!adminToken) return;
    setCreatingWebhook(true);
    setWebhookError(null);
    setCreatedWebhook(null);
    try {
      const created = await createAdminWebhook(adminToken, {
        url: webhookUrl.trim(),
        eventTypes: selectedEvents,
      });
      setCreatedWebhook(created);
      setWebhookUrl('');
      onRefreshData();
    } catch (err) {
      if (err instanceof ApiClientError) {
        setWebhookError(err.payload);
      } else {
        setWebhookError({
          status: 500,
          title: 'Could not register webhook',
          detail: err instanceof Error ? err.message : 'Unexpected error',
        });
      }
    } finally {
      setCreatingWebhook(false);
    }
  };

  const handleDeleteWebhook = async (webhookEndpointReference: string) => {
    if (!adminToken) return;
    setDeletingWebhookRef(webhookEndpointReference);
    setWebhookError(null);
    try {
      await deleteAdminWebhook(adminToken, webhookEndpointReference);
      onRefreshData();
    } catch (err) {
      if (err instanceof ApiClientError) {
        setWebhookError(err.payload);
      } else {
        setWebhookError({
          status: 500,
          title: 'Could not delete webhook',
          detail: err instanceof Error ? err.message : 'Unexpected error',
        });
      }
    } finally {
      setDeletingWebhookRef(null);
    }
  };

  const handleCopySecret = async () => {
    if (!createdWebhook?.signingSecret) return;
    try {
      await navigator.clipboard.writeText(createdWebhook.signingSecret);
      setCopiedSecret(true);
      setTimeout(() => setCopiedSecret(false), 1800);
    } catch {
      setCopiedSecret(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Section 1: Workspace Appearance & 5-Theme Selector */}
      <section className="bg-surface border border-line rounded-xl lg:rounded-md p-5 lg:p-6 space-y-4">
        <div className="border-b border-line pb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-ink">Interface Themes</h2>
            <p className="mt-1 text-xs text-ink-muted">
              Choose from 5 calibrated light and dark palettes. Selection applies immediately across desktop and mobile views.
            </p>
          </div>
          <span className="text-xs font-mono text-ink-muted">
            {THEMES.find((t) => t.id === activeTheme)?.name}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {THEMES.map((theme) => {
            const isSelected = theme.id === activeTheme;
            return (
              <button
                key={theme.id}
                type="button"
                onClick={() => onSelectTheme(theme.id)}
                className={`text-left p-3.5 rounded-xl lg:rounded-md border transition-colors min-h-[44px] flex flex-col justify-between gap-3 ${
                  isSelected
                    ? 'border-accent bg-accent-soft'
                    : 'border-line bg-surface hover:bg-surface-muted'
                }`}
              >
                <div className="flex items-center justify-between gap-2 w-full">
                  <div className="flex items-center gap-1.5" aria-hidden="true">
                    <span
                      className="w-4 h-4 rounded-sm border border-black/15"
                      style={{ backgroundColor: theme.swatches.canvas }}
                    />
                    <span
                      className="w-4 h-4 rounded-sm border border-black/15"
                      style={{ backgroundColor: theme.swatches.surface }}
                    />
                    <span
                      className="w-4 h-4 rounded-sm border border-black/15"
                      style={{ backgroundColor: theme.swatches.accent }}
                    />
                  </div>
                  {isSelected && <Check className="w-4 h-4 text-accent shrink-0" />}
                </div>

                <div>
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-xs font-semibold text-ink">{theme.name}</span>
                    <span className="text-[11px] text-ink-muted">{theme.mode}</span>
                  </div>
                  <p className="mt-1 text-[11px] text-ink-muted leading-snug">{theme.description}</p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Section 1.5: SQLite Database (Import/Export) & Customer Storefront / Stripe */}
      {authStatus?.authenticated && adminToken && (
        <AdminShopDatabasePanel
          adminToken={adminToken}
          catalogPackages={catalogPackages}
          onNavigate={onNavigate}
        />
      )}

      {/* Section 2: Privileged Admin Operations Gate */}
      <section className="bg-surface border border-line rounded-xl lg:rounded-md p-5 lg:p-6 space-y-5">
        <div className="border-b border-line pb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <Shield className="w-5 h-5 text-accent shrink-0 mt-0.5" />
            <div>
              <h2 className="text-base font-semibold text-ink">Privileged Operations Console</h2>
              <p className="mt-0.5 text-xs text-ink-muted">
                Manage Firsty eSIM lifecycles (activate, suspend, reactivate, terminate) and webhook endpoints.
              </p>
            </div>
          </div>

          {authStatus?.authenticated && (
            <button
              type="button"
              onClick={() => void handleLogout()}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 min-h-[44px] lg:min-h-0 text-xs font-medium text-ink-secondary bg-surface border border-line rounded-lg lg:rounded-md hover:bg-surface-muted whitespace-nowrap shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign Out</span>
            </button>
          )}
        </div>

        {authLoading ? (
          <div className="py-8 flex items-center justify-center gap-2 text-sm text-ink-muted">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>Checking admin session...</span>
          </div>
        ) : !authStatus?.authenticated ? (
          <form onSubmit={handleClaimOrLogin} className="max-w-md space-y-4">
            <div className="space-y-1">
              <h3 className="text-sm font-semibold text-ink flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-accent" />
                <span>
                  {authStatus?.mode === 'unclaimed'
                    ? 'Set First-Run Admin Passcode'
                    : 'Sign In to Admin Console'}
                </span>
              </h3>
              <p className="text-xs text-ink-muted leading-relaxed">
                {authStatus?.mode === 'unclaimed'
                  ? 'No ADMIN_PASSCODE secret is set in the environment yet. Claim a passcode (at least 8 characters) to lock admin actions for this session, or configure ADMIN_PASSCODE in AI Studio Settings -> Secrets.'
                  : 'Enter your server admin passcode to unlock eSIM lifecycle and webhook controls.'}
              </p>
            </div>

            <div>
              <label
                htmlFor="admin-passcode"
                className="block text-xs font-medium text-ink-secondary mb-1.5"
              >
                Admin Passcode
              </label>
              <input
                id="admin-passcode"
                type="password"
                autoComplete={authStatus?.mode === 'unclaimed' ? 'new-password' : 'current-password'}
                value={passcodeInput}
                onChange={(e) => setPasscodeInput(e.target.value)}
                placeholder={
                  authStatus?.mode === 'unclaimed'
                    ? 'Minimum 8 characters'
                    : 'Enter admin passcode'
                }
                className="w-full min-h-[44px] rounded-lg lg:rounded-md border border-line bg-canvas px-3 py-2 text-sm text-ink placeholder:text-ink-muted focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
              />
            </div>

            {authStatus?.mode === 'unclaimed' && (
              <div>
                <label
                  htmlFor="admin-passcode-confirm"
                  className="block text-xs font-medium text-ink-secondary mb-1.5"
                >
                  Confirm Passcode
                </label>
                <input
                  id="admin-passcode-confirm"
                  type="password"
                  autoComplete="new-password"
                  value={confirmPasscodeInput}
                  onChange={(e) => setConfirmPasscodeInput(e.target.value)}
                  placeholder="Re-enter passcode"
                  className="w-full min-h-[44px] rounded-lg lg:rounded-md border border-line bg-canvas px-3 py-2 text-sm text-ink placeholder:text-ink-muted focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
                />
              </div>
            )}

            {authError && (
              <p className="text-xs text-danger bg-danger-bg border border-danger-border rounded-md px-3 py-2">
                {authError}
              </p>
            )}

            <button
              type="submit"
              disabled={authSubmitting}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] text-sm font-medium text-accent-fg bg-accent hover:bg-accent-hover disabled:opacity-50 rounded-lg lg:rounded-md transition-colors whitespace-nowrap"
            >
              {authSubmitting && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>
                {authStatus?.mode === 'unclaimed' ? 'Claim Admin Access' : 'Unlock Admin Console'}
              </span>
            </button>
          </form>
        ) : (
          <div className="space-y-8">
            {/* Diagnostics Strip */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 border-b border-line pb-6">
              <div className="border border-line rounded-lg lg:rounded-md p-3.5 bg-canvas">
                <p className="text-[11px] font-medium text-ink-muted">Firsty Client</p>
                <p className="mt-1 text-sm font-semibold text-ink font-mono tabular-nums">
                  {status?.account?.name || '—'} · {status?.account?.clientReference || '—'}
                </p>
                <p className="mt-0.5 text-[11px] text-ink-muted">
                  Quota {status?.profileCount ?? '—'} / {status?.account?.limits?.maxProfiles ?? 25}
                </p>
              </div>
              <div className="border border-line rounded-lg lg:rounded-md p-3.5 bg-canvas">
                <p className="text-[11px] font-medium text-ink-muted">API Target</p>
                <p className="mt-1 text-xs font-mono text-ink truncate">
                  {status?.apiBaseUrl || 'https://connect.test.firsty.app/api/v3'}
                </p>
                <p className="mt-1 text-[11px] text-ink-muted">
                  Mode: {status?.environment === 'live' ? 'Live' : 'Test network'}
                </p>
              </div>
              <div className="border border-line rounded-lg lg:rounded-md p-3.5 bg-canvas">
                <p className="text-[11px] font-medium text-ink-muted">Billing &amp; Real eSIMs</p>
                <a
                  href={TOP_UP_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-accent hover:underline"
                >
                  <span>Open Firsty Billing Top-Up</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
                <p className="mt-1 text-[11px] text-ink-muted">
                  Admin auth: {authStatus.mode === 'env' ? 'Secret env' : 'Session claim'}
                </p>
              </div>
            </div>

            {/* eSIM Lifecycle Controls */}
            <div className="space-y-4">
              <div>
                <h3 className="text-sm font-semibold text-ink">eSIM Lifecycle Management</h3>
                <p className="mt-0.5 text-xs text-ink-muted">
                  Executes <code className="font-mono">PATCH /profiles/{'{profileReference}'}/esims/{'{esimReference}'}/lifecycle</code>. Terminated eSIMs cannot be undone and still count against the 25-eSIM test quota.
                </p>
              </div>

              {lifecycleNotice && (
                <p className="text-xs text-success bg-success-bg border border-success-border rounded-md px-3.5 py-2.5">
                  {lifecycleNotice}
                </p>
              )}

              {lifecycleError && (
                <div className="text-xs text-danger bg-danger-bg border border-danger-border rounded-md px-3.5 py-2.5">
                  <p className="font-semibold">
                    {lifecycleError.title} (HTTP {lifecycleError.status})
                  </p>
                  {lifecycleError.detail && <p className="mt-0.5">{lifecycleError.detail}</p>}
                  {lifecycleError.requestId && (
                    <p className="mt-0.5 font-mono text-[11px]">
                      Request ID: {lifecycleError.requestId}
                    </p>
                  )}
                </div>
              )}

              {profiles.length === 0 ? (
                <p className="text-xs text-ink-muted">No eSIM profiles available to manage.</p>
              ) : (
                <div className="divide-y divide-line-subtle border border-line rounded-lg lg:rounded-md overflow-hidden">
                  {profiles.map((p) => {
                    const esim = p.esim;
                    if (!esim) return null;
                    const lc = esim.lifecycleStatus;
                    const isTerminated = lc === 'terminated';
                    const isBusy = lifecycleBusy?.startsWith(`${esim.esimReference}:`) ?? false;

                    return (
                      <div
                        key={esim.esimReference}
                        className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-3 bg-surface"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            <span className="font-semibold text-ink">
                              {p.externalProfileId || p.profileReference}
                            </span>
                            <span className="text-ink-muted" aria-hidden="true">
                              ·
                            </span>
                            <span className="font-mono text-ink-secondary">
                              {esim.esimVariant || 'none'}
                            </span>
                            <span className="text-ink-muted" aria-hidden="true">
                              ·
                            </span>
                            <span
                              className={`font-medium ${
                                lc === 'active'
                                  ? 'text-success'
                                  : isTerminated
                                    ? 'text-danger'
                                    : 'text-warning'
                              }`}
                            >
                              {lc}
                            </span>
                          </div>
                          <p className="font-mono text-[11px] text-ink-muted tabular-nums">
                            ICCID {esim.iccid} · Profile {p.profileReference}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          {lc === 'preactive' && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                void runLifecycleOp(
                                  p.profileReference,
                                  esim.esimReference,
                                  'activate'
                                )
                              }
                              className="px-3 py-2 min-h-[44px] lg:min-h-0 text-xs font-medium text-accent-fg bg-accent hover:bg-accent-hover disabled:opacity-50 rounded-lg lg:rounded-md whitespace-nowrap"
                            >
                              Activate
                            </button>
                          )}

                          {lc === 'active' && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                void runLifecycleOp(
                                  p.profileReference,
                                  esim.esimReference,
                                  'suspend'
                                )
                              }
                              className="px-3 py-2 min-h-[44px] lg:min-h-0 text-xs font-medium text-ink bg-surface border border-line hover:bg-surface-muted disabled:opacity-50 rounded-lg lg:rounded-md whitespace-nowrap"
                            >
                              Suspend
                            </button>
                          )}

                          {lc === 'suspended' && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                void runLifecycleOp(
                                  p.profileReference,
                                  esim.esimReference,
                                  'reactivate'
                                )
                              }
                              className="px-3 py-2 min-h-[44px] lg:min-h-0 text-xs font-medium text-accent-fg bg-accent hover:bg-accent-hover disabled:opacity-50 rounded-lg lg:rounded-md whitespace-nowrap"
                            >
                              Reactivate
                            </button>
                          )}

                          {!isTerminated && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                setTerminateTarget({
                                  profileReference: p.profileReference,
                                  esimReference: esim.esimReference,
                                  iccid: esim.iccid,
                                  label: p.externalProfileId || p.profileReference,
                                })
                              }
                              className="px-3 py-2 min-h-[44px] lg:min-h-0 text-xs font-medium text-danger bg-danger-bg border border-danger-border hover:opacity-90 disabled:opacity-50 rounded-lg lg:rounded-md whitespace-nowrap"
                            >
                              Terminate
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Webhook Endpoint Administration */}
            <div className="border-t border-line pt-6 space-y-4">
              <div>
                <h3 className="text-sm font-semibold text-ink">Webhook Endpoint Management</h3>
                <p className="mt-0.5 text-xs text-ink-muted">
                  Register or delete HTTPS webhook listeners via <code className="font-mono">POST /management/webhooks</code>.
                </p>
              </div>

              <form onSubmit={handleCreateWebhook} className="space-y-4 border border-line rounded-lg lg:rounded-md p-4 bg-canvas">
                <div>
                  <label
                    htmlFor="webhook-url-input"
                    className="block text-xs font-medium text-ink-secondary mb-1.5"
                  >
                    Destination HTTPS URL
                  </label>
                  <input
                    id="webhook-url-input"
                    type="url"
                    required
                    value={webhookUrl}
                    onChange={(e) => setWebhookUrl(e.target.value)}
                    placeholder="https://api.highfish.ai/webhooks/firsty"
                    className="w-full min-h-[44px] rounded-lg lg:rounded-md border border-line bg-surface px-3 py-2 text-sm text-ink placeholder:text-ink-muted focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
                  />
                </div>

                <div>
                  <p className="text-xs font-medium text-ink-secondary mb-2">
                    Subscribed Event Types ({selectedEvents.length} selected)
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-44 overflow-y-auto pr-1">
                    {(eventTypes.length > 0
                      ? eventTypes.map((e) => e.eventType)
                      : [
                          'esim.downloaded',
                          'esim.installed',
                          'esim.enabled',
                          'esim.faulted',
                          'package.created',
                          'package.usage.threshold',
                        ]
                    ).map((eventName) => {
                      const checked = selectedEvents.includes(eventName);
                      return (
                        <label
                          key={eventName}
                          className={`flex items-center gap-2 px-3 py-2 min-h-[44px] lg:min-h-0 rounded-md border text-xs cursor-pointer transition-colors ${
                            checked
                              ? 'border-accent bg-accent-soft text-ink'
                              : 'border-line bg-surface text-ink-secondary hover:bg-surface-muted'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleEventType(eventName)}
                            className="h-4 w-4 rounded border-line text-accent focus:ring-accent"
                          />
                          <span className="font-mono text-[11px] truncate">{eventName}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={creatingWebhook || selectedEvents.length === 0 || !webhookUrl.trim()}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 min-h-[44px] text-xs font-medium text-accent-fg bg-accent hover:bg-accent-hover disabled:opacity-50 rounded-lg lg:rounded-md whitespace-nowrap"
                >
                  {creatingWebhook ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Plus className="w-3.5 h-3.5" />
                  )}
                  <span>Register Webhook Endpoint</span>
                </button>
              </form>

              {createdWebhook?.signingSecret && (
                <div className="bg-success-bg border border-success-border rounded-lg lg:rounded-md p-4 space-y-2 text-xs text-success">
                  <p className="font-semibold">
                    Webhook registered — copy your one-time signing secret now
                  </p>
                  <div className="flex items-center gap-2">
                    <code className="flex-1 min-w-0 break-all font-mono bg-surface border border-line rounded px-2.5 py-1.5 text-ink">
                      {createdWebhook.signingSecret}
                    </code>
                    <button
                      type="button"
                      onClick={() => void handleCopySecret()}
                      className="shrink-0 inline-flex items-center gap-1 px-3 py-1.5 min-h-[40px] text-xs font-medium text-ink bg-surface border border-line rounded hover:bg-surface-muted whitespace-nowrap"
                    >
                      {copiedSecret ? (
                        <Check className="w-3.5 h-3.5 text-success" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      <span>{copiedSecret ? 'Copied' : 'Copy'}</span>
                    </button>
                  </div>
                </div>
              )}

              {webhookError && (
                <div className="text-xs text-danger bg-danger-bg border border-danger-border rounded-md px-3.5 py-2.5">
                  <p className="font-semibold">
                    {webhookError.title} (HTTP {webhookError.status})
                  </p>
                  {webhookError.detail && <p className="mt-0.5">{webhookError.detail}</p>}
                </div>
              )}

              {webhooks.length > 0 && (
                <div className="divide-y divide-line-subtle border border-line rounded-lg lg:rounded-md overflow-hidden">
                  {webhooks.map((wh, idx) => {
                    const ref = wh.webhookEndpointReference;
                    return (
                      <div
                        key={ref || idx}
                        className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-surface text-xs"
                      >
                        <div className="min-w-0">
                          <p className="font-mono font-medium text-ink truncate">{wh.url || '—'}</p>
                          <p className="mt-0.5 text-ink-muted">
                            {wh.eventTypes?.length ? wh.eventTypes.join(' · ') : 'Subscribed events'}
                          </p>
                        </div>
                        {ref && (
                          <button
                            type="button"
                            disabled={deletingWebhookRef === ref}
                            onClick={() => void handleDeleteWebhook(ref)}
                            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[44px] lg:min-h-0 text-xs font-medium text-danger bg-danger-bg border border-danger-border rounded-lg lg:rounded-md hover:opacity-90 disabled:opacity-50 whitespace-nowrap shrink-0"
                          >
                            {deletingWebhookRef === ref ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Trash2 className="w-3.5 h-3.5" />
                            )}
                            <span>Delete</span>
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}
      </section>

      {/* Permanent Terminate Confirmation Modal */}
      {terminateTarget && (
        <div
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="terminate-esim-title"
        >
          <div className="bg-surface border border-line rounded-t-3xl sm:rounded-md max-w-md w-full p-6 space-y-4 pb-safe">
            <div className="w-10 h-1.5 bg-line rounded-full mx-auto sm:hidden" aria-hidden="true" />
            <h3
              id="terminate-esim-title"
              className="text-base font-semibold text-ink flex items-center gap-2"
            >
              <AlertTriangle className="w-4 h-4 text-danger shrink-0" />
              <span>Permanently terminate eSIM?</span>
            </h3>
            <p className="text-sm text-ink-secondary leading-relaxed">
              Terminating <span className="font-medium text-ink">{terminateTarget.label}</span> (ICCID{' '}
              <code className="font-mono text-xs text-ink">{terminateTarget.iccid}</code>) cannot be undone. Terminated eSIMs cannot accept packages and still count toward your 25-eSIM test quota.
            </p>
            <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setTerminateTarget(null)}
                className="px-4 py-2.5 min-h-[44px] text-xs font-medium text-ink-secondary bg-surface border border-line rounded-lg lg:rounded-md hover:bg-surface-muted whitespace-nowrap"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() =>
                  void runLifecycleOp(
                    terminateTarget.profileReference,
                    terminateTarget.esimReference,
                    'terminate',
                    true
                  )
                }
                className="px-4 py-2.5 min-h-[44px] text-xs font-medium text-white bg-red-700 hover:bg-red-800 rounded-lg lg:rounded-md whitespace-nowrap"
              >
                Terminate Permanently
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
