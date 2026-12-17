/**
 * Session persistence.
 *
 * The token is stored in the platform keychain/keystore via expo-secure-store.
 * The module is imported lazily inside the storage helpers so the pure helpers
 * in this file can be unit tested in Node without the native module.
 */

import { sessionSchema } from '@/features/learning/api/schemas';
import type { Session } from '@/features/learning/api/types';

export const SESSION_STORAGE_KEY = 'eduguide.session.v1';

const secureStore = () => import('expo-secure-store');

/** Parse a value read back from storage, returning null when it is unusable. */
export const parseStoredSession = (raw: string | null): Session | null => {
  if (raw === null || raw.length === 0) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  const result = sessionSchema.safeParse(parsed);
  return result.success ? result.data : null;
};

/** A session is expired when its timestamp is in the past or unreadable. */
export const isSessionExpired = (session: Session, now: number = Date.now()): boolean => {
  const expiresAt = Date.parse(session.expiresAt);
  return Number.isNaN(expiresAt) || expiresAt <= now;
};

export const saveSession = async (session: Session): Promise<void> => {
  const SecureStore = await secureStore();
  await SecureStore.setItemAsync(SESSION_STORAGE_KEY, JSON.stringify(session));
};

export const loadSession = async (): Promise<Session | null> => {
  const SecureStore = await secureStore();
  return parseStoredSession(await SecureStore.getItemAsync(SESSION_STORAGE_KEY));
};

export const clearSession = async (): Promise<void> => {
  const SecureStore = await secureStore();
  await SecureStore.deleteItemAsync(SESSION_STORAGE_KEY);
};
