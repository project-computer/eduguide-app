import assert from 'node:assert/strict';
import { test } from 'node:test';

import { ApiError, type ApiClient, type RequestOptions } from '@/features/learning/api/client';
import {
  createProgressApi,
  learningDashboardPayloadSchema,
  toLearningDashboard,
} from '@/features/progress/api';

type Call = { path: string; options?: RequestOptions };

const fakeApi = (respond: (path: string) => unknown) => {
  const calls: Call[] = [];
  const client: ApiClient = {
    request: async (path, options) => {
      calls.push({ path, options });
      return respond(path);
    },
  };
  return { client, calls };
};

const fullPayload = {
  courseProgress: {
    completionPercentage: 62.5,
    totalTimeSpentSeconds: 5400,
    lastAccessedAt: '2026-01-10T08:00:00.000Z',
    completed: false,
  },
  contentProgress: [
    {
      referenceId: 'lesson_1',
      referenceType: 'LESSON',
      completed: true,
      completionPercentage: 100,
      timeSpentSeconds: 600,
      completedAt: '2026-01-02T08:00:00.000Z',
      lastAccessedAt: '2026-01-02T08:00:00.000Z',
    },
    {
      referenceId: 'quiz_1',
      referenceType: 'QUIZ',
      completed: false,
      completionPercentage: 40,
      timeSpentSeconds: 120,
    },
  ],
  trueFalseQuizzes: [
    {
      quizId: 'tf_1',
      quizTitle: 'Forces true/false',
      totalAttempts: 4,
      correctAttempts: 3,
      uniqueQuestionsAttempted: 5,
      efficiencyPercentage: 75,
      performanceLevel: 'good',
      firstAttemptAt: '2026-01-03T08:00:00.000Z',
      lastAttemptAt: '2026-01-05T08:00:00.000Z',
    },
  ],
  examAttempts: [
    {
      attemptId: 'attempt_1',
      quizId: 'quiz_1',
      quizTitle: 'Chapter 1 exam',
      attemptNumber: 2,
      score: 8,
      scorePercentage: 80,
      totalQuestions: 10,
      correctAnswers: 8,
      incorrectAnswers: 2,
      performanceLevel: 'good',
      timeSpentSeconds: 900,
      isBestAttempt: true,
      status: 'SUBMITTED',
      startedAt: '2026-01-05T08:00:00.000Z',
      completedAt: '2026-01-05T08:15:00.000Z',
    },
  ],
  classExamStatistics: {
    courseId: 'course_1',
    meanScore: 65,
    medianScore: 66,
    standardDeviation: 12,
    userScore: 80,
    userPercentile: 88,
    minScore: 20,
    maxScore: 100,
    totalAttempts: 30,
    scoreDistribution: [{ scoreRangeStart: 0, scoreRangeEnd: 20, count: 1 }],
  },
  worksheetsSubmitted: 3,
  topicBreakdown: [
    {
      moduleId: 'module_1',
      moduleTitle: 'Forces',
      total: 10,
      correct: 8,
      understood: 7,
      assessed: 9,
    },
  ],
  solutionClipsWatched: 2,
  solutionClipsTotal: 5,
  understandTier: { understood: 7, assessed: 9, percentage: 77.8 },
  writeRounds: 1.5,
};

test('fetchLearningDashboard requests the course path with the bearer token', async () => {
  const { client, calls } = fakeApi(() => fullPayload);

  const dashboard = await createProgressApi(client).fetchLearningDashboard('token-1', 'course_1');

  assert.equal(calls[0].path, '/dashboard/learning/course_1');
  assert.deepEqual(calls[0].options, { token: 'token-1' });
  assert.equal(dashboard.courseProgress.completionPercentage, 62.5);
  assert.equal(dashboard.courseProgress.totalTimeSpentSeconds, 5400);
  assert.equal(dashboard.courseProgress.lastAccessedAt, '2026-01-10T08:00:00.000Z');
  assert.equal(dashboard.contentProgress.length, 2);
  assert.equal(dashboard.contentProgress[1].completedAt, null);
  assert.equal(dashboard.trueFalseQuizzes[0].efficiencyPercentage, 75);
  assert.equal(dashboard.examAttempts[0].isBestAttempt, true);
  assert.equal(dashboard.examAttempts[0].correctAnswers, 8);
  assert.equal(dashboard.classExamStatistics?.userPercentile, 88);
  assert.equal(dashboard.classExamStatistics?.scoreDistribution.length, 1);
  assert.equal(dashboard.worksheetsSubmitted, 3);
  assert.equal(dashboard.topicBreakdown[0].understood, 7);
  assert.equal(dashboard.topicBreakdown[0].assessed, 9);
  assert.equal(dashboard.solutionClipsWatched, 2);
  assert.equal(dashboard.solutionClipsTotal, 5);
  assert.deepEqual(dashboard.understandTier, { understood: 7, assessed: 9, percentage: 77.8 });
  assert.equal(dashboard.writeRounds, 1.5);
});

test('fetchLearningDashboard encodes the course id and appends studentId when given', async () => {
  const { client, calls } = fakeApi(() => fullPayload);

  await createProgressApi(client).fetchLearningDashboard('token-1', 'course/1', 'user 2');

  assert.equal(calls[0].path, '/dashboard/learning/course%2F1?studentId=user%202');
});

test('a sparse dashboard is normalised into safe defaults', async () => {
  const { client } = fakeApi(() => ({}));

  const dashboard = await createProgressApi(client).fetchLearningDashboard('token-1', 'course_1');

  assert.deepEqual(dashboard, {
    courseProgress: {
      completionPercentage: 0,
      totalTimeSpentSeconds: 0,
      lastAccessedAt: null,
      completed: false,
    },
    contentProgress: [],
    trueFalseQuizzes: [],
    examAttempts: [],
    classExamStatistics: null,
    worksheetsSubmitted: 0,
    topicBreakdown: [],
    solutionClipsWatched: 0,
    solutionClipsTotal: 0,
    understandTier: { understood: 0, assessed: 0, percentage: 0 },
    writeRounds: null,
  });
});

test('null sections from the LMS are treated as empty', async () => {
  const parsed = learningDashboardPayloadSchema.parse({
    courseProgress: null,
    contentProgress: null,
    trueFalseQuizzes: null,
    examAttempts: null,
    classExamStatistics: null,
    topicBreakdown: null,
    understandTier: null,
    worksheetsSubmitted: null,
    solutionClipsWatched: null,
    solutionClipsTotal: null,
    writeRounds: null,
  });

  const dashboard = toLearningDashboard(parsed);

  assert.deepEqual(dashboard.examAttempts, []);
  assert.equal(dashboard.classExamStatistics, null);
  assert.equal(dashboard.courseProgress.completed, false);
  assert.equal(dashboard.writeRounds, null);
});

test('a malformed dashboard payload surfaces as invalid_response', async () => {
  const { client } = fakeApi(() => ({ examAttempts: 'not-a-list' }));

  await assert.rejects(
    createProgressApi(client).fetchLearningDashboard('token-1', 'course_1'),
    (error: unknown) => {
      assert.ok(error instanceof ApiError);
      assert.equal(error.code, 'invalid_response');
      return true;
    },
  );
});
