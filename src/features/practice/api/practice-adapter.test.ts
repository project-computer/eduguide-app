import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  ApiError,
  createApiClient,
  isUnauthorizedError,
  type FetchImpl,
} from '@/features/learning/api/client';

import practiceAnswerFixture from './__fixtures__/practice-answer.json';
import practiceAttemptFixture from './__fixtures__/practice-attempt.json';
import practiceResultFixture from './__fixtures__/practice-result.json';
import practiceSetFixture from './__fixtures__/practice-set.json';
import practiceSetsFixture from './__fixtures__/practice-sets.json';
import { createPracticeAdapter } from './practice-adapter';

const BASE_URL = 'https://lms.example.test';

type Route = { body: unknown; status?: number };

type RecordedRequest = { url: string; method: string; body: unknown };

const createTestAdapter = (routes: Record<string, Route>) => {
  const requests: RecordedRequest[] = [];
  const fetchImpl: FetchImpl = async (input, init) => {
    const url = String(input);
    requests.push({
      url,
      method: init?.method ?? 'GET',
      body: init?.body === undefined ? null : (JSON.parse(String(init.body)) as unknown),
    });
    const route = routes[url];
    if (route === undefined) throw new Error(`Unexpected request: ${url}`);
    return new Response(JSON.stringify(route.body), {
      status: route.status ?? 200,
      headers: { 'Content-Type': 'application/json' },
    });
  };
  const adapter = createPracticeAdapter(createApiClient({ baseUrl: BASE_URL, fetchImpl }));
  return { adapter, requests };
};

test('fetchPracticeSets maps every summary', async () => {
  const { adapter } = createTestAdapter({
    [`${BASE_URL}/practice-sets`]: { body: practiceSetsFixture },
  });

  const sets = await adapter.fetchPracticeSets('synthetic-token');

  assert.equal(sets.length, 2);
  assert.equal(sets[0].id, 'practice_set_algebra');
  assert.equal(sets[0].questionCount, 3);
  assert.equal(sets[1].description, null);
});

test('fetchPracticeSet maps multiple choice and short answer questions', async () => {
  const { adapter } = createTestAdapter({
    [`${BASE_URL}/practice-sets/practice_set_algebra`]: { body: practiceSetFixture },
  });

  const set = await adapter.fetchPracticeSet('synthetic-token', 'practice_set_algebra');

  assert.equal(set.title, 'Algebra warm-up');
  assert.deepEqual(
    set.questions.map((question) => question.kind),
    ['multiple_choice', 'short_answer', 'multiple_choice'],
  );
  const shortAnswer = set.questions[1];
  assert.equal(shortAnswer.kind === 'short_answer' ? shortAnswer.maxLength : null, 40);
  const multipleChoice = set.questions[0];
  assert.equal(
    multipleChoice.kind === 'multiple_choice' ? multipleChoice.choices.length : 0,
    3,
  );
});

test('startPracticeAttempt maps the attempt envelope', async () => {
  const { adapter, requests } = createTestAdapter({
    [`${BASE_URL}/practice-sets/practice_set_algebra/attempts`]: {
      body: practiceAttemptFixture,
    },
  });

  const attempt = await adapter.startPracticeAttempt('synthetic-token', 'practice_set_algebra');

  assert.equal(attempt.id, 'attempt_synthetic_1');
  assert.equal(attempt.practiceSetId, 'practice_set_algebra');
  assert.equal(attempt.status, 'in-progress');
  assert.equal(requests[0].method, 'POST');
});

test('savePracticeAnswer sends a choice and maps the acknowledgement', async () => {
  const { adapter, requests } = createTestAdapter({
    [`${BASE_URL}/practice-attempts/attempt_synthetic_1/answers/question_prime`]: {
      body: practiceAnswerFixture,
    },
  });

  const ack = await adapter.savePracticeAnswer('synthetic-token', {
    attemptId: 'attempt_synthetic_1',
    questionId: 'question_prime',
    value: { kind: 'choice', choiceId: 'choice_5' },
  });

  assert.deepEqual(ack, {
    questionId: 'question_prime',
    savedAt: '2026-12-17T10:00:05.000Z',
  });
  assert.deepEqual(requests[0].body, {
    response: { kind: 'choice', choice_id: 'choice_5' },
  });
});

test('savePracticeAnswer sends short answer text', async () => {
  const { adapter, requests } = createTestAdapter({
    [`${BASE_URL}/practice-attempts/attempt_synthetic_1/answers/question_sum`]: {
      body: { answer: { question_id: 'question_sum', saved_at: '2026-12-17T10:00:06.000Z' } },
    },
  });

  await adapter.savePracticeAnswer('synthetic-token', {
    attemptId: 'attempt_synthetic_1',
    questionId: 'question_sum',
    value: { kind: 'text', text: '4' },
  });

  assert.deepEqual(requests[0].body, { response: { kind: 'text', text: '4' } });
});

test('completePracticeAttempt maps the LMS result', async () => {
  const { adapter } = createTestAdapter({
    [`${BASE_URL}/practice-attempts/attempt_synthetic_1/complete`]: {
      body: practiceResultFixture,
    },
  });

  const result = await adapter.completePracticeAttempt('synthetic-token', 'attempt_synthetic_1');

  assert.deepEqual(result, {
    attemptId: 'attempt_synthetic_1',
    score: 2,
    maxScore: 3,
    correctCount: 2,
    questionCount: 3,
    completedAt: '2026-12-17T10:05:00.000Z',
  });
});

test('a 401 from the LMS surfaces as an unauthorized ApiError', async () => {
  const { adapter } = createTestAdapter({
    [`${BASE_URL}/practice-sets`]: {
      body: { error: { code: 'unauthorized', message: 'Sign in again.' } },
      status: 401,
    },
  });

  await assert.rejects(adapter.fetchPracticeSets('expired-token'), (error: unknown) => {
    assert.ok(error instanceof ApiError);
    assert.equal(error.status, 401);
    assert.equal(error.code, 'unauthorized');
    assert.equal(isUnauthorizedError(error), true);
    return true;
  });
});

test('a 500 from the LMS surfaces as a server error', async () => {
  const { adapter } = createTestAdapter({
    [`${BASE_URL}/practice-sets/practice_set_algebra/attempts`]: {
      body: { error: { code: 'server_error', message: 'The LMS could not start the attempt.' } },
      status: 500,
    },
  });

  await assert.rejects(
    adapter.startPracticeAttempt('synthetic-token', 'practice_set_algebra'),
    (error: unknown) => {
      assert.ok(error instanceof ApiError);
      assert.equal(error.code, 'server_error');
      return true;
    },
  );
});

test('a payload that does not match the schema surfaces as invalid_response', async () => {
  const { adapter } = createTestAdapter({
    [`${BASE_URL}/practice-sets`]: {
      body: { practice_sets: [{ id: 'missing the rest' }] },
    },
  });

  await assert.rejects(adapter.fetchPracticeSets('synthetic-token'), (error: unknown) => {
    assert.ok(error instanceof ApiError);
    assert.equal(error.code, 'invalid_response');
    return true;
  });
});
