import assert from 'node:assert/strict';
import { test } from 'node:test';

import { ApiError } from '@/features/learning/api/client';
import type { GraphQLClient, GraphQLVariables } from '@/features/lms/graphql';
import {
  createCatalogApi,
  ENROLL_SELF,
  GET_STUDENT_ENROLLMENTS,
  PUBLIC_COURSES,
} from '@/features/catalog/api';

type Call = { query: string; variables?: GraphQLVariables; token?: string };

const fakeGraphQL = (respond: (query: string) => unknown) => {
  const calls: Call[] = [];
  const client: GraphQLClient = {
    request: async (query, variables, token) => {
      calls.push({ query, variables, token });
      return respond(query) as never;
    },
  };
  return { client, calls };
};

test('fetchPublicCourses maps catalog fields and tolerates missing optionals', async () => {
  const { client, calls } = fakeGraphQL(() => ({
    publicCourses: [
      {
        id: 'course_1',
        name: 'Mechanics 1',
        description: 'Intro physics',
        coverImageUrl: 'https://cdn.example.test/cover.png',
        courseType: 'CHAPTER',
        visibility: 'PUBLIC',
        createdAt: '2026-01-01T00:00:00.000Z',
      },
      {
        id: 'course_2',
        name: 'Waves',
        description: null,
        coverImageUrl: null,
      },
    ],
  }));

  const courses = await createCatalogApi(client).fetchPublicCourses('token-1');

  assert.equal(calls[0].query, PUBLIC_COURSES);
  assert.deepEqual(calls[0].variables, {});
  assert.equal(calls[0].token, 'token-1');
  assert.deepEqual(courses[0], {
    id: 'course_1',
    name: 'Mechanics 1',
    description: 'Intro physics',
    coverImageUrl: 'https://cdn.example.test/cover.png',
    courseType: 'CHAPTER',
    visibility: 'PUBLIC',
    createdAt: '2026-01-01T00:00:00.000Z',
  });
  assert.deepEqual(courses[1], {
    id: 'course_2',
    name: 'Waves',
    description: null,
    coverImageUrl: null,
    courseType: null,
    visibility: null,
    createdAt: null,
  });
});

test('fetchPublicCourses works without a token for signed-out visitors', async () => {
  const { client, calls } = fakeGraphQL(() => ({ publicCourses: [] }));

  const courses = await createCatalogApi(client).fetchPublicCourses();

  assert.equal(calls[0].token, undefined);
  assert.deepEqual(courses, []);
});

test('fetchEnrolledCourseIds sends the student id and de-duplicates course ids', async () => {
  const { client, calls } = fakeGraphQL(() => ({
    getStudentEnrollments: [
      { id: 'enrollment_1', course: { id: 'course_1' } },
      { id: 'enrollment_2', course: { id: 'course_2' } },
      { id: 'enrollment_3', course: { id: 'course_1' } },
    ],
  }));

  const ids = await createCatalogApi(client).fetchEnrolledCourseIds('token-1', 'user_1');

  assert.equal(calls[0].query, GET_STUDENT_ENROLLMENTS);
  assert.deepEqual(calls[0].variables, { studentId: 'user_1' });
  assert.equal(calls[0].token, 'token-1');
  assert.deepEqual(ids, ['course_1', 'course_2']);
});

test('enrollSelf sends the course id and returns the new enrollment id', async () => {
  const { client, calls } = fakeGraphQL(() => ({ enrollSelf: { id: 'enrollment_9' } }));

  const enrollmentId = await createCatalogApi(client).enrollSelf('token-1', 'course_9');

  assert.equal(calls[0].query, ENROLL_SELF);
  assert.deepEqual(calls[0].variables, { courseId: 'course_9' });
  assert.equal(calls[0].token, 'token-1');
  assert.equal(enrollmentId, 'enrollment_9');
});

test('malformed catalog payloads surface as invalid_response', async () => {
  const { client } = fakeGraphQL(() => ({ publicCourses: [{ id: 'course_1' }] }));

  await assert.rejects(createCatalogApi(client).fetchPublicCourses(), (error: unknown) => {
    assert.ok(error instanceof ApiError);
    assert.equal(error.code, 'invalid_response');
    return true;
  });
});

test('a malformed enrollSelf payload surfaces as invalid_response', async () => {
  const { client } = fakeGraphQL(() => ({ enrollSelf: null }));

  await assert.rejects(createCatalogApi(client).enrollSelf('token-1', 'course_1'), (error: unknown) => {
    assert.ok(error instanceof ApiError);
    assert.equal(error.code, 'invalid_response');
    return true;
  });
});
