import assert from 'node:assert/strict';
import { test } from 'node:test';

import { ApiError } from '@/features/learning/api/client';
import type { GraphQLClient, GraphQLVariables } from '@/features/lms/graphql';
import { createCertificatesApi, GET_MY_CERTIFICATES } from '@/features/achievements/api';
import { formatIssuedDate } from '@/features/achievements/format';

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

test('fetchMyCertificates sends the query with the token and maps certificates', async () => {
  const { client, calls } = fakeGraphQL(() => ({
    myCertificates: [
      {
        id: 'cert_1',
        courseId: 'course_1',
        courseName: 'Mechanics 1',
        userName: 'Sam Student',
        verificationCode: 'EDU-1234-ABCD',
        issuedAt: '2026-01-15T12:00:00.000Z',
      },
      {
        id: 'cert_2',
        courseId: 'course_2',
        courseName: 'Waves',
        userName: null,
        verificationCode: 'EDU-5678-EFGH',
        issuedAt: '2026-02-01T12:00:00.000Z',
      },
    ],
  }));

  const certificates = await createCertificatesApi(client).fetchMyCertificates('token-1');

  assert.equal(calls[0].query, GET_MY_CERTIFICATES);
  assert.deepEqual(calls[0].variables, {});
  assert.equal(calls[0].token, 'token-1');
  assert.deepEqual(certificates[0], {
    id: 'cert_1',
    courseId: 'course_1',
    courseName: 'Mechanics 1',
    userName: 'Sam Student',
    verificationCode: 'EDU-1234-ABCD',
    issuedAt: '2026-01-15T12:00:00.000Z',
  });
  assert.equal(certificates[1].userName, '');
});

test('an empty certificate list maps to an empty array', async () => {
  const { client } = fakeGraphQL(() => ({ myCertificates: [] }));

  assert.deepEqual(await createCertificatesApi(client).fetchMyCertificates('token-1'), []);
});

test('a malformed certificate payload surfaces as invalid_response', async () => {
  const { client } = fakeGraphQL(() => ({
    myCertificates: [{ id: 'cert_1', courseName: 'Mechanics 1' }],
  }));

  await assert.rejects(
    createCertificatesApi(client).fetchMyCertificates('token-1'),
    (error: unknown) => {
      assert.ok(error instanceof ApiError);
      assert.equal(error.code, 'invalid_response');
      return true;
    },
  );
});

test('formatIssuedDate renders a Thai Buddhist-era date', () => {
  const formatted = formatIssuedDate('2026-01-15T12:00:00.000Z');
  assert.match(formatted, /มกราคม/);
  assert.match(formatted, /2569/);
});

test('formatIssuedDate falls back to the raw value for invalid dates', () => {
  assert.equal(formatIssuedDate('not-a-date'), 'not-a-date');
});
