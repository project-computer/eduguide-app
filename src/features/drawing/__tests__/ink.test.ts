import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import type { Stroke } from '../format';
import {
  BASE_WIDTH,
  compact,
  ERASER_RADIUS,
  inkSegments,
  inkShape,
  mid,
  PAGE_WIDTH,
  paperHeight,
  prepare,
  pressureFor,
  touches,
  widthFor,
  type InkPoint,
} from '../ink';
import { newStrokeId } from '../paper-types';

const stroke = (overrides: Partial<Stroke> = {}): Stroke => ({
  id: 'stroke-1',
  points: [
    { x: 10, y: 10 },
    { x: 20, y: 20 },
  ],
  tool: 'pen',
  color: '#111827',
  width: BASE_WIDTH,
  opacity: 1,
  ...overrides,
});

const ink = (...entries: Array<[number, number, number?]>): InkPoint[] =>
  entries.map(([x, y, w = BASE_WIDTH]) => ({ x, y, w }));

describe('ink helpers', () => {
  it('maps pressure to pen width around BASE_WIDTH', () => {
    assert.equal(BASE_WIDTH, 3.1);
    assert.equal(widthFor(0), 1.8);
    assert.equal(widthFor(0.5), BASE_WIDTH);
    assert.equal(widthFor(1), 4.4);
    assert.equal(pressureFor(BASE_WIDTH), 0.5);
    assert.equal(pressureFor(0), 0);
    assert.equal(pressureFor(99), 1);
  });

  it('mid averages position and width', () => {
    assert.deepEqual(mid({ x: 0, y: 10, w: 2 }, { x: 10, y: 20, w: 4 }), {
      x: 5,
      y: 15,
      w: 3,
    });
  });

  it('prepare scales pressure widths by stroke.width / BASE_WIDTH and caches per stroke', () => {
    const plain = stroke({ pressure: [0, 1] });
    const prepared = prepare(plain);
    assert.deepEqual(prepared.ink, [
      { x: 10, y: 10, w: widthFor(0) },
      { x: 20, y: 20, w: widthFor(1) },
    ]);
    assert.equal(prepare(plain), prepared, 'second call returns the cached shape');
    assert.deepEqual(
      { minX: prepared.minX, minY: prepared.minY, maxX: prepared.maxX, maxY: prepared.maxY },
      { minX: 10, minY: 10, maxX: 20, maxY: 20 },
    );

    const scaled = prepare(stroke({ width: BASE_WIDTH * 2, pressure: [0.5] }));
    assert.equal(scaled.ink[0].w, BASE_WIDTH * 2);

    const double = prepare(stroke({ width: BASE_WIDTH * 2 }));
    assert.equal(double.ink[0].w, BASE_WIDTH * 2);
  });

  it('compact rounds coordinates and keeps the last point', () => {
    const result = compact(
      ink([0.004, 0.006], [0.01, 1], [10.126, 20.123], [10.2, 20.2]),
      1,
      false,
    );
    assert.deepEqual(result, {
      points: [
        { x: 0, y: 0.01 },
        { x: 10.13, y: 20.12 },
        { x: 10.2, y: 20.2 },
      ],
    });
    assert.equal('pressure' in result, false);
  });

  it('compact emits a pressure array aligned with kept points when asked', () => {
    const result = compact(ink([0, 0], [5, 5], [5.2, 5.2], [5.3, 5.3]), 1, true);
    assert.deepEqual(result.points, [
      { x: 0, y: 0 },
      { x: 5, y: 5 },
      { x: 5.3, y: 5.3 },
    ]);
    assert.equal(result.pressure?.length, 3);
    assert.deepEqual(result.pressure, [0.5, 0.5, 0.5]);
  });

  it('touches detects dots, segment bodies and respects the radius', () => {
    const dot = stroke({ points: [{ x: 100, y: 100 }] });
    // Single-point strokes use the bare eraser radius (same as the web eraser).
    assert.equal(touches(dot, { x: 100, y: 100 }, 1), true);
    assert.equal(touches(dot, { x: 101, y: 100 }, 1), true);
    assert.equal(touches(dot, { x: 101.5, y: 100 }, 1), false);
    assert.equal(touches(dot, { x: 102, y: 100 }, 2), true);

    const line = stroke(); // (10,10) -> (20,20), width 3.1
    assert.equal(touches(line, { x: 15, y: 15 }, 0), true);
    // (17,13) is 2.83 points from the diagonal; the half width is 1.55.
    assert.equal(touches(line, { x: 17, y: 13 }, 0), false);
    assert.equal(touches(line, { x: 17, y: 13 }, 1.2), false);
    assert.equal(touches(line, { x: 17, y: 13 }, 1.3), true);
    assert.equal(touches(line, { x: 15, y: 0 }, 4), false);
    assert.equal(touches(line, { x: 50, y: 50 }, 3), false);
    assert.equal(ERASER_RADIUS, 10);
  });

  it('inkShape builds a dot, a single constant path and per-step pressure segments', () => {
    const one = ink([5, 6]);
    assert.deepEqual(inkShape(one), { dot: one[0], constant: null, segments: [] });

    const flat = ink([0, 0], [10, 0], [20, 0]);
    const shape = inkShape(flat);
    assert.equal(shape.dot, null);
    assert.deepEqual(shape.constant, {
      d: 'M0 0L5 0Q10 0 15 0L20 0',
      width: BASE_WIDTH,
    });
    assert.deepEqual(shape.segments, []);

    const varied = ink([0, 0, 2], [10, 0, 3], [20, 0, 4]);
    const split = inkShape(varied);
    assert.equal(split.constant, null);
    assert.deepEqual(split.segments, [
      { d: 'M0 0L5 0', w: 2 },
      { d: 'M5 0Q10 0 15 0', w: 3 },
      { d: 'M15 0L20 0', w: 4 },
    ]);
    assert.deepEqual(inkSegments(varied), split.segments);
    assert.deepEqual(inkSegments(one), []);
  });

  it('paperHeight leaves work space, never shrinks below before, and grows in steps', () => {
    assert.equal(paperHeight(400, 0, []), 1700);
    assert.equal(paperHeight(100, 2500, []), 2500);
    assert.equal(PAGE_WIDTH, 768);

    // The workspace grows when a stroke ends strictly inside the last 400 points
    // (1700 - 400 = 1300), so 1300 still fits and 1301 adds 800.
    assert.equal(paperHeight(400, 0, [stroke({ points: [{ x: 0, y: 1299 }] })]), 1700);
    assert.equal(paperHeight(400, 0, [stroke({ points: [{ x: 0, y: 1300 }] })]), 1700);
    assert.equal(paperHeight(400, 0, [stroke({ points: [{ x: 0, y: 1301 }] })]), 2500);
    // Growing repeats until the end sits above the margin.
    assert.equal(paperHeight(400, 0, [stroke({ points: [{ x: 0, y: 2500 }] })]), 3300);
    // Rounding content height keeps the returned height integral.
    assert.equal(paperHeight(399.6, 0, []), 1700);
  });

  it('newStrokeId yields distinct ids', () => {
    const ids = new Set(Array.from({ length: 50 }, () => newStrokeId()));
    assert.equal(ids.size, 50);
  });
});
