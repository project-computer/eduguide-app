/**
 * Hooks for the exam flow: answering state, server-corrected timer, answer
 * autosave, the handwriting book and the read-only data loaders.
 *
 * Data loaders reuse the learning flow's `useRemote` so loading, signed-out,
 * expired and error states keep one shape across the app.
 */

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

import { useSession } from '@/features/auth/session-context';
import { parseDocument, type Stroke } from '@/features/drawing/format';
import { useHandwritingBook } from '@/features/drawing/hooks';
import type { HandwritingApi, HandwritingBook } from '@/features/drawing/handwriting-book';
import { useRemote, type RemoteResource } from '@/features/learning/hooks';

import { getExamApi, requireExamApi, type ExamApi } from './api';
import {
  openExamAutosave,
  type AnswerAutosave,
  type AutosaveStatus,
} from './autosave';
import { createHandwritingApi } from './handwriting';
import {
  buildMixedRequest,
  emptyMixedBuilder,
  mixedTotals,
  setCourseCount as setCourseCountIn,
  setPreferStarred as setPreferStarredIn,
  toggleCourse as toggleCourseIn,
  type MixedBuilderState,
  type MixedTotals,
} from './mixed-builder';
import { toStarredSet } from './starred-ids';
import {
  answersOf,
  questionsPassed,
  withAnswer,
  withTimeSpent,
  type ResumableAnswers,
} from './state';
import {
  buildTimerReturn,
  computeTimerSnapshot,
  parseTimestampMs,
  totalTimerSeconds,
  type ExamTimerReturn,
  type TimerSnapshot,
} from './timer';
import type {
  AttemptReview,
  AttemptSolutionsResponse,
  EnrolledCourseQuestionCount,
  ExamAnswerInput,
  ExamHistoryItem,
  ExamQuestion,
  ExamResultResponse,
  MockExamSummary,
  QuizInfo,
  SavedMixedExamResponse,
  StartExamResponse,
  StartMixedExamRequest,
  StarredQuestionItem,
} from './types';
import { createUnsavedAnswersSource, unsavedAnswersWriterFor } from './unsaved-answers';

// ---------------------------------------------------------------------------
// API access
// ---------------------------------------------------------------------------

/** Exam API wired with the signed-in student's device copy of unsaved answers. */
const getApi = (studentId: string | null): ExamApi =>
  requireExamApi({ unsaved: createUnsavedAnswersSource(studentId) });

// ---------------------------------------------------------------------------
// Answering state
// ---------------------------------------------------------------------------

export interface UseExamStateReturn {
  currentIndex: number;
  currentQuestion: ExamQuestion | null;
  totalQuestions: number;
  answeredCount: number;
  isAllAnswered: boolean;
  answers: Map<string, ExamAnswerInput>;
  setAnswer: (questionId: string, studentAnswer: string) => void;
  updateTimeSpent: (questionId: string, seconds: number) => void;
  goToNext: () => void;
  goToPrevious: () => void;
  goToQuestion: (index: number) => void;
  getAnswerForQuestion: (questionId: string) => ExamAnswerInput | undefined;
  getAllAnswers: () => ExamAnswerInput[];
  passed: ReadonlySet<number>;
  restoreAnswers: (attempt: ResumableAnswers) => void;
}

export function useExamState(
  questions: ExamQuestion[],
  openedWith?: ResumableAnswers,
): UseExamStateReturn {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState<Map<string, ExamAnswerInput>>(() =>
    openedWith ? answersOf(openedWith) : new Map(),
  );
  const [passed, setPassed] = useState<ReadonlySet<number>>(() =>
    openedWith ? questionsPassed(openedWith) : new Set(),
  );

  const currentQuestion = questions[currentIndex] || null;
  const totalQuestions = questions.length;
  const answeredCount = answers.size;
  const isAllAnswered = answeredCount === totalQuestions;

  const setAnswer = useCallback((questionId: string, studentAnswer: string) => {
    setAnswers((prev) => withAnswer(prev, questionId, studentAnswer));
  }, []);

  const updateTimeSpent = useCallback((questionId: string, seconds: number) => {
    setAnswers((prev) => withTimeSpent(prev, questionId, seconds));
  }, []);

  const goToQuestion = useCallback(
    (index: number) => {
      if (index < 0 || index >= totalQuestions) return;
      setPassed((prev) => (prev.has(currentIndex) ? prev : new Set(prev).add(currentIndex)));
      setCurrentIndex(index);
    },
    [currentIndex, totalQuestions],
  );

  const goToNext = useCallback(
    () => goToQuestion(currentIndex + 1),
    [goToQuestion, currentIndex],
  );

  const goToPrevious = useCallback(
    () => goToQuestion(currentIndex - 1),
    [goToQuestion, currentIndex],
  );

  const getAnswerForQuestion = useCallback(
    (questionId: string) => answers.get(questionId),
    [answers],
  );

  const getAllAnswers = useCallback((): ExamAnswerInput[] => Array.from(answers.values()), [answers]);

  const restoreAnswers = useCallback((attempt: ResumableAnswers) => {
    setAnswers(answersOf(attempt));
    setPassed(questionsPassed(attempt));
  }, []);

  return {
    currentIndex,
    currentQuestion,
    totalQuestions,
    answeredCount,
    isAllAnswered,
    answers,
    setAnswer,
    updateTimeSpent,
    goToNext,
    goToPrevious,
    goToQuestion,
    getAnswerForQuestion,
    getAllAnswers,
    passed,
    restoreAnswers,
  };
}

