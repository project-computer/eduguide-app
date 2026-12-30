import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { createRef } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import '@/i18n/config';

import type { Stroke } from '../format';
import { HandwritingViewer, type WorkPage } from '../components/handwriting-viewer';
import { Paper } from '../components/paper';
import type { PaperHandle } from '../paper-types';

const stroke = (id: string, overrides: Partial<Stroke> = {}): Stroke => ({
  id,
  points: [
    { x: 120, y: 140 },
    { x: 180, y: 160 },
    { x: 240, y: 220 },
  ],
  tool: 'pen',
  color: '#D20000',
  width: 3.1,
  opacity: 1,
  ...overrides,
});

const metrics = {
  frame: { x: 0, y: 0, width: 400, height: 800 },
  insets: { top: 20, left: 0, right: 0, bottom: 10 },
};

const layout = async (testID: string, width: number, height: number) => {
  await fireEvent(screen.getByTestId(testID), 'layout', {
    nativeEvent: { layout: { x: 0, y: 0, width, height } },
  });
};

interface FakeTouch {
  id: number;
  x: number;
  y: number;
  px?: number;
  py?: number;
  force?: number;
}

/**
 * Fabricates the GestureResponderEvent + touchHistory shape PanResponder
 * expects, so the responder handlers on the paper box can be driven directly.
 */
function touchEvent(active: FakeTouch[], changed: FakeTouch[], timestamp: number) {
  const touch = (entry: FakeTouch) => ({
    identifier: entry.id,
    locationX: entry.x,
    locationY: entry.y,
    pageX: entry.x,
    pageY: entry.y,
    target: 1,
    timestamp,
    force: entry.force,
  });
  return {
    nativeEvent: {
      identifier: changed[0]?.id ?? active[0]?.id ?? 0,
      locationX: changed[0]?.x ?? active[0]?.x ?? 0,
      locationY: changed[0]?.y ?? active[0]?.y ?? 0,
      pageX: changed[0]?.x ?? active[0]?.x ?? 0,
      pageY: changed[0]?.y ?? active[0]?.y ?? 0,
      target: 1,
      timestamp,
      touches: active.map(touch),
      changedTouches: changed.map(touch),
    },
    touchHistory: {
      touchBank: active.map((entry) => ({
        touchActive: true,
        startPageX: entry.x,
        startPageY: entry.y,
        startTimeStamp: timestamp,
        currentPageX: entry.x,
        currentPageY: entry.y,
        currentTimeStamp: timestamp,
        previousPageX: entry.px ?? entry.x,
        previousPageY: entry.py ?? entry.y,
        previousTimeStamp: timestamp - 1,
      })),
      numberActiveTouches: active.length,
      indexOfSingleActiveTouch: 0,
      mostRecentTimeStamp: timestamp,
    },
  };
}

type ResponderName =
  | 'onResponderGrant'
  | 'onResponderStart'
  | 'onResponderMove'
  | 'onResponderEnd'
  | 'onResponderRelease';

function responder(name: ResponderName) {
  const handler = screen.getByTestId('paper').props[name] as
    | ((event: unknown) => void)
    | undefined;
  if (!handler) throw new Error(`paper has no ${name} handler`);
  return handler;
}

