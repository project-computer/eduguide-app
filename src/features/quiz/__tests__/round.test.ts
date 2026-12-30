import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';

import { ApiError } from '@/features/learning/api/client';

import type { SubmitQuizSessionResponse } from '../types';
import {
  getRoundOutcome,
  resetRoundOutcomes,
  RETRY_DELAYS_MS,
  sendRound,
  subscribeRoundOutcomes,
} from '../round/send-round';
import {
  finishedRounds,
  FORGET_AFTER_MS,
  forgetRound,
  readRound,
  setRoundStoreForTests,
  writeRound,
  type Round,
  type RoundStore,
} from '../round/stored-rounds';

const memoryStore = (): RoundStore & { data: Map<string, string> } => {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value);
    },
    removeItem: (key) => {
      data.delete(key);
    },
    keys: () => [...data.keys()],
  };
};

const NOW = Date.parse('2026-12-24T10:00:00Z');

const round = (over: Partial<Round> = {}): Round => ({
  sessionId: 's1',
  quizId: 'q1',
  answers: [{ questionId: 'a', studentAnswer: 'true' }],
  timeSpentSeconds: 5,
  finished: false,
  ...over,
});

test('stored rounds are per student and forgotten after 7 days', () => {
  const store = memoryStore();
  setRoundStoreForTests(store);

  writeRound('student-a', round(), NOW);
  writeRound('student-b', round({ sessionId: 's2', quizId: 'q2' }), NOW);

  assert.equal(readRound('student-a', 'q1', NOW + 1000)?.sessionId, 's1');
  assert.equal(readRound('student-b', 'q1', NOW + 1000), null);
  assert.equal(readRound('student-a', 'q1', NOW + FORGET_AFTER_MS + 1), null);

  setRoundStoreForTests(null);
});

test('writeRound drops expired rounds and forgetRound only removes matching sessions', () => {
  const store = memoryStore();
  setRoundStoreForTests(store);

  writeRound('student-a', round({ quizId: 'old' }), NOW - FORGET_AFTER_MS - 1);
  writeRound('student-a', round({ quizId: 'q1', sessionId: 'new' }), NOW);
  assert.equal(store.data.size, 1);

  forgetRound('student-a', { quizId: 'q1', sessionId: 'different' });
  assert.notEqual(readRound('student-a', 'q1', NOW), null);
  forgetRound('student-a', { quizId: 'q1', sessionId: 'new' });
  assert.equal(readRound('student-a', 'q1', NOW), null);

  setRoundStoreForTests(null);
});

test('finishedRounds returns only finished rounds for the given student', () => {
  const store = memoryStore();
  setRoundStoreForTests(store);

  writeRound('student-a', round({ quizId: 'q1', finished: true }), NOW);
  writeRound('student-a', round({ quizId: 'q2', sessionId: 's2', finished: false }), NOW);
  writeRound('student-b', round({ quizId: 'q3', sessionId: 's3', finished: true }), NOW);

  assert.deepEqual(
    finishedRounds('student-a', NOW).map((r) => r.quizId),
    ['q1'],
  );

  setRoundStoreForTests(null);
});

const submitResponse = (passed: boolean): SubmitQuizSessionResponse => ({
  quizId: 'q1',
  totalAttempts: 1,
  correctAttempts: passed ? 1 : 0,
  scorePercentage: passed ? 100 : 0,
  performanceLevel: 'GOOD',
  passed,
});

beforeEach(() => {
  resetRoundOutcomes();
  setRoundStoreForTests(null);
});

test('sendRound retries failed submissions and reports saved with the result', async () => {
  let attempts = 0;
  const sleepCalls: number[] = [];
  const saved: string[] = [];
  let signedIn = true;
  const notifications: string[] = [];
  const unsubscribe = subscribeRoundOutcomes(() => {
    notifications.push(getRoundOutcome('s1')?.status ?? 'none');
  });

  const result = await sendRound('student-a', round(), {
    submit: async () => {
      attempts += 1;
      if (attempts < 3) throw new Error('offline');
      return submitResponse(true);
    },
    isSignedIn: () => signedIn,
    onSaved: (r) => saved.push(r.sessionId),
    sleep: async (ms) => {
      sleepCalls.push(ms);
    },
  });

  unsubscribe();
  assert.equal(result, true);
  assert.equal(attempts, 3);
  assert.deepEqual(sleepCalls, [RETRY_DELAYS_MS[0], RETRY_DELAYS_MS[1]]);
  assert.deepEqual(saved, ['s1']);
  assert.deepEqual(notifications, ['saving', 'retrying', 'retrying', 'saved']);
  assert.deepEqual(getRoundOutcome('s1'), { status: 'saved', result: submitResponse(true) });
});

test('sendRound stops retrying on refusals and keeps the outcome refused', async () => {
  let attempts = 0;
  const result = await sendRound('student-a', round(), {
    submit: async () => {
      attempts += 1;
      throw new ApiError({ status: 403, code: 'forbidden', message: 'no' });
    },
    isSignedIn: () => true,
    sleep: async () => {},
  });
  assert.equal(result, false);
  assert.equal(attempts, 1);
  assert.deepEqual(getRoundOutcome('s1'), { status: 'refused', result: null });
});

test('sendRound stops when the student signs out and dedupes in-flight sends', async () => {
  resetRoundOutcomes();
  let release: () => void = () => {};
  let calls = 0;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const deps = {
    submit: async () => {
      calls += 1;
      await gate;
      return submitResponse(true);
    },
    isSignedIn: () => true,
    sleep: async () => {},
  };

  const first = sendRound('student-a', round(), deps);
  const second = sendRound('student-a', round(), deps);
  assert.equal(first, second);
  release();
  assert.equal(await first, true);
  assert.equal(calls, 1);

  resetRoundOutcomes();
  let signedIn = false;
  const stopped = await sendRound('student-a', round({ sessionId: 's2' }), {
    submit: async () => {
      throw new Error('should not be called');
    },
    isSignedIn: () => signedIn,
    sleep: async () => {},
  });
  assert.equal(stopped, false);
  signedIn = true;
});
