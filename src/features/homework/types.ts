/**
 * Types for the homework hub, ported from the web client's
 * `features/homework/types/homework.types.ts` and the exam types it consumes.
 * Declared locally (not imported from `@/features/exam`) so this feature does
 * not depend on another team's module.
 */

export type HomeworkStatus = 'todo' | 'self' | 'solution' | 'written';

export interface HomeworkProgressItem {
  questionIndex: number;
  status: HomeworkStatus;
  rounds: number;
  solutionOpenedAt: string;
  updatedAt: string;
}

export interface HomeworkProgressResponse {
  items: HomeworkProgressItem[];
}

export type SaveHomeworkProgressResponse = HomeworkProgressItem;

export interface SaveHomeworkProgressRequest {
  questionIndex: number;
  status: HomeworkStatus;
  rounds: number;
}

export interface SubExamItem {
  id: string;
  title: string;
  totalQuestions: number;
  timeLimit?: number;
}

export interface HomeworkHistoryItem {
  attemptId: string;
  attemptNumber: number;
  quizTitle: string;
  score: number;
  scorePercentage: number;
  totalQuestions: number;
  correctAnswers: number;
  performanceLevel: string;
  timeSpentSeconds: number;
  isBaseline: boolean;
  isBestAttempt: boolean;
  status: string;
  startedAt: string;
  completedAt: string | null;
  rank?: number;
}

export interface QuizInfo {
  quizId: string;
  title: string;
  totalQuestions: number;
  timeLimit: number | null;
  passingScore: number;
}

export interface SolutionItem {
  questionNumber: number;
  questionId: string;
  questionContent: string;
  imageUrl?: string;
  studentAnswer: string;
  correctAnswer: string;
  isCorrect: boolean;
  explanation?: string;
  solutionVideoUrl?: string;
  solutionFileUrl?: string;
  lessonTitle?: string;
  courseName?: string;
}

export interface AttemptSolutionsResponse {
  attemptId: string;
  solutions: SolutionItem[];
}
