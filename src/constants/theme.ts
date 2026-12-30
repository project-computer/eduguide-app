/**
 * Starter theme module. The full EduGuide design tokens live in src/theme/;
 * this file keeps the original exports (Colors, Fonts, Spacing, ...) working.
 * Colors are the reference palette in hex, for light and dark mode.
 */

import '@/global.css';

import { Platform } from 'react-native';

import { darkColors, layout, lightColors } from '@/theme/tokens';
import { fontFamilies } from '@/theme/fonts';

export const Colors = {
  light: lightColors,
  dark: darkColors,
} as const;

export type ThemeColor = keyof typeof Colors.light & keyof typeof Colors.dark;

/**
 * LINE Seed Sans (the EduGuide brand font) is loaded in src/app/_layout.tsx
 * from assets/fonts. `sans` points at the regular face; pick a specific weight
 * with `fontFamilies` from src/theme/fonts.
 */
export const Fonts = Platform.select({
  ios: {
    /** iOS `UIFontDescriptorSystemDesignDefault` */
    sans: fontFamilies.regular,
    /** iOS `UIFontDescriptorSystemDesignSerif` */
    serif: 'ui-serif',
    /** iOS `UIFontDescriptorSystemDesignRounded` */
    rounded: 'ui-rounded',
    /** iOS `UIFontDescriptorSystemDesignMonospaced` */
    mono: 'ui-monospace',
  },
  default: {
    sans: fontFamilies.regular,
    serif: 'serif',
    rounded: fontFamilies.regular,
    mono: 'monospace',
  },
  web: {
    sans: 'LineSeedSans, var(--font-display)',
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
