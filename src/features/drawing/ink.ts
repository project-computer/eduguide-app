/**
 * Ink geometry shared by the SVG renderer and the eraser.
 *
 * Ported from the web client's scratchpad/ink.ts. The canvas drawing functions
 * are replaced by pure helpers that produce SVG path data so this module has
 * no React Native or DOM dependency and can be unit tested with node:test.
 */

import type { PagePoint, Stroke } from './format';

export {
  DEFAULT_SLOTS,
  INK_PALETTE,
  INK_SLOTS_KEY,
  loadInkSlots,
  parseInkSlots,
  saveInkSlots,
  type InkSlotsStorage,
} from './ink-colors';

export interface InkPoint extends PagePoint {
  w: number;
}

const MIN_WIDTH = 1.8;
const PRESSURE_GAIN = 2.6;

/** Width of an unpressed pen stroke: 1.8 + 2.6 / 2 = 3.1 page points. */
export const BASE_WIDTH = MIN_WIDTH + PRESSURE_GAIN / 2;

export const widthFor = (pressure: number) => MIN_WIDTH + pressure * PRESSURE_GAIN;

export const pressureFor = (width: number) =>
  Math.min(1, Math.max(0, (width - MIN_WIDTH) / PRESSURE_GAIN));

/** Eraser hit radius in screen pixels (converted to page points by the caller). */
export const ERASER_RADIUS = 10;

/** Minimum gap between kept samples, in screen pixels (divided by zoom). */
export const COMPACT_MIN_GAP = 0.7;

export const mid = (a: InkPoint, b: InkPoint): InkPoint => ({
  x: (a.x + b.x) / 2,
  y: (a.y + b.y) / 2,
  w: (a.w + b.w) / 2,
});

const round = (value: number) => Math.round(value * 100) / 100;

export function compact(ink: readonly InkPoint[], minGap: number, hasPressure: boolean) {
  const kept: InkPoint[] = [];
  ink.forEach((point, index) => {
    const last = kept[kept.length - 1];
    if (
      !last ||
      index === ink.length - 1 ||
      Math.hypot(point.x - last.x, point.y - last.y) >= minGap
    ) {
      kept.push(point);
    }
  });
  return {
    points: kept.map((point) => ({ x: round(point.x), y: round(point.y) })),
    ...(hasPressure && { pressure: kept.map((point) => round(pressureFor(point.w))) }),
  };
}

function distanceToSegment(p: PagePoint, a: PagePoint, b: PagePoint): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lengthSquared = dx * dx + dy * dy;
  const t =
    lengthSquared === 0
      ? 0
      : Math.min(
          1,
          Math.max(
            0,
            ((p.x - a.x) * dx + (p.y - a.y) * dy) / lengthSquared,
          ),
        );
  return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
}