// ---------------------------------------------------------------------------
// Timer
// ---------------------------------------------------------------------------

export interface UseExamTimerOptions {
  timeLimitMinutes: number | null;
  startedAt?: string | null;
  clockOffsetMs?: number | null;
  onTimeUp?: () => void;
}

export function useExamTimer({
  timeLimitMinutes,
  startedAt,
  clockOffsetMs,
  onTimeUp,
}: UseExamTimerOptions): ExamTimerReturn {
  const totalSeconds = totalTimerSeconds(timeLimitMinutes);
  const startedMs = useMemo(() => parseTimestampMs(startedAt), [startedAt]);
  const offsetMs = clockOffsetMs ?? 0;

  const onTimeUpRef = useRef(onTimeUp);
  useEffect(() => {
    onTimeUpRef.current = onTimeUp;
  }, [onTimeUp]);

  const compute = useCallback(
    (): TimerSnapshot =>
      computeTimerSnapshot(
        { timeLimitMinutes, startedAt, clockOffsetMs: offsetMs },
        Date.now(),
      ),
    [timeLimitMinutes, startedAt, offsetMs],
  );

  const [snapshot, setSnapshot] = useState<TimerSnapshot>(compute);
  const firedForRef = useRef<number | null>(null);

  const recompute = useCallback(() => {
    const next = compute();
    setSnapshot((prev) =>
      prev.remainingSeconds === next.remainingSeconds &&
      prev.elapsedSeconds === next.elapsedSeconds &&
      prev.isTimeUp === next.isTimeUp
        ? prev
        : next,
    );
    if (next.isTimeUp && startedMs !== null && firedForRef.current !== startedMs) {
      firedForRef.current = startedMs;
      onTimeUpRef.current?.();
    }
  }, [compute, startedMs]);

  const isRunning = startedMs !== null && !snapshot.isTimeUp;

  useEffect(() => {
    recompute();
  }, [recompute]);

  useEffect(() => {
    if (!isRunning) return;
    const id = setInterval(recompute, 1000);
    return () => clearInterval(id);
  }, [isRunning, recompute]);

  // iOS/Android freeze JS timers while the app is in the background.
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') recompute();
    });
    return () => subscription.remove();
  }, [recompute]);

  return buildTimerReturn(snapshot, totalSeconds > 0, startedAt);
}

export interface ExamDeadline {
  hasTimeLimit: boolean;
  isTimeUp: boolean;
  timeLimitMinutes: number | null;
  startedAt?: string | null;
  clockOffsetMs?: number | null;
  /** Reads the elapsed time from the wall clock when needed (e.g. on submit). */
  elapsedSeconds: () => number;
}

/**
 * Deadline watcher for the exam workspace. Unlike `useExamTimer` it does not
 * update state every second: it schedules a single timeout for the deadline
 * and only re-renders when time actually runs out. The visible countdown is a
 * leaf `ExamClock`, so ticking never re-renders the answering screen.
 */
export function useExamDeadline({
  timeLimitMinutes,
  startedAt,
  clockOffsetMs,
}: Omit<UseExamTimerOptions, 'onTimeUp'>): ExamDeadline {
  const totalSeconds = totalTimerSeconds(timeLimitMinutes);
  const startedMs = useMemo(() => parseTimestampMs(startedAt), [startedAt]);
  const offsetMs = clockOffsetMs ?? 0;
  const compute = useCallback(
    () => computeTimerSnapshot({ timeLimitMinutes, startedAt, clockOffsetMs: offsetMs }, Date.now()),
    [timeLimitMinutes, startedAt, offsetMs],
  );
  const [isTimeUp, setIsTimeUp] = useState(() => compute().isTimeUp);

  useEffect(() => {
    setIsTimeUp(compute().isTimeUp);
    if (startedMs === null || totalSeconds === 0) return;
    const realDueMs = startedMs + totalSeconds * 1000 - offsetMs;
    let id: ReturnType<typeof setTimeout> | null = null;
    const schedule = () => {
      const remainingMs = realDueMs - Date.now();
      if (remainingMs <= 0) {
        setIsTimeUp(true);
        return;
      }
      id = setTimeout(() => setIsTimeUp(true), remainingMs);
    };
    schedule();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state !== 'active') return;
      if (id) clearTimeout(id);
      schedule();
    });
    return () => {
      if (id) clearTimeout(id);
      subscription.remove();
    };
  }, [compute, startedMs, totalSeconds, offsetMs]);

  const elapsedSeconds = useCallback(() => compute().elapsedSeconds, [compute]);

  return {
    hasTimeLimit: totalSeconds > 0,
    isTimeUp,
    timeLimitMinutes: timeLimitMinutes ?? null,
    startedAt,
    clockOffsetMs,
    elapsedSeconds,
  };
}

