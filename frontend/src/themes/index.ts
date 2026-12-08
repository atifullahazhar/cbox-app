// Chatterbox CB1.1 — 11 Curated Animated Signature Themes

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
    swatch: ['#f4f7fc', '#dbeafe', '#007aff'],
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
  {
    key: 'cherry-blossom',
    name: 'Cherry Blossom',
    emoji: '🌸',
    tagline: 'Blush sakura glass with gently falling petals',
    category: 'Signature',
    isDark: false,
    swatch: ['#fff1f5', '#fbcfe8', '#ec4899'],
    effect: 'petals',
    effectTier: 'high',
    palette: {
      bg: '255 244 248',
      surface: '255 255 255',
      elevated: '253 232 240',
      border: '249 198 218',
      text: '56 18 35',
      muted: '138 72 102',
      accent: '236 72 153',
      accentHover: '219 39 119',
      violet: '192 38 211',
      success: '22 163 74',
      danger: '225 29 72',
      warning: '217 119 6',
    },
  },
  {
    key: 'glassmorphic',
    name: 'Glassmorphic',
    emoji: '🫧',
    tagline: 'Liquid frosted crystal glass & floating orbs',
    category: 'Signature',
    isDark: false,
    swatch: ['#eef6ff', '#e0e7ff', '#38bdf8'],
    effect: 'bubbles',
    effectTier: 'high',
    palette: {
      bg: '238 246 255',
      surface: '255 255 255',
      elevated: '226 239 254',
      border: '199 221 250',
      text: '12 29 56',
      muted: '74 102 140',
      accent: '14 165 233',
      accentHover: '2 132 199',
      violet: '99 102 241',
      success: '16 185 129',
      danger: '239 68 68',
      warning: '245 158 11',
    },
  },
  {
    key: 'minecraft',
    name: 'Minecraft',
    emoji: '🟩',
    tagline: 'Sky-voxel emerald glass & floating XP orbs',
    category: 'Signature',
    isDark: false,
    swatch: ['#dcfce7', '#bae6fd', '#16a34a'],
    effect: 'leaves',
    effectTier: 'high',
    palette: {
      bg: '234 248 240',
      surface: '255 255 255',
      elevated: '220 245 230',
      border: '175 225 194',
      text: '15 41 26',
      muted: '68 110 85',
      accent: '22 163 74',
      accentHover: '21 128 61',
      violet: '14 165 233',
      success: '34 197 94',
      danger: '220 38 38',
      warning: '217 119 6',
    },
  },
  {
    key: 'galaxy',
    name: 'Galaxy',
    emoji: '🌌',
    tagline: 'Deep cosmic nebula glass & twinkling starfield',
    category: 'Signature',
    isDark: true,
    swatch: ['#0d0821', '#3b0764', '#a855f7'],
    effect: 'stars',
    effectTier: 'high',
    palette: {
      bg: '11 7 28',
      surface: '22 15 52',
      elevated: '34 24 76',
      border: '68 48 130',
      text: '245 243 255',
      muted: '168 158 214',
      accent: '168 85 247',
      accentHover: '147 51 234',
      violet: '56 189 248',
      success: '74 222 128',
      danger: '251 113 133',
      warning: '250 204 21',
    },
  },
  {
    key: 'iron-man',
    name: 'Iron Man',
    emoji: '🦾',
    tagline: 'Stark crimson-gold HUD & cyan Arc-Reactor pulse',
    category: 'Signature',
    isDark: true,
    swatch: ['#26080c', '#991b1b', '#f59e0b'],
    effect: 'neon',
    effectTier: 'high',
    palette: {
      bg: '24 7 10',
      surface: '42 13 18',
      elevated: '62 20 26',
      border: '124 45 36',
      text: '255 247 237',
      muted: '226 175 152',
      accent: '245 158 11',
      accentHover: '217 119 6',
      violet: '56 189 248',
      success: '52 211 153',
      danger: '248 113 113',
      warning: '250 204 21',
    },
  },
  {
    key: 'dr-doom',
    name: 'Dr Doom',
    emoji: '🟢',
    tagline: 'Latverian titanium & arcane emerald sparks',
    category: 'Signature',
    isDark: true,
    swatch: ['#071410', '#14532d', '#10b981'],
    effect: 'fireflies',
    effectTier: 'high',
    palette: {
      bg: '7 18 14',
      surface: '14 31 25',
      elevated: '22 46 38',
      border: '38 86 68',
      text: '236 253 245',
      muted: '134 192 168',
      accent: '16 185 129',
      accentHover: '5 150 105',
      violet: '52 211 153',
      success: '74 222 128',
      danger: '248 113 113',
      warning: '251 191 36',
    },
  },
  {
    key: 'void',
    name: 'Void',
    emoji: '🕳️',
    tagline: 'Pitch-black AMOLED obsidian & singularity mist',
    category: 'Signature',
    isDark: true,
    swatch: ['#000000', '#11111b', '#818cf8'],
    effect: 'stars',
    effectTier: 'lite',
    palette: {
      bg: '2 3 8',
      surface: '11 13 22',
      elevated: '20 24 38',
      border: '38 44 68',
      text: '248 250 252',
      muted: '148 163 184',
      accent: '129 140 248',
      accentHover: '99 102 241',
      violet: '192 132 252',
      success: '74 222 128',
      danger: '248 113 113',
      warning: '251 191 36',
    },
  },
  {
    key: 'jungle',
    name: 'Jungle',
    emoji: '🌿',
    tagline: 'Lush rainforest emerald & glowing fireflies',
    category: 'Signature',
    isDark: true,
    swatch: ['#061a12', '#166534', '#4ade80'],
    effect: 'fireflies',
    effectTier: 'high',
    palette: {
      bg: '6 22 15',
      surface: '13 38 26',
      elevated: '20 56 38',
      border: '36 92 64',
      text: '240 253 244',
      muted: '145 204 168',
      accent: '34 197 94',
      accentHover: '22 163 74',
      violet: '163 230 53',
      success: '74 222 128',
      danger: '248 113 113',
      warning: '250 204 21',
    },
  },
  {
    key: 'neon',
    name: 'Neon',
    emoji: '⚡',
    tagline: 'Electric cyan-magenta synthwave cyber glass',
    category: 'Signature',
    isDark: true,
    swatch: ['#0a061c', '#701a75', '#22d3ee'],
    effect: 'aurora',
    effectTier: 'high',
    palette: {
      bg: '10 6 28',
      surface: '20 12 48',
      elevated: '34 20 74',
      border: '82 42 138',
      text: '250 245 255',
      muted: '188 162 224',
      accent: '34 211 238',
      accentHover: '6 182 212',
      violet: '236 72 153',
      success: '74 222 128',
      danger: '251 113 133',
      warning: '250 204 21',
    },
  },
  {
    key: 'golden',
    name: 'Golden',
    emoji: '👑',
    tagline: 'Royal champagne gold & floating gold dust',
    category: 'Signature',
    isDark: true,
    swatch: ['#161108', '#785512', '#eab308'],
    effect: 'orbs',
    effectTier: 'high',
    palette: {
      bg: '20 16 8',
      surface: '34 27 14',
      elevated: '50 40 20',
      border: '104 82 36',
      text: '254 252 232',
      muted: '214 192 136',
      accent: '234 179 8',
      accentHover: '202 138 4',
      violet: '251 191 36',
      success: '74 222 128',
      danger: '248 113 113',
      warning: '250 204 21',
    },
  },
];

const THEME_MAP = new Map<string, ThemeDefinition>(
  CHATTERBOX_THEMES.map((t) => [t.key, t])
);

export function getThemeDefinition(key?: string): ThemeDefinition {
  return (key && THEME_MAP.get(key)) || CHATTERBOX_THEMES[0];
}
