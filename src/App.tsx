import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  ExternalLink,
  Layers,
  Lock,
  Palette,
  RefreshCw,
  Send,
  Shield,
  ShoppingBag,
  Webhook,
} from 'lucide-react';
import {
  ApiClientError,
  fetchAdminAuthStatus,
  fetchCatalogPackages,
  fetchCatalogVariants,
  fetchProfiles,
  fetchStatus,
  fetchWebhooks,
  logoutAdmin,
  setSessionToken,
  setUnauthorizedHandler,
} from './lib/api';
import { applyTheme, getInitialTheme, THEMES, type ThemeId } from './lib/themes';
import {
  TOP_UP_URL,
  type AdminAuthStatus,
  type EsimVariantItem,
  type FirstyConnectionStatus,
  type FirstyErrorPayload,
  type OrderEsimResponse,
  type PackagePlan,
  type ProfileSummary,
  type WebhookEndpoint,
} from './types/firsty';
import { OrderEsimView } from './components/OrderEsimView';
import { EsimInventoryView } from './components/EsimInventoryView';
import { PlanCatalogView } from './components/PlanCatalogView';
import { ApiIntegrationView } from './components/ApiIntegrationView';
import { AdminConsoleView } from './components/AdminConsoleView';
import { ThemeSwitcherModal } from './components/ThemeSwitcherModal';
import { SiteAuthGate } from './components/SiteAuthGate';
import { ShopStorefrontView } from './components/ShopStorefrontView';
import { ShopOrderReceiptView } from './components/ShopOrderReceiptView';

type TabId = 'order' | 'inventory' | 'catalog' | 'integration' | 'admin';

const NAV_ITEMS: Array<{
  id: TabId;
  label: string;
  mobileLabel: string;
  breadcrumb: string;
  icon: typeof Send;
}> = [
  { id: 'order', label: 'Order eSIM', mobileLabel: 'Order', breadcrumb: 'Order eSIM', icon: Send },
  {
    id: 'inventory',
    label: 'eSIM Inventory',
    mobileLabel: 'eSIMs',
    breadcrumb: 'eSIM Inventory',
    icon: Layers,
  },
  {
    id: 'catalog',
    label: 'Plan Catalog',
    mobileLabel: 'Plans',
    breadcrumb: 'Plan Catalog',
    icon: BookOpen,
  },
  {
    id: 'integration',
    label: 'Integrations & MCP',
    mobileLabel: 'Integrations',
    breadcrumb: 'Integrations & MCP',
    icon: Webhook,
  },
  {
    id: 'admin',
    label: 'Admin Console',
    mobileLabel: 'Admin',
    breadcrumb: 'Admin Console',
    icon: Shield,
  },
];

