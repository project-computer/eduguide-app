import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  buildTimerReturn,
  computeTimerSnapshot,
  formatClock,
  isAttemptExpired,
  overdueMs,
} from '@/features/exam/timer';

const START = '2026-03-01T10:00:00.000Z';
const at = (secondsAfterStart: number): number => Date.parse(START) + secondsAfterStart * 1000;

test('counts down from startedAt with the server clock offset applied', () => {
  const input = { timeLimitMinutes: 10, startedAt: START, clockOffsetMs: 5000 };
  // Device clock is 5s behind the server, so serverNow = at(65s).
  const snapshot = computeTimerSnapshot(input, at(60));
  assert.equal(snapshot.elapsedSeconds, 65);
  assert.equal(snapshot.remainingSeconds, 535);
  assert.equal(snapshot.isTimeUp, false);
});

test('rounds remaining time up so the clock shows 00:00 only when really over', () => {
  const input = { timeLimitMinutes: 1, startedAt: START, clockOffsetMs: 0 };
  assert.equal(computeTimerSnapshot(input, at(59.2)).remainingSeconds, 1);
  assert.equal(computeTimerSnapshot(input, at(59.2)).isTimeUp, false);
  assert.equal(computeTimerSnapshot(input, at(60)).remainingSeconds, 0);
  assert.equal(computeTimerSnapshot(input, at(60)).isTimeUp, true);
  assert.equal(computeTimerSnapshot(input, at(120)).isTimeUp, true);
  assert.equal(computeTimerSnapshot(input, at(120)).remainingSeconds, 0);
});

test('elapsed time is capped at the limit for timed exams but keeps counting when untimed', () => {
  const timed = computeTimerSnapshot({ timeLimitMinutes: 1, startedAt: START }, at(500));
  assert.equal(timed.elapsedSeconds, 60);
  assert.equal(timed.isTimeUp, true);

  const untimed = computeTimerSnapshot({ timeLimitMinutes: null, startedAt: START }, at(500));
  assert.equal(untimed.elapsedSeconds, 500);
  assert.equal(untimed.remainingSeconds, 0);
  assert.equal(untimed.isTimeUp, false);
});

test('a missing or unreadable start time means the full limit and no expiry', () => {
  const snapshot = computeTimerSnapshot({ timeLimitMinutes: 30, startedAt: null }, at(9999));
  assert.deepEqual(snapshot, { remainingSeconds: 1800, elapsedSeconds: 0, isTimeUp: false });
  const bad = computeTimerSnapshot({ timeLimitMinutes: 30, startedAt: 'not-a-date' }, at(9999));
  assert.deepEqual(bad, { remainingSeconds: 1800, elapsedSeconds: 0, isTimeUp: false });
});

test('formatClock renders mm:ss and h:mm:ss', () => {
  assert.equal(formatClock(0), '00:00');
  assert.equal(formatClock(59), '00:59');
  assert.equal(formatClock(60), '01:00');
  assert.equal(formatClock(3599), '59:59');
  assert.equal(formatClock(3600), '1:00:00');
  assert.equal(formatClock(3661), '1:01:01');
  assert.equal(formatClock(-5), '00:00');
  assert.equal(formatClock(59.9), '00:59');
});

test('buildTimerReturn reports whether a limit exists and whether the clock runs', () => {
  const running = buildTimerReturn(
    { remainingSeconds: 65, elapsedSeconds: 55, isTimeUp: false },
    true,
    START,
  );
  assert.equal(running.hasTimeLimit, true);
  assert.equal(running.isRunning, true);
  assert.equal(running.formattedRemaining, '01:05');
  assert.equal(running.formattedElapsed, '00:55');

  const ended = buildTimerReturn({ remainingSeconds: 0, elapsedSeconds: 60, isTimeUp: true }, true, START);
  assert.equal(ended.isRunning, false);

  const untimed = buildTimerReturn(
    { remainingSeconds: 0, elapsedSeconds: 42, isTimeUp: false },
    false,
    null,
  );
  assert.equal(untimed.hasTimeLimit, false);
  assert.equal(untimed.isRunning, false);
});

test('overdueMs and isAttemptExpired use the corrected clock and the server flag', () => {
  const data = { timeLimit: 10, startedAt: START, clockOffsetMs: 0 };
  assert.equal(overdueMs(data, at(599)), -1000);
  assert.equal(overdueMs(data, at(600)), 0);
  assert.equal(overdueMs({ ...data, clockOffsetMs: 5000 }, at(595)), 0);
  assert.equal(overdueMs(data, at(605)), 5000);
  assert.equal(isAttemptExpired(data, at(599)), false);
  assert.equal(isAttemptExpired(data, at(601)), true);
  // Untimed attempts never expire by clock, only when the server says so.
  assert.equal(isAttemptExpired({ ...data, timeLimit: null }, at(999_999)), false);
  assert.equal(isAttemptExpired({ ...data, timeLimit: null, expired: true }, at(1)), true);
  assert.equal(isAttemptExpired({ ...data, expired: true }, at(1)), true);
});
