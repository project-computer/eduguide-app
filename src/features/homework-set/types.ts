/**
 * Types for homework sets, copied from the web client's
 * `features/homework-set/homework-set.types.ts`.
 */

export type QuestionState = 'todo' | 'wrong' | 'self' | 'helped';
export type RoundKind = 'chunk' | 'full' | 'retry';

export interface SetQuestion {
  number: number;
  questionId: string;
  status: QuestionState;
  answers: number;
  solutions: number;
}

export interface SetChunk {
  index: number;
  from: number;
  to: number;
  status: 'locked' | 'open' | 'passed';
  solved: number;
  attempts: number;
  lastAttempt: string | null;
  toPractise: number[];
}

export interface SetAttempt {
  attemptId: string;
  kind: RoundKind;
  chunk: number | null;
  number: number;
  finished: boolean;
  totalQuestions: number;
  correctAnswers: number;
}

export interface SetStep {
  kind: 'practice' | 'practice_wrong' | 'chunk_quiz' | 'full' | 'retry' | 'done';
  chunk: number | null;
  question: number | null;
  count: number;
  running: string | null;
}

export interface HomeworkSet {
  setId: string;
  number: number;
  moduleId: string;
  courseId: string;
  courseName: string;
  totalQuestions: number;
  passPercent: number;
  minutesPerQuestion: number;
  status: 'open' | 'retry' | 'passed';
  chunks: SetChunk[];
  questions: SetQuestion[];
  remaining: number[];
  retryOf: string | null;
  attempts: SetAttempt[];
  next: SetStep;
  nextSet: { setId: string; number: number; moduleId: string } | null;
}

export interface PracticeQuestion extends SetQuestion {
  content: string;
  imageUrl: string | null;
  choices: string[];
  revision: number;
  document?: unknown;
}

export interface Solution {
  number: number;
  videoUrl: string | null;
  fileUrl: string | null;
}

export interface RoundQuestion {
  number: number;
  questionId: string;
  content: string;
  imageUrl: string | null;
  choices: string[];
  studentAnswer: string;
  correct: boolean;
  correctAnswer: string | null;
  solution: Solution | null;
}

export interface RoundResult extends SetAttempt {
  passed: boolean;
  keyShown: boolean;
  timeSpentSeconds: number;
  minutes: number;
  questions: RoundQuestion[];
}

export interface StartRoundResponse {
  attemptId: string;
  quizId: string;
}

export interface CheckAnswerResponse {
  correct: boolean;
  question: SetQuestion;
}
