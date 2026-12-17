import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { ApiError, createApiClient, type FetchImpl } from '../learning/api/client';
import {
  createExaminationApi,
  isExaminationRejectedError,
  isOfflineError,
} from './api';
import answerSavedFixture from './__fixtures__/answer-saved.json';
import attemptResultFixture from './__fixtures__/attempt-result.json';
import attemptResultExpiredFixture from './__fixtures__/attempt-result-expired.json';
import attemptStartFixture from './__fixtures__/attempt-start.json';
import examinationFixture from './__fixtures__/examination.json';
import examinationsFixture from './__fixtures__/examinations.json';
import expiredFixture from './__fixtures__/error-attempt-expired.json';

const BASE_URL = 'https://lms.example.test';

type Route = { body: unknown; status?: number };

type CapturedRequest = { url: string; method: string; body: unknown };

const createTestApi = (routes: Record<string, Route>) => {
  const requests: CapturedRequest[] = [];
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
  const api = createExaminationApi(createApiClient({ baseUrl: BASE_URL, fetchImpl }));
  return { api, requests };
};

describe('examination api', () => {
  it('fetches and maps the examination list', async () => {
    const { api } = createTestApi({
      [`${BASE_URL}/examinations`]: { body: examinationsFixture },
    });

    const examinations = await api.fetchExaminations('synthetic-token');

    assert.equal(examinations.length, 2);
    assert.deepEqual(examinations[0], {
      id: 'exam_synthetic_1',
      title: 'Synthetic Algebra Check',
      description: 'A synthetic examination used by tests. It is not real content.',
      questionCount: 3,
      durationMinutes: 60,
      availability: 'available',
    });
    assert.equal(examinations[1].durationMinutes, null);
    assert.equal(examinations[1].availability, 'upcoming');
  });

  it('maps the examination detail and every question kind', async () => {
    const { api } = createTestApi({
      [`${BASE_URL}/examinations/exam_synthetic_1`]: { body: examinationFixture },
    });

    const examination = await api.fetchExamination('synthetic-token', 'exam_synthetic_1');

    assert.equal(examination.questions.length, 3);
    assert.deepEqual(
      examination.questions.map((question) => question.type),
      ['single_choice', 'multiple_choice', 'short_answer'],
    );
    assert.deepEqual(examination.questions[0].choices, [
      { id: 'choice_a', label: '2x + 3' },
      { id: 'choice_b', label: '2x + 6' },
    ]);
    assert.equal(examination.questions[2].choices.length, 0);
    assert.equal(examination.instructions, 'Answer every question. The timer is controlled by the server.');
  });

  it('never enables offline answering without explicit LMS configuration', async () => {
    const { api } = createTestApi({
      [`${BASE_URL}/examinations/exam_synthetic_1`]: { body: examinationFixture },
    });
    assert.equal(
      (await api.fetchExamination('synthetic-token', 'exam_synthetic_1')).configuration
        .offlineAnswering,
      'forbidden',
    );

    const { api: allowedApi } = createTestApi({
      [`${BASE_URL}/examinations/exam_synthetic_1`]: {
        body: {
          examination: {
            ...examinationFixture.examination,
            configuration: { offline_answering: 'allowed' },
          },
        },
      },
    });
    assert.equal(
      (await allowedApi.fetchExamination('synthetic-token', 'exam_synthetic_1')).configuration
        .offlineAnswering,
      'allowed',
    );
  });

  it('starts an attempt and maps the server window and acknowledged answers', async () => {
    const { api, requests } = createTestApi({
      [`${BASE_URL}/examinations/exam_synthetic_1/attempts`]: { body: attemptStartFixture },
    });

    const started = await api.startExaminationAttempt('synthetic-token', 'exam_synthetic_1');

    assert.equal(started.attemptId, 'attempt_synthetic_1');
    assert.equal(started.examinationId, 'exam_synthetic_1');
    assert.equal(started.startedAt, '2026-01-01T12:00:00Z');
    assert.equal(started.expiresAt, '2026-01-01T13:00:00Z');
    assert.equal(started.serverTime, '2026-01-01T12:00:04Z');
    assert.equal(started.revision, 2);
    assert.deepEqual(started.answers, [
      {
        questionId: 'question_choice_1',
        answer: { kind: 'choice', choiceIds: ['choice_a'] },
        revision: 2,
        savedAt: '2026-01-01T12:00:03Z',
      },
    ]);
    assert.equal(requests[0].method, 'POST');
  });

  it('saves an answer with its operation id and revision', async () => {
    const { api, requests } = createTestApi({
      [`${BASE_URL}/attempts/attempt_synthetic_1/answers`]: { body: answerSavedFixture },
    });

    const ack = await api.saveExaminationAnswer('synthetic-token', {
      attemptId: 'attempt_synthetic_1',
      questionId: 'question_choice_1',
      answer: { kind: 'choice', choiceIds: ['choice_b'] },
      revision: 3,
      operationId: 'answer:attempt_synthetic_1:question_choice_1:op_synthetic_1',
    });

    assert.deepEqual(requests[0].body, {
      question_id: 'question_choice_1',
      answer: { kind: 'choice', choice_ids: ['choice_b'] },
      revision: 3,
      operation_id: 'answer:attempt_synthetic_1:question_choice_1:op_synthetic_1',
    });
    assert.equal(ack.operationId, 'answer:attempt_synthetic_1:question_choice_1:op_synthetic_1');
    assert.equal(ack.revision, 3);
    assert.deepEqual(ack.answer, { kind: 'choice', choiceIds: ['choice_b'] });
  });

  it('submits idempotently: the same submission id returns the same result', async () => {
    const { api, requests } = createTestApi({
      [`${BASE_URL}/attempts/attempt_synthetic_1/submit`]: { body: attemptResultFixture },
    });
    const input = {
      attemptId: 'attempt_synthetic_1',
      submissionId: 'submit:attempt_synthetic_1:sub_synthetic_1',
    };

    const first = await api.submitExaminationAttempt('synthetic-token', input);
    const repeated = await api.submitExaminationAttempt('synthetic-token', input);

    assert.deepEqual(repeated, first);
    assert.equal(first.status, 'submitted');
    assert.equal(first.score, 8);
    assert.equal(first.passed, true);
    assert.deepEqual(requests[0].body, { submission_id: input.submissionId });
    assert.deepEqual(requests[1].body, requests[0].body);
  });

  it('fetches an authoritative result and shows an expired one honestly', async () => {
    const { api } = createTestApi({
      [`${BASE_URL}/attempts/attempt_synthetic_2/result`]: {
        body: attemptResultExpiredFixture,
      },
    });

    const result = await api.fetchAttemptResult('synthetic-token', 'attempt_synthetic_2');

    assert.equal(result.status, 'expired');
    assert.equal(result.score, null);
    assert.equal(result.passed, null);
    assert.equal(result.message, 'The attempt expired before it was submitted.');
    assert.equal(result.submissionId, 'submit:attempt_synthetic_2:sub_synthetic_2');
  });

  it('surfaces a rejected attempt with the server message', async () => {
    const { api } = createTestApi({
      [`${BASE_URL}/attempts/attempt_synthetic_1/answers`]: { body: expiredFixture, status: 409 },
    });

    await assert.rejects(
      () =>
        api.saveExaminationAnswer('synthetic-token', {
          attemptId: 'attempt_synthetic_1',
          questionId: 'question_choice_1',
          answer: { kind: 'text', text: 'late' },
          revision: 9,
          operationId: 'answer:late',
        }),
      (error: unknown) => {
        assert.ok(error instanceof ApiError);
        assert.equal(error.status, 409);
        assert.match(error.message, /expired/);
        assert.equal(isExaminationRejectedError(error), true);
        assert.equal(isOfflineError(error), false);
        return true;
      },
    );
  });

  it('rejects a payload that does not match the schema', async () => {
    const { api } = createTestApi({
      [`${BASE_URL}/examinations`]: { body: { examinations: [{ id: 'missing-the-rest' }] } },
    });

    await assert.rejects(api.fetchExaminations('synthetic-token'), (error: unknown) => {
      assert.ok(error instanceof ApiError);
      assert.equal(error.code, 'invalid_response');
      return true;
    });
  });

  it('classifies a network failure as retryable, not as a rejection', async () => {
    const fetchImpl: FetchImpl = async () => {
      throw new Error('offline');
    };
    const api = createExaminationApi(createApiClient({ baseUrl: BASE_URL, fetchImpl }));

    await assert.rejects(api.fetchExaminations('synthetic-token'), (error: unknown) => {
      assert.equal(isOfflineError(error), true);
      assert.equal(isExaminationRejectedError(error), false);
      return true;
    });
  });
});
