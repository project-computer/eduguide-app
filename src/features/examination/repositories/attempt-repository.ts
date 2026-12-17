/**
 * Account-scoped persistence for examination attempts.
 *
 * Every read and write filters on `account_id`; an attempt id from another
 * account is indistinguishable from a missing one. The result is stored as
 * validated JSON so a corrupt row is never rendered as a success.
 */

import type { SqliteDatabase } from '@/database/types';

import type { StoredAttempt, StoredAttemptStatus } from '../models';
import { parseStoredResult, serializeStoredResult } from '../models';
import type { AttemptResult, OfflineAnsweringPolicy } from '../types';

interface AttemptRow {
  id: string;
  account_id: string;
  examination_id: string;
  examination_title: string;
  status: string;
  started_at: string;
  expires_at: string;
  server_time: string;
  device_time_ms: number;
  offline_answering: string;
  submission_id: string | null;
  revision: number;
  result_json: string | null;
  updated_at: string;
}

const attemptColumns = `id, account_id, examination_id, examination_title, status, started_at,
  expires_at, server_time, device_time_ms, offline_answering, submission_id, revision,
  result_json, updated_at`;

const toOfflinePolicy = (value: string): OfflineAnsweringPolicy =>
  value === 'allowed' ? 'allowed' : 'forbidden';

const toStatus = (value: string): StoredAttemptStatus => {
  switch (value) {
    case 'submission_pending':
    case 'submitted':
    case 'expired':
      return value;
    default:
      return 'in_progress';
  }
};

const mapAttemptRow = (row: AttemptRow): StoredAttempt => ({
  id: row.id,
  accountId: row.account_id,
  examinationId: row.examination_id,
  examinationTitle: row.examination_title,
  status: toStatus(row.status),
  startedAt: row.started_at,
  expiresAt: row.expires_at,
  serverTime: row.server_time,
  deviceTimeMs: row.device_time_ms,
  offlineAnswering: toOfflinePolicy(row.offline_answering),
  submissionId: row.submission_id,
  revision: row.revision,
  result: parseStoredResult(row.result_json),
  updatedAt: row.updated_at,
});

export type SaveAttemptInput = {
  id: string;
  examinationId: string;
  examinationTitle: string;
  status: StoredAttemptStatus;
  startedAt: string;
  expiresAt: string;
  serverTime: string;
  deviceTimeMs: number;
  offlineAnswering: OfflineAnsweringPolicy;
  submissionId?: string | null;
  revision: number;
  result?: AttemptResult | null;
  updatedAt?: string;
};

export const saveAttempt = async (
  db: SqliteDatabase,
  accountId: string,
  input: SaveAttemptInput,
): Promise<StoredAttempt> => {
  const existing = await db.getFirstAsync<{ account_id: string }>(
    'SELECT account_id FROM examination_attempts WHERE id = ?',
    [input.id],
  );
  if (existing && existing.account_id !== accountId) {
    throw new Error(`Attempt ${input.id} belongs to another account`);
  }

  const updatedAt = input.updatedAt ?? new Date().toISOString();
  await db.runAsync(
    `INSERT INTO examination_attempts (
       id, account_id, examination_id, examination_title, status, started_at, expires_at,
       server_time, device_time_ms, offline_answering, submission_id, revision, result_json,
       updated_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT (id) DO UPDATE SET
       examination_id = excluded.examination_id,
       examination_title = excluded.examination_title,
       status = excluded.status,
       started_at = excluded.started_at,
       expires_at = excluded.expires_at,
       server_time = excluded.server_time,
       device_time_ms = excluded.device_time_ms,
       offline_answering = excluded.offline_answering,
       submission_id = excluded.submission_id,
       revision = excluded.revision,
       result_json = excluded.result_json,
       updated_at = excluded.updated_at
     WHERE examination_attempts.account_id = excluded.account_id`,
    [
      input.id,
      accountId,
      input.examinationId,
      input.examinationTitle,
      input.status,
      input.startedAt,
      input.expiresAt,
      input.serverTime,
      input.deviceTimeMs,
      input.offlineAnswering,
      input.submissionId ?? null,
      input.revision,
      serializeStoredResult(input.result ?? null),
      updatedAt,
    ],
  );

  const attempt = await getAttempt(db, accountId, input.id);
  if (attempt === null) {
    throw new Error(`Attempt ${input.id} was not found after save`);
  }
  return attempt;
};

