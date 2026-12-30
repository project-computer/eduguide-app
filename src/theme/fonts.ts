import type { FontWeight } from './tokens';

/**
 * LINE Seed Sans — the EduGuide brand font (same as the web client). The
 * web loads the Thai cut for Thai text and the EN cut for Latin text; the
 * Thai files already carry the Latin glyphs too, so the app ships one family
 * per weight. Keep this module free of `require()` calls so the token tests
 * can import it under node:test.
 */
export const fontFamilies = {
  thin: 'LineSeedSans-Thin',
  regular: 'LineSeedSans-Regular',
  bold: 'LineSeedSans-Bold',
  extraBold: 'LineSeedSans-ExtraBold',
  heavy: 'LineSeedSans-Heavy',
} as const;

export type FontFamily = (typeof fontFamilies)[keyof typeof fontFamilies];

/** Closest LINE Seed Sans face for a CSS-style font weight. */
export const fontFamilyForWeight = (weight: FontWeight): FontFamily => {
  switch (weight) {
    case '100':
    case '200':
    case '300':
      return fontFamilies.thin;
    case '400':
    case '500':
    case 'normal':
      return fontFamilies.regular;
    case '600':
    case '700':
    case 'bold':
      return fontFamilies.bold;
    case '800':
      return fontFamilies.extraBold;
    case '900':
      return fontFamilies.heavy;
  }
};
