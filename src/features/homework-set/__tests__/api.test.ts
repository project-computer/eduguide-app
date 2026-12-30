import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { ApiClient, RequestOptions } from '@/features/learning/api/client';

import { createHomeworkSetApi } from '../api';

type Call = { path: string; options: RequestOptions };

const fakeClient = (respond: (path: string, options: RequestOptions) => unknown) => {
  const calls: Call[] = [];
  const client: ApiClient = {
    request: async (path, options = {}) => {
      calls.push({ path, options });
      return respond(path, options);
    },
  };
  return { api: createHomeworkSetApi(client), calls };
};

const setPayload = {
  setId: 's/1',
  number: 2,
  moduleId: 'm1',
  courseId: 'c1',
  courseName: 'บทที่ 2 กลศาสตร์',
  totalQuestions: 12,
  passPercent: 80,
  minutesPerQuestion: 3,
  status: 'open',
  chunks: [
    {
      index: 0,
      from: 1,
      to: 5,
      status: 'passed',
      solved: 5,
      attempts: 2,
      lastAttempt: null,
      toPractise: [],
    },
    { index: 1, from: 6, to: 10, status: 'open', toPractise: [7, 9] },
    { index: 2, from: 11, to: 12, status: 'weird' },
  ],
  questions: [
    { number: 1, questionId: 'q1', status: 'self', answers: 1, solutions: 0 },
    { questionId: 'q2', status: 'unknown' },
  ],
  remaining: [7, 9],
  retryOf: null,
  attempts: [
    {
      attemptId: 'a1',
      kind: 'chunk',
      chunk: 0,
      number: 2,
      finished: true,
      totalQuestions: 5,
      correctAnswers: 5,
    },
  ],
  next: { kind: 'practice', chunk: 1, question: 6, count: 5, running: null },
  nextSet: { setId: 's2', number: 3, moduleId: 'm2' },
};

test('fetchSet maps the set, chunks, questions, attempts and next step', async () => {
  const { api, calls } = fakeClient(() => setPayload);

  const set = await api.fetchSet('tok', 's/1');

  assert.equal(calls[0].path, '/homework/sets/s%2F1');
  assert.equal(calls[0].options.method, 'GET');
  assert.equal(set.setId, 's/1');
  assert.equal(set.number, 2);
  assert.equal(set.status, 'open');
  assert.equal(set.retryOf, null);
  assert.deepEqual(set.remaining, [7, 9]);
  assert.equal(set.chunks.length, 3);
  assert.deepEqual(set.chunks[0], {
    index: 0,
    from: 1,
    to: 5,
    status: 'passed',
    solved: 5,
    attempts: 2,
    lastAttempt: null,
    toPractise: [],
  });
  assert.deepEqual(set.chunks[1].toPractise, [7, 9]);
  assert.equal(set.chunks[2].status, 'locked');
  assert.equal(set.chunks[2].from, 11);
  assert.equal(set.chunks[2].to, 12);
  assert.equal(set.chunks[2].solved, 0);
  assert.deepEqual(set.chunks[2].toPractise, []);
  assert.deepEqual(set.questions[0], {
    number: 1,
    questionId: 'q1',
    status: 'self',
    answers: 1,
    solutions: 0,
  });
  assert.equal(set.questions[1].number, 2);
  assert.equal(set.questions[1].status, 'todo');
  assert.equal(set.attempts[0].attemptId, 'a1');
  assert.deepEqual(set.next, {
    kind: 'practice',
    chunk: 1,
    question: 6,
    count: 5,
    running: null,
  });
  assert.deepEqual(set.nextSet, { setId: 's2', number: 3, moduleId: 'm2' });
});

test('fetchSet defaults an unknown next step to done and a missing nextSet to null', async () => {
  const { api } = fakeClient(() => ({ setId: 's1', next: { kind: 'mystery' }, nextSet: null }));
  const set = await api.fetchSet('tok', 's1');
  assert.equal(set.next.kind, 'done');
  assert.equal(set.nextSet, null);
});

