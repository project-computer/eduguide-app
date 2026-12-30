/**
 * Small JSON client for the LMS API.
 *
 * `fetch` is injectable so the adapter can be unit tested without a network.
 * Every failure mode (HTTP, network, timeout, invalid JSON) is normalised into
 * a typed `ApiError`.
 */

export type FetchImpl = typeof fetch;

export type ApiErrorCode =
  | 'unauthorized'
  | 'forbidden'
  | 'not_found'
  | 'server_error'
  | 'http_error'
  | 'network_error'
  | 'timeout'
  | 'invalid_response';

export type ApiErrorInit = {
  status: number | null;
  code: ApiErrorCode;
  message: string;
};

export class ApiError extends Error {
  readonly status: number | null;
  readonly code: ApiErrorCode;

  constructor({ status, code, message }: ApiErrorInit) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

export type RequestOptions = {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  token?: string;
  body?: unknown;
  headers?: Record<string, string>;
};

export type ApiClient = {
  request: (path: string, options?: RequestOptions) => Promise<unknown>;
};

export type ApiClientOptions = {
  baseUrl: string;
  fetchImpl?: FetchImpl;
  timeoutMs?: number;
};

const DEFAULT_TIMEOUT_MS = 15_000;

const statusToCode = (status: number): ApiErrorCode => {
  if (status === 401) return 'unauthorized';
  if (status === 403) return 'forbidden';
  if (status === 404) return 'not_found';
  if (status >= 500) return 'server_error';
  return 'http_error';
};

const tryParseJson = (text: string): unknown => {
  if (text.length === 0) return null;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return undefined;
  }
};

const errorMessageFromBody = (body: unknown): string | null => {
  if (typeof body !== 'object' || body === null) return null;
  const record = body as Record<string, unknown>;
  const nested = record.error;
  if (typeof nested === 'object' && nested !== null) {
    const message = (nested as Record<string, unknown>).message;
    if (typeof message === 'string' && message.length > 0) return message;
  }
  const message = record.message;
  return typeof message === 'string' && message.length > 0 ? message : null;
};

export const isApiError = (error: unknown): error is ApiError => error instanceof ApiError;

export const isUnauthorizedError = (error: unknown): boolean =>
  isApiError(error) && (error.status === 401 || error.code === 'unauthorized');

export const describeError = (error: unknown): string => {
  if (error instanceof ApiError) return error.message;
  if (error instanceof Error) return error.message;
  return 'Something went wrong.';
};

export const createApiClient = ({
  baseUrl,
  fetchImpl = fetch,
  timeoutMs = DEFAULT_TIMEOUT_MS,
}: ApiClientOptions): ApiClient => {
  const normalizedBaseUrl = baseUrl.replace(/\/+$/, '');

  const request = async (path: string, options: RequestOptions = {}): Promise<unknown> => {
    if (normalizedBaseUrl.length === 0) {
      throw new ApiError({
        status: null,
        code: 'network_error',
        message: 'The LMS API URL is not configured.',
      });
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);
    const timeoutPromise = new Promise<never>((_, reject) => {
      controller.signal.addEventListener(
        'abort',
        () => {
          reject(
            new ApiError({
              status: null,
              code: 'timeout',
              message: `The LMS did not respond within ${timeoutMs} ms.`,
            }),
          );
        },
        { once: true },
      );
    });

    const headers: Record<string, string> = { Accept: 'application/json', ...options.headers };
    if (options.token) headers.Authorization = `Bearer ${options.token}`;
    if (options.body !== undefined) headers['Content-Type'] = 'application/json';

    try {
      const response = await Promise.race([
        fetchImpl(`${normalizedBaseUrl}${path}`, {
          method: options.method ?? 'GET',
          headers,
          body: options.body === undefined ? undefined : JSON.stringify(options.body),
          signal: controller.signal,
        }),
        timeoutPromise,
      ]);

      const text = await response.text();

      if (!response.ok) {
        const body = tryParseJson(text);
        throw new ApiError({
          status: response.status,
          code: statusToCode(response.status),
          message:
            errorMessageFromBody(body) ??
            `The LMS request failed with status ${response.status}.`,
        });
      }

      const body = tryParseJson(text);
      if (body === undefined) {
        throw new ApiError({
          status: response.status,
          code: 'invalid_response',
          message: 'The LMS response was not valid JSON.',
        });
      }
      return body;
    } catch (error) {
      if (isApiError(error)) throw error;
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
