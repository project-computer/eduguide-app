/**
 * Design tokens ported from the EduGuide web client
 * (eduguide/client/src/styles/globals.css).
 *
 * The reference defines its palette in oklch(); React Native needs hex/rgba,
 * so scripts/convert-oklch.mjs converts each value. Each token below keeps the
 * reference custom property it maps to in a comment.
 *
 * Fonts: the reference uses LINE Seed Sans (EN + TH). The public fonts repo
 * (github.com/clickCA/fonts) only ships WOFF/WOFF2 files for LINE Seed, and
 * React Native cannot load WOFF on native platforms, so the app keeps the
 * platform font stack (see Fonts in src/constants/theme.ts).
 *
 * This module is pure TypeScript (no react-native import) so token logic can
 * be unit tested with node:test.
 */

export type ColorScheme = 'light' | 'dark';

export type ThemeColors = {
  // --- shadcn semantic tokens (the reference's source of truth) ---
  background: string; // --background
  foreground: string; // --foreground
  card: string; // --card
  cardForeground: string; // --card-foreground
  popover: string; // --popover
  popoverForeground: string; // --popover-foreground
  primary: string; // --primary
  primaryForeground: string; // --primary-foreground
  secondary: string; // --secondary
  secondaryForeground: string; // --secondary-foreground
  muted: string; // --muted
  mutedForeground: string; // --muted-foreground
  accent: string; // --accent
  accentForeground: string; // --accent-foreground
  destructive: string; // --destructive
  destructiveForeground: string; // --destructive-foreground
  border: string; // --border
  input: string; // --input
  ring: string; // --ring
  selected: string; // --selected
  selectedForeground: string; // --selected-foreground

  // --- sidebar tokens (kept for parity with the reference theme) ---
  sidebar: string; // --sidebar
  sidebarForeground: string; // --sidebar-foreground
  sidebarPrimary: string; // --sidebar-primary
  sidebarPrimaryForeground: string; // --sidebar-primary-foreground
  sidebarAccent: string; // --sidebar-accent
  sidebarAccentForeground: string; // --sidebar-accent-foreground
  sidebarBorder: string; // --sidebar-border
  sidebarRing: string; // --sidebar-ring

  // --- chart palette (data viz / achievements) ---
  chart1: string; // --chart-1
  chart2: string; // --chart-2
  chart3: string; // --chart-3
  chart4: string; // --chart-4
  chart5: string; // --chart-5
  chartMuted: string; // --chart-muted
  chartTrack: string; // --chart-track

  // --- app accent aliases (reference --accent-*) ---
  accentBlue: string; // --accent-blue
  accentBlueHover: string; // --accent-blue-hover
  accentBlueSoft: string; // --accent-blue-light / --accent-blue-bg (9% alpha)
  accentGreen: string; // --accent-green
  accentGreenSoft: string; // --accent-green-light (10% alpha)
  accentRed: string; // --accent-red
  accentRedSoft: string; // --accent-red-light (10% alpha)
  accentPurple: string; // --accent-purple
  accentPurpleSoft: string; // --accent-purple-light (10% alpha)
  accentYellow: string; // --accent-yellow
  accentYellowSoft: string; // --accent-yellow-light (10% alpha)
  accentTeal: string; // --accent-teal
  accentTealSoft: string; // --accent-teal-light (10% alpha)
  accentPink: string; // --accent-pink
  accentPinkSoft: string; // --accent-pink-light (10% alpha)
  accentGray: string; // --accent-gray
  accentGraySoft: string; // --accent-gray-light (10% alpha)

  // --- status colors used by badges and notices (derived for RN contrast) ---
  success: string;
  successForeground: string;
  successSoft: string;
  warning: string;
  warningForeground: string;
  warningSoft: string;
  info: string;
  infoForeground: string;
  infoSoft: string;

  // --- overlays ---
  overlay: string; // --shadow-overlay
  shadow: string;

  // --- legacy starter aliases (kept so existing components keep working) ---
  text: string; // alias of --foreground
  textSecondary: string; // alias of --muted-foreground
  backgroundElement: string; // alias of --muted
  backgroundSelected: string; // alias of --selected
};

