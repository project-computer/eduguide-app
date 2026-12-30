/**
 * Pure exam timer rules, ported from the web client's `hooks/use-exam-timer.ts`
 * and `components/exam-content.tsx` (overdue detection).
 *
 * The server is the source of truth for time: `startedAt` is the server's
 * start timestamp and `clockOffsetMs = serverNow - receivedAt` corrects the
 * device clock. Callers pass `now` (device time) in.
 */

import type { StartExamResponse } from './types';

export interface ExamTimerInput {
  timeLimitMinutes?: number | null;
  startedAt?: string | null;
  clockOffsetMs?: number | null;
}

export interface TimerSnapshot {
  remainingSeconds: number;
  elapsedSeconds: number;
  isTimeUp: boolean;
}

export interface ExamTimerReturn extends TimerSnapshot {
  isRunning: boolean;
  formattedRemaining: string;
  formattedElapsed: string;
  hasTimeLimit: boolean;
}

export const totalTimerSeconds = (timeLimitMinutes: number | null | undefined): number =>
  timeLimitMinutes && timeLimitMinutes > 0 ? timeLimitMinutes * 60 : 0;

export const parseTimestampMs = (value: string | null | undefined): number | null => {
  if (!value) return null;
  const parsed = Date.parse(value);
  return Number.isNaN(parsed) ? null : parsed;
};

/** Counts down `timeLimitMinutes` from `startedAt`; untimed exams never expire. */
export function computeTimerSnapshot(
  input: ExamTimerInput,
  now: number = Date.now(),
): TimerSnapshot {
  const totalSeconds = totalTimerSeconds(input.timeLimitMinutes);
  const startedMs = parseTimestampMs(input.startedAt);
  if (startedMs === null) {
    return { remainingSeconds: totalSeconds, elapsedSeconds: 0, isTimeUp: false };
  }
  const serverNow = now + (input.clockOffsetMs ?? 0);
  const elapsedSeconds = Math.max(0, Math.floor((serverNow - startedMs) / 1000));
  if (totalSeconds === 0) {
    return { remainingSeconds: 0, elapsedSeconds, isTimeUp: false };
  }
  const dueMs = startedMs + totalSeconds * 1000;
  const remainingSeconds = Math.max(0, Math.ceil((dueMs - serverNow) / 1000));
  return {
    remainingSeconds,
    elapsedSeconds: Math.min(elapsedSeconds, totalSeconds),
    isTimeUp: remainingSeconds === 0,
  };
}

export const formatClock = (seconds: number): string => {
  const safe = Math.max(0, Math.floor(seconds));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  const two = (value: number): string => String(value).padStart(2, '0');
  return hours > 0 ? `${hours}:${two(minutes)}:${two(secs)}` : `${two(minutes)}:${two(secs)}`;
};

export interface ExamTimerSummary extends ExamTimerReturn {}

export function buildTimerReturn(
  snapshot: TimerSnapshot,
  hasTimeLimit: boolean,
  startedAt?: string | null,
): ExamTimerReturn {
  return {
    ...snapshot,
    isRunning: parseTimestampMs(startedAt) !== null && !snapshot.isTimeUp,
    formattedRemaining: formatClock(snapshot.remainingSeconds),
    formattedElapsed: formatClock(snapshot.elapsedSeconds),
    hasTimeLimit,
  };
}

/** Milliseconds past the deadline (0 when untimed or not yet due). */
export function overdueMs(
  data: Pick<StartExamResponse, 'timeLimit' | 'startedAt' | 'clockOffsetMs'>,
  now: number = Date.now(),
): number {
  if (!data.timeLimit) return 0;
  const started = parseTimestampMs(data.startedAt);
  if (started === null) return 0;
  const due = started + data.timeLimit * 60_000;
  return now + (data.clockOffsetMs ?? 0) - due;
}

/** An attempt resumed from the server is over when the server says so or the clock ran out. */
export function isAttemptExpired(
  data: Pick<StartExamResponse, 'timeLimit' | 'startedAt' | 'clockOffsetMs' | 'expired'>,
  now: number = Date.now(),
): boolean {
  if (data.expired === true) return true;
  return overdueMs(data, now) > 0;
}