describe('Paper', () => {
  it('renders the question text and placeholder choices without an image', async () => {
    await render(
      <Paper
        question={{
          id: 'q1',
          content: 'ข้อความโจทย์',
          choices: ['ตัวเลือกที่ 1', 'ตัวเลือกที่ 2'],
        }}
        strokes={[]}
      />,
    );

    expect(screen.getByTestId('question-text')).toHaveTextContent('ข้อความโจทย์');
    expect(screen.getByText('1. ตัวเลือกที่ 1')).toBeOnTheScreen();
    expect(screen.getByText('2. ตัวเลือกที่ 2')).toBeOnTheScreen();
    expect(screen.queryByTestId('question-image')).toBeNull();
  });

  it('renders the image for image questions and hides only placeholder choices', async () => {
    const view = await render(
      <Paper
        question={{
          id: 'q2',
          content: 'โปรดดูรูป',
          imageUrl: 'https://example.com/question.png',
          choices: ['ตัวเลือกที่ 1', 'ตัวเลือกที่ 2'],
        }}
        strokes={[]}
      />,
    );

    expect(screen.getByTestId('question-image')).toBeOnTheScreen();
    expect(screen.getByTestId('question-image').props.accessibilityLabel).toBe('รูปโจทย์');
    expect(screen.queryByTestId('question-text')).toBeNull();
    expect(screen.queryByText('1. ตัวเลือกที่ 1')).toBeNull();

    await view.rerender(
      <Paper
        question={{
          id: 'q3',
          content: 'โปรดดูรูป',
          imageUrl: 'https://example.com/question.png',
          choices: ['ก.', 'ข.'],
        }}
        strokes={[]}
      />,
    );
    expect(screen.getByText('1. ก.')).toBeOnTheScreen();
    expect(screen.getByText('2. ข.')).toBeOnTheScreen();
  });

  it('draws strokes and reports zoom from layout and fitWidth through the ref', async () => {
    const onZoom = jest.fn();
    const onHeight = jest.fn();
    const ref = createRef<PaperHandle>();
    const view = await render(
      <Paper
        ref={ref}
        question={{ id: 'q1', content: 'โจทย์', choices: [] }}
        strokes={[stroke('s1'), stroke('s2', { points: [{ x: 50, y: 60 }] })]}
        onZoom={onZoom}
        onHeight={onHeight}
      />,
    );

    // Mount reports 100% before layout; a 384pt-wide box is exactly half of 768.
    expect(onZoom).toHaveBeenCalledWith(100);
    await layout('paper', 384, 600);
    expect(ref.current).not.toBeNull();
    await act(async () => ref.current?.fitWidth());

    // The paper starts 1300 points tall: empty content plus the 1300-point workspace.
    expect(onHeight).toHaveBeenCalledWith('q1', 1300);

    const json = JSON.stringify(view.toJSON());
    expect(json).toContain('RNSVGPath');
    expect(json).toContain('RNSVGCircle');
    // The three-point stroke becomes one smooth constant-width path.
    expect(json).toContain('M120 140L150 150Q180 160 210 190L240 220');
    // The single-point stroke becomes a dot with radius width/2.
    expect(json).toContain('"cx":50,"cy":60,"r":1.55');

    // Changing the question reports a fresh fit and re-measures the content.
    await view.rerender(
      <Paper
        ref={ref}
        question={{ id: 'q2', content: 'ข้อสอง', choices: [] }}
        strokes={[]}
        onZoom={onZoom}
        onHeight={onHeight}
      />,
    );
    expect(onZoom).toHaveBeenLastCalledWith(100);
    expect(screen.getByTestId('question-text')).toHaveTextContent('ข้อสอง');
  });

  it('draws with one finger, smooths samples and commits a pen stroke in page points', async () => {
    const onChange = jest.fn();
    const view = await render(
      <Paper
        question={{ id: 'q1', content: 'โจทย์', choices: [] }}
        strokes={[]}
        onChange={onChange}
      />,
    );
    // 384pt box -> fit 0.5, so box coordinates double into page points.
    await layout('paper', 384, 600);

    const t1: FakeTouch = { id: 1, x: 50, y: 60 };
    await act(async () => responder('onResponderGrant')(touchEvent([t1], [t1], 101)));
    // The live stroke starts as a dot at page (100, 120).
    expect(JSON.stringify(view.toJSON())).toContain('"cx":100,"cy":120');

    await act(async () =>
      responder('onResponderMove')(
        touchEvent([{ id: 1, x: 60, y: 70, px: 50, py: 60 }], [{ id: 1, x: 60, y: 70 }], 102),
      ),
    );
    await act(async () =>
      responder('onResponderMove')(
        touchEvent([{ id: 1, x: 80, y: 100, px: 60, py: 70 }], [{ id: 1, x: 80, y: 100 }], 103),
      ),
    );
    expect(onChange).not.toHaveBeenCalled();

    await act(async () =>
      responder('onResponderRelease')(touchEvent([], [{ id: 1, x: 80, y: 100 }], 104)),
    );
    expect(onChange).toHaveBeenCalledTimes(1);
    const strokes = onChange.mock.calls[0][0] as Stroke[];
    expect(strokes).toHaveLength(1);
    const drawn = strokes[0];
    expect(drawn.tool).toBe('pen');
    expect(drawn.color).toBe('#111827');
    expect(drawn.width).toBeCloseTo(3.1);
    expect(drawn.opacity).toBe(1);
    expect(drawn.pressure).toBeUndefined();
    expect(drawn.points).toEqual([
      { x: 100, y: 120 },
      { x: 110, y: 130 },
      { x: 135, y: 165 },
      { x: 160, y: 200 },
    ]);
    expect(typeof drawn.id).toBe('string');
    expect(Number.isNaN(Date.parse(drawn.timestamp ?? ''))).toBe(false);
  });

  it('stores per-point pressure when the touch reports force', async () => {
    const onChange = jest.fn();
    await render(
      <Paper
        question={{ id: 'q1', content: 'โจทย์', choices: [] }}
        strokes={[]}
        color="#D20000"
        onChange={onChange}
      />,
    );
    await layout('paper', 384, 600);

    const press = (x: number, y: number, force: number, ts: number) =>
      touchEvent([{ id: 7, x, y, force }], [{ id: 7, x, y, force }], ts);
    await act(async () => responder('onResponderGrant')(press(50, 60, 0.8, 201)));
    await act(async () => responder('onResponderMove')(press(60, 70, 0.8, 202)));
    await act(async () => responder('onResponderRelease')(touchEvent([], [{ id: 7, x: 60, y: 70, force: 0.8 }], 203)));

    expect(onChange).toHaveBeenCalledTimes(1);
    const drawn = (onChange.mock.calls[0][0] as Stroke[])[0];
    expect(drawn.color).toBe('#D20000');
    expect(drawn.points).toEqual([
      { x: 100, y: 120 },
      { x: 110, y: 130 },
      { x: 120, y: 140 },
    ]);
    expect(drawn.pressure).toEqual([0.8, 0.8, 0.8]);
  });

  it('cancels a fresh stroke and triggers undo on a quick two-finger tap', async () => {
    const onChange = jest.fn();
    const onUndo = jest.fn();
    await render(
      <Paper
        question={{ id: 'q1', content: 'โจทย์', choices: [] }}
        strokes={[]}
        onChange={onChange}
        onUndo={onUndo}
      />,
    );
    await layout('paper', 384, 600);

    const a: FakeTouch = { id: 1, x: 100, y: 300 };
    const b: FakeTouch = { id: 2, x: 200, y: 300 };
    await act(async () => responder('onResponderGrant')(touchEvent([a], [a], 301)));
    await act(async () => responder('onResponderStart')(touchEvent([a, b], [b], 302)));
    await act(async () => responder('onResponderEnd')(touchEvent([a], [b], 303)));

    expect(onUndo).toHaveBeenCalledTimes(1);
    expect(onChange).not.toHaveBeenCalled();

    // Lifting the remaining finger is ignored until all fingers are up again.
    await act(async () => responder('onResponderRelease')(touchEvent([], [a], 304)));
    expect(onUndo).toHaveBeenCalledTimes(1);
    expect(onChange).not.toHaveBeenCalled();

    // Once every finger is up, the next one-finger drag draws normally again.
    const next: FakeTouch = { id: 5, x: 40, y: 40 };
    await act(async () => responder('onResponderGrant')(touchEvent([next], [next], 305)));
    await act(async () =>
      responder('onResponderMove')(
        touchEvent([{ id: 5, x: 50, y: 50, px: 40, py: 40 }], [{ id: 5, x: 50, y: 50 }], 306),
      ),
    );
    await act(async () =>
      responder('onResponderRelease')(touchEvent([], [{ id: 5, x: 50, y: 50 }], 307)),
    );
    expect(onUndo).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledTimes(1);
    expect((onChange.mock.calls[0][0] as Stroke[])[0].points[0]).toEqual({ x: 80, y: 80 });
  });

  it('pinch-zooms around the midpoint and reports the zoom percentage', async () => {
    const onChange = jest.fn();
    const onUndo = jest.fn();
    const onZoom = jest.fn();
    await render(
      <Paper
        question={{ id: 'q1', content: 'โจทย์', choices: [] }}
        strokes={[]}
        onChange={onChange}
        onUndo={onUndo}
        onZoom={onZoom}
      />,
    );
    await layout('paper', 384, 600);
    onZoom.mockClear();

    const a: FakeTouch = { id: 1, x: 100, y: 300 };
    const b: FakeTouch = { id: 2, x: 200, y: 300 };
    await act(async () => responder('onResponderGrant')(touchEvent([a], [a], 401)));
    await act(async () => responder('onResponderStart')(touchEvent([a, b], [b], 402)));
    await act(async () =>
      responder('onResponderMove')(
        touchEvent(
          [
            { id: 1, x: 80, y: 300, px: 100, py: 300 },
            { id: 2, x: 280, y: 300, px: 200, py: 300 },
          ],
          [
            { id: 1, x: 80, y: 300 },
            { id: 2, x: 280, y: 300 },
          ],
          403,
        ),
      ),
    );

    // Distance doubled (100 -> 200), so the zoom goes from fit (100%) to 200%.
    expect(onZoom).toHaveBeenLastCalledWith(200);
    expect(onUndo).not.toHaveBeenCalled();
    expect(onChange).not.toHaveBeenCalled();

    await act(async () =>
      responder('onResponderRelease')(
        touchEvent([], [{ id: 1, x: 80, y: 300 }, { id: 2, x: 280, y: 300 }], 404),
      ),
    );
    expect(onChange).not.toHaveBeenCalled();
    expect(onUndo).not.toHaveBeenCalled();
  });

  it('erases whole strokes touched by the eraser and commits on release', async () => {
    const existing = stroke('old', {
      points: [
        { x: 110, y: 130 },
        { x: 160, y: 200 },
      ],
    });
    const onChange = jest.fn();
    const view = await render(
      <Paper
        question={{ id: 'q1', content: 'โจทย์', choices: [] }}
        strokes={[existing]}
        tool="eraser"
        onChange={onChange}
      />,
    );
    await layout('paper', 384, 600);
    expect(JSON.stringify(view.toJSON())).toContain('M110 130');

    // Box (55, 65) is page (110, 130) at fit 0.5, right on the stroke.
    const touch: FakeTouch = { id: 3, x: 55, y: 65 };
    await act(async () => responder('onResponderGrant')(touchEvent([touch], [touch], 501)));
    expect(JSON.stringify(view.toJSON())).not.toContain('M110 130');
    expect(onChange).not.toHaveBeenCalled();

    await act(async () => responder('onResponderRelease')(touchEvent([], [touch], 502)));
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange.mock.calls[0][0]).toEqual([]);
  });

  it('does not draw in readOnly mode', async () => {
    const onChange = jest.fn();
    await render(
      <Paper
        question={{ id: 'q1', content: 'โจทย์', choices: [] }}
        strokes={[]}
        readOnly
        onChange={onChange}
      />,
    );
    await layout('paper', 384, 600);

    const t: FakeTouch = { id: 1, x: 50, y: 60 };
    await act(async () => responder('onResponderGrant')(touchEvent([t], [t], 601)));
    await act(async () =>
      responder('onResponderMove')(
        touchEvent([{ id: 1, x: 90, y: 120, px: 50, py: 60 }], [{ id: 1, x: 90, y: 120 }], 602),
      ),
    );
    await act(async () => responder('onResponderRelease')(touchEvent([], [{ id: 1, x: 90, y: 120 }], 603)));
    expect(onChange).not.toHaveBeenCalled();
  });
});