export interface PreparedInk {
  ink: InkPoint[];
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

const prepared = new WeakMap<Stroke, PreparedInk>();

/** Expands a stroke into per-point ink widths and caches the result per stroke object. */
export function prepare(stroke: Stroke): PreparedInk {
  let cached = prepared.get(stroke);
  if (!cached) {
    const scale = stroke.width / BASE_WIDTH;
    cached = { ink: [], minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
    for (let i = 0; i < stroke.points.length; i++) {
      const { x, y } = stroke.points[i];
      const pressure = stroke.pressure?.[i];
      cached.ink.push({
        x,
        y,
        w: pressure === undefined ? stroke.width : widthFor(pressure) * scale,
      });
      cached.minX = Math.min(cached.minX, x);
      cached.minY = Math.min(cached.minY, y);
      cached.maxX = Math.max(cached.maxX, x);
      cached.maxY = Math.max(cached.maxY, y);
    }
    prepared.set(stroke, cached);
  }
  return cached;
}

/** True when the eraser disc at page point `p` with page-space `radius` hits the stroke. */
export function touches(stroke: Stroke, p: PagePoint, radius: number): boolean {
  const shape = prepare(stroke);
  if (
    p.x < shape.minX - radius ||
    p.x > shape.maxX + radius ||
    p.y < shape.minY - radius ||
    p.y > shape.maxY + radius
  ) {
    return false;
  }
  if (shape.ink.length === 1) {
    return Math.hypot(p.x - shape.ink[0].x, p.y - shape.ink[0].y) <= radius;
  }
  for (let i = 1; i < shape.ink.length; i++) {
    if (distanceToSegment(p, shape.ink[i - 1], shape.ink[i]) <= radius + shape.ink[i].w / 2) {
      return true;
    }
  }
  return false;
}

const fmt = (value: number) => {
  const rounded = Math.round(value * 100) / 100;
  return Object.is(rounded, -0) ? '0' : String(rounded);
};

export interface InkSegment {
  d: string;
  w: number;
}

/**
 * One SVG path segment per canvas step of the web renderer:
 * a quadratic curve through each point, with that point's width.
 */
export function inkSegments(ink: readonly InkPoint[]): InkSegment[] {
  if (ink.length < 2) return [];
  const segments: InkSegment[] = [];
  const first = ink[0];
  const firstMid = mid(ink[0], ink[1]);
  segments.push({
    d: `M${fmt(first.x)} ${fmt(first.y)}L${fmt(firstMid.x)} ${fmt(firstMid.y)}`,
    w: first.w,
  });
  for (let n = 2; n < ink.length; n++) {
    const a = mid(ink[n - 2], ink[n - 1]);
    const b = mid(ink[n - 1], ink[n]);
    segments.push({
      d: `M${fmt(a.x)} ${fmt(a.y)}Q${fmt(ink[n - 1].x)} ${fmt(ink[n - 1].y)} ${fmt(b.x)} ${fmt(b.y)}`,
      w: ink[n - 1].w,
    });
  }
  const last = ink[ink.length - 1];
  const lastMid = mid(ink[ink.length - 2], last);
  segments.push({
    d: `M${fmt(lastMid.x)} ${fmt(lastMid.y)}L${fmt(last.x)} ${fmt(last.y)}`,
    w: last.w,
  });
  return segments;
}

export interface InkShape {
  /** Single-point stroke, rendered as a circle of radius `w / 2`. */
  dot: InkPoint | null;
  /** Constant-width stroke rendered as one path. */
  constant: { d: string; width: number } | null;
  /** Pressure-varying stroke rendered as one path per step. */
  segments: InkSegment[];
}

/** Builds the SVG geometry for an ink polyline. */
export function inkShape(ink: readonly InkPoint[]): InkShape {
  if (ink.length === 0) return { dot: null, constant: null, segments: [] };
  if (ink.length === 1) return { dot: ink[0], constant: null, segments: [] };
  let minWidth = Infinity;
  let maxWidth = -Infinity;
  for (const point of ink) {
    minWidth = Math.min(minWidth, point.w);
    maxWidth = Math.max(maxWidth, point.w);
  }
  if (maxWidth - minWidth > 0.05) {
    return { dot: null, constant: null, segments: inkSegments(ink) };
  }
  const first = ink[0];
  const firstMid = mid(ink[0], ink[1]);
  let d = `M${fmt(first.x)} ${fmt(first.y)}L${fmt(firstMid.x)} ${fmt(firstMid.y)}`;
  for (let n = 2; n < ink.length; n++) {
    const b = mid(ink[n - 1], ink[n]);
    d += `Q${fmt(ink[n - 1].x)} ${fmt(ink[n - 1].y)} ${fmt(b.x)} ${fmt(b.y)}`;
  }
  const last = ink[ink.length - 1];
  d += `L${fmt(last.x)} ${fmt(last.y)}`;
  return { dot: null, constant: { d, width: (minWidth + maxWidth) / 2 }, segments: [] };
}

// ---------------------------------------------------------------------------
// Page height (ported from the web client's format.ts)
// ---------------------------------------------------------------------------

/** Page width in page points (same as the web scratchpad). */
export const PAGE_WIDTH = 768;

const WORK_SPACE = 1300;
const NEAR_END = 400;
const GROW_BY = 800;

/**
 * Height of the paper in page points: always leaves `WORK_SPACE` below the
 * content, never shrinks below `before`, and grows in `GROW_BY` steps while a
 * stroke comes within `NEAR_END` of the bottom.
 */
export function paperHeight(contentHeight: number, before: number, strokes: readonly Stroke[]): number {
  let height = Math.max(Math.round(contentHeight + WORK_SPACE), before);
  let end = 0;
  for (const stroke of strokes) {
    for (const point of stroke.points) {
      if (point.y > end) end = point.y;
    }
  }
  while (end > height - NEAR_END) height += GROW_BY;
  return height;
}
