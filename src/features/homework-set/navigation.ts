import { router } from 'expo-router';

import type { RoundKind } from './types';

export interface ExamRouteParams {
  quizId: string;
  attemptId: string;
  kind: RoundKind;
  chunk: number;
  setId: string;
  title: string;
  totalQuestions: number;
}

/**
 * Opens the exam screen owned by the exam feature. Params are passed exactly
 * as the exam screen expects (see the homework-set integration notes).
 */
export const pushExam = (params: ExamRouteParams): void => {
  router.push({
    pathname: '/exam/[quizId]',
    params: {
      quizId: params.quizId,
      attemptId: params.attemptId,
      kind: params.kind,
      chunk: String(params.chunk),
      setId: params.setId,
      title: params.title,
      totalQuestions: String(params.totalQuestions),
    },
  } as never);
};

export const openPath = (path: string): void => {
  router.push(path as never);
};

export const replacePath = (path: string): void => {
  router.replace(path as never);
};

export const leaveToCourseHome = (): void => {
  if (router.canGoBack()) router.back();
  else router.replace('/(tabs)' as never);
};
