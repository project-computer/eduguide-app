import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  createUnsentPages,
  parseUnsentRows,
  removeUnsentRow,
  rowsToPages,
  UNSENT_FORGET_AFTER_MS,
  unsentKey,
  unsentPageKey,
  upsertUnsentRow,
  type UnsentPage,
  type UnsentPageRow,
  type UnsentPagesStorage,
} from '../unsent-pages';

const page = (questionId: string, stamp: string, overrides: Partial<UnsentPage> = {}): UnsentPage => ({
  questionId,
  revision: 100,
  ownRevisions: [100],
  stamp,
  document: '{"format_version":1}',
  ...overrides,
});

const row = (questionId: string, storedAt: number, stamp = `s-${questionId}`): UnsentPageRow => ({
  ...page(questionId, stamp),
  storedAt,
});

function memoryStorage(): UnsentPagesStorage & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: async (key) => data.get(key) ?? null,
    setItem: async (key, value) => {
      data.set(key, value);
    },
    removeItem: async (key) => {
      data.delete(key);
    },
    getAllKeys: async () => [...data.keys()],
  };
}

describe('unsent page row helpers', () => {
  it('parses valid rows and drops expired, malformed or unreadable entries', () => {
    const now = 10 * UNSENT_FORGET_AFTER_MS;
    const raw = JSON.stringify([
      row('q-fresh', now - 1000),
      row('q-boundary', now - UNSENT_FORGET_AFTER_MS),
      row('q-old', now - UNSENT_FORGET_AFTER_MS - 1),
      { ...row('q-bad-revision', now), revision: 'x' },
      { ...row('q-bad-revisions', now), ownRevisions: [1, '2'] },
      { ...row('q-bad-stamp', now), stamp: 7 },
      { ...row('q-bad-doc', now), document: null },
      { ...row('q-bad-stored', now), storedAt: 'yesterday' },
      'nope',
      null,
    ]);
    const rows = parseUnsentRows(raw, now);
    assert.deepEqual(
      rows.map((entry) => entry.questionId),
      ['q-fresh', 'q-boundary'],
    );
    assert.deepEqual(
      rows.map((entry) => typeof entry.storedAt),
      ['number', 'number'],
    );
    assert.deepEqual(parseUnsentRows('{', now), []);
    assert.deepEqual(parseUnsentRows(null, now), []);
    assert.deepEqual(parseUnsentRows('{"a":1}', now), []);
  });

  it('upsert replaces a question row and stamps it with now', () => {
    const rows = [row('q1', 1), row('q2', 2)];
    const next = upsertUnsentRow(rows, page('q1', 'new', { revision: 5 }), 99);
    assert.deepEqual(
      next.map((entry) => [entry.questionId, entry.stamp, entry.storedAt, entry.revision]),
      [
        ['q1', 'new', 99, 5],
        ['q2', 's-q2', 2, 100],
      ],
    );
    assert.equal(rows.length, 2, 'input is not mutated');
  });

  it('remove honours the optional stamp', () => {
    const rows = [row('q1', 1, 'a'), row('q2', 2, 'b')];
    assert.deepEqual(
      removeUnsentRow(rows, 'q1', 'other').map((entry) => entry.questionId),
      ['q1', 'q2'],
    );
    assert.deepEqual(
      removeUnsentRow(rows, 'q1', 'a').map((entry) => entry.questionId),
      ['q2'],
    );
    assert.deepEqual(
      removeUnsentRow(rows, 'q2').map((entry) => entry.questionId),
      ['q1'],
    );
  });

  it('rowsToPages strips storedAt and copies ownRevisions', () => {
    const source = row('q1', 5);
    const pages = rowsToPages([source]);
    assert.deepEqual(pages, [
      {
        questionId: 'q1',
        revision: 100,
        ownRevisions: [100],
        stamp: 's-q1',
        document: '{"format_version":1}',
      },
    ]);
    assert.notEqual(pages[0].ownRevisions, source.ownRevisions);
  });
});

