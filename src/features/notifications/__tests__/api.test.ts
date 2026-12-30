import assert from 'node:assert/strict';
import { test } from 'node:test';

import { ApiError } from '@/features/learning/api/client';
import type { GraphQLClient, GraphQLVariables } from '@/features/lms/graphql';
import {
  createNotificationsApi,
  GET_NOTIFICATIONS,
  MARK_ALL_NOTIFICATIONS_READ,
  MARK_NOTIFICATION_READ,
} from '@/features/notifications/api';

type Call = { query: string; variables?: GraphQLVariables; token?: string };

const fakeGraphQL = (respond: (query: string) => unknown) => {
  const calls: Call[] = [];
  const client: GraphQLClient = {
    request: async (query, variables, token) => {
      calls.push({ query, variables, token });
      return respond(query) as never;
    },
  };
  return { client, calls };
};

test('fetchNotifications maps the connection and sends pagination', async () => {
  const { client, calls } = fakeGraphQL(() => ({
    notifications: {
      notifications: [
        {
          id: 'notification_1',
          type: 'ASSIGNMENT',
          title: 'New assignment',
          message: 'Chapter 2 homework is ready.',
          isRead: false,
          link: null,
          createdAt: '2026-01-01T10:00:00.000Z',
        },
      ],
      unreadCount: 1,
    },
  }));

  const page = await createNotificationsApi(client).fetchNotifications('token-1', 50, 0);

  assert.equal(calls[0].query, GET_NOTIFICATIONS);
  assert.deepEqual(calls[0].variables, { limit: 50, offset: 0 });
  assert.equal(calls[0].token, 'token-1');
  assert.equal(page.unreadCount, 1);
  assert.deepEqual(page.notifications[0], {
    id: 'notification_1',
    type: 'ASSIGNMENT',
    title: 'New assignment',
    message: 'Chapter 2 homework is ready.',
    isRead: false,
    link: null,
    createdAt: '2026-01-01T10:00:00.000Z',
  });
});

test('markRead sends the notification id', async () => {
  const { client, calls } = fakeGraphQL(() => ({ markNotificationRead: true }));

  await createNotificationsApi(client).markRead('token-1', 'notification_1');

  assert.equal(calls[0].query, MARK_NOTIFICATION_READ);
  assert.deepEqual(calls[0].variables, { id: 'notification_1' });
  assert.equal(calls[0].token, 'token-1');
});

test('markAllRead sends the mutation without variables', async () => {
  const { client, calls } = fakeGraphQL(() => ({ markAllNotificationsRead: true }));

  await createNotificationsApi(client).markAllRead('token-1');

  assert.equal(calls[0].query, MARK_ALL_NOTIFICATIONS_READ);
  assert.deepEqual(calls[0].variables, {});
});

test('a malformed notifications payload surfaces as invalid_response', async () => {
  const { client } = fakeGraphQL(() => ({ notifications: { notifications: 'nope' } }));

  await assert.rejects(
    createNotificationsApi(client).fetchNotifications('token-1', 50, 0),
    (error: unknown) => {
      assert.ok(error instanceof ApiError);
      assert.equal(error.code, 'invalid_response');
      return true;
    },
  );
});
