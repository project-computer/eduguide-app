/** Validation rules shared by the profile edit form (ported from the web). */

export type ProfileForm = {
  name: string;
  email: string;
};

export type ProfileFormError = 'nameRequired' | 'nameTooShort' | 'nameTooLong' | 'emailInvalid';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const validateProfileForm = (form: ProfileForm): ProfileFormError | null => {
  const name = form.name.trim();
  const email = form.email.trim();
  if (name.length === 0) return 'nameRequired';
  if (name.length < 2) return 'nameTooShort';
  if (name.length > 50) return 'nameTooLong';
  if (!EMAIL_PATTERN.test(email)) return 'emailInvalid';
  return null;
};
