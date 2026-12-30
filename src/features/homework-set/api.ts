/**
 * REST adapter for homework sets. Mirrors the web client's
 * `homework-set.api.ts`; every response is mapped defensively so a missing
 * array/field never crashes a screen. `createHomeworkSetApi` takes an
 * injectable `ApiClient` for unit tests.
 */

import type { ApiClient } from '@/features/learning/api/client';
import { requireLmsApiClient } from '@/features/lms/runtime';

import type {
  CheckAnswerResponse,
  HomeworkSet,
  PracticeQuestion,
  QuestionState,
  RoundKind,
  RoundQuestion,
  RoundResult,
  SetAttempt,
  SetChunk,
  SetQuestion,
  SetStep,
  Solution,
  StartRoundResponse,
} from './types';

const asRecord = (value: unknown): Record<string, unknown> =>
  typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};

const asString = (value: unknown, fallback = ''): string =>
  typeof value === 'string' ? value : fallback;

const asNumber = (value: unknown, fallback = 0): number =>
  typeof value === 'number' && Number.isFinite(value) ? value : fallback;

const asBool = (value: unknown): boolean => value === true;

const nullableString = (value: unknown): string | null => {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
};

const nullableNumber = (value: unknown): number | null =>
  typeof value === 'number' && Number.isFinite(value) ? value : null;

const stringList = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];

const numberList = (value: unknown): number[] =>
  Array.isArray(value)
    ? value.filter((item): item is number => typeof item === 'number' && Number.isFinite(item))
    : [];

const QUESTION_STATES: readonly QuestionState[] = ['todo', 'wrong', 'self', 'helped'];
const ROUND_KINDS: readonly RoundKind[] = ['chunk', 'full', 'retry'];
const CHUNK_STATUSES: readonly SetChunk['status'][] = ['locked', 'open', 'passed'];
const SET_STATUSES: readonly HomeworkSet['status'][] = ['open', 'retry', 'passed'];
const STEP_KINDS: readonly SetStep['kind'][] = [
  'practice',
  'practice_wrong',
  'chunk_quiz',
  'full',
  'retry',
  'done',
];

const oneOf = <T extends string>(value: unknown, allowed: readonly T[], fallback: T): T =>
  typeof value === 'string' && (allowed as readonly string[]).includes(value)
    ? (value as T)
    : fallback;

export const mapSetQuestion = (raw: unknown, index = 0): SetQuestion => {
  const record = asRecord(raw);
  return {
    number: asNumber(record.number, index + 1),
    questionId: asString(record.questionId),
    status: oneOf(record.status, QUESTION_STATES, 'todo'),
    answers: Math.max(0, Math.floor(asNumber(record.answers, 0))),
    solutions: Math.max(0, Math.floor(asNumber(record.solutions, 0))),
  };
};

export const mapPracticeQuestion = (
  raw: unknown,
  index = 0,
): PracticeQuestion => {
  const record = asRecord(raw);
  const base = mapSetQuestion(record, index);
  return {
    ...base,
    content: asString(record.content),
    imageUrl: nullableString(record.imageUrl),
    choices: stringList(record.choices),
    revision: Math.floor(asNumber(record.revision, 0)),
    ...(record.document === undefined ? {} : { document: record.document }),
  };
};

export const mapChunk = (raw: unknown, index = 0): SetChunk => {
  const record = asRecord(raw);
  const from = asNumber(record.from, 0);
  const to = asNumber(record.to, from);
  return {
    index: Math.floor(asNumber(record.index, index)),
    from,
    to,
    status: oneOf(record.status, CHUNK_STATUSES, 'locked'),
    solved: Math.max(0, Math.floor(asNumber(record.solved, 0))),
    attempts: Math.max(0, Math.floor(asNumber(record.attempts, 0))),
    lastAttempt: nullableString(record.lastAttempt),
    toPractise: numberList(record.toPractise),
  };
};

