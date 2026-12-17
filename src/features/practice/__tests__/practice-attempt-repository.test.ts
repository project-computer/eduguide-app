import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { createTestDatabase, type TestDatabase } from '@/database/__tests__/helpers/test-database';
import { runMigrations } from '@/database/migrations';

import type { PracticeResult } from '../api/types';
import {
  completePracticeAttempt,
  createPracticeAttempt,
  deletePracticeAttempt,
  findActivePracticeAttempt,
  getPracticeAttempt,
  listPracticeAttempts,
} from '../repositories/practice-attempt-repository';

const RESULT: PracticeResult = {
  attemptId: 'attempt-1',
  score: 2,
  maxScore: 3,
  correctCount: 2,
  questionCount: 3,
  completedAt: '2026-12-17T10:05:00.000Z',
};

const setup = async (): Promise<TestDatabase> => {
  const db = createTestDatabase();
  await runMigrations(db);
  return db;
};

const createAttempt = (db: TestDatabase, accountId: string, id = 'attempt-1') =>
  createPracticeAttempt(db, accountId, {
    id,
    practiceSetId: 'practice_set_algebra',
    practiceSetTitle: 'Algebra warm-up',
    startedAt: '2026-12-17T10:00:00.000Z',
  });

describe('practice attempt repository', () => {
  it('creates an attempt and reads it back scoped to its account', async () => {
    const db = await setup();

    const attempt = await createAttempt(db, 'account-1');

    assert.equal(attempt.id, 'attempt-1');
    assert.equal(attempt.accountId, 'account-1');
    assert.equal(attempt.practiceSetId, 'practice_set_algebra');
    assert.equal(attempt.practiceSetTitle, 'Algebra warm-up');
    assert.equal(attempt.status, 'in-progress');
    assert.equal(attempt.startedAt, '2026-12-17T10:00:00.000Z');
    assert.equal(attempt.result, null);

    assert.equal((await getPracticeAttempt(db, 'account-1', 'attempt-1'))?.id, 'attempt-1');
    assert.equal(await getPracticeAttempt(db, 'account-2', 'attempt-1'), null);

    db.close();
  });

  it('finds the latest active attempt for a set and ignores completed ones', async () => {
    const db = await setup();
    await createPracticeAttempt(db, 'account-1', {
      id: 'attempt-old',
      practiceSetId: 'practice_set_algebra',
      practiceSetTitle: 'Algebra warm-up',
      startedAt: '2026-12-17T09:00:00.000Z',
    });
    await createPracticeAttempt(db, 'account-1', {
      id: 'attempt-new',
      practiceSetId: 'practice_set_algebra',
      practiceSetTitle: 'Algebra warm-up',
      startedAt: '2026-12-17T10:00:00.000Z',
    });
    await createPracticeAttempt(db, 'account-1', {
      id: 'attempt-other-set',
      practiceSetId: 'practice_set_reading',
      practiceSetTitle: 'Reading warm-up',
      startedAt: '2026-12-17T11:00:00.000Z',
    });

    const active = await findActivePracticeAttempt(db, 'account-1', 'practice_set_algebra');
    assert.equal(active?.id, 'attempt-new');
    assert.equal(await findActivePracticeAttempt(db, 'account-2', 'practice_set_algebra'), null);

    await completePracticeAttempt(db, 'account-1', 'attempt-new', { ...RESULT, attemptId: 'attempt-new' });
    const afterCompletion = await findActivePracticeAttempt(db, 'account-1', 'practice_set_algebra');
    assert.equal(afterCompletion?.id, 'attempt-old');

    db.close();
  });

  it('lists attempts newest first and filters by practice set', async () => {
    const db = await setup();
    await createPracticeAttempt(db, 'account-1', {
      id: 'attempt-old',
      practiceSetId: 'practice_set_algebra',
      practiceSetTitle: 'Algebra warm-up',
      startedAt: '2026-12-17T09:00:00.000Z',
    });
    await createPracticeAttempt(db, 'account-1', {
      id: 'attempt-new',
      practiceSetId: 'practice_set_algebra',
      practiceSetTitle: 'Algebra warm-up',
      startedAt: '2026-12-17T10:00:00.000Z',
    });
    await createPracticeAttempt(db, 'account-1', {
      id: 'attempt-reading',
      practiceSetId: 'practice_set_reading',
      practiceSetTitle: 'Reading warm-up',
      startedAt: '2026-12-17T11:00:00.000Z',
    });

    assert.deepEqual(
      (await listPracticeAttempts(db, 'account-1')).map((attempt) => attempt.id),
      ['attempt-reading', 'attempt-new', 'attempt-old'],
    );
    assert.deepEqual(
      (await listPracticeAttempts(db, 'account-1', 'practice_set_algebra')).map(
        (attempt) => attempt.id,
      ),
      ['attempt-new', 'attempt-old'],
    );
    assert.deepEqual(await listPracticeAttempts(db, 'account-2'), []);

    db.close();
  });

  it('stores the LMS result on completion', async () => {
    const db = await setup();
    await createAttempt(db, 'account-1');

    const completed = await completePracticeAttempt(db, 'account-1', 'attempt-1', RESULT);

    assert.equal(completed?.status, 'completed');
    assert.equal(completed?.completedAt, RESULT.completedAt);
    assert.deepEqual(completed?.result, RESULT);

    const reloaded = await getPracticeAttempt(db, 'account-1', 'attempt-1');
    assert.deepEqual(reloaded?.result, RESULT);

    db.close();
  });

  it('refuses to complete an attempt owned by another account', async () => {
    const db = await setup();
    await createAttempt(db, 'account-1');

    assert.equal(await completePracticeAttempt(db, 'account-2', 'attempt-1', RESULT), null);
    assert.equal((await getPracticeAttempt(db, 'account-1', 'attempt-1'))?.status, 'in-progress');

    db.close();
  });

  it('deletes an attempt only for its owner', async () => {
    const db = await setup();
    await createAttempt(db, 'account-1');

    assert.equal(await deletePracticeAttempt(db, 'account-2', 'attempt-1'), false);
    assert.equal(await deletePracticeAttempt(db, 'account-1', 'attempt-1'), true);
    assert.equal(await getPracticeAttempt(db, 'account-1', 'attempt-1'), null);

    db.close();
  });
});
