/**
 * REST adapter for the student learning dashboard.
 *
 *   GET {REST_BASE}/dashboard/learning/{courseId}[?studentId=...]
 *
 * Mirrors the web client's `features/progress/api/progress.api.ts`. The LMS
 * payload is validated leniently: optional sections may be missing or null
 * and are normalised into empty lists / zero values so the screen never
 * crashes on a sparse dashboard.
 */

import { z } from 'zod';

import type { ApiClient } from '@/features/learning/api/client';
import { parsePayload } from '@/features/learning/api/payload';

import type {
  ClassExamStatistics,
  ContentProgressItem,
  CourseProgressSummary,
  ExamAttemptItem,
  LearningDashboard,
  ScoreDistributionBucket,
  TopicBreakdownItem,
  TrueFalseQuizStats,
  UnderstandTier,
} from './types';

const courseProgressPayloadSchema = z.object({
  completionPercentage: z.number().nullish(),
  totalTimeSpentSeconds: z.number().nullish(),
  lastAccessedAt: z.string().nullish(),
  completed: z.boolean().nullish(),
});

const contentProgressPayloadSchema = z.object({
  referenceId: z.string().min(1),
  referenceType: z.string().nullish(),
  completed: z.boolean().nullish(),
  completionPercentage: z.number().nullish(),
  timeSpentSeconds: z.number().nullish(),
  completedAt: z.string().nullish(),
  lastAccessedAt: z.string().nullish(),
});

const trueFalseQuizPayloadSchema = z.object({
  quizId: z.string().min(1),
  quizTitle: z.string().min(1),
  totalAttempts: z.number().nullish(),
  correctAttempts: z.number().nullish(),
  uniqueQuestionsAttempted: z.number().nullish(),
  efficiencyPercentage: z.number().nullish(),
  performanceLevel: z.string().nullish(),
  firstAttemptAt: z.string().nullish(),
  lastAttemptAt: z.string().nullish(),
});

const examAttemptPayloadSchema = z.object({
  attemptId: z.string().min(1),
  quizId: z.string().min(1),
  quizTitle: z.string().min(1),
  attemptNumber: z.number().nullish(),
  score: z.number().nullish(),
  scorePercentage: z.number().nullish(),
  totalQuestions: z.number().nullish(),
  correctAnswers: z.number().nullish(),
  incorrectAnswers: z.number().nullish(),
  performanceLevel: z.string().nullish(),
  timeSpentSeconds: z.number().nullish(),
  isBestAttempt: z.boolean().nullish(),
  status: z.string().nullish(),
  startedAt: z.string().nullish(),
  completedAt: z.string().nullish(),
});

const scoreDistributionBucketSchema = z.object({
  scoreRangeStart: z.number().nullish(),
  scoreRangeEnd: z.number().nullish(),
  count: z.number().nullish(),
});

const classExamStatisticsPayloadSchema = z.object({
  courseId: z.string().nullish(),
  meanScore: z.number().nullish(),
  medianScore: z.number().nullish(),
  standardDeviation: z.number().nullish(),
  userScore: z.number().nullish(),
  userPercentile: z.number().nullish(),
  minScore: z.number().nullish(),
  maxScore: z.number().nullish(),
  totalAttempts: z.number().nullish(),
  scoreDistribution: z.array(scoreDistributionBucketSchema).nullish(),
});

const topicBreakdownPayloadSchema = z.object({
  moduleId: z.string().min(1),
  moduleTitle: z.string().min(1),
  total: z.number().nullish(),
  correct: z.number().nullish(),
  understood: z.number().nullish(),
  assessed: z.number().nullish(),
});

const understandTierPayloadSchema = z.object({
  understood: z.number().nullish(),
  assessed: z.number().nullish(),
  percentage: z.number().nullish(),
});

export const learningDashboardPayloadSchema = z.object({
  courseProgress: courseProgressPayloadSchema.nullish(),
  contentProgress: z.array(contentProgressPayloadSchema).nullish(),
  trueFalseQuizzes: z.array(trueFalseQuizPayloadSchema).nullish(),
  examAttempts: z.array(examAttemptPayloadSchema).nullish(),
  classExamStatistics: classExamStatisticsPayloadSchema.nullish(),
  worksheetsSubmitted: z.number().nullish(),
  topicBreakdown: z.array(topicBreakdownPayloadSchema).nullish(),
  solutionClipsWatched: z.number().nullish(),
  solutionClipsTotal: z.number().nullish(),
  understandTier: understandTierPayloadSchema.nullish(),
  writeRounds: z.number().nullish(),
});

type DashboardPayload = z.infer<typeof learningDashboardPayloadSchema>;

const toCourseProgress = (
  payload: DashboardPayload['courseProgress'],
): CourseProgressSummary => ({
  completionPercentage: payload?.completionPercentage ?? 0,
  totalTimeSpentSeconds: payload?.totalTimeSpentSeconds ?? 0,
  lastAccessedAt: payload?.lastAccessedAt ?? null,
  completed: payload?.completed ?? false,
});

const toContentProgress = (
  payload: z.infer<typeof contentProgressPayloadSchema>,
): ContentProgressItem => ({
  referenceId: payload.referenceId,
  referenceType: payload.referenceType ?? 'content',
  completed: payload.completed ?? false,
  completionPercentage: payload.completionPercentage ?? 0,
  timeSpentSeconds: payload.timeSpentSeconds ?? 0,
  completedAt: payload.completedAt ?? null,
  lastAccessedAt: payload.lastAccessedAt ?? null,
});

