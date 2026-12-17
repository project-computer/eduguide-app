import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { createTestDatabase } from '@/database/__tests__/helpers/test-database';
import { runMigrations } from '@/database/migrations';

import {
  pendingOperationIds,
  recoverAttemptForExamination,
  recoverLatestAttempt,
  requeueAttemptOperations,
} from '../recovery';
import { saveAnswer } from '../repositories/answer-repository';
import { saveAttempt } from '../repositories/attempt-repository';

const START = '2026-01-01T12:00:00.000Z';

const seedAttempt = async (
  db: ReturnType<typeof createTestDatabase>,
  overrides: { id?: string; status?: 'in_progress' | 'submission_pending' | 'submitted' } = {},
): Promise<void> => {
  const id = overrides.id ?? 'attempt-1';
  await saveAttempt(db, 'account-1', {
    id,
    examinationId: 'exam-1',
    examinationTitle: 'Synthetic examination',
    status: overrides.status ?? 'in_progress',
    startedAt: START,
    expiresAt: '2026-01-01T13:00:00.000Z',
    serverTime: START,
    deviceTimeMs: 1_000,
    offlineAnswering: 'allowed',
    revision: 2,
  });
  await saveAnswer(db, 'account-1', {
    attemptId: id,
    questionId: 'question-saved',
    answer: { kind: 'choice', choiceIds: ['choice_a'] },
    revision: 2,
    saveState: 'saved',
    operationId: 'op-saved',
  });
  await saveAnswer(db, 'account-1', {
    attemptId: id,
    questionId: 'question-pending',
    answer: { kind: 'text', text: 'unsent' },
    revision: 3,
    saveState: 'pending',
    operationId: 'op-pending',
  });
  await saveAnswer(db, 'account-1', {
    attemptId: id,
    questionId: 'question-failed',
    answer: { kind: 'text', text: 'retry me' },
    revision: 4,
    saveState: 'failed',
    operationId: 'op-failed',
  });
};

describe('attempt recovery', () => {
  it('restores an unfinished attempt with acknowledged answers and pending operations after a reopen', async () => {
    const directory = mkdtempSync(join(tmpdir(), 'eduguide-exam-recovery-'));
    const path = join(directory, 'recovery.db');

    const first = createTestDatabase(path);
    await runMigrations(first);
    await seedAttempt(first);
    first.close();

    const second = createTestDatabase(path);
    await runMigrations(second);
    const recovered = await recoverLatestAttempt(second, 'account-1');

    assert.ok(recovered);
    assert.equal(recovered.attempt.id, 'attempt-1');
    assert.equal(recovered.attempt.status, 'in_progress');
    assert.equal(recovered.attempt.offlineAnswering, 'allowed');
    assert.deepEqual(
      recovered.answers.map((entry) => entry.questionId),
      ['question-saved', 'question-pending', 'question-failed'],
    );
    assert.deepEqual(
      recovered.answers.find((entry) => entry.questionId === 'question-saved')?.answer,
      { kind: 'choice', choiceIds: ['choice_a'] },
    );
    assert.deepEqual(
      recovered.pendingAnswers.map((entry) => entry.questionId),
      ['question-pending'],
    );
    // The original operation id is kept so replay cannot duplicate the save.
    assert.deepEqual(pendingOperationIds(recovered), ['op-pending']);

    // A failed operation is re-queued on recovery with the same id and revision.
    const requeued = await requeueAttemptOperations(second, 'account-1', 'attempt-1');
    assert.deepEqual(
      requeued.map((entry) => entry.operationId).sort(),
      ['op-failed', 'op-pending'],
    );
    assert.equal(
      requeued.find((entry) => entry.operationId === 'op-failed')?.revision,
      4,
    );

    second.close();
  });

  it('ignores finished attempts and resolves one by examination', async () => {
    const db = createTestDatabase();
    await runMigrations(db);
    await seedAttempt(db, { id: 'finished', status: 'submitted' });

    assert.equal(await recoverLatestAttempt(db, 'account-1'), null);
    assert.equal(await recoverAttemptForExamination(db, 'account-1', 'exam-1'), null);

    await seedAttempt(db);
    const recovered = await recoverAttemptForExamination(db, 'account-1', 'exam-1');
    assert.equal(recovered?.attempt.id, 'attempt-1');

    db.close();
  });

  it('never recovers another account’s attempt', async () => {
    const db = createTestDatabase();
    await runMigrations(db);
    await seedAttempt(db);

    assert.equal(await recoverLatestAttempt(db, 'account-2'), null);
    assert.equal(await recoverAttemptForExamination(db, 'account-2', 'exam-1'), null);
    assert.equal(await recoverAttemptForExamination(db, 'account-1', 'exam-other'), null);

    db.close();
  });
});
