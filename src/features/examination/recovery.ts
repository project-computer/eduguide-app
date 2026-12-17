/**
 * Attempt recovery after a restart or a connectivity drop.
 *
 * Recovery reads only from the local, account-scoped store: the attempt, its
 * last acknowledged answers and the operations that were still pending when
 * the app closed. The caller re-sends the pending operations with their
 * original operation ids, so recovery can never duplicate an answer.
 */

import type { SqliteDatabase } from '@/database/types';

import type { StoredAnswer, StoredAttempt } from './models';
import {
  getAttempt,
  getLatestAttemptForExamination,
  listRecoverableAttempts,
} from './repositories/attempt-repository';
import { listAnswers, listPendingAnswers } from './repositories/answer-repository';

export type RecoveredAttempt = {
  attempt: StoredAttempt;
  answers: StoredAnswer[];
  /** Pending operations to replay, in their original order. */
  pendingAnswers: StoredAnswer[];
};

export const recoverAttempt = async (
  db: SqliteDatabase,
  accountId: string,
  attemptId: string,
): Promise<RecoveredAttempt | null> => {
  const attempt = await getAttempt(db, accountId, attemptId);
  if (attempt === null) return null;
  const answers = await listAnswers(db, accountId, attemptId);
  const pendingAnswers = answers.filter((answer) => answer.saveState === 'pending');
  return { attempt, answers, pendingAnswers };
};

export const recoverLatestAttempt = async (
  db: SqliteDatabase,
  accountId: string,
): Promise<RecoveredAttempt | null> => {
  const attempts = await listRecoverableAttempts(db, accountId);
  const latest = attempts.at(0);
  return latest === undefined ? null : recoverAttempt(db, accountId, latest.id);
};

export const recoverAttemptForExamination = async (
  db: SqliteDatabase,
  accountId: string,
  examinationId: string,
): Promise<RecoveredAttempt | null> => {
  const attempt = await getLatestAttemptForExamination(db, accountId, examinationId);
  if (attempt === null) return null;
  if (attempt.status !== 'in_progress' && attempt.status !== 'submission_pending') return null;
  return recoverAttempt(db, accountId, attempt.id);
};

/** Re-queues a failed operation so a user-initiated retry reuses its id. */
export const pendingOperationIds = (recovered: RecoveredAttempt): string[] =>
  recovered.pendingAnswers
    .map((answer) => answer.operationId)
    .filter((operationId): operationId is string => operationId !== null);

/**
 * Puts every unacknowledged operation (pending or failed) back in the outbox
 * after a restart. The operation ids and revisions are untouched, so replaying
 * them cannot duplicate an answer.
 */
export const requeueAttemptOperations = async (
  db: SqliteDatabase,
  accountId: string,
  attemptId: string,
): Promise<StoredAnswer[]> => {
  await db.runAsync(
    `UPDATE examination_answers
     SET save_state = 'pending', updated_at = ?
     WHERE account_id = ? AND attempt_id = ? AND save_state IN ('pending', 'failed')`,
    [new Date().toISOString(), accountId, attemptId],
  );
  const answers = await listAnswers(db, accountId, attemptId);
  return answers.filter((answer) => answer.saveState === 'pending');
};

export { listPendingAnswers };
