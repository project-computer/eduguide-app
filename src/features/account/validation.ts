/**
 * Client-side validation rules for the auth forms, ported from the web
 * client's `features/identity/schemas/register.schema.ts` (valibot) and the
 * reset-password page. The returned keys are `common` namespace auth keys
 * (`t('auth.invalid.*')`), so Thai copy stays in the shared locale.
 */

export type AuthValidationKey =
  | 'auth.invalid.usernameLength'
  | 'auth.invalid.usernameLetters'
  | 'auth.invalid.email'
  | 'auth.invalid.passwordLength'
  | 'auth.invalid.passwordMix'
  | 'auth.invalid.passwordMatch'
  | 'auth.invalid.passwordConfirm';

export type RegisterFormValues = {
  name: string;
  email: string;
  password: string;
  confirmPassword: string;
};

export type RegisterValidation =
  | { ok: true; data: { name: string; email: string; password: string } }
  | { ok: false; errorKey: AuthValidationKey };

export type ResetPasswordFormValues = {
  password: string;
  confirmPassword: string;
};

export type ResetPasswordValidation =
  | { ok: true; data: { password: string } }
  | { ok: false; errorKey: AuthValidationKey };

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
// Thai letters (including vowel/tone marks), Latin letters, digits, _ - and space.
const NAME_LETTERS_PATTERN = /^[ก-ฺเ-๎a-zA-Z0-9_ -]+$/;
const NAME_HAS_LETTER_OR_DIGIT = /[ก-ฮa-zA-Z0-9]/;
const PASSWORD_MIX_PATTERN = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/;

export const PASSWORD_MIN_LENGTH = 6;
export const PASSWORD_MAX_LENGTH = 100;

/** Normalises the name the same way the web register schema does. */
export const normalizeName = (name: string): string => name.trim().replace(/\s+/g, ' ');

export const validateRegisterForm = (values: RegisterFormValues): RegisterValidation => {
  const name = normalizeName(values.name);
  const email = values.email.trim();

  if (name.length < 2 || name.length > 50) {
    return { ok: false, errorKey: 'auth.invalid.usernameLength' };
  }
  if (!NAME_LETTERS_PATTERN.test(name) || !NAME_HAS_LETTER_OR_DIGIT.test(name)) {
    return { ok: false, errorKey: 'auth.invalid.usernameLetters' };
  }
  if (!EMAIL_PATTERN.test(email)) {
    return { ok: false, errorKey: 'auth.invalid.email' };
  }
  if (
    values.password.length < PASSWORD_MIN_LENGTH ||
    values.password.length > PASSWORD_MAX_LENGTH
  ) {
    return { ok: false, errorKey: 'auth.invalid.passwordLength' };
  }
  if (!PASSWORD_MIX_PATTERN.test(values.password)) {
    return { ok: false, errorKey: 'auth.invalid.passwordMix' };
  }
  if (values.confirmPassword.length === 0) {
    return { ok: false, errorKey: 'auth.invalid.passwordConfirm' };
  }
  if (values.password !== values.confirmPassword) {
    return { ok: false, errorKey: 'auth.invalid.passwordMatch' };
  }

  return { ok: true, data: { name, email, password: values.password } };
};

export type EmailValidation =
  | { ok: true; email: string }
  | { ok: false; errorKey: 'auth.invalid.email' };

export const validateEmail = (email: string): EmailValidation => {
  const trimmed = email.trim();
  if (!EMAIL_PATTERN.test(trimmed)) return { ok: false, errorKey: 'auth.invalid.email' };
  return { ok: true, email: trimmed };
};

export const validateResetPasswordForm = (
  values: ResetPasswordFormValues,
): ResetPasswordValidation => {
  if (
    values.password.length < PASSWORD_MIN_LENGTH ||
    values.password.length > PASSWORD_MAX_LENGTH
  ) {
    return { ok: false, errorKey: 'auth.invalid.passwordLength' };
  }
  if (values.confirmPassword.length === 0) {
    return { ok: false, errorKey: 'auth.invalid.passwordConfirm' };
  }
  if (values.password !== values.confirmPassword) {
    return { ok: false, errorKey: 'auth.invalid.passwordMatch' };
  }
  return { ok: true, data: { password: values.password } };
};
