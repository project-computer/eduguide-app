/**
 * Idempotent examination writes.
 *
 * Every answer update gets a client-generated operation id and a revision. The
 * operation is created once, stored with the pending answer, and reused
 * verbatim when the save is retried - the LMS deduplicates on the operation id,
 * so a retry can never create a duplicate answer. Submission works the same way
 * with a submission id: a repeated submit returns the same authoritative
 * result instead of a second submission.
 */

import type { AcknowledgedAnswer, AnswerAck, AnswerValue, AttemptResult } from './types';

export type OperationDeps = {
  generateId: () => string;
  now: () => number;
};

export type AnswerOperation = {
  operationId: string;
  attemptId: string;
  questionId: string;
  answer: AnswerValue;
  revision: number;
  createdAt: string;
};

export type AnswerOperationInput = {
  attemptId: string;
  questionId: string;
  answer: AnswerValue;
  /**
   * Latest revision known for this question - including an unacknowledged
   * pending operation, so two quick edits never share a revision.
   */
  baseRevision: number;
};

export const createAnswerOperation = (
  input: AnswerOperationInput,
  { generateId, now }: OperationDeps,
): AnswerOperation => ({
  operationId: `answer:${input.attemptId}:${input.questionId}:${generateId()}`,
  attemptId: input.attemptId,
  questionId: input.questionId,
  answer: input.answer,
  revision: input.baseRevision + 1,
  createdAt: new Date(now()).toISOString(),
});

export type SubmissionOperation = {
  submissionId: string;
  attemptId: string;
  createdAt: string;
};

export const createSubmissionOperation = (
  attemptId: string,
  { generateId, now }: OperationDeps,
): SubmissionOperation => ({
  submissionId: `submit:${attemptId}:${generateId()}`,
  attemptId,
  createdAt: new Date(now()).toISOString(),
});

/**
 * Returns the submission already stored for the attempt, or creates the one
 * and only submission id. A repeated submit must reuse it so the LMS can
 * answer with the same authoritative result.
 */
export const ensureSubmissionOperation = (
  attemptId: string,
  existingSubmissionId: string | null,
  deps: OperationDeps,
): SubmissionOperation =>
  existingSubmissionId === null
    ? createSubmissionOperation(attemptId, deps)
    : {
        submissionId: existingSubmissionId,
        attemptId,
        createdAt: new Date(deps.now()).toISOString(),
      };

const timestampMs = (value: string): number => {
  const parsed = Date.parse(value);
  return Number.isNaN(parsed) ? 0 : parsed;
};

/**
 * Applies an answer acknowledgement without ever moving the local state
 * backwards. The server is authoritative for the revision, but a late reply to
 * an older operation must not overwrite a newer acknowledged answer.
 */
export const mergeAnswerAck = (
  current: AcknowledgedAnswer | null,
  incoming: AnswerAck,
): AcknowledgedAnswer => {
  const next: AcknowledgedAnswer = {
    questionId: incoming.questionId,
    answer: incoming.answer,
    revision: incoming.revision,
    savedAt: incoming.savedAt,
  };
  if (current === null) return next;
  if (current.questionId !== next.questionId) return next;
  return next.revision >= current.revision ? next : current;
};

/**
 * Reconciles a repeated submit response. The same submission id must always
 * resolve to the same authoritative result; when the server sends a newer
 * snapshot of that submission (grading finished) the newer server time wins.
 */
export const reconcileAttemptResult = (
  current: AttemptResult | null,
  incoming: AttemptResult,
): AttemptResult => {
  if (current === null) return incoming;
  if (current.submissionId !== incoming.submissionId) return incoming;
  return timestampMs(incoming.serverTime) >= timestampMs(current.serverTime) ? incoming : current;
};

/** A result that still needs the server to finish grading. */
export const isResultPending = (result: AttemptResult | null): boolean =>
  result !== null && result.status === 'pending_grading';

/** A result that authoritatively ends the attempt, whatever the device thinks. */
export const isResultFinal = (result: AttemptResult | null): boolean =>
  result !== null && (result.status === 'submitted' || result.status === 'expired' || result.status === 'invalid');
