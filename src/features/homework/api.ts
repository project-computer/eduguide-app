/**
 * REST adapter for the homework hub.
 *
 * Mirrors the web client's `homework.api.ts` plus the handful of exam/attempt
 * endpoints the hub needs (sub-exams, homework history, quiz info, attempt
 * solutions). Endpoints are implemented locally so the feature stays
 * independent from `@/features/exam`.
 */

import type { ApiClient } from '@/features/learning/api/client';
import { requireLmsApiClient } from '@/features/lms/runtime';

import type {
  AttemptSolutionsResponse,
  HomeworkHistoryItem,
  HomeworkProgressItem,
  QuizInfo,
  SaveHomeworkProgressResponse,
  SolutionItem,
  SubExamItem,
} from './types';

export const VALID_HOMEWORK_STATUSES = ['todo', 'self', 'solution', 'written'] as const;

const asRecord = (value: unknown): Record<string, unknown> =>
  typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};

const asString = (value: unknown, fallback = ''): string =>
  typeof value === 'string' ? value : fallback;

const asNumber = (value: unknown, fallback = 0): number =>
  typeof value === 'number' && Number.isFinite(value) ? value : fallback;

const asBoolean = (value: unknown): boolean => value === true;

const optionalString = (value: unknown): string | undefined => {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
};

export const isHomeworkStatus = (value: unknown): value is HomeworkProgressItem['status'] =>
  typeof value === 'string' && (VALID_HOMEWORK_STATUSES as readonly string[]).includes(value);

export const mapProgressItem = (raw: unknown): HomeworkProgressItem | null => {
  const record = asRecord(raw);
  if (typeof record.questionIndex !== 'number' || !Number.isInteger(record.questionIndex)) {
    return null;
  }
  if (!isHomeworkStatus(record.status)) return null;
  return {
    questionIndex: record.questionIndex,
    status: record.status,
    rounds: Math.max(0, Math.floor(asNumber(record.rounds, 0))),
    solutionOpenedAt: asString(record.solutionOpenedAt),
    updatedAt: asString(record.updatedAt),
  };
};

export const mapProgressItems = (raw: unknown): HomeworkProgressItem[] => {
  const items = Array.isArray(raw)
    ? raw
    : Array.isArray(asRecord(raw).items)
      ? (asRecord(raw).items as unknown[])
      : [];
  return items.flatMap((item) => {
    const mapped = mapProgressItem(item);
    return mapped ? [mapped] : [];
  });
};

export const mapSaveProgressResponse = (
  raw: unknown,
  fallback: { questionIndex: number; status: HomeworkProgressItem['status']; rounds: number },
): SaveHomeworkProgressResponse => {
  const mapped = mapProgressItem(raw);
  if (mapped) return mapped;
  const now = new Date().toISOString();
  return {
    questionIndex: fallback.questionIndex,
    status: fallback.status,
    rounds: fallback.rounds,
    solutionOpenedAt: '',
    updatedAt: now,
  };
};

export const mapSubExam = (raw: unknown): SubExamItem | null => {
  const record = asRecord(raw);
  const id = asString(record.id);
  if (id.length === 0) return null;
  const timeLimit = typeof record.timeLimit === 'number' && Number.isFinite(record.timeLimit)
    ? record.timeLimit
    : undefined;
  return {
    id,
    title: asString(record.title),
    totalQuestions: Math.max(0, Math.floor(asNumber(record.totalQuestions, 0))),
    ...(timeLimit === undefined ? {} : { timeLimit }),
  };
};

export const mapSubExams = (raw: unknown): SubExamItem[] => {
  const list = Array.isArray(raw)
    ? raw
    : Array.isArray(asRecord(raw).items)
      ? (asRecord(raw).items as unknown[])
      : [];
  return list.flatMap((item) => {
    const mapped = mapSubExam(item);
    return mapped ? [mapped] : [];
  });
};

export const mapHistoryItem = (raw: unknown): HomeworkHistoryItem | null => {
  const record = asRecord(raw);
  const attemptId = asString(record.attemptId);
  if (attemptId.length === 0) return null;
  const completedAt = typeof record.completedAt === 'string' ? record.completedAt : null;
  const rank = typeof record.rank === 'number' && Number.isFinite(record.rank) ? record.rank : undefined;
  return {
    attemptId,
    attemptNumber: asNumber(record.attemptNumber, 0),
    quizTitle: asString(record.quizTitle),
    score: asNumber(record.score, 0),
    scorePercentage: asNumber(record.scorePercentage, 0),
    totalQuestions: Math.max(0, Math.floor(asNumber(record.totalQuestions, 0))),
    correctAnswers: Math.max(0, Math.floor(asNumber(record.correctAnswers, 0))),
    performanceLevel: asString(record.performanceLevel),
    timeSpentSeconds: asNumber(record.timeSpentSeconds, 0),
    isBaseline: asBoolean(record.isBaseline),
    isBestAttempt: asBoolean(record.isBestAttempt),
    status: asString(record.status),
    startedAt: asString(record.startedAt),
    completedAt,
    ...(rank === undefined ? {} : { rank }),
  };
};

export const mapHomeworkHistory = (raw: unknown): HomeworkHistoryItem[] => {
  const list = Array.isArray(raw) ? raw : [];
  return list.flatMap((item) => {
    const mapped = mapHistoryItem(item);
    return mapped ? [mapped] : [];
  });
};

