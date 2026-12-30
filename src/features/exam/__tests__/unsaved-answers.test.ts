import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { ExamAnswerInput } from '@/features/exam/types';
import {
  createUnsavedAnswersSource,
  createUnsavedAnswersWriter,
  FORGET_AFTER_MS,
  readUnsavedAnswers,
  UNSAVED_PREFIX,
  writeUnsavedAnswers,
  type KeyValueStorage,
} from '@/features/exam/unsaved-answers';

const memoryStorage = (initial: Record<string, string> = {}) => {
  const data = new Map<string, string>(Object.entries(initial));
  const storage: KeyValueStorage = {
    getItem: async (key) => data.get(key) ?? null,
    setItem: async (key, value) => {
      data.set(key, value);
    },
    removeItem: async (key) => {
      data.delete(key);
    },
    getAllKeys: async () => [...data.keys()],
  };
  return { data, storage };
};

const answer = (questionId: string, studentAnswer: string): ExamAnswerInput => ({
  questionId,
  studentAnswer,
  timeSpentSeconds: 3,
});

test('writes and reads unsaved answers per student and attempt', async () => {
  const { storage } = memoryStorage();
  const load = async () => storage;
  const now = 1_700_000_000_000;

  await writeUnsavedAnswers('stu-1', 'att-1', [answer('q1', '2')], load, now);
  await writeUnsavedAnswers('stu-1', 'att-2', [answer('q2', '4')], load, now);
  await writeUnsavedAnswers('stu-2', 'att-1', [answer('q1', '3')], load, now);

  const forStu1 = await readUnsavedAnswers('stu-1', load, now);
  assert.deepEqual([...forStu1.keys()].sort(), ['att-1', 'att-2']);
  assert.deepEqual(forStu1.get('att-1'), [answer('q1', '2')]);
  assert.deepEqual(forStu1.get('att-2'), [answer('q2', '4')]);

  const forStu2 = await readUnsavedAnswers('stu-2', load, now);
  assert.deepEqual(forStu2.get('att-1'), [answer('q1', '3')]);

  // Signed-out students neither read nor write anything.
  assert.equal((await readUnsavedAnswers(null, load, now)).size, 0);
  await writeUnsavedAnswers(null, 'att-1', [answer('q1', '9')], load, now);
  assert.equal((await readUnsavedAnswers('stu-1', load, now)).get('att-1')?.[0].studentAnswer, '2');
});

test('an empty answer list removes the stored entry', async () => {
  const { storage, data } = memoryStorage();
  const load = async () => storage;
  await writeUnsavedAnswers('stu-1', 'att-1', [answer('q1', '2')], load, 1000);
  assert.equal(data.size, 1);
  await writeUnsavedAnswers('stu-1', 'att-1', [], load, 2000);
  assert.equal((await readUnsavedAnswers('stu-1', load, 2000)).has('att-1'), false);
  assert.equal(data.size, 0);
});

test('entries older than seven days are ignored on read and forgotten on write', async () => {
  const { storage, data } = memoryStorage();
  const load = async () => storage;
  const now = 10 * FORGET_AFTER_MS;
  await writeUnsavedAnswers('stu-1', 'old', [answer('q1', '1')], load, 0);
  await writeUnsavedAnswers('stu-1', 'fresh', [answer('q2', '2')], load, now - 1000);

  const read = await readUnsavedAnswers('stu-1', load, now);
  assert.equal(read.has('old'), false);
  assert.equal(read.has('fresh'), true);

  // Writing something new purges the stale entry from storage.
  await writeUnsavedAnswers('stu-1', 'new', [answer('q3', '3')], load, now);
  const keys = [...data.keys()];
  assert.equal(keys.includes(`${UNSAVED_PREFIX}stu-1:old`), false);
  assert.equal(keys.includes(`${UNSAVED_PREFIX}stu-1:fresh`), true);
  assert.equal(keys.includes(`${UNSAVED_PREFIX}stu-1:new`), true);
});

test('corrupt entries are skipped and storage failures never throw', async () => {
  const { storage } = memoryStorage({
    [`${UNSAVED_PREFIX}stu-1:bad`]: '{not json',
    [`${UNSAVED_PREFIX}stu-1:wrong`]: JSON.stringify({ storedAt: 5, answers: 'nope' }),
  });
  const read = await readUnsavedAnswers('stu-1', async () => storage, 100);
  assert.equal(read.size, 0);

  const broken: KeyValueStorage = {
    getItem: async () => {
      throw new Error('disk full');
    },
    setItem: async () => {
      throw new Error('disk full');
    },
    removeItem: async () => {
      throw new Error('disk full');
    },
    getAllKeys: async () => {
      throw new Error('disk full');
    },
  };
  assert.equal((await readUnsavedAnswers('stu-1', async () => broken, 100)).size, 0);
  await writeUnsavedAnswers('stu-1', 'att-1', [answer('q1', '1')], async () => broken, 100);
});

test('malformed answer items inside a valid entry are dropped defensively', async () => {
  const { storage } = memoryStorage({
    [`${UNSAVED_PREFIX}stu-1:att-1`]: JSON.stringify({
      storedAt: 100,
      answers: [
        { questionId: 'q1', studentAnswer: '2' },
        { questionId: 5, studentAnswer: 'x' },
        null,
        { questionId: 'q2', studentAnswer: '3', timeSpentSeconds: 9 },
      ],
    }),
  });
  const read = await readUnsavedAnswers('stu-1', async () => storage, 100);
  assert.deepEqual(read.get('att-1'), [
    { questionId: 'q1', studentAnswer: '2', timeSpentSeconds: 0 },
    { questionId: 'q2', studentAnswer: '3', timeSpentSeconds: 9 },
  ]);
});

test('the writer serializes queued writes so the newest snapshot wins', async () => {
  const data = new Map<string, string>();
  let releaseSlowWrite: () => void = () => undefined;
  const slowSet = new Promise<void>((resolve) => {
    releaseSlowWrite = () => resolve();
  });
  let first = true;
  const storage: KeyValueStorage = {
    getItem: async (key) => data.get(key) ?? null,
    setItem: async (key, value) => {
      if (first) {
        first = false;
        await slowSet;
      }
      data.set(key, value);
    },
    removeItem: async (key) => {
      data.delete(key);
    },
    getAllKeys: async () => [...data.keys()],
  };

  const writer = createUnsavedAnswersWriter('stu-1', async () => storage, () => 1000);
  writer.write('att-1', [answer('q1', 'old')]);
  writer.write('att-1', [answer('q1', 'new')]);
  // The first write is still blocked; the second must not overtake it.
  releaseSlowWrite();
  await writer.flush();
  const entry = JSON.parse(data.get(`${UNSAVED_PREFIX}stu-1:att-1`) ?? 'null') as {
    answers: ExamAnswerInput[];
  };
  assert.equal(entry.answers[0].studentAnswer, 'new');
});

test('unsaved answers source returns the device copy for one attempt only', async () => {
  const { storage } = memoryStorage();
  const load = async () => storage;
  await writeUnsavedAnswers('stu-1', 'att-1', [answer('q1', '2')], load, Date.now() - 1000);
  const source = createUnsavedAnswersSource('stu-1', load);
  assert.deepEqual(await source.read('att-1'), [answer('q1', '2')]);
  assert.equal(await source.read('att-other'), undefined);
  assert.equal(await createUnsavedAnswersSource(null, load).read('att-1'), undefined);
});
