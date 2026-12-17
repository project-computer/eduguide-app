import assert from 'node:assert/strict';
import { test } from 'node:test';

import { ApiError, createApiClient, isUnauthorizedError, type FetchImpl } from './client';
import { createLearningAdapter, type LearningAdapterOptions } from './learning-adapter';
import courseFixture from './__fixtures__/course.json';
import coursesPageOne from './__fixtures__/courses.json';
import coursesPageTwo from './__fixtures__/courses-page-2.json';
import lessonFixture from './__fixtures__/lesson.json';
import lessonsFixture from './__fixtures__/lessons.json';
import materialsFixture from './__fixtures__/materials.json';
import signInFixture from './__fixtures__/sign-in.json';
import unauthorizedFixture from './__fixtures__/error-unauthorized.json';

const BASE_URL = 'https://lms.example.test';

type Route = { body: unknown; status?: number };

const createTestAdapter = (routes: Record<string, Route>, options: LearningAdapterOptions = {}) => {
  const requests: string[] = [];
  const fetchImpl: FetchImpl = async (input) => {
    const url = String(input);
    requests.push(url);
    const route = routes[url];
    if (route === undefined) throw new Error(`Unexpected request: ${url}`);
    return new Response(JSON.stringify(route.body), {
      status: route.status ?? 200,
      headers: { 'Content-Type': 'application/json' },
    });
  };
  const adapter = createLearningAdapter(createApiClient({ baseUrl: BASE_URL, fetchImpl }), options);
  return { adapter, requests };
};

test('signIn maps the LMS payload to a session', async () => {
  const now = Date.UTC(2026, 0, 1, 12, 0, 0);
  const { adapter } = createTestAdapter(
    { [`${BASE_URL}/auth/sign-in`]: { body: signInFixture } },
    { now: () => now },
  );

  const session = await adapter.signIn({
    email: 'sam.student@example.test',
    password: 'synthetic-password',
  });

  assert.equal(session.token, 'synthetic-token-not-a-real-secret');
  assert.deepEqual(session.user, {
    id: 'user_synthetic_1',
    name: 'Sam Student',
    email: 'sam.student@example.test',
  });
  assert.equal(session.expiresAt, new Date(now + 3600 * 1000).toISOString());
});

test('fetchCourses follows the pagination cursor and de-duplicates courses', async () => {
  const { adapter, requests } = createTestAdapter({
    [`${BASE_URL}/courses`]: { body: coursesPageOne },
    [`${BASE_URL}/courses?cursor=page_2`]: { body: coursesPageTwo },
  });

  const courses = await adapter.fetchCourses('synthetic-token');

  assert.deepEqual(
    courses.map((course) => course.id),
    ['course_alpha', 'course_beta', 'course_gamma'],
  );
  assert.equal(requests.length, 2);
  assert.equal(requests[1], `${BASE_URL}/courses?cursor=page_2`);
});

test('fetchCourse maps the course and its modules', async () => {
  const { adapter } = createTestAdapter({
    [`${BASE_URL}/courses/course_alpha`]: { body: courseFixture },
  });

  const course = await adapter.fetchCourse('synthetic-token', 'course_alpha');

  assert.equal(course.id, 'course_alpha');
  assert.equal(course.title, 'Foundations of Algebra');
  assert.deepEqual(
    course.modules.map((module) => module.id),
    ['module_expressions', 'module_equations'],
  );
  assert.equal(course.modules[0].position, 1);
});

test('fetchLessons maps lesson summaries with their module', async () => {
  const { adapter } = createTestAdapter({
    [`${BASE_URL}/courses/course_alpha/lessons`]: { body: lessonsFixture },
  });

  const lessons = await adapter.fetchLessons('synthetic-token', 'course_alpha');

  assert.equal(lessons.length, 3);
  assert.equal(lessons[0].id, 'lesson_variables');
  assert.equal(lessons[0].moduleId, 'module_expressions');
  assert.equal(lessons[2].moduleId, 'module_equations');
});

test('fetchLesson maps the lesson body', async () => {
  const { adapter } = createTestAdapter({
    [`${BASE_URL}/lessons/lesson_variables`]: { body: lessonFixture },
  });

  const lesson = await adapter.fetchLesson('synthetic-token', 'lesson_variables');

  assert.equal(lesson.title, 'What is a variable?');
  assert.equal(lesson.courseId, 'course_alpha');
  assert.equal(lesson.body, 'A variable is a letter that stands for a number.');
});

test('fetchMaterials maps every material kind', async () => {
  const { adapter } = createTestAdapter({
    [`${BASE_URL}/lessons/lesson_variables/materials`]: { body: materialsFixture },
  });

  const materials = await adapter.fetchMaterials('synthetic-token', 'lesson_variables');

  assert.deepEqual(
    materials.map((material) => material.kind),
    ['document', 'video', 'text'],
  );
  assert.equal(materials[1].url, 'https://media.example.test/materials/lesson-variables-practice.mp4');
  assert.equal(materials[2].text, 'Synthetic transcript text for the practice video.');
});

test('a 401 from the LMS surfaces as an unauthorized ApiError', async () => {
  const { adapter } = createTestAdapter({
    [`${BASE_URL}/courses`]: { body: unauthorizedFixture, status: 401 },
  });

  await assert.rejects(adapter.fetchCourses('synthetic-token'), (error: unknown) => {
    assert.ok(error instanceof ApiError);
    assert.equal(error.status, 401);
    assert.equal(error.code, 'unauthorized');
    assert.equal(isUnauthorizedError(error), true);
    return true;
  });
});

test('a payload that does not match the schema surfaces as invalid_response', async () => {
  const { adapter } = createTestAdapter({
    [`${BASE_URL}/lessons/lesson_variables`]: {
      body: { lesson: { id: 'lesson_variables', title: 'Missing the rest of the fields' } },
    },
  });

  await assert.rejects(adapter.fetchLesson('synthetic-token', 'lesson_variables'), (error: unknown) => {
    assert.ok(error instanceof ApiError);
    assert.equal(error.code, 'invalid_response');
    return true;
  });
});
