/**
 * REST adapter for the exam flow (port of the web client's
 * `features/exam/api/exam.api.ts`).
 *
 * Every payload is validated with zod; a malformed response surfaces as
 * `ApiError(invalid_response)` instead of crashing a screen. `ApiClient` is
 * injected so the mapping can be unit tested without a network.
 */

import { z } from 'zod';

import type { ApiClient } from '@/features/learning/api/client';
import { parsePayload } from '@/features/learning/api/payload';
import { requireLmsApiClient } from '@/features/lms/runtime';

import type {
  AssessUnderstandingRequest,
  AttemptReview,
  AttemptSolutionsResponse,
  ConfirmUploadResponse,
  DownloadURLResponse,
  EnrolledCourseQuestionCount,
  ExamAnswerInput,
  ExamHistoryItem,
  ExamResultResponse,
  HandwritingPage,
  HomeworkHistoryItem,
  MockExamSummary,
  PresignedUploadResponse,
  QuizInfo,
  SavedMixedExamResponse,
  SaveMixedExamRequest,
  StartExamResponse,
  StartMixedExamRequest,
  StarredQuestionItem,
  SubExamItem,
  SubmitExamRequest,
  SubmitExamResponse,
  ToggleStarResponse,
} from './types';
import type { UnsavedAnswersSource } from './unsaved-answers';

// ---------------------------------------------------------------------------
// Schemas
// ---------------------------------------------------------------------------

const optionalNumber = z
  .number()
  .nullish()
  .transform((v) => v ?? undefined);
const optionalString = z
  .string()
  .nullish()
  .transform((v) => v ?? undefined);
const optionalBoolean = z
  .boolean()
  .nullish()
  .transform((v) => v ?? undefined);
const nullableString = z
  .string()
  .nullish()
  .transform((v) => v ?? null);
const stringOrEmpty = z
  .string()
  .nullish()
  .transform((v) => v ?? '');

const answerInputSchema = z.object({
  questionId: z.string().min(1),
  studentAnswer: stringOrEmpty,
  timeSpentSeconds: z.number().default(0),
});

const examQuestionSchema = z.object({
  id: z.string().min(1),
  questionType: stringOrEmpty,
  content: stringOrEmpty,
  imageUrl: optionalString,
  choices: z.array(z.string()).default([]),
});

const startExamSchema = z.object({
  attemptId: z.string().min(1),
  quizId: z.string().min(1),
  title: z.string().default(''),
  timeLimit: z.number().nullish().transform((v) => v ?? null),
  requiresFile: z.boolean().default(false),
  startedAt: z.string().min(1),
  dueAt: z.string().default(''),
  serverNow: z.string().optional(),
  clockOffsetMs: z.number().optional(),
  expired: z.boolean().optional(),
  savedAnswers: z.array(answerInputSchema).optional(),
  answersNotYetSaved: z.array(answerInputSchema).optional(),
  questions: z.array(examQuestionSchema),
});

const scorePointSchema = z.object({
  attemptNumber: z.number().default(0),
  score: z.number().default(0),
  timestamp: z.string().default(''),
});

const submitExamSchema = z.object({
  attemptId: z.string().min(1),
  totalQuestions: z.number().default(0),
  correctAnswers: z.number().default(0),
  incorrectAnswers: z.number().default(0),
  scorePercentage: z.number(),
  performanceLevel: z.string().default(''),
  timeSpentSeconds: z.number().default(0),
  autoStarredIds: z.array(z.string()).default([]),
  rank: optionalNumber,
  percentile: optionalNumber,
  examMean: z.number().default(0),
  standardDev: z.number().default(0),
  totalAttempts: z.number().default(0),
  averageScore: z.number().default(0),
  scoreTrajectory: z.array(scorePointSchema).default([]),
  isPassed: optionalBoolean,
  passingScore: optionalNumber,
});

const examHistoryItemSchema = z.object({
  attemptId: z.string().min(1),
  attemptNumber: z.number().default(0),
  score: z.number().default(0),
  scorePercentage: z.number().default(0),
  totalQuestions: z.number().default(0),
  correctAnswers: z.number().default(0),
  performanceLevel: z.string().default(''),
  timeSpentSeconds: z.number().default(0),
  isBaseline: z.boolean().default(false),
  isBestAttempt: z.boolean().default(false),
  status: z.string().default('COMPLETED'),
  startedAt: z.string().default(''),
  completedAt: nullableString,
  rank: optionalNumber,
  hasFile: z.boolean().default(false),
  fileName: optionalString,
});

