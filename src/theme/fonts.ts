/**
 * LINE Seed Sans - the EduGuide brand font (same as the web client). The web
 * loads the Thai cut for Thai text and the EN cut for Latin text; the Thai
 * files already carry the Latin glyphs too, so the app ships one family per
 * weight actually used by the typography tokens. Keep this module free of
 * `require()` calls so token tests can import it under node:test.
 */
export const fontFamilies = {
  regular: 'LineSeedSans-Regular',
  bold: 'LineSeedSans-Bold',
} as const;

export type FontFamily = (typeof fontFamilies)[keyof typeof fontFamilies];
