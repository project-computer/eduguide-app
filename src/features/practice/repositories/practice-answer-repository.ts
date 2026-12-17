import type { SqliteDatabase } from '@/database/types';

import type { PracticeAnswerValue } from '../api/types';
import type { PracticeAnswerRecord } from '../models';

export interface UpsertPendingAnswerInput {
  attemptId: string;
  questionId: string;
  questionIndex: number;
  value: PracticeAnswerValue;
}

export interface MarkAnswerSavedInput {
  attemptId: string;
  questionId: string;
  value: PracticeAnswerValue;
  savedAt: string;
}

export interface MarkAnswerFailedInput {
  attemptId: string;
  questionId: string;
  value: PracticeAnswerValue;
  message: string;
}

interface PracticeAnswerRow {
  attempt_id: string;
  question_id: string;
  question_index: number;
  value_kind: string;
  choice_id: string | null;
  text_value: string | null;
  status: string;
  updated_at: string;
  saved_at: string | null;
  error_message: string | null;
}

const ANSWER_COLUMNS = `
  a.attempt_id, a.question_id, a.question_index, a.value_kind, a.choice_id, a.text_value,
  a.status, a.updated_at, a.saved_at, a.error_message
`;

const now = (): string => new Date().toISOString();

type ValueParams = [kind: 'choice' | 'text', choiceId: string | null, text: string | null];

const valueParams = (value: PracticeAnswerValue): ValueParams =>
  value.kind === 'choice' ? ['choice', value.choiceId, null] : ['text', null, value.text];

const toValue = (row: PracticeAnswerRow): PracticeAnswerValue => {
  if (row.value_kind === 'choice' && row.choice_id !== null) {
    return { kind: 'choice', choiceId: row.choice_id };
  }
  if (row.value_kind === 'text' && row.text_value !== null) {
    return { kind: 'text', text: row.text_value };
  }
  throw new Error(`Practice answer ${row.question_id} has an unreadable value`);
};

const mapAnswerRow = (row: PracticeAnswerRow): PracticeAnswerRecord => ({
  attemptId: row.attempt_id,
  questionId: row.question_id,
  questionIndex: row.question_index,
  value: toValue(row),
  status: row.status === 'saved' ? 'saved' : row.status === 'failed' ? 'failed' : 'pending',
  updatedAt: row.updated_at,
  savedAt: row.saved_at,
  errorMessage: row.error_message,
});

/**
 * Writes the answer locally as `pending` before any network call. The LMS is
 * never written first: a lost connection leaves an honest pending row behind.
 */
export const upsertPendingAnswer = async (
  db: SqliteDatabase,
  accountId: string,
  input: UpsertPendingAnswerInput,
): Promise<PracticeAnswerRecord> => {
  const attempt = await db.getFirstAsync<{ id: string }>(
    'SELECT id FROM practice_attempts WHERE id = ? AND account_id = ?',
    [input.attemptId, accountId],
  );
  if (!attempt) {
    throw new Error(`Practice attempt ${input.attemptId} is not owned by account ${accountId}`);
  }

  const [kind, choiceId, text] = valueParams(input.value);
  await db.runAsync(
    `INSERT INTO practice_answers
       (attempt_id, question_id, question_index, value_kind, choice_id, text_value, status, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, 'pending', ?)
     ON CONFLICT (attempt_id, question_id) DO UPDATE SET
       question_index = excluded.question_index,
       value_kind = excluded.value_kind,
       choice_id = excluded.choice_id,
       text_value = excluded.text_value,
       status = 'pending',
       updated_at = excluded.updated_at,
       saved_at = NULL,
       error_message = NULL`,
    [input.attemptId, input.questionId, input.questionIndex, kind, choiceId, text, now()],
  );

  const answer = await getAnswer(db, accountId, input.attemptId, input.questionId);
  if (!answer) {
    throw new Error(`Practice answer ${input.questionId} was not found after upsert`);
  }
  return answer;
};

/**
 * Marks the answer saved only when the stored value is still the one the LMS
 * acknowledged, so a stale acknowledgement can never overwrite a newer edit.
 */
export const markAnswerSaved = async (
  db: SqliteDatabase,
  accountId: string,
  input: MarkAnswerSavedInput,
): Promise<boolean> => {
  const [kind, choiceId, text] = valueParams(input.value);
  const outcome = await db.runAsync(
    `UPDATE practice_answers
     SET status = 'saved', saved_at = ?, error_message = NULL, updated_at = ?
     WHERE attempt_id = ? AND question_id = ?
       AND value_kind = ? AND choice_id IS ? AND text_value IS ?
       AND EXISTS (
         SELECT 1 FROM practice_attempts a
         WHERE a.id = practice_answers.attempt_id AND a.account_id = ?
       )`,
    [input.savedAt, now(), input.attemptId, input.questionId, kind, choiceId, text, accountId],
  );
  return outcome.changes > 0;
};

/** Records a failed save for the exact value that failed; never marks it saved. */
export const markAnswerFailed = async (
  db: SqliteDatabase,
  accountId: string,
  input: MarkAnswerFailedInput,
): Promise<boolean> => {
  const [kind, choiceId, text] = valueParams(input.value);
  const outcome = await db.runAsync(
    `UPDATE practice_answers
     SET status = 'failed', saved_at = NULL, error_message = ?, updated_at = ?
     WHERE attempt_id = ? AND question_id = ?
       AND value_kind = ? AND choice_id IS ? AND text_value IS ?
       AND EXISTS (
         SELECT 1 FROM practice_attempts a
         WHERE a.id = practice_answers.attempt_id AND a.account_id = ?
       )`,
    [input.message, now(), input.attemptId, input.questionId, kind, choiceId, text, accountId],
  );
  return outcome.changes > 0;
};

export const getAnswer = async (
  db: SqliteDatabase,
  accountId: string,
  attemptId: string,
  questionId: string,
): Promise<PracticeAnswerRecord | null> => {
  const row = await db.getFirstAsync<PracticeAnswerRow>(
    `SELECT ${ANSWER_COLUMNS}
     FROM practice_answers a
     JOIN practice_attempts p ON p.id = a.attempt_id
     WHERE a.attempt_id = ? AND a.question_id = ? AND p.account_id = ?`,
    [attemptId, questionId, accountId],
  );
  return row ? mapAnswerRow(row) : null;
};

export const listAnswersForAttempt = async (
  db: SqliteDatabase,
  accountId: string,
  attemptId: string,
): Promise<PracticeAnswerRecord[]> => {
  const rows = await db.getAllAsync<PracticeAnswerRow>(
    `SELECT ${ANSWER_COLUMNS}
     FROM practice_answers a
     JOIN practice_attempts p ON p.id = a.attempt_id
     WHERE a.attempt_id = ? AND p.account_id = ?
     ORDER BY a.question_index ASC, a.question_id ASC`,
    [attemptId, accountId],
  );
  return rows.map(mapAnswerRow);
};
