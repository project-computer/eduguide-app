/**
 * Returns the EduGuide color tokens for the current light/dark scheme.
 * Token definitions live in src/theme/tokens.ts.
 */

import { useColorScheme } from '@/hooks/use-color-scheme';
import { darkColors, lightColors, type ThemeColors } from '@/theme/tokens';

export const useTheme = (): ThemeColors => {
  const scheme = useColorScheme();
  return scheme === 'dark' ? darkColors : lightColors;
};