const examHistorySchema = z.array(examHistoryItemSchema);

const examAnswerResultSchema = z.object({
  questionId: z.string().min(1),
  studentAnswer: stringOrEmpty,
  isCorrect: z.boolean().default(false),
  timeSpentSeconds: z.number().default(0),
});

const examResultSchema = z.object({
  attemptId: z.string().min(1),
  quizId: z.string().min(1),
  scorePercentage: z.number(),
  totalQuestions: z.number().default(0),
  correctAnswers: z.number().default(0),
  performanceLevel: z.string().default(''),
  timeSpentSeconds: z.number().default(0),
  answers: z.array(examAnswerResultSchema).default([]),
  rank: optionalNumber,
  percentile: optionalNumber,
  totalAttempts: z.number().default(0),
  averageScore: z.number().default(0),
  examMean: z.number().default(0),
  standardDev: z.number().default(0),
  scoreTrajectory: z.array(scorePointSchema).default([]),
  startedAt: z.string().default(''),
  completedAt: nullableString,
  hasFile: z.boolean().default(false),
  fileName: optionalString,
  isBaseline: z.boolean().default(false),
  isPassed: optionalBoolean,
  passingScore: optionalNumber,
});

const quizInfoSchema = z.object({
  quizId: z.string().min(1),
  title: z.string().default(''),
  totalQuestions: z.number().default(0),
  timeLimit: z.number().nullish().transform((v) => v ?? null),
  passingScore: z.number().default(0),
});

const reviewQuestionSchema = z.object({
  number: z.number().default(0),
  questionId: z.string().min(1),
  content: z.string().default(''),
  imageUrl: optionalString,
  choices: z.array(z.string()).default([]),
  answered: z.boolean().default(false),
  studentAnswer: stringOrEmpty,
  correctAnswer: stringOrEmpty,
  isCorrect: z.boolean().default(false),
  explanation: optionalString,
  solutionVideoUrl: optionalString,
  solutionFileUrl: optionalString,
});

const attemptReviewSchema = z.object({
  attemptId: z.string().min(1),
  quizId: z.string().default(''),
  timeLimit: z.number().nullish().transform((v) => v ?? null),
  passingScore: z.number().default(0),
  questions: z.array(reviewQuestionSchema).default([]),
});

const solutionItemSchema = z.object({
  questionNumber: z.number().default(0),
  questionId: z.string().min(1),
  questionContent: z.string().default(''),
  imageUrl: optionalString,
  studentAnswer: stringOrEmpty,
  correctAnswer: stringOrEmpty,
  isCorrect: z.boolean().default(false),
  explanation: optionalString,
  solutionVideoUrl: optionalString,
  solutionFileUrl: optionalString,
  lessonTitle: optionalString,
  courseName: optionalString,
});

const attemptSolutionsSchema = z.object({
  attemptId: z.string().min(1),
  solutions: z.array(solutionItemSchema).default([]),
});

const homeworkHistorySchema = z.array(
  z.object({
    attemptId: z.string().min(1),
    attemptNumber: z.number().default(0),
    quizTitle: z.string().default(''),
    score: z.number().default(0),
    scorePercentage: z.number().default(0),
    totalQuestions: z.number().default(0),
    correctAnswers: z.number().default(0),
    performanceLevel: z.string().default(''),
    timeSpentSeconds: z.number().default(0),
    isBaseline: z.boolean().default(false),
    isBestAttempt: z.boolean().default(false),
    status: z.string().default('COMPLETED'),
    startedAt: z.string().default(''),
    completedAt: nullableString,
    rank: optionalNumber,
  }),
);

const subExamSchema = z.array(
  z.object({
    id: z.string().min(1),
    title: z.string().default(''),
    totalQuestions: z.number().default(0),
    timeLimit: z.number().optional(),
  }),
);

const handwritingPageSchema = z.object({
  questionId: z.string().min(1),
  number: z.number().default(0),
  content: z.string().default(''),
  imageUrl: nullableString,
  choices: z.array(z.string()).default([]),
  revision: z.number().default(0),
  document: z.unknown(),
});

const handwritingListSchema = z.object({
  items: z.array(handwritingPageSchema).default([]),
});

