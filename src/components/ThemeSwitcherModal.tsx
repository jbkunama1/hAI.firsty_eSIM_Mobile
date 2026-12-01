import { Check, X } from 'lucide-react';
import { THEMES, type ThemeId } from '../lib/themes';

interface ThemeSwitcherModalProps {
  open: boolean;
  activeTheme: ThemeId;
  onSelectTheme: (themeId: ThemeId) => void;
  onClose: () => void;
}

export function ThemeSwitcherModal({
  open,
  activeTheme,
  onSelectTheme,
  onClose,
}: ThemeSwitcherModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="theme-picker-title"
      onClick={onClose}
    >
      <div
        className="bg-surface border border-line rounded-t-3xl sm:rounded-xl max-w-md w-full p-5 sm:p-6 space-y-4 pb-safe"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1.5 bg-line rounded-full mx-auto sm:hidden" aria-hidden="true" />
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 id="theme-picker-title" className="text-base font-semibold text-ink">
              Select Theme
            </h2>
            <p className="text-xs text-ink-muted mt-0.5">5 high-contrast light and dark palettes</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close theme selector"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center text-ink-muted hover:text-ink rounded-lg hover:bg-surface-muted"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-2">
          {THEMES.map((theme) => {
            const selected = theme.id === activeTheme;
            return (
              <button
                key={theme.id}
                type="button"
                onClick={() => {
                  onSelectTheme(theme.id);
                  onClose();
                }}
                className={`w-full min-h-[56px] px-3.5 py-2.5 rounded-xl border flex items-center justify-between gap-3 text-left transition-colors ${
                  selected
                    ? 'border-accent bg-accent-soft'
                    : 'border-line bg-surface hover:bg-surface-muted'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="flex items-center gap-1 shrink-0" aria-hidden="true">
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
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-ink truncate">
                      {theme.name}{' '}
                      <span className="font-normal text-xs text-ink-muted">· {theme.mode}</span>
                    </p>
                    <p className="text-xs text-ink-muted truncate">{theme.description}</p>
                  </div>
                </div>
                {selected && <Check className="w-4 h-4 text-accent shrink-0" />}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
