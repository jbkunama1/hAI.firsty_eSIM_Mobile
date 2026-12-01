import { useState, type FormEvent } from 'react';
import { Eye, EyeOff, KeyRound, Loader2, Lock, Palette, ShoppingBag } from 'lucide-react';
import { claimAdminAccount, loginAdmin } from '../lib/api';
import { THEMES, type ThemeId } from '../lib/themes';
import type { AdminAuthStatus } from '../types/firsty';

interface SiteAuthGateProps {
  authStatus: AdminAuthStatus | null;
  loading: boolean;
  activeTheme: ThemeId;
  onOpenThemePicker: () => void;
  onOpenShop?: () => void;
  onAuthenticated: (token: string, mode: 'env' | 'claimed', expiresAt: string) => void;
}

export function SiteAuthGate({
  authStatus,
  loading,
  activeTheme,
  onOpenThemePicker,
  onOpenShop,
  onAuthenticated,
}: SiteAuthGateProps) {
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isSetup = authStatus?.mode === 'unclaimed';
  const currentTheme = THEMES.find((t) => t.id === activeTheme) || THEMES[0];

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const trimmed = password.trim();
    if (!trimmed) {
      setError('Enter a password to continue.');
      return;
    }

    if (isSetup) {
      if (trimmed.length < 8) {
        setError('Choose a password with at least 8 characters.');
        return;
      }
      if (trimmed !== confirmPassword.trim()) {
        setError('Passwords do not match.');
        return;
      }
      setSubmitting(true);
      try {
        const res = await claimAdminAccount(trimmed);
        setPassword('');
        setConfirmPassword('');
        onAuthenticated(res.token, 'claimed', res.expiresAt);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Could not set site password.');
      } finally {
        setSubmitting(false);
      }
      return;
    }

    setSubmitting(true);
    try {
      const res = await loginAdmin(trimmed);
      setPassword('');
      onAuthenticated(res.token, authStatus?.mode === 'env' ? 'env' : 'claimed', res.expiresAt);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Incorrect password.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-canvas text-ink flex flex-col">
      <header className="h-16 px-4 sm:px-6 flex items-center justify-between border-b border-line bg-surface">
        <span className="text-base font-bold tracking-tight text-ink whitespace-nowrap shrink-0">
          highfish AI
        </span>
        <div className="flex items-center gap-2 shrink-0">
          {onOpenShop && (
            <button
              type="button"
              onClick={onOpenShop}
              className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[44px] lg:min-h-0 text-xs font-medium text-accent bg-accent-soft rounded-lg lg:rounded-md hover:opacity-90 transition-opacity whitespace-nowrap shrink-0"
            >
              <ShoppingBag className="w-3.5 h-3.5" />
              <span>eSIM Shop</span>
            </button>
          )}
          <button
            type="button"
            onClick={onOpenThemePicker}
            className="inline-flex items-center gap-2 px-3 py-2 min-h-[44px] lg:min-h-0 text-xs font-medium text-ink-secondary bg-canvas border border-line rounded-lg lg:rounded-md hover:bg-surface-muted transition-colors whitespace-nowrap shrink-0"
          >
            <Palette className="w-4 h-4 text-accent" />
            <span className="hidden sm:inline">{currentTheme.name}</span>
          </button>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center p-4 sm:p-6">
        <div className="w-full max-w-md bg-surface border border-line rounded-2xl lg:rounded-md p-6 sm:p-8 space-y-6">
          <div className="space-y-2">
            <div className="w-10 h-10 rounded-xl bg-accent-soft text-accent flex items-center justify-center">
              {isSetup ? <KeyRound className="w-5 h-5" /> : <Lock className="w-5 h-5" />}
            </div>
            <h1 className="text-xl font-semibold tracking-tight text-ink">
              {loading
                ? 'Checking access...'
                : isSetup
                  ? 'Set Site Password'
                  : 'Sign In to highfish AI'}
            </h1>
            <p className="text-sm text-ink-secondary leading-relaxed">
              {loading
                ? 'Verifying server authentication configuration.'
                : isSetup
                  ? 'Create a password (at least 8 characters) to lock this site and all Firsty eSIM endpoints. You can also set SITE_PASSWORD in AI Studio Settings -> Secrets.'
                  : 'Enter the site password to access eSIM provisioning, inventory, usage, and admin controls.'}
            </p>
          </div>

          {loading ? (
            <div className="py-6 flex items-center justify-center gap-2 text-sm text-ink-muted">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Connecting...</span>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label
                  htmlFor="site-password"
                  className="block text-xs font-medium text-ink-secondary mb-1.5"
                >
                  {isSetup ? 'New Site Password' : 'Password'}
                </label>
                <div className="relative">
                  <input
                    id="site-password"
                    type={showPassword ? 'text' : 'password'}
                    autoFocus
                    autoComplete={isSetup ? 'new-password' : 'current-password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={isSetup ? 'Minimum 8 characters' : 'Enter site password'}
                    className="w-full min-h-[46px] rounded-xl lg:rounded-md border border-line bg-canvas pl-3.5 pr-11 py-2.5 text-sm text-ink placeholder:text-ink-muted focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-1 top-1/2 -translate-y-1/2 min-h-[40px] min-w-[40px] flex items-center justify-center text-ink-muted hover:text-ink rounded-md"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {isSetup && (
                <div>
                  <label
                    htmlFor="site-password-confirm"
                    className="block text-xs font-medium text-ink-secondary mb-1.5"
                  >
                    Confirm Site Password
                  </label>
                  <input
                    id="site-password-confirm"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter password"
                    className="w-full min-h-[46px] rounded-xl lg:rounded-md border border-line bg-canvas px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-muted focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
                  />
                </div>
              )}

              {error && (
                <p
                  role="alert"
                  className="text-xs text-danger bg-danger-bg border border-danger-border rounded-lg lg:rounded-md px-3.5 py-2.5"
                >
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 min-h-[48px] text-sm font-medium text-accent-fg bg-accent hover:bg-accent-hover disabled:opacity-50 rounded-xl lg:rounded-md transition-colors whitespace-nowrap"
              >
                {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>{isSetup ? 'Set Password & Unlock' : 'Unlock Site'}</span>
              </button>
            </form>
          )}
        </div>
      </main>
    </div>
  );
}
