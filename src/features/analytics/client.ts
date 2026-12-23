/**
 * Provider-agnostic analytics transport.
 *
 * The client owns the privacy boundary: every event is redacted and validated
 * against the catalogue before a transport sees it, so a vendor adapter can
 * never receive note contents, file names or tokens through this path.
 * Failures inside analytics are swallowed - telemetry must never break the app.
 */

import {
  parseAnalyticsEvent,
  type AnalyticsEvent,
  type AnalyticsEventDraft,
  type AnalyticsPlatform,
} from './event-schema';
import { redactError, redactEvent } from './redaction';

/**
 * Adapter seam for a vendor (Sentry, PostHog, GlitchTip, ...).
 *
 * `send` receives fully redacted, schema-validated events. `captureException`
 * is optional and receives the raw error so a crash SDK can symbolicate stacks
 * locally - the adapter MUST apply the same redaction (see `redactError` and
 * `redactEvent` in ./redaction.ts) before uploading anything. Do not forward
 * `error.message`, `error.stack` or attached context verbatim.
 */
export type AnalyticsTransport = {
  send: (event: AnalyticsEvent) => void | Promise<void>;
  captureException?: (error: unknown, event: AnalyticsEvent | null) => void | Promise<void>;
};

export type AnalyticsClientOptions = {
  transport?: AnalyticsTransport;
  /** Seeds the initial state; `setEnabled` overrides it afterwards. */
  isEnabled?: () => boolean;
  now?: () => Date;
  appVersion?: string;
  platform?: AnalyticsPlatform;
};

export type ErrorContext = {
  /** False for unhandled/global errors, true when the app already showed a message. */
  handled?: boolean;
};

export type AnalyticsClient = {
  track: (draft: AnalyticsEventDraft) => void;
  captureError: (error: unknown, context?: ErrorContext) => void;
  setEnabled: (enabled: boolean) => void;
  isEnabled: () => boolean;
};

export const createNoopTransport = (): AnalyticsTransport => ({
  send: () => undefined,
});

export type ConsoleLike = {
  log: (message: string) => void;
};

/** Development-only transport: prints the redacted event, nothing more. */
export const createConsoleTransport = (logger: ConsoleLike = console): AnalyticsTransport => ({
  send: (event) => {
    logger.log(
      `[analytics] ${event.name} ${JSON.stringify({
        occurredAt: event.occurredAt,
        properties: event.properties,
      })}`,
    );
  },
});

const toIsoTimestamp = (now: () => Date): string | null => {
  try {
    const value = now();
    return Number.isNaN(value.getTime()) ? null : value.toISOString();
  } catch {
    return null;
  }
};

const sendSafely = (transport: AnalyticsTransport, event: AnalyticsEvent): void => {
  try {
    void Promise.resolve(transport.send(event)).catch(() => undefined);
  } catch {
    // A broken transport must not affect the app.
  }
};

const reportSafely = (
  transport: AnalyticsTransport,
  error: unknown,
  event: AnalyticsEvent | null,
): void => {
  if (transport.captureException === undefined) return;
  try {
    void Promise.resolve(transport.captureException(error, event)).catch(() => undefined);
  } catch {
    // A broken crash reporter must not affect the app.
  }
};

export const createAnalytics = (options: AnalyticsClientOptions = {}): AnalyticsClient => {
  const transport = options.transport ?? createNoopTransport();
  const now = options.now ?? (() => new Date());
  const appVersion = options.appVersion ?? 'unknown';
  const platform = options.platform ?? 'unknown';

  let enabled = options.isEnabled?.() ?? true;

  const buildEvent = (draft: AnalyticsEventDraft): AnalyticsEvent | null => {
    const occurredAt = toIsoTimestamp(now);
    if (occurredAt === null) return null;
    const candidate = redactEvent({
      name: draft.name,
      occurredAt,
      appVersion,
      platform,
      properties: draft.properties,
    });
    return parseAnalyticsEvent(candidate);
  };

  const track = (draft: AnalyticsEventDraft): void => {
    if (!enabled) return;
    const event = buildEvent(draft);
    if (event !== null) sendSafely(transport, event);
  };

  const captureError = (error: unknown, context: ErrorContext = {}): void => {
    if (!enabled) return;
    const { errorType, message } = redactError(error);
    const event = buildEvent({
      name: 'error_reported',
      properties: {
        errorType,
        handled: context.handled ?? true,
        ...(message === null ? {} : { message }),
      },
    });
    if (event !== null) sendSafely(transport, event);
    reportSafely(transport, error, event);
  };

  const setEnabled = (next: boolean): void => {
    enabled = next;
  };

  return { track, captureError, setEnabled, isEnabled: () => enabled };
};