test('fetchChunk unwraps questions and maps practice fields', async () => {
  const { api, calls } = fakeClient(() => ({
    questions: [
      {
        number: 6,
        questionId: 'q6',
        status: 'todo',
        answers: 0,
        solutions: 0,
        content: '2 + 2 = ?',
        imageUrl: '  ',
        choices: ['3', '4', 5],
        revision: 2,
        document: { strokes: [] },
      },
    ],
  }));

  const questions = await api.fetchChunk('tok', 's1', 1);

  assert.equal(calls[0].path, '/homework/sets/s1/chunks/1');
  assert.equal(questions.length, 1);
  assert.deepEqual(questions[0], {
    number: 6,
    questionId: 'q6',
    status: 'todo',
    answers: 0,
    solutions: 0,
    content: '2 + 2 = ?',
    imageUrl: null,
    choices: ['3', '4'],
    revision: 2,
    document: { strokes: [] },
  });
});

test('checkAnswer, openSolution and startRound post the documented bodies', async () => {
  const { api, calls } = fakeClient((path) => {
    if (path.endsWith('/answers')) {
      return {
        correct: true,
        question: { number: 6, questionId: 'q6', status: 'self', answers: 1, solutions: 0 },
      };
    }
    if (path.endsWith('/solutions')) {
      return { number: 6, videoUrl: ' https://video/6 ', fileUrl: null };
    }
    return { attemptId: 'att1', quizId: 'quiz1' };
  });

  const answer = await api.checkAnswer('tok', 's1', 'q6', '4');
  const solution = await api.openSolution('tok', 's1', 'q6');
  const started = await api.startRound('tok', 's1', 'chunk', 1);

  assert.equal(answer.correct, true);
  assert.equal(answer.question.status, 'self');
  assert.deepEqual(solution, { number: 6, videoUrl: 'https://video/6', fileUrl: null });
  assert.deepEqual(started, { attemptId: 'att1', quizId: 'quiz1' });
  assert.deepEqual(calls, [
    {
      path: '/homework/sets/s1/answers',
      options: { method: 'POST', token: 'tok', body: { questionId: 'q6', answer: '4' } },
    },
    {
      path: '/homework/sets/s1/solutions',
      options: { method: 'POST', token: 'tok', body: { questionId: 'q6' } },
    },
    {
      path: '/homework/sets/s1/start',
      options: { method: 'POST', token: 'tok', body: { kind: 'chunk', chunk: 1 } },
    },
  ]);
});

test('startRound defaults chunk to 0 and fetchRoundResult maps nested solutions', async () => {
  const { api, calls } = fakeClient((path) => {
    if (path.endsWith('/start')) return { attemptId: 'att2', quizId: 'quiz2' };
    return {
      attemptId: 'att2',
      kind: 'full',
      chunk: null,
      number: 3,
      finished: true,
      totalQuestions: 2,
      correctAnswers: 1,
      passed: false,
      keyShown: true,
      timeSpentSeconds: 120,
      minutes: 6,
      questions: [
        {
          number: 1,
          questionId: 'q1',
          content: 'Q1',
          imageUrl: null,
          choices: ['a', 'b'],
          studentAnswer: 'a',
          correct: true,
          correctAnswer: 'a',
          solution: { number: 1, videoUrl: 'https://v1', fileUrl: null },
        },
        {
          number: 2,
          questionId: 'q2',
          content: 'Q2',
          studentAnswer: '',
          correct: false,
          correctAnswer: null,
        },
      ],
    };
  });

  const started = await api.startRound('tok', 's1', 'full');
  const result = await api.fetchRoundResult('tok', 's1', 'a/2');

  assert.deepEqual(started, { attemptId: 'att2', quizId: 'quiz2' });
  assert.equal(result.kind, 'full');
  assert.equal(result.passed, false);
  assert.equal(result.questions.length, 2);
  assert.deepEqual(result.questions[0].solution, {
    number: 1,
    videoUrl: 'https://v1',
    fileUrl: null,
  });
  assert.equal(result.questions[1].solution, null);
  assert.equal(result.questions[1].correctAnswer, null);
  assert.equal(result.questions[1].imageUrl, null);
  assert.deepEqual(result.questions[1].choices, []);
  assert.deepEqual(calls[0], {
    path: '/homework/sets/s1/start',
    options: { method: 'POST', token: 'tok', body: { kind: 'full', chunk: 0 } },
  });
  assert.equal(calls[1].path, '/homework/sets/s1/attempts/a%2F2');
});
