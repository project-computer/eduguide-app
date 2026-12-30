import { fontFamilies } from '@/theme/fonts';

/**
 * expo-font asset map: keys are the family names used by the typography
 * tokens (src/theme/fonts.ts). Loaded once in src/app/_layout.tsx.
 */
export const fontAssets = {
  [fontFamilies.thin]: require('@/assets/fonts/LineSeedSans-Thin.ttf'),
  [fontFamilies.regular]: require('@/assets/fonts/LineSeedSans-Regular.ttf'),
  [fontFamilies.bold]: require('@/assets/fonts/LineSeedSans-Bold.ttf'),
  [fontFamilies.extraBold]: require('@/assets/fonts/LineSeedSans-ExtraBold.ttf'),
  [fontFamilies.heavy]: require('@/assets/fonts/LineSeedSans-Heavy.ttf'),
} as const;
