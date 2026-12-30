/**
 * Design tokens ported from the EduGuide web client
 * (eduguide/client/src/styles/globals.css).
 *
 * The reference defines its palette in oklch(); React Native needs hex/rgba,
 * so scripts/convert-oklch.mjs converts each value. Each token below keeps the
 * reference custom property it maps to in a comment.
 *
 * Fonts: the reference uses LINE Seed Sans (EN + TH) from the public fonts repo
 * (github.com/clickCA/fonts), which only ships WOFF/WOFF2. The app ships the
 * same faces converted to TTF (assets/fonts) and loads them via expo-font; see
 * src/theme/fonts.ts.
 *
 * This module is pure TypeScript (no react-native import) so token logic can
 * be unit tested with node:test.
 */

import { fontFamilies } from './fonts';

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
  accentOrange: string; // --accent-orange -> --chart-4
  accentOrangeSoft: string; // --accent-orange-light (10% alpha)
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

  // --- app-specific tokens (reference --nav-*, --app, --soft, --line, ...) ---
  nav: string; // --nav
  navForeground: string; // --nav-foreground
  navBorder: string; // --nav-border
  navHover: string; // --nav-hover
  navActive: string; // --nav-active
  navActiveForeground: string; // --nav-active-foreground
  navScrim: string; // --nav-scrim
  app: string; // --app
  soft: string; // --soft
  line: string; // --line
  lineStrong: string; // --line-strong
  tint: string; // --tint
  tintBorder: string; // --tint-border
  done: string; // --done
  doneBorder: string; // --done-border
  doneForeground: string; // --done-foreground
  locked: string; // --locked
  lockedForeground: string; // --locked-foreground
  star: string; // --star
  starBorder: string; // --star-border
  starForeground: string; // --star-foreground
  starStrong: string; // --star-strong
  starIcon: string; // --star-icon
  starIconLine: string; // --star-icon-line
  clip: string; // --clip
  wrong: string; // --wrong
  wrongBorder: string; // --wrong-border
  wrongForeground: string; // --wrong-foreground
  solved: string; // --solved
  retry: string; // --retry
  retryBorder: string; // --retry-border
  retryForeground: string; // --retry-foreground
  retryStrong: string; // --retry-strong
  viewed: string; // --viewed
  viewedBorder: string; // --viewed-border
  questionAnswered: string; // --question-answered
  questionAnsweredForeground: string; // --question-answered-foreground
  questionSkipped: string; // --question-skipped
  questionSkippedForeground: string; // --question-skipped-foreground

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
  accentOrange: '#1447E6', // --accent-orange -> --chart-4
  accentOrangeSoft: 'rgba(20, 71, 230, 0.1)', // --accent-orange-light: 10%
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

  nav: '#FFFFFF', // --nav -> --background
  navForeground: '#737373', // --nav-foreground -> --muted-foreground
  navBorder: '#E5E5E5', // --nav-border -> --border
  navHover: '#F5F5F5', // --nav-hover -> --muted
  navActive: '#E8EDFD', // --nav-active: color-mix(primary 10%, background)
  navActiveForeground: '#1447E6', // --nav-active-foreground -> --primary
  navScrim: 'rgba(10, 10, 10, 0.2)', // --nav-scrim: foreground 20%
  app: '#F6F7F9', // literal --app
  soft: '#4B5563', // literal --soft
  line: '#E5E7EB', // literal --line
  lineStrong: '#D1D5DB', // literal --line-strong
  tint: '#EEF3FE', // literal --tint
  tintBorder: '#C7D6FB', // literal --tint-border
  done: '#F0FBF4', // literal --done
  doneBorder: '#B7E6C6', // literal --done-border
  doneForeground: '#15803D', // literal --done-foreground
  locked: '#F3F4F6', // literal --locked
  lockedForeground: '#6B7280', // literal --locked-foreground
  star: '#FFFBEB', // literal --star
  starBorder: '#FBE3A1', // literal --star-border
  starForeground: '#6B5A1E', // literal --star-foreground
  starStrong: '#8A6A00', // literal --star-strong
  starIcon: '#EAB308', // literal --star-icon
  starIconLine: '#CA8A04', // literal --star-icon-line
  clip: '#0B1220', // literal --clip
  wrong: '#FEF2F2', // literal --wrong
  wrongBorder: '#FECACA', // literal --wrong-border
  wrongForeground: '#B91C1C', // literal --wrong-foreground
  solved: '#16A34A', // literal --solved
  retry: '#FFF7E6', // literal --retry
  retryBorder: '#FCD9A0', // literal --retry-border
  retryForeground: '#92400E', // literal --retry-foreground
  retryStrong: '#B45309', // literal --retry-strong
  viewed: '#DCFCE7', // literal --viewed
  viewedBorder: '#86EFAC', // literal --viewed-border
  questionAnswered: '#3C83F6', // hsl(217 91% 60%)
  questionAnsweredForeground: '#FFFFFF', // -> --background
  questionSkipped: '#F9CC21', // oklch(0.86 0.17 92)
  questionSkippedForeground: '#0A0A0A', // -> --foreground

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
  accentOrange: '#1447E6', // --accent-orange -> --chart-4
  accentOrangeSoft: 'rgba(20, 71, 230, 0.1)', // --accent-orange-light: 10%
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

  // The reference only overrides shadcn tokens in `.dark`; the --nav-* aliases
  // follow those tokens, while the literal app tokens keep their :root value.
  nav: '#0A0A0A', // --nav -> --background (dark)
  navForeground: '#A1A1A1', // --nav-foreground -> --muted-foreground (dark)
  navBorder: 'rgba(255, 255, 255, 0.1)', // --nav-border -> --border (dark)
  navHover: '#262626', // --nav-hover -> --muted (dark)
  navActive: '#0C0F1B', // color-mix(primary 10%, background) (dark)
  navActiveForeground: '#193CB8', // -> --primary (dark)
  navScrim: 'rgba(250, 250, 250, 0.2)', // foreground 20% (dark)
  app: '#F6F7F9', // literal --app (not overridden in .dark)
  soft: '#4B5563', // literal --soft
  line: '#E5E7EB', // literal --line
  lineStrong: '#D1D5DB', // literal --line-strong
  tint: '#EEF3FE', // literal --tint
  tintBorder: '#C7D6FB', // literal --tint-border
  done: '#F0FBF4', // literal --done
  doneBorder: '#B7E6C6', // literal --done-border
  doneForeground: '#15803D', // literal --done-foreground
  locked: '#F3F4F6', // literal --locked
  lockedForeground: '#6B7280', // literal --locked-foreground
  star: '#FFFBEB', // literal --star
  starBorder: '#FBE3A1', // literal --star-border
  starForeground: '#6B5A1E', // literal --star-foreground
  starStrong: '#8A6A00', // literal --star-strong
  starIcon: '#EAB308', // literal --star-icon
  starIconLine: '#CA8A04', // literal --star-icon-line
  clip: '#0B1220', // literal --clip
  wrong: '#FEF2F2', // literal --wrong
  wrongBorder: '#FECACA', // literal --wrong-border
  wrongForeground: '#B91C1C', // literal --wrong-foreground
  solved: '#16A34A', // literal --solved
  retry: '#FFF7E6', // literal --retry
  retryBorder: '#FCD9A0', // literal --retry-border
  retryForeground: '#92400E', // literal --retry-foreground
  retryStrong: '#B45309', // literal --retry-strong
  viewed: '#DCFCE7', // literal --viewed
  viewedBorder: '#86EFAC', // literal --viewed-border
  questionAnswered: '#3C83F6', // hsl(217 91% 60%) (literal)
  questionAnsweredForeground: '#0A0A0A', // -> --background (dark)
  questionSkipped: '#F9CC21', // oklch(0.86 0.17 92) (literal)
  questionSkippedForeground: '#FAFAFA', // -> --foreground (dark)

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
  /** LINE Seed Sans face carrying the reference's Tailwind font weight. */
  fontFamily: string;
  letterSpacing?: number;
};