const mockExamSchema = z.array(
  z.object({
    id: z.string().min(1),
    title: z.string().default(''),
    quizType: z.string().default(''),
    totalQuestions: z.number().default(0),
    timeLimit: z.number().nullish().transform((v) => v ?? null),
    hasTimeLimit: z.boolean().default(false),
    requiresFile: z.boolean().default(false),
    isActive: z.boolean().default(true),
    passingScore: z
      .number()
      .nullish()
      .transform((v) => v ?? null),
    createdAt: z.string().default(''),
    updatedAt: z.string().default(''),
  }),
);

const enrolledCourseCountSchema = z.array(
  z.object({
    courseId: z.string().min(1),
    courseName: z.string().default(''),
    totalChapters: z.number().default(0),
    totalQuestions: z.number().default(0),
  }),
);

const starredQuestionSchema = z.array(
  z.object({
    questionId: z.string().min(1),
    questionType: z.string().default(''),
    content: z.string().default(''),
    imageUrl: optionalString,
    choices: z.array(z.string()).default([]),
    courseId: z.string().default(''),
    courseName: z.string().default(''),
    addedAt: z.string().default(''),
    wasIncorrect: z.boolean().default(false),
    homework: z
      .object({
        set: z.number(),
        question: z.number(),
      })
      .nullish()
      .transform((v) => v ?? null),
  }),
);

const stringListSchema = z.array(z.string());

const toggleStarSchema = z.object({
  questionId: z.string().min(1),
  isStarred: z.boolean(),
});

const savedMixedExamItemSchema = z.object({
  id: z.string().min(1),
  title: z.string().default(''),
  courses: z
    .array(z.object({ courseId: z.string().min(1), count: z.number().default(0) }))
    .default([]),
  preferStarred: z.boolean().default(false),
  starredQuestionIds: z.array(z.string()).default([]),
  totalQuestions: z.number().default(0),
  createdAt: z.string().default(''),
  updatedAt: z.string().default(''),
});

const savedMixedExamSchema = z.array(savedMixedExamItemSchema);

const successSchema = z.object({ success: z.boolean().default(true) });

const presignedUploadSchema = z.object({
  uploadUrl: z.string().min(1),
  fileKey: z.string().min(1),
  version: z.number().default(0),
  expiresIn: z.number().default(0),
});

const confirmUploadSchema = z.object({ success: z.boolean().default(true) });

const downloadUrlSchema = z.object({
  downloadUrl: z.string().min(1),
  filename: z.string().default(''),
  expiresIn: z.number().default(0),
});

// ---------------------------------------------------------------------------
// Client
// ---------------------------------------------------------------------------

export const withClockOffset = (
  data: StartExamResponse,
  receivedAt: number = Date.now(),
): StartExamResponse => {
  const server = data.serverNow ? Date.parse(data.serverNow) : Number.NaN;
  return { ...data, clockOffsetMs: Number.isNaN(server) ? 0 : server - receivedAt };
};

async function withUnsavedAnswers(
  attempt: StartExamResponse,
  unsaved?: UnsavedAnswersSource,
): Promise<StartExamResponse> {
  if (!unsaved) return attempt;
  try {
    const answers = await unsaved.read(attempt.attemptId);
    return answers && answers.length > 0 ? { ...attempt, answersNotYetSaved: answers } : attempt;
  } catch {
    return attempt;
  }
}

