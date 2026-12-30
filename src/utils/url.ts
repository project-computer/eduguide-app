/**
 * URL safety helpers for runtime configuration and server-provided links.
 *
 * Only HTTPS URLs are accepted in production. Plain HTTP is tolerated for
 * loopback/emulator hosts so local development against a fixture LMS keeps
 * working without weakening transport security for real endpoints.
 */

const LOCAL_HTTP_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]', '::1', '10.0.2.2']);

const parse = (raw: string | null | undefined): URL | null => {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (trimmed.length === 0) return null;
  try {
    return new URL(trimmed);
  } catch {
    return null;
  }
};

/** Returns the trimmed URL when it is HTTPS or a local dev HTTP URL, else null. */
export const sanitizeServiceUrl = (raw: string | null | undefined): string | null => {
  const url = parse(raw);
  if (url === null) return null;
  if (url.protocol === 'https:') return raw!.trim();
  if (url.protocol === 'http:' && LOCAL_HTTP_HOSTS.has(url.hostname.toLowerCase())) {
    return raw!.trim();
  }
  return null;
};

/** Returns a safe URL suitable for opening externally, else null. */
export const toSafeExternalUrl = (raw: string | null | undefined): string | null =>
  sanitizeServiceUrl(raw);
