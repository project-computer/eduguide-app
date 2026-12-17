import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { createTestDatabase, type TestDatabase } from '@/database/__tests__/helpers/test-database';
import { runMigrations } from '@/database/migrations';

import type { AttemptResult } from '../types';
import {
  deleteAttempt,
  getAttempt,
  getLatestAttemptForExamination,
  listRecoverableAttempts,
  recordAttemptResult,
  recordServerTime,
  recordSubmission,
  saveAttempt,
  updateAttemptStatus,
  type SaveAttemptInput,
} from '../repositories/attempt-repository';

const START = '2026-01-01T12:00:00.000Z';
const EXPIRES = '2026-01-01T13:00:00.000Z';

const setup = async (): Promise<TestDatabase> => {
  const db = createTestDatabase();
  await runMigrations(db);
  return db;
};

const attemptInput = (overrides: Partial<SaveAttemptInput> = {}): SaveAttemptInput => ({
  id: 'attempt-1',
  examinationId: 'exam-1',
  examinationTitle: 'Synthetic examination',
  status: 'in_progress',
  startedAt: START,
  expiresAt: EXPIRES,
  serverTime: START,
  deviceTimeMs: 1_000,
  offlineAnswering: 'forbidden',
  revision: 1,
  ...overrides,
});

const result = (overrides: Partial<AttemptResult> = {}): AttemptResult => ({
  attemptId: 'attempt-1',
  examinationId: 'exam-1',
  submissionId: 'submission-1',
  status: 'submitted',
  score: 8,
  maxScore: 10,
  passed: true,
  message: 'Synthetic result.',
  submittedAt: '2026-01-01T12:42:00.000Z',
  serverTime: '2026-01-01T12:42:01.000Z',
  ...overrides,
});

describe('attempt repository', () => {
  it('saves, reads and updates an attempt', async () => {
    const db = await setup();
    const saved = await saveAttempt(db, 'account-1', attemptInput());

    assert.equal(saved.id, 'attempt-1');
    assert.equal(saved.accountId, 'account-1');
    assert.equal(saved.status, 'in_progress');
    assert.equal(saved.offlineAnswering, 'forbidden');
    assert.equal(saved.result, null);

    assert.equal(await recordSubmission(db, 'account-1', 'attempt-1', 'submission-1'), true);
    assert.equal(await recordServerTime(db, 'account-1', 'attempt-1', EXPIRES, 2_000), true);
    const updated = await getAttempt(db, 'account-1', 'attempt-1');
    assert.equal(updated?.submissionId, 'submission-1');
    assert.equal(updated?.status, 'submission_pending');
    assert.equal(updated?.serverTime, EXPIRES);
    assert.equal(updated?.deviceTimeMs, 2_000);

    db.close();
  });

  it('isolates attempts by account', async () => {
    const db = await setup();
    await saveAttempt(db, 'account-1', attemptInput());

    assert.equal(await getAttempt(db, 'account-2', 'attempt-1'), null);
    assert.equal(await updateAttemptStatus(db, 'account-2', 'attempt-1', 'expired'), false);
    assert.equal(await recordSubmission(db, 'account-2', 'attempt-1', 'stolen'), false);
    assert.equal(await deleteAttempt(db, 'account-2', 'attempt-1'), false);

    await assert.rejects(
      () => saveAttempt(db, 'account-2', attemptInput({ status: 'expired' })),
      /another account/,
    );
    assert.equal((await getAttempt(db, 'account-1', 'attempt-1'))?.status, 'in_progress');

    db.close();
  });

  it('stores the authoritative result and rejects a corrupt one on read', async () => {
    const db = await setup();
    await saveAttempt(db, 'account-1', attemptInput());

    const stored = await recordAttemptResult(db, 'account-1', 'attempt-1', result(), 5_000);
    assert.equal(stored?.status, 'submitted');
    assert.deepEqual(stored?.result, result());

    const expired = await recordAttemptResult(
      db,
      'account-1',
      'attempt-1',
      result({ status: 'expired', submissionId: 'submission-2' }),
      6_000,
    );
    assert.equal(expired?.status, 'expired');
    assert.equal(expired?.result?.status, 'expired');

    await db.runAsync("UPDATE examination_attempts SET result_json = '{\"not\":\"a result\"}'");
    assert.equal((await getAttempt(db, 'account-1', 'attempt-1'))?.result, null);

    db.close();
  });

  it('lists only unfinished attempts, newest first', async () => {
    const db = await setup();
    await saveAttempt(db, 'account-1', attemptInput({ id: 'older', updatedAt: '2026-01-01T12:00:00.000Z' }));
    await saveAttempt(db, 'account-1', attemptInput({ id: 'newer', updatedAt: '2026-01-01T12:05:00.000Z' }));
    await saveAttempt(
      db,
      'account-1',
      attemptInput({ id: 'pending', status: 'submission_pending', updatedAt: '2026-01-01T12:10:00.000Z' }),
    );
    await saveAttempt(db, 'account-1', attemptInput({ id: 'done', status: 'submitted' }));
    await saveAttempt(db, 'account-2', attemptInput({ id: 'other-account' }));

    const recoverable = await listRecoverableAttempts(db, 'account-1');
    assert.deepEqual(recoverable.map((entry) => entry.id), ['pending', 'newer', 'older']);
    assert.deepEqual(
      (await listRecoverableAttempts(db, 'account-2')).map((entry) => entry.id),
      ['other-account'],
    );

    db.close();
  });

  it('finds the latest attempt for one examination', async () => {
    const db = await setup();
    await saveAttempt(
      db,
      'account-1',
      attemptInput({ id: 'exam-1-old', updatedAt: '2026-01-01T12:00:00.000Z' }),
    );
    await saveAttempt(
      db,
      'account-1',
      attemptInput({ id: 'exam-1-new', updatedAt: '2026-01-01T12:05:00.000Z' }),
    );
    await saveAttempt(db, 'account-1', attemptInput({ id: 'exam-2', examinationId: 'exam-2' }));

    assert.equal(
      (await getLatestAttemptForExamination(db, 'account-1', 'exam-1'))?.id,
      'exam-1-new',
    );
    assert.equal(await getLatestAttemptForExamination(db, 'account-2', 'exam-1'), null);

    db.close();
  });

  it('cascades answers when an attempt is deleted', async () => {
    const db = await setup();
    await saveAttempt(db, 'account-1', attemptInput());
    await db.runAsync(
      `INSERT INTO examination_answers
         (attempt_id, account_id, question_id, answer_json, revision, save_state, operation_id, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      ['attempt-1', 'account-1', 'question-1', null, 1, 'pending', 'op-1', START],
    );

    assert.equal(await deleteAttempt(db, 'account-1', 'attempt-1'), true);
    const count = await db.getFirstAsync<{ count: number }>(
      'SELECT COUNT(*) AS count FROM examination_answers',
    );
    assert.equal(count?.count, 0);

    db.close();
  });
});
