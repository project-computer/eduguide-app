import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  captureServerClock,
  createAttemptTimer,
  describeRemaining,
  elapsedFraction,
  formatRemaining,
  isExpired,
  remainingMs,
  serverNowMs,
  withServerTime,
} from './timer';

const SERVER_START = '2026-01-01T12:00:00.000Z';
const SERVER_EXPIRES = '2026-01-01T13:00:00.000Z';
const START_MS = Date.parse(SERVER_START);

const createTimer = (deviceNow: number, serverTime = SERVER_START) =>
  createAttemptTimer({
    startedAt: SERVER_START,
    expiresAt: SERVER_EXPIRES,
    serverTime,
    deviceNow,
  });

describe('server clock', () => {
  it('derives server time from the captured pair, not the raw device clock', () => {
    const clock = captureServerClock(SERVER_START, 5_000);
    assert.equal(serverNowMs(clock, 5_000), START_MS);
    assert.equal(serverNowMs(clock, 8_000), START_MS + 3_000);
  });

  it('rejects an unreadable server timestamp instead of trusting the device', () => {
    assert.throws(() => captureServerClock('not-a-date', 0), /server timestamp/);
  });

  it('clamps backwards device time so a clock jump cannot hand out extra time', () => {
    const clock = captureServerClock(SERVER_START, 1_000_000);
    // The device clock jumps back a full hour.
    assert.equal(serverNowMs(clock, 0), START_MS);
    assert.equal(serverNowMs(clock, -3_600_000), START_MS);
  });
});

describe('attempt timer', () => {
  it('counts down from the server window', () => {
    const timer = createTimer(START_MS);
    assert.equal(remainingMs(timer, START_MS), 60 * 60 * 1000);
    assert.equal(remainingMs(timer, START_MS + 15 * 60 * 1000), 45 * 60 * 1000);
  });

  it('is unaffected by device clock skew', () => {
    const tenMinutes = 10 * 60 * 1000;
    const ahead = createTimer(START_MS + tenMinutes);
    const behind = createTimer(START_MS - tenMinutes);

    // Half an hour of real time passes from each capture point.
    const halfHour = 30 * 60 * 1000;
    assert.equal(
      remainingMs(ahead, START_MS + tenMinutes + halfHour),
      remainingMs(behind, START_MS - tenMinutes + halfHour),
    );
    assert.equal(remainingMs(ahead, START_MS + tenMinutes + halfHour), 30 * 60 * 1000);
  });

  it('expires exactly at the server expiry and never goes negative', () => {
    const timer = createTimer(START_MS);
    assert.equal(isExpired(timer, START_MS + 60 * 60 * 1000 - 1), false);
    assert.equal(remainingMs(timer, START_MS + 60 * 60 * 1000 - 1), 1);
    assert.equal(isExpired(timer, START_MS + 60 * 60 * 1000), true);
    assert.equal(remainingMs(timer, START_MS + 60 * 60 * 1000), 0);
    assert.equal(remainingMs(timer, START_MS + 2 * 60 * 60 * 1000), 0);
  });

  it('corrects drift when a fresh server response re-captures the clock', () => {
    const timer = createTimer(START_MS);
    const jumpedDeviceNow = START_MS - 60 * 60 * 1000; // device clock jumps back an hour
    assert.equal(remainingMs(timer, jumpedDeviceNow), 60 * 60 * 1000);

    // The LMS says ten minutes have passed, and the device now reads the jumped time.
    const refreshed = withServerTime(
      timer,
      new Date(START_MS + 10 * 60 * 1000).toISOString(),
      jumpedDeviceNow,
    );
    assert.equal(remainingMs(refreshed, jumpedDeviceNow + 5 * 60 * 1000), 45 * 60 * 1000);
  });

  it('computes a clamped progress fraction from started_at and expires_at', () => {
    const timer = createTimer(START_MS);
    assert.equal(elapsedFraction(timer, START_MS - 1_000), 0);
    assert.equal(elapsedFraction(timer, START_MS + 15 * 60 * 1000), 0.25);
    assert.equal(elapsedFraction(timer, START_MS + 90 * 60 * 1000), 1);
  });
});

describe('remaining time formatting', () => {
  it('rounds up so the display only reaches 00:00 at real expiry', () => {
    assert.equal(formatRemaining(0), '00:00');
    assert.equal(formatRemaining(-5_000), '00:00');
    assert.equal(formatRemaining(1), '00:01');
    assert.equal(formatRemaining(999), '00:01');
    assert.equal(formatRemaining(1_000), '00:01');
    assert.equal(formatRemaining(1_001), '00:02');
    assert.equal(formatRemaining(1_500), '00:02');
  });

  it('formats minutes and hours', () => {
    assert.equal(formatRemaining(60_000), '01:00');
    assert.equal(formatRemaining(59 * 60 * 1000 + 59_000), '59:59');
    assert.equal(formatRemaining(60 * 60 * 1000), '1:00:00');
    assert.equal(formatRemaining(3_661_000), '1:01:01');
  });

  it('describes the remaining time and expiry together', () => {
    const timer = createTimer(START_MS);
    const live = describeRemaining(timer, START_MS + 30 * 60 * 1000);
    assert.equal(live.label, '30:00');
    assert.equal(live.expired, false);
    assert.equal(live.fraction, 0.5);

    const over = describeRemaining(timer, START_MS + 61 * 60 * 1000);
    assert.equal(over.label, '00:00');
    assert.equal(over.expired, true);
  });
});
