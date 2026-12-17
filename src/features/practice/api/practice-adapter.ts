/**
 * Typed adapter in front of the LMS practice endpoints.
 *
 * The LMS owns the practice content, attempt lifecycle and grading. This
 * adapter only validates payloads, maps them onto the domain types and sends
 * the exact answer the user chose. The endpoint paths below are placeholders
 * for the private LMS contract; they are not meant to be real endpoints.
 */

import type { ApiClient } from '@/features/learning/api/client';
import { parsePayload } from '@/features/learning/api/payload';

import {
  practiceAnswerPayloadSchema,
  practiceAttemptPayloadSchema,
  practiceResultPayloadSchema,
  practiceSetPayloadSchema,
  practiceSetsPayloadSchema,
  type PracticeQuestionPayload,
  type PracticeResponsePayload,
  type PracticeSetSummaryPayload,
} from './schemas';
import type {
  PracticeAnswerAck,
  PracticeAnswerValue,
  PracticeAttempt,
  PracticeQuestion,
  PracticeResult,
  PracticeSet,
  PracticeSetSummary,
} from './types';

export type SavePracticeAnswerInput = {
  attemptId: string;
  questionId: string;
  value: PracticeAnswerValue;
};

export type PracticeAdapter = {
  fetchPracticeSets: (token: string) => Promise<PracticeSetSummary[]>;
  fetchPracticeSet: (token: string, practiceSetId: string) => Promise<PracticeSet>;
  startPracticeAttempt: (token: string, practiceSetId: string) => Promise<PracticeAttempt>;
  savePracticeAnswer: (
    token: string,
    input: SavePracticeAnswerInput,
  ) => Promise<PracticeAnswerAck>;
  completePracticeAttempt: (token: string, attemptId: string) => Promise<PracticeResult>;
};

const ENDPOINTS = {
  practiceSets: '/practice-sets',
  practiceSet: (practiceSetId: string) =>
    `/practice-sets/${encodeURIComponent(practiceSetId)}`,
  attempts: (practiceSetId: string) =>
    `/practice-sets/${encodeURIComponent(practiceSetId)}/attempts`,
  answer: (attemptId: string, questionId: string) =>
    `/practice-attempts/${encodeURIComponent(attemptId)}/answers/${encodeURIComponent(questionId)}`,
  complete: (attemptId: string) =>
    `/practice-attempts/${encodeURIComponent(attemptId)}/complete`,
} as const;

const toPracticeSetSummary = (payload: PracticeSetSummaryPayload): PracticeSetSummary => ({
  id: payload.id,
  title: payload.title,
  description: payload.description ?? null,
  questionCount: payload.question_count,
});

const toPracticeQuestion = (payload: PracticeQuestionPayload): PracticeQuestion =>
  payload.type === 'multiple_choice'
    ? {
        id: payload.id,
        kind: 'multiple_choice',
        prompt: payload.prompt,
        choices: payload.choices.map((choice) => ({ id: choice.id, text: choice.text })),
      }
    : {
        id: payload.id,
        kind: 'short_answer',
        prompt: payload.prompt,
        maxLength: payload.max_length ?? null,
      };

const toResponsePayload = (value: PracticeAnswerValue): PracticeResponsePayload =>
  value.kind === 'choice'
    ? { kind: 'choice', choice_id: value.choiceId }
    : { kind: 'text', text: value.text };

export const createPracticeAdapter = (client: ApiClient): PracticeAdapter => {
  const fetchPracticeSets = async (token: string): Promise<PracticeSetSummary[]> => {
    const payload = parsePayload(
      practiceSetsPayloadSchema,
      await client.request(ENDPOINTS.practiceSets, { token }),
    );
    return payload.practice_sets.map(toPracticeSetSummary);
  };

  const fetchPracticeSet = async (
    token: string,
    practiceSetId: string,
  ): Promise<PracticeSet> => {
    const payload = parsePayload(
      practiceSetPayloadSchema,
      await client.request(ENDPOINTS.practiceSet(practiceSetId), { token }),
    );
    return {
      ...toPracticeSetSummary(payload.practice_set),
      questions: payload.questions.map(toPracticeQuestion),
    };
  };

  const startPracticeAttempt = async (
    token: string,
    practiceSetId: string,
  ): Promise<PracticeAttempt> => {
    const payload = parsePayload(
      practiceAttemptPayloadSchema,
      await client.request(ENDPOINTS.attempts(practiceSetId), { method: 'POST', token }),
    );
    return {
      id: payload.attempt.id,
      practiceSetId: payload.attempt.practice_set_id,
      startedAt: payload.attempt.started_at,
      status: payload.attempt.status === 'completed' ? 'completed' : 'in-progress',
    };
  };

  const savePracticeAnswer = async (
    token: string,
    input: SavePracticeAnswerInput,
  ): Promise<PracticeAnswerAck> => {
    const payload = parsePayload(
      practiceAnswerPayloadSchema,
      await client.request(ENDPOINTS.answer(input.attemptId, input.questionId), {
        method: 'POST',
        token,
        body: { response: toResponsePayload(input.value) },
      }),
    );
    return { questionId: payload.answer.question_id, savedAt: payload.answer.saved_at };
  };

  const completePracticeAttempt = async (
    token: string,
    attemptId: string,
  ): Promise<PracticeResult> => {
    const payload = parsePayload(
      practiceResultPayloadSchema,
      await client.request(ENDPOINTS.complete(attemptId), { method: 'POST', token }),
    );
    return {
      attemptId: payload.result.attempt_id,
      score: payload.result.score,
      maxScore: payload.result.max_score,
      correctCount: payload.result.correct_count,
      questionCount: payload.result.question_count,
      completedAt: payload.result.completed_at,
    };
  };

  return {
    fetchPracticeSets,
    fetchPracticeSet,
    startPracticeAttempt,
    savePracticeAnswer,
    completePracticeAttempt,
  };
};