export default function App() {
  const storefrontOnly = Boolean(
    (window as Window & { __HIGHFISH_STOREFRONT_ONLY__?: boolean }).__HIGHFISH_STOREFRONT_ONLY__
  );
  const [pathname, setPathname] = useState<string>(() => window.location.pathname || '/');
  const [activeTab, setActiveTab] = useState<TabId>('order');
  const [activeTheme, setActiveTheme] = useState<ThemeId>(() => getInitialTheme());
  const [themeModalOpen, setThemeModalOpen] = useState(false);

  const navigate = useCallback((nextPath: string) => {
    const cleanTarget = nextPath.startsWith('/') ? nextPath : `/${nextPath}`;
    const currentFull = `${window.location.pathname}${window.location.search}`;
    if (currentFull !== cleanTarget) {
      window.history.pushState({}, '', cleanTarget);
    }
    setPathname(window.location.pathname || '/');
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  useEffect(() => {
    const onPopState = () => setPathname(window.location.pathname || '/');
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const [sessionToken, setSessionTokenState] = useState<string | null>(null);
  const [siteAuthStatus, setSiteAuthStatus] = useState<AdminAuthStatus | null>(null);
  const [siteAuthLoading, setSiteAuthLoading] = useState(true);

  const [status, setStatus] = useState<FirstyConnectionStatus | null>(null);
  const [statusLoading, setStatusLoading] = useState(true);

  const [profiles, setProfiles] = useState<ProfileSummary[]>([]);
  const [profilesLoading, setProfilesLoading] = useState(false);
  const [profilesError, setProfilesError] = useState<FirstyErrorPayload | null>(null);

  const [catalogPackages, setCatalogPackages] = useState<PackagePlan[]>([]);
  const [catalogVariants, setCatalogVariants] = useState<EsimVariantItem[]>([]);
  const [catalogLoading, setCatalogLoading] = useState(false);
  const [catalogError, setCatalogError] = useState<FirstyErrorPayload | null>(null);

  const [webhooks, setWebhooks] = useState<WebhookEndpoint[]>([]);
  const [webhooksLoading, setWebhooksLoading] = useState(false);
  const [webhooksError, setWebhooksError] = useState<FirstyErrorPayload | null>(null);

  const [latestOrder, setLatestOrder] = useState<OrderEsimResponse | null>(null);
  const [selectedEsimKey, setSelectedEsimKey] = useState<{
    profileReference: string;
    esimReference: string;
  } | null>(null);

  useEffect(() => {
    applyTheme(activeTheme);
  }, [activeTheme]);

  const updateSessionToken = useCallback((token: string | null) => {
    setSessionToken(token);
    setSessionTokenState(token);
  }, []);

  const refreshSiteAuthStatus = useCallback(async (token: string | null) => {
    setSiteAuthLoading(true);
    try {
      const next = await fetchAdminAuthStatus(token);
      setSiteAuthStatus(next);
      if (!next.authenticated && token) {
        updateSessionToken(null);
      }
    } catch {
      setSiteAuthStatus({ mode: 'unclaimed', authenticated: false, expiresAt: null });
    } finally {
      setSiteAuthLoading(false);
    }
  }, [updateSessionToken]);

  useEffect(() => {
    if (storefrontOnly) {
      setSiteAuthLoading(false);
      return;
    }
    void refreshSiteAuthStatus(null);
  }, [refreshSiteAuthStatus, storefrontOnly]);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      updateSessionToken(null);
      setSiteAuthStatus((prev) => ({
        mode: prev?.mode || 'env',
        authenticated: false,
        expiresAt: null,
      }));
    });
    return () => setUnauthorizedHandler(null);
  }, [updateSessionToken]);

  const loadAll = useCallback(async () => {
    setStatusLoading(true);
    try {
      const conn = await fetchStatus();
      setStatus(conn);

      if (conn.connected) {
        setProfilesLoading(true);
        setCatalogLoading(true);
        setWebhooksLoading(true);

        const [profilesRes, packagesRes, variantsRes, webhooksRes] = await Promise.allSettled([
          fetchProfiles(50),
          fetchCatalogPackages(100),
          fetchCatalogVariants(),
          fetchWebhooks(),
        ]);

        if (profilesRes.status === 'fulfilled') {
          setProfiles(profilesRes.value);
          setProfilesError(null);
        } else {
          setProfilesError(
            profilesRes.reason instanceof ApiClientError
              ? profilesRes.reason.payload
              : { status: 500, title: 'Failed to load profiles' }
          );
        }

        if (packagesRes.status === 'fulfilled') {
          setCatalogPackages(packagesRes.value);
          setCatalogError(null);
        } else {
          setCatalogError(
            packagesRes.reason instanceof ApiClientError
              ? packagesRes.reason.payload
              : { status: 500, title: 'Failed to load package catalog' }
          );
        }

        if (variantsRes.status === 'fulfilled') {
          setCatalogVariants(variantsRes.value);
        }

        if (webhooksRes.status === 'fulfilled') {
          setWebhooks(webhooksRes.value);
          setWebhooksError(null);
        } else {
          setWebhooksError(
            webhooksRes.reason instanceof ApiClientError
              ? webhooksRes.reason.payload
              : { status: 500, title: 'Failed to load webhooks' }
          );
        }

        setProfilesLoading(false);
        setCatalogLoading(false);
        setWebhooksLoading(false);
      }
    } catch (err) {
      setStatus({
        configured: false,
        connected: false,
        environment: 'test',
        apiBaseUrl: 'https://connect.test.firsty.app/api/v3',
        clientIdConfigured: null,
        tokenCachedUntil: null,
        account: null,
        profileCount: null,
        error:
          err instanceof ApiClientError
            ? err.payload
            : {
                status: 500,
                title: 'Backend unreachable',
                detail: err instanceof Error ? err.message : 'Could not reach /api/firsty/status',
              },
      });
    } finally {
      setStatusLoading(false);
    }
  }, []);

  const isAuthenticated = Boolean(sessionToken && siteAuthStatus?.authenticated);

  useEffect(() => {
    if (isAuthenticated) {
      void loadAll();
    }
  }, [isAuthenticated, loadAll]);

  const handleLockSite = async () => {
    const tokenToRevoke = sessionToken;
    updateSessionToken(null);
    setStatus(null);
    setProfiles([]);
    setCatalogPackages([]);
    setCatalogVariants([]);
    setWebhooks([]);
    setLatestOrder(null);
    setSelectedEsimKey(null);
    try {
      await logoutAdmin(tokenToRevoke);
    } catch {
      // Clear local session regardless.
    }
    await refreshSiteAuthStatus(null);
  };

  const handleAuthenticated = (token: string, mode: 'env' | 'claimed', expiresAt: string) => {
    updateSessionToken(token);
    setSiteAuthStatus({ mode, authenticated: true, expiresAt });
  };

  const handleOrderComplete = (result: OrderEsimResponse) => {
    setLatestOrder(result);
    setSelectedEsimKey({
      profileReference: result.esim.profileReference,
      esimReference: result.esim.esimReference,
    });
    void loadAll();
  };

  const handleInspectEsim = (profileReference: string, esimReference: string) => {
    setSelectedEsimKey({ profileReference, esimReference });
    setActiveTab('inventory');
  };

  // Dedicated Public Live Storefront Port (e.g. Port 8112): never expose Admin / SiteAuthGate
  const orderMatch = /^\/(?:shop\/)?order\/([a-f0-9]{40,128})\/?$/.exec(pathname);
  if (orderMatch) {
    return (
      <>
        <ShopOrderReceiptView
          orderToken={orderMatch[1]}
          activeTheme={activeTheme}
          storefrontOnly={storefrontOnly}
          onOpenThemePicker={() => setThemeModalOpen(true)}
          onNavigate={navigate}
        />
        <ThemeSwitcherModal
          open={themeModalOpen}
          activeTheme={activeTheme}
          onSelectTheme={setActiveTheme}
          onClose={() => setThemeModalOpen(false)}
        />
      </>
    );
  }

  if (storefrontOnly || pathname === '/shop' || pathname === '/shop/') {
    return (
      <>
        <ShopStorefrontView
          activeTheme={activeTheme}
          storefrontOnly={storefrontOnly}
          onOpenThemePicker={() => setThemeModalOpen(true)}
          onNavigate={navigate}
        />
        <ThemeSwitcherModal
          open={themeModalOpen}
          activeTheme={activeTheme}
          onSelectTheme={setActiveTheme}
          onClose={() => setThemeModalOpen(false)}
        />
      </>
    );
  }

  if (!isAuthenticated) {
    return (
      <>
        <SiteAuthGate
          authStatus={siteAuthStatus}
          loading={siteAuthLoading}
          activeTheme={activeTheme}
          onOpenThemePicker={() => setThemeModalOpen(true)}
          onOpenShop={() => navigate('/shop')}
          onAuthenticated={handleAuthenticated}
        />
        <ThemeSwitcherModal
          open={themeModalOpen}
          activeTheme={activeTheme}
          onSelectTheme={setActiveTheme}
          onClose={() => setThemeModalOpen(false)}
        />
      </>
    );
  }

  const currentNav = NAV_ITEMS.find((n) => n.id === activeTab) || NAV_ITEMS[0];
  const currentThemeDef = THEMES.find((t) => t.id === activeTheme) || THEMES[0];

  return (
    <div className="min-h-screen bg-canvas text-ink flex flex-col lg:flex-row">
      {/* Desktop Sidebar Navigation (248px, lg+) */}
      <aside className="hidden lg:flex lg:w-[248px] lg:shrink-0 bg-surface border-r border-line flex-col">
        <div className="h-16 px-6 border-b border-line flex items-center">
          <span className="text-base font-bold tracking-tight text-ink whitespace-nowrap shrink-0">
            highfish AI
          </span>
        </div>

        <nav className="p-3 flex flex-col gap-1" aria-label="Primary navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`flex items-center gap-2.5 px-3 py-2 text-sm font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-accent-soft text-accent'
                    : 'text-ink-secondary hover:bg-surface-muted hover:text-ink'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="mt-auto p-4 border-t border-line space-y-2.5">
          <button
            type="button"
            onClick={() => setThemeModalOpen(true)}
            className="w-full flex items-center justify-between gap-2 px-3 py-2 text-xs font-medium text-ink-secondary bg-canvas border border-line rounded-md hover:bg-surface-muted transition-colors"
          >
            <span className="inline-flex items-center gap-2 min-w-0">
              <Palette className="w-3.5 h-3.5 text-accent shrink-0" />
              <span className="truncate">{currentThemeDef.name}</span>
            </span>
            <span className="text-[11px] text-ink-muted shrink-0">Theme</span>
          </button>

          <button
            type="button"
            onClick={() => navigate('/shop')}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-accent bg-accent-soft rounded-md hover:opacity-90 transition-opacity"
          >
            <ShoppingBag className="w-3.5 h-3.5 shrink-0" />
            <span>Customer Storefront</span>
          </button>

          <button
            type="button"
            onClick={() => void handleLockSite()}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-ink-secondary bg-surface border border-line rounded-md hover:bg-surface-muted hover:text-ink transition-colors"
          >
            <Lock className="w-3.5 h-3.5 shrink-0" />
            <span>Lock Site</span>
          </button>

          <div className="px-1 pt-1 text-xs text-ink-muted space-y-1.5">
            <p className="font-medium text-ink-secondary">Firsty Connect v3</p>
            <p className="leading-relaxed">
              Credentials stay server-side. Real <code className="font-mono text-ink-secondary">travel_ota</code> eSIMs draw on balance credit.
            </p>
            <a
              href={TOP_UP_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-medium text-accent hover:underline"
            >
              <span>Firsty Billing Top-Up</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        </div>
      </aside>

      {/* Main Viewport */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Mobile Sticky Top App Bar (52px height, lg:hidden) */}
        <header className="lg:hidden sticky top-0 z-30 h-[52px] px-2 bg-surface/90 backdrop-blur-md border-b border-line flex items-center justify-between gap-1">
          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() => setThemeModalOpen(true)}
              aria-label="Switch theme"
              className="min-h-[44px] min-w-[44px] flex items-center justify-center text-ink-secondary hover:text-ink rounded-lg"
            >
              <Palette className="w-5 h-5 text-accent" />
            </button>
          </div>

          <h1 className="text-sm font-semibold text-ink truncate text-center">
            highfish AI · {currentNav.breadcrumb}
          </h1>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() => void loadAll()}
              disabled={statusLoading}
              aria-label="Sync Firsty API"
              className="min-h-[44px] min-w-[44px] flex items-center justify-center text-accent hover:bg-accent-soft rounded-lg disabled:opacity-50"
            >
              <RefreshCw className={`w-5 h-5 ${statusLoading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={() => void handleLockSite()}
              aria-label="Lock site"
              className="min-h-[44px] min-w-[44px] flex items-center justify-center text-ink-secondary hover:text-ink rounded-lg"
            >
              <Lock className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Desktop Top Bar (lg+) */}
        <header className="hidden lg:flex h-16 px-6 bg-surface border-b border-line items-center justify-between gap-8">
          <div className="flex items-center gap-2 text-sm min-w-0">
            <span className="text-ink-muted whitespace-nowrap shrink-0">Firsty Integration</span>
            <span className="text-line" aria-hidden="true">
              /
            </span>
            <h1 className="font-semibold text-ink truncate">{currentNav.breadcrumb}</h1>
          </div>

          <div className="shrink-0">
            <button
              type="button"
              onClick={() => void loadAll()}
              disabled={statusLoading}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-accent-fg bg-accent hover:bg-accent-hover disabled:opacity-45 rounded-md transition-colors whitespace-nowrap shrink-0"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${statusLoading ? 'animate-spin' : ''}`} />
              <span>Sync Firsty API</span>
            </button>
          </div>
        </header>

        {/* Main Content (extra bottom padding on mobile for fixed 64px tab bar) */}
        <main className="flex-1 px-4 pt-4 pb-24 lg:p-8 max-w-[1200px] w-full mx-auto space-y-6">
          {/* Connection error / missing credentials alert */}
          {!statusLoading && status && !status.connected && (
            <div className="bg-danger-bg border border-danger-border rounded-xl lg:rounded-md p-4 flex items-start gap-3 text-sm text-danger">
              <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="font-semibold">
                  {status.error?.title || 'Firsty API connection unavailable'}
                </p>
                <p className="text-xs opacity-90 leading-relaxed">
                  {status.error?.detail ||
                    'Verify FIRSTY_CLIENT_ID and FIRSTY_CLIENT_SECRET in AI Studio Settings -> Secrets, then click Sync Firsty API.'}
                </p>
                {status.error?.requestId && (
                  <p className="text-[11px] font-mono opacity-80">
                    Request ID: {status.error.requestId}
                  </p>
                )}
              </div>
            </div>
          )}

          {activeTab === 'order' && (
            <OrderEsimView
              status={status}
              statusLoading={statusLoading}
              onOrderComplete={handleOrderComplete}
              latestOrder={latestOrder}
              onInspectEsim={handleInspectEsim}
            />
          )}

          {activeTab === 'inventory' && (
            <EsimInventoryView
              profiles={profiles}
              loading={profilesLoading}
              error={profilesError}
              catalogPackages={catalogPackages}
              selectedKey={selectedEsimKey}
              onSelect={(profileReference, esimReference) =>
                setSelectedEsimKey({ profileReference, esimReference })
              }
              onRefreshProfiles={() => void loadAll()}
            />
          )}

          {activeTab === 'catalog' && (
            <PlanCatalogView
              packages={catalogPackages}
              variants={catalogVariants}
              loading={catalogLoading}
              error={catalogError}
            />
          )}

          {activeTab === 'integration' && (
            <ApiIntegrationView
              webhooks={webhooks}
              loading={webhooksLoading}
              error={webhooksError}
            />
          )}

          {activeTab === 'admin' && (
            <AdminConsoleView
              status={status}
              profiles={profiles}
              webhooks={webhooks}
              catalogPackages={catalogPackages}
              activeTheme={activeTheme}
              onSelectTheme={setActiveTheme}
              adminToken={sessionToken}
              onAdminTokenChange={(nextToken) => {
                if (!nextToken) {
                  void handleLockSite();
                } else {
                  updateSessionToken(nextToken);
                }
              }}
              onRefreshData={() => void loadAll()}
              onNavigate={navigate}
            />
          )}
        </main>
      </div>

      {/* Mobile Fixed Bottom Tab Bar (64px + safe-area, lg:hidden) */}
      <nav
        aria-label="Mobile navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-surface/92 backdrop-blur-md border-t border-line pb-safe"
      >
        <div className="grid grid-cols-5 h-16">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`flex flex-col items-center justify-center gap-1 min-h-[44px] transition-colors ${
                  active ? 'text-accent' : 'text-ink-muted hover:text-ink'
                }`}
              >
                <Icon className="w-5 h-5 shrink-0" strokeWidth={active ? 2.25 : 1.75} />
                <span className="text-[10px] font-medium tracking-tight leading-none whitespace-nowrap">
                  {item.mobileLabel}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Quick 5-Theme Switcher Sheet / Modal */}
      <ThemeSwitcherModal
        open={themeModalOpen}
        activeTheme={activeTheme}
        onSelectTheme={setActiveTheme}
        onClose={() => setThemeModalOpen(false)}
      />
    </div>
  );
}
