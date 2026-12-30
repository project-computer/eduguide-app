/**
 * One-shot handoff for attempts that were already started by another screen
 * (mock, starred, mixed, saved-mixed). The start screen stores the
 * `StartExamResponse` here and navigates to `/exam/{quizId}`; the workspace
 * consumes it synchronously on mount so the attempt opens without another
 * round trip. If the app is killed in between, the workspace simply resumes
 * from `GET /exams/{quizId}/active`.
 */

import type { StartExamResponse } from './types';

const pending = new Map<string, StartExamResponse>();

export function setPendingAttempt(data: StartExamResponse): void {
  pending.set(data.quizId, data);
}

/** Returns and removes the pending attempt for `quizId`. */
export function takePendingAttempt(quizId: string): StartExamResponse | null {
  const data = pending.get(quizId) ?? null;
  if (data !== null) pending.delete(quizId);
  return data;
}

export function peekPendingAttempt(quizId: string): StartExamResponse | null {
  return pending.get(quizId) ?? null;
}

export function clearPendingAttempts(): void {
  pending.clear();
}
