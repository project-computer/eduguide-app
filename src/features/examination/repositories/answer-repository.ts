/**
 * Account-scoped persistence for examination answers.
 *
 * An answer row is the local outbox entry as well: a `pending` row keeps the
 * operation id and revision that must be reused when the save is retried, and
 * a `saved` row keeps the server's acknowledged revision. Answers are only
 * accepted for an attempt owned by the same account.
 */

import type { SqliteDatabase } from '@/database/types';

import { parseAnswerValue, serializeAnswerValue } from '../answers';
import type { StoredAnswer } from '../models';
import type { AnswerSaveState, AnswerValue } from '../types';

interface AnswerRow {
  attempt_id: string;
  account_id: string;
  question_id: string;
  answer_json: string | null;
  revision: number;
  save_state: string;
  operation_id: string | null;
  updated_at: string;
}

const answerColumns =
  'attempt_id, account_id, question_id, answer_json, revision, save_state, operation_id, updated_at';

const toSaveState = (value: string): AnswerSaveState => {
  switch (value) {
    case 'saved':
    case 'failed':
      return value;
    default:
      return 'pending';
  }
};

const mapAnswerRow = (row: AnswerRow): StoredAnswer => ({
  attemptId: row.attempt_id,
  accountId: row.account_id,
  questionId: row.question_id,
  answer: parseAnswerValue(row.answer_json),
  revision: row.revision,
  saveState: toSaveState(row.save_state),
  operationId: row.operation_id,
  updatedAt: row.updated_at,
});

const assertAttemptOwned = async (
  db: SqliteDatabase,
  accountId: string,
  attemptId: string,
): Promise<void> => {
  const attempt = await db.getFirstAsync<{ id: string }>(
    'SELECT id FROM examination_attempts WHERE id = ? AND account_id = ?',
    [attemptId, accountId],
  );
  if (attempt === null) {
    throw new Error(`Attempt ${attemptId} is not owned by account ${accountId}`);
  }
};

export type SaveAnswerRowInput = {
  attemptId: string;
  questionId: string;
  answer: AnswerValue | null;
  revision: number;
  saveState: AnswerSaveState;
  operationId: string | null;
  updatedAt?: string;
};

/** Upserts the answer row, keeping one operation per question. */
export const saveAnswer = async (
  db: SqliteDatabase,
  accountId: string,
  input: SaveAnswerRowInput,
): Promise<StoredAnswer> => {
  await assertAttemptOwned(db, accountId, input.attemptId);
  await db.runAsync(
    `INSERT INTO examination_answers (
       attempt_id, account_id, question_id, answer_json, revision, save_state, operation_id,
       updated_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT (attempt_id, question_id) DO UPDATE SET
       answer_json = excluded.answer_json,
       revision = excluded.revision,
       save_state = excluded.save_state,
       operation_id = excluded.operation_id,
       updated_at = excluded.updated_at
     WHERE examination_answers.account_id = excluded.account_id`,
    [
      input.attemptId,
      accountId,
      input.questionId,
      serializeAnswerValue(input.answer),
      input.revision,
      input.saveState,
      input.operationId,
      input.updatedAt ?? new Date().toISOString(),
    ],
  );
  const answer = await getAnswer(db, accountId, input.attemptId, input.questionId);
  if (answer === null) {
    throw new Error(`Answer for question ${input.questionId} was not found after save`);
  }
  return answer;
};

export const getAnswer = async (
  db: SqliteDatabase,
  accountId: string,
  attemptId: string,
  questionId: string,
): Promise<StoredAnswer | null> => {
  const row = await db.getFirstAsync<AnswerRow>(
    `SELECT ${answerColumns} FROM examination_answers
     WHERE attempt_id = ? AND question_id = ? AND account_id = ?`,
    [attemptId, questionId, accountId],
  );
  return row ? mapAnswerRow(row) : null;
};

export const listAnswers = async (
  db: SqliteDatabase,
  accountId: string,
  attemptId: string,
): Promise<StoredAnswer[]> => {
  const rows = await db.getAllAsync<AnswerRow>(
    `SELECT ${answerColumns} FROM examination_answers
     WHERE attempt_id = ? AND account_id = ?
     ORDER BY updated_at ASC, rowid ASC`,
    [attemptId, accountId],
  );
  return rows.map(mapAnswerRow);
};

/** Rows whose operation still has to reach the LMS, oldest first. */
export const listPendingAnswers = async (
  db: SqliteDatabase,
  accountId: string,
  attemptId?: string,
): Promise<StoredAnswer[]> => {
  const rows = await db.getAllAsync<AnswerRow>(
    `SELECT ${answerColumns} FROM examination_answers
     WHERE account_id = ? AND save_state = 'pending'
       ${attemptId === undefined ? '' : 'AND attempt_id = ?'}
     ORDER BY updated_at ASC, rowid ASC`,
    attemptId === undefined ? [accountId] : [accountId, attemptId],
  );
  return rows.map(mapAnswerRow);
};

export const markAnswerSaved = async (
  db: SqliteDatabase,
  accountId: string,
  input: {
    attemptId: string;
    questionId: string;
    operationId: string;
    answer: AnswerValue | null;
    revision: number;
  },
): Promise<StoredAnswer | null> => {
  const result = await db.runAsync(
    `UPDATE examination_answers
     SET answer_json = ?, revision = ?, save_state = 'saved', updated_at = ?
     WHERE attempt_id = ? AND question_id = ? AND account_id = ? AND operation_id = ?`,
    [
      serializeAnswerValue(input.answer),
      input.revision,
      new Date().toISOString(),
      input.attemptId,
      input.questionId,
      accountId,
      input.operationId,
    ],
  );
  return result.changes > 0
    ? getAnswer(db, accountId, input.attemptId, input.questionId)
    : null;
};

export const markAnswerFailed = async (
  db: SqliteDatabase,
  accountId: string,
  attemptId: string,
  questionId: string,
  operationId: string,
): Promise<StoredAnswer | null> => {
  const result = await db.runAsync(
    `UPDATE examination_answers
     SET save_state = 'failed', updated_at = ?
     WHERE attempt_id = ? AND question_id = ? AND account_id = ? AND operation_id = ?`,
    [new Date().toISOString(), attemptId, questionId, accountId, operationId],
  );
  return result.changes > 0 ? getAnswer(db, accountId, attemptId, questionId) : null;
};

/** Puts a failed answer back in the outbox without changing its operation. */
export const requeueAnswer = async (
  db: SqliteDatabase,
  accountId: string,
  attemptId: string,
  questionId: string,
): Promise<StoredAnswer | null> => {
  const result = await db.runAsync(
    `UPDATE examination_answers
     SET save_state = 'pending', updated_at = ?
     WHERE attempt_id = ? AND question_id = ? AND account_id = ?
       AND save_state IN ('pending', 'failed')`,
    [new Date().toISOString(), attemptId, questionId, accountId],
  );
  return result.changes > 0 ? getAnswer(db, accountId, attemptId, questionId) : null;
};

export const deleteAnswer = async (
  db: SqliteDatabase,
  accountId: string,
  attemptId: string,
  questionId: string,
): Promise<boolean> => {
  const result = await db.runAsync(
    'DELETE FROM examination_answers WHERE attempt_id = ? AND question_id = ? AND account_id = ?',
    [attemptId, questionId, accountId],
  );
  return result.changes > 0;
};
