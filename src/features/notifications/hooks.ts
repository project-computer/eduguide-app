/**
 * Student notifications: loads the first page and exposes mark-read actions.
 * Mutations reload the list so the unread count always comes from the server.
 */

import { useCallback, useState } from 'react';

import { useSession } from '@/features/auth/session-context';
import { describeError, isUnauthorizedError } from '@/features/learning/api/client';
import { useRemote, type RemoteResource } from '@/features/learning/hooks';
import { requireGraphQLClient } from '@/features/lms/runtime';

import {
  createNotificationsApi,
  type NotificationsApi,
  type NotificationsPage,
} from './api';

export const NOTIFICATIONS_PAGE_SIZE = 50;

const getNotificationsApi = (): NotificationsApi =>
  createNotificationsApi(requireGraphQLClient());

export type NotificationsState = {
  resource: RemoteResource<NotificationsPage>;
  /** Id currently being marked read, `'all'` for mark-all-read, else null. */
  pendingId: string | null;
  actionError: string | null;
  markRead: (id: string) => Promise<void>;
  markAllRead: () => Promise<void>;
};

export const useNotifications = (): NotificationsState => {
  const { session, expireSession } = useSession();
  const token = session?.token ?? null;
  const load = useCallback(
    (accessToken: string) =>
      getNotificationsApi().fetchNotifications(accessToken, NOTIFICATIONS_PAGE_SIZE, 0),
    [],
  );
  const { state, reload } = useRemote(load);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const markRead = useCallback(
    async (id: string): Promise<void> => {
      if (token === null || pendingId !== null) return;
      setPendingId(id);
      setActionError(null);
      try {
        await getNotificationsApi().markRead(token, id);
        reload();
      } catch (error) {
        if (isUnauthorizedError(error)) {
          await expireSession();
          return;
        }
        setActionError(describeError(error));
      } finally {
        setPendingId(null);
      }
    },
    [token, pendingId, reload, expireSession],
  );

  const markAllRead = useCallback(async (): Promise<void> => {
    if (token === null || pendingId !== null) return;
    setPendingId('all');
    setActionError(null);
    try {
      await getNotificationsApi().markAllRead(token);
      reload();
    } catch (error) {
      if (isUnauthorizedError(error)) {
        await expireSession();
        return;
      }
      setActionError(describeError(error));
    } finally {
      setPendingId(null);
    }
  }, [token, pendingId, reload, expireSession]);

  return {
    resource: { state, reload },
    pendingId,
    actionError,
    markRead,
    markAllRead,
  };
};
