import assert from 'node:assert/strict';
import { test } from 'node:test';

import { ApiError, type ApiClient, type RequestOptions } from '@/features/learning/api/client';
import { createHomeApi } from '@/features/home/api';

type Call = { path: string; options?: RequestOptions };

const fakeClient = (respond: (path: string) => unknown) => {
  const calls: Call[] = [];
  const client: ApiClient = {
    request: async (path, options) => {
      calls.push({ path, options });
      return respond(path);
    },
  };
  return { client, calls };
};

test('fetchChapters maps the enrolled progress payload', async () => {
  const { client, calls } = fakeClient(() => ({
    items: [
      {
        courseId: 'course_1',
        courseName: 'Mechanics 1',
        totalContents: 10,
        completedContents: 4,
        percent: 40,
        lastActivityAt: '2026-01-02T10:00:00.000Z',
      },
      {
        courseId: 'course_2',
        courseName: 'Waves',
        totalContents: 8,
        completedContents: 0,
        percent: 0,
        lastActivityAt: null,
      },
    ],
  }));

  const chapters = await createHomeApi(client).fetchChapters('token-1');

  assert.equal(calls[0].path, '/courses/enrolled/progress');
  assert.equal(calls[0].options?.token, 'token-1');
  assert.deepEqual(chapters, [
    {
      courseId: 'course_1',
      courseName: 'Mechanics 1',
      totalContents: 10,
      completedContents: 4,
      percent: 40,
      lastActivityAt: '2026-01-02T10:00:00.000Z',
    },
    {
      courseId: 'course_2',
      courseName: 'Waves',
      totalContents: 8,
      completedContents: 0,
      percent: 0,
      lastActivityAt: null,
    },
  ]);
});

test('fetchRunningExams maps the exam and its optional homework context', async () => {
  const serverNow = '2026-01-01T12:00:00.000Z';
  const { client, calls } = fakeClient(() => ({
    items: [
      {
        attemptId: 'attempt_1',
        quizId: 'quiz_1',
        title: 'Mock Exam',
        courseId: 'course_1',
        courseName: 'Mechanics 1',
        dueAt: '2026-01-01T12:30:00.000Z',
        totalQuestions: 20,
        answered: 5,
        homework: { setId: 'set_1', kind: 'chunk', chunk: 2 },
      },
      {
        attemptId: 'attempt_2',
        quizId: 'quiz_2',
        title: 'Chapter Quiz',
        courseId: 'course_2',
        courseName: 'Waves',
        dueAt: '2026-01-01T13:00:00.000Z',
        totalQuestions: 10,
        answered: 0,
      },
    ],
    serverNow,
  }));

  const running = await createHomeApi(client).fetchRunningExams('token-1');

  assert.equal(calls[0].path, '/exams/running');
  assert.equal(running.items[0].homework?.setId, 'set_1');
  assert.equal(running.items[0].homework?.chunk, 2);
  assert.equal(running.items[1].homework, null);
  const expectedOffset = Date.parse(serverNow) - Date.now();
  assert.ok(Math.abs(running.clockOffsetMs - expectedOffset) < 2000);
});

test('fetchRunningExams accepts an empty list and still reports the clock offset', async () => {
  const { client } = fakeClient(() => ({
    items: [],
    serverNow: '2026-01-01T12:00:00.000Z',
  }));

  const running = await createHomeApi(client).fetchRunningExams('token-1');

  assert.deepEqual(running.items, []);
  assert.equal(typeof running.clockOffsetMs, 'number');
});

test('a malformed payload surfaces as invalid_response', async () => {
  const { client } = fakeClient(() => ({ items: [{ courseId: 'course_1' }] }));

  await assert.rejects(createHomeApi(client).fetchChapters('token-1'), (error: unknown) => {
    assert.ok(error instanceof ApiError);
    assert.equal(error.code, 'invalid_response');
    return true;
  });
});
