import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { Session } from '../learning/api/types';
import { isSessionExpired, parseStoredSession } from './session';

const session: Session = {
  token: 'synthetic-token',
  user: { id: 'user_synthetic_1', name: 'Sam Student', email: 'sam.student@example.test' },
  expiresAt: '2026-01-01T00:00:00.000Z',
};

test('isSessionExpired is false before the expiry timestamp', () => {
  assert.equal(isSessionExpired(session, Date.parse('2025-12-31T23:59:59.000Z')), false);
});

test('isSessionExpired is true at and after the expiry timestamp', () => {
  assert.equal(isSessionExpired(session, Date.parse('2026-01-01T00:00:00.000Z')), true);
  assert.equal(isSessionExpired(session, Date.parse('2026-01-02T00:00:00.000Z')), true);
});

test('isSessionExpired treats an unreadable timestamp as expired', () => {
  assert.equal(isSessionExpired({ ...session, expiresAt: 'not-a-date' }), true);
});

test('parseStoredSession returns a valid stored session', () => {
  assert.deepEqual(parseStoredSession(JSON.stringify(session)), session);
});

test('parseStoredSession returns null for invalid JSON', () => {
  assert.equal(parseStoredSession('{not json'), null);
});

test('parseStoredSession returns null for an unexpected shape', () => {
  assert.equal(parseStoredSession(JSON.stringify({ token: 'only-a-token' })), null);
});

test('parseStoredSession returns null when nothing is stored', () => {
  assert.equal(parseStoredSession(null), null);
  assert.equal(parseStoredSession(''), null);
});
