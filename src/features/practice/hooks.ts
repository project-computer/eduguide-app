/**
 * Data and attempt orchestration for practice.
 *
 * The LMS serves the set and owns grading. Locally, an answer is written as
 * `pending` before the network call and only an LMS acknowledgement moves it to
 * `saved`; a failure is recorded as `failed` and can be retried.
 */

import { useCallback, useEffect, useReducer, useRef, useState } from 'react';

import { openAppDatabase } from '@/database';
import { useAnalytics } from '@/features/analytics/provider';
import { useSession } from '@/features/auth/session-context';
import { describeError, isApiError, isUnauthorizedError } from '@/features/learning/api/client';
import { useRemote, type RemoteResource } from '@/features/learning/hooks';

import { requirePracticeAdapter } from './api/runtime';
import type {
  PracticeAnswerValue,
  PracticeResult,
  PracticeSet,
  PracticeSetSummary,
} from './api/types';
import {
  attemptReducer,
  canSubmit,
  createAttemptState,
  type AttemptAnswer,
  type AttemptState,
} from './attempt-state';
import type { PracticeAnswerRecord, PracticeAttemptStatus } from './models';
import {
  completePracticeAttempt as completeStoredAttempt,
  createPracticeAttempt,
  findActivePracticeAttempt,
  listAnswersForAttempt,
  markAnswerFailed,
  markAnswerSaved,
  upsertPendingAnswer,
} from './repositories';

const isEmptyList = (data: readonly unknown[]): boolean => data.length === 0;

const hasNoQuestions = (data: PracticeSet): boolean => data.questions.length === 0;

const failureReason = (error: unknown): 'offline' | 'unauthorized' | 'unknown' => {
  if (isUnauthorizedError(error)) return 'unauthorized';
  if (isApiError(error) && (error.code === 'network_error' || error.code === 'timeout')) {
    return 'offline';
  }
  return 'unknown';
};

const toAttemptAnswer = (record: PracticeAnswerRecord): AttemptAnswer => ({
  questionId: record.questionId,
  value: record.value,
  status: record.status,
  savedAt: record.savedAt,
  error: record.errorMessage,
});

export const usePracticeSets = (): RemoteResource<PracticeSetSummary[]> => {
  const load = useCallback(
    (token: string) => requirePracticeAdapter().fetchPracticeSets(token),
    [],
  );
  return useRemote(load, isEmptyList);
};

export const usePracticeSet = (practiceSetId: string): RemoteResource<PracticeSet> => {
  const load = useCallback(
    (token: string) => requirePracticeAdapter().fetchPracticeSet(token, practiceSetId),
    [practiceSetId],
  );
  return useRemote(load, hasNoQuestions);
};

export type PracticeAttemptController = {
  state: AttemptState;
  loading: boolean;
  loadError: string | null;
  reload: () => void;
  answer: (questionId: string, value: PracticeAnswerValue) => void;
  retry: (questionId: string) => void;
  submit: () => void;
};