export const lightColors: ThemeColors = {
  // shadcn semantic tokens (light) - oklch values from the reference
  background: '#FFFFFF', // oklch(1 0 0)
  foreground: '#0A0A0A', // oklch(0.145 0 0)
  card: '#FFFFFF', // oklch(1 0 0)
  cardForeground: '#0A0A0A', // oklch(0.145 0 0)
  popover: '#FFFFFF', // oklch(1 0 0)
  popoverForeground: '#0A0A0A', // oklch(0.145 0 0)
  primary: '#1447E6', // oklch(0.488 0.243 264.376)
  primaryForeground: '#EFF6FF', // oklch(0.97 0.014 254.604)
  secondary: '#F4F4F5', // oklch(0.967 0.001 286.375)
  secondaryForeground: '#18181B', // oklch(0.21 0.006 285.885)
  muted: '#F5F5F5', // oklch(0.97 0 0)
  mutedForeground: '#737373', // oklch(0.556 0 0)
  accent: '#F5F5F5', // oklch(0.97 0 0)
  accentForeground: '#171717', // oklch(0.205 0 0)
  destructive: '#E7000B', // oklch(0.577 0.245 27.325)
  destructiveForeground: '#FFFFFF', // literal in the reference
  border: '#E5E5E5', // oklch(0.922 0 0)
  input: '#E5E5E5', // oklch(0.922 0 0)
  ring: '#A1A1A1', // oklch(0.708 0 0)
  selected: '#E8F4FE', // literal --selected
  selectedForeground: '#155DFF', // literal --selected-foreground

  sidebar: '#FAFAFA', // oklch(0.985 0 0)
  sidebarForeground: '#0A0A0A', // oklch(0.145 0 0)
  sidebarPrimary: '#155DFC', // oklch(0.546 0.245 262.881)
  sidebarPrimaryForeground: '#EFF6FF', // oklch(0.97 0.014 254.604)
  sidebarAccent: '#F5F5F5', // oklch(0.97 0 0)
  sidebarAccentForeground: '#171717', // oklch(0.205 0 0)
  sidebarBorder: '#E5E5E5', // oklch(0.922 0 0)
  sidebarRing: '#A1A1A1', // oklch(0.708 0 0)

  chart1: '#8EC5FF', // oklch(0.809 0.105 251.813)
  chart2: '#2B7FFF', // oklch(0.623 0.214 259.815)
  chart3: '#009200', // oklch(0.546 0.245 149.574)
  chart4: '#1447E6', // oklch(0.488 0.243 264.376)
  chart5: '#193CB8', // oklch(0.424 0.199 265.638)
  chartMuted: '#B4B4B4', // literal --chart-muted
  chartTrack: '#E9E9E7', // literal --chart-track

  accentBlue: '#1447E6', // --accent-blue -> --primary
  accentBlueHover: '#0D4AD6', // literal --accent-blue-hover
  accentBlueSoft: 'rgba(20, 71, 230, 0.09)', // --accent-blue-bg: primary 9%
  accentGreen: '#009200', // --accent-green -> --chart-3
  accentGreenSoft: 'rgba(0, 146, 0, 0.1)', // --accent-green-light: 10%
  accentRed: '#E7000B', // --accent-red -> --destructive
  accentRedSoft: 'rgba(231, 0, 11, 0.1)', // --accent-red-light: 10%
  accentPurple: '#193CB8', // --accent-purple -> --chart-5
  accentPurpleSoft: 'rgba(25, 60, 184, 0.1)', // --accent-purple-light: 10%
  accentYellow: '#D69E2E', // literal --accent-yellow
  accentYellowSoft: 'rgba(214, 158, 46, 0.1)', // --accent-yellow-light: 10%
  accentTeal: '#319795', // literal --accent-teal
  accentTealSoft: 'rgba(49, 151, 149, 0.1)', // --accent-teal-light: 10%
  accentPink: '#D53F8C', // literal --accent-pink
  accentPinkSoft: 'rgba(213, 63, 140, 0.1)', // --accent-pink-light: 10%
  accentGray: '#718096', // literal --accent-gray
  accentGraySoft: 'rgba(113, 128, 150, 0.1)', // --accent-gray-light: 10%

  success: '#007A00', // readable shade of --chart-3
  successForeground: '#FFFFFF',
  successSoft: 'rgba(0, 146, 0, 0.12)',
  warning: '#B45309', // derived from --accent-yellow for 4.5:1 text contrast
  warningForeground: '#FFFFFF',
  warningSoft: 'rgba(214, 158, 46, 0.16)',
  info: '#1447E6', // --primary
  infoForeground: '#EFF6FF', // --primary-foreground
  infoSoft: 'rgba(20, 71, 230, 0.09)', // --accent-blue-light

  overlay: 'rgba(0, 0, 0, 0.4)', // --shadow-overlay (0.3, raised for RN legibility)
  shadow: '#000000',

  // legacy starter aliases
  text: '#0A0A0A',
  textSecondary: '#737373',
  backgroundElement: '#F5F5F5',
  backgroundSelected: '#E8F4FE',
};

