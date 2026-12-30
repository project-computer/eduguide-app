import { act, fireEvent, render, screen } from '@testing-library/react-native';

import '@/i18n/config';

import type { PaperProps } from '../components/paper';
import { PaperDesk } from '../components/paper-desk';
import type { HandwritingBook, PageView, SaveStatus } from '../handwriting-book';

let mockPaperProps: PaperProps | null = null;
const mockFitWidth = jest.fn();

jest.mock('../components/paper', () => {
  const React = require('react');
  const { View } = require('react-native');
  return {
    Paper: React.forwardRef(function MockPaper(props: PaperProps, ref: unknown) {
      mockPaperProps = props;
      React.useImperativeHandle(ref, () => ({ fitWidth: mockFitWidth }));
      return React.createElement(View, { testID: 'mock-paper' });
    }),
  };
});

jest.mock('expo-sqlite/kv-store', () => ({
  __esModule: true,
  default: {
    getItemAsync: jest.fn(async () => null),
    setItemAsync: jest.fn(async () => undefined),
  },
}));

function createFakeBook(initialStatus: SaveStatus = 'saved') {
  let status: SaveStatus = initialStatus;
  let page: PageView = { strokes: [], canUndo: false, canRedo: false, height: 0 };
  const listeners = new Set<() => void>();
  const emit = () => {
    for (const listener of listeners) listener();
  };
  return {
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    getStatus: () => status,
    getPage: (_questionId: string) => page,
    setStatus(next: SaveStatus) {
      status = next;
      emit();
    },
    setPage(next: PageView) {
      page = next;
      emit();
    },
    commit: jest.fn(),
    undo: jest.fn(),
    redo: jest.fn(),
    setHeight: jest.fn(),
    flush: jest.fn(() => Promise.resolve()),
    retryNow: jest.fn(),
    saveBeforeSuspend: jest.fn(),
    dispose: jest.fn(),
  };
}

type FakeBook = ReturnType<typeof createFakeBook>;
const asBook = (fake: FakeBook) => fake as unknown as HandwritingBook;

const question = {
  id: 'q1',
  content: 'ข้อใดถูกต้อง',
  choices: ['ตัวเลือกที่ 1', 'ตัวเลือกที่ 2'],
};

const paperProps = (): PaperProps => {
  if (!mockPaperProps) throw new Error('Paper was not rendered');
  return mockPaperProps;
};

