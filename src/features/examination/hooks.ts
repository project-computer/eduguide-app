/**
 * Data hooks for the examination flow.
 *
 * The attempt runtime is the only place that talks to both the LMS and the
 * local store. It never marks an answer saved before the server acknowledged
 * it, and it reuses the stored operation id when a save is retried.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { useAnalytics } from '@/features/analytics/provider';
import { useSession } from '@/features/auth/session-context';
import { describeError, isUnauthorizedError } from '@/features/learning/api/client';
import type { RemoteResource, RemoteState } from '@/features/learning/hooks';
import type { SqliteDatabase } from '@/database/types';
import { createId } from '@/utils/id';

import { isExaminationRejectedError, isOfflineError } from './api';
import { requireExaminationApi } from './runtime';
import { getExaminationDatabase } from './database';
import type { StoredAnswer, StoredAttempt } from './models';
import {
  createAnswerOperation,
  ensureSubmissionOperation,
  reconcileAttemptResult,
  type AnswerOperation,
} from './operations';
import { recoverAttemptForExamination, requeueAttemptOperations } from './recovery';
import {
  listAnswers,
  markAnswerFailed,
  markAnswerSaved,
  recordAttemptResult,
  recordServerTime,
  recordSubmission,
  requeueAnswer,
  saveAnswer,
  saveAttempt,
  updateAttemptStatus,
} from './repositories';
import {
  createAttemptTimer,
  describeRemaining,
  withServerTime,
  type AttemptTimer,
  type RemainingDescription,
} from './timer';
import {
  createAttemptState,
  transition,
  type AttemptEvent,
  type AttemptRejection,
  type AttemptState,
  type AttemptTransition,
} from './attempt-machine';
import type {
  AnswerValue,
  AttemptStart,
  ExaminationDetail,
  ExaminationSummary,
  OfflineAnsweringPolicy,
} from './types';

const useRemoteResource = <T,>(
  load: (token: string) => Promise<T>,
  isEmpty?: (data: T) => boolean,
): RemoteResource<T> => {
  const { session, expireSession } = useSession();
  const token = session?.token ?? null;
  const [state, setState] = useState<RemoteState<T>>({ status: 'loading' });
  const [request, setRequest] = useState(0);

  useEffect(() => {
    let cancelled = false;

    if (token === null) {
      setState({ status: 'signed-out' });
      return () => {
        cancelled = true;
      };
    }

    setState({ status: 'loading' });
    load(token)
      .then((data) => {
        if (cancelled) return;
        setState(isEmpty?.(data) ? { status: 'empty' } : { status: 'ready', data });
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        if (isUnauthorizedError(error)) {
          void expireSession().then(() => {
            if (!cancelled) setState({ status: 'expired' });
          });
          return;
        }
        setState({ status: 'error', message: describeError(error) });
      });

    return () => {
      cancelled = true;
    };
  }, [token, request, expireSession, isEmpty, load]);

  const reload = useCallback(() => setRequest((value) => value + 1), []);

  return { state, reload };
};

export const useExaminations = (): RemoteResource<ExaminationSummary[]> => {
  const load = useCallback((token: string) => requireExaminationApi().fetchExaminations(token), []);
  return useRemoteResource(load, (data) => data.length === 0);
};

export const useExamination = (examinationId: string): RemoteResource<ExaminationDetail> => {
  const load = useCallback(
    (token: string) => requireExaminationApi().fetchExamination(token, examinationId),
    [examinationId],
  );
  return useRemoteResource(load);
};

export type RecoveryState = 'idle' | 'recovering' | 'restored' | 'none' | 'failed';

export type AttemptRuntime = {
  machine: AttemptState;
  attempt: StoredAttempt | null;
  answers: Record<string, StoredAnswer>;
  timer: AttemptTimer | null;
  remaining: RemainingDescription | null;
  recovery: RecoveryState;
  error: string | null;
  notice: string | null;
  busy: boolean;
  offlineAnswering: OfflineAnsweringPolicy;
  start: () => Promise<void>;
  answer: (questionId: string, value: AnswerValue) => Promise<void>;
  retryAnswer: (questionId: string) => Promise<void>;
  requestSubmit: () => void;
  cancelSubmit: () => void;
  confirmSubmit: () => Promise<void>;
  retrySubmit: () => Promise<void>;
  clearMessages: () => void;
};

const rejectionMessage = (reason: AttemptRejection): string => {
  switch (reason) {
    case 'offline-answering-disabled':
      return 'You are offline and this examination does not allow offline answers. Reconnect before answering.';
    case 'attempt-expired':
      return 'This attempt has expired. The LMS no longer accepts answers for it.';
    case 'submission-already-pending':
      return 'A submission is already pending. Retrying is safe: the same submission id is reused.';
    case 'already-submitted':
      return 'This attempt was already submitted.';
    case 'invalid-transition':
      return 'That action is not possible right now.';
  }
};

const failureReason = (error: unknown): 'offline' | 'unauthorized' | 'rejected' | 'unknown' => {
  if (isExaminationRejectedError(error)) return 'rejected';
  if (isOfflineError(error)) return 'offline';
  if (isUnauthorizedError(error)) return 'unauthorized';
  return 'unknown';
};

export const useAttemptRuntime = (examination: ExaminationDetail): AttemptRuntime => {
  const { track, captureError } = useAnalytics();
  const { session, expireSession } = useSession();
  const accountId = session?.user.id;
  const token = session?.token;

  const [machine, setMachine] = useState<AttemptState>(() => createAttemptState());
  const [attempt, setAttempt] = useState<StoredAttempt | null>(null);
  const [answers, setAnswers] = useState<Record<string, StoredAnswer>>({});
  const [timer, setTimer] = useState<AttemptTimer | null>(null);
  const [deviceNow, setDeviceNow] = useState(() => Date.now());
  const [recovery, setRecovery] = useState<RecoveryState>('idle');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const machineRef = useRef<AttemptState>(machine);
  const attemptRef = useRef<StoredAttempt | null>(attempt);
  const answersRef = useRef<Record<string, StoredAnswer>>(answers);
  const saveChainRef = useRef<Promise<void>>(Promise.resolve());
  const restoredKeyRef = useRef<string | null>(null);
  const submittingRef = useRef(false);

  machineRef.current = machine;
  attemptRef.current = attempt;

  const apply = useCallback(
    (event: AttemptEvent): AttemptTransition => {
      const next = transition(machineRef.current, event, {
        offlineAnswering: examination.configuration.offlineAnswering,
      });
      machineRef.current = next.state;
      setMachine(next.state);
      return next;
    },
    [examination.configuration.offlineAnswering],
  );

  const withDatabase = useCallback(
    async <T,>(task: (db: SqliteDatabase) => Promise<T>): Promise<T | null> => {
      try {
        const db = await getExaminationDatabase();
        return await task(db);
      } catch (caught) {
        setError(describeError(caught));
        return null;
      }
    },
    [],
  );

  /**
   * Answers are kept in a ref as well as in state: saves are async, and a
   * second edit must base its revision on the operation that is already in
   * flight instead of on a stale render.
   */
  const putAnswer = useCallback((entry: StoredAnswer): void => {
    answersRef.current = { ...answersRef.current, [entry.questionId]: entry };
    setAnswers(answersRef.current);
  }, []);

  const markAttemptExpired = useCallback(
    async (attemptId: string): Promise<void> => {
      if (accountId === undefined) return;
      await withDatabase((db) => updateAttemptStatus(db, accountId, attemptId, 'expired'));
    },
    [accountId, withDatabase],
  );

  const syncAnswer = useCallback(
    async (operation: AnswerOperation): Promise<void> => {
      if (token === undefined || accountId === undefined) return;
      try {
        const ack = await requireExaminationApi().saveExaminationAnswer(token, {
          attemptId: operation.attemptId,
          questionId: operation.questionId,
          answer: operation.answer,
          revision: operation.revision,
          operationId: operation.operationId,
        });
        const capturedAt = Date.now();
        const stored = await withDatabase(async (db) => {
          const updated = await markAnswerSaved(db, accountId, {
            attemptId: operation.attemptId,
            questionId: ack.questionId,
            operationId: ack.operationId,
            answer: ack.answer,
            revision: ack.revision,
          });
          await recordServerTime(db, accountId, operation.attemptId, ack.serverTime, capturedAt);
          return updated;
        });
        if (stored !== null) {
          putAnswer({
            ...(answersRef.current[stored.questionId] ?? stored),
            answer: ack.answer,
            revision: ack.revision,
            saveState: 'saved',
            updatedAt: ack.savedAt,
          });
        }
        setTimer((current) =>
          current === null ? current : withServerTime(current, ack.serverTime, capturedAt),
        );
        setDeviceNow(capturedAt);
        apply({ type: 'CONNECTION_RESTORED' });
      } catch (caught) {
        track({ name: 'exam_save_failure', properties: { reason: failureReason(caught) } });
        captureError(caught);
        const failed = await withDatabase((db) =>
          markAnswerFailed(db, accountId, operation.attemptId, operation.questionId, operation.operationId),
        );
        if (failed !== null) {
          putAnswer(failed);
        }
        if (isExaminationRejectedError(caught)) {
          setError(describeError(caught));
          apply({ type: 'SERVER_EXPIRED' });
          await markAttemptExpired(operation.attemptId);
        } else if (isOfflineError(caught)) {
          apply({ type: 'CONNECTION_LOST' });
          setNotice(
            'The answer is kept on this device but has not reached the LMS. Reconnect and retry - it will not be duplicated.',
          );
        } else if (isUnauthorizedError(caught)) {
          await expireSession();
        } else {
          setError(describeError(caught));
        }
      }
    },
    [token, accountId, withDatabase, putAnswer, apply, expireSession, markAttemptExpired, track, captureError],
  );

  const enqueueSave = useCallback(
    (operation: AnswerOperation): Promise<void> => {
      const next = saveChainRef.current.then(() => syncAnswer(operation)).catch(() => undefined);
      saveChainRef.current = next;
      return next;
    },
    [syncAnswer],
  );

  const answer = useCallback(
    async (questionId: string, value: AnswerValue): Promise<void> => {
      const currentAttempt = attemptRef.current;
      if (currentAttempt === null || accountId === undefined) return;
      const outcome = apply({ type: 'ANSWER_REQUESTED' });
      if (!outcome.ok) {
        setNotice(rejectionMessage(outcome.reason));
        return;
      }
      setNotice(null);
      const operation = createAnswerOperation(
        {
          attemptId: currentAttempt.id,
          questionId,
          answer: value,
          baseRevision: answersRef.current[questionId]?.revision ?? 0,
        },
        { generateId: createId, now: Date.now },
      );
      // Reserve the revision before the first await so two quick edits cannot
      // share one revision.
      putAnswer({
        attemptId: currentAttempt.id,
        accountId,
        questionId,
        answer: operation.answer,
        revision: operation.revision,
        saveState: 'pending',
        operationId: operation.operationId,
        updatedAt: operation.createdAt,
      });
      const stored = await withDatabase((db) =>
        saveAnswer(db, accountId, {
          attemptId: currentAttempt.id,
          questionId,
          answer: operation.answer,
          revision: operation.revision,
          saveState: 'pending',
          operationId: operation.operationId,
        }),
      );
      if (stored === null) return;
      putAnswer(stored);
      await enqueueSave(operation);
    },
    [accountId, apply, withDatabase, putAnswer, enqueueSave],
  );

  const retryAnswer = useCallback(
    async (questionId: string): Promise<void> => {
      const stored = answersRef.current[questionId];
      if (accountId === undefined || stored === undefined) return;
      if (stored.operationId === null || stored.answer === null) return;
      const requeued = await withDatabase((db) =>
        requeueAnswer(db, accountId, stored.attemptId, questionId),
      );
      if (requeued !== null) {
        putAnswer(requeued);
      }
      await enqueueSave({
        operationId: stored.operationId,
        attemptId: stored.attemptId,
        questionId,
        answer: stored.answer,
        revision: stored.revision,
        createdAt: stored.updatedAt,
      });
    },
    [accountId, withDatabase, putAnswer, enqueueSave],
  );

  const replayPending = useCallback(
    (pending: StoredAnswer[]): void => {
      pending.forEach((entry) => {
        if (entry.operationId === null || entry.answer === null) return;
        const operation: AnswerOperation = {
          operationId: entry.operationId,
          attemptId: entry.attemptId,
          questionId: entry.questionId,
          answer: entry.answer,
          revision: entry.revision,
          createdAt: entry.updatedAt,
        };
        void enqueueSave(operation);
      });
    },
    [enqueueSave],
  );

  const start = useCallback(async (): Promise<void> => {
    if (token === undefined || accountId === undefined) return;
    setBusy(true);
    setError(null);
    try {
      const started: AttemptStart = await requireExaminationApi().startExaminationAttempt(
        token,
        examination.id,
      );
      const capturedAt = Date.now();
      const stored = await withDatabase((db) =>
        saveAttempt(db, accountId, {
          id: started.attemptId,
          examinationId: started.examinationId,
          examinationTitle: examination.title,
          status: 'in_progress',
          startedAt: started.startedAt,
          expiresAt: started.expiresAt,
          serverTime: started.serverTime,
          deviceTimeMs: capturedAt,
          offlineAnswering: examination.configuration.offlineAnswering,
          revision: started.revision,
        }),
      );
      if (stored === null) return;
      await withDatabase(async (db) => {
        for (const acknowledged of started.answers) {
          await saveAnswer(db, accountId, {
            attemptId: stored.id,
            questionId: acknowledged.questionId,
            answer: acknowledged.answer,
            revision: acknowledged.revision,
            saveState: 'saved',
            operationId: null,
          });
        }
      });
      const storedAnswers = await withDatabase((db) => listAnswers(db, accountId, stored.id));
      setAttempt(stored);
      answersRef.current = Object.fromEntries(
        (storedAnswers ?? []).map((entry) => [entry.questionId, entry]),
      );
      setAnswers(answersRef.current);
      setTimer(
        createAttemptTimer({
          startedAt: stored.startedAt,
          expiresAt: stored.expiresAt,
          serverTime: stored.serverTime,
          deviceNow: capturedAt,
        }),
      );
      setDeviceNow(capturedAt);
      apply({ type: 'START_ACCEPTED' });
    } catch (caught) {
      track({
        name: 'sync_failure',
        properties: { operation: 'attempt_start', reason: failureReason(caught) },
      });
      if (isExaminationRejectedError(caught)) {
        setError(describeError(caught));
        apply({ type: 'SERVER_EXPIRED' });
      } else if (isOfflineError(caught)) {
        apply({ type: 'CONNECTION_LOST' });
        setNotice('Could not reach the LMS. Check your connection and try again.');
      } else if (isUnauthorizedError(caught)) {
        await expireSession();
      } else {
        setError(describeError(caught));
      }
    } finally {
      setBusy(false);
    }
  }, [token, accountId, examination, apply, withDatabase, expireSession, track]);

  const sendSubmission = useCallback(
    async (submissionId: string): Promise<void> => {
      const currentAttempt = attemptRef.current;
      if (token === undefined || accountId === undefined || currentAttempt === null) return;
      if (submittingRef.current) return;
      submittingRef.current = true;
      setBusy(true);
      setError(null);
      try {
        const result = await requireExaminationApi().submitExaminationAttempt(token, {
          attemptId: currentAttempt.id,
          submissionId,
        });
        const capturedAt = Date.now();
        const reconciled = reconcileAttemptResult(currentAttempt.result, result);
        const stored = await withDatabase((db) =>
          recordAttemptResult(db, accountId, currentAttempt.id, reconciled, capturedAt),
        );
        if (stored !== null) setAttempt(stored);
        setTimer((current) =>
          current === null ? current : withServerTime(current, result.serverTime, capturedAt),
        );
        setDeviceNow(capturedAt);
        apply({ type: 'SUBMIT_ACCEPTED', resultStatus: reconciled.status });
      } catch (caught) {
        track({ name: 'exam_submit_failure', properties: { reason: failureReason(caught) } });
        captureError(caught);
        if (isExaminationRejectedError(caught)) {
          setError(describeError(caught));
          apply({ type: 'SUBMIT_REJECTED', reason: 'expired' });
          await markAttemptExpired(currentAttempt.id);
        } else if (isOfflineError(caught)) {
          apply({ type: 'CONNECTION_LOST' });
          setNotice(
            'The submission has not reached the LMS yet. Retrying is safe: the same submission id is reused.',
          );
        } else if (isUnauthorizedError(caught)) {
          await expireSession();
        } else {
          setError(describeError(caught));
          apply({ type: 'SUBMIT_REJECTED', reason: 'conflict' });
        }
      } finally {
        submittingRef.current = false;
        setBusy(false);
      }
    },
    [token, accountId, apply, withDatabase, expireSession, markAttemptExpired, track, captureError],
  );

  const confirmSubmit = useCallback(async (): Promise<void> => {
    const currentAttempt = attemptRef.current;
    if (accountId === undefined || currentAttempt === null) return;
    // Let in-flight answer saves settle before the LMS sees the submission.
    await saveChainRef.current;
    const outcome = apply({ type: 'SUBMIT_CONFIRMED' });
    if (!outcome.ok) {
      setNotice(rejectionMessage(outcome.reason));
      return;
    }
    const submission = ensureSubmissionOperation(
      currentAttempt.id,
      attemptRef.current?.submissionId ?? null,
      { generateId: createId, now: Date.now },
    );
    if ((attemptRef.current?.submissionId ?? null) === null) {
      await withDatabase((db) =>
        recordSubmission(db, accountId, currentAttempt.id, submission.submissionId),
      );
      const pendingAttempt: StoredAttempt = {
        ...currentAttempt,
        submissionId: submission.submissionId,
        status: 'submission_pending',
      };
      attemptRef.current = pendingAttempt;
      setAttempt(pendingAttempt);
    }
    await sendSubmission(submission.submissionId);
  }, [accountId, apply, withDatabase, sendSubmission]);

  const retrySubmit = useCallback(async (): Promise<void> => {
    const submissionId = attemptRef.current?.submissionId;
    if (submissionId === null || submissionId === undefined) return;
    await sendSubmission(submissionId);
  }, [sendSubmission]);

  const requestSubmit = useCallback((): void => {
    const outcome = apply({ type: 'SUBMIT_REQUESTED' });
    if (!outcome.ok) setNotice(rejectionMessage(outcome.reason));
  }, [apply]);

  const cancelSubmit = useCallback((): void => {
    apply({ type: 'SUBMIT_CANCELLED' });
  }, [apply]);

  const clearMessages = useCallback((): void => {
    setError(null);
    setNotice(null);
  }, []);

  // Restore an unfinished attempt for this examination exactly once per session.
  useEffect(() => {
    if (accountId === undefined) return undefined;
    const key = `${accountId}:${examination.id}`;
    if (restoredKeyRef.current === key) return undefined;
    restoredKeyRef.current = key;
    let cancelled = false;

    const restore = async (): Promise<void> => {
      setRecovery('recovering');
      const recovered = await withDatabase((db) =>
        recoverAttemptForExamination(db, accountId, examination.id),
      );
      if (cancelled) return;
      if (recovered === null) {
        setRecovery('none');
        return;
      }
      setAttempt(recovered.attempt);
      answersRef.current = {
        ...answersRef.current,
        ...Object.fromEntries(recovered.answers.map((entry) => [entry.questionId, entry])),
      };
      setAnswers(answersRef.current);
      setTimer(
        createAttemptTimer({
          startedAt: recovered.attempt.startedAt,
          expiresAt: recovered.attempt.expiresAt,
          serverTime: recovered.attempt.serverTime,
          deviceNow: Date.now(),
        }),
      );
      apply({ type: 'RECOVERY_STARTED' });
      if (recovered.attempt.result !== null) {
        apply({ type: 'RECOVERY_FOUND_RESULT' });
      } else if (
        recovered.attempt.status === 'submission_pending' &&
        recovered.attempt.submissionId !== null
      ) {
        apply({ type: 'RECOVERY_FOUND_SUBMISSION' });
      } else {
        apply({ type: 'RECOVERY_FOUND_ATTEMPT' });
        const requeued = await withDatabase((db) =>
          requeueAttemptOperations(db, accountId, recovered.attempt.id),
        );
        if (cancelled) return;
        if (requeued !== null && requeued.length > 0) {
          answersRef.current = {
            ...answersRef.current,
            ...Object.fromEntries(requeued.map((entry) => [entry.questionId, entry])),
          };
          setAnswers(answersRef.current);
        }
        replayPending(requeued ?? recovered.pendingAnswers);
      }
      setRecovery('restored');
    };

    restore().catch((caught: unknown) => {
      if (cancelled) return;
      track({
        name: 'sync_failure',
        properties: { operation: 'fetch', reason: 'unknown' },
      });
      setError(describeError(caught));
      setRecovery('failed');
    });

    return () => {
      cancelled = true;
    };
  }, [accountId, examination.id, withDatabase, apply, replayPending, track]);

  // One-second tick for the server-derived countdown.
  useEffect(() => {
    if (timer === null) return undefined;
    setDeviceNow(Date.now());
    const interval = setInterval(() => setDeviceNow(Date.now()), 1000);
    return () => clearInterval(interval);
  }, [timer]);

  const remaining = timer === null ? null : describeRemaining(timer, deviceNow);
  const timerExpired = remaining?.expired ?? false;

  // The timer only ends the attempt locally; the server still decides whether a
  // late answer or submission is accepted.
  useEffect(() => {
    if (timer === null || !timerExpired) return;
    const name = machine.name;
    if (
      name !== 'IN_PROGRESS' &&
      name !== 'CONNECTION_INTERRUPTED' &&
      name !== 'SUBMIT_CONFIRMATION'
    ) {
      return;
    }
    apply({ type: 'TIMER_EXPIRED' });
    const currentAttempt = attemptRef.current;
    if (currentAttempt !== null) {
      void markAttemptExpired(currentAttempt.id);
    }
  }, [timer, timerExpired, machine.name, apply, markAttemptExpired]);

  return useMemo<AttemptRuntime>(
    () => ({
      machine,
      attempt,
      answers,
      timer,
      remaining,
      recovery,
      error,
      notice,
      busy,
      offlineAnswering: examination.configuration.offlineAnswering,
      start,
      answer,
      retryAnswer,
      requestSubmit,
      cancelSubmit,
      confirmSubmit,
      retrySubmit,
      clearMessages,
    }),
    [
      machine,
      attempt,
      answers,
      timer,
      remaining,
      recovery,
      error,
      notice,
      busy,
      examination.configuration.offlineAnswering,
      start,
      answer,
      retryAnswer,
      requestSubmit,
      cancelSubmit,
      confirmSubmit,
      retrySubmit,
      clearMessages,
    ],
  );
};
