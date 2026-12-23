/**
 * Redaction for analytics payloads.
 *
 * Analytics events are a flat bag of allowlisted primitives. This module is
 * the last line of defence before an event leaves the app:
 *
 * - keys that could carry note contents, file names, tokens, credentials or
 *   contact details are dropped (never hashed, never truncated and kept);
 * - containers (objects/arrays) are dropped entirely - an event never carries
 *   free-form structure, so a nested note body or token cannot survive;
 * - strings are scrubbed of URLs, bearer tokens, JWTs, emails, `key=value`
 *   secrets, long opaque tokens, file paths and file names;
 * - long free strings are dropped rather than sent.
 *
 * Everything left is validated against the event schema afterwards, so
 * unknown fields are discarded too.
 */

import {
  allowedPropertyKeys,
  isAnalyticsEventName,
  MAX_ERROR_TYPE_LENGTH,
  type AnalyticsEventName,
} from './event-schema';

export const REDACTED = '[redacted]';
export const DEFAULT_MAX_STRING_LENGTH = 120;

/**
 * Substring match on purpose: `noteBody`, `fileName`, `accessToken` and
 * `authorization` must all be caught, not only exact names.
 */
const FORBIDDEN_KEY_PATTERN =
  /(note|text|body|content|file|path|token|password|passwd|secret|email|auth|cookie|session|credential|key|answer|drawing|image|title|url|uri|name|prompt|question)/i;

const VALUE_PATTERNS: readonly (readonly [RegExp, string])[] = [
  [/https?:\/\/[^\s"'<>]+/gi, '[redacted-url]'],
  [/\bbearer\s+[a-z0-9._~+/=-]+/gi, `Bearer ${REDACTED}`],
  [/\beyJ[a-zA-Z0-9_-]+\.[a-zA-Z0-9_-]+\.[a-zA-Z0-9_-]+\b/g, `[redacted-token]`],
  [/\b[\w.+-]+@[\w-]+(?:\.[\w-]+)+\b/g, '[redacted-email]'],
  [
    /((?:access[_-]?token|refresh[_-]?token|token|password|passwd|secret|authorization|api[_-]?key|session)\s*[:=]\s*)[^\s,;]+/gi,
    `$1${REDACTED}`,
  ],
  [/\b[A-Za-z0-9+/_-]{32,}={0,2}\b/g, '[redacted-token]'],
  [/(?:[A-Za-z]:)?(?:[\\/][\w .-]+){2,}[\\/]?/g, '[redacted-path]'],
  [/\b[\w-]+\.(?:pdf|png|jpe?g|gif|webp|txt|md|json|csv|docx?|xlsx?)\b/gi, '[redacted-file]'],
];

export const isForbiddenKey = (key: string): boolean => FORBIDDEN_KEY_PATTERN.test(key);

/**
 * Scrub a free string. Returns an empty string when the value is still too
 * long after scrubbing - callers drop empty results instead of sending them.
 */
export const redactString = (
  value: string,
  maxLength: number = DEFAULT_MAX_STRING_LENGTH,
): string => {
  let redacted = value;
  for (const [pattern, replacement] of VALUE_PATTERNS) {
    redacted = redacted.replace(pattern, replacement);
  }
  redacted = redacted.replace(/\s+/g, ' ').trim();
  return redacted.length > maxLength ? '' : redacted;
};

export type RedactedPrimitive = string | number | boolean;
export type RedactedProperties = Record<string, RedactedPrimitive>;

export type RedactionResult = {
  properties: RedactedProperties;
  /** Paths that were removed, for tests and local debugging only. */
  dropped: readonly string[];
};

export type RedactionOptions = {
  /** When set, only these keys may survive (the event schema allowlist). */
  allowedKeys?: readonly string[];
  maxStringLength?: number;
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const collectDropped = (value: unknown, path: string, dropped: string[]): void => {
  if (!isRecord(value)) {
    dropped.push(path);
    return;
  }
  for (const [key, child] of Object.entries(value)) {
    const childPath = `${path}.${key}`;
    if (isForbiddenKey(key)) {
      dropped.push(childPath);
      if (isRecord(child) || Array.isArray(child)) {
        collectDropped(child, childPath, dropped);
      }
      continue;
    }
    collectDropped(child, childPath, dropped);
  }
};

/**
 * Reduce an arbitrary properties object to flat, safe primitives.
 *
 * Nested objects and arrays are always dropped: the event schema has no place
 * for them, and dropping the container guarantees nested content cannot leak.
 */
export const redactProperties = (
  input: unknown,
  options: RedactionOptions = {},
): RedactionResult => {
  const allowed = options.allowedKeys === undefined ? null : new Set(options.allowedKeys);
  const maxLength = options.maxStringLength ?? DEFAULT_MAX_STRING_LENGTH;
  const properties: RedactedProperties = {};
  const dropped: string[] = [];

  if (!isRecord(input)) {
    return { properties, dropped };
  }

  for (const [key, value] of Object.entries(input)) {
    if (isForbiddenKey(key)) {
      // The container is always dropped, but its children are still walked so
      // the diagnostics name every nested value that was removed with it.
      dropped.push(key);
      if (isRecord(value) || Array.isArray(value)) {
        collectDropped(value, key, dropped);
      }
      continue;
    }
    if (allowed !== null && !allowed.has(key)) {
      dropped.push(key);
      continue;
    }
    if (isRecord(value) || Array.isArray(value)) {
      collectDropped(value, key, dropped);
      continue;
    }
    if (typeof value === 'string') {
      const redacted = redactString(value, maxLength);
      if (redacted.length === 0) {
        dropped.push(key);
        continue;
      }
      properties[key] = redacted;
      continue;
    }
    if (typeof value === 'number' && Number.isFinite(value)) {
      properties[key] = value;
      continue;
    }
    if (typeof value === 'boolean') {
      properties[key] = value;
      continue;
    }
    dropped.push(key);
  }

  return { properties, dropped: [...new Set(dropped)].sort() };
};

export type RedactedError = {
  errorType: string;
  /** Null when the message was empty or had to be dropped. */
  message: string | null;
};

/**
 * Convert an error into bounded, stack-free fields. The stack is never read:
 * it is the most likely place for file paths and captured local state.
 */
export const redactError = (error: unknown): RedactedError => {
  const rawType = error instanceof Error ? error.name : 'NonError';
  const errorType = redactString(rawType, MAX_ERROR_TYPE_LENGTH) || 'Error';
  const rawMessage = error instanceof Error ? error.message : '';
  const message = rawMessage.length === 0 ? null : redactString(rawMessage) || null;
  return { errorType, message };
};

/**
 * Redact a candidate event: keep only the five known fields, enforce the
 * per-event property allowlist and return null for unknown event names.
 */
export const redactEvent = (input: unknown): unknown => {
  if (!isRecord(input)) return null;
  const { name } = input;
  if (typeof name !== 'string' || !isAnalyticsEventName(name)) return null;
  const eventName: AnalyticsEventName = name;
  const { properties } = redactProperties(input.properties, {
    allowedKeys: allowedPropertyKeys(eventName),
  });
  return {
    name: eventName,
    occurredAt: input.occurredAt,
    appVersion: input.appVersion,
    platform: input.platform,
    properties,
  };
};
