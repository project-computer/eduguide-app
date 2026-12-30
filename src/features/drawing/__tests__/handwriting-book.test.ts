import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { ApiError } from '@/features/learning/api/client';

import { parseDocument, type DrawingDocument, type Stroke } from '../format';
import {
  BACKUP_DELAY_MS,
  BACKUP_READ_LIMIT_MS,
  DEFAULT_HEIGHT,
  HandwritingBook,
  MAX_WAIT_MS,
  PAGE_WIDTH,
  SAVE_DELAY_MS,
  type HandwritingApi,
  type SaveStatus,
  type StoredPage,
} from '../handwriting-book';
import type { UnsentPage, UnsentPages } from '../unsent-pages';

const NOW = 1_760_000_000_000;

const settle = async (rounds = 4) => {
  for (let i = 0; i < rounds; i++) {
    await new Promise<void>((resolve) => setImmediate(resolve));
  }
};

const stroke = (id: string, y = 100): Stroke => ({
  id,
  points: [
    { x: 10, y },
    { x: 60, y: y + 20 },
  ],
  tool: 'pen',
  color: '#111827',
  width: 3.1,
  opacity: 1,
  timestamp: '2026-01-01T00:00:00.000Z',
});

const makeDoc = (pageId: string, strokes: Stroke[], height = 2400) => ({
  format_version: 1,
  page_id: pageId,
  coordinate_system: 'points-top-left',
  page_size: { width: PAGE_WIDTH, height },
  strokes,
  text_elements: [],
  image_elements: [],
  metadata: { platform: 'web' },
});

interface SaveCall {
  attemptId: string;
  questionId: string;
  revision: number;
  document: DrawingDocument;
}

function fakeApi() {
  const loads: string[] = [];
  const saves: SaveCall[] = [];
  let loadImpl: () => Promise<StoredPage[]> = async () => [];
  let saveImpl: (call: SaveCall) => Promise<void> = async () => {};
  const api: HandwritingApi = {
    load: (attemptId) => {
      loads.push(attemptId);
      return loadImpl();
    },
    save: (attemptId, questionId, revision, document) => {
      const call = { attemptId, questionId, revision, document };
      saves.push(call);
      return saveImpl(call);
    },
  };
  return {
    api,
    loads,
    saves,
    onLoad: (fn: () => Promise<StoredPage[]>) => {
      loadImpl = fn;
    },
    onSave: (fn: (call: SaveCall) => Promise<void>) => {
      saveImpl = fn;
    },
  };
}

function memoryBackup() {
  const rows = new Map<string, UnsentPage>();
  const writes: UnsentPage[] = [];
  const removes: Array<{ questionId: string; stamp?: string }> = [];
  const backup: UnsentPages = {
    read: async () =>
      [...rows.values()].map((row) => ({ ...row, ownRevisions: [...row.ownRevisions] })),
    write: (page) => {
      writes.push(page);
      rows.set(page.questionId, page);
    },
    remove: (questionId, stamp) => {
      removes.push({ questionId, stamp });
      const current = rows.get(questionId);
      if (current && (stamp === undefined || current.stamp === stamp)) {
        rows.delete(questionId);
      }
    },
  };
  return { backup, rows, writes, removes };
}

