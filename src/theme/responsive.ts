/**
 * Tablet-first responsive helpers. The app is designed for tablets and scales
 * down to phones; layouts only need two breakpoints: `tablet` (>= 768pt, the
 * reference web client's `md`) and `compact` below it.
 *
 * Pure functions live here so they can be unit tested with node:test; the
 * React hook lives in src/hooks/use-breakpoint.ts.
 */

import { layout } from './tokens';

export const TABLET_BREAKPOINT = 768;

export type Breakpoint = 'compact' | 'tablet';

export const resolveBreakpoint = (width: number): Breakpoint =>
  width >= TABLET_BREAKPOINT ? 'tablet' : 'compact';

export const isTablet = (breakpoint: Breakpoint): boolean => breakpoint === 'tablet';

/** Horizontal screen padding for the current breakpoint. */
export const screenPadding = (breakpoint: Breakpoint): number =>
  isTablet(breakpoint) ? layout.screenPaddingTablet : layout.screenPaddingCompact;

/** Number of columns for card grids: one on phones, two or more on tablets. */
export const gridColumns = (breakpoint: Breakpoint, compact = 1, tablet = 2): number =>
  isTablet(breakpoint) ? tablet : compact;

/** Content width capped for the current breakpoint (tablet-first column). */
export const contentWidth = (breakpoint: Breakpoint): number =>
  isTablet(breakpoint) ? layout.maxContentWidth : Number.POSITIVE_INFINITY;
