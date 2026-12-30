/**
 * Small GraphQL client for the EduGuide LMS.
 *
 * The web client talks to the same backend through Apollo Client. The mobile
 * app only needs plain request/response queries and mutations, so this module
 * keeps the transport thin: injectable fetch, normalised ApiError and no
 * caching layer. Every failure mode (HTTP, GraphQL errors, network, timeout,
 * invalid JSON) is mapped onto the shared `ApiError` type.
 */

import { ApiError, type ApiErrorCode, type FetchImpl } from '@/features/learning/api/client';

export type GraphQLVariables = Record<string, unknown>;

export type GraphQLClient = {
  request: <T>(
    query: string,
    variables?: GraphQLVariables,
    token?: string,
  ) => Promise<T>;
};

export type GraphQLClientOptions = {
  url: string;
  fetchImpl?: FetchImpl;
  timeoutMs?: number;
};

const DEFAULT_TIMEOUT_MS = 15_000;

type GraphQLErrorPayload = {
  message?: unknown;
  extensions?: { code?: unknown };
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

const graphQLErrors = (payload: unknown): GraphQLErrorPayload[] => {
  if (!isRecord(payload) || !Array.isArray(payload.errors)) return [];
  return payload.errors.filter(isRecord) as GraphQLErrorPayload[];
};

const firstErrorMessage = (errors: GraphQLErrorPayload[], fallback: string): string => {
  const first = errors[0];
  return typeof first?.message === 'string' && first.message.length > 0
    ? first.message
    : fallback;
};

const codeFromStatus = (status: number): ApiErrorCode => {
  if (status === 401) return 'unauthorized';
  if (status === 403) return 'forbidden';
  if (status === 404) return 'not_found';
  if (status >= 500) return 'server_error';
  return 'http_error';
};

const codeFromGraphQLError = (
  errors: GraphQLErrorPayload[],
): ApiErrorCode | null => {
  const raw = errors[0]?.extensions?.code;
  if (typeof raw !== 'string') return null;
  switch (raw.toUpperCase()) {
    case 'UNAUTHENTICATED':
    case 'UNAUTHORIZED':
      return 'unauthorized';
    case 'FORBIDDEN':
      return 'forbidden';
    case 'NOT_FOUND':
      return 'not_found';
    case 'INTERNAL_ERROR':
    case 'INTERNAL':
      return 'server_error';
    default:
      return 'http_error';
  }
};

const tryParseJson = (text: string): unknown => {
  if (text.length === 0) return null;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return undefined;
  }
};

export const createGraphQLClient = ({
  url,
  fetchImpl = fetch,
  timeoutMs = DEFAULT_TIMEOUT_MS,
}: GraphQLClientOptions): GraphQLClient => {
  const request = async <T,>(
    query: string,
    variables: GraphQLVariables = {},
    token?: string,
  ): Promise<T> => {
    if (url.length === 0) {
      throw new ApiError({
        status: null,
        code: 'network_error',
        message: 'The LMS GraphQL endpoint is not configured.',
      });
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);
    const headers: Record<string, string> = {
      Accept: 'application/json',
      'Content-Type': 'application/json',
    };
    if (token !== undefined) headers.Authorization = `Bearer ${token}`;

    try {
      const response = await fetchImpl(url, {
        method: 'POST',
        headers,
        body: JSON.stringify({ query, variables }),
        signal: controller.signal,
      });
      const text = await response.text();
      const payload = tryParseJson(text);

      if (payload === undefined) {
        throw new ApiError({
          status: response.status,
          code: 'invalid_response',
          message: 'The LMS response was not valid JSON.',
        });
      }

      const errors = graphQLErrors(payload);
      if (errors.length > 0) {
        throw new ApiError({
          status: response.status,
          code:
            codeFromGraphQLError(errors) ??
            (response.ok ? 'http_error' : codeFromStatus(response.status)),
          message: firstErrorMessage(
            errors,
            `The LMS GraphQL request failed with status ${response.status}.`,
          ),
        });
      }

      if (!response.ok) {
        throw new ApiError({
          status: response.status,
          code: codeFromStatus(response.status),
          message: `The LMS GraphQL request failed with status ${response.status}.`,
        });
      }

      if (!isRecord(payload) || !('data' in payload) || payload.data === null) {
        throw new ApiError({
          status: response.status,
          code: 'invalid_response',
          message: 'The LMS GraphQL response did not include data.',
        });
      }

      return payload.data as T;
    } catch (error) {
      if (error instanceof ApiError) throw error;
      if (controller.signal.aborted) {
        throw new ApiError({
          status: null,
          code: 'timeout',
          message: `The LMS did not respond within ${timeoutMs} ms.`,
        });
      }
      throw new ApiError({
        status: null,
        code: 'network_error',
        message: 'Could not reach the LMS. Check your connection and try again.',
      });
    } finally {
      clearTimeout(timeout);
    }
  };

  return { request };
};
