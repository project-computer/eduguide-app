import assert from 'node:assert/strict';
import { test } from 'node:test';

import { ApiError } from '@/features/learning/api/client';
import type { GraphQLClient, GraphQLVariables } from '@/features/lms/graphql';
import {
  createAssignmentsApi,
  GET_ALL_ASSIGNMENTS,
  GET_MY_SUBMISSIONS,
  SUBMIT_ASSIGNMENT,
} from '@/features/assignments/api';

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

test('fetchAssignments maps allAssignments including nullable due dates', async () => {
  const { client, calls } = fakeGraphQL(() => ({
    allAssignments: [
      {
        id: 'assignment_1',
        courseId: 'course_1',
        courseTitle: 'Mechanics 1',
        title: 'Lab report',
        description: 'Write up the pendulum experiment.',
        maxScore: 10,
        dueDate: '2026-02-01T00:00:00.000Z',
        createdAt: '2026-01-01T00:00:00.000Z',
      },
      {
        id: 'assignment_2',
        courseId: 'course_2',
        courseTitle: 'Waves',
        title: 'Reading notes',
        description: '',
        maxScore: 5,
        dueDate: null,
        createdAt: '2026-01-02T00:00:00.000Z',
      },
    ],
  }));

  const assignments = await createAssignmentsApi(client).fetchAssignments('token-1');

  assert.equal(calls[0].query, GET_ALL_ASSIGNMENTS);
  assert.equal(calls[0].token, 'token-1');
  assert.equal(assignments.length, 2);
  assert.equal(assignments[0].courseTitle, 'Mechanics 1');
  assert.equal(assignments[0].maxScore, 10);
  assert.equal(assignments[1].dueDate, null);
});

test('fetchMySubmissions maps nullable grade and feedback', async () => {
  const { client, calls } = fakeGraphQL(() => ({
    mySubmissions: [
      {
        id: 'submission_1',
        assignmentId: 'assignment_1',
        status: 'GRADED',
        grade: 8,
        feedback: 'Good work',
        submittedAt: '2026-01-20T00:00:00.000Z',
      },
      {
        id: 'submission_2',
        assignmentId: 'assignment_2',
        status: 'SUBMITTED',
        grade: null,
        feedback: null,
        submittedAt: '2026-01-21T00:00:00.000Z',
      },
    ],
  }));

  const submissions = await createAssignmentsApi(client).fetchMySubmissions('token-1');

  assert.equal(calls[0].query, GET_MY_SUBMISSIONS);
  assert.deepEqual(submissions[0], {
    id: 'submission_1',
    assignmentId: 'assignment_1',
    status: 'GRADED',
    grade: 8,
    feedback: 'Good work',
    submittedAt: '2026-01-20T00:00:00.000Z',
  });
  assert.equal(submissions[1].grade, null);
  assert.equal(submissions[1].feedback, null);
});

test('submitAssignment sends the assignment id and content and returns the status', async () => {
  const { client, calls } = fakeGraphQL(() => ({
    submitAssignment: { id: 'submission_1', status: 'SUBMITTED' },
  }));

  const result = await createAssignmentsApi(client).submitAssignment('token-1', {
    assignmentId: 'assignment_1',
    content: '  My answer  ',
  });

  assert.equal(calls[0].query, SUBMIT_ASSIGNMENT);
  assert.deepEqual(calls[0].variables, {
    input: { assignmentId: 'assignment_1', content: '  My answer  ' },
  });
  assert.deepEqual(result, { id: 'submission_1', status: 'SUBMITTED' });
});

test('a malformed assignments payload surfaces as invalid_response', async () => {
  const { client } = fakeGraphQL(() => ({ allAssignments: [{ id: 'assignment_1' }] }));

  await assert.rejects(
    createAssignmentsApi(client).fetchAssignments('token-1'),
    (error: unknown) => {
      assert.ok(error instanceof ApiError);
      assert.equal(error.code, 'invalid_response');
      return true;
    },
  );
});