const pages: WorkPage[] = [
  {
    questionId: 'q1',
    number: 1,
    content: 'ข้อหนึ่ง',
    choices: [],
    strokes: [stroke('s1')],
    height: 1800,
  },
  {
    questionId: 'q2',
    number: 2,
    content: 'ข้อสอง',
    choices: [],
    strokes: [],
  },
];

describe('HandwritingViewer', () => {
  it('shows the work title, page controls and navigates between pages', async () => {
    const onOpen = jest.fn();
    await render(
      <SafeAreaProvider initialMetrics={metrics}>
        <HandwritingViewer pages={pages} openIndex={0} onOpen={onOpen} />
      </SafeAreaProvider>,
    );

    expect(screen.getByTestId('handwriting-viewer')).toBeOnTheScreen();
    expect(screen.getByText('ที่ทด ข้อ 1')).toBeOnTheScreen();
    expect(screen.queryByText(/ไม่ได้ทดข้อนี้/)).toBeNull();
    expect(screen.getByTestId('viewer-prev')).toBeDisabled();
    expect(screen.getByTestId('viewer-next')).toBeEnabled();
    expect(screen.getByTestId('paper-zoom')).toHaveTextContent('100%');

    await fireEvent.press(screen.getByTestId('viewer-next'));
    expect(onOpen).toHaveBeenCalledWith(1);

    await fireEvent.press(screen.getByTestId('viewer-close'));
    expect(onOpen).toHaveBeenCalledWith(null);
  });

  it('marks pages without ink and disables next on the last page', async () => {
    const onOpen = jest.fn();
    await render(
      <SafeAreaProvider initialMetrics={metrics}>
        <HandwritingViewer pages={pages} openIndex={1} onOpen={onOpen} />
      </SafeAreaProvider>,
    );

    expect(screen.getByText(/ที่ทด ข้อ 2/)).toBeOnTheScreen();
    expect(screen.getByText(/ไม่ได้ทดข้อนี้/)).toBeOnTheScreen();
    expect(screen.getByTestId('viewer-prev')).toBeEnabled();
    expect(screen.getByTestId('viewer-next')).toBeDisabled();

    await fireEvent.press(screen.getByTestId('viewer-prev'));
    expect(onOpen).toHaveBeenCalledWith(0);
  });

  it('renders the solution variant with its own title and no no-ink note', async () => {
    await render(
      <SafeAreaProvider initialMetrics={metrics}>
        <HandwritingViewer pages={pages} openIndex={1} onOpen={jest.fn()} kind="solution" />
      </SafeAreaProvider>,
    );

    expect(screen.getByTestId('solution-viewer')).toBeOnTheScreen();
    expect(screen.getByText('เฉลยข้อ 2')).toBeOnTheScreen();
    expect(screen.queryByText(/ไม่ได้ทดข้อนี้/)).toBeNull();
  });
});
