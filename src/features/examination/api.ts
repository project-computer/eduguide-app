/**
 * Typed adapter for the examination endpoints of the LMS.
 *
 * It reuses the learning JSON client (injectable fetch, normalised ApiError)
 * and validates every payload with zod before mapping it onto the domain types.
 * The endpoint paths are placeholders for the private LMS contract, exactly
 * like the learning adapter's.
 *
 * The LMS is authoritative for the timer, revisions and results: nothing here
 * invents a success the server did not send.
 */

import { z } from 'zod';

import { ApiError, isApiError, type ApiClient } from '../learning/api/client';
import type {
  AcknowledgedAnswer,
  AnswerAck,
  AnswerValue,
  AttemptResult,
  AttemptStart,
  ExaminationChoice,
  ExaminationDetail,
  ExaminationQuestion,
  ExaminationSummary,
  SaveAnswerInput,
  SubmitAttemptInput,
} from './types';

const timestampSchema = z
  .string()
  .min(1)
  .refine((value) => !Number.isNaN(Date.parse(value)), 'Expected an ISO-8601 timestamp');

const answerValuePayloadSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('choice'), choice_ids: z.array(z.string().min(1)) }),
  z.object({ kind: z.literal('text'), text: z.string() }),
]);

export type AnswerValuePayload = z.infer<typeof answerValuePayloadSchema>;

const examinationSummaryPayloadSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  description: z.string().nullable().optional(),
  question_count: z.number().int().nonnegative(),
  duration_minutes: z.number().int().positive().nullable().optional(),
  availability: z.enum(['available', 'upcoming', 'closed']),
});

export const examinationsPayloadSchema = z.object({
  examinations: z.array(examinationSummaryPayloadSchema),
});

const choicePayloadSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
});

const questionPayloadSchema = z.object({
  id: z.string().min(1),
  position: z.number().int().nonnegative(),
  prompt: z.string().min(1),
  type: z.enum(['single_choice', 'multiple_choice', 'short_answer']),
  choices: z.array(choicePayloadSchema).optional(),
});

export const examinationPayloadSchema = z.object({
  examination: examinationSummaryPayloadSchema.extend({
    instructions: z.string().nullable().optional(),
    questions: z.array(questionPayloadSchema),
    configuration: z
      .object({
        offline_answering: z.enum(['allowed', 'forbidden']).optional(),
      })
      .optional(),
  }),
});

const attemptPayloadSchema = z.object({
  id: z.string().min(1),
  examination_id: z.string().min(1),
  status: z.enum(['in_progress', 'submitted', 'expired']),
  started_at: timestampSchema,
  expires_at: timestampSchema,
  revision: z.number().int().nonnegative(),
  submission_id: z.string().min(1).nullable().optional(),
});

const acknowledgedAnswerPayloadSchema = z.object({
  question_id: z.string().min(1),
  answer: answerValuePayloadSchema.nullable().optional(),
  revision: z.number().int().nonnegative(),
  saved_at: timestampSchema,
});

export const attemptStartPayloadSchema = z.object({
  attempt: attemptPayloadSchema,
  server_time: timestampSchema,
  answers: z.array(acknowledgedAnswerPayloadSchema),
});

export const answerSavedPayloadSchema = z.object({
  operation_id: z.string().min(1),
  question_id: z.string().min(1),
  answer: answerValuePayloadSchema.nullable().optional(),
  revision: z.number().int().nonnegative(),
  saved_at: timestampSchema,
  server_time: timestampSchema,
});

export const attemptResultPayloadSchema = z.object({
  result: z.object({
    attempt_id: z.string().min(1),
    examination_id: z.string().min(1),
    submission_id: z.string().min(1),
    status: z.enum(['submitted', 'pending_grading', 'expired', 'invalid']),
    score: z.number().nullable().optional(),
    max_score: z.number().nullable().optional(),
    passed: z.boolean().nullable().optional(),
    message: z.string().nullable().optional(),
    submitted_at: timestampSchema.nullable().optional(),
  }),
  server_time: timestampSchema,
});

