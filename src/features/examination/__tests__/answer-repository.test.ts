import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { createTestDatabase, type TestDatabase } from '@/database/__tests__/helpers/test-database';
import { runMigrations } from '@/database/migrations';

import {
  deleteAnswer,
  getAnswer,
  listAnswers,
  listPendingAnswers,
  markAnswerFailed,
  markAnswerSaved,
  requeueAnswer,
  saveAnswer,
} from '../repositories/answer-repository';
import { saveAttempt } from '../repositories/attempt-repository';

const START = '2026-01-01T12:00:00.000Z';

const setup = async (): Promise<TestDatabase> => {
  const db = createTestDatabase();
  await runMigrations(db);
  await saveAttempt(db, 'account-1', {
    id: 'attempt-1',
    examinationId: 'exam-1',
    examinationTitle: 'Synthetic examination',
    status: 'in_progress',
    startedAt: START,
    expiresAt: '2026-01-01T13:00:00.000Z',
    serverTime: START,
    deviceTimeMs: 1_000,
    offlineAnswering: 'forbidden',
    revision: 1,
  });
  await saveAttempt(db, 'account-2', {
    id: 'attempt-2',
    examinationId: 'exam-2',
    examinationTitle: 'Another synthetic examination',
    status: 'in_progress',
    startedAt: START,
    expiresAt: '2026-01-01T13:00:00.000Z',
    serverTime: START,
    deviceTimeMs: 1_000,
    offlineAnswering: 'forbidden',
    revision: 1,
  });
  return db;
};

const answerInput = (overrides: Partial<Parameters<typeof saveAnswer>[2]> = {}) => ({
  attemptId: 'attempt-1',
  questionId: 'question-1',
  answer: { kind: 'text' as const, text: 'first draft' },
  revision: 1,
  saveState: 'pending' as const,
  operationId: 'op-1',
  ...overrides,
});

describe('answer repository', () => {
  it('refuses answers for an attempt owned by another account', async () => {
    const db = await setup();
    await assert.rejects(
      () => saveAnswer(db, 'account-2', answerInput()),
      /not owned by account account-2/,
    );
    db.close();
  });

  it('keeps one row per question and updates it in place', async () => {
    const db = await setup();
    await saveAnswer(db, 'account-1', answerInput());
    const updated = await saveAnswer(
      db,
      'account-1',
      answerInput({
        answer: { kind: 'text', text: 'second draft' },
        revision: 2,
        operationId: 'op-2',
      }),
    );

    assert.equal(updated.revision, 2);
    assert.equal(updated.operationId, 'op-2');
    assert.deepEqual(updated.answer, { kind: 'text', text: 'second draft' });

    const rows = await listAnswers(db, 'account-1', 'attempt-1');
    assert.equal(rows.length, 1);

    db.close();
  });

  it('lists pending answers for the account and attempt only', async () => {
    const db = await setup();
    await saveAnswer(db, 'account-1', answerInput({ questionId: 'q-1' }));
    await saveAnswer(
      db,
      'account-1',
      answerInput({ questionId: 'q-2', saveState: 'saved', operationId: 'op-2' }),
    );
    await saveAnswer(
      db,
      'account-2',
      answerInput({ attemptId: 'attempt-2', questionId: 'q-3', operationId: 'op-3' }),
    );

    const pending = await listPendingAnswers(db, 'account-1', 'attempt-1');
    assert.deepEqual(pending.map((entry) => entry.questionId), ['q-1']);
    assert.equal((await listPendingAnswers(db, 'account-1')).length, 1);
    assert.equal((await listPendingAnswers(db, 'account-2')).length, 1);

    db.close();
  });

  it('acknowledges only the operation that is still current', async () => {
    const db = await setup();
    await saveAnswer(db, 'account-1', answerInput({ operationId: 'op-1', revision: 1 }));
    await saveAnswer(db, 'account-1', answerInput({ operationId: 'op-2', revision: 2 }));

    const stale = await markAnswerSaved(db, 'account-1', {
      attemptId: 'attempt-1',
      questionId: 'question-1',
      operationId: 'op-1',
      answer: { kind: 'text', text: 'stale ack' },
      revision: 1,
    });
    assert.equal(stale, null);
    assert.equal((await getAnswer(db, 'account-1', 'attempt-1', 'question-1'))?.operationId, 'op-2');

    const saved = await markAnswerSaved(db, 'account-1', {
      attemptId: 'attempt-1',
      questionId: 'question-1',
      operationId: 'op-2',
      answer: { kind: 'text', text: 'server copy' },
      revision: 2,
    });
    assert.equal(saved?.saveState, 'saved');
    assert.deepEqual(saved?.answer, { kind: 'text', text: 'server copy' });

    db.close();
  });

  it('marks a failure and re-queues it with the same operation id', async () => {
    const db = await setup();
    await saveAnswer(db, 'account-1', answerInput({ operationId: 'op-1' }));

    const failed = await markAnswerFailed(db, 'account-1', 'attempt-1', 'question-1', 'op-1');
    assert.equal(failed?.saveState, 'failed');

    const requeued = await requeueAnswer(db, 'account-1', 'attempt-1', 'question-1');
    assert.equal(requeued?.saveState, 'pending');
    assert.equal(requeued?.operationId, 'op-1');

    // A saved answer is not re-queued.
    await markAnswerSaved(db, 'account-1', {
      attemptId: 'attempt-1',
      questionId: 'question-1',
      operationId: 'op-1',
      answer: { kind: 'text', text: 'saved' },
      revision: 2,
    });
    assert.equal(await requeueAnswer(db, 'account-1', 'attempt-1', 'question-1'), null);

    db.close();
  });

  it('isolates answers by account and deletes them', async () => {
    const db = await setup();
    await saveAnswer(db, 'account-1', answerInput());

    assert.equal(await getAnswer(db, 'account-2', 'attempt-1', 'question-1'), null);
    assert.equal(await deleteAnswer(db, 'account-2', 'attempt-1', 'question-1'), false);
    assert.equal(await deleteAnswer(db, 'account-1', 'attempt-1', 'question-1'), true);
    assert.equal(await getAnswer(db, 'account-1', 'attempt-1', 'question-1'), null);

    db.close();
  });
});
