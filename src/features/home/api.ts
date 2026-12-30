/**
 * Adapter for the home dashboard REST endpoints.
 *
 * Wire contract (shared with the web client):
 *   GET {REST_BASE}/courses/enrolled/progress -> { items: ChapterProgress[] }
 *   GET {REST_BASE}/exams/running            -> { items: RunningExam[], serverNow }
 */

import { z } from 'zod';

import type { ApiClient } from '@/features/learning/api/client';
import { parsePayload } from '@/features/learning/api/payload';

import type { ChapterProgress, RunningExam, RunningExams } from './models';

const timestampSchema = z
  .string()
  .min(1)
  .refine((value) => !Number.isNaN(Date.parse(value)), 'Expected an ISO-8601 timestamp');

const nullableTimestampSchema = timestampSchema.nullable().optional();

export const chapterProgressPayloadSchema = z.object({
  courseId: z.string().min(1),
  courseName: z.string().min(1),
  totalContents: z.number().int().nonnegative(),
  completedContents: z.number().int().nonnegative(),
  percent: z.number(),
  lastActivityAt: nullableTimestampSchema,
});

export const chaptersPayloadSchema = z.object({
  items: z.array(chapterProgressPayloadSchema),
});

export const runningHomeworkPayloadSchema = z.object({
  setId: z.string().min(1),
  kind: z.enum(['chunk', 'full', 'retry']),
  chunk: z.number().int().nonnegative().nullable().optional(),
});

export const runningExamPayloadSchema = z.object({
  attemptId: z.string().min(1),
  quizId: z.string().min(1),
  title: z.string().min(1),
  courseId: z.string().min(1),
  courseName: z.string().min(1),
  dueAt: timestampSchema,
  totalQuestions: z.number().int().nonnegative(),
  answered: z.number().int().nonnegative(),
  homework: runningHomeworkPayloadSchema.nullable().optional(),
});

export const runningExamsPayloadSchema = z.object({
  items: z.array(runningExamPayloadSchema),
  serverNow: timestampSchema,
});

export type HomeApi = {
  fetchChapters: (token: string) => Promise<ChapterProgress[]>;
  fetchRunningExams: (token: string) => Promise<RunningExams>;
};

const ENDPOINTS = {
  chapters: '/courses/enrolled/progress',
  runningExams: '/exams/running',
} as const;

const toChapter = (payload: z.infer<typeof chapterProgressPayloadSchema>): ChapterProgress => ({
  courseId: payload.courseId,
  courseName: payload.courseName,
  totalContents: payload.totalContents,
  completedContents: payload.completedContents,
  percent: payload.percent,
  lastActivityAt: payload.lastActivityAt ?? null,
});

const toRunningExam = (payload: z.infer<typeof runningExamPayloadSchema>): RunningExam => ({
  attemptId: payload.attemptId,
  quizId: payload.quizId,
  title: payload.title,
  courseId: payload.courseId,
  courseName: payload.courseName,
  dueAt: payload.dueAt,
  totalQuestions: payload.totalQuestions,
  answered: payload.answered,
  homework:
    payload.homework === undefined || payload.homework === null
      ? null
      : {
          setId: payload.homework.setId,
          kind: payload.homework.kind,
          chunk: payload.homework.chunk ?? null,
        },
});

export const createHomeApi = (client: ApiClient): HomeApi => {
  const fetchChapters = async (token: string): Promise<ChapterProgress[]> => {
    const payload = parsePayload(
      chaptersPayloadSchema,
      await client.request(ENDPOINTS.chapters, { token }),
    );
    return payload.items.map(toChapter);
  };

  const fetchRunningExams = async (token: string): Promise<RunningExams> => {
    const payload = parsePayload(
      runningExamsPayloadSchema,
      await client.request(ENDPOINTS.runningExams, { token }),
    );
    return {
      items: payload.items.map(toRunningExam),
      clockOffsetMs: Date.parse(payload.serverNow) - Date.now(),
    };
  };

  return { fetchChapters, fetchRunningExams };
};
