/**
 * Server-authoritative attempt timer.
 *
 * The device clock is never trusted on its own. When an LMS response arrives
 * we remember the pair (server time, device time); the server clock is then
 * that pair plus the *positive* elapsed device time. A device clock that jumps
 * backwards can therefore never extend an attempt, and every fresh server
 * response re-captures the pair and corrects any drift.
 *
 * Everything here is pure: callers pass the current device time in.
 */

export type ServerClock = {
  /** Server timestamp of the last response, epoch milliseconds. */
  serverTimeMs: number;
  /** Device timestamp at the moment that response was received. */
  deviceTimeMs: number;
};

export type AttemptTimer = {
  startedAtMs: number;
  expiresAtMs: number;
  clock: ServerClock;
};

const parseTimestamp = (value: string, label: string): number => {
  const parsed = Date.parse(value);
  if (Number.isNaN(parsed)) {
    throw new Error(`The ${label} timestamp is not readable: ${value}`);
  }
  return parsed;
};

export const captureServerClock = (serverTime: string, deviceNow: number): ServerClock => ({
  serverTimeMs: parseTimestamp(serverTime, 'server'),
  deviceTimeMs: deviceNow,
});

/**
 * Server time at `deviceNow`. Elapsed device time is clamped at zero so a
 * backwards clock jump cannot hand the student extra time.
 */
export const serverNowMs = (clock: ServerClock, deviceNow: number): number =>
  clock.serverTimeMs + Math.max(0, deviceNow - clock.deviceTimeMs);

export type CreateAttemptTimerInput = {
  startedAt: string;
  expiresAt: string;
  serverTime: string;
  deviceNow: number;
};

export const createAttemptTimer = ({
  startedAt,
  expiresAt,
  serverTime,
  deviceNow,
}: CreateAttemptTimerInput): AttemptTimer => ({
  startedAtMs: parseTimestamp(startedAt, 'attempt start'),
  expiresAtMs: parseTimestamp(expiresAt, 'attempt expiry'),
  clock: captureServerClock(serverTime, deviceNow),
});

/** Re-captures the clock from a newer server response without losing the window. */
export const withServerTime = (
  timer: AttemptTimer,
  serverTime: string,
  deviceNow: number,
): AttemptTimer => ({ ...timer, clock: captureServerClock(serverTime, deviceNow) });

export const remainingMs = (timer: AttemptTimer, deviceNow: number): number =>
  Math.max(0, timer.expiresAtMs - serverNowMs(timer.clock, deviceNow));

export const isExpired = (timer: AttemptTimer, deviceNow: number): boolean =>
  remainingMs(timer, deviceNow) <= 0;

/** Clamped 0..1 progress through the server window, for a progress bar. */
export const elapsedFraction = (timer: AttemptTimer, deviceNow: number): number => {
  const duration = timer.expiresAtMs - timer.startedAtMs;
  if (duration <= 0) return 1;
  const elapsed = serverNowMs(timer.clock, deviceNow) - timer.startedAtMs;
  return Math.min(1, Math.max(0, elapsed / duration));
};

/**
 * Rounds up so the display only reaches 00:00 when the attempt has really
 * expired; 1.5 s left shows 00:02, not 00:01.
 */
export const formatRemaining = (ms: number): string => {
  const totalSeconds = Math.max(0, Math.ceil(ms / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const pad = (value: number): string => value.toString().padStart(2, '0');
  return hours > 0 ? `${hours}:${pad(minutes)}:${pad(seconds)}` : `${pad(minutes)}:${pad(seconds)}`;
};

export type RemainingDescription = {
  remainingMs: number;
  label: string;
  expired: boolean;
  fraction: number;
};

export const describeRemaining = (
  timer: AttemptTimer,
  deviceNow: number,
): RemainingDescription => {
  const remaining = remainingMs(timer, deviceNow);
  return {
    remainingMs: remaining,
    label: formatRemaining(remaining),
    expired: remaining <= 0,
    fraction: elapsedFraction(timer, deviceNow),
  };
};
