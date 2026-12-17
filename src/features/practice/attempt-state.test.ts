import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import type { PracticeResult } from './api/types';
import {
  attemptReducer,
  canSubmit,
  countsFor,
  createAttemptState,
  valuesEqual,
  type AttemptAnswer,
  type AttemptState,
} from './attempt-state';

const RESULT: PracticeResult = {
  attemptId: 'attempt-1',
  score: 1,
  maxScore: 2,
  correctCount: 1,
  questionCount: 2,
  completedAt: '2026-12-17T10:05:00.000Z',
};

const restored = (answers: AttemptAnswer[] = []): AttemptState =>
  attemptReducer(createAttemptState(), {
    type: 'restore',
    attemptId: 'attempt-1',
    status: 'in-progress',
    answers,
    result: null,
  });

const answered = (): AttemptState =>
  attemptReducer(restored(), {
    type: 'answer-changed',
    questionId: 'question-1',
    value: { kind: 'choice', choiceId: 'choice-a' },
  });

const saved = (): AttemptState =>
  attemptReducer(answered(), {
    type: 'answer-saved',
    questionId: 'question-1',
    value: { kind: 'choice', choiceId: 'choice-a' },
    savedAt: '2026-12-17T10:00:05.000Z',
  });

describe('practice attempt state', () => {
  it('restores an in-progress attempt and keeps every persisted answer state', () => {
    const state = restored([
      {
        questionId: 'question-1',
        value: { kind: 'choice', choiceId: 'choice-a' },
        status: 'saved',
        savedAt: '2026-12-17T10:00:05.000Z',
        error: null,
      },
      {
        questionId: 'question-2',
        value: { kind: 'text', text: '4' },
        status: 'pending',
        savedAt: null,
        error: null,
      },
      {
        questionId: 'question-3',
        value: { kind: 'text', text: 'draft' },
        status: 'failed',
        savedAt: null,
        error: 'Offline',
      },
    ]);

    assert.equal(state.status, 'in-progress');
    assert.equal(state.attemptId, 'attempt-1');
    assert.equal(state.answers['question-1'].status, 'saved');
    assert.equal(state.answers['question-2'].status, 'pending');
    assert.equal(state.answers['question-3'].status, 'failed');
    assert.equal(state.answers['question-3'].error, 'Offline');
  });

  it('restores an already submitted attempt as completed with its result', () => {
    const state = attemptReducer(createAttemptState(), {
      type: 'restore',
      attemptId: 'attempt-1',
      status: 'completed',
      answers: [],
      result: RESULT,
    });

    assert.equal(state.status, 'completed');
    assert.deepEqual(state.result, RESULT);
  });

  it('keeps a changed answer pending until the LMS acknowledges it', () => {
    const state = answered();

    assert.equal(state.answers['question-1'].status, 'pending');
    assert.equal(state.answers['question-1'].savedAt, null);
    assert.equal(canSubmit(state), false);
  });

  it('marks an answer saved only after the matching acknowledgement', () => {
    const state = saved();

    assert.equal(state.answers['question-1'].status, 'saved');
    assert.equal(state.answers['question-1'].savedAt, '2026-12-17T10:00:05.000Z');
    assert.equal(canSubmit(state), true);
  });

  it('never turns a failed save into saved', () => {
    const failed = attemptReducer(answered(), {
      type: 'answer-save-failed',
      questionId: 'question-1',
      value: { kind: 'choice', choiceId: 'choice-a' },
      message: 'The LMS is unreachable.',
    });

    assert.equal(failed.answers['question-1'].status, 'failed');
    assert.equal(failed.answers['question-1'].error, 'The LMS is unreachable.');

    const lateAck = attemptReducer(failed, {
      type: 'answer-saved',
      questionId: 'question-1',
      value: { kind: 'choice', choiceId: 'choice-a' },
      savedAt: '2026-12-17T10:00:06.000Z',
    });
    assert.equal(lateAck.answers['question-1'].status, 'failed');
    assert.equal(lateAck.answers['question-1'].savedAt, null);
  });

  it('ignores a stale acknowledgement for an older value', () => {
    const editedAgain = attemptReducer(answered(), {
      type: 'answer-changed',
      questionId: 'question-1',
      value: { kind: 'choice', choiceId: 'choice-b' },
    });
    const staleAck = attemptReducer(editedAgain, {
      type: 'answer-saved',
      questionId: 'question-1',
      value: { kind: 'choice', choiceId: 'choice-a' },
      savedAt: '2026-12-17T10:00:05.000Z',
    });

    assert.equal(staleAck.answers['question-1'].status, 'pending');
    assert.equal(staleAck.answers['question-1'].savedAt, null);
  });

  it('retries only a failed answer, returning it to pending', () => {
    const failed = attemptReducer(answered(), {
      type: 'answer-save-failed',
      questionId: 'question-1',
      value: { kind: 'choice', choiceId: 'choice-a' },
      message: 'Offline',
    });

    const retried = attemptReducer(failed, { type: 'answer-retry', questionId: 'question-1' });
    assert.equal(retried.answers['question-1'].status, 'pending');
    assert.equal(retried.answers['question-1'].error, null);

    const savedRetry = attemptReducer(saved(), { type: 'answer-retry', questionId: 'question-1' });
    assert.equal(savedRetry.answers['question-1'].status, 'saved');
  });

  it('refuses to submit while an answer is pending', () => {
    const state = attemptReducer(answered(), { type: 'submit-requested' });

    assert.equal(state.status, 'in-progress');
  });

  it('refuses to submit while an answer is failed', () => {
    const failed = attemptReducer(answered(), {
      type: 'answer-save-failed',
      questionId: 'question-1',
      value: { kind: 'choice', choiceId: 'choice-a' },
      message: 'Offline',
    });
    const state = attemptReducer(failed, { type: 'submit-requested' });

    assert.equal(state.status, 'in-progress');
  });

  it('submits a fully saved attempt and stores the LMS result', () => {
    const submitting = attemptReducer(saved(), { type: 'submit-requested' });
    assert.equal(submitting.status, 'submitting');

    const completed = attemptReducer(submitting, { type: 'submit-succeeded', result: RESULT });
    assert.equal(completed.status, 'completed');
    assert.deepEqual(completed.result, RESULT);
  });

  it('returns to in progress with an error when submission fails', () => {
    const submitting = attemptReducer(saved(), { type: 'submit-requested' });
    const state = attemptReducer(submitting, {
      type: 'submit-failed',
      message: 'The LMS could not grade the attempt.',
    });

    assert.equal(state.status, 'in-progress');
    assert.equal(state.error, 'The LMS could not grade the attempt.');
    assert.equal(state.result, null);
  });

  it('does not change an answer while the attempt is submitting', () => {
    const submitting = attemptReducer(saved(), { type: 'submit-requested' });
    const state = attemptReducer(submitting, {
      type: 'answer-changed',
      questionId: 'question-1',
      value: { kind: 'choice', choiceId: 'choice-b' },
    });

    assert.deepEqual(state.answers['question-1'].value, {
      kind: 'choice',
      choiceId: 'choice-a',
    });
  });

  it('ignores acknowledgements before an attempt is restored', () => {
    const state = attemptReducer(createAttemptState(), {
      type: 'answer-saved',
      questionId: 'question-1',
      value: { kind: 'text', text: '4' },
      savedAt: '2026-12-17T10:00:05.000Z',
    });

    assert.deepEqual(state, createAttemptState());
  });

  it('compares answer values by kind and content', () => {
    assert.equal(
      valuesEqual({ kind: 'choice', choiceId: 'a' }, { kind: 'choice', choiceId: 'a' }),
      true,
    );
    assert.equal(
      valuesEqual({ kind: 'choice', choiceId: 'a' }, { kind: 'choice', choiceId: 'b' }),
      false,
    );
    assert.equal(valuesEqual({ kind: 'text', text: '4' }, { kind: 'text', text: '4' }), true);
    assert.equal(valuesEqual({ kind: 'text', text: '4' }, { kind: 'text', text: '5' }), false);
    assert.equal(
      valuesEqual({ kind: 'text', text: '4' }, { kind: 'choice', choiceId: '4' }),
      false,
    );
  });

  it('counts answered answers by status', () => {
    const state = restored([
      {
        questionId: 'question-1',
        value: { kind: 'text', text: 'a' },
        status: 'saved',
        savedAt: '2026-12-17T10:00:05.000Z',
        error: null,
      },
      {
        questionId: 'question-2',
        value: { kind: 'text', text: 'b' },
        status: 'pending',
        savedAt: null,
        error: null,
      },
      {
        questionId: 'question-3',
        value: { kind: 'text', text: 'c' },
        status: 'failed',
        savedAt: null,
        error: 'Offline',
      },
    ]);

    assert.deepEqual(countsFor(state), { answered: 3, saved: 1, pending: 1, failed: 1 });
  });
});