export type ExamApi = {
  startExam: (token: string, quizId: string) => Promise<StartExamResponse>;
  getActiveExam: (token: string, quizId: string) => Promise<StartExamResponse | null>;
  saveExamAnswers: (token: string, attemptId: string, answers: ExamAnswerInput[]) => Promise<void>;
  submitExam: (
    token: string,
    attemptId: string,
    request: SubmitExamRequest,
  ) => Promise<SubmitExamResponse>;
  fetchExamHistory: (token: string, quizId: string) => Promise<ExamHistoryItem[]>;
  fetchExamResult: (token: string, attemptId: string) => Promise<ExamResultResponse>;
  fetchQuizInfo: (token: string, quizId: string) => Promise<QuizInfo>;
  fetchAttemptReview: (token: string, attemptId: string) => Promise<AttemptReview>;
  fetchAttemptSolutions: (token: string, attemptId: string) => Promise<AttemptSolutionsResponse>;
  fetchHomeworkHistory: (token: string, parentQuizId: string) => Promise<HomeworkHistoryItem[]>;
  fetchSubExams: (token: string, quizId: string) => Promise<SubExamItem[]>;
  fetchHandwriting: (token: string, attemptId: string) => Promise<HandwritingPage[]>;
  saveHandwriting: (
    token: string,
    attemptId: string,
    questionId: string,
    revision: number,
    document: unknown,
  ) => Promise<void>;
  startMixedExam: (token: string, request: StartMixedExamRequest) => Promise<StartExamResponse>;
  startMockExam: (token: string) => Promise<StartExamResponse>;
  fetchMockExams: (token: string) => Promise<MockExamSummary[]>;
  fetchEnrolledCoursesWithCounts: (token: string) => Promise<EnrolledCourseQuestionCount[]>;
  toggleStarQuestion: (token: string, questionId: string) => Promise<ToggleStarResponse>;
  fetchStarredQuestions: (token: string) => Promise<StarredQuestionItem[]>;
  fetchStarredQuestionIds: (token: string) => Promise<string[]>;
  startStarredExam: (token: string) => Promise<StartExamResponse>;
  saveMixedExam: (token: string, request: SaveMixedExamRequest) => Promise<SavedMixedExamResponse>;
  fetchSavedMixedExams: (token: string) => Promise<SavedMixedExamResponse[]>;
  deleteSavedMixedExam: (token: string, savedId: string) => Promise<{ success: boolean }>;
  startSavedMixedExam: (token: string, savedId: string) => Promise<StartExamResponse>;
  requestUploadURL: (
    token: string,
    attemptId: string,
    filename: string,
  ) => Promise<PresignedUploadResponse>;
  confirmUpload: (
    token: string,
    attemptId: string,
    fileKey: string,
    fileName: string,
  ) => Promise<ConfirmUploadResponse>;
  requestDownloadURL: (token: string, attemptId: string) => Promise<DownloadURLResponse>;
  assessUnderstanding: (token: string, request: AssessUnderstandingRequest) => Promise<void>;
};

export interface CreateExamApiOptions {
  /** Device copy of answers that never reached the server. */
  unsaved?: UnsavedAnswersSource;
  /** Injectable clock for `withClockOffset` (tests). */
  now?: () => number;
}

