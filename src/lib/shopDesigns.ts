import type { ShopDesignId } from '../types/firsty';

export const HERO_IMAGE_PRESETS: Array<{
  id: string;
  label: string;
  url: string;
  description: string;
}> = [
  {
    id: 'atlas-coast',
    label: 'Mediterranean Coast',
    url: '/src/assets/images/hero_atlas_travel_1796166567868.jpg',
    description: 'Golden-hour alpine coast & travertine terrace',
  },
  {
    id: 'obsidian-terminal',
    label: 'Twilight Terminal',
    url: '/src/assets/images/hero_obsidian_horizon_1796166570313.jpg',
    description: 'High-contrast dusk airport & skyline glass',
  },
  {
    id: 'horizon-lounge',
    label: 'Alpine Lounge',
    url: '/src/assets/images/hero_horizon_lounge_1796166571434.jpg',
    description: 'Scandinavian oak lounge above sunlit peaks',
  },
];

export const SHOP_ACCENT_PRESETS: Array<{ label: string; value: string }> = [
  { label: 'Theme Default', value: '' },
  { label: 'Cobalt Blue', value: '#1d4ed8' },
  { label: 'Teal Signal', value: '#0f766e' },
  { label: 'Alpine Pine', value: '#15803d' },
  { label: 'Warm Amber', value: '#b45309' },
  { label: 'Crimson Pulse', value: '#be123c' },
  { label: 'Obsidian Ink', value: '#18181b' },
];

export interface ShopDesignDefinition {
  id: ShopDesignId;
  name: string;
  category: string;
  description: string;
  defaultHeroImage: string;
  previewPalette: {
    bg: string;
    card: string;
    accent: string;
    ink: string;
  };
}

export const SHOP_DESIGNS: ShopDesignDefinition[] = [
  {
    id: 'atlas-editorial',
    name: 'Atlas Editorial',
    category: 'Luxury Travel Magazine',
    description:
      'Split 16:9 editorial hero, numbered capability pillars, and high-trust travel cards with destination search.',
    defaultHeroImage: '/src/assets/images/hero_atlas_travel_1796166567868.jpg',
    previewPalette: {
      bg: '#f8f7f4',
      card: '#ffffff',
      accent: '#1d4ed8',
      ink: '#0f172a',
    },
  },
  {
    id: 'obsidian-velocity',
    name: 'Obsidian Velocity',
    category: 'High-Contrast Tech Drop',
    description:
      'Full-bleed dark-obsidian photographic banner, live network metrics strip, and asymmetric bento tariff grid.',
    defaultHeroImage: '/src/assets/images/hero_obsidian_horizon_1796166570313.jpg',
    previewPalette: {
      bg: '#09090b',
      card: '#18181b',
      accent: '#3b82f6',
      ink: '#fafafa',
    },
  },
  {
    id: 'swiss-telco',
    name: 'Swiss Precision',
    category: 'Direct Conversion Matrix',
    description:
      'Typographic grid with instant sort/search and a crisp side-by-side comparison table built for frequent flyers.',
    defaultHeroImage: '',
    previewPalette: {
      bg: '#ffffff',
      card: '#f4f4f5',
      accent: '#dc2626',
      ink: '#111827',
    },
  },
  {
    id: 'horizon-bento',
    name: 'Horizon Bento',
    category: 'Modern SaaS & Lounge Bento',
    description:
      'Asymmetric 12-column lounge hero paired with interactive continent jump-cards showing live plan counts.',
    defaultHeroImage: '/src/assets/images/hero_horizon_lounge_1796166571434.jpg',
    previewPalette: {
      bg: '#f5f5f4',
      card: '#ffffff',
      accent: '#0f766e',
      ink: '#1c1917',
    },
  },
  {
    id: 'nordic-minimal',
    name: 'Nordic Minimal',
    category: 'Serene Direct-to-Consumer',
    description:
      'Spacious centered headline, calm underline continent tabs, generous breathing room, and effortless checkout.',
    defaultHeroImage: '/src/assets/images/hero_horizon_lounge_1796166571434.jpg',
    previewPalette: {
      bg: '#fafaf9',
      card: '#ffffff',
      accent: '#15803d',
      ink: '#1f2937',
    },
  },
];

export const CONTINENT_LIST = [
  'Global',
  'Europe',
  'North America',
  'Asia-Pacific',
  'Latin America',
  'Middle East & Africa',
  'Oceania',
] as const;
