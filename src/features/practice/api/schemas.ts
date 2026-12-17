/**
 * Zod schemas for the practice payloads.
 *
 * Every payload crossing the network boundary is validated here before it is
 * mapped onto the domain types. The endpoint paths are placeholders for the
 * private LMS contract; the fixtures are synthetic and keep the schemas honest.
 */

import { z } from 'zod';

export const practiceChoicePayloadSchema = z.object({
  id: z.string().min(1),
  text: z.string().min(1),
});

export const multipleChoiceQuestionPayloadSchema = z.object({
  id: z.string().min(1),
  type: z.literal('multiple_choice'),
  prompt: z.string().min(1),
  choices: z.array(practiceChoicePayloadSchema).min(2),
});

export const shortAnswerQuestionPayloadSchema = z.object({
  id: z.string().min(1),
  type: z.literal('short_answer'),
  prompt: z.string().min(1),
  max_length: z.number().int().positive().nullable().optional(),
});

export const practiceQuestionPayloadSchema = z.discriminatedUnion('type', [
  multipleChoiceQuestionPayloadSchema,
  shortAnswerQuestionPayloadSchema,
]);

export const practiceSetSummaryPayloadSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  description: z.string().nullable().optional(),
  question_count: z.number().int().nonnegative(),
});

export const practiceSetsPayloadSchema = z.object({
  practice_sets: z.array(practiceSetSummaryPayloadSchema),
});

export const practiceSetPayloadSchema = z.object({
  practice_set: practiceSetSummaryPayloadSchema,
  questions: z.array(practiceQuestionPayloadSchema),
});

export const practiceAttemptPayloadSchema = z.object({
  attempt: z.object({
    id: z.string().min(1),
    practice_set_id: z.string().min(1),
    started_at: z.string().min(1),
    status: z.enum(['in_progress', 'completed']),
  }),
});

/** Body sent when saving an answer. */
export const practiceResponsePayloadSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('choice'), choice_id: z.string().min(1) }),
  z.object({ kind: z.literal('text'), text: z.string().min(1) }),
]);

export const practiceAnswerPayloadSchema = z.object({
  answer: z.object({
    question_id: z.string().min(1),
    saved_at: z.string().min(1),
  }),
});

export const practiceResultPayloadSchema = z.object({
  result: z.object({
    attempt_id: z.string().min(1),
    score: z.number(),
    max_score: z.number(),
    correct_count: z.number().int().nonnegative(),
    question_count: z.number().int().nonnegative(),
    completed_at: z.string().min(1),
  }),
});

export type PracticeChoicePayload = z.infer<typeof practiceChoicePayloadSchema>;
export type PracticeQuestionPayload = z.infer<typeof practiceQuestionPayloadSchema>;
export type PracticeSetSummaryPayload = z.infer<typeof practiceSetSummaryPayloadSchema>;
export type PracticeSetsPayload = z.infer<typeof practiceSetsPayloadSchema>;
export type PracticeSetPayload = z.infer<typeof practiceSetPayloadSchema>;
export type PracticeAttemptPayload = z.infer<typeof practiceAttemptPayloadSchema>;
export type PracticeResponsePayload = z.infer<typeof practiceResponsePayloadSchema>;
export type PracticeAnswerPayload = z.infer<typeof practiceAnswerPayloadSchema>;
export type PracticeResultPayload = z.infer<typeof practiceResultPayloadSchema>;
