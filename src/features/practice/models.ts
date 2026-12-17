import type { PracticeAnswerValue, PracticeResult } from './api/types';

export type PracticeAnswerStatus = 'pending' | 'saved' | 'failed';

export type PracticeAttemptStatus = 'in-progress' | 'completed';

export type PracticeAttemptRecord = {
  id: string;
  accountId: string;
  practiceSetId: string;
  practiceSetTitle: string;
  status: PracticeAttemptStatus;
  startedAt: string;
  updatedAt: string;
  completedAt: string | null;
  /** Present once the LMS returned a result for this attempt. */
  result: PracticeResult | null;
};

export type PracticeAnswerRecord = {
  attemptId: string;
  questionId: string;
  questionIndex: number;
  value: PracticeAnswerValue;
  status: PracticeAnswerStatus;
  updatedAt: string;
  savedAt: string | null;
  errorMessage: string | null;
};