export type ExaminationApi = {
  fetchExaminations: (token: string) => Promise<ExaminationSummary[]>;
  fetchExamination: (token: string, examinationId: string) => Promise<ExaminationDetail>;
  startExaminationAttempt: (token: string, examinationId: string) => Promise<AttemptStart>;
  saveExaminationAnswer: (token: string, input: SaveAnswerInput) => Promise<AnswerAck>;
  submitExaminationAttempt: (token: string, input: SubmitAttemptInput) => Promise<AttemptResult>;
  fetchAttemptResult: (token: string, attemptId: string) => Promise<AttemptResult>;
};

const ENDPOINTS = {
  examinations: '/examinations',
  examination: (examinationId: string) => `/examinations/${encodeURIComponent(examinationId)}`,
  startAttempt: (examinationId: string) =>
    `/examinations/${encodeURIComponent(examinationId)}/attempts`,
  saveAnswer: (attemptId: string) => `/attempts/${encodeURIComponent(attemptId)}/answers`,
  submitAttempt: (attemptId: string) => `/attempts/${encodeURIComponent(attemptId)}/submit`,
  attemptResult: (attemptId: string) => `/attempts/${encodeURIComponent(attemptId)}/result`,
} as const;

const parsePayload = <S extends z.ZodType>(schema: S, payload: unknown): z.infer<S> => {
  const result = schema.safeParse(payload);
  if (!result.success) {
    throw new ApiError({
      status: null,
      code: 'invalid_response',
      message: 'The LMS response did not match the expected examination format.',
    });
  }
  return result.data;
};

const toAnswerValue = (payload: AnswerValuePayload): AnswerValue =>
  payload.kind === 'choice'
    ? { kind: 'choice', choiceIds: payload.choice_ids }
    : { kind: 'text', text: payload.text };

const toAnswerValuePayload = (value: AnswerValue): AnswerValuePayload =>
  value.kind === 'choice'
    ? { kind: 'choice', choice_ids: value.choiceIds }
    : { kind: 'text', text: value.text };

const toExaminationSummary = (
  payload: z.infer<typeof examinationSummaryPayloadSchema>,
): ExaminationSummary => ({
  id: payload.id,
  title: payload.title,
  description: payload.description ?? null,
  questionCount: payload.question_count,
  durationMinutes: payload.duration_minutes ?? null,
  availability: payload.availability,
});

const toChoice = (payload: z.infer<typeof choicePayloadSchema>): ExaminationChoice => ({
  id: payload.id,
  label: payload.label,
});

const toQuestion = (payload: z.infer<typeof questionPayloadSchema>): ExaminationQuestion => ({
  id: payload.id,
  position: payload.position,
  prompt: payload.prompt,
  type: payload.type,
  choices: (payload.choices ?? []).map(toChoice),
});

const toExaminationDetail = (
  payload: z.infer<typeof examinationPayloadSchema>['examination'],
): ExaminationDetail => ({
  ...toExaminationSummary(payload),
  instructions: payload.instructions ?? null,
  questions: payload.questions.map(toQuestion),
  configuration: {
    // Missing configuration never enables offline answering.
    offlineAnswering: payload.configuration?.offline_answering ?? 'forbidden',
  },
});

const toAcknowledgedAnswer = (
  payload: z.infer<typeof acknowledgedAnswerPayloadSchema>,
): AcknowledgedAnswer => ({
  questionId: payload.question_id,
  answer: payload.answer === undefined || payload.answer === null ? null : toAnswerValue(payload.answer),
  revision: payload.revision,
  savedAt: payload.saved_at,
});

const toAttemptStart = (payload: z.infer<typeof attemptStartPayloadSchema>): AttemptStart => ({
  attemptId: payload.attempt.id,
  examinationId: payload.attempt.examination_id,
  startedAt: payload.attempt.started_at,
  expiresAt: payload.attempt.expires_at,
  serverTime: payload.server_time,
  revision: payload.attempt.revision,
  answers: payload.answers.map(toAcknowledgedAnswer),
});