// Weights map to distinct LINE Seed Sans faces (400/500 -> Regular,
// 600/700 -> Bold, 800 -> ExtraBold, 900 -> Heavy), so styles select the
// family directly instead of relying on synthetic bolding.
export const typography = {
  /** Hero / page titles: text-3xl (30px) on tablet, text-2xl (24px) compact. */
  display: { fontSize: 30, lineHeight: 38, fontFamily: fontFamilies.bold, letterSpacing: -0.6 },
  /** Page title on compact screens: text-2xl. */
  title: { fontSize: 24, lineHeight: 32, fontFamily: fontFamilies.bold, letterSpacing: -0.4 },
  /** Card titles / section headings: text-xl. */
  heading: { fontSize: 20, lineHeight: 28, fontFamily: fontFamilies.bold, letterSpacing: -0.2 },
  /** Empty-state / dialog title: text-lg. */
  subheading: { fontSize: 18, lineHeight: 26, fontFamily: fontFamilies.bold },
  /** Default copy: text-base. */
  body: { fontSize: 16, lineHeight: 24, fontFamily: fontFamilies.regular },
  /** Emphasised copy and input text: text-base medium. */
  bodyMedium: { fontSize: 16, lineHeight: 24, fontFamily: fontFamilies.regular },
  /** UI labels and buttons: text-sm. */
  label: { fontSize: 14, lineHeight: 20, fontFamily: fontFamilies.regular },
  /** Strong labels: text-sm bold. */
  labelStrong: { fontSize: 14, lineHeight: 20, fontFamily: fontFamilies.bold },
  /** Metadata: text-xs. */
  caption: { fontSize: 12, lineHeight: 16, fontFamily: fontFamilies.regular },
  /** Overlines / category labels: 10px, letter-spaced. */
  overline: { fontSize: 10, lineHeight: 14, fontFamily: fontFamilies.regular, letterSpacing: 0.4 },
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
