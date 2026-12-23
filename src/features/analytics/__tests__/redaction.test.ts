import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  isForbiddenKey,
  redactError,
  redactEvent,
  redactProperties,
  redactString,
} from '../redaction';

test('forbidden keys are dropped, never hashed or truncated', () => {
  const forbiddenKeys = [
    'noteText',
    'noteBody',
    'noteContent',
    'fileName',
    'filePath',
    'token',
    'accessToken',
    'password',
    'secret',
    'email',
    'authorization',
    'apiKey',
    'questionText',
    'drawingData',
    'sessionId',
  ];
  for (const key of forbiddenKeys) {
    assert.equal(isForbiddenKey(key), true, `${key} should be forbidden`);
    const result = redactProperties({ [key]: 'sensitive-value' });
    assert.deepEqual(result.properties, {}, `${key} should not survive`);
    assert.deepEqual(result.dropped, [key]);
  }
});

test('safe allowlisted primitives survive unchanged', () => {
  const result = redactProperties({
    coldStart: true,
    operation: 'answer_save',
    reason: 'offline',
    screen: 'examination/attempt',
    errorType: 'TypeError',
    message: 'Network request failed',
    handled: false,
  });
  assert.deepEqual(result.properties, {
    coldStart: true,
    operation: 'answer_save',
    reason: 'offline',
    screen: 'examination/attempt',
    errorType: 'TypeError',
    message: 'Network request failed',
    handled: false,
  });
  assert.deepEqual(result.dropped, []);
});

test('the allowlist drops keys the event schema does not define', () => {
  const result = redactProperties(
    { reason: 'offline', screen: 'home', operation: 'submit' },
    { allowedKeys: ['reason'] },
  );
  assert.deepEqual(result.properties, { reason: 'offline' });
  assert.deepEqual(result.dropped, ['operation', 'screen']);
});

test('bearer tokens and key=value secrets are scrubbed from strings', () => {
  const bearer = redactString('Authorization: Bearer abc123.def456');
  assert.equal(bearer.includes('abc123'), false);

  const assigned = redactString('save failed token=super-secret-value');
  assert.equal(assigned.includes('super-secret-value'), false);
  assert.equal(assigned.includes('token='), true);
});

test('JWTs, emails, URLs, file names and paths are scrubbed', () => {
  const jwt = redactString('eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.signature');
  assert.equal(jwt.includes('eyJhbGciOiJIUzI1NiJ9'), false);

  const email = redactString('contact sam.student@example.test');
  assert.equal(email.includes('sam.student'), false);
  assert.equal(email.includes('[redacted-email]'), true);

  const url = redactString('GET https://lms.example.test/courses/1 failed');
  assert.equal(url.includes('lms.example.test'), false);

  const fileName = redactString('could not read homework.pdf');
  assert.equal(fileName.includes('homework.pdf'), false);

  const path = redactString('ENOENT /home/sam/notes/private.md');
  assert.equal(path.includes('/home/sam'), false);
});

test('long free strings are dropped instead of sent', () => {
  const longText = 'word '.repeat(40);
  assert.equal(redactString(longText), '');
});

test('nested objects are dropped and a nested token or note body never survives', () => {
  const result = redactProperties({
    reason: 'offline',
    context: {
      token: 'synthetic-token',
      noteBody: 'private note',
      nested: { authorization: 'Bearer synthetic' },
    },
  });
  assert.deepEqual(result.properties, { reason: 'offline' });
  assert.ok(result.dropped.includes('context'));
  assert.ok(result.dropped.includes('context.token'));
  assert.ok(result.dropped.includes('context.noteBody'));
  assert.ok(result.dropped.includes('context.nested.authorization'));
  assert.equal(JSON.stringify(result.properties).includes('private note'), false);
});

test('arrays and non-primitive values are dropped', () => {
  const result = redactProperties({
    tags: ['secret'],
    metadata: null,
    missing: undefined,
    notANumber: Number.NaN,
  });
  assert.deepEqual(result.properties, {});
  assert.deepEqual(result.dropped, ['metadata', 'missing', 'notANumber', 'tags']);
});

test('redactError returns bounded stack-free fields', () => {
  const error = new TypeError('request failed token=super-secret-value');
  error.stack = 'TypeError: boom\n    at /home/sam/private/notes.ts:1:1';
  const result = redactError(error);
  assert.equal(result.errorType, 'TypeError');
  assert.ok(result.message);
  assert.equal(result.message.includes('super-secret-value'), false);
  assert.equal(JSON.stringify(result).includes('/home/sam'), false);
  assert.deepEqual(Object.keys(result).sort(), ['errorType', 'message']);
});

test('redactError drops an overlong message and handles non-errors', () => {
  assert.equal(redactError(new Error('word '.repeat(40))).message, null);
  assert.deepEqual(redactError('oops'), { errorType: 'NonError', message: null });
  assert.deepEqual(redactError(undefined), { errorType: 'NonError', message: null });
});

test('redactEvent keeps only the five event fields and redacts properties', () => {
  const result = redactEvent({
    name: 'sync_failure',
    occurredAt: '2026-01-01T12:00:00.000Z',
    appVersion: '1.0.0',
    platform: 'android',
    token: 'synthetic-token',
    properties: {
      operation: 'answer_save',
      reason: 'offline',
      noteBody: 'private note',
      metadata: { token: 'nested-token' },
    },
  });
  assert.deepEqual(result, {
    name: 'sync_failure',
    occurredAt: '2026-01-01T12:00:00.000Z',
    appVersion: '1.0.0',
    platform: 'android',
    properties: { operation: 'answer_save', reason: 'offline' },
  });
  assert.equal(JSON.stringify(result).includes('private note'), false);
  assert.equal(JSON.stringify(result).includes('nested-token'), false);
});

test('redactEvent rejects unknown event names and non-objects', () => {
  assert.equal(redactEvent({ name: 'note_saved', properties: {} }), null);
  assert.equal(redactEvent(null), null);
  assert.equal(redactEvent('app_open'), null);
});
