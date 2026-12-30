import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  DEFAULT_SLOTS,
  INK_PALETTE,
  INK_SLOTS_KEY,
  loadInkSlots,
  parseInkSlots,
  saveInkSlots,
  type InkSlotsStorage,
} from '../ink-colors';

function memoryStorage(initial?: string): InkSlotsStorage & { data: Map<string, string> } {
  const data = new Map<string, string>();
  if (initial !== undefined) data.set(INK_SLOTS_KEY, initial);
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value);
    },
  };
}

describe('ink colours', () => {
  it('ships the web palette and four default slots', () => {
    assert.equal(INK_PALETTE.length, 12);
    assert.equal(INK_PALETTE[0], '#111827');
    assert.equal(INK_PALETTE[3], '#D20000');
    assert.equal(INK_PALETTE[11], '#7C3AED');
    assert.deepEqual([...DEFAULT_SLOTS], ['#111827', '#D20000', '#0041DE', '#7EC636']);
  });

  it('falls back to defaults for missing, corrupt or wrong-length data', () => {
    assert.deepEqual(parseInkSlots(null), [...DEFAULT_SLOTS]);
    assert.deepEqual(parseInkSlots('not json'), [...DEFAULT_SLOTS]);
    assert.deepEqual(parseInkSlots('["#111827"]'), [...DEFAULT_SLOTS]);
    assert.deepEqual(parseInkSlots('{"a":1}'), [...DEFAULT_SLOTS]);
  });

  it('keeps valid palette colours and replaces unknown ones slot by slot', () => {
    assert.deepEqual(
      parseInkSlots(JSON.stringify(['#EAB308', '#123456', '#0041DE', '#7C3AED'])),
      ['#EAB308', '#D20000', '#0041DE', '#7C3AED'],
    );
  });

  it('saves and loads slots through an injected sync storage', async () => {
    const storage = memoryStorage();
    const slots = ['#EAB308', '#0EA5E9', '#7C3AED', '#D20000'];
    saveInkSlots(slots, storage);
    assert.equal(storage.data.get(INK_SLOTS_KEY), JSON.stringify(slots));
    assert.deepEqual(await loadInkSlots(storage), slots);
  });

  it('handles an async storage and storage errors safely', async () => {
    const data = new Map<string, string>();
    const asyncStorage: InkSlotsStorage = {
      getItem: async (key) => data.get(key) ?? null,
      setItem: async (key, value) => {
        data.set(key, value);
      },
    };
    saveInkSlots(['#111827', '#6B7280', '#92400E', '#D20000'], asyncStorage);
    await new Promise((resolve) => setImmediate(resolve));
    assert.deepEqual(await loadInkSlots(asyncStorage), [
      '#111827',
      '#6B7280',
      '#92400E',
      '#D20000',
    ]);

    const broken: InkSlotsStorage = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('blocked');
      },
    };
    assert.doesNotThrow(() => saveInkSlots(['#111827', '#111827', '#111827', '#111827'], broken));
    assert.deepEqual(await loadInkSlots(broken), [...DEFAULT_SLOTS]);
  });
});
