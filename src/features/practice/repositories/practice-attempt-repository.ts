import type { SqliteDatabase } from '@/database/types';

import type { PracticeResult } from '../api/types';
import type { PracticeAttemptRecord } from '../models';

export interface CreatePracticeAttemptInput {
  id: string;
  practiceSetId: string;
  practiceSetTitle: string;
  startedAt: string;
}

interface PracticeAttemptRow {
  id: string;
  account_id: string;
  practice_set_id: string;
  practice_set_title: string;
  status: string;
  started_at: string;
  updated_at: string;
  completed_at: string | null;
  score: number | null;
  max_score: number | null;
  correct_count: number | null;
  question_count: number | null;
}

const ATTEMPT_COLUMNS = `
  id, account_id, practice_set_id, practice_set_title, status, started_at, updated_at,
  completed_at, score, max_score, correct_count, question_count
`;

const now = (): string => new Date().toISOString();

const toResult = (row: PracticeAttemptRow): PracticeResult | null =>
  row.completed_at === null ||
  row.score === null ||
  row.max_score === null ||
  row.correct_count === null ||
  row.question_count === null
    ? null
    : {
        attemptId: row.id,
        score: row.score,
        maxScore: row.max_score,
        correctCount: row.correct_count,
        questionCount: row.question_count,
        completedAt: row.completed_at,
      };

const mapAttemptRow = (row: PracticeAttemptRow): PracticeAttemptRecord => ({
  id: row.id,
  accountId: row.account_id,
  practiceSetId: row.practice_set_id,
  practiceSetTitle: row.practice_set_title,
  status: row.status === 'completed' ? 'completed' : 'in-progress',
  startedAt: row.started_at,
  updatedAt: row.updated_at,
  completedAt: row.completed_at,
  result: toResult(row),
});

const selectAttempt = async (
  db: SqliteDatabase,
  accountId: string,
  attemptId: string,
): Promise<PracticeAttemptRecord | null> => {
  const row = await db.getFirstAsync<PracticeAttemptRow>(
    `SELECT ${ATTEMPT_COLUMNS} FROM practice_attempts WHERE id = ? AND account_id = ?`,
    [attemptId, accountId],
  );
  return row ? mapAttemptRow(row) : null;
};

export const createPracticeAttempt = async (
  db: SqliteDatabase,
  accountId: string,
  input: CreatePracticeAttemptInput,
): Promise<PracticeAttemptRecord> => {
  const timestamp = now();
  await db.runAsync(
    `INSERT INTO practice_attempts
       (id, account_id, practice_set_id, practice_set_title, status, started_at, updated_at)
     VALUES (?, ?, ?, ?, 'in-progress', ?, ?)`,
    [input.id, accountId, input.practiceSetId, input.practiceSetTitle, input.startedAt, timestamp],
  );
  const attempt = await selectAttempt(db, accountId, input.id);
  if (!attempt) {
    throw new Error(`Practice attempt ${input.id} was not found after insert`);
  }
  return attempt;
};

export const getPracticeAttempt = async (
  db: SqliteDatabase,
  accountId: string,
  attemptId: string,
): Promise<PracticeAttemptRecord | null> => selectAttempt(db, accountId, attemptId);

export const findActivePracticeAttempt = async (
  db: SqliteDatabase,
  accountId: string,
  practiceSetId: string,
): Promise<PracticeAttemptRecord | null> => {
  const row = await db.getFirstAsync<PracticeAttemptRow>(
    `SELECT ${ATTEMPT_COLUMNS}
     FROM practice_attempts
     WHERE account_id = ? AND practice_set_id = ? AND status = 'in-progress'
     ORDER BY started_at DESC, rowid DESC
     LIMIT 1`,
    [accountId, practiceSetId],
  );
  return row ? mapAttemptRow(row) : null;
};

export const listPracticeAttempts = async (
  db: SqliteDatabase,
  accountId: string,
  practiceSetId?: string,
): Promise<PracticeAttemptRecord[]> => {
  const rows =
    practiceSetId === undefined
      ? await db.getAllAsync<PracticeAttemptRow>(
          `SELECT ${ATTEMPT_COLUMNS}
           FROM practice_attempts
           WHERE account_id = ?
           ORDER BY started_at DESC, rowid DESC`,
          [accountId],
        )
      : await db.getAllAsync<PracticeAttemptRow>(
          `SELECT ${ATTEMPT_COLUMNS}
           FROM practice_attempts
           WHERE account_id = ? AND practice_set_id = ?
           ORDER BY started_at DESC, rowid DESC`,
          [accountId, practiceSetId],
        );
  return rows.map(mapAttemptRow);
};

/** Stores the LMS result; the LMS stays the owner of grading. */
export const completePracticeAttempt = async (
  db: SqliteDatabase,
  accountId: string,
  attemptId: string,
  result: PracticeResult,
): Promise<PracticeAttemptRecord | null> => {
  const outcome = await db.runAsync(
    `UPDATE practice_attempts
     SET status = 'completed',
         completed_at = ?,
         score = ?,
         max_score = ?,
         correct_count = ?,
         question_count = ?,
         updated_at = ?
     WHERE id = ? AND account_id = ?`,
    [
      result.completedAt,
      result.score,
      result.maxScore,
      result.correctCount,
      result.questionCount,
      now(),
      attemptId,
      accountId,
    ],
  );
  return outcome.changes === 0 ? null : selectAttempt(db, accountId, attemptId);
};

export const deletePracticeAttempt = async (
  db: SqliteDatabase,
  accountId: string,
  attemptId: string,
): Promise<boolean> => {
  const result = await db.runAsync('DELETE FROM practice_attempts WHERE id = ? AND account_id = ?', [
    attemptId,
    accountId,
  ]);
  return result.changes > 0;
};