export const createExamApi = (
  client: ApiClient,
  options: CreateExamApiOptions = {},
): ExamApi => {
  const now = options.now ?? Date.now;
  const get = (path: string, token: string): Promise<unknown> =>
    client.request(path, { token });
  const post = (path: string, token: string, body?: unknown): Promise<unknown> =>
    client.request(path, { method: 'POST', token, body });
  const put = (path: string, token: string, body: unknown): Promise<unknown> =>
    client.request(path, { method: 'PUT', token, body });
  const del = (path: string, token: string): Promise<unknown> =>
    client.request(path, { method: 'DELETE', token });

  const startExam = async (token: string, quizId: string): Promise<StartExamResponse> => {
    const attempt = withClockOffset(
      parsePayload(startExamSchema, await post(`/exams/${encodeURIComponent(quizId)}/start`, token)),
      now(),
    );
    return withUnsavedAnswers(attempt, options.unsaved);
  };

  const getActiveExam = async (token: string, quizId: string): Promise<StartExamResponse | null> => {
    const raw = await get(`/exams/${encodeURIComponent(quizId)}/active`, token);
    if (typeof raw !== 'object' || raw === null) return null;
    const attemptId = (raw as Record<string, unknown>).attemptId;
    if (typeof attemptId !== 'string' || attemptId.length === 0) return null;
    const attempt = withClockOffset(parsePayload(startExamSchema, raw), now());
    return withUnsavedAnswers(attempt, options.unsaved);
  };

  return {
    startExam,
    getActiveExam,

    saveExamAnswers: async (token, attemptId, answers) => {
      await put(`/exams/${encodeURIComponent(attemptId)}/answers`, token, { answers });
    },

    submitExam: async (token, attemptId, request) =>
      parsePayload(submitExamSchema, await post(`/exams/${encodeURIComponent(attemptId)}/submit`, token, request)),

    fetchExamHistory: async (token, quizId) =>
      parsePayload(examHistorySchema, await get(`/exams/${encodeURIComponent(quizId)}/history`, token)),

    fetchExamResult: async (token, attemptId) =>
      parsePayload(examResultSchema, await get(`/exams/${encodeURIComponent(attemptId)}/result`, token)),

    fetchQuizInfo: async (token, quizId) =>
      parsePayload(quizInfoSchema, await get(`/exams/${encodeURIComponent(quizId)}/info`, token)),

    fetchAttemptReview: async (token, attemptId) =>
      parsePayload(attemptReviewSchema, await get(`/attempts/${encodeURIComponent(attemptId)}/review`, token)),

    fetchAttemptSolutions: async (token, attemptId) =>
      parsePayload(attemptSolutionsSchema, await get(`/attempts/${encodeURIComponent(attemptId)}/solutions`, token)),

    fetchHomeworkHistory: async (token, parentQuizId) =>
      parsePayload(
        homeworkHistorySchema,
        await get(`/exams/${encodeURIComponent(parentQuizId)}/homework-history`, token),
      ),

    fetchSubExams: async (token, quizId) =>
      parsePayload(subExamSchema, await get(`/exams/${encodeURIComponent(quizId)}/sub-exams`, token)),

    fetchHandwriting: async (token, attemptId) =>
      parsePayload(
        handwritingListSchema,
        await get(`/exams/${encodeURIComponent(attemptId)}/handwriting`, token),
      ).items,

    saveHandwriting: async (token, attemptId, questionId, revision, document) => {
      await put(`/exams/${encodeURIComponent(attemptId)}/handwriting/${encodeURIComponent(questionId)}`, token, { revision, document });
    },

    startMixedExam: async (token, request) =>
      withClockOffset(
        parsePayload(startExamSchema, await post('/exams/mixed/start', token, request)),
        now(),
      ),

    startMockExam: async (token) =>
      withClockOffset(
        parsePayload(startExamSchema, await post('/exams/mock/start', token)),
        now(),
      ),

    fetchMockExams: async (token) =>
      parsePayload(mockExamSchema, await get('/exams/mock', token)),

    fetchEnrolledCoursesWithCounts: async (token) =>
      parsePayload(
        enrolledCourseCountSchema,
        await get('/courses/enrolled/question-counts', token),
      ),

    toggleStarQuestion: async (token, questionId) =>
      parsePayload(toggleStarSchema, await post(`/questions/${encodeURIComponent(questionId)}/star`, token)),

    fetchStarredQuestions: async (token) =>
      parsePayload(starredQuestionSchema, await get('/questions/starred', token)),

    fetchStarredQuestionIds: async (token) =>
      parsePayload(stringListSchema, await get('/questions/starred/ids', token)),

    startStarredExam: async (token) =>
      withClockOffset(
        parsePayload(startExamSchema, await post('/exams/starred/start', token)),
        now(),
      ),

    saveMixedExam: async (token, request) =>
      parsePayload(
        savedMixedExamItemSchema,
        await post('/exams/saved-mixed', token, request),
      ),

    fetchSavedMixedExams: async (token) =>
      parsePayload(savedMixedExamSchema, await get('/exams/saved-mixed', token)),

    deleteSavedMixedExam: async (token, savedId) =>
      parsePayload(successSchema, await del(`/exams/saved-mixed/${encodeURIComponent(savedId)}`, token)),

    startSavedMixedExam: async (token, savedId) =>
      withClockOffset(
        parsePayload(startExamSchema, await post(`/exams/saved-mixed/${encodeURIComponent(savedId)}/start`, token)),
        now(),
      ),

    requestUploadURL: async (token, attemptId, filename) =>
      parsePayload(
        presignedUploadSchema,
        await get(`/exams/${encodeURIComponent(attemptId)}/upload-url?filename=${encodeURIComponent(filename)}`, token),
      ),

    confirmUpload: async (token, attemptId, fileKey, fileName) =>
      parsePayload(
        confirmUploadSchema,
        await post(`/exams/${encodeURIComponent(attemptId)}/confirm-upload`, token, { fileKey, fileName }),
      ),

    requestDownloadURL: async (token, attemptId) =>
      parsePayload(downloadUrlSchema, await get(`/exams/${encodeURIComponent(attemptId)}/download`, token)),

    assessUnderstanding: async (token, request) => {
      await post('/understanding/assess', token, request);
    },
  };
};

// ---------------------------------------------------------------------------
// Runtime wiring
// ---------------------------------------------------------------------------

/** Real API bound to the configured LMS base URL; `null` when it is not configured. */
export const getExamApi = (options: CreateExamApiOptions = {}): ExamApi | null => {
  try {
    return createExamApi(requireLmsApiClient(), options);
  } catch {
    return null;
  }
};

export const requireExamApi = (options: CreateExamApiOptions = {}): ExamApi =>
  createExamApi(requireLmsApiClient(), options);
