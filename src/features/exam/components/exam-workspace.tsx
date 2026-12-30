import { Stack, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { EmptyState, ErrorState, Icon, Screen, Spinner } from '@/components/ui';
import { useSession } from '@/features/auth/session-context';
import { describeError, isApiError } from '@/features/learning/api/client';
import { useTheme } from '@/hooks/use-theme';
import { useTranslation } from '@/i18n';
import { spacing } from '@/theme';

import { requireExamApi } from '../api';
import { finishExamAutosave } from '../autosave';
import { takePendingAttempt } from '../handoff';
import {
  useAnsweringBook,
  useExamAutosave,
  useExamDeadline,
  useExamState,
} from '../hooks';
import { applyStarToggle, toStarredSet } from '../starred-ids';
import { questionStatuses } from '../state';
import { isAttemptExpired } from '../timer';
import type { StartExamResponse } from '../types';
import { ExamAnswering } from './exam-answering';
import { ExamAuthBoundary } from './exam-auth-boundary';
import { QuizStartView } from './quiz-start-view';

/** Waits at most this long for in-flight handwriting + answer saves before submitting. */
const SAVE_WAIT_MS = 4000;
/** Automatic submit retries this often while the device is offline. */
const RETRY_SUBMIT_MS = 5000;

export type RawExamParams = {
  quizId?: string | string[];
  attemptId?: string | string[];
  kind?: string | string[];
  chunk?: string | string[];
  setId?: string | string[];
  title?: string | string[];
  totalQuestions?: string | string[];
  timeLimit?: string | string[];
};

export interface ExamWorkspaceRoute {
  quizId: string;
  attemptId?: string;
  kind?: string;
  chunk?: string;
  setId?: string;
  title?: string;
  totalQuestions?: number;
  timeLimit?: number | null;
}

const firstParam = (value: string | string[] | undefined): string | undefined => {
  if (Array.isArray(value)) return value[0];
  return value;
};

const optionalNumber = (value: string | undefined): number | undefined => {
  if (value === undefined || value.trim() === '') return undefined;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
};

export const parseExamRoute = (params: RawExamParams): ExamWorkspaceRoute => ({
  quizId: firstParam(params.quizId) ?? '',
  attemptId: firstParam(params.attemptId) || undefined,
  kind: firstParam(params.kind) || undefined,
  chunk: firstParam(params.chunk) || undefined,
  setId: firstParam(params.setId) || undefined,
  title: firstParam(params.title) || undefined,
  totalQuestions: optionalNumber(firstParam(params.totalQuestions)),
  timeLimit: optionalNumber(firstParam(params.timeLimit)),
});

/** `/exam/{quizId}` route entry: validates params, gates on the session. */
export const ExamWorkspaceScreen = ({ params }: { params: RawExamParams }) => {
  const route = parseExamRoute(params);
  const { t } = useTranslation('mobileExam');

  if (!route.quizId) {
    return (
      <Screen>
        <ErrorState
          title={t('start.missingQuiz')}
          message={t('start.missingQuizHint')}
        />
      </Screen>
    );
  }

  return (
    <ExamAuthBoundary>
      <ExamWorkspace key={route.quizId} route={route} />
    </ExamAuthBoundary>
  );
};

type Phase = 'opening' | 'idle' | 'active' | 'closing' | 'closeFailed';

interface ExamWorkspaceProps {
  route: ExamWorkspaceRoute;
}

/**
 * The exam workspace: resumes or starts the attempt, then runs the paper
 * answering UI with autosaved answers, server-corrected countdown, automatic
 * submit on time-up and handwriting flushed before submit.
 */
export const ExamWorkspace = ({ route }: ExamWorkspaceProps) => {
  const { quizId } = route;
  const router = useRouter();
  const { session } = useSession();
  const token = session?.token ?? null;
  const theme = useTheme();
  const { t } = useTranslation('answering');
  const { t: tExam } = useTranslation('exam');
  const { t: tApp } = useTranslation('app');
  const { t: tMobile } = useTranslation('mobileExam');

  const [phase, setPhase] = useState<Phase>('opening');
  const [examData, setExamData] = useState<StartExamResponse | null>(null);
  const [expiredAttempt, setExpiredAttempt] = useState<StartExamResponse | null>(null);
  const [startError, setStartError] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitFailed, setSubmitFailed] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [starredIds, setStarredIds] = useState<ReadonlySet<string>>(new Set());
  const [starBusy, setStarBusy] = useState(false);

  const examState = useExamState(examData?.questions ?? []);
  const { status: saveStatus, autosave } = useExamAutosave(examData, examState.answers);
  const book = useAnsweringBook(examData?.attemptId ?? null);

  const deadline = useExamDeadline({
    timeLimitMinutes: examData?.timeLimit ?? null,
    startedAt: examData?.startedAt ?? null,
    clockOffsetMs: examData?.clockOffsetMs ?? 0,
  });

  // Latest values for async callbacks, kept in refs like the web workspace.
  const examDataRef = useRef(examData);
  const examStateRef = useRef(examState);
  const deadlineRef = useRef(deadline);
  const bookRef = useRef(book);
  const autosaveRef = useRef(autosave);
  const routeRef = useRef(route);
  useEffect(() => {
    examDataRef.current = examData;
    examStateRef.current = examState;
    deadlineRef.current = deadline;
    bookRef.current = book;
    autosaveRef.current = autosave;
    routeRef.current = route;
  });

  const statuses = useMemo(
    () =>
      examData
        ? questionStatuses(examData.questions, examState.answers, examState.passed, examState.currentIndex)
        : [],
    [examData, examState.answers, examState.passed, examState.currentIndex],
  );

  const openResult = useCallback(
    (attemptId: string, automatic: boolean) => {
      const setId = routeRef.current.setId;
      const query = automatic ? '?autoSubmitted=1' : '';
      if (setId) {
        router.replace(`/homework-set/${setId}/result/${attemptId}${query}` as never);
      } else {
        router.replace(`/exam/result/${attemptId}${query}` as never);
      }
    },
    [router],
  );

  const closeExpired = useCallback(
    async (data: StartExamResponse) => {
      if (!token) return;
      setPhase('closing');
      setStartError(null);
      try {
        const result = await requireExamApi().submitExam(token, data.attemptId, {
          answers: data.savedAnswers ?? [],
          timeSpentSeconds: 0,
        });
        openResult(result.attemptId || data.attemptId, true);
      } catch (error) {
        if (isApiError(error) && error.status === 409) {
          openResult(data.attemptId, true);
          return;
        }
        setStartError(describeError(error));
        setPhase('closeFailed');
      }
    },
    [token, openResult],
  );
  const closeExpiredRef = useRef(closeExpired);
  useEffect(() => {
    closeExpiredRef.current = closeExpired;
  }, [closeExpired]);

  const { restoreAnswers } = examState;
  const openAttempt = useCallback(
    (data: StartExamResponse) => {
      restoreAnswers(data);
      setExamData(data);
      setStartError(null);
      setSubmitFailed(false);
      setIsSubmitting(false);
      setConfirmOpen(false);
      setPhase('active');
    },
    [restoreAnswers],
  );
  const openAttemptRef = useRef(openAttempt);
  useEffect(() => {
    openAttemptRef.current = openAttempt;
  }, [openAttempt]);

  // Open once: pending handoff from mock/starred/mixed, else the active attempt.
  const settledRef = useRef(false);
  useEffect(() => {
    if (!token || settledRef.current) return;
    let cancelled = false;

    const pending = takePendingAttempt(quizId);
    if (pending) {
      settledRef.current = true;
      openAttemptRef.current(pending);
      return;
    }

    void (async () => {
      try {
        const data = await requireExamApi().getActiveExam(token, quizId);
        if (cancelled || settledRef.current) return;
        settledRef.current = true;
        if (!data) {
          if (route.attemptId) {
            // The attempt was already handed in (for example on another device).
            router.replace(
              (route.setId
                ? `/homework-set/${route.setId}/result/${route.attemptId}`
                : `/exam/result/${route.attemptId}`) as never,
            );
            return;
          }
          setPhase('idle');
          return;
        }
        if (isAttemptExpired(data)) {
          setExpiredAttempt(data);
          void closeExpiredRef.current(data);
          return;
        }
        openAttemptRef.current(data);
      } catch (error) {
        if (cancelled || settledRef.current) return;
        settledRef.current = true;
        setStartError(describeError(error));
        setPhase('idle');
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [quizId, token, route.attemptId, route.setId, router]);

  // Starred ids of the current student (for the header star toggle).
  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    try {
      requireExamApi()
        .fetchStarredQuestionIds(token)
        .then((ids) => {
          if (!cancelled) setStarredIds(toStarredSet(ids));
        })
        .catch(() => undefined);
    } catch {
      // Base URL not configured: the star button stays usable, just unmarked.
    }
    return () => {
      cancelled = true;
    };
  }, [token]);

  const handleStart = useCallback(async () => {
    if (!token || starting) return;
    setStarting(true);
    setStartError(null);
    try {
      // The server resumes a running attempt (or hands in an expired one and
      // starts a new attempt), so this is also the recovery path after a
      // failed expired-attempt hand-in.
      const data = await requireExamApi().startExam(token, quizId);
      if (isAttemptExpired(data)) {
        setExpiredAttempt(data);
        void closeExpiredRef.current(data);
        return;
      }
      openAttempt(data);
    } catch (error) {
      setStartError(describeError(error));
      if (isApiError(error) && error.status === 409) {
        // An attempt may already be running (for example started elsewhere):
        // resume it when it is still open, hand it in when it already expired.
        try {
          const active = await requireExamApi().getActiveExam(token, quizId);
          if (active && !isAttemptExpired(active)) {
            openAttempt(active);
            return;
          }
          if (active) {
            setExpiredAttempt(active);
            void closeExpiredRef.current(active);
          }
        } catch {
          // Keep the original start error on screen.
        }
      }
    } finally {
      setStarting(false);
    }
  }, [token, starting, quizId, openAttempt]);

  const submittingRef = useRef(false);
  const doSubmit = useCallback(
    async (automatic: boolean) => {
      const data = examDataRef.current;
      if (!data || !token || submittingRef.current) return;
      submittingRef.current = true;
      setIsSubmitting(true);
      setSubmitFailed(false);

      // Flush handwriting and pending autosaves, but never block submit for long.
      const cap = new Promise<void>((resolve) => setTimeout(resolve, SAVE_WAIT_MS));
      const flushes: Promise<unknown>[] = [cap];
      const currentBook = bookRef.current;
      if (currentBook) flushes.push(currentBook.flush().catch(() => undefined));
      const currentAutosave = autosaveRef.current;
      if (currentAutosave) flushes.push(currentAutosave.flush(SAVE_WAIT_MS).catch(() => undefined));
      await Promise.race(flushes);

      try {
        const result = await requireExamApi().submitExam(token, data.attemptId, {
          answers: examStateRef.current.getAllAnswers(),
          timeSpentSeconds: deadlineRef.current.elapsedSeconds(),
        });
        finishExamAutosave(data.attemptId);
        openResult(result.attemptId || data.attemptId, automatic);
      } catch (error) {
        if (isApiError(error) && error.status === 409) {
          // Already handed in (or time ran out on the server): show the result.
          finishExamAutosave(data.attemptId);
          openResult(data.attemptId, automatic);
          return;
        }
        submittingRef.current = false;
        setIsSubmitting(false);
        setSubmitFailed(true);
      }
    },
    [token, openResult],
  );
  const doSubmitRef = useRef(doSubmit);
  useEffect(() => {
    doSubmitRef.current = doSubmit;
  }, [doSubmit]);

  // Time up: submit once, then retry every 5 s while it keeps failing.
  const autoSubmittedRef = useRef<string | null>(null);
  const attemptId = examData?.attemptId ?? null;
  useEffect(() => {
    if (!deadline.isTimeUp || !attemptId) return;
    if (autoSubmittedRef.current !== attemptId) {
      autoSubmittedRef.current = attemptId;
      setConfirmOpen(false);
      void doSubmitRef.current(true);
      return;
    }
    if (!submitFailed) return;
    const id = setTimeout(() => void doSubmitRef.current(true), RETRY_SUBMIT_MS);
    return () => clearTimeout(id);
  }, [deadline.isTimeUp, attemptId, submitFailed]);

  const handleRequestSubmit = useCallback(() => {
    if (deadlineRef.current.isTimeUp || submittingRef.current) return;
    setConfirmOpen(true);
  }, []);

  const handleCancelSubmit = useCallback(() => {
    setConfirmOpen(false);
  }, []);

  const handleConfirmSubmit = useCallback(() => {
    setConfirmOpen(false);
    void doSubmitRef.current(false);
  }, []);

  const handleRetrySubmit = useCallback(() => {
    void doSubmitRef.current(deadlineRef.current.isTimeUp);
  }, []);

  const handleToggleStar = useCallback(async () => {
    const question = examStateRef.current.currentQuestion;
    if (!token || !question || starBusy) return;
    setStarBusy(true);
    try {
      const result = await requireExamApi().toggleStarQuestion(token, question.id);
      setStarredIds((prev) => applyStarToggle(prev, result));
    } catch {
      // Keep the previous star state; the student can tap again.
    } finally {
      setStarBusy(false);
    }
  }, [token, starBusy]);

  if (phase === 'opening' || phase === 'closing') {
    return (
      <View style={[styles.center, { backgroundColor: theme.background }]}>
        <Spinner
          size="large"
          label={phase === 'closing' ? tApp('exam.openingResult') : t('opening')}
        />
      </View>
    );
  }

  if (phase === 'active' && examData) {
    const currentQuestion = examState.currentQuestion;
    const title = route.title ?? (examData.title || tExam('startScreen.badge'));
    const note =
      route.chunk !== undefined ? tMobile('answering.noteChunk', { chunk: route.chunk }) : undefined;

    if (examData.questions.length === 0) {
      return (
        <>
          <Stack.Screen options={{ headerShown: true }} />
          <Screen>
            <EmptyState
              icon={<Icon name="quiz" size={40} tintColor={theme.mutedForeground} />}
              title={tMobile('start.noQuestions')}
            />
          </Screen>
        </>
      );
    }

    if (!book || !currentQuestion) {
      return (
        <>
          <Stack.Screen options={{ headerShown: false }} />
          <View style={[styles.center, { backgroundColor: theme.background }]}>
            <Spinner size="large" label={tMobile('answering.loadingPaper')} />
          </View>
        </>
      );
    }

    const currentAnswer = examState.getAnswerForQuestion(currentQuestion.id);

    return (
      <>
        <Stack.Screen options={{ headerShown: false }} />
        <ExamAnswering
          book={book}
          title={title}
          note={note}
          question={currentQuestion}
          currentIndex={examState.currentIndex}
          totalQuestions={examState.totalQuestions}
          statuses={statuses}
          hasTimeLimit={deadline.hasTimeLimit}
          timeLimitMinutes={deadline.timeLimitMinutes}
          startedAt={deadline.startedAt}
          clockOffsetMs={deadline.clockOffsetMs}
          selectedAnswer={currentAnswer?.studentAnswer}
          isSubmitting={isSubmitting}
          submitFailed={submitFailed}
          answersNotSaved={saveStatus === 'error'}
          isTimeUp={deadline.isTimeUp}
          isStarred={starredIds.has(currentQuestion.id)}
          confirmOpen={confirmOpen}
          onSelectChoice={(choice) => examState.setAnswer(currentQuestion.id, choice)}
          onPrevious={examState.goToPrevious}
          onNext={examState.goToNext}
          onGoToQuestion={examState.goToQuestion}
          onRequestSubmit={handleRequestSubmit}
          onConfirmSubmit={handleConfirmSubmit}
          onCancelSubmit={handleCancelSubmit}
          onRetrySubmit={handleRetrySubmit}
          onToggleStar={() => {
            void handleToggleStar();
          }}
        />
      </>
    );
  }

  return (
    <Screen>
      <QuizStartView
        quizId={quizId}
        title={route.title}
        totalQuestions={route.totalQuestions}
        timeLimit={route.timeLimit}
        onStart={() => {
          void handleStart();
        }}
        starting={starting}
        error={startError}
        closingFailed={phase === 'closeFailed'}
        onRetryClose={() => {
          if (expiredAttempt) void closeExpiredRef.current(expiredAttempt);
        }}
      />
    </Screen>
  );
};

const styles = StyleSheet.create({
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xxl,
  },
});
