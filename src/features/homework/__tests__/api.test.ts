import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { ApiClient, RequestOptions } from '@/features/learning/api/client';

import { createHomeworkApi } from '../api';

type Call = { path: string; options: RequestOptions };

const fakeClient = (respond: (path: string, options: RequestOptions) => unknown) => {
  const calls: Call[] = [];
  const client: ApiClient = {
    request: async (path, options = {}) => {
      calls.push({ path, options });
      return respond(path, options);
    },
  };
  return { api: createHomeworkApi(client), calls };
};

test('fetchHomeworkProgress maps valid items and drops invalid ones', async () => {
  const { api, calls } = fakeClient(() => ({
    items: [
      { questionIndex: 0, status: 'written', rounds: 2, updatedAt: 't1' },
      { questionIndex: 1, status: 'unknown', rounds: 1 },
      { questionIndex: 'x', status: 'todo' },
      { questionIndex: 2, status: 'solution', rounds: 1, solutionOpenedAt: 't2' },
    ],
  }));

  const items = await api.fetchHomeworkProgress('token-1', 'q/1');

  assert.deepEqual(items, [
    { questionIndex: 0, status: 'written', rounds: 2, solutionOpenedAt: '', updatedAt: 't1' },
    { questionIndex: 2, status: 'solution', rounds: 1, solutionOpenedAt: 't2', updatedAt: '' },
  ]);
  assert.deepEqual(calls, [
    { path: '/homework/q%2F1/progress', options: { method: 'GET', token: 'token-1' } },
  ]);
});

test('saveHomeworkProgress PUTs the body and tolerates an empty response', async () => {
  const { api, calls } = fakeClient(() => null);

  const saved = await api.saveHomeworkProgress('token-2', 'q1', 3, 'solution', 1);

  assert.equal(saved.questionIndex, 3);
  assert.equal(saved.status, 'solution');
  assert.equal(saved.rounds, 1);
  assert.deepEqual(calls, [
    {
      path: '/homework/q1/progress',
      options: {
        method: 'PUT',
        token: 'token-2',
        body: { questionIndex: 3, status: 'solution', rounds: 1 },
      },
    },
  ]);
});

test('fetchSubExams and fetchHomeworkHistory map arrays from the exam endpoints', async () => {
  const { api, calls } = fakeClient((path) => {
    if (path.endsWith('/sub-exams')) {
      return [
        { id: 's1', title: 'Homework 1', totalQuestions: 10, timeLimit: 30 },
        { id: '', title: 'Broken' },
        { id: 's2', title: 'Homework 2', totalQuestions: '5' },
      ];
    }
    return [
      {
        attemptId: 'a1',
        attemptNumber: 2,
        quizTitle: 'Homework 1',
        scorePercentage: 80,
        totalQuestions: 10,
        correctAnswers: 8,
        isBestAttempt: true,
        startedAt: '2026-12-01T10:00:00.000Z',
      },
      { attemptNumber: 1 },
    ];
  });

  const sets = await api.fetchSubExams('tok', 'parent');
  const history = await api.fetchHomeworkHistory('tok', 'parent');

  assert.deepEqual(sets, [
    { id: 's1', title: 'Homework 1', totalQuestions: 10, timeLimit: 30 },
    { id: 's2', title: 'Homework 2', totalQuestions: 0 },
  ]);
  assert.equal(history.length, 1);
  assert.equal(history[0].attemptId, 'a1');
  assert.equal(history[0].isBestAttempt, true);
  assert.equal(history[0].completedAt, null);
  assert.deepEqual(
    calls.map((call) => `${call.options.method} ${call.path}`),
    ['GET /exams/parent/sub-exams', 'GET /exams/parent/homework-history'],
  );
});

test('fetchQuizInfo and fetchAttemptSolutions map nullable fields', async () => {
  const { api, calls } = fakeClient((path) => {
    if (path.endsWith('/info')) {
      return { quizId: 'q1', title: 'Quiz', totalQuestions: 5, timeLimit: null, passingScore: 80 };
    }
    return {
      attemptId: 'a1',
      solutions: [
        {
          questionNumber: 1,
          questionId: 'qu1',
          questionContent: 'Q1',
          studentAnswer: 'true',
          correctAnswer: 'false',
          isCorrect: false,
          explanation: 'Because',
          solutionVideoUrl: 'https://video',
          solutionFileUrl: '',
          imageUrl: null,
        },
        { questionId: '' },
      ],
    };
  });

  const info = await api.fetchQuizInfo('tok', 'q1');
  const solutions = await api.fetchAttemptSolutions('tok', 'a/1');

  assert.deepEqual(info, {
    quizId: 'q1',
    title: 'Quiz',
    totalQuestions: 5,
    timeLimit: null,
    passingScore: 80,
  });
  assert.equal(solutions.attemptId, 'a1');
  assert.equal(solutions.solutions.length, 1);
  assert.equal(solutions.solutions[0].solutionVideoUrl, 'https://video');
  assert.equal(solutions.solutions[0].solutionFileUrl, undefined);
  assert.equal(solutions.solutions[0].imageUrl, undefined);
  assert.deepEqual(
    calls.map((call) => call.path),
    ['/exams/q1/info', '/attempts/a%2F1/solutions'],
  );
});
