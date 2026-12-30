/**
 * REST adapter for the True/False quiz.
 *
 * Mirrors the web client's `quizzes/{id}/basic` and `quizzes/{quizId}/submit`
 * endpoints. `createQuizApi` takes an injectable `ApiClient` so tests can
 * supply a fake transport; the exported helpers wire `requireLmsApiClient()`.
 */

import type { ApiClient } from '@/features/learning/api/client';
import { requireLmsApiClient } from '@/features/lms/runtime';

import type {
  Quiz,
  QuizQuestion,
  SubmitQuizSessionRequest,
  SubmitQuizSessionResponse,
} from './types';

const asString = (value: unknown, fallback = ''): string =>
  typeof value === 'string' ? value : fallback;

const asRecord = (value: unknown): Record<string, unknown> =>
  typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};

export const mapQuizQuestion = (raw: unknown, index: number): QuizQuestion => {
  const record = asRecord(raw);
  const rawChoices = record.choices;
  const rawCorrect = record.correctAnswer;
  const imageUrl = asString(record.imageUrl).trim();
  return {
    id: asString(record.id) || `question-${index + 1}`,
    questionType: asString(record.questionType, 'TRUE_FALSE'),
    content: asString(record.content),
    imageUrl: imageUrl.length > 0 ? imageUrl : null,
    choices: Array.isArray(rawChoices)
      ? rawChoices.filter((choice): choice is string => typeof choice === 'string')
      : [],
    explanation: asString(record.explanation),
    correctAnswer: Array.isArray(rawCorrect)
      ? rawCorrect.filter((answer): answer is string => typeof answer === 'string')
      : asString(rawCorrect),
  };
};

export const mapQuizBasic = (raw: unknown): Quiz => {
  const record = asRecord(raw);
  const questions = Array.isArray(record.questions) ? record.questions : [];
  return {
    id: asString(record.id),
    title: asString(record.title),
    quizType: asString(record.quizType),
    questions: questions.map(mapQuizQuestion),
  };
};

export const mapSubmitResponse = (raw: unknown): SubmitQuizSessionResponse => {
  const record = asRecord(raw);
  return {
    quizId: asString(record.quizId),
    totalAttempts: typeof record.totalAttempts === 'number' ? record.totalAttempts : 0,
    correctAttempts: typeof record.correctAttempts === 'number' ? record.correctAttempts : 0,
    scorePercentage: typeof record.scorePercentage === 'number' ? record.scorePercentage : 0,
    performanceLevel: asString(record.performanceLevel),
    passed: record.passed === true,
  };
};

export type QuizApi = {
  fetchQuizById: (token: string, id: string) => Promise<Quiz>;
  submitQuizSession: (
    token: string,
    request: SubmitQuizSessionRequest,
  ) => Promise<SubmitQuizSessionResponse>;
};

export const createQuizApi = (client: ApiClient): QuizApi => ({
  fetchQuizById: async (token, id) => {
    const response = await client.request(`/quizzes/${encodeURIComponent(id)}/basic`, {
      method: 'GET',
      token,
    });
    return mapQuizBasic(response);
  },
  submitQuizSession: async (token, request) => {
    const response = await client.request(
      `/quizzes/${encodeURIComponent(request.quizId)}/submit`,
      { method: 'POST', token, body: request },
    );
    return mapSubmitResponse(response);
  },
});

export const fetchQuizById = async (id: string, token: string): Promise<Quiz> =>
  createQuizApi(requireLmsApiClient()).fetchQuizById(token, id);

export const submitQuizSession = async (
  request: SubmitQuizSessionRequest,
  token: string,
): Promise<SubmitQuizSessionResponse> =>
  createQuizApi(requireLmsApiClient()).submitQuizSession(token, request);
