import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  normalizeName,
  validateEmail,
  validateRegisterForm,
  validateResetPasswordForm,
} from '@/features/account/validation';

const validForm = {
  name: 'Sam Student',
  email: 'sam@example.test',
  password: 'Secret123',
  confirmPassword: 'Secret123',
};

test('a valid registration is normalised and accepted', () => {
  const result = validateRegisterForm({
    ...validForm,
    name: '  Sam   Student  ',
    email: '  sam@example.test ',
  });

  assert.deepEqual(result, {
    ok: true,
    data: { name: 'Sam Student', email: 'sam@example.test', password: 'Secret123' },
  });
});

test('Thai names are accepted and whitespace is collapsed', () => {
  assert.equal(normalizeName('  สมชาย   ใจดี '), 'สมชาย ใจดี');
  const result = validateRegisterForm({ ...validForm, name: 'สมชาย ใจดี' });
  assert.equal(result.ok, true);
});

test('the name must be 2-50 characters', () => {
  assert.deepEqual(validateRegisterForm({ ...validForm, name: ' A ' }), {
    ok: false,
    errorKey: 'auth.invalid.usernameLength',
  });
  assert.deepEqual(validateRegisterForm({ ...validForm, name: 'a'.repeat(51) }), {
    ok: false,
    errorKey: 'auth.invalid.usernameLength',
  });
});

test('the name only allows letters, digits, space, underscore and hyphen', () => {
  assert.deepEqual(validateRegisterForm({ ...validForm, name: 'Sam!' }), {
    ok: false,
    errorKey: 'auth.invalid.usernameLetters',
  });
  assert.deepEqual(validateRegisterForm({ ...validForm, name: '___' }), {
    ok: false,
    errorKey: 'auth.invalid.usernameLetters',
  });
});

test('the email must look like an address', () => {
  assert.deepEqual(validateRegisterForm({ ...validForm, email: 'not-an-email' }), {
    ok: false,
    errorKey: 'auth.invalid.email',
  });
  assert.deepEqual(validateRegisterForm({ ...validForm, email: 'a@b' }), {
    ok: false,
    errorKey: 'auth.invalid.email',
  });
});

test('the password must be 6-100 characters with mixed case and a digit', () => {
  assert.deepEqual(validateRegisterForm({ ...validForm, password: 'Ab1', confirmPassword: 'Ab1' }), {
    ok: false,
    errorKey: 'auth.invalid.passwordLength',
  });
  assert.deepEqual(
    validateRegisterForm({
      ...validForm,
      password: 'A1' + 'a'.repeat(99),
      confirmPassword: 'A1' + 'a'.repeat(99),
    }),
    { ok: false, errorKey: 'auth.invalid.passwordLength' },
  );
  assert.deepEqual(
    validateRegisterForm({ ...validForm, password: 'secret123', confirmPassword: 'secret123' }),
    { ok: false, errorKey: 'auth.invalid.passwordMix' },
  );
  assert.deepEqual(
    validateRegisterForm({ ...validForm, password: 'SECRET123', confirmPassword: 'SECRET123' }),
    { ok: false, errorKey: 'auth.invalid.passwordMix' },
  );
  assert.deepEqual(
    validateRegisterForm({ ...validForm, password: 'SecretABC', confirmPassword: 'SecretABC' }),
    { ok: false, errorKey: 'auth.invalid.passwordMix' },
  );
});

test('the confirmation must be present and match the password', () => {
  assert.deepEqual(validateRegisterForm({ ...validForm, confirmPassword: '' }), {
    ok: false,
    errorKey: 'auth.invalid.passwordConfirm',
  });
  assert.deepEqual(validateRegisterForm({ ...validForm, confirmPassword: 'Secret124' }), {
    ok: false,
    errorKey: 'auth.invalid.passwordMatch',
  });
});

test('validateEmail trims and checks the address', () => {
  assert.deepEqual(validateEmail('  sam@example.test '), { ok: true, email: 'sam@example.test' });
  assert.deepEqual(validateEmail('nope'), { ok: false, errorKey: 'auth.invalid.email' });
});

test('validateResetPasswordForm enforces length, presence and match', () => {
  assert.deepEqual(validateResetPasswordForm({ password: 'Secret123', confirmPassword: 'Secret123' }), {
    ok: true,
    data: { password: 'Secret123' },
  });
  assert.deepEqual(validateResetPasswordForm({ password: 'Ab1', confirmPassword: 'Ab1' }), {
    ok: false,
    errorKey: 'auth.invalid.passwordLength',
  });
  assert.deepEqual(
    validateResetPasswordForm({ password: 'A'.repeat(101), confirmPassword: 'A'.repeat(101) }),
    { ok: false, errorKey: 'auth.invalid.passwordLength' },
  );
  assert.deepEqual(validateResetPasswordForm({ password: 'Secret123', confirmPassword: '' }), {
    ok: false,
    errorKey: 'auth.invalid.passwordConfirm',
  });
  assert.deepEqual(validateResetPasswordForm({ password: 'Secret123', confirmPassword: 'Other123' }), {
    ok: false,
    errorKey: 'auth.invalid.passwordMatch',
  });
});
