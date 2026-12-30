/**
 * Route helpers for the homework hub. Exam routes are owned by the exam
 * feature; the app router resolves them by file path, so the pathname is cast
 * because typed routes are generated from another agent's screens.
 */

import { router } from 'expo-router';

export const openExam = (examId: string, params: Record<string, string> = {}): void => {
  router.push({
    pathname: '/exam/[quizId]',
    params: { quizId: examId, ...params },
  } as never);
};

export const openExamResult = (attemptId: string): void => {
  router.push({
    pathname: '/exam/result/[attemptId]',
    params: { attemptId },
  } as never);
};

export const openTrueFalseQuiz = (quizId: string): void => {
  router.push({
    pathname: '/quiz/tf/[quizId]/intro',
    params: { quizId },
  } as never);
};