const toTrueFalseQuiz = (
  payload: z.infer<typeof trueFalseQuizPayloadSchema>,
): TrueFalseQuizStats => ({
  quizId: payload.quizId,
  quizTitle: payload.quizTitle,
  totalAttempts: payload.totalAttempts ?? 0,
  correctAttempts: payload.correctAttempts ?? 0,
  uniqueQuestionsAttempted: payload.uniqueQuestionsAttempted ?? 0,
  efficiencyPercentage: payload.efficiencyPercentage ?? 0,
  performanceLevel: payload.performanceLevel ?? '',
  firstAttemptAt: payload.firstAttemptAt ?? null,
  lastAttemptAt: payload.lastAttemptAt ?? null,
});

const toExamAttempt = (
  payload: z.infer<typeof examAttemptPayloadSchema>,
): ExamAttemptItem => ({
  attemptId: payload.attemptId,
  quizId: payload.quizId,
  quizTitle: payload.quizTitle,
  attemptNumber: payload.attemptNumber ?? 0,
  score: payload.score ?? 0,
  scorePercentage: payload.scorePercentage ?? 0,
  totalQuestions: payload.totalQuestions ?? 0,
  correctAnswers: payload.correctAnswers ?? 0,
  incorrectAnswers: payload.incorrectAnswers ?? 0,
  performanceLevel: payload.performanceLevel ?? '',
  timeSpentSeconds: payload.timeSpentSeconds ?? 0,
  isBestAttempt: payload.isBestAttempt ?? false,
  status: payload.status ?? '',
  startedAt: payload.startedAt ?? null,
  completedAt: payload.completedAt ?? null,
});

const toBucket = (
  payload: z.infer<typeof scoreDistributionBucketSchema>,
): ScoreDistributionBucket => ({
  scoreRangeStart: payload.scoreRangeStart ?? 0,
  scoreRangeEnd: payload.scoreRangeEnd ?? 0,
  count: payload.count ?? 0,
});

const toClassStatistics = (
  payload: NonNullable<DashboardPayload['classExamStatistics']>,
): ClassExamStatistics => ({
  courseId: payload.courseId ?? null,
  meanScore: payload.meanScore ?? 0,
  medianScore: payload.medianScore ?? 0,
  standardDeviation: payload.standardDeviation ?? 0,
  userScore: payload.userScore ?? 0,
  userPercentile: payload.userPercentile ?? null,
  minScore: payload.minScore ?? 0,
  maxScore: payload.maxScore ?? 0,
  totalAttempts: payload.totalAttempts ?? 0,
  scoreDistribution: (payload.scoreDistribution ?? []).map(toBucket),
});

const toTopicBreakdown = (
  payload: z.infer<typeof topicBreakdownPayloadSchema>,
): TopicBreakdownItem => ({
  moduleId: payload.moduleId,
  moduleTitle: payload.moduleTitle,
  total: payload.total ?? 0,
  correct: payload.correct ?? 0,
  understood: payload.understood ?? 0,
  assessed: payload.assessed ?? 0,
});

const toUnderstandTier = (payload: DashboardPayload['understandTier']): UnderstandTier => ({
  understood: payload?.understood ?? 0,
  assessed: payload?.assessed ?? 0,
  percentage: payload?.percentage ?? 0,
});

export const toLearningDashboard = (payload: DashboardPayload): LearningDashboard => ({
  courseProgress: toCourseProgress(payload.courseProgress),
  contentProgress: (payload.contentProgress ?? []).map(toContentProgress),
  trueFalseQuizzes: (payload.trueFalseQuizzes ?? []).map(toTrueFalseQuiz),
  examAttempts: (payload.examAttempts ?? []).map(toExamAttempt),
  classExamStatistics:
    payload.classExamStatistics === undefined || payload.classExamStatistics === null
      ? null
      : toClassStatistics(payload.classExamStatistics),
  worksheetsSubmitted: payload.worksheetsSubmitted ?? 0,
  topicBreakdown: (payload.topicBreakdown ?? []).map(toTopicBreakdown),
  solutionClipsWatched: payload.solutionClipsWatched ?? 0,
  solutionClipsTotal: payload.solutionClipsTotal ?? 0,
  understandTier: toUnderstandTier(payload.understandTier),
  writeRounds: payload.writeRounds ?? null,
});

export type ProgressApi = {
  fetchLearningDashboard: (
    token: string,
    courseId: string,
    studentId?: string,
  ) => Promise<LearningDashboard>;
};

const learningDashboardPath = (courseId: string, studentId?: string): string => {
  const base = `/dashboard/learning/${encodeURIComponent(courseId)}`;
  return studentId === undefined || studentId.length === 0
    ? base
    : `${base}?studentId=${encodeURIComponent(studentId)}`;
};

export const createProgressApi = (client: ApiClient): ProgressApi => {
  const fetchLearningDashboard = async (
    token: string,
    courseId: string,
    studentId?: string,
  ): Promise<LearningDashboard> => {
    const payload = parsePayload(
      learningDashboardPayloadSchema,
      await client.request(learningDashboardPath(courseId, studentId), { token }),
    );
    return toLearningDashboard(payload);
  };

  return { fetchLearningDashboard };
};
