/**
 * Reliable sender for finished true/false rounds.
 *
 * Ported from the web client's `round/send-round.ts`: the round is retried
 * with backoff until the server accepts it, stops immediately on refusals
 * (400/403/404, keeping the round stored), and publishes its outcome so the
 * end screen can show whether the round was saved and whether it passed.
 *
 * The web version listens for `window` online events; on mobile the injectable
 * `sleep` is used instead (the JSON client already fails fast on network
 * errors, so the next attempt happens after the backoff delay).
 */

import { isApiError } from '@/features/learning/api/client';

import type { SubmitQuizSessionRequest, SubmitQuizSessionResponse } from '../types';

export const REQUEST_TIMEOUT_MS = 15_000;
export const RETRY_DELAYS_MS = [2000, 4000, 8000, 15_000] as const;
const REFUSALS: readonly number[] = [400, 403, 404];

export type RoundOutcome =
  | { status: 'saving' | 'retrying' | 'refused'; result: null }
  | { status: 'saved'; result: SubmitQuizSessionResponse };

export interface RoundLike {
  sessionId: string;
  quizId: string;
  answers: SubmitQuizSessionRequest['attempts'];
  timeSpentSeconds: number;
  finished: boolean;
}

export interface RoundSenderDeps {
  submit: (request: SubmitQuizSessionRequest) => Promise<SubmitQuizSessionResponse>;
  isSignedIn: () => boolean;
  onSaved?: (round: RoundLike) => void;
  sleep?: (ms: number) => Promise<void>;
}

const outcomes: Record<string, RoundOutcome> = {};
const listeners = new Set<() => void>();

const emit = (): void => {
  listeners.forEach((listener) => listener());
};

export const subscribeRoundOutcomes = (listener: () => void): (() => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

export const getRoundOutcome = (sessionId: string | null): RoundOutcome | null =>
  sessionId ? (outcomes[sessionId] ?? null) : null;

export const resetRoundOutcomes = (): void => {
  for (const key of Object.keys(outcomes)) delete outcomes[key];
  emit();
};

const setOutcome = (sessionId: string, outcome: RoundOutcome): void => {
  outcomes[sessionId] = outcome;
  emit();
};

const defaultSleep = (ms: number): Promise<void> =>
  new Promise((resolve) => {
    setTimeout(resolve, ms);
  });

const sending = new Map<string, Promise<boolean>>();

export function sendRound(
  studentId: string,
  round: RoundLike,
  deps: RoundSenderDeps,
): Promise<boolean> {
  const current = sending.get(round.sessionId);
  if (current) return current;
  const sent = sendUntilAnswered(studentId, round, deps).finally(() => {
    sending.delete(round.sessionId);
  });
  sending.set(round.sessionId, sent);
  return sent;
}

async function sendUntilAnswered(
  _studentId: string,
  round: RoundLike,
  deps: RoundSenderDeps,
): Promise<boolean> {
  const sleep = deps.sleep ?? defaultSleep;
  setOutcome(round.sessionId, { status: 'saving', result: null });
  for (let failures = 0; deps.isSignedIn(); failures += 1) {
    try {
      const result = await deps.submit({
        sessionId: round.sessionId,
        quizId: round.quizId,
        attempts: round.answers,
        timeSpentSeconds: round.timeSpentSeconds,
      });
      deps.onSaved?.(round);
      setOutcome(round.sessionId, { status: 'saved', result });
      return true;
    } catch (error) {
      if (isApiError(error) && error.status !== null && REFUSALS.includes(error.status)) {
        setOutcome(round.sessionId, { status: 'refused', result: null });
        return false;
      }
      setOutcome(round.sessionId, { status: 'retrying', result: null });
      const delay = RETRY_DELAYS_MS[Math.min(failures, RETRY_DELAYS_MS.length - 1)];
      await sleep(delay);
    }
  }
  return false;
}
