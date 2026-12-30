import assert from 'node:assert/strict';
import { test } from 'node:test';

import { ApiError, type FetchImpl } from '@/features/learning/api/client';
import { createGraphQLClient } from '@/features/lms/graphql';

const URL = 'https://lms.example.test/graphql';

type RecordedCall = { url: string; init?: RequestInit };

const recordingFetch = (
  respond: (url: string, init?: RequestInit) => Response | Promise<Response>,
): { fetchImpl: FetchImpl; calls: RecordedCall[] } => {
  const calls: RecordedCall[] = [];
  const fetchImpl: FetchImpl = async (input, init) => {
    calls.push({ url: String(input), init });
    return respond(String(input), init);
  };
  return { fetchImpl, calls };
};

const jsonResponse = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

test('sends the query, variables and bearer token as a JSON POST', async () => {
  const { fetchImpl, calls } = recordingFetch(() =>
    jsonResponse({ data: { me: { id: 'user_1', name: 'Sam' } } }),
  );
  const client = createGraphQLClient({ url: URL, fetchImpl });

  const data = await client.request<{ me: { id: string } }>(
    'query Me { me { id } }',
    { limit: 5 },
    'token-123',
  );

  assert.deepEqual(data, { me: { id: 'user_1', name: 'Sam' } });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, URL);
  assert.equal(calls[0].init?.method, 'POST');
  const headers = calls[0].init?.headers as Record<string, string>;
  assert.equal(headers.Authorization, 'Bearer token-123');
  assert.equal(headers['Content-Type'], 'application/json');
  assert.deepEqual(JSON.parse(String(calls[0].init?.body)), {
    query: 'query Me { me { id } }',
    variables: { limit: 5 },
  });
});

test('maps a GraphQL UNAUTHENTICATED error to an unauthorized ApiError', async () => {
  const { fetchImpl } = recordingFetch(() =>
    jsonResponse({
      errors: [{ message: 'Please sign in again', extensions: { code: 'UNAUTHENTICATED' } }],
    }),
  );
  const client = createGraphQLClient({ url: URL, fetchImpl });

  await assert.rejects(client.request('query Me { me { id } }'), (error: unknown) => {
    assert.ok(error instanceof ApiError);
    assert.equal(error.code, 'unauthorized');
    assert.equal(error.message, 'Please sign in again');
    return true;
  });
});

test('maps a GraphQL FORBIDDEN error to forbidden', async () => {
  const { fetchImpl } = recordingFetch(() =>
    jsonResponse({ errors: [{ message: 'Not allowed', extensions: { code: 'FORBIDDEN' } }] }),
  );
  const client = createGraphQLClient({ url: URL, fetchImpl });

  await assert.rejects(client.request('query Secret { secret }'), (error: unknown) => {
    assert.ok(error instanceof ApiError);
    assert.equal(error.code, 'forbidden');
    return true;
  });
});

test('maps a non-2xx response with a plain body to its HTTP status code', async () => {
  const { fetchImpl } = recordingFetch(() => jsonResponse({ error: 'boom' }, 503));
  const client = createGraphQLClient({ url: URL, fetchImpl });

  await assert.rejects(client.request('query Me { me { id } }'), (error: unknown) => {
    assert.ok(error instanceof ApiError);
    assert.equal(error.status, 503);
    assert.equal(error.code, 'server_error');
    return true;
  });
});

test('rejects a response that has no data key', async () => {
  const { fetchImpl } = recordingFetch(() => jsonResponse({}));
  const client = createGraphQLClient({ url: URL, fetchImpl });

  await assert.rejects(client.request('query Me { me { id } }'), (error: unknown) => {
    assert.ok(error instanceof ApiError);
    assert.equal(error.code, 'invalid_response');
    return true;
  });
});

test('rejects invalid JSON as invalid_response', async () => {
  const { fetchImpl } = recordingFetch(() => new Response('not json', { status: 200 }));
  const client = createGraphQLClient({ url: URL, fetchImpl });

  await assert.rejects(client.request('query Me { me { id } }'), (error: unknown) => {
    assert.ok(error instanceof ApiError);
    assert.equal(error.code, 'invalid_response');
    return true;
  });
});

test('maps a network rejection to network_error', async () => {
  const { fetchImpl } = recordingFetch(() => {
    throw new TypeError('fetch failed');
  });
  const client = createGraphQLClient({ url: URL, fetchImpl });

  await assert.rejects(client.request('query Me { me { id } }'), (error: unknown) => {
    assert.ok(error instanceof ApiError);
    assert.equal(error.code, 'network_error');
    return true;
  });
});

test('aborts a hung request after the timeout', async () => {
  const { fetchImpl } = recordingFetch(
    (_url, init) =>
      new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => reject(new Error('aborted')));
      }),
  );
  const client = createGraphQLClient({ url: URL, fetchImpl, timeoutMs: 10 });

  await assert.rejects(client.request('query Me { me { id } }'), (error: unknown) => {
    assert.ok(error instanceof ApiError);
    assert.equal(error.code, 'timeout');
    return true;
  });
});

test('fails loudly when the endpoint URL is empty', async () => {
  const { fetchImpl, calls } = recordingFetch(() => jsonResponse({ data: {} }));
  const client = createGraphQLClient({ url: '', fetchImpl });

  await assert.rejects(client.request('query Me { me { id } }'), (error: unknown) => {
    assert.ok(error instanceof ApiError);
    assert.equal(error.code, 'network_error');
    return true;
  });
  assert.equal(calls.length, 0);
});
