import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  createAnswerOperation,
  createSubmissionOperation,
  ensureSubmissionOperation,
  isResultFinal,
  isResultPending,
  mergeAnswerAck,
  reconcileAttemptResult,
  type AnswerOperation,
  type SubmissionOperation,
} from './operations';
import type { AcknowledgedAnswer, AnswerAck, AttemptResult } from './types';

const deps = (() => {
  let counter = 0;
  return {
    generateId: () => `id_${(counter += 1)}`,
    now: () => Date.UTC(2026, 0, 1, 12, 0, 0),
  };
})();

const result = (overrides: Partial<AttemptResult>): AttemptResult => ({
  attemptId: 'attempt_1',
  examinationId: 'exam_1',
  submissionId: 'submission_1',
  status: 'pending_grading',
  score: null,
  maxScore: null,
  passed: null,
  message: null,
  submittedAt: null,
  serverTime: '2026-01-01T12:00:00.000Z',
  ...overrides,
});

/**
 * Minimal LMS stand-in that deduplicates on the operation / submission id,
 * exactly like the real contract promises.
 */
const createIdempotentServer = () => {
  const answers = new Map<string, AnswerAck>();
  const results = new Map<string, AttemptResult>();
  let saveCalls = 0;
  let submitCalls = 0;

  return {
    get saveCalls() {
      return saveCalls;
    },
    get submitCalls() {
      return submitCalls;
    },
    save: async (operation: AnswerOperation): Promise<AnswerAck> => {
      saveCalls += 1;
      const existing = answers.get(operation.operationId);
      if (existing !== undefined) return existing;
      const ack: AnswerAck = {
        operationId: operation.operationId,
        questionId: operation.questionId,
        answer: operation.answer,
        revision: operation.revision,
        savedAt: '2026-01-01T12:00:01.000Z',
        serverTime: '2026-01-01T12:00:02.000Z',
      };
      answers.set(operation.operationId, ack);
      return ack;
    },
    submit: async (submission: SubmissionOperation): Promise<AttemptResult> => {
      submitCalls += 1;
      const existing = results.get(submission.submissionId);
      if (existing !== undefined) return existing;
      const stored = result({ submissionId: submission.submissionId, status: 'submitted' });
      results.set(submission.submissionId, stored);
      return stored;
    },
  };
};

describe('operation ids', () => {
  it('generates a stable operation with a revision one above the base', () => {
    const first = createAnswerOperation(
      { attemptId: 'attempt_1', questionId: 'question_1', answer: { kind: 'text', text: 'a' }, baseRevision: 0 },
      deps,
    );
    const second = createAnswerOperation(
      { attemptId: 'attempt_1', questionId: 'question_1', answer: { kind: 'text', text: 'b' }, baseRevision: first.revision },
      deps,
    );

    assert.notEqual(first.operationId, second.operationId);
    assert.equal(first.revision, 1);
    assert.equal(second.revision, 2);
    assert.match(first.operationId, /^answer:attempt_1:question_1:/);
  });

  it('reuses the submission id once one exists', () => {
    const created = createSubmissionOperation('attempt_1', deps);
    const retried = ensureSubmissionOperation('attempt_1', created.submissionId, deps);
    const fresh = ensureSubmissionOperation('attempt_1', null, deps);

    assert.equal(retried.submissionId, created.submissionId);
    assert.match(fresh.submissionId, /^submit:attempt_1:/);
    assert.notEqual(fresh.submissionId, created.submissionId);
  });
});

describe('retry semantics', () => {
  it('a retried answer save returns the same acknowledged state', async () => {
    const server = createIdempotentServer();
    const operation = createAnswerOperation(
      { attemptId: 'attempt_1', questionId: 'question_1', answer: { kind: 'choice', choiceIds: ['choice_a'] }, baseRevision: 0 },
      deps,
    );

    const first = await server.save(operation);
    const retried = await server.save(operation);

    assert.deepEqual(retried, first);
    assert.equal(server.saveCalls, 2);
    // The server saw two requests but stored one answer.
    assert.equal(first.revision, operation.revision);
  });

  it('a repeated submit returns the same authoritative result', async () => {
    const server = createIdempotentServer();
    const submission = createSubmissionOperation('attempt_1', deps);

    const first = await server.submit(submission);
    const repeated = await server.submit(submission);

    assert.deepEqual(repeated, first);
    assert.equal(repeated.submissionId, submission.submissionId);
  });

  it('merging a repeated acknowledgement is stable', () => {
    const ack: AnswerAck = {
      operationId: 'answer:attempt_1:question_1:op_1',
      questionId: 'question_1',
      answer: { kind: 'text', text: 'saved' },
      revision: 4,
      savedAt: '2026-01-01T12:00:01.000Z',
      serverTime: '2026-01-01T12:00:02.000Z',
    };

    const once = mergeAnswerAck(null, ack);
    const twice = mergeAnswerAck(once, ack);
    assert.deepEqual(twice, once);
  });

  it('never regresses to an older acknowledged revision', () => {
    const current: AcknowledgedAnswer = {
      questionId: 'question_1',
      answer: { kind: 'text', text: 'newer' },
      revision: 5,
      savedAt: '2026-01-01T12:00:05.000Z',
    };
    const stale: AnswerAck = {
      operationId: 'answer:attempt_1:question_1:op_old',
      questionId: 'question_1',
      answer: { kind: 'text', text: 'older' },
      revision: 4,
      savedAt: '2026-01-01T12:00:04.000Z',
      serverTime: '2026-01-01T12:00:04.000Z',
    };

    assert.deepEqual(mergeAnswerAck(current, stale), current);

    const fresher = { ...stale, revision: 6, answer: { kind: 'text' as const, text: 'fresher' } };
    assert.equal(mergeAnswerAck(current, fresher).revision, 6);
  });
});

describe('result reconciliation', () => {
  it('accepts the first result and then keeps the newest snapshot of the same submission', () => {
    const pending = result({ serverTime: '2026-01-01T12:00:00.000Z' });
    const graded = result({
      status: 'submitted',
      score: 8,
      maxScore: 10,
      passed: true,
      serverTime: '2026-01-01T12:05:00.000Z',
    });

    assert.deepEqual(reconcileAttemptResult(null, pending), pending);
    assert.deepEqual(reconcileAttemptResult(pending, graded), graded);
    // A late, older response cannot overwrite the graded result.
    assert.deepEqual(reconcileAttemptResult(graded, pending), graded);
  });

  it('prefers a result from a different submission', () => {
    const current = result({ submissionId: 'submission_1' });
    const other = result({ submissionId: 'submission_2', serverTime: '2026-01-01T11:00:00.000Z' });
    assert.deepEqual(reconcileAttemptResult(current, other), other);
  });

  it('classifies pending and final results', () => {
    assert.equal(isResultPending(result({ status: 'pending_grading' })), true);
    assert.equal(isResultPending(result({ status: 'submitted' })), false);
    assert.equal(isResultFinal(result({ status: 'submitted' })), true);
    assert.equal(isResultFinal(result({ status: 'expired' })), true);
    assert.equal(isResultFinal(result({ status: 'invalid' })), true);
    assert.equal(isResultFinal(result({ status: 'pending_grading' })), false);
    assert.equal(isResultFinal(null), false);
  });
});
