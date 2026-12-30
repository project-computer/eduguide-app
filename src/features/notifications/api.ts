/**
 * GraphQL adapter for student notifications, ported from the web client's
 * `features/notification/api/notification.api.ts`.
 */

import { z } from 'zod';

import { parsePayload } from '@/features/learning/api/payload';
import type { GraphQLClient } from '@/features/lms/graphql';

export type NotificationItem = {
  id: string;
  type: string;
  title: string;
  message: string;
  isRead: boolean;
  link: string | null;
  createdAt: string;
};

export type NotificationsPage = {
  notifications: NotificationItem[];
  unreadCount: number;
};

export const notificationPayloadSchema = z.object({
  id: z.string().min(1),
  type: z.string(),
  title: z.string(),
  message: z.string(),
  isRead: z.boolean(),
  link: z.string().nullable().optional(),
  createdAt: z.string().min(1),
});

export const notificationsPayloadSchema = z.object({
  notifications: z.object({
    notifications: z.array(notificationPayloadSchema),
    unreadCount: z.number().int().nonnegative(),
  }),
});

export const markNotificationReadPayloadSchema = z.object({
  markNotificationRead: z.boolean(),
});

export const markAllNotificationsReadPayloadSchema = z.object({
  markAllNotificationsRead: z.boolean(),
});

export const GET_NOTIFICATIONS = `
  query GetNotifications($limit: Int, $offset: Int) {
    notifications(limit: $limit, offset: $offset) {
      notifications {
        id
        type
        title
        message
        isRead
        link
        createdAt
      }
      unreadCount
    }
  }
`;

export const MARK_NOTIFICATION_READ = `
  mutation MarkNotificationRead($id: UUID!) {
    markNotificationRead(id: $id)
  }
`;

export const MARK_ALL_NOTIFICATIONS_READ = `
  mutation MarkAllNotificationsRead {
    markAllNotificationsRead
  }
`;

export type NotificationsApi = {
  fetchNotifications: (
    token: string,
    limit: number,
    offset: number,
  ) => Promise<NotificationsPage>;
  markRead: (token: string, id: string) => Promise<void>;
  markAllRead: (token: string) => Promise<void>;
};

const toNotification = (
  payload: z.infer<typeof notificationPayloadSchema>,
): NotificationItem => ({
  id: payload.id,
  type: payload.type,
  title: payload.title,
  message: payload.message,
  isRead: payload.isRead,
  link: payload.link ?? null,
  createdAt: payload.createdAt,
});

export const createNotificationsApi = (client: GraphQLClient): NotificationsApi => {
  const fetchNotifications = async (
    token: string,
    limit: number,
    offset: number,
  ): Promise<NotificationsPage> => {
    const payload = parsePayload(
      notificationsPayloadSchema,
      await client.request(GET_NOTIFICATIONS, { limit, offset }, token),
    );
    return {
      notifications: payload.notifications.notifications.map(toNotification),
      unreadCount: payload.notifications.unreadCount,
    };
  };

  const markRead = async (token: string, id: string): Promise<void> => {
    parsePayload(
      markNotificationReadPayloadSchema,
      await client.request(MARK_NOTIFICATION_READ, { id }, token),
    );
  };

  const markAllRead = async (token: string): Promise<void> => {
    parsePayload(
      markAllNotificationsReadPayloadSchema,
      await client.request(MARK_ALL_NOTIFICATIONS_READ, {}, token),
    );
  };

  return { fetchNotifications, markRead, markAllRead };
};
