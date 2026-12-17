/**
 * Local persistence shapes for an examination attempt.
 *
 * Rows are always account-scoped: the repository filters by the signed-in
 * account id, and the migration cascades answers when an attempt is deleted.
 */

import { z } from 'zod';

import type {
  AnswerSaveState,
  AnswerValue,
  AttemptResult,
  OfflineAnsweringPolicy,
} from './types';

export type StoredAttemptStatus = 'in_progress' | 'submission_pending' | 'submitted' | 'expired';

/**
 * Validation for the result JSON read back from SQLite. A corrupt row is
 * treated as "no result" rather than being rendered as a success.
 */
export const attemptResultSchema: z.ZodType<AttemptResult> = z.object({
  attemptId: z.string().min(1),
  examinationId: z.string().min(1),
  submissionId: z.string().min(1),
  status: z.enum(['submitted', 'pending_grading', 'expired', 'invalid']),
  score: z.number().nullable(),
  maxScore: z.number().nullable(),
  passed: z.boolean().nullable(),
  message: z.string().nullable(),
  submittedAt: z.string().nullable(),
  serverTime: z.string().min(1),
});

export type StoredAttempt = {
  id: string;
  accountId: string;
  examinationId: string;
  examinationTitle: string;
  status: StoredAttemptStatus;
  startedAt: string;
  expiresAt: string;
  /** Server timestamp of the last response that touched this attempt. */
  serverTime: string;
  /** Device epoch milliseconds when `serverTime` was captured. */
  deviceTimeMs: number;
  offlineAnswering: OfflineAnsweringPolicy;
  submissionId: string | null;
  revision: number;
  result: AttemptResult | null;
  updatedAt: string;
};

export type StoredAnswer = {
  attemptId: string;
  accountId: string;
  questionId: string;
  answer: AnswerValue | null;
  revision: number;
  saveState: AnswerSaveState;
  operationId: string | null;
  updatedAt: string;
};

export const parseStoredResult = (raw: string | null): AttemptResult | null => {
  if (raw === null || raw.length === 0) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  const result = attemptResultSchema.safeParse(parsed);
  return result.success ? result.data : null;
};

export const serializeStoredResult = (result: AttemptResult | null): string | null =>
  result === null ? null : JSON.stringify(result);
