// Chatterbox CB1.1 — Curated Signature Theme Library (Starting Clean with Crystal Minimal Default)

export type ThemeKey = string;
export type ThemeEffectTier = 'high' | 'lite' | 'normal';

export type ThemeEffect =
  | 'none'
  | 'petals'
  | 'aurora'
  | 'fireflies'
  | 'bubbles'
  | 'neon'
  | 'leaves'
  | 'orbs'
  | 'stars';

export interface ThemePalette {
  bg: string;
  surface: string;
  elevated: string;
  border: string;
  text: string;
  muted: string;
  accent: string;
  accentHover: string;
  violet: string;
  success: string;
  danger: string;
  warning: string;
}

export interface ThemeDefinition {
  key: ThemeKey;
  name: string;
  emoji: string;
  tagline: string;
  category: string;
  isDark: boolean;
  swatch: [string, string, string];
  effect: ThemeEffect;
  effectTier: ThemeEffectTier;
  palette: ThemePalette;
}

export const THEME_CATEGORIES: string[] = ['Signature'];

export const CHATTERBOX_THEMES: ThemeDefinition[] = [
  {
    key: 'crystal-glass',
    name: 'Crystal Minimal',
    emoji: '💎',
    tagline: 'Default Apple Glass 2.0 translucent white & cobalt',
    category: 'Signature',
    isDark: false,
    swatch: ['#f4f7fc', '#ffffff', '#007aff'],
    effect: 'orbs',
    effectTier: 'lite',
    palette: {
      bg: '244 247 252',
      surface: '255 255 255',
      elevated: '237 241 248',
      border: '218 225 236',
      text: '15 23 42',
      muted: '96 109 130',
      accent: '0 122 255',
      accentHover: '0 100 220',
      violet: '88 86 214',
      success: '22 163 74',
      danger: '239 68 68',
      warning: '245 158 11',
    },
  },
];

const THEME_MAP = new Map<string, ThemeDefinition>(
  CHATTERBOX_THEMES.map((t) => [t.key, t])
);

export function getThemeDefinition(key?: string): ThemeDefinition {
  return (key && THEME_MAP.get(key)) || CHATTERBOX_THEMES[0];
}
