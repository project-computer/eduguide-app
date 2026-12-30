import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { ApiClient, RequestOptions } from '@/features/learning/api/client';

import { createQuizApi, mapQuizBasic, mapSubmitResponse } from '../api';

type Call = { path: string; options: RequestOptions };

const fakeClient = (respond: (path: string, options: RequestOptions) => unknown) => {
  const calls: Call[] = [];
  const client: ApiClient = {
    request: async (path, options = {}) => {
      calls.push({ path, options });
      return respond(path, options);
    },
  };
  return { api: createQuizApi(client), calls };
};

test('mapQuizBasic normalizes nullable fields and missing arrays', () => {
  const quiz = mapQuizBasic({
    id: 'q1',
    title: 'True or False',
    questions: [
      {
        id: 'qu1',
        questionType: 'TRUE_FALSE',
        content: 'The sky is blue',
        imageUrl: '',
        choices: null,
        explanation: null,
        correctAnswer: 'true',
      },
      {
        id: 'qu2',
        content: 'Pick one',
        imageUrl: 'https://cdn.example/img.png',
        choices: ['a', 'b', 3],
        correctAnswer: ['a', 'b'],
      },
    ],
  });

  assert.equal(quiz.quizType, '');
  assert.equal(quiz.questions.length, 2);
  assert.deepEqual(quiz.questions[0], {
    id: 'qu1',
    questionType: 'TRUE_FALSE',
    content: 'The sky is blue',
    imageUrl: null,
    choices: [],
    explanation: '',
    correctAnswer: 'true',
  });
  assert.deepEqual(quiz.questions[1], {
    id: 'qu2',
    questionType: 'TRUE_FALSE',
    content: 'Pick one',
    imageUrl: 'https://cdn.example/img.png',
    choices: ['a', 'b'],
    explanation: '',
    correctAnswer: ['a', 'b'],
  });
});

test('mapSubmitResponse coerces a missing payload to a failed response', () => {
  assert.deepEqual(mapSubmitResponse(null), {
    quizId: '',
    totalAttempts: 0,
    correctAttempts: 0,
    scorePercentage: 0,
    performanceLevel: '',
    passed: false,
  });
});

test('fetchQuizById calls GET /quizzes/{id}/basic with the bearer token', async () => {
  const { api, calls } = fakeClient(() => ({
    id: 'quiz/1',
    title: 'Quiz',
    quizType: 'TRUE_FALSE',
    questions: [],
  }));

  const quiz = await api.fetchQuizById('token-1', 'quiz/1');

  assert.equal(quiz.id, 'quiz/1');
  assert.equal(quiz.quizType, 'TRUE_FALSE');
  assert.deepEqual(calls, [
    { path: '/quizzes/quiz%2F1/basic', options: { method: 'GET', token: 'token-1' } },
  ]);
});

test('submitQuizSession posts the whole request to /quizzes/{quizId}/submit', async () => {
  const response = {
    quizId: 'q1',
    totalAttempts: 3,
    correctAttempts: 2,
    scorePercentage: 67,
    performanceLevel: 'FAIR',
    passed: false,
  };
  const { api, calls } = fakeClient(() => response);
  const request = {
    sessionId: 's1',
    quizId: 'q1',
    attempts: [{ questionId: 'a', studentAnswer: 'true' }],
    timeSpentSeconds: 12,
  };

  const result = await api.submitQuizSession('token-2', request);

  assert.deepEqual(result, response);
  assert.deepEqual(calls, [
    {
      path: '/quizzes/q1/submit',
      options: { method: 'POST', token: 'token-2', body: request },
    },
  ]);
});
