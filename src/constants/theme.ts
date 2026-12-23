/**
 * Starter theme module. The full EduGuide design tokens live in src/theme/;
 * this file keeps the original exports (Colors, Fonts, Spacing, ...) working.
 * Colors are the reference palette in hex, for light and dark mode.
 */

import '@/global.css';

import { Platform } from 'react-native';

import { darkColors, layout, lightColors } from '@/theme/tokens';

export const Colors = {
  light: lightColors,
  dark: darkColors,
} as const;

export type ThemeColor = keyof typeof Colors.light & keyof typeof Colors.dark;

/**
 * LINE Seed Sans is the reference font, but the public fonts repo only ships
 * WOFF/WOFF2 for it and React Native cannot load WOFF on native platforms, so
 * the platform font stack stays. See src/theme/tokens.ts.
 */
export const Fonts = Platform.select({
  ios: {
    /** iOS `UIFontDescriptorSystemDesignDefault` */
    sans: 'system-ui',
    /** iOS `UIFontDescriptorSystemDesignSerif` */
    serif: 'ui-serif',
    /** iOS `UIFontDescriptorSystemDesignRounded` */
    rounded: 'ui-rounded',
    /** iOS `UIFontDescriptorSystemDesignMonospaced` */
    mono: 'ui-monospace',
  },
  default: {
    sans: 'normal',
    serif: 'serif',
    rounded: 'normal',
    mono: 'monospace',
  },
  web: {
    sans: 'var(--font-display)',
    serif: 'var(--font-serif)',
    rounded: 'var(--font-rounded)',
    mono: 'var(--font-mono)',
  },
});

export const Spacing = {
  half: 2,
  one: 4,
  two: 8,
  three: 16,
  four: 24,
  five: 32,
  six: 64,
} as const;

export const BottomTabInset = Platform.select({ ios: 50, android: 80 }) ?? 0;
export const MaxContentWidth = layout.maxContentWidth;
