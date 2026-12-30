/**
 * Session state for the app: restores the stored session on start, signs in
 * through the LMS adapter and clears the session on sign-out or expiry.
 */

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

import { describeError } from '@/features/learning/api/client';
import { requireLearningAdapter } from '@/features/learning/api/runtime';
import type { Credentials, Session } from '@/features/learning/api/types';

import { clearSession, isSessionExpired, loadSession, saveSession } from './session';

export type SessionState =
  | { status: 'loading' }
  | { status: 'signed-out'; expired: boolean }
  | { status: 'ready'; session: Session }
  | { status: 'error'; message: string };

export type SessionContextValue = {
  state: SessionState;
  session: Session | null;
  signIn: (credentials: Credentials) => Promise<void>;
  signOut: () => Promise<void>;
  expireSession: () => Promise<void>;
  /** Merge updated profile fields into the stored session user. */
  updateUser: (patch: { name?: string; email?: string }) => Promise<void>;
};

const SessionContext = createContext<SessionContextValue | null>(null);

export const useSession = (): SessionContextValue => {
  const value = useContext(SessionContext);
  if (value === null) {
    throw new Error('useSession must be used inside <SessionProvider>.');
  }
  return value;
};

export const SessionProvider = ({ children }: { children: ReactNode }) => {
  const [state, setState] = useState<SessionState>({ status: 'loading' });

  useEffect(() => {
    let cancelled = false;

    const restore = async (): Promise<void> => {
      try {
        const stored = await loadSession();
        if (cancelled) return;
        if (stored === null) {
          setState({ status: 'signed-out', expired: false });
          return;
        }
        if (isSessionExpired(stored)) {
          // A failed cleanup must not keep an expired session in memory.
          await clearSession().catch(() => undefined);
          if (!cancelled) setState({ status: 'signed-out', expired: true });
          return;
        }
        setState({ status: 'ready', session: stored });
      } catch (error) {
        if (!cancelled) setState({ status: 'error', message: describeError(error) });
      }
    };

    void restore();
    return () => {
      cancelled = true;
    };
  }, []);

  const signIn = useCallback(async (credentials: Credentials): Promise<void> => {
    setState({ status: 'loading' });
    try {
      const session = await requireLearningAdapter().signIn(credentials);
      await saveSession(session);
      setState({ status: 'ready', session });
    } catch (error) {
      setState({ status: 'signed-out', expired: false });
      throw error;
    }
  }, []);

  const signOut = useCallback(async (): Promise<void> => {
    // Signing out locally must succeed even if the keychain write fails.
    await clearSession().catch(() => undefined);
    setState({ status: 'signed-out', expired: false });
  }, []);

  const expireSession = useCallback(async (): Promise<void> => {
    await clearSession().catch(() => undefined);
    setState({ status: 'signed-out', expired: true });
  }, []);

  const updateUser = useCallback(
    async (patch: { name?: string; email?: string }): Promise<void> => {
      if (state.status !== 'ready') return;
      const next: Session = {
        ...state.session,
        user: { ...state.session.user, ...patch },
      };
      setState({ status: 'ready', session: next });
      // Persisting is best-effort; the in-memory session is already updated.
      await saveSession(next).catch(() => undefined);
    },
    [state],
  );

  const value = useMemo<SessionContextValue>(
    () => ({
      state,
      session: state.status === 'ready' ? state.session : null,
      signIn,
      signOut,
      expireSession,
      updateUser,
    }),
    [state, signIn, signOut, expireSession, updateUser],
  );

  return <SessionContext value={value}>{children}</SessionContext>;
};
