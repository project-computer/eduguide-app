/**
 * Types for the True/False quiz, ported from the web client
 * (`features/quiz/types/quiz.types.ts` + `features/quiz/api/quiz.api.ts`).
 */

export type UUID = string;

export interface QuizQuestion {
  id: UUID;
  questionType: string;
  content: string;
  imageUrl: string | null;
  choices: string[];
  explanation: string;
  correctAnswer: string | string[];
}

export interface Quiz {
  id: UUID;
  title: string;
  quizType: string;
  questions: QuizQuestion[];
}

export interface AttemptInput {
  questionId: string;
  studentAnswer: string;
}

export interface SubmitQuizSessionRequest {
  sessionId: string;
  quizId: string;
  attempts: AttemptInput[];
  timeSpentSeconds: number;
}

export interface SubmitQuizSessionResponse {
  quizId: string;
  totalAttempts: number;
  correctAttempts: number;
  scorePercentage: number;
  performanceLevel: string;
  passed: boolean;
}