export const mapAttempt = (raw: unknown): SetAttempt => {
  const record = asRecord(raw);
  return {
    attemptId: asString(record.attemptId),
    kind: oneOf(record.kind, ROUND_KINDS, 'full'),
    chunk: nullableNumber(record.chunk),
    number: Math.max(0, Math.floor(asNumber(record.number, 0))),
    finished: asBool(record.finished),
    totalQuestions: Math.max(0, Math.floor(asNumber(record.totalQuestions, 0))),
    correctAnswers: Math.max(0, Math.floor(asNumber(record.correctAnswers, 0))),
  };
};

export const mapStep = (raw: unknown): SetStep => {
  const record = asRecord(raw);
  return {
    kind: oneOf(record.kind, STEP_KINDS, 'done'),
    chunk: nullableNumber(record.chunk),
    question: nullableNumber(record.question),
    count: Math.max(0, Math.floor(asNumber(record.count, 0))),
    running: nullableString(record.running),
  };
};

export const mapSolution = (raw: unknown): Solution => {
  const record = asRecord(raw);
  return {
    number: asNumber(record.number, 0),
    videoUrl: nullableString(record.videoUrl),
    fileUrl: nullableString(record.fileUrl),
  };
};

export const mapRoundQuestion = (raw: unknown, index = 0): RoundQuestion => {
  const record = asRecord(raw);
  const solutionRaw = record.solution;
  return {
    number: asNumber(record.number, index + 1),
    questionId: asString(record.questionId),
    content: asString(record.content),
    imageUrl: nullableString(record.imageUrl),
    choices: stringList(record.choices),
    studentAnswer: asString(record.studentAnswer),
    correct: asBool(record.correct),
    correctAnswer:
      typeof record.correctAnswer === 'string'
        ? record.correctAnswer
        : nullableString(record.correctAnswer),
    solution:
      typeof solutionRaw === 'object' && solutionRaw !== null
        ? mapSolution(solutionRaw)
        : null,
  };
};

export const mapHomeworkSet = (raw: unknown): HomeworkSet => {
  const record = asRecord(raw);
  const nextSetRaw = asRecord(record.nextSet);
  const hasNextSet = typeof record.nextSet === 'object' && record.nextSet !== null;
  return {
    setId: asString(record.setId),
    number: Math.floor(asNumber(record.number, 1)),
    moduleId: asString(record.moduleId),
    courseId: asString(record.courseId),
    courseName: asString(record.courseName),
    totalQuestions: Math.max(0, Math.floor(asNumber(record.totalQuestions, 0))),
    passPercent: asNumber(record.passPercent, 80),
    minutesPerQuestion: asNumber(record.minutesPerQuestion, 0),
    status: oneOf(record.status, SET_STATUSES, 'open'),
    chunks: Array.isArray(record.chunks)
      ? record.chunks.map((chunk, index) => mapChunk(chunk, index))
      : [],
    questions: Array.isArray(record.questions)
      ? record.questions.map((question, index) => mapSetQuestion(question, index))
      : [],
    remaining: numberList(record.remaining),
    retryOf: nullableString(record.retryOf),
    attempts: Array.isArray(record.attempts)
      ? record.attempts.map(mapAttempt)
      : [],
    next: mapStep(record.next),
    nextSet: hasNextSet
      ? {
          setId: asString(nextSetRaw.setId),
          number: Math.floor(asNumber(nextSetRaw.number, 0)),
          moduleId: asString(nextSetRaw.moduleId),
        }
      : null,
  };
};

export const mapChunkQuestions = (raw: unknown): PracticeQuestion[] => {
  const record = asRecord(raw);
  const questions = Array.isArray(record.questions)
    ? record.questions
    : Array.isArray(raw)
      ? raw
      : [];
  return questions.map((question, index) => mapPracticeQuestion(question, index));
};

