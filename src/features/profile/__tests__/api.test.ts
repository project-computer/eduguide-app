import assert from 'node:assert/strict';
import { test } from 'node:test';

import { ApiError } from '@/features/learning/api/client';
import type { GraphQLClient, GraphQLVariables } from '@/features/lms/graphql';
import {
  createProfileApi,
  GET_STUDENT_ENROLLMENTS,
  ME_QUERY,
  UPDATE_ME,
} from '@/features/profile/api';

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

const profilePayload = {
  id: 'user_1',
  email: 'sam@example.test',
  name: 'Sam Student',
  role: 'STUDENT',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-02T00:00:00.000Z',
};

test('fetchProfile returns the signed-in user', async () => {
  const { client, calls } = fakeGraphQL(() => ({ me: profilePayload }));

  const profile = await createProfileApi(client).fetchProfile('token-1');

  assert.equal(calls[0].query, ME_QUERY);
  assert.equal(calls[0].token, 'token-1');
  assert.deepEqual(profile, profilePayload);
});

test('updateProfile sends the input and maps the updated user', async () => {
  const { client, calls } = fakeGraphQL(() => ({
    updateMe: { ...profilePayload, name: 'Sam Updated' },
  }));

  const profile = await createProfileApi(client).updateProfile('token-1', {
    name: 'Sam Updated',
  });

  assert.equal(calls[0].query, UPDATE_ME);
  assert.deepEqual(calls[0].variables, { input: { name: 'Sam Updated' } });
  assert.equal(profile.name, 'Sam Updated');
});

test('fetchEnrollments maps course metadata and nullable fields', async () => {
  const { client, calls } = fakeGraphQL(() => ({
    getStudentEnrollments: [
      {
        id: 'enrollment_1',
        course: {
          id: 'course_1',
          name: 'Mechanics 1',
          description: 'Intro physics',
          coverImageUrl: null,
        },
        completionPercentage: 40,
        status: 'IN_PROGRESS',
        timeSpentSeconds: 3600,
        lastAccessedAt: '2026-01-02T10:00:00.000Z',
      },
      {
        id: 'enrollment_2',
        course: { id: 'course_2', name: 'Waves', description: null, coverImageUrl: null },
        completionPercentage: 0,
        status: 'NOT_STARTED',
        timeSpentSeconds: 0,
        lastAccessedAt: null,
      },
    ],
  }));

  const enrollments = await createProfileApi(client).fetchEnrollments('token-1', 'user_1');

  assert.equal(calls[0].query, GET_STUDENT_ENROLLMENTS);
  assert.deepEqual(calls[0].variables, { studentId: 'user_1' });
  assert.equal(enrollments[0].courseName, 'Mechanics 1');
  assert.equal(enrollments[0].courseDescription, 'Intro physics');
  assert.equal(enrollments[1].courseDescription, null);
  assert.equal(enrollments[1].lastAccessedAt, null);
});

test('a malformed profile payload surfaces as invalid_response', async () => {
  const { client } = fakeGraphQL(() => ({ me: { id: 'user_1' } }));

  await assert.rejects(createProfileApi(client).fetchProfile('token-1'), (error: unknown) => {
    assert.ok(error instanceof ApiError);
    assert.equal(error.code, 'invalid_response');
    return true;
  });
});
