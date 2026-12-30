/**
 * Profile data: the signed-in user's account plus their enrollments, and the
 * edit-profile mutation. A successful save updates the stored session user so
 * the rest of the app shows the new name/email immediately.
 */

import { useCallback, useState } from 'react';

import { useSession } from '@/features/auth/session-context';
import { describeError, isUnauthorizedError } from '@/features/learning/api/client';
import { useRemote, type RemoteResource } from '@/features/learning/hooks';
import { requireGraphQLClient } from '@/features/lms/runtime';

import {
  createProfileApi,
  type ProfileApi,
  type ProfileData,
  type UpdateProfileInput,
  type UserProfile,
} from './api';

export type ProfileState = {
  resource: RemoteResource<ProfileData>;
  saving: boolean;
  actionError: string | null;
  save: (input: UpdateProfileInput) => Promise<boolean>;
};

const getProfileApi = (): ProfileApi => createProfileApi(requireGraphQLClient());

export const useProfile = (): ProfileState => {
  const { session, updateUser, expireSession } = useSession();
  const token = session?.token ?? null;
  const userId = session?.user.id ?? '';
  const load = useCallback(
    async (accessToken: string): Promise<ProfileData> => {
      const api = getProfileApi();
      const [profile, enrollments] = await Promise.all([
        api.fetchProfile(accessToken),
        api.fetchEnrollments(accessToken, userId),
      ]);
      return { profile, enrollments };
    },
    [userId],
  );
  const { state, reload } = useRemote(load);
  const [saving, setSaving] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const save = useCallback(
    async (input: UpdateProfileInput): Promise<boolean> => {
      if (token === null || saving) return false;
      setSaving(true);
      setActionError(null);
      try {
        const profile: UserProfile = await getProfileApi().updateProfile(token, input);
        await updateUser({ name: profile.name, email: profile.email });
        reload();
        return true;
      } catch (error) {
        if (isUnauthorizedError(error)) {
          await expireSession();
          return false;
        }
        setActionError(describeError(error));
        return false;
      } finally {
        setSaving(false);
      }
    },
    [token, saving, updateUser, reload, expireSession],
  );

  return { resource: { state, reload }, saving, actionError, save };
};
