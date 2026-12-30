/**
 * REST helpers for registration and password recovery.
 *
 * Mirrors the web client's `features/identity/api/authService.ts` for the
 * public auth endpoints: register, forgot password and reset password. The
 * response of register uses the same payload shape as login, so it is
 * validated with the shared `signInPayloadSchema`.
 */

import { isApiError, type ApiClient } from '@/features/learning/api/client';
import { parsePayload } from '@/features/learning/api/payload';
import { signInPayloadSchema, type SignInPayload } from '@/features/learning/api/schemas';
import { requireLmsApiClient } from '@/features/lms/runtime';

/** Same shape as the login response (`{ user, accessToken, refreshToken, expiresAt }`). */
export type AuthResponse = SignInPayload;

export type RegisterInput = {
  name: string;
  email: string;
  password: string;
  marketingOptIn?: boolean;
  parentalConsent?: boolean;
};

export type AccountApi = {
  register: (input: RegisterInput) => Promise<AuthResponse>;
  requestPasswordReset: (email: string) => Promise<void>;
  resetPassword: (token: string, password: string) => Promise<void>;
};

const ENDPOINTS = {
  register: '/auth/register',
  forgotPassword: '/auth/forgot-password',
  resetPassword: '/auth/reset-password',
} as const;

export const createAccountApi = (client: ApiClient): AccountApi => {
  const register = async (input: RegisterInput): Promise<AuthResponse> => {
    const body = {
      name: input.name,
      email: input.email,
      password: input.password,
      marketingOptIn: input.marketingOptIn ?? false,
      parentalConsent: input.parentalConsent ?? false,
    };
    const payload = await client.request(ENDPOINTS.register, { method: 'POST', body });
    return parsePayload(signInPayloadSchema, payload);
  };

  const requestPasswordReset = async (email: string): Promise<void> => {
    await client.request(ENDPOINTS.forgotPassword, { method: 'POST', body: { email } });
  };

  const resetPassword = async (token: string, password: string): Promise<void> => {
    await client.request(ENDPOINTS.resetPassword, {
      method: 'POST',
      body: { token, password },
    });
  };

  return { register, requestPasswordReset, resetPassword };
};

const clientOrDefault = (client?: ApiClient): ApiClient => client ?? requireLmsApiClient();

/** POST `/auth/register`. The `client` parameter is injectable for tests. */
export const register = (input: RegisterInput, client?: ApiClient): Promise<AuthResponse> =>
  createAccountApi(clientOrDefault(client)).register(input);

/** POST `/auth/forgot-password`. The `client` parameter is injectable for tests. */
export const requestPasswordReset = (email: string, client?: ApiClient): Promise<void> =>
  createAccountApi(clientOrDefault(client)).requestPasswordReset(email);

/** POST `/auth/reset-password`. The `client` parameter is injectable for tests. */
export const resetPassword = (
  token: string,
  password: string,
  client?: ApiClient,
): Promise<void> => createAccountApi(clientOrDefault(client)).resetPassword(token, password);

export type AccountErrorKey = 'errors.emailTaken' | 'errors.usernameTaken' | 'errors.network' | 'errors.generic';

const ALREADY_TAKEN = /(exist|taken|already|in use|ซ้ำ|ถูกใช้)/;

/**
 * Maps a registration failure onto a `mobileAccount` error key. The LMS
 * reports a duplicate email (or username) with HTTP 409 or an "already
 * exists" message; both become the Thai "email already in use" copy.
 */
export const registerErrorKey = (error: unknown): AccountErrorKey => {
  if (!isApiError(error)) return 'errors.generic';
  const message = error.message.toLowerCase();
  if (message.includes('username') && ALREADY_TAKEN.test(message)) {
    return 'errors.usernameTaken';
  }
  if (error.status === 409 || (message.includes('email') && ALREADY_TAKEN.test(message))) {
    return 'errors.emailTaken';
  }
  if (error.code === 'network_error' || error.code === 'timeout') return 'errors.network';
  return 'errors.generic';
};

/** Maps password-recovery failures onto a `mobileAccount` error key. */
export const accountErrorKey = (error: unknown): AccountErrorKey => {
  if (isApiError(error) && (error.code === 'network_error' || error.code === 'timeout')) {
    return 'errors.network';
  }
  return 'errors.generic';
};
