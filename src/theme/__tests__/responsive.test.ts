import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  TABLET_BREAKPOINT,
  contentWidth,
  gridColumns,
  isTablet,
  resolveBreakpoint,
  screenPadding,
} from '@/theme/responsive';

describe('responsive helpers', () => {
  it('treats width below the tablet breakpoint as compact', () => {
    assert.equal(resolveBreakpoint(0), 'compact');
    assert.equal(resolveBreakpoint(390), 'compact');
    assert.equal(resolveBreakpoint(TABLET_BREAKPOINT - 1), 'compact');
  });

  it('treats width at or above the tablet breakpoint as tablet', () => {
    assert.equal(resolveBreakpoint(TABLET_BREAKPOINT), 'tablet');
    assert.equal(resolveBreakpoint(1024), 'tablet');
  });

  it('reports tablet layouts and their padding', () => {
    assert.equal(isTablet('tablet'), true);
    assert.equal(isTablet('compact'), false);
    assert.equal(screenPadding('compact'), 16);
    assert.equal(screenPadding('tablet'), 32);
  });

  it('uses one column on phones and two on tablets by default', () => {
    assert.equal(gridColumns('compact'), 1);
    assert.equal(gridColumns('tablet'), 2);
    assert.equal(gridColumns('tablet', 1, 3), 3);
  });

  it('caps content width only on tablets', () => {
    assert.equal(contentWidth('compact'), Number.POSITIVE_INFINITY);
    assert.equal(contentWidth('tablet'), 960);
  });
});