export const darkColors: ThemeColors = {
  // shadcn semantic tokens (dark) - oklch values from the reference
  background: '#0A0A0A', // oklch(0.145 0 0)
  foreground: '#FAFAFA', // oklch(0.985 0 0)
  card: '#171717', // oklch(0.205 0 0)
  cardForeground: '#FAFAFA', // oklch(0.985 0 0)
  popover: '#171717', // oklch(0.205 0 0)
  popoverForeground: '#FAFAFA', // oklch(0.985 0 0)
  primary: '#193CB8', // oklch(0.424 0.199 265.638)
  primaryForeground: '#EFF6FF', // oklch(0.97 0.014 254.604)
  secondary: '#27272A', // oklch(0.274 0.006 286.033)
  secondaryForeground: '#FAFAFA', // oklch(0.985 0 0)
  muted: '#262626', // oklch(0.269 0 0)
  mutedForeground: '#A1A1A1', // oklch(0.708 0 0)
  accent: '#262626', // oklch(0.269 0 0)
  accentForeground: '#FAFAFA', // oklch(0.985 0 0)
  destructive: '#FF6467', // oklch(0.704 0.191 22.216)
  destructiveForeground: '#FAFAFA', // literal in the reference
  border: 'rgba(255, 255, 255, 0.1)', // oklch(1 0 0 / 10%)
  input: 'rgba(255, 255, 255, 0.15)', // oklch(1 0 0 / 15%)
  ring: '#737373', // oklch(0.556 0 0)
  selected: '#1E3A5F', // literal --selected
  selectedForeground: '#93C5FD', // literal --selected-foreground

  sidebar: '#171717', // oklch(0.205 0 0)
  sidebarForeground: '#FAFAFA', // oklch(0.985 0 0)
  sidebarPrimary: '#2B7FFF', // oklch(0.623 0.214 259.815)
  sidebarPrimaryForeground: '#EFF6FF', // oklch(0.97 0.014 254.604)
  sidebarAccent: '#262626', // oklch(0.269 0 0)
  sidebarAccentForeground: '#FAFAFA', // oklch(0.985 0 0)
  sidebarBorder: 'rgba(255, 255, 255, 0.1)', // oklch(1 0 0 / 10%)
  sidebarRing: '#737373', // oklch(0.556 0 0)

  chart1: '#8EC5FF', // oklch(0.809 0.105 251.813)
  chart2: '#2B7FFF', // oklch(0.623 0.214 259.815)
  chart3: '#009200', // oklch(0.546 0.245 149.574)
  chart4: '#1447E6', // oklch(0.488 0.243 264.376)
  chart5: '#193CB8', // oklch(0.424 0.199 265.638)
  chartMuted: '#6B7280', // literal --chart-muted (dark)
  chartTrack: '#27272A', // literal --chart-track (dark)

  accentBlue: '#193CB8', // --accent-blue -> --primary (dark)
  accentBlueHover: '#0D4AD6', // --accent-blue-hover is not overridden in .dark
  accentBlueSoft: 'rgba(25, 60, 184, 0.09)', // --accent-blue-light: primary 9%
  accentGreen: '#009200', // --accent-green -> --chart-3
  accentGreenSoft: 'rgba(0, 146, 0, 0.1)', // --accent-green-light: 10%
  accentRed: '#FF6467', // --accent-red -> --destructive (dark)
  accentRedSoft: 'rgba(255, 100, 103, 0.1)', // --accent-red-light: 10%
  accentPurple: '#193CB8', // --accent-purple -> --chart-5
  accentPurpleSoft: 'rgba(25, 60, 184, 0.1)', // --accent-purple-light: 10%
  accentYellow: '#D69E2E', // literal --accent-yellow
  accentYellowSoft: 'rgba(214, 158, 46, 0.1)', // --accent-yellow-light: 10%
  accentTeal: '#319795', // literal --accent-teal
  accentTealSoft: 'rgba(49, 151, 149, 0.1)', // --accent-teal-light: 10%
  accentPink: '#D53F8C', // literal --accent-pink
  accentPinkSoft: 'rgba(213, 63, 140, 0.1)', // --accent-pink-light: 10%
  accentGray: '#718096', // literal --accent-gray
  accentGraySoft: 'rgba(113, 128, 150, 0.1)', // --accent-gray-light: 10%

  success: '#4ADE80', // readable shade of --chart-3 on dark
  successForeground: '#052E16',
  successSoft: 'rgba(74, 222, 128, 0.14)',
  warning: '#FBBF24', // derived from --accent-yellow for dark contrast
  warningForeground: '#451A03',
  warningSoft: 'rgba(251, 191, 36, 0.16)',
  info: '#93C5FD', // --selected-foreground (dark)
  infoForeground: '#0A0A0A',
  infoSoft: 'rgba(147, 197, 253, 0.12)',

  overlay: 'rgba(0, 0, 0, 0.6)', // --shadow-overlay raised for dark surfaces
  shadow: '#000000',

  // legacy starter aliases
  text: '#FAFAFA',
  textSecondary: '#A1A1A1',
  backgroundElement: '#262626',
  backgroundSelected: '#1E3A5F',
};

