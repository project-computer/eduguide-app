import { fontFamilies } from '@/theme/fonts';

/**
 * expo-font asset map for the two LINE Seed Sans faces the typography tokens
 * use. Loaded once in src/app/_layout.tsx.
 */
export const fontAssets = {
  [fontFamilies.regular]: require('@/assets/fonts/LineSeedSans-Regular.ttf'),
  [fontFamilies.bold]: require('@/assets/fonts/LineSeedSans-Bold.ttf'),
} as const;
