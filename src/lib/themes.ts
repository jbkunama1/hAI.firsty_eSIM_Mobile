export type ThemeId =
  | 'maritime-light'
  | 'obsidian-night'
  | 'nordic-pine'
  | 'amber-atelier'
  | 'oceanic-teal';

export interface ThemeDefinition {
  id: ThemeId;
  name: string;
  mode: 'Light' | 'Dark';
  description: string;
  swatches: {
    canvas: string;
    surface: string;
    accent: string;
    ink: string;
  };
}

export const THEMES: ThemeDefinition[] = [
  {
    id: 'maritime-light',
    name: 'Maritime Slate',
    mode: 'Light',
    description: 'Crisp cool-slate canvas with cobalt primary controls.',
    swatches: {
      canvas: '#F8FAFC',
      surface: '#FFFFFF',
      accent: '#0F4C81',
      ink: '#0F172A',
    },
  },
  {
    id: 'obsidian-night',
    name: 'Obsidian Night',
    mode: 'Dark',
    description: 'Low-glare midnight slate with sky-cobalt highlights.',
    swatches: {
      canvas: '#0B1120',
      surface: '#111827',
      accent: '#38BDF8',
      ink: '#F1F5F9',
    },
  },
  {
    id: 'nordic-pine',
    name: 'Nordic Forest',
    mode: 'Light',
    description: 'Clean botanical mist surface with deep pine accents.',
    swatches: {
      canvas: '#F5F8F6',
      surface: '#FFFFFF',
      accent: '#14532D',
      ink: '#111D18',
    },
  },
  {
    id: 'amber-atelier',
    name: 'Graphite Amber',
    mode: 'Dark',
    description: 'Precision charcoal graphite paired with warm amber.',
    swatches: {
      canvas: '#121214',
      surface: '#1A1A1F',
      accent: '#F59E0B',
      ink: '#F4F4F5',
    },
  },
  {
    id: 'oceanic-teal',
    name: 'Deep Harbor',
    mode: 'Dark',
    description: 'Deep oceanic slate with high-contrast harbor teal.',
    swatches: {
      canvas: '#07151C',
      surface: '#0D202A',
      accent: '#14B8A6',
      ink: '#ECFEFF',
    },
  },
];

const STORAGE_KEY = 'highfish-ai-theme';

export function getInitialTheme(): ThemeId {
  if (typeof window === 'undefined') return 'maritime-light';
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY) as ThemeId | null;
    if (saved && THEMES.some((t) => t.id === saved)) {
      return saved;
    }
  } catch {
    // Ignore storage access errors in restricted iframes.
  }
  return 'maritime-light';
}

export function applyTheme(themeId: ThemeId): void {
  if (typeof document === 'undefined') return;
  const def = THEMES.find((t) => t.id === themeId) || THEMES[0];
  document.documentElement.dataset.theme = def.id;
  if (def.mode === 'Dark') {
    document.documentElement.classList.add('dark');
  } else {
    document.documentElement.classList.remove('dark');
  }
  try {
    window.localStorage.setItem(STORAGE_KEY, def.id);
  } catch {
    // Ignore storage write errors.
  }
}
