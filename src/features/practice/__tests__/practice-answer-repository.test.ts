import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { createTestDatabase, type TestDatabase } from '@/database/__tests__/helpers/test-database';
import { runMigrations } from '@/database/migrations';

import { createPracticeAttempt } from '../repositories/practice-attempt-repository';
import {
  getAnswer,
  listAnswersForAttempt,
  markAnswerFailed,
  markAnswerSaved,
  upsertPendingAnswer,
} from '../repositories/practice-answer-repository';

const setup = async (): Promise<TestDatabase> => {
  const db = createTestDatabase();
  await runMigrations(db);
  await createPracticeAttempt(db, 'account-1', {
    id: 'attempt-1',
    practiceSetId: 'practice_set_algebra',
    practiceSetTitle: 'Algebra warm-up',
    startedAt: '2026-12-17T10:00:00.000Z',
  });
  return db;
};

describe('practice answer repository', () => {
  it('writes an answer locally as pending before any acknowledgement', async () => {
    const db = await setup();

    const answer = await upsertPendingAnswer(db, 'account-1', {
      attemptId: 'attempt-1',
      questionId: 'question-1',
      questionIndex: 0,
      value: { kind: 'choice', choiceId: 'choice-a' },
    });

    assert.equal(answer.status, 'pending');
    assert.equal(answer.savedAt, null);
    assert.equal(answer.errorMessage, null);
    assert.deepEqual(answer.value, { kind: 'choice', choiceId: 'choice-a' });

    db.close();
  });

  it('puts an edited answer back to pending and clears the old acknowledgement', async () => {
    const db = await setup();
    await upsertPendingAnswer(db, 'account-1', {
      attemptId: 'attempt-1',
      questionId: 'question-1',
      questionIndex: 0,
      value: { kind: 'text', text: '4' },
    });
    await markAnswerSaved(db, 'account-1', {
      attemptId: 'attempt-1',
      questionId: 'question-1',
      value: { kind: 'text', text: '4' },
      savedAt: '2026-12-17T10:00:05.000Z',
    });

    const edited = await upsertPendingAnswer(db, 'account-1', {
      attemptId: 'attempt-1',
      questionId: 'question-1',
      questionIndex: 0,
      value: { kind: 'text', text: '5' },
    });

    assert.equal(edited.status, 'pending');
    assert.equal(edited.savedAt, null);
    assert.deepEqual(edited.value, { kind: 'text', text: '5' });

    db.close();
  });

  it('marks saved only for the exact acknowledged value', async () => {
    const db = await setup();
    await upsertPendingAnswer(db, 'account-1', {
      attemptId: 'attempt-1',
      questionId: 'question-1',
      questionIndex: 0,
      value: { kind: 'choice', choiceId: 'choice-a' },
    });

    assert.equal(
      await markAnswerSaved(db, 'account-1', {
        attemptId: 'attempt-1',
        questionId: 'question-1',
        value: { kind: 'choice', choiceId: 'choice-b' },
        savedAt: '2026-12-17T10:00:05.000Z',
      }),
      false,
    );
    assert.equal(
      (await getAnswer(db, 'account-1', 'attempt-1', 'question-1'))?.status,
      'pending',
    );

    assert.equal(
      await markAnswerSaved(db, 'account-1', {
        attemptId: 'attempt-1',
        questionId: 'question-1',
        value: { kind: 'choice', choiceId: 'choice-a' },
        savedAt: '2026-12-17T10:00:05.000Z',
      }),
      true,
    );
    const saved = await getAnswer(db, 'account-1', 'attempt-1', 'question-1');
    assert.equal(saved?.status, 'saved');
    assert.equal(saved?.savedAt, '2026-12-17T10:00:05.000Z');

    db.close();
  });

  it('records a failed save without ever claiming success', async () => {
    const db = await setup();
    await upsertPendingAnswer(db, 'account-1', {
      attemptId: 'attempt-1',
      questionId: 'question-1',
      questionIndex: 0,
      value: { kind: 'text', text: '4' },
    });

    assert.equal(
      await markAnswerFailed(db, 'account-1', {
        attemptId: 'attempt-1',
        questionId: 'question-1',
        value: { kind: 'text', text: '4' },
        message: 'The LMS is unreachable.',
      }),
      true,
    );

    const failed = await getAnswer(db, 'account-1', 'attempt-1', 'question-1');
    assert.equal(failed?.status, 'failed');
    assert.equal(failed?.savedAt, null);
    assert.equal(failed?.errorMessage, 'The LMS is unreachable.');

    db.close();
  });

  it('lists answers by question order and isolates them by account', async () => {
    const db = await setup();
    await upsertPendingAnswer(db, 'account-1', {
      attemptId: 'attempt-1',
      questionId: 'question-3',
      questionIndex: 2,
      value: { kind: 'text', text: 'c' },
    });
    await upsertPendingAnswer(db, 'account-1', {
      attemptId: 'attempt-1',
      questionId: 'question-1',
      questionIndex: 0,
      value: { kind: 'text', text: 'a' },
    });
    await upsertPendingAnswer(db, 'account-1', {
      attemptId: 'attempt-1',
      questionId: 'question-2',
      questionIndex: 1,
      value: { kind: 'choice', choiceId: 'choice-b' },
    });

    assert.deepEqual(
      (await listAnswersForAttempt(db, 'account-1', 'attempt-1')).map(
        (answer) => answer.questionId,
      ),
      ['question-1', 'question-2', 'question-3'],
    );
    assert.deepEqual(await listAnswersForAttempt(db, 'account-2', 'attempt-1'), []);
    assert.equal(await getAnswer(db, 'account-2', 'attempt-1', 'question-1'), null);

    db.close();
  });

  it('rejects answers for an attempt the account does not own', async () => {
    const db = await setup();

    await assert.rejects(
      () =>
        upsertPendingAnswer(db, 'account-2', {
          attemptId: 'attempt-1',
          questionId: 'question-1',
          questionIndex: 0,
          value: { kind: 'text', text: 'a' },
        }),
      /not owned/,
    );

    db.close();
  });

  it('reloads answers with their statuses after the database is closed and reopened', async () => {
    const directory = mkdtempSync(join(tmpdir(), 'eduguide-practice-'));
    const path = join(directory, 'test.db');

    const first = createTestDatabase(path);
    await runMigrations(first);
    await createPracticeAttempt(first, 'account-1', {
      id: 'attempt-1',
      practiceSetId: 'practice_set_algebra',
      practiceSetTitle: 'Algebra warm-up',
      startedAt: '2026-12-17T10:00:00.000Z',
    });
    await upsertPendingAnswer(first, 'account-1', {
      attemptId: 'attempt-1',
      questionId: 'question-saved',
      questionIndex: 0,
      value: { kind: 'choice', choiceId: 'choice-a' },
    });
    await markAnswerSaved(first, 'account-1', {
      attemptId: 'attempt-1',
      questionId: 'question-saved',
      value: { kind: 'choice', choiceId: 'choice-a' },
      savedAt: '2026-12-17T10:00:05.000Z',
    });
    await upsertPendingAnswer(first, 'account-1', {
      attemptId: 'attempt-1',
      questionId: 'question-pending',
      questionIndex: 1,
      value: { kind: 'text', text: 'still typing' },
    });
    await upsertPendingAnswer(first, 'account-1', {
      attemptId: 'attempt-1',
      questionId: 'question-failed',
      questionIndex: 2,
      value: { kind: 'text', text: 'offline' },
    });
    await markAnswerFailed(first, 'account-1', {
      attemptId: 'attempt-1',
      questionId: 'question-failed',
      value: { kind: 'text', text: 'offline' },
      message: 'The LMS is unreachable.',
    });
    first.close();

    const second = createTestDatabase(path);
    await runMigrations(second);
    const answers = await listAnswersForAttempt(second, 'account-1', 'attempt-1');

    assert.deepEqual(
      answers.map((answer) => [answer.questionId, answer.status]),
      [
        ['question-saved', 'saved'],
        ['question-pending', 'pending'],
        ['question-failed', 'failed'],
      ],
    );
    assert.deepEqual(answers[0].value, { kind: 'choice', choiceId: 'choice-a' });
    assert.equal(answers[0].savedAt, '2026-12-17T10:00:05.000Z');
    assert.deepEqual(answers[1].value, { kind: 'text', text: 'still typing' });
    assert.equal(answers[2].errorMessage, 'The LMS is unreachable.');
    second.close();
  });

  it('cascades answers when the attempt is deleted', async () => {
    const db = await setup();
    await upsertPendingAnswer(db, 'account-1', {
      attemptId: 'attempt-1',
      questionId: 'question-1',
      questionIndex: 0,
      value: { kind: 'text', text: 'a' },
    });

    await db.runAsync('DELETE FROM practice_attempts WHERE id = ?', ['attempt-1']);

    const count = await db.getFirstAsync<{ count: number }>(
      'SELECT COUNT(*) AS count FROM practice_answers',
    );
    assert.equal(count?.count, 0);

    db.close();
  });
});
