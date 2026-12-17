import assert from 'node:assert/strict';
import { test } from 'node:test';

import { ApiError, createApiClient, type FetchImpl } from './client';
import forbiddenFixture from './__fixtures__/error-forbidden.json';
import notFoundFixture from './__fixtures__/error-not-found.json';
import serverFixture from './__fixtures__/error-server.json';
import unauthorizedFixture from './__fixtures__/error-unauthorized.json';

const jsonResponse = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

type RecordedCall = { url: string; init?: RequestInit };

const recordingFetch = (
  respond: (url: string, init?: RequestInit) => Response | Promise<Response>,
): { fetchImpl: FetchImpl; calls: RecordedCall[] } => {
  const calls: RecordedCall[] = [];
  const fetchImpl: FetchImpl = async (input, init) => {
    const url = String(input);
    calls.push({ url, init });
    return respond(url, init);
  };
  return { fetchImpl, calls };
};

const assertApiError = async (
  promise: Promise<unknown>,
  expected: { status: number | null; code: ApiError['code']; message?: string },
): Promise<void> => {
  await assert.rejects(promise, (error: unknown) => {
    assert.ok(error instanceof ApiError);
    assert.equal(error.status, expected.status);
    assert.equal(error.code, expected.code);
    if (expected.message !== undefined) assert.equal(error.message, expected.message);
    return true;
  });
};

test('request parses JSON, joins the base URL and sends the bearer token', async () => {
  const { fetchImpl, calls } = recordingFetch(() => jsonResponse({ ok: true }));
  const client = createApiClient({ baseUrl: 'https://lms.example.test/', fetchImpl });

  const result = await client.request('/courses', {
    method: 'POST',
    token: 'synthetic-token',
    body: { email: 'sam.student@example.test' },
  });

  assert.deepEqual(result, { ok: true });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, 'https://lms.example.test/courses');
  assert.equal(calls[0].init?.method, 'POST');
  assert.equal(calls[0].init?.body, JSON.stringify({ email: 'sam.student@example.test' }));
  const headers = calls[0].init?.headers as Record<string, string>;
  assert.equal(headers.Authorization, 'Bearer synthetic-token');
  assert.equal(headers['Content-Type'], 'application/json');
});

test('request maps 401 to an unauthorized ApiError with the LMS message', async () => {
  const client = createApiClient({
    baseUrl: 'https://lms.example.test',
    fetchImpl: async () => jsonResponse(unauthorizedFixture, 401),
  });

  await assertApiError(client.request('/courses'), {
    status: 401,
    code: 'unauthorized',
    message: 'The session has expired.',
  });
});

const httpErrorCases = [
  { status: 403, body: forbiddenFixture, code: 'forbidden' },
  { status: 404, body: notFoundFixture, code: 'not_found' },
  { status: 500, body: serverFixture, code: 'server_error' },
] as const;

for (const { status, body, code } of httpErrorCases) {
  test(`request maps ${status} to ${code}`, async () => {
    const client = createApiClient({
      baseUrl: 'https://lms.example.test',
      fetchImpl: async () => jsonResponse(body, status),
    });

    await assertApiError(client.request('/courses'), { status, code });
  });
}

test('request maps 500 with a non-JSON body to server_error', async () => {
  const client = createApiClient({
    baseUrl: 'https://lms.example.test',
    fetchImpl: async () => new Response('<html>gateway error</html>', { status: 500 }),
  });

  await assertApiError(client.request('/courses'), { status: 500, code: 'server_error' });
});

test('request maps a rejected fetch to network_error', async () => {
  const client = createApiClient({
    baseUrl: 'https://lms.example.test',
    fetchImpl: async () => {
      throw new TypeError('fetch failed');
    },
  });

  await assertApiError(client.request('/courses'), { status: null, code: 'network_error' });
});

test('request maps invalid JSON on a successful response to invalid_response', async () => {
  const client = createApiClient({
    baseUrl: 'https://lms.example.test',
    fetchImpl: async () => new Response('not json', { status: 200 }),
  });

  await assertApiError(client.request('/courses'), { status: 200, code: 'invalid_response' });
});

test('request aborts a fetch that exceeds the timeout', async () => {
  const client = createApiClient({
    baseUrl: 'https://lms.example.test',
    timeoutMs: 5,
    fetchImpl: () => new Promise<Response>(() => undefined),
  });

  await assertApiError(client.request('/courses'), { status: null, code: 'timeout' });
});