// ---------------------------------------------------------------------------
// Autosave
// ---------------------------------------------------------------------------

export interface ExamAutosaveHandle {
  status: AutosaveStatus;
  autosave: AnswerAutosave | null;
}

const neverChanges = () => () => undefined;
const savedStatus = (): AutosaveStatus => 'saved';

export function useExamAutosave(
  attempt: Pick<StartExamResponse, 'attemptId' | 'savedAnswers'> | null,
  answers: Map<string, ExamAnswerInput>,
): ExamAutosaveHandle {
  const { session } = useSession();
  const token = session?.token ?? null;
  const studentId = session?.user.id ?? null;
  const [autosave, setAutosave] = useState<AnswerAutosave | null>(null);
  const attemptId = attempt?.attemptId ?? null;
  const savedAnswers = attempt?.savedAnswers;
  // Always send with the current session: after sign-out the token is null,
  // so a page-leave flush can never replay answers with a revoked token.
  const authRef = useRef({ token, studentId });
  authRef.current = { token, studentId };

  useEffect(() => {
    if (!attemptId || !token) return;
    let opened: AnswerAutosave;
    try {
      opened = openExamAutosave({
        attemptId,
        owner: studentId ?? undefined,
        savedAnswers: savedAnswers ?? [],
        send: (batch) => {
          const currentToken = authRef.current.token;
          if (!currentToken) return Promise.reject(new Error('Signed out'));
          return requireExamApi().saveExamAnswers(currentToken, attemptId, batch);
        },
        keepUnsaved: (unsaved) => {
          const currentStudent = authRef.current.studentId;
          if (currentStudent) unsavedAnswersWriterFor(currentStudent).write(attemptId, unsaved);
        },
      });
    } catch {
      return;
    }
    setAutosave(opened);
    return () => {
      opened.leavePage();
      setAutosave(null);
    };
    // Only a new attempt (or session) re-opens the autosave; restored saved
    // answers are read at that moment.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attemptId, token, studentId]);

  useEffect(() => {
    if (autosave && autosave.attemptId === attemptId) autosave.update(answers.values());
  }, [autosave, attemptId, answers]);

  const status = useSyncExternalStore(
    autosave?.subscribe ?? neverChanges,
    autosave?.getStatus ?? savedStatus,
    savedStatus,
  );

  return { status, autosave };
}

// ---------------------------------------------------------------------------
// Handwriting
// ---------------------------------------------------------------------------

/** `HandwritingApi` bound to the signed-in session, or null while signed out. */
export function useExamHandwritingApi(): HandwritingApi | null {
  const { session } = useSession();
  const token = session?.token ?? null;
  return useMemo(() => {
    if (!token) return null;
    const api = getExamApi();
    return api === null ? null : createHandwritingApi(api, token);
  }, [token]);
}

/** Handwriting book for the attempt; pass `null` to keep it closed. */
export function useAnsweringBook(attemptId: string | null): HandwritingBook | null {
  const api = useExamHandwritingApi();
  return useHandwritingBook(attemptId, api);
}

/** One question's saved ink, shaped like the drawing viewer's `WorkPage`. */
export interface InkPage {
  questionId: string;
  number: number;
  content: string;
  imageUrl?: string | null;
  choices: string[];
  strokes: readonly Stroke[];
  height?: number;
}

/** Saved handwriting pages that actually contain ink. */
export const useHandwritingPages = (attemptId: string): RemoteResource<InkPage[]> => {
  const load = useCallback(
    async (token: string): Promise<InkPage[]> => {
      const pages = await getApi(null).fetchHandwriting(token, attemptId);
      const out: InkPage[] = [];
      for (const page of pages) {
        const parsed = parseDocument(page.document);
        if (!parsed.ok || parsed.document.strokes.length === 0) continue;
        out.push({
          questionId: page.questionId,
          number: page.number,
          content: page.content,
          imageUrl: page.imageUrl ?? null,
          choices: page.choices,
          strokes: parsed.document.strokes,
          height: parsed.document.page_size.height,
        });
      }
      return out;
    },
    [attemptId],
  );
  return useRemote(load);
};

// ---------------------------------------------------------------------------
// Data loaders
// ---------------------------------------------------------------------------

export const useQuizInfo = (quizId: string): RemoteResource<QuizInfo> => {
  const load = useCallback(
    (token: string) => getApi(null).fetchQuizInfo(token, quizId),
    [quizId],
  );
  return useRemote(load);
};

export const useExamHistoryList = (quizId: string): RemoteResource<ExamHistoryItem[]> => {
  const load = useCallback(
    (token: string) => getApi(null).fetchExamHistory(token, quizId),
    [quizId],
  );
  return useRemote(load);
};

export const useExamResultData = (attemptId: string): RemoteResource<ExamResultResponse> => {
  const load = useCallback(
    (token: string) => getApi(null).fetchExamResult(token, attemptId),
    [attemptId],
  );
  return useRemote(load);
};

export const useAttemptReviewData = (attemptId: string): RemoteResource<AttemptReview> => {
  const load = useCallback(
    (token: string) => getApi(null).fetchAttemptReview(token, attemptId),
    [attemptId],
  );
  return useRemote(load);
};

export const useAttemptSolutionsData = (
  attemptId: string,
): RemoteResource<AttemptSolutionsResponse> => {
  const load = useCallback(
    (token: string) => getApi(null).fetchAttemptSolutions(token, attemptId),
    [attemptId],
  );
  return useRemote(load);
};

export const useMockExamsData = (): RemoteResource<MockExamSummary[]> => {
  const load = useCallback((token: string) => getApi(null).fetchMockExams(token), []);
  return useRemote(load);
};

export const useStarredQuestionsData = (): RemoteResource<StarredQuestionItem[]> => {
  const load = useCallback((token: string) => getApi(null).fetchStarredQuestions(token), []);
  return useRemote(load);
};

export const useStarredIdsData = (): RemoteResource<ReadonlySet<string>> => {
  const load = useCallback(
    async (token: string) => toStarredSet(await getApi(null).fetchStarredQuestionIds(token)),
    [],
  );
  return useRemote(load);
};

export const useEnrolledCoursesWithCountsData = (): RemoteResource<
  EnrolledCourseQuestionCount[]
> => {
  const load = useCallback((token: string) => getApi(null).fetchEnrolledCoursesWithCounts(token), []);
  return useRemote(load);
};

export const useSavedMixedExamsData = (): RemoteResource<SavedMixedExamResponse[]> => {
  const load = useCallback((token: string) => getApi(null).fetchSavedMixedExams(token), []);
  return useRemote(load);
};

// ---------------------------------------------------------------------------
// Mixed exam builder
// ---------------------------------------------------------------------------

export interface UseMixedExamBuilderReturn extends MixedTotals {
  state: MixedBuilderState;
  selectedCourseIds: string[];
  getCourseCount: (courseId: string) => number;
  isCourseSelected: (courseId: string) => boolean;
  toggleCourse: (courseId: string) => void;
  setCourseCount: (courseId: string, count: number) => void;
  preferStarred: boolean;
  setPreferStarred: (value: boolean) => void;
  /** How many starred questions the "prefer starred" switch would add. */
  starredCount: number;
  buildRequest: () => StartMixedExamRequest;
}

export function useMixedExamBuilder(
  courses: readonly EnrolledCourseQuestionCount[],
  starredIds: readonly string[],
): UseMixedExamBuilderReturn {
  const [state, setState] = useState<MixedBuilderState>(emptyMixedBuilder);
  const availability = useMemo(
    () => new Map(courses.map((c) => [c.courseId, c.totalQuestions])),
    [courses],
  );

  const toggleCourse = useCallback(
    (courseId: string) =>
      setState((prev) => toggleCourseIn(prev, courseId, availability.get(courseId) ?? 0)),
    [availability],
  );
  const setCourseCount = useCallback(
    (courseId: string, count: number) =>
      setState((prev) => setCourseCountIn(prev, courseId, count, availability.get(courseId) ?? 0)),
    [availability],
  );
  const setPreferStarred = useCallback(
    (value: boolean) => setState((prev) => setPreferStarredIn(prev, value)),
    [],
  );
  const getCourseCount = useCallback(
    (courseId: string) => state.counts[courseId] ?? 0,
    [state.counts],
  );
  const isCourseSelected = useCallback(
    (courseId: string) => courseId in state.counts,
    [state.counts],
  );
  const buildRequest = useCallback(
    () => buildMixedRequest(state, starredIds),
    [state, starredIds],
  );

  return {
    ...mixedTotals(state, starredIds),
    state,
    selectedCourseIds: Object.keys(state.counts),
    getCourseCount,
    isCourseSelected,
    toggleCourse,
    setCourseCount,
    preferStarred: state.preferStarred,
    setPreferStarred,
    starredCount: starredIds.length,
    buildRequest,
  };
}