export const usePracticeAttempt = (
  practiceSet: PracticeSet | null,
): PracticeAttemptController => {
  const { track, captureError } = useAnalytics();
  const { session, expireSession } = useSession();
  const token = session?.token ?? null;
  const accountId = session?.user.id ?? null;
  const practiceSetId = practiceSet?.id ?? null;
  const practiceSetTitle = practiceSet?.title ?? null;

  const [state, dispatch] = useReducer(attemptReducer, undefined, createAttemptState);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  // One serialized queue per question: a quick second choice waits until the
  // first answer is acknowledged so local rows and server calls stay in order.
  const sendQueues = useRef(new Map<string, Promise<void>>());

  const sendAnswer = useCallback(
    async (
      attemptId: string,
      questionId: string,
      questionIndex: number,
      value: PracticeAnswerValue,
    ): Promise<void> => {
      if (token === null || accountId === null) return;

      let db;
      try {
        db = await openAppDatabase();
        await upsertPendingAnswer(db, accountId, {
          attemptId,
          questionId,
          questionIndex,
          value,
        });
      } catch (error) {
        track({
          name: 'sync_failure',
          properties: { operation: 'local_store', reason: 'unknown' },
        });
        captureError(error);
        dispatch({
          type: 'answer-save-failed',
          questionId,
          value,
          message: describeError(error),
        });
        return;
      }

      try {
        const ack = await requirePracticeAdapter().savePracticeAnswer(token, {
          attemptId,
          questionId,
          value,
        });
        // The LMS acknowledged; a local bookkeeping failure only affects restart.
        await markAnswerSaved(db, accountId, {
          attemptId,
          questionId,
          value,
          savedAt: ack.savedAt,
        }).catch(() => undefined);
        dispatch({ type: 'answer-saved', questionId, value, savedAt: ack.savedAt });
      } catch (error) {
        if (isUnauthorizedError(error)) {
          const message = describeError(error);
          await markAnswerFailed(db, accountId, {
            attemptId,
            questionId,
            value,
            message,
          }).catch(() => undefined);
          dispatch({ type: 'answer-save-failed', questionId, value, message });
          track({
            name: 'sync_failure',
            properties: { operation: 'answer_save', reason: 'unauthorized' },
          });
          await expireSession();
          return;
        }
        track({
          name: 'sync_failure',
          properties: { operation: 'answer_save', reason: failureReason(error) },
        });
        captureError(error);
        const message = describeError(error);
        await markAnswerFailed(db, accountId, {
          attemptId,
          questionId,
          value,
          message,
        }).catch(() => undefined);
        dispatch({ type: 'answer-save-failed', questionId, value, message });
      }
    },
    [token, accountId, expireSession, track, captureError],
  );

  const enqueueSend = useCallback(
    (
      attemptId: string,
      questionId: string,
      questionIndex: number,
      value: PracticeAnswerValue,
    ): void => {
      const key = `${attemptId}:${questionId}`;
      const previous = sendQueues.current.get(key) ?? Promise.resolve();
      const next = previous
        .catch(() => undefined)
        .then(() => sendAnswer(attemptId, questionId, questionIndex, value));
      sendQueues.current.set(key, next);
      void next.finally(() => {
        if (sendQueues.current.get(key) === next) sendQueues.current.delete(key);
      });
    },
    [sendAnswer],
  );

  useEffect(() => {
    if (token === null || accountId === null || practiceSetId === null || practiceSetTitle === null) {
      return;
    }

    let cancelled = false;

    const load = async (): Promise<void> => {
      setLoading(true);
      setLoadError(null);
      try {
        const db = await openAppDatabase();
        const existing = await findActivePracticeAttempt(db, accountId, practiceSetId);

        let attemptId: string;
        let status: PracticeAttemptStatus = 'in-progress';
        let result: PracticeResult | null = null;

        if (existing !== null) {
          attemptId = existing.id;
          status = existing.status;
          result = existing.result;
        } else {
          const started = await requirePracticeAdapter().startPracticeAttempt(
            token,
            practiceSetId,
          );
          const created = await createPracticeAttempt(db, accountId, {
            id: started.id,
            practiceSetId,
            practiceSetTitle,
            startedAt: started.startedAt,
          });
          attemptId = created.id;
        }

        const answers = await listAnswersForAttempt(db, accountId, attemptId);
        if (cancelled) return;
        dispatch({
          type: 'restore',
          attemptId,
          status,
          answers: answers.map(toAttemptAnswer),
          result,
        });
        setLoading(false);

        // A restart can leave an answer pending: the LMS may or may not have
        // stored it. Re-send it and let the ack or the failure decide.
        for (const answer of answers) {
          if (answer.status === 'pending') {
            enqueueSend(attemptId, answer.questionId, answer.questionIndex, answer.value);
          }
        }
      } catch (error) {
        if (cancelled) return;
        if (isUnauthorizedError(error)) {
          track({
            name: 'sync_failure',
            properties: { operation: 'fetch', reason: 'unauthorized' },
          });
          setLoading(false);
          await expireSession();
          return;
        }
        track({
          name: 'sync_failure',
          properties: { operation: 'fetch', reason: failureReason(error) },
        });
        setLoadError(describeError(error));
        setLoading(false);
      }
    };

    void load();
    return () => {
      cancelled = true;
    };
  }, [
    token,
    accountId,
    practiceSetId,
    practiceSetTitle,
    reloadKey,
    expireSession,
    enqueueSend,
    track,
  ]);

  const reload = useCallback(() => setReloadKey((value) => value + 1), []);

  const answer = useCallback(
    (questionId: string, value: PracticeAnswerValue): void => {
      if (practiceSet === null || state.attemptId === null || state.status !== 'in-progress') {
        return;
      }
      const questionIndex = practiceSet.questions.findIndex(
        (question) => question.id === questionId,
      );
      if (questionIndex < 0) return;
      dispatch({ type: 'answer-changed', questionId, value });
      enqueueSend(state.attemptId, questionId, questionIndex, value);
    },
    [practiceSet, state.attemptId, state.status, enqueueSend],
  );

  const retry = useCallback(
    (questionId: string): void => {
      const current = state.answers[questionId];
      if (
        practiceSet === null ||
        state.attemptId === null ||
        state.status !== 'in-progress' ||
        current === undefined ||
        current.status !== 'failed'
      ) {
        return;
      }
      const questionIndex = practiceSet.questions.findIndex(
        (question) => question.id === questionId,
      );
      if (questionIndex < 0) return;
      dispatch({ type: 'answer-retry', questionId });
      enqueueSend(state.attemptId, questionId, questionIndex, current.value);
    },
    [practiceSet, state.answers, state.attemptId, state.status, enqueueSend],
  );

  const submit = useCallback((): void => {
    const attemptId = state.attemptId;
    if (attemptId === null || token === null || accountId === null || !canSubmit(state)) {
      return;
    }
    dispatch({ type: 'submit-requested' });

    const complete = async (): Promise<void> => {
      try {
        const result = await requirePracticeAdapter().completePracticeAttempt(token, attemptId);
        dispatch({ type: 'submit-succeeded', result });
        try {
          const db = await openAppDatabase();
          await completeStoredAttempt(db, accountId, attemptId, result);
        } catch {
          // The LMS result is authoritative; a failed local write only affects restart.
        }
      } catch (error) {
        if (isUnauthorizedError(error)) {
          dispatch({ type: 'submit-failed', message: describeError(error) });
          track({
            name: 'sync_failure',
            properties: { operation: 'submit', reason: 'unauthorized' },
          });
          await expireSession();
          return;
        }
        track({
          name: 'sync_failure',
          properties: { operation: 'submit', reason: failureReason(error) },
        });
        captureError(error);
        dispatch({ type: 'submit-failed', message: describeError(error) });
      }
    };

    void complete();
  }, [state, token, accountId, expireSession, track, captureError]);

  return { state, loading, loadError, reload, answer, retry, submit };
};