export const getAttempt = async (
  db: SqliteDatabase,
  accountId: string,
  attemptId: string,
): Promise<StoredAttempt | null> => {
  const row = await db.getFirstAsync<AttemptRow>(
    `SELECT ${attemptColumns} FROM examination_attempts WHERE id = ? AND account_id = ?`,
    [attemptId, accountId],
  );
  return row ? mapAttemptRow(row) : null;
};

export const getLatestAttemptForExamination = async (
  db: SqliteDatabase,
  accountId: string,
  examinationId: string,
): Promise<StoredAttempt | null> => {
  const row = await db.getFirstAsync<AttemptRow>(
    `SELECT ${attemptColumns} FROM examination_attempts
     WHERE account_id = ? AND examination_id = ?
     ORDER BY updated_at DESC, rowid DESC LIMIT 1`,
    [accountId, examinationId],
  );
  return row ? mapAttemptRow(row) : null;
};

/** Unfinished attempts, newest first, for recovery on app start. */
export const listRecoverableAttempts = async (
  db: SqliteDatabase,
  accountId: string,
): Promise<StoredAttempt[]> => {
  const rows = await db.getAllAsync<AttemptRow>(
    `SELECT ${attemptColumns} FROM examination_attempts
     WHERE account_id = ? AND status IN ('in_progress', 'submission_pending')
     ORDER BY updated_at DESC, rowid DESC`,
    [accountId],
  );
  return rows.map(mapAttemptRow);
};

export const updateAttemptStatus = async (
  db: SqliteDatabase,
  accountId: string,
  attemptId: string,
  status: StoredAttemptStatus,
): Promise<boolean> => {
  const result = await db.runAsync(
    'UPDATE examination_attempts SET status = ?, updated_at = ? WHERE id = ? AND account_id = ?',
    [status, new Date().toISOString(), attemptId, accountId],
  );
  return result.changes > 0;
};

export const recordServerTime = async (
  db: SqliteDatabase,
  accountId: string,
  attemptId: string,
  serverTime: string,
  deviceTimeMs: number,
): Promise<boolean> => {
  const result = await db.runAsync(
    `UPDATE examination_attempts
     SET server_time = ?, device_time_ms = ?, updated_at = ?
     WHERE id = ? AND account_id = ?`,
    [serverTime, deviceTimeMs, new Date().toISOString(), attemptId, accountId],
  );
  return result.changes > 0;
};

export const recordSubmission = async (
  db: SqliteDatabase,
  accountId: string,
  attemptId: string,
  submissionId: string,
): Promise<boolean> => {
  const result = await db.runAsync(
    `UPDATE examination_attempts
     SET submission_id = ?, status = 'submission_pending', updated_at = ?
     WHERE id = ? AND account_id = ?`,
    [submissionId, new Date().toISOString(), attemptId, accountId],
  );
  return result.changes > 0;
};

/**
 * Stores the authoritative result and derives the local status from it - never
 * from what the UI hopes happened.
 */
export const recordAttemptResult = async (
  db: SqliteDatabase,
  accountId: string,
  attemptId: string,
  result: AttemptResult,
  deviceTimeMs: number,
): Promise<StoredAttempt | null> => {
  const status: StoredAttemptStatus =
    result.status === 'submitted' || result.status === 'pending_grading'
      ? 'submitted'
      : 'expired';
  await db.runAsync(
    `UPDATE examination_attempts
     SET result_json = ?, status = ?, server_time = ?, device_time_ms = ?, updated_at = ?
     WHERE id = ? AND account_id = ?`,
    [
      serializeStoredResult(result),
      status,
      result.serverTime,
      deviceTimeMs,
      new Date().toISOString(),
      attemptId,
      accountId,
    ],
  );
  return getAttempt(db, accountId, attemptId);
};

export const deleteAttempt = async (
  db: SqliteDatabase,
  accountId: string,
  attemptId: string,
): Promise<boolean> => {
  const result = await db.runAsync(
    'DELETE FROM examination_attempts WHERE id = ? AND account_id = ?',
    [attemptId, accountId],
  );
  return result.changes > 0;
};