const toAnswerAck = (payload: z.infer<typeof answerSavedPayloadSchema>): AnswerAck => ({
  operationId: payload.operation_id,
  questionId: payload.question_id,
  answer: payload.answer === undefined || payload.answer === null ? null : toAnswerValue(payload.answer),
  revision: payload.revision,
  savedAt: payload.saved_at,
  serverTime: payload.server_time,
});

const toAttemptResult = (
  payload: z.infer<typeof attemptResultPayloadSchema>,
): AttemptResult => ({
  attemptId: payload.result.attempt_id,
  examinationId: payload.result.examination_id,
  submissionId: payload.result.submission_id,
  status: payload.result.status,
  score: payload.result.score ?? null,
  maxScore: payload.result.max_score ?? null,
  passed: payload.result.passed ?? null,
  message: payload.result.message ?? null,
  submittedAt: payload.result.submitted_at ?? null,
  serverTime: payload.server_time,
});

export const createExaminationApi = (client: ApiClient): ExaminationApi => {
  const fetchExaminations = async (token: string): Promise<ExaminationSummary[]> => {
    const payload = parsePayload(
      examinationsPayloadSchema,
      await client.request(ENDPOINTS.examinations, { token }),
    );
    return payload.examinations.map(toExaminationSummary);
  };

  const fetchExamination = async (
    token: string,
    examinationId: string,
  ): Promise<ExaminationDetail> => {
    const payload = parsePayload(
      examinationPayloadSchema,
      await client.request(ENDPOINTS.examination(examinationId), { token }),
    );
    return toExaminationDetail(payload.examination);
  };

  const startExaminationAttempt = async (
    token: string,
    examinationId: string,
  ): Promise<AttemptStart> => {
    const payload = parsePayload(
      attemptStartPayloadSchema,
      await client.request(ENDPOINTS.startAttempt(examinationId), {
        method: 'POST',
        token,
        body: {},
      }),
    );
    return toAttemptStart(payload);
  };

  const saveExaminationAnswer = async (
    token: string,
    input: SaveAnswerInput,
  ): Promise<AnswerAck> => {
    const payload = parsePayload(
      answerSavedPayloadSchema,
      await client.request(ENDPOINTS.saveAnswer(input.attemptId), {
        method: 'POST',
        token,
        body: {
          question_id: input.questionId,
          answer: toAnswerValuePayload(input.answer),
          revision: input.revision,
          operation_id: input.operationId,
        },
      }),
    );
    return toAnswerAck(payload);
  };

  const submitExaminationAttempt = async (
    token: string,
    input: SubmitAttemptInput,
  ): Promise<AttemptResult> => {
    const payload = parsePayload(
      attemptResultPayloadSchema,
      await client.request(ENDPOINTS.submitAttempt(input.attemptId), {
        method: 'POST',
        token,
        body: { submission_id: input.submissionId },
      }),
    );
    return toAttemptResult(payload);
  };

  const fetchAttemptResult = async (token: string, attemptId: string): Promise<AttemptResult> => {
    const payload = parsePayload(
      attemptResultPayloadSchema,
      await client.request(ENDPOINTS.attemptResult(attemptId), { token }),
    );
    return toAttemptResult(payload);
  };

  return {
    fetchExaminations,
    fetchExamination,
    startExaminationAttempt,
    saveExaminationAnswer,
    submitExaminationAttempt,
    fetchAttemptResult,
  };
};

/** The LMS answers 409/410 when an attempt expired or is no longer valid. */
export const isExaminationRejectedError = (error: unknown): boolean =>
  isApiError(error) && (error.status === 409 || error.status === 410);

/** The request never reached the LMS (or timed out), so a retry is safe. */
export const isOfflineError = (error: unknown): boolean =>
  isApiError(error) && (error.code === 'network_error' || error.code === 'timeout');
