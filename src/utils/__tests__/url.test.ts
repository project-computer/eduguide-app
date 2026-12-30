import assert from 'node:assert/strict';
import test from 'node:test';

import { sanitizeServiceUrl, toSafeExternalUrl } from '../url';

test('accepts HTTPS service URLs and trims whitespace', () => {
  assert.equal(sanitizeServiceUrl(' https://api.eduguide.test/api/v1 '), 'https://api.eduguide.test/api/v1');
  assert.equal(sanitizeServiceUrl('https://api.eduguide.test/graphql'), 'https://api.eduguide.test/graphql');
});

test('accepts HTTP only for local development hosts', () => {
  assert.equal(sanitizeServiceUrl('http://10.0.2.2:8799/api/v1'), 'http://10.0.2.2:8799/api/v1');
  assert.equal(sanitizeServiceUrl('http://localhost:4000/graphql'), 'http://localhost:4000/graphql');
  assert.equal(sanitizeServiceUrl('http://127.0.0.1:4000'), 'http://127.0.0.1:4000');
});

test('rejects insecure remote URLs, non-HTTP schemes and garbage', () => {
  for (const value of [
    'http://api.eduguide.test/api/v1',
    'http://10.0.2.2.evil.test/api/v1',
    'javascript:alert(1)',
    'file:///etc/passwd',
    'intent://scan',
    'not a url',
    '',
    undefined,
    null,
  ]) {
    assert.equal(sanitizeServiceUrl(value), null, String(value));
  }
});

test('external links use the same safety policy', () => {
  assert.equal(toSafeExternalUrl('https://cdn.eduguide.test/file.pdf'), 'https://cdn.eduguide.test/file.pdf');
  assert.equal(toSafeExternalUrl('http://10.0.2.2:8799/file.pdf'), 'http://10.0.2.2:8799/file.pdf');
  assert.equal(toSafeExternalUrl('http://cdn.eduguide.test/file.pdf'), null);
  assert.equal(toSafeExternalUrl('javascript:alert(1)'), null);
});