export const palettes = {
  light: lightColors,
  dark: darkColors,
} as const;

// ---------------------------------------------------------------------------
// Typography - mirrors the reference's Tailwind text scale and weight usage.
// ---------------------------------------------------------------------------

export type FontWeight =
  | '100'
  | '200'
  | '300'
  | '400'
  | '500'
  | '600'
  | '700'
  | '800'
  | '900'
  | 'normal'
  | 'bold';

export type TypeToken = {
  fontSize: number;
  lineHeight: number;
  fontWeight: FontWeight;
  letterSpacing?: number;
};

export const typography = {
  /** Hero / page titles: text-3xl (30px) on tablet, text-2xl (24px) compact. */
  display: { fontSize: 30, lineHeight: 38, fontWeight: '700', letterSpacing: -0.6 },
  /** Page title on compact screens: text-2xl. */
  title: { fontSize: 24, lineHeight: 32, fontWeight: '700', letterSpacing: -0.4 },
  /** Card titles / section headings: text-xl. */
  heading: { fontSize: 20, lineHeight: 28, fontWeight: '700', letterSpacing: -0.2 },
  /** Empty-state / dialog title: text-lg. */
  subheading: { fontSize: 18, lineHeight: 26, fontWeight: '600' },
  /** Default copy: text-base. */
  body: { fontSize: 16, lineHeight: 24, fontWeight: '400' },
  /** Emphasised copy and input text: text-base medium. */
  bodyMedium: { fontSize: 16, lineHeight: 24, fontWeight: '500' },
  /** UI labels and buttons: text-sm. */
  label: { fontSize: 14, lineHeight: 20, fontWeight: '500' },
  /** Strong labels: text-sm bold. */
  labelStrong: { fontSize: 14, lineHeight: 20, fontWeight: '700' },
  /** Metadata: text-xs. */
  caption: { fontSize: 12, lineHeight: 16, fontWeight: '500' },
  /** Overlines / category labels: 10px, letter-spaced. */
  overline: { fontSize: 10, lineHeight: 14, fontWeight: '500', letterSpacing: 0.4 },
} satisfies Record<string, TypeToken>;

export type TypeVariant = keyof typeof typography;

// ---------------------------------------------------------------------------
// Spacing, radii, elevation and layout
// ---------------------------------------------------------------------------

export const spacing = {
  none: 0,
  xxs: 2,
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
  huge: 40,
  giant: 48,
  colossal: 64,
} as const;

export const radii = {
  none: 0,
  sm: 6, // --radius-sm: calc(0.625rem - 4px)
  md: 8, // --radius-md: calc(0.625rem - 2px)
  lg: 10, // --radius: 0.625rem
  xl: 14, // --radius-xl: calc(0.625rem + 4px)
  xxl: 18, // --radius-2xl
  full: 999,
} as const;

export type ShadowToken = {
  shadowColor: string;
  shadowOffset: { width: number; height: number };
  shadowOpacity: number;
  shadowRadius: number;
  elevation: number;
};

export const shadows = {
  none: {
    shadowColor: 'transparent',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0,
    shadowRadius: 0,
    elevation: 0,
  },
  sm: {
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 1,
  },
  md: {
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 3,
  },
  lg: {
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.12,
    shadowRadius: 24,
    elevation: 6,
  },
} satisfies Record<string, ShadowToken>;

export const layout = {
  /** Tablet-first content column. */
  maxContentWidth: 960,
  /** Apple/Material minimum touch target. */
  minTouchTarget: 44,
  screenPaddingCompact: 16,
  screenPaddingTablet: 32,
  sectionGap: 24,
  cardGap: 12,
} as const;