describe('createUnsentPages', () => {
  it('stores one key per page and round-trips write, read and remove', async () => {
    const storage = memoryStorage();
    let clock = 5000;
    const store = createUnsentPages(storage, 'attempt:a1', () => clock);

    await store.read();
    assert.equal(storage.data.size, 0);

    store.write(page('q1', 's1', { ownRevisions: [1, 2] }));
    clock = 6000;
    store.write(page('q2', 's2'));
    // A second write for q1 replaces the page key rather than appending.
    clock = 7000;
    store.write(page('q1', 's3', { revision: 200 }));

    const pages = await store.read();
    assert.deepEqual(
      pages.map((entry) => [entry.questionId, entry.stamp, entry.revision]),
      [
        ['q1', 's3', 200],
        ['q2', 's2', 100],
      ],
    );
    assert.deepEqual(
      [...storage.data.keys()].sort(),
      [unsentPageKey('attempt:a1', 'q1'), unsentPageKey('attempt:a1', 'q2')].sort(),
    );
    const stored = JSON.parse(
      storage.data.get(unsentPageKey('attempt:a1', 'q1')) ?? '{}',
    ) as UnsentPageRow;
    assert.equal(stored.storedAt, 7000);

    // A stale stamp does not remove a newer backup.
    store.remove('q1', 's1');
    assert.equal((await store.read()).length, 2);

    // The matching stamp removes it.
    store.remove('q1', 's3');
    assert.deepEqual(
      (await store.read()).map((entry) => entry.questionId),
      ['q2'],
    );

    // Without a stamp the row goes regardless of what is stored.
    store.remove('q2');
    assert.deepEqual(await store.read(), []);
  });

  it('keeps different scopes independent', async () => {
    const storage = memoryStorage();
    const a = createUnsentPages(storage, 'attempt:a');
    const b = createUnsentPages(storage, 'attempt:b');
    a.write(page('q1', 'sa'));
    b.write(page('q2', 'sb'));
    assert.deepEqual((await a.read()).map((entry) => entry.questionId), ['q1']);
    assert.deepEqual((await b.read()).map((entry) => entry.questionId), ['q2']);
    assert.equal(storage.data.size, 2);
  });

  it('forgets rows older than seven days on read and write', async () => {
    const storage = memoryStorage();
    let clock = 1_000_000;
    const store = createUnsentPages(storage, 'attempt:a', () => clock);
    store.write(page('old', 's-old'));
    await store.read();

    clock += UNSENT_FORGET_AFTER_MS + 1;
    store.write(page('new', 's-new'));
    assert.deepEqual(
      (await store.read()).map((entry) => entry.questionId),
      ['new'],
    );
    const keys = [...storage.data.keys()];
    assert.deepEqual(keys, [unsentPageKey('attempt:a', 'new')]);
  });

  it('migrates the legacy per-attempt array blob to per-page keys', async () => {
    const storage = memoryStorage();
    const now = 10_000;
    storage.data.set(
      unsentKey('attempt:legacy'),
      JSON.stringify([row('q1', now - 1000, 'old-stamp')]),
    );
    const store = createUnsentPages(storage, 'attempt:legacy', () => now);
    const pages = await store.read();
    assert.deepEqual(pages.map((entry) => [entry.questionId, entry.stamp]), [['q1', 'old-stamp']]);
    assert.equal(storage.data.has(unsentKey('attempt:legacy')), false);
    assert.equal(storage.data.has(unsentPageKey('attempt:legacy', 'q1')), true);
  });

  it('returns an empty list and swallows write failures when storage is broken', async () => {
    const broken: UnsentPagesStorage = {
      getItem: async () => {
        throw new Error('no storage');
      },
      setItem: async () => {
        throw new Error('no storage');
      },
      removeItem: async () => {
        throw new Error('no storage');
      },
      getAllKeys: async () => {
        throw new Error('no storage');
      },
    };
    const store = createUnsentPages(broken, 'attempt:a');
    store.write(page('q1', 's1'));
    store.remove('q1');
    assert.deepEqual(await store.read(), []);
  });
});
