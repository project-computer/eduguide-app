/**
 * Hook managing the current true/false round: opens the stored round for the
 * signed-in student, records each answer with elapsed time, and sends the
 * round once it is finished. Ported from the web client's `hooks/useRound.ts`.
 */

import { useCallback, useRef, useState, useSyncExternalStore } from 'react';

import { useSession } from '@/features/auth/session-context';
import { createId } from '@/utils/id';

import { submitQuizSession } from '../api';
import type { Round } from './stored-rounds';
import { forgetRound, readRound, writeRound } from './stored-rounds';
import {
  getRoundOutcome,
  sendRound,
  subscribeRoundOutcomes,
  type RoundOutcome,
} from './send-round';

const emptySubscribe = () => () => {};
const getNoOutcome = () => null;

const newRound = (quizId: string): Round => ({
  sessionId: createId(),
  quizId,
  answers: [],
  timeSpentSeconds: 0,
  finished: false,
});

export interface UseRoundReturn {
  outcome: RoundOutcome | null;
  open: () => Round | null;
  record: (questionId: string, studentAnswer: string, finished: boolean) => void;
  restart: () => void;
}

export function useRound(quizId: string | undefined): UseRoundReturn {
  const { session } = useSession();
  const studentId = session?.user.id ?? null;
  const token = session?.token ?? null;
  const authRef = useRef({ studentId, token });
  authRef.current = { studentId, token };

  const roundRef = useRef<Round | null>(null);
  const lastAnswerAt = useRef(0);
  const [sessionId, setSessionId] = useState<string | null>(null);

  const outcome = useSyncExternalStore(
    sessionId ? subscribeRoundOutcomes : emptySubscribe,
    sessionId ? () => getRoundOutcome(sessionId) : getNoOutcome,
    getNoOutcome,
  );

  const send = useCallback((owner: string, round: Round) => {
    void sendRound(owner, round, {
      submit: (request) => {
        const currentToken = authRef.current.token;
        if (!currentToken) return Promise.reject(new Error('Signed out'));
        return submitQuizSession(request, currentToken);
      },
      isSignedIn: () =>
        authRef.current.studentId === owner && authRef.current.token !== null,
      onSaved: (saved) => forgetRound(owner, saved),
    });
  }, []);

  const begin = useCallback((next: Round) => {
    roundRef.current = next;
    lastAnswerAt.current = Date.now();
    setSessionId(next.sessionId);
    return next;
  }, []);

  const open = useCallback((): Round | null => {
    if (!quizId || !studentId) return null;
    if (roundRef.current && roundRef.current.quizId === quizId) {
      return roundRef.current;
    }
    const stored = readRound(studentId, quizId);
    const opened = begin(stored ?? newRound(quizId));
    if (opened.finished) send(studentId, opened);
    return opened;
  }, [quizId, studentId, begin, send]);

  const record = useCallback(
    (questionId: string, studentAnswer: string, finished: boolean) => {
      const current = roundRef.current;
      const owner = authRef.current.studentId;
      if (!current || !owner) return;
      const now = Date.now();
      const elapsed = Math.max(1, Math.round((now - lastAnswerAt.current) / 1000));
      const next: Round = {
        ...current,
        answers: [...current.answers, { questionId, studentAnswer }],
        timeSpentSeconds: current.timeSpentSeconds + elapsed,
        finished,
      };
      roundRef.current = next;
      lastAnswerAt.current = now;
      writeRound(owner, next);
      if (finished) send(owner, next);
    },
    [send],
  );

  const restart = useCallback(() => {
    if (!quizId) return;
    const current = roundRef.current;
    const owner = authRef.current.studentId;
    if (owner && current) forgetRound(owner, current);
    begin(newRound(quizId));
  }, [quizId, begin]);

  return { outcome, open, record, restart };
}
