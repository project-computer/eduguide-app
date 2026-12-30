/**
 * Pure mixed-exam builder rules, ported from the web client's
 * `hooks/use-mixed-exam-builder.ts`.
 *
 * Mobile simplification: the explicit starred selection is driven by the
 * "prefer starred" switch — when it is on, the student's starred question ids
 * are sent along with `preferStarred: true`; when it is off, no starred ids
 * are sent.
 */

import type {
  EnrolledCourseQuestionCount,
  StartMixedExamRequest,
} from './types';

export const DEFAULT_PER_COURSE_COUNT = 5;
export const MAX_TOTAL_QUESTIONS = 100;

export interface MixedBuilderState {
  /** Selected courses with their question count. */
  counts: Readonly<Record<string, number>>;
  preferStarred: boolean;
}

export const emptyMixedBuilder: MixedBuilderState = { counts: {}, preferStarred: false };

/** Clamps a per-course count into `1..totalQuestions` (0 when the course has no questions). */
export const clampCourseCount = (totalQuestions: number, count: number): number => {
  if (totalQuestions <= 0) return 0;
  const safe = Number.isFinite(count) ? Math.floor(count) : DEFAULT_PER_COURSE_COUNT;
  return Math.min(Math.max(1, safe), totalQuestions);
};

export function toggleCourse(
  state: MixedBuilderState,
  courseId: string,
  totalQuestions: number,
): MixedBuilderState {
  if (courseId in state.counts) {
    const next = { ...state.counts };
    delete next[courseId];
    return { ...state, counts: next };
  }
  const count = clampCourseCount(totalQuestions, DEFAULT_PER_COURSE_COUNT);
  if (count <= 0) return state;
  return { ...state, counts: { ...state.counts, [courseId]: count } };
}

export function setCourseCount(
  state: MixedBuilderState,
  courseId: string,
  count: number,
  totalQuestions: number,
): MixedBuilderState {
  if (!(courseId in state.counts)) return state;
  return {
    ...state,
    counts: { ...state.counts, [courseId]: clampCourseCount(totalQuestions, count) },
  };
}

export function setPreferStarred(state: MixedBuilderState, preferStarred: boolean): MixedBuilderState {
  return state.preferStarred === preferStarred ? state : { ...state, preferStarred };
}

export interface MixedTotals {
  totalRandom: number;
  totalStarred: number;
  totalQuestions: number;
  canStart: boolean;
}

export function mixedTotals(
  state: MixedBuilderState,
  starredIds: readonly string[],
): MixedTotals {
  const totalRandom = Object.values(state.counts).reduce((sum, n) => sum + n, 0);
  const totalStarred = state.preferStarred ? starredIds.length : 0;
  const totalQuestions = totalRandom + totalStarred;
  return {
    totalRandom,
    totalStarred,
    totalQuestions,
    canStart: totalQuestions >= 1 && totalQuestions <= MAX_TOTAL_QUESTIONS,
  };
}

export function buildMixedRequest(
  state: MixedBuilderState,
  starredIds: readonly string[],
): StartMixedExamRequest {
  return {
    courses: Object.entries(state.counts).map(([courseId, count]) => ({ courseId, count })),
    preferStarred: state.preferStarred,
    starredQuestionIds: state.preferStarred ? [...starredIds] : [],
  };
}

/** Courses that can actually contribute questions. */
export const selectableCourses = (
  courses: readonly EnrolledCourseQuestionCount[],
): EnrolledCourseQuestionCount[] => courses.filter((c) => c.totalQuestions > 0);