export const mapRoundResult = (raw: unknown): RoundResult => {
  const record = asRecord(raw);
  const base = mapAttempt(record);
  return {
    ...base,
    passed: asBool(record.passed),
    keyShown: asBool(record.keyShown),
    timeSpentSeconds: Math.max(0, asNumber(record.timeSpentSeconds, 0)),
    minutes: Math.max(0, asNumber(record.minutes, 0)),
    questions: Array.isArray(record.questions)
      ? record.questions.map((question, index) => mapRoundQuestion(question, index))
      : [],
  };
};

export const mapCheckAnswer = (raw: unknown): CheckAnswerResponse => {
  const record = asRecord(raw);
  return {
    correct: asBool(record.correct),
    question: mapSetQuestion(record.question, 0),
  };
};

export const mapStartRound = (raw: unknown): StartRoundResponse => {
  const record = asRecord(raw);
  return {
    attemptId: asString(record.attemptId),
    quizId: asString(record.quizId),
  };
};

const base = (setId: string) => `/homework/sets/${encodeURIComponent(setId)}`;

export type HomeworkSetApi = {
  fetchSet: (token: string, setId: string) => Promise<HomeworkSet>;
  fetchChunk: (token: string, setId: string, index: number) => Promise<PracticeQuestion[]>;
  checkAnswer: (
    token: string,
    setId: string,
    questionId: string,
    answer: string,
  ) => Promise<CheckAnswerResponse>;
  openSolution: (token: string, setId: string, questionId: string) => Promise<Solution>;
  startRound: (
    token: string,
    setId: string,
    kind: RoundKind,
    chunk?: number,
  ) => Promise<StartRoundResponse>;
  fetchRoundResult: (token: string, setId: string, attemptId: string) => Promise<RoundResult>;
};

export const createHomeworkSetApi = (client: ApiClient): HomeworkSetApi => ({
  fetchSet: async (token, setId) => {
    const response = await client.request(base(setId), { method: 'GET', token });
    return mapHomeworkSet(response);
  },
  fetchChunk: async (token, setId, index) => {
    const response = await client.request(`${base(setId)}/chunks/${index}`, {
      method: 'GET',
      token,
    });
    return mapChunkQuestions(response);
  },
  checkAnswer: async (token, setId, questionId, answer) => {
    const response = await client.request(`${base(setId)}/answers`, {
      method: 'POST',
      token,
      body: { questionId, answer },
    });
    return mapCheckAnswer(response);
  },
  openSolution: async (token, setId, questionId) => {
    const response = await client.request(`${base(setId)}/solutions`, {
      method: 'POST',
      token,
      body: { questionId },
    });
    return mapSolution(response);
  },
  startRound: async (token, setId, kind, chunk = 0) => {
    const response = await client.request(`${base(setId)}/start`, {
      method: 'POST',
      token,
      body: { kind, chunk },
    });
    return mapStartRound(response);
  },
  fetchRoundResult: async (token, setId, attemptId) => {
    const response = await client.request(
      `${base(setId)}/attempts/${encodeURIComponent(attemptId)}`,
      { method: 'GET', token },
    );
    return mapRoundResult(response);
  },
});

export const requireHomeworkSetApi = (): HomeworkSetApi =>
  createHomeworkSetApi(requireLmsApiClient());

export const fetchSet = (token: string, setId: string) =>
  requireHomeworkSetApi().fetchSet(token, setId);

export const fetchChunk = (token: string, setId: string, index: number) =>
  requireHomeworkSetApi().fetchChunk(token, setId, index);

export const checkAnswer = (
  token: string,
  setId: string,
  questionId: string,
  answer: string,
) => requireHomeworkSetApi().checkAnswer(token, setId, questionId, answer);

export const openSolution = (token: string, setId: string, questionId: string) =>
  requireHomeworkSetApi().openSolution(token, setId, questionId);

export const startRound = (
  token: string,
  setId: string,
  kind: RoundKind,
  chunk = 0,
) => requireHomeworkSetApi().startRound(token, setId, kind, chunk);

export const fetchRoundResult = (token: string, setId: string, attemptId: string) =>
  requireHomeworkSetApi().fetchRoundResult(token, setId, attemptId);
