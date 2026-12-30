import assert from 'node:assert/strict';
import { test } from 'node:test';

import { ApiError, type ApiClient, type RequestOptions } from '@/features/learning/api/client';
import {
  accountErrorKey,
  createAccountApi,
  register,
  registerErrorKey,
  requestPasswordReset,
  resetPassword,
} from '@/features/account/api';

type Call = { path: string; options?: RequestOptions };

const fakeApi = (respond: (path: string, options?: RequestOptions) => unknown) => {
  const calls: Call[] = [];
  const client: ApiClient = {
    request: async (path, options) => {
      calls.push({ path, options });
      return respond(path, options);
    },
  };
  return { client, calls };
};

const authPayload = {
  user: { id: 'user_1', email: 'sam@example.test', name: 'Sam Student', role: 'STUDENT' },
  accessToken: 'access-token-1',
  refreshToken: 'refresh-token-1',
  expiresAt: 1767272400,
};

test('register posts the new account and maps the auth response', async () => {
  const { client, calls } = fakeApi(() => authPayload);

  const result = await register(
    {
      name: 'Sam Student',
      email: 'sam@example.test',
      password: 'Secret123',
      marketingOptIn: true,
      parentalConsent: true,
    },
    client,
  );

  assert.equal(calls[0].path, '/auth/register');
  assert.equal(calls[0].options?.method, 'POST');
  assert.deepEqual(calls[0].options?.body, {
    name: 'Sam Student',
    email: 'sam@example.test',
    password: 'Secret123',
    marketingOptIn: true,
    parentalConsent: true,
  });
  assert.deepEqual(result, authPayload);
});

test('register defaults the consent flags to false when omitted', async () => {
  const { client, calls } = fakeApi(() => authPayload);

  await createAccountApi(client).register({
    name: 'Sam Student',
    email: 'sam@example.test',
    password: 'Secret123',
  });

  assert.deepEqual(calls[0].options?.body, {
    name: 'Sam Student',
    email: 'sam@example.test',
    password: 'Secret123',
    marketingOptIn: false,
    parentalConsent: false,
  });
});

test('register rejects a malformed auth payload as invalid_response', async () => {
  const { client } = fakeApi(() => ({ user: { id: 'user_1' }, accessToken: 'token' }));

  await assert.rejects(
    createAccountApi(client).register({
      name: 'Sam Student',
      email: 'sam@example.test',
      password: 'Secret123',
    }),
    (error: unknown) => {
      assert.ok(error instanceof ApiError);
      assert.equal(error.code, 'invalid_response');
      return true;
    },
  );
});

test('requestPasswordReset posts only the email', async () => {
  const { client, calls } = fakeApi(() => null);

  await requestPasswordReset('sam@example.test', client);

  assert.equal(calls[0].path, '/auth/forgot-password');
  assert.equal(calls[0].options?.method, 'POST');
  assert.deepEqual(calls[0].options?.body, { email: 'sam@example.test' });
});

test('resetPassword posts the token and new password', async () => {
  const { client, calls } = fakeApi(() => null);

  await resetPassword('reset-token-1', 'NewSecret123', client);

  assert.equal(calls[0].path, '/auth/reset-password');
  assert.equal(calls[0].options?.method, 'POST');
  assert.deepEqual(calls[0].options?.body, { token: 'reset-token-1', password: 'NewSecret123' });
});

test('registerErrorKey maps duplicate accounts to the taken-email/username keys', () => {
  const conflict = new ApiError({ status: 409, code: 'http_error', message: 'Conflict' });
  assert.equal(registerErrorKey(conflict), 'errors.emailTaken');

  const emailMessage = new ApiError({
    status: 400,
    code: 'http_error',
    message: 'Email already exists',
  });
  assert.equal(registerErrorKey(emailMessage), 'errors.emailTaken');

  const usernameMessage = new ApiError({
    status: 400,
    code: 'http_error',
    message: 'Username already exists',
  });
  assert.equal(registerErrorKey(usernameMessage), 'errors.usernameTaken');
});

test('registerErrorKey distinguishes network failures from generic failures', () => {
  const network = new ApiError({ status: null, code: 'network_error', message: 'offline' });
  assert.equal(registerErrorKey(network), 'errors.network');

  const timeout = new ApiError({ status: null, code: 'timeout', message: 'slow' });
  assert.equal(registerErrorKey(timeout), 'errors.network');

  const server = new ApiError({ status: 500, code: 'server_error', message: 'boom' });
  assert.equal(registerErrorKey(server), 'errors.generic');

  assert.equal(registerErrorKey(new Error('unexpected')), 'errors.generic');
});

test('accountErrorKey maps network failures and defaults to generic', () => {
  assert.equal(
    accountErrorKey(new ApiError({ status: null, code: 'network_error', message: 'offline' })),
    'errors.network',
  );
  assert.equal(
    accountErrorKey(new ApiError({ status: 400, code: 'http_error', message: 'invalid token' })),
    'errors.generic',
  );
});