describe('PaperDesk', () => {
  beforeEach(() => {
    mockPaperProps = null;
    mockFitWidth.mockClear();
  });

  it('renders the toolbar with Thai labels, slots, zoom and save status', async () => {
    const fake = createFakeBook('saved');
    await render(<PaperDesk book={asBook(fake)} question={question} />);

    expect(screen.getByLabelText('ปากกา')).toBeOnTheScreen();
    expect(screen.getByLabelText('ยางลบ')).toBeOnTheScreen();
    expect(screen.getByLabelText('ย้อน')).toBeOnTheScreen();
    expect(screen.getByLabelText('ทำซ้ำ')).toBeOnTheScreen();
    expect(screen.getByLabelText('สีช่องที่ 1')).toBeOnTheScreen();
    expect(screen.getByLabelText('สีช่องที่ 4')).toBeOnTheScreen();
    expect(screen.getByTestId('paper-zoom')).toHaveTextContent('100%');
    expect(screen.getByTestId('paper-save')).toHaveTextContent('บันทึกแล้ว');
    expect(screen.getByTestId('paper-hint')).toHaveTextContent(
      'ลากนิ้วเพื่อเขียน · สองนิ้วซูมหรือเลื่อน',
    );
    expect(screen.getByTestId('mock-paper')).toBeOnTheScreen();

    // Undo/redo start disabled and the paper receives the committed page state.
    expect(screen.getByLabelText('ย้อน')).toBeDisabled();
    expect(screen.getByLabelText('ทำซ้ำ')).toBeDisabled();
    expect(paperProps().question).toEqual(question);
    expect(paperProps().strokes).toEqual([]);
    expect(paperProps().storedHeight).toBe(0);
    expect(paperProps().tool).toBe('pen');
    expect(paperProps().color).toBe('#111827');

    // Pen is selected by default; switching to the eraser moves the active state.
    expect(screen.getByLabelText('ปากกา')).toBeSelected();
    await fireEvent.press(screen.getByLabelText('ยางลบ'));
    expect(screen.getByLabelText('ยางลบ')).toBeSelected();
    expect(screen.getByLabelText('ปากกา')).not.toBeSelected();
    expect(paperProps().tool).toBe('eraser');

    // Picking a slot re-selects the pen and that colour.
    await fireEvent.press(screen.getByLabelText('สีช่องที่ 2'));
    expect(paperProps().tool).toBe('pen');
    expect(paperProps().color).toBe('#D20000');
  });

  it('shows the save badge for every status and while answers are not saved', async () => {
    const fake = createFakeBook('loading');
    const view = await render(<PaperDesk book={asBook(fake)} question={question} />);
    expect(screen.getByTestId('paper-save')).toHaveTextContent('กำลังโหลด…');

    await act(async () => fake.setStatus('saving'));
    expect(screen.getByTestId('paper-save')).toHaveTextContent('กำลังบันทึก…');

    await act(async () => fake.setStatus('saved'));
    expect(screen.getByTestId('paper-save')).toHaveTextContent('บันทึกแล้ว');

    await act(async () => fake.setStatus('error'));
    expect(screen.getByTestId('paper-save')).toHaveTextContent('ยังไม่ได้บันทึก กำลังลองใหม่');

    await act(async () => fake.setStatus('closed'));
    expect(screen.getByTestId('paper-save')).toHaveTextContent('หมดเวลาแล้ว');

    // answersNotSaved forces the error state unless the paper is closed.
    await act(async () => fake.setStatus('saved'));
    await view.rerender(
      <PaperDesk book={asBook(fake)} question={question} answersNotSaved />,
    );
    expect(screen.getByTestId('paper-save')).toHaveTextContent('ยังไม่ได้บันทึก กำลังลองใหม่');

    await act(async () => fake.setStatus('closed'));
    expect(screen.getByTestId('paper-save')).toHaveTextContent('หมดเวลาแล้ว');
  });

  it('wires undo, redo, paper callbacks and height from the page view', async () => {
    const fake = createFakeBook('saved');
    await render(<PaperDesk book={asBook(fake)} question={question} />);

    await act(async () => {
      fake.setPage({ strokes: [], canUndo: true, canRedo: true, height: 2700 });
    });
    expect(screen.getByLabelText('ย้อน')).toBeEnabled();
    expect(screen.getByLabelText('ทำซ้ำ')).toBeEnabled();
    expect(paperProps().storedHeight).toBe(2700);

    await fireEvent.press(screen.getByLabelText('ย้อน'));
    expect(fake.undo).toHaveBeenCalledWith('q1');
    await fireEvent.press(screen.getByLabelText('ทำซ้ำ'));
    expect(fake.redo).toHaveBeenCalledWith('q1');

    const strokes = [
      {
        id: 's1',
        points: [{ x: 1, y: 2 }],
        tool: 'pen',
        color: '#111827',
        width: 3.1,
        opacity: 1,
      },
    ];
    await act(async () => paperProps().onChange?.(strokes));
    expect(fake.commit).toHaveBeenCalledWith('q1', strokes);
    await act(async () => paperProps().onUndo?.());
    expect(fake.undo).toHaveBeenCalledTimes(2);
    await act(async () => paperProps().onHeight?.('q1', 3200));
    expect(fake.setHeight).toHaveBeenCalledWith('q1', 3200);
  });

  it('updates the zoom label from Paper and resets to fit-width on press', async () => {
    const fake = createFakeBook('saved');
    await render(<PaperDesk book={asBook(fake)} question={question} />);

    await act(async () => paperProps().onZoom?.(175));
    expect(screen.getByTestId('paper-zoom')).toHaveTextContent('175%');
    expect(screen.getByLabelText('ซูม 175% แตะเพื่อกลับมาพอดีความกว้าง')).toBeOnTheScreen();

    await fireEvent.press(screen.getByTestId('paper-zoom'));
    expect(mockFitWidth).toHaveBeenCalledTimes(1);
  });

  it('opens the palette by tapping the active slot and changes the slot colour', async () => {
    const fake = createFakeBook('saved');
    await render(<PaperDesk book={asBook(fake)} question={question} />);

    expect(screen.queryByTestId('ink-palette')).toBeNull();
    await fireEvent.press(screen.getByLabelText('สีช่องที่ 1'));
    expect(screen.getByTestId('ink-palette')).toBeOnTheScreen();
    expect(screen.getByText('เปลี่ยนสีช่องที่ 1')).toBeOnTheScreen();

    // 12 palette colours with Thai colour names; black is selected.
    expect(screen.getAllByTestId('ink-choice')).toHaveLength(12);
    expect(screen.getByLabelText('ดำ')).toBeSelected();
    expect(screen.getByLabelText('ม่วง')).toBeOnTheScreen();

    await fireEvent.press(screen.getByLabelText('ม่วง'));
    expect(screen.queryByTestId('ink-palette')).toBeNull();
    expect(paperProps().color).toBe('#7C3AED');

    // The new colour is now slot 1; tapping it again reopens the palette.
    await fireEvent.press(screen.getByLabelText('สีช่องที่ 1'));
    expect(screen.getByLabelText('ม่วง')).toBeSelected();
  });

  it('closes the palette with the scrim and the close button', async () => {
    const fake = createFakeBook('saved');
    await render(<PaperDesk book={asBook(fake)} question={question} />);

    await fireEvent.press(screen.getByLabelText('สีช่องที่ 1'));
    expect(screen.getByTestId('ink-palette')).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('ink-palette-scrim'));
    expect(screen.queryByTestId('ink-palette')).toBeNull();

    await fireEvent.press(screen.getByLabelText('สีช่องที่ 1'));
    expect(screen.getByTestId('ink-palette')).toBeOnTheScreen();
    const closeButtons = screen.getAllByLabelText('ปิด');
    await fireEvent.press(closeButtons[closeButtons.length - 1]);
    expect(screen.queryByTestId('ink-palette')).toBeNull();
  });

  it('flushes pending saves when switching questions and on unmount', async () => {
    const fake = createFakeBook('saved');
    const view = await render(<PaperDesk book={asBook(fake)} question={question} />);
    expect(fake.flush).toHaveBeenCalledTimes(0);

    await view.rerender(
      <PaperDesk book={asBook(fake)} question={{ ...question, id: 'q2' }} />,
    );
    expect(fake.flush).toHaveBeenCalledTimes(1);

    await view.unmount();
    expect(fake.flush).toHaveBeenCalledTimes(2);
  });
});
