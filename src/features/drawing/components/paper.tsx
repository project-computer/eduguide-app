import { Image } from 'expo-image';
import { memo, useCallback, useEffect, useId, useImperativeHandle, useMemo, useRef, useState, type Ref } from 'react';
import { useTranslation } from 'react-i18next';
import {
  PanResponder,
  StyleSheet,
  View,
  type GestureResponderEvent,
  type LayoutChangeEvent,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Svg, { Circle, Defs, G, Path, Pattern, Rect } from 'react-native-svg';

import { ThemedText } from '@/components/themed-text';
import { useTheme } from '@/hooks/use-theme';

import type { Stroke } from '../format';
import {
  BASE_WIDTH,
  COMPACT_MIN_GAP,
  ERASER_RADIUS,
  PAGE_WIDTH,
  compact,
  inkShape,
  paperHeight,
  prepare,
  touches,
  widthFor,
  type InkPoint,
} from '../ink';
import { newStrokeId, type PaperHandle, type PaperQuestion, type PaperTool } from '../paper-types';

export interface PaperProps {
  question: PaperQuestion;
  strokes: readonly Stroke[];
  storedHeight?: number;
  tool?: PaperTool;
  color?: string;
  readOnly?: boolean;
  pictureOnly?: boolean;
  onChange?: (strokes: Stroke[]) => void;
  onUndo?: () => void;
  onHeight?: (questionId: string, height: number) => void;
  onZoom?: (percent: number) => void;
  style?: StyleProp<ViewStyle>;
  ref?: Ref<PaperHandle>;
}

interface Viewport {
  x: number;
  y: number;
  s: number;
}

interface TouchLike {
  identifier: number;
  locationX: number;
  locationY: number;
  force?: number;
  pressure?: number;
}

interface TrackedTouch {
  id: number;
  x: number;
  y: number;
  x0: number;
  y0: number;
  t0: number;
  force: number;
}

type Gesture =
  | { kind: 'none' }
  | {
      kind: 'draw';
      penId: number;
      ink: InkPoint[];
      hasPressure: boolean;
      color: string;
      x0: number;
      y0: number;
      t0: number;
      moved: boolean;
    }
  | { kind: 'erase'; penId: number; gone: Set<string>; t0: number; moved: boolean }
  | { kind: 'pan'; touchId: number; ox: number; oy: number; v0: Viewport; moved: boolean }
  | {
      kind: 'pinch';
      aId: number;
      bId: number;
      d0: number;
      mx0: number;
      my0: number;
      v0: Viewport;
      t0: number;
      moved: boolean;
    };

type Phase = 'start' | 'move' | 'end' | 'release';

const MIN_ZOOM = 0.5;
const MAX_ZOOM = 3;
const SLOP = 10;
const TAP_MS = 350;
const CANCEL_MS = 250;
const DRAW_SLOP = 4;
const DEFAULT_INK = '#111827';

const isPlaceholder = (choice: string) => /^ตัวเลือกที่\s*\d+$/.test(choice.trim());

/** Touch pressure (or 3D touch force) when the platform reports a positive value. */
function pressureOf(source: { force?: number; pressure?: number } | null | undefined): number {
  if (!source) return 0;
  const raw = source.pressure ?? source.force ?? 0;
  return typeof raw === 'number' && Number.isFinite(raw) && raw > 0 ? Math.min(1, raw) : 0;
}

function PressurePath({
  d,
  width,
  color,
  opacity,
}: {
  d: string;
  width: number;
  color: string;
  opacity?: number;
}) {
  return (
    <Path
      d={d}
      fill="none"
      stroke={color}
      strokeWidth={width}
      strokeLinecap="round"
      strokeLinejoin="round"
      opacity={opacity}
    />
  );
}

/** One committed stroke. Memoised so unchanged stroke objects are not re-rendered. */
const StrokeView = memo(function StrokeView({ stroke }: { stroke: Stroke }) {
  const shape = useMemo(() => inkShape(prepare(stroke).ink), [stroke]);
  if (shape.dot) {
    return (
      <Circle
        cx={shape.dot.x}
        cy={shape.dot.y}
        r={Math.max(shape.dot.w / 2, 0.4)}
        fill={stroke.color}
        opacity={stroke.opacity}
      />
    );
  }
  if (shape.constant) {
    return (
      <PressurePath
        d={shape.constant.d}
        width={shape.constant.width}
        color={stroke.color}
        opacity={stroke.opacity}
      />
    );
  }
  return (
    <G opacity={stroke.opacity}>
      {shape.segments.map((segment, index) => (
        <PressurePath
          key={index}
          d={segment.d}
          width={segment.w}
          color={stroke.color}
        />
      ))}
    </G>
  );
});

function LiveInk({ ink, color }: { ink: readonly InkPoint[]; color: string }) {
  const shape = inkShape(ink);
  if (shape.dot) {
    return <Circle cx={shape.dot.x} cy={shape.dot.y} r={Math.max(shape.dot.w / 2, 0.4)} fill={color} />;
  }
  if (shape.constant) {
    return <PressurePath d={shape.constant.d} width={shape.constant.width} color={color} />;
  }
  return (
    <>
      {shape.segments.map((segment, index) => (
        <PressurePath key={index} d={segment.d} width={segment.w} color={color} />
      ))}
    </>
  );
}

/**
 * Handwriting paper: question content with an SVG ink layer on top.
 *
 * Ported from the web client's scratchpad/Paper.tsx and paper-engine.ts.
 * One finger draws (or erases) unless `readOnly`; two fingers pinch-zoom and
 * pan; a quick two-finger tap triggers undo (same as the web client).
 */
function PaperComponent({
  question,
  strokes,
  storedHeight = 0,
  tool = 'pen',
  color = DEFAULT_INK,
  readOnly = false,
  pictureOnly = false,
  onChange,
  onUndo,
  onHeight,
  onZoom,
  style,
  ref,
}: PaperProps) {
  const theme = useTheme();
  const { t } = useTranslation('answering');
  const questionId = question.id;
  const rawId = useId();
  const dotPatternId = `paper-dots-${rawId.replace(/[^a-zA-Z0-9]/g, '')}`;

  // Latest props for the long-lived PanResponder callbacks.
  const latestRef = useRef({
    strokes,
    tool,
    color,
    readOnly,
    onChange,
    onUndo,
    onHeight,
    onZoom,
  });
  latestRef.current = { strokes, tool, color, readOnly, onChange, onUndo, onHeight, onZoom };

  // Box geometry (screen pixels) and the current page-to-screen transform.
  const geometryRef = useRef({ w: 0, h: 0, fit: 1 });
  const viewRef = useRef<Viewport>({ x: 0, y: 0, s: 1 });
  const [view, setView] = useState<Viewport>({ x: 0, y: 0, s: 1 });
  const openedRef = useRef<string | null>(null);
  const viewsRef = useRef(new Map<string, Viewport>());
  const zoomToldRef = useRef(0);

  // Page height from the measured question content.
  const [contentHeight, setContentHeight] = useState(0);
  const pageHeight = useMemo(() => {
    if (pictureOnly) return Math.max(contentHeight, 1);
    return paperHeight(contentHeight, storedHeight, strokes);
  }, [pictureOnly, contentHeight, storedHeight, strokes]);
  const pageHeightRef = useRef(pageHeight);
  pageHeightRef.current = pageHeight;
  const renderHeight = Math.max(pageHeight, 1);

  // Live drawing state.
  const [live, setLive] = useState<{ ink: InkPoint[]; color: string } | null>(null);
  const [eraseIds, setEraseIds] = useState<ReadonlySet<string> | null>(null);
  const touchesRef = useRef(new Map<number, TrackedTouch>());
  const gestureRef = useRef<Gesture>({ kind: 'none' });
  const suppressRef = useRef(false);

  const [imageAspect, setImageAspect] = useState<number | null>(null);
  useEffect(() => {
    setImageAspect(null);
  }, [question.imageUrl]);

  const clampScale = useCallback((scale: number) => {
    const fit = geometryRef.current.fit;
    return Math.min(fit * MAX_ZOOM, Math.max(fit * MIN_ZOOM, scale));
  }, []);

  const clampView = useCallback((candidate: Viewport): Viewport => {
    const { w, h, fit } = geometryRef.current;
    let s = candidate.s;
    if (!Number.isFinite(s) || s <= 0) s = fit;
    s = Math.min(fit * MAX_ZOOM, Math.max(fit * MIN_ZOOM, s));
    const spare = w - PAGE_WIDTH * s;
    const x = spare > 0 ? spare / 2 : Math.min(0, Math.max(spare, candidate.x));
    const minY = Math.min(0, h - pageHeightRef.current * s);
    const y = Math.min(0, Math.max(minY, candidate.y));
    return { x, y, s };
  }, []);

  const applyView = useCallback(
    (candidate: Viewport) => {
      const next = clampView(candidate);
      const previous = viewRef.current;
      const moved = next.x !== previous.x || next.y !== previous.y || next.s !== previous.s;
      viewRef.current = next;
      if (moved) setView(next);
      const fit = geometryRef.current.fit;
      const percent = Math.round((next.s / fit) * 100);
      if (percent !== zoomToldRef.current) {
        zoomToldRef.current = percent;
        latestRef.current.onZoom?.(percent);
      }
    },
    [clampView],
  );

  const resetGesture = useCallback(() => {
    gestureRef.current = { kind: 'none' };
    touchesRef.current.clear();
    suppressRef.current = false;
    setLive(null);
    setEraseIds(null);
  }, []);

  const onBoxLayout = useCallback(
    (event: LayoutChangeEvent) => {
      const { width, height } = event.nativeEvent.layout;
      const geometry = geometryRef.current;
      const previousFit = geometry.fit;
      const nextFit = width > 0 ? width / PAGE_WIDTH : previousFit;
      geometry.w = width;
      geometry.h = height;
      geometry.fit = nextFit;
      // Keep the zoom relative to fit-width, like the web engine's resize().
      const k = previousFit > 0 ? nextFit / previousFit : 1;
      const current = viewRef.current;
      applyView({ x: current.x * k, y: current.y * k, s: current.s * k });
    },
    [applyView],
  );

  const onContentLayout = useCallback((event: LayoutChangeEvent) => {
    const next = Math.round(event.nativeEvent.layout.height);
    setContentHeight((previous) => (previous === next ? previous : next));
  }, []);

  // Remember the view per question and restore (or fit) when the question changes.
  useEffect(() => {
    const opened = openedRef.current;
    if (opened === questionId) return;
    if (opened !== null) viewsRef.current.set(opened, { ...viewRef.current });
    openedRef.current = questionId;
    resetGesture();
    const stored = viewsRef.current.get(questionId);
    if (stored) applyView({ ...stored });
    else applyView({ x: 0, y: 0, s: geometryRef.current.fit });
  }, [questionId, applyView, resetGesture]);

  // Report the growing paper height so the book persists it.
  useEffect(() => {
    latestRef.current.onHeight?.(questionId, pageHeight);
  }, [questionId, pageHeight]);

  const fitWidth = useCallback(() => {
    const fit = geometryRef.current.fit;
    const current = viewRef.current;
    const y = current.s > 0 ? (Math.min(0, current.y) / current.s) * fit : 0;
    applyView({ x: 0, y, s: fit });
  }, [applyView]);

  useImperativeHandle(ref, () => ({ fitWidth }), [fitWidth]);

  const toInk = (x: number, y: number): { x: number; y: number } => {
    const v = viewRef.current;
    const px = (x - v.x) / v.s;
    const py = (y - v.y) / v.s;
    return {
      x: Math.min(PAGE_WIDTH, Math.max(0, px)),
      y: Math.min(pageHeightRef.current, Math.max(0, py)),
    };
  };

  const eraseAt = (gone: Set<string>, boxX: number, boxY: number) => {
    const v = viewRef.current;
    const point = { x: (boxX - v.x) / v.s, y: (boxY - v.y) / v.s };
    const radius = ERASER_RADIUS / v.s;
    let added = false;
    for (const stroke of latestRef.current.strokes) {
      if (gone.has(stroke.id)) continue;
      if (touches(stroke, point, radius)) {
        gone.add(stroke.id);
        added = true;
      }
    }
    return added;
  };

  const commitDraw = (
    gesture: Extract<Gesture, { kind: 'draw' }>,
    last: TrackedTouch | undefined,
    cancelled: boolean,
  ) => {
    const { ink, hasPressure, color: inkColor } = gesture;
    if (!cancelled && ink.length > 1 && last) {
      const raw = toInk(last.x, last.y);
      ink.push({ ...raw, w: ink[ink.length - 1].w });
    }
    const compacted = compact(ink, COMPACT_MIN_GAP / viewRef.current.s, hasPressure);
    const stroke: Stroke = {
      id: newStrokeId(),
      ...compacted,
      tool: 'pen',
      color: inkColor,
      width: BASE_WIDTH,
      opacity: 1,
      timestamp: new Date().toISOString(),
    };
    setLive(null);
    latestRef.current.onChange?.([...latestRef.current.strokes, stroke]);
  };

  const commitErase = (gesture: Extract<Gesture, { kind: 'erase' }>) => {
    setEraseIds(null);
    if (gesture.gone.size === 0) return;
    latestRef.current.onChange?.(
      latestRef.current.strokes.filter((stroke) => !gesture.gone.has(stroke.id)),
    );
  };

  const startPinch = (a: TrackedTouch, b: TrackedTouch) => {
    gestureRef.current = {
      kind: 'pinch',
      aId: a.id,
      bId: b.id,
      d0: Math.hypot(a.x - b.x, a.y - b.y) || 1,
      mx0: (a.x + b.x) / 2,
      my0: (a.y + b.y) / 2,
      v0: { ...viewRef.current },
      t0: Math.min(a.t0, b.t0),
      moved: false,
    };
  };

  const handleTouch = (event: GestureResponderEvent, phase: Phase, cancelled = false) => {
    const native = event.nativeEvent;
    const now = Date.now();
    const touchesList = (native.touches ?? []) as unknown as TouchLike[];
    const changedList = (native.changedTouches ?? []) as unknown as TouchLike[];
    const endedIds = new Set<number>();
    if (phase === 'end') {
      for (const changed of changedList) endedIds.add(changed.identifier);
    }

    const previous = touchesRef.current;
    const next = new Map<number, TrackedTouch>();
    if (phase !== 'release') {
      for (const touch of touchesList) {
        const id = touch.identifier;
        if (endedIds.has(id)) continue;
        const existing = previous.get(id);
        if (existing) {
          next.set(id, { ...existing, x: touch.locationX, y: touch.locationY });
        } else {
          next.set(id, {
            id,
            x: touch.locationX,
            y: touch.locationY,
            x0: touch.locationX,
            y0: touch.locationY,
            t0: now,
            force: Math.max(pressureOf(touch), pressureOf(native as unknown as TouchLike)),
          });
        }
      }
    }
    const lifted: TrackedTouch[] = [];
    for (const [id, tracked] of previous) {
      if (!next.has(id)) {
        // Prefer the final location reported with the up/cancel event.
        const ended = changedList.find((entry) => entry.identifier === id);
        lifted.push(ended ? { ...tracked, x: ended.locationX, y: ended.locationY } : tracked);
      }
    }
    touchesRef.current = next;
    const active = [...next.values()];
    const gesture = gestureRef.current;
    const latest = latestRef.current;

    if (phase === 'start') {
      if (suppressRef.current) return;
      if (gesture.kind === 'none') {
        if (active.length >= 2) {
          startPinch(active[0], active[1]);
          return;
        }
        const touch = active[0];
        if (!touch) return;
        if (latest.readOnly) {
          gestureRef.current = {
            kind: 'pan',
            touchId: touch.id,
            ox: touch.x,
            oy: touch.y,
            v0: { ...viewRef.current },
            moved: false,
          };
          return;
        }
        if (latest.tool === 'eraser') {
          const gone = new Set<string>();
          const hit = eraseAt(gone, touch.x, touch.y);
          gestureRef.current = { kind: 'erase', penId: touch.id, gone, t0: now, moved: hit };
          if (hit) setEraseIds(new Set(gone));
          return;
        }
        const point = toInk(touch.x, touch.y);
        const hasPressure = touch.force > 0;
        const ink: InkPoint[] = [{ ...point, w: widthFor(hasPressure ? touch.force : 0.5) }];
        const inkColor = latest.color || DEFAULT_INK;
        gestureRef.current = {
          kind: 'draw',
          penId: touch.id,
          ink,
          hasPressure,
          color: inkColor,
          x0: touch.x,
          y0: touch.y,
          t0: now,
          moved: false,
        };
        setLive({ ink: [...ink], color: inkColor });
        return;
      }
      if (gesture.kind === 'pan') {
        if (active.length >= 2) startPinch(active[0], active[1]);
        return;
      }
      if (gesture.kind === 'pinch') return;
      if (gesture.kind === 'draw' || gesture.kind === 'erase') {
        // A second finger just landed: if the stroke only just started, drop it
        // and pinch; otherwise ignore the extra finger until the pen lifts.
        if (active.length >= 2 && !gesture.moved && now - gesture.t0 < CANCEL_MS) {
          setLive(null);
          if (gesture.kind === 'erase') setEraseIds(null);
          startPinch(active[0], active[1]);
        }
        return;
      }
      return;
    }

    if (phase === 'move') {
      if (gesture.kind === 'draw') {
        const touch = next.get(gesture.penId);
        if (!touch) return;
        if (!gesture.moved && Math.hypot(touch.x - gesture.x0, touch.y - gesture.y0) >= DRAW_SLOP) {
          gesture.moved = true;
        }
        const raw = toInk(touch.x, touch.y);
        const last = gesture.ink[gesture.ink.length - 1];
        const pressure = touch.force > 0 ? touch.force : 0.5;
        if (touch.force > 0) gesture.hasPressure = true;
        // Same smoothing as the web engine: move halfway towards the new sample.
        gesture.ink.push({
          x: last.x + (raw.x - last.x) * 0.5,
          y: last.y + (raw.y - last.y) * 0.5,
          w: last.w * 0.7 + widthFor(pressure) * 0.3,
        });
        setLive({ ink: [...gesture.ink], color: gesture.color });
        return;
      }
      if (gesture.kind === 'erase') {
        const touch = next.get(gesture.penId);
        if (!touch) return;
        if (eraseAt(gesture.gone, touch.x, touch.y)) {
          gesture.moved = true;
          setEraseIds(new Set(gesture.gone));
        }
        return;
      }
      if (gesture.kind === 'pinch') {
        const a = next.get(gesture.aId);
        const b = next.get(gesture.bId);
        if (!a || !b) return;
        const d = Math.hypot(a.x - b.x, a.y - b.y) || 1;
        const mx = (a.x + b.x) / 2;
        const my = (a.y + b.y) / 2;
        if (!gesture.moved) {
          const apart = Math.abs(d - gesture.d0);
          if (apart < SLOP && Math.hypot(mx - gesture.mx0, my - gesture.my0) < SLOP) return;
          gesture.moved = true;
        }
        const s = clampScale((gesture.v0.s * d) / gesture.d0);
        const px = (gesture.mx0 - gesture.v0.x) / gesture.v0.s;
        const py = (gesture.my0 - gesture.v0.y) / gesture.v0.s;
        applyView({ s, x: mx - px * s, y: my - py * s });
        return;
      }
      if (gesture.kind === 'pan') {
        const touch = next.get(gesture.touchId);
        if (!touch) return;
        const dx = touch.x - gesture.ox;
        const dy = touch.y - gesture.oy;
        if (!gesture.moved && Math.hypot(dx, dy) < SLOP) return;
        gesture.moved = true;
        applyView({ x: gesture.v0.x + dx, y: gesture.v0.y + dy, s: gesture.v0.s });
      }
      return;
    }

    // phase === 'end' | 'release'
    if (gesture.kind === 'draw') {
      const penLifted = lifted.some((entry) => entry.id === gesture.penId) || !next.has(gesture.penId);
      if (!penLifted) return;
      const penLast = lifted.find((entry) => entry.id === gesture.penId) ?? previous.get(gesture.penId);
      commitDraw(gesture, penLast, cancelled);
      gestureRef.current = { kind: 'none' };
      if (active.length > 0) suppressRef.current = true;
      return;
    }
    if (gesture.kind === 'erase') {
      const penLifted = lifted.some((entry) => entry.id === gesture.penId) || !next.has(gesture.penId);
      if (!penLifted) return;
      commitErase(gesture);
      gestureRef.current = { kind: 'none' };
      if (active.length > 0) suppressRef.current = true;
      return;
    }
    if (gesture.kind === 'pinch') {
      const pinchLifted = lifted.some((entry) => entry.id === gesture.aId || entry.id === gesture.bId);
      if (!pinchLifted) return;
      const wasTap = !gesture.moved && !cancelled && now - gesture.t0 < TAP_MS;
      if (wasTap) {
        gestureRef.current = { kind: 'none' };
        if (active.length > 0) suppressRef.current = true;
        if (!readOnly) latest.onUndo?.();
        return;
      }
      if (active.length > 0) {
        const remaining = active[0];
        gestureRef.current = {
          kind: 'pan',
          touchId: remaining.id,
          ox: remaining.x,
          oy: remaining.y,
          v0: { ...viewRef.current },
          moved: true,
        };
      } else {
        gestureRef.current = { kind: 'none' };
      }
      return;
    }
    if (gesture.kind === 'pan') {
      if (!lifted.some((entry) => entry.id === gesture.touchId) && next.has(gesture.touchId)) return;
      if (active.length > 0) {
        const remaining = active[0];
        gestureRef.current = {
          kind: 'pan',
          touchId: remaining.id,
          ox: remaining.x,
          oy: remaining.y,
          v0: { ...viewRef.current },
          moved: true,
        };
      } else {
        gestureRef.current = { kind: 'none' };
      }
    }
    // Once every finger is up, a suppressed session (resting fingers after a
    // stroke or a pinch tap) ends and the next touch starts a fresh gesture.
    if (next.size === 0) suppressRef.current = false;
  };

  const handleRef = useRef(handleTouch);
  handleRef.current = handleTouch;

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onStartShouldSetPanResponderCapture: () => true,
        onMoveShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponderCapture: () => true,
        onPanResponderTerminationRequest: () => false,
        onShouldBlockNativeResponder: () => true,
        onPanResponderGrant: (event) => handleRef.current(event, 'start'),
        onPanResponderStart: (event) => handleRef.current(event, 'start'),
        onPanResponderMove: (event) => handleRef.current(event, 'move'),
        onPanResponderEnd: (event) => handleRef.current(event, 'end'),
        onPanResponderRelease: (event) => handleRef.current(event, 'release'),
        onPanResponderTerminate: (event) => handleRef.current(event, 'release', true),
      }),
    [],
  );

  const visibleStrokes = useMemo(() => {
    if (!eraseIds || eraseIds.size === 0) return strokes;
    return strokes.filter((stroke) => !eraseIds.has(stroke.id));
  }, [strokes, eraseIds]);

  const onImageLoad = useCallback(
    (event: { source?: { width?: number; height?: number } | null }) => {
      const source = event.source;
      if (
        source &&
        typeof source.width === 'number' &&
        typeof source.height === 'number' &&
        source.width > 0 &&
        source.height > 0
      ) {
        setImageAspect(source.width / source.height);
      }
    },
    [],
  );

  const realChoices = question.choices.some((choice) => !isPlaceholder(choice));
  const showChoices = realChoices || !question.imageUrl;

  return (
    <View
      testID="paper"
      style={[styles.box, { backgroundColor: theme.background }, style]}
      onLayout={onBoxLayout}
      {...panResponder.panHandlers}>
      <View
        pointerEvents="none"
        style={[
          styles.translateLayer,
          {
            width: PAGE_WIDTH,
            height: renderHeight,
            transform: [{ translateX: view.x }, { translateY: view.y }],
          },
        ]}>
        <View
          testID="paper-layer"
          style={[
            styles.pageLayer,
            {
              width: PAGE_WIDTH,
              height: renderHeight,
              backgroundColor: theme.background,
              transformOrigin: '0% 0%',
              transform: [{ scale: view.s }],
            },
          ]}>
          <Svg
            style={StyleSheet.absoluteFill}
            width={PAGE_WIDTH}
            height={renderHeight}
            pointerEvents="none">
            <Defs>
              <Pattern id={dotPatternId} patternUnits="userSpaceOnUse" width={24} height={24}>
                <Circle cx={12} cy={12} r={1.2} fill={theme.border} />
              </Pattern>
            </Defs>
            <Rect x={0} y={0} width={PAGE_WIDTH} height={renderHeight} fill={`url(#${dotPatternId})`} />
          </Svg>
          <View style={styles.content} onLayout={onContentLayout}>
            {question.imageUrl ? (
              <Image
                key={question.id}
                testID="question-image"
                source={{ uri: question.imageUrl }}
                style={[styles.image, { aspectRatio: imageAspect ?? 4 / 3 }]}
                contentFit="contain"
                transition={0}
                accessible
                accessibilityLabel={t('image.alt')}
                onLoad={onImageLoad}
              />
            ) : (
              <ThemedText testID="question-text" style={styles.questionText}>
                {question.content}
              </ThemedText>
            )}
            {showChoices ? (
              <View style={styles.choices}>
                {question.choices.map((choice, index) => (
                  <ThemedText key={index} style={styles.choice}>
                    {index + 1}. {choice}
                  </ThemedText>
                ))}
              </View>
            ) : null}
          </View>
          <Svg
            style={StyleSheet.absoluteFill}
            width={PAGE_WIDTH}
            height={renderHeight}
            pointerEvents="none">
            {visibleStrokes.map((stroke) => (
              <StrokeView key={stroke.id} stroke={stroke} />
            ))}
            {live ? <LiveInk ink={live.ink} color={live.color} /> : null}
          </Svg>
        </View>
      </View>
    </View>
  );
}

export const Paper = memo(PaperComponent);

const styles = StyleSheet.create({
  box: {
    flex: 1,
    overflow: 'hidden',
  },
  translateLayer: {
    position: 'absolute',
    left: 0,
    top: 0,
  },
  pageLayer: {
    position: 'absolute',
    left: 0,
    top: 0,
  },
  content: {
    paddingHorizontal: 24,
    paddingTop: 20,
    paddingBottom: 24,
    gap: 12,
  },
  questionText: {
    fontSize: 24,
    lineHeight: 39,
  },
  choices: {
    gap: 6,
  },
  choice: {
    fontSize: 20,
    lineHeight: 30,
  },
  image: {
    width: '100%',
  },
});
