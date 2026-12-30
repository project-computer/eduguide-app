import assert from 'node:assert/strict';
import { test } from 'node:test';

import { ApiError } from '@/features/learning/api/client';
import type { GraphQLClient, GraphQLVariables } from '@/features/lms/graphql';
import { createSearchApi, SEARCH_QUERY } from '@/features/search/api';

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

test('search maps courses, lessons and questions and forwards the term', async () => {
  const { client, calls } = fakeGraphQL(() => ({
    search: {
      courses: [{ id: 'course_1', name: 'Mechanics 1', description: null }],
      lessons: [
        {
          id: 'lesson_1',
          title: 'Newton laws',
          courseId: null,
          moduleTitle: 'Forces',
        },
      ],
      questions: [
        { id: 'question_1', content: 'F = ma?', questionType: 'TRUE_FALSE' },
      ],
    },
  }));

  const results = await createSearchApi(client).search('token-1', 'mechanics', 20);

  assert.equal(calls[0].query, SEARCH_QUERY);
  assert.deepEqual(calls[0].variables, { query: 'mechanics', limit: 20 });
  assert.equal(calls[0].token, 'token-1');
  assert.deepEqual(results, {
    courses: [{ id: 'course_1', name: 'Mechanics 1', description: null }],
    lessons: [
      {
        id: 'lesson_1',
        title: 'Newton laws',
        courseId: null,
        moduleTitle: 'Forces',
      },
    ],
    questions: [{ id: 'question_1', content: 'F = ma?', questionType: 'TRUE_FALSE' }],
  });
});

test('search accepts empty result groups', async () => {
  const { client } = fakeGraphQL(() => ({
    search: { courses: [], lessons: [], questions: [] },
  }));

  const results = await createSearchApi(client).search('token-1', 'zzz', 20);

  assert.deepEqual(results, { courses: [], lessons: [], questions: [] });
});

test('a malformed search payload surfaces as invalid_response', async () => {
  const { client } = fakeGraphQL(() => ({ search: { courses: 'nope' } }));

  await assert.rejects(
    createSearchApi(client).search('token-1', 'mechanics', 20),
    (error: unknown) => {
      assert.ok(error instanceof ApiError);
      assert.equal(error.code, 'invalid_response');
      return true;
    },
  );
});