describe('HandwritingBook', () => {
  it('loads server pages and reports saved with stable page views', async (t) => {
    t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: NOW });
    const api = fakeApi();
    const remote = stroke('remote');
    api.onLoad(async () => [
      { questionId: 'q1', revision: 42, document: makeDoc('page-1', [remote], 2600) },
    ]);
    const book = new HandwritingBook('attempt-1', api.api);
    const statuses: SaveStatus[] = [];
    const unsubscribe = book.subscribe(() => statuses.push(book.getStatus()));
    assert.equal(book.getStatus(), 'loading');
    await settle();

    assert.deepEqual(api.loads, ['attempt-1']);
    assert.equal(book.getStatus(), 'saved');
    assert.deepEqual(statuses, ['saved']);
    const page = book.getPage('q1');
    assert.deepEqual(page, { strokes: [remote], canUndo: false, canRedo: false, height: 2600 });
    assert.equal(book.getPage('q1'), page, 'snapshot is cached until the page changes');

    const empty = book.getPage('unknown');
    assert.deepEqual(empty, { strokes: [], canUndo: false, canRedo: false, height: 0 });
    assert.equal(book.getPage('unknown'), empty);

    book.setHeight('q1', 3000);
    assert.equal(book.getPage('q1').height, 2600, 'setHeight does not notify by itself');
    book.commit('q1', [remote, stroke('next')]);
    assert.equal(book.getPage('q1').height, 3000);
    assert.notEqual(book.getPage('q1'), page);
    unsubscribe();
  });

  it('saves a committed page after the 1500ms debounce as a valid document', async (t) => {
    t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: NOW });
    const api = fakeApi();
    const book = new HandwritingBook('attempt-1', api.api);
    await settle();
    assert.equal(book.getStatus(), 'saved');

    const a = stroke('a');
    book.setHeight('q1', 3200);
    book.setHeight('q1', 1000);
    book.commit('q1', [a]);
    assert.equal(book.getStatus(), 'saving');
    const view = book.getPage('q1');
    assert.deepEqual(view.strokes, [a]);
    assert.equal(view.canUndo, true);
    assert.equal(view.canRedo, false);

    t.mock.timers.tick(SAVE_DELAY_MS - 1);
    await settle();
    assert.equal(api.saves.length, 0);

    t.mock.timers.tick(1);
    await settle();
    assert.equal(api.saves.length, 1);
    const call = api.saves[0];
    assert.equal(call.attemptId, 'attempt-1');
    assert.equal(call.questionId, 'q1');
    assert.equal(call.revision, NOW + SAVE_DELAY_MS);
    assert.deepEqual(call.document, {
      format_version: 1,
      page_id: 'attempt-1/q1',
      coordinate_system: 'points-top-left',
      page_size: { width: PAGE_WIDTH, height: 3200 },
      strokes: [a],
      text_elements: [],
      image_elements: [],
      metadata: { platform: 'android' },
    });
    assert.equal(parseDocument(call.document).ok, true);
    assert.equal(book.getStatus(), 'saved');
  });

  it('uses DEFAULT_HEIGHT when no height was measured', async (t) => {
    t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: NOW });
    const api = fakeApi();
    const book = new HandwritingBook('attempt-1', api.api);
    await settle();
    book.commit('q1', [stroke('a')]);
    await book.flush();
    assert.equal(api.saves[0].document.page_size.height, DEFAULT_HEIGHT);
    assert.equal(DEFAULT_HEIGHT, 1800);
  });

  it('never postpones a save past MAX_WAIT_MS while strokes keep coming', async (t) => {
    t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: NOW });
    const api = fakeApi();
    const book = new HandwritingBook('attempt-1', api.api);
    await settle();

    for (let i = 0; i < 8; i++) {
      book.commit('q1', [stroke(`s${i}`)]);
      if (i < 7) {
        t.mock.timers.tick(1000);
        await settle();
        assert.equal(api.saves.length, 0);
      }
    }
    // Last commit was at NOW + 7000; the save must fire at NOW + 8000, not 8500.
    t.mock.timers.tick(999);
    await settle();
    assert.equal(api.saves.length, 0);
    t.mock.timers.tick(1);
    await settle();
    assert.equal(api.saves.length, 1);
    assert.equal(api.saves[0].revision, NOW + MAX_WAIT_MS);
  });

  it('bumps revisions monotonically above both the server revision and the clock', async (t) => {
    t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: NOW });
    const api = fakeApi();
    const future = NOW + 50_000;
    api.onLoad(async () => [
      { questionId: 'q1', revision: future, document: makeDoc('page-1', [], 2400) },
    ]);
    const book = new HandwritingBook('attempt-1', api.api);
    await settle();

    book.commit('q1', [stroke('a')]);
    await book.flush();
    assert.equal(api.saves.length, 1);
    assert.equal(api.saves[0].revision, future + 1);
    assert.equal(api.saves[0].document.page_size.height, 2400, 'loaded height is kept');

    t.mock.timers.tick(100_000);
    book.commit('q1', [stroke('b')]);
    await book.flush();
    assert.equal(api.saves.length, 2);
    assert.equal(api.saves[1].revision, NOW + 100_000);
  });

  it('supports undo and redo stacks and clears redo on a new commit', async (t) => {
    t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: NOW });
    const api = fakeApi();
    const book = new HandwritingBook('attempt-1', api.api);
    await settle();

    const untouched = book.getPage('empty');
    book.undo('empty');
    book.redo('empty');
    assert.equal(book.getPage('empty'), untouched, 'undo/redo on an empty page is a no-op');

    const a = stroke('a');
    const b = stroke('b');
    const c = stroke('c');
    book.commit('q1', [a]);
    const afterFirst = book.getPage('q1');
    book.commit('q1', [a, b]);
    assert.deepEqual(book.getPage('q1').strokes, [a, b]);
    assert.deepEqual([book.getPage('q1').canUndo, book.getPage('q1').canRedo], [true, false]);
    assert.notEqual(book.getPage('q1'), afterFirst);

    book.undo('q1');
    const undone = book.getPage('q1');
    assert.deepEqual(undone.strokes, [a]);
    assert.deepEqual([undone.canUndo, undone.canRedo], [true, true]);
    assert.equal(book.getStatus(), 'saving');

    book.undo('q1');
    assert.deepEqual(book.getPage('q1').strokes, []);
    assert.deepEqual([book.getPage('q1').canUndo, book.getPage('q1').canRedo], [false, true]);
    book.undo('q1');
    assert.deepEqual(book.getPage('q1').strokes, []);

    book.redo('q1');
    assert.deepEqual(book.getPage('q1').strokes, [a]);
    book.redo('q1');
    assert.deepEqual(book.getPage('q1').strokes, [a, b]);
    book.redo('q1');
    assert.deepEqual(book.getPage('q1').strokes, [a, b]);

    book.undo('q1');
    book.commit('q1', [a, c]);
    const committed = book.getPage('q1');
    assert.deepEqual(committed.strokes, [a, c]);
    assert.deepEqual([committed.canUndo, committed.canRedo], [true, false]);

    await book.flush();
    assert.deepEqual(api.saves[0].document.strokes, [a, c]);
    assert.equal(book.getStatus(), 'saved');
  });

  it('flush sends pending pages immediately and cancels the debounce timer', async (t) => {
    t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: NOW });
    const api = fakeApi();
    const book = new HandwritingBook('attempt-1', api.api);
    await settle();
    book.commit('q1', [stroke('a')]);
    book.commit('q2', [stroke('b')]);
    await book.flush();
    assert.deepEqual(
      api.saves.map((call) => call.questionId),
      ['q1', 'q2'],
    );
    assert.equal(book.getStatus(), 'saved');

    t.mock.timers.tick(60_000);
    await settle();
    assert.equal(api.saves.length, 2, 'the debounced save was cleared by flush');
  });

  it('retries a failed load with backoff and recovers', async (t) => {
    t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: NOW });
    const api = fakeApi();
    let attempts = 0;
    api.onLoad(async () => {
      attempts += 1;
      if (attempts === 1) {
        throw new ApiError({ status: 503, code: 'server_error', message: 'down' });
      }
      return [{ questionId: 'q1', revision: 1, document: makeDoc('page-1', [stroke('s')]) }];
    });
    const book = new HandwritingBook('attempt-1', api.api);
    await settle();
    assert.equal(book.getStatus(), 'error');
    assert.equal(api.loads.length, 1);

    t.mock.timers.tick(1999);
    await settle();
    assert.equal(api.loads.length, 1);
    t.mock.timers.tick(1);
    await settle();
    assert.equal(api.loads.length, 2);
    assert.equal(book.getStatus(), 'saved');
    assert.equal(book.getPage('q1').strokes.length, 1);
  });

  it('retryNow retries a failed load without waiting for the backoff', async (t) => {
    t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: NOW });
    const api = fakeApi();
    let attempts = 0;
    api.onLoad(async () => {
      attempts += 1;
      if (attempts === 1) {
        throw new ApiError({ status: null, code: 'network_error', message: 'offline' });
      }
      return [];
    });
    const book = new HandwritingBook('attempt-1', api.api);
    await settle();
    assert.equal(book.getStatus(), 'error');
    assert.equal(api.loads.length, 1);
    book.retryNow();
    await settle();
    assert.equal(api.loads.length, 2);
    assert.equal(book.getStatus(), 'saved');
    // The previous backoff timer is gone: nothing extra fires later.
    t.mock.timers.tick(60_000);
    await settle();
    assert.equal(api.loads.length, 2);
  });

  it('backs off save retries 2s, 4s, 8s, 15s, 15s and retryNow retries immediately', async (t) => {
    t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: NOW });
    const api = fakeApi();
    let failing = true;
    api.onSave(async () => {
      if (failing) {
        throw new ApiError({ status: 500, code: 'server_error', message: 'down' });
      }
    });
    const book = new HandwritingBook('attempt-1', api.api);
    await settle();
    book.commit('q1', [stroke('a')]);
    t.mock.timers.tick(SAVE_DELAY_MS);
    await settle();
    assert.equal(api.saves.length, 1);
    assert.equal(book.getStatus(), 'error');
    assert.equal(book.getPage('q1').strokes.length, 1);

    let expected = 1;
    for (const delay of [2000, 4000, 8000, 15000, 15000]) {
      t.mock.timers.tick(delay - 1);
      await settle();
      assert.equal(api.saves.length, expected, `no retry before ${delay}ms`);
      t.mock.timers.tick(1);
      await settle();
      expected += 1;
      assert.equal(api.saves.length, expected, `retry after ${delay}ms`);
      assert.equal(book.getStatus(), 'error');
    }

    // Change while failing still records the page and status stays error.
    book.commit('q1', [stroke('a'), stroke('b')]);
    assert.equal(book.getStatus(), 'error');
    failing = false;
    book.retryNow();
    await settle();
    assert.equal(api.saves.length, expected + 1);
    assert.equal(book.getStatus(), 'saved');
    assert.equal(api.saves.at(-1)?.document.strokes.length, 2);
  });

  it('closes the book on a 409 conflict and stops saving', async (t) => {
    t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: NOW });
    const api = fakeApi();
    api.onSave(async () => {
      throw new ApiError({ status: 409, code: 'http_error', message: 'conflict' });
    });
    const backup = memoryBackup();
    const book = new HandwritingBook('attempt-1', api.api, backup.backup);
    await settle();
    book.commit('q1', [stroke('a')]);
    book.commit('q2', [stroke('b')]);
    await book.flush();

    assert.equal(api.saves.length, 1);
    assert.equal(book.getStatus(), 'closed');
    assert.deepEqual(
      backup.removes.map((entry) => [entry.questionId, entry.stamp]),
      [
        ['q1', undefined],
        ['q2', undefined],
      ],
    );
    assert.equal(backup.rows.size, 0);

    book.commit('q1', [stroke('c')]);
    assert.equal(book.getStatus(), 'closed');
    assert.equal(backup.writes.length, 0, 'no backups after closing');
    t.mock.timers.tick(60_000);
    await settle();
    assert.equal(api.saves.length, 1);
  });

  it('skips a refused page (4xx) and still saves the others', async (t) => {
    t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: NOW });
    const api = fakeApi();
    api.onSave(async (call) => {
      if (call.questionId === 'q1') {
        throw new ApiError({ status: 403, code: 'forbidden', message: 'no' });
      }
    });
    const book = new HandwritingBook('attempt-1', api.api);
    await settle();
    book.commit('q1', [stroke('a')]);
    book.commit('q2', [stroke('b')]);
    await book.flush();

    assert.deepEqual(
      api.saves.map((call) => call.questionId),
      ['q1', 'q2'],
    );
    assert.equal(book.getStatus(), 'error');

    t.mock.timers.tick(2000);
    await settle();
    assert.deepEqual(
      api.saves.map((call) => call.questionId),
      ['q1', 'q2', 'q1'],
    );
    assert.equal(book.getStatus(), 'error');

    t.mock.timers.tick(3999);
    await settle();
    assert.equal(api.saves.length, 3);
    t.mock.timers.tick(1);
    await settle();
    assert.equal(api.saves.length, 4);
    assert.equal(api.saves[3].questionId, 'q1');
  });

  for (const status of [400, 401, 404, 422, 429]) {
    const retryable = status === 401 || status === 429;
    it(`${retryable ? 'retries' : 'still skips'} after HTTP ${status} on the first page`, async (t) => {
      t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: NOW });
      const api = fakeApi();
      api.onSave(async (call) => {
        if (call.questionId === 'q1') {
          throw new ApiError({ status, code: 'http_error', message: `status ${status}` });
        }
      });
      const book = new HandwritingBook('attempt-1', api.api);
      await settle();
      book.commit('q1', [stroke('a')]);
      book.commit('q2', [stroke('b')]);
      await book.flush();

      assert.equal(book.getStatus(), 'error');
      // 401/429 stop the round (q2 waits for the retry); other 4xx skip q1.
      assert.deepEqual(
        api.saves.map((call) => call.questionId),
        retryable ? ['q1'] : ['q1', 'q2'],
      );

      t.mock.timers.tick(2000);
      await settle();
      assert.deepEqual(
        api.saves.map((call) => call.questionId),
        retryable ? ['q1', 'q1'] : ['q1', 'q2', 'q1'],
      );
    });
  }

  it('writes a backup 500ms after a change and removes it once saved', async (t) => {
    t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: NOW });
    const api = fakeApi();
    const backup = memoryBackup();
    const book = new HandwritingBook('attempt-1', api.api, backup.backup);
    await settle();
    assert.equal(backup.writes.length, 0);

    const a = stroke('a');
    book.commit('q1', [a]);
    t.mock.timers.tick(BACKUP_DELAY_MS - 1);
    await settle();
    assert.equal(backup.writes.length, 0);
    t.mock.timers.tick(1);
    await settle();
    assert.equal(backup.writes.length, 1);

    const written = backup.writes[0];
    assert.equal(written.questionId, 'q1');
    assert.equal(written.revision, 0);
    assert.deepEqual(written.ownRevisions, []);
    assert.equal(typeof written.stamp, 'string');
    const parsed = JSON.parse(written.document) as DrawingDocument;
    assert.equal(parsed.page_id, 'attempt-1/q1');
    assert.deepEqual(parsed.strokes, [a]);
    assert.equal(book.getStatus(), 'saving');
    assert.equal(api.saves.length, 0);
    assert.equal(backup.rows.size, 1);

    t.mock.timers.tick(1000);
    await settle();
    assert.equal(api.saves.length, 1);
    assert.equal(book.getStatus(), 'saved');
    assert.deepEqual(backup.removes, [{ questionId: 'q1', stamp: written.stamp }]);
    assert.equal(backup.rows.size, 0);
  });

  it('restores backups before loading and keeps them when the server echoes our own revision', async (t) => {
    t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: NOW });
    const api = fakeApi();
    const backup = memoryBackup();
    const old = stroke('old');
    const restored = stroke('restored');
    backup.rows.set('q1', {
      questionId: 'q1',
      revision: 77,
      ownRevisions: [55, 77],
      stamp: 'stamp-1',
      document: JSON.stringify(makeDoc('attempt-1/q1', [old, restored], 2700)),
    });
    api.onLoad(async () => [
      { questionId: 'q1', revision: 77, document: makeDoc('attempt-1/q1', [old]) },
    ]);
    const book = new HandwritingBook('attempt-1', api.api, backup.backup);
    await settle();

    const page = book.getPage('q1');
    assert.deepEqual(
      page.strokes.map((entry) => entry.id),
      ['old', 'restored'],
    );
    assert.equal(page.height, 2700);
    assert.equal(book.getStatus(), 'saving');
    assert.deepEqual(backup.removes, []);

    t.mock.timers.tick(SAVE_DELAY_MS);
    await settle();
    assert.equal(api.saves.length, 1);
    assert.equal(api.saves[0].revision, NOW + SAVE_DELAY_MS);
    assert.deepEqual(
      api.saves[0].document.strokes.map((entry) => entry.id),
      ['old', 'restored'],
    );
    assert.equal(book.getStatus(), 'saved');
    assert.equal(backup.rows.size, 0);
  });

  it('merges a newer server page with restored local strokes without duplicates', async (t) => {
    t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: NOW });
    const api = fakeApi();
    const backup = memoryBackup();
    const a = stroke('a');
    const b = stroke('b');
    const c = stroke('c');
    backup.rows.set('q1', {
      questionId: 'q1',
      revision: 10,
      ownRevisions: [10],
      stamp: 'stamp-10',
      document: JSON.stringify(makeDoc('attempt-1/q1', [a, b])),
    });
    api.onLoad(async () => [
      { questionId: 'q1', revision: 11, document: makeDoc('attempt-1/q1', [a, c]) },
    ]);
    const book = new HandwritingBook('attempt-1', api.api, backup.backup);
    await settle();

    assert.deepEqual(
      book.getPage('q1').strokes.map((entry) => entry.id),
      ['a', 'c', 'b'],
    );
    assert.equal(book.getStatus(), 'saving');
    t.mock.timers.tick(SAVE_DELAY_MS);
    await settle();
    assert.equal(api.saves.length, 1);
    assert.ok(api.saves[0].revision > 11);
    assert.deepEqual(
      api.saves[0].document.strokes.map((entry) => entry.id),
      ['a', 'c', 'b'],
    );
  });

  it('ignores an unreadable backup document', async (t) => {
    t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: NOW });
    const api = fakeApi();
    const backup = memoryBackup();
    backup.rows.set('q1', {
      questionId: 'q1',
      revision: 5,
      ownRevisions: [5],
      stamp: 'bad',
      document: '{"format_version":99}',
    });
    api.onLoad(async () => [
      { questionId: 'q1', revision: 5, document: makeDoc('attempt-1/q1', [stroke('s')]) },
    ]);
    const book = new HandwritingBook('attempt-1', api.api, backup.backup);
    await settle();
    assert.deepEqual(
      book.getPage('q1').strokes.map((entry) => entry.id),
      ['s'],
    );
    // The invalid backup was not restored, so the server copy is adopted and nothing is sent.
    assert.equal(book.getStatus(), 'saved');
    t.mock.timers.tick(SAVE_DELAY_MS);
    await settle();
    assert.equal(api.saves.length, 0);
  });

  it('loads from the server even if the backup read hangs', async (t) => {
    t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: NOW });
    const api = fakeApi();
    api.onLoad(async () => [
      { questionId: 'q1', revision: 1, document: makeDoc('page-1', [stroke('s')]) },
    ]);
    const hanging: UnsentPages = {
      read: () => new Promise(() => {}),
      write: () => {},
      remove: () => {},
    };
    const book = new HandwritingBook('attempt-1', api.api, hanging);
    await settle();
    assert.equal(api.loads.length, 0);
    assert.equal(book.getStatus(), 'loading');

    t.mock.timers.tick(BACKUP_READ_LIMIT_MS);
    await settle();
    assert.equal(api.loads.length, 1);
    assert.equal(book.getStatus(), 'saved');
    assert.equal(book.getPage('q1').strokes.length, 1);
  });

  it('re-sends a page that changed while its save was in flight', async (t) => {
    t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: NOW });
    const api = fakeApi();
    let release: () => void = () => {};
    api.onSave(
      () =>
        new Promise<void>((resolve) => {
          release = resolve;
        }),
    );
    const book = new HandwritingBook('attempt-1', api.api);
    await settle();

    const a = stroke('a');
    const b = stroke('b');
    book.commit('q1', [a]);
    const flushed = book.flush();
    assert.equal(api.saves.length, 1);
    assert.deepEqual(api.saves[0].document.strokes, [a]);

    book.commit('q1', [a, b]);
    release();
    await settle();
    assert.equal(api.saves.length, 2);
    assert.deepEqual(api.saves[1].document.strokes, [a, b]);
    assert.equal(book.getStatus(), 'saving');

    release();
    await flushed;
    await settle();
    assert.equal(book.getStatus(), 'saved');
    assert.equal(api.saves.length, 2);
  });

  it('saveBeforeSuspend backs up synchronously and flushes immediately', async (t) => {
    t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: NOW });
    const api = fakeApi();
    const backup = memoryBackup();
    const book = new HandwritingBook('attempt-1', api.api, backup.backup);
    await settle();
    book.commit('q1', [stroke('a')]);
    book.saveBeforeSuspend();
    assert.equal(backup.writes.length, 1);
    await settle();
    assert.equal(api.saves.length, 1);
    assert.equal(book.getStatus(), 'saved');
    assert.equal(backup.rows.size, 0);
  });

  it('dispose flushes pending work and stops notifying listeners', async (t) => {
    t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: NOW });
    const api = fakeApi();
    const book = new HandwritingBook('attempt-1', api.api);
    await settle();
    book.commit('q1', [stroke('a')]);
    const statuses: SaveStatus[] = [];
    book.subscribe(() => statuses.push(book.getStatus()));
    book.dispose();
    assert.equal(api.saves.length, 1);
    await settle();
    assert.deepEqual(statuses, []);
    t.mock.timers.tick(60_000);
    await settle();
    assert.equal(api.saves.length, 1);
  });
});