export const mapQuizInfo = (raw: unknown): QuizInfo | null => {
  const record = asRecord(raw);
  const quizId = asString(record.quizId);
  const title = asString(record.title);
  if (quizId.length === 0 && title.length === 0) return null;
  return {
    quizId,
    title,
    totalQuestions: Math.max(0, Math.floor(asNumber(record.totalQuestions, 0))),
    timeLimit: typeof record.timeLimit === 'number' && Number.isFinite(record.timeLimit)
      ? record.timeLimit
      : null,
    passingScore: asNumber(record.passingScore, 0),
  };
};

export const mapSolutionItem = (raw: unknown, index: number): SolutionItem | null => {
  const record = asRecord(raw);
  const questionContent = asString(record.questionContent);
  const questionId = asString(record.questionId);
  if (questionId.length === 0 && questionContent.length === 0) return null;
  return {
    questionNumber: asNumber(record.questionNumber, index + 1),
    questionId,
    questionContent,
    imageUrl: optionalString(record.imageUrl),
    studentAnswer: asString(record.studentAnswer),
    correctAnswer: asString(record.correctAnswer),
    isCorrect: asBoolean(record.isCorrect),
    explanation: optionalString(record.explanation),
    solutionVideoUrl: optionalString(record.solutionVideoUrl),
    solutionFileUrl: optionalString(record.solutionFileUrl),
    lessonTitle: optionalString(record.lessonTitle),
    courseName: optionalString(record.courseName),
  };
};

export const mapAttemptSolutions = (raw: unknown): AttemptSolutionsResponse => {
  const record = asRecord(raw);
  const list = Array.isArray(record.solutions) ? record.solutions : [];
  return {
    attemptId: asString(record.attemptId),
    solutions: list.flatMap((item, index) => {
      const mapped = mapSolutionItem(item, index);
      return mapped ? [mapped] : [];
    }),
  };
};

export type HomeworkApi = {
  fetchHomeworkProgress: (token: string, quizId: string) => Promise<HomeworkProgressItem[]>;
  saveHomeworkProgress: (
    token: string,
    quizId: string,
    questionIndex: number,
    status: HomeworkProgressItem['status'],
    rounds: number,
  ) => Promise<SaveHomeworkProgressResponse>;
  fetchSubExams: (token: string, quizId: string) => Promise<SubExamItem[]>;
  fetchHomeworkHistory: (token: string, quizId: string) => Promise<HomeworkHistoryItem[]>;
  fetchQuizInfo: (token: string, quizId: string) => Promise<QuizInfo | null>;
  fetchAttemptSolutions: (token: string, attemptId: string) => Promise<AttemptSolutionsResponse>;
};

export const createHomeworkApi = (client: ApiClient): HomeworkApi => ({
  fetchHomeworkProgress: async (token, quizId) => {
    const response = await client.request(
      `/homework/${encodeURIComponent(quizId)}/progress`,
      { method: 'GET', token },
    );
    return mapProgressItems(response);
  },
  saveHomeworkProgress: async (token, quizId, questionIndex, status, rounds) => {
    const body = { questionIndex, status, rounds };
    const response = await client.request(
      `/homework/${encodeURIComponent(quizId)}/progress`,
      { method: 'PUT', token, body },
    );
    return mapSaveProgressResponse(response, body);
  },
  fetchSubExams: async (token, quizId) => {
    const response = await client.request(
      `/exams/${encodeURIComponent(quizId)}/sub-exams`,
      { method: 'GET', token },
    );
    return mapSubExams(response);
  },
  fetchHomeworkHistory: async (token, quizId) => {
    const response = await client.request(
      `/exams/${encodeURIComponent(quizId)}/homework-history`,
      { method: 'GET', token },
    );
    return mapHomeworkHistory(response);
  },
  fetchQuizInfo: async (token, quizId) => {
    const response = await client.request(`/exams/${encodeURIComponent(quizId)}/info`, {
      method: 'GET',
      token,
    });
    return mapQuizInfo(response);
  },
  fetchAttemptSolutions: async (token, attemptId) => {
    const response = await client.request(
      `/attempts/${encodeURIComponent(attemptId)}/solutions`,
      { method: 'GET', token },
    );
    return mapAttemptSolutions(response);
  },
});

const runtimeApi = (): HomeworkApi => createHomeworkApi(requireLmsApiClient());

export const fetchHomeworkProgress = (token: string, quizId: string) =>
  runtimeApi().fetchHomeworkProgress(token, quizId);

export const saveHomeworkProgress = (
  token: string,
  quizId: string,
  questionIndex: number,
  status: HomeworkProgressItem['status'],
  rounds: number,
) => runtimeApi().saveHomeworkProgress(token, quizId, questionIndex, status, rounds);

export const fetchSubExams = (token: string, quizId: string) =>
  runtimeApi().fetchSubExams(token, quizId);

export const fetchHomeworkHistory = (token: string, quizId: string) =>
  runtimeApi().fetchHomeworkHistory(token, quizId);

export const fetchQuizInfo = (token: string, quizId: string) =>
  runtimeApi().fetchQuizInfo(token, quizId);

export const fetchAttemptSolutions = (token: string, attemptId: string) =>
  runtimeApi().fetchAttemptSolutions(token, attemptId);
