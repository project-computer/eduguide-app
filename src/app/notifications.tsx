import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Badge, Button, Card, PageHeader, Screen } from '@/components/ui';
import { RemoteStateView } from '@/features/learning/components/remote-state-view';
import type { NotificationItem } from '@/features/notifications/api';
import { useNotifications } from '@/features/notifications/hooks';
import { useTheme } from '@/hooks/use-theme';
import { useTranslation } from '@/i18n';
import { radii, spacing } from '@/theme';

const formatTimestamp = (iso: string): string => {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString('th-TH', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

const NotificationRow = ({
  notification,
  busy,
  onMarkRead,
}: {
  notification: NotificationItem;
  busy: boolean;
  onMarkRead: (id: string) => void;
}) => {
  const theme = useTheme();
  const { t } = useTranslation('app');
  const { t: tNotifications } = useTranslation('notifications');
  const unread = !notification.isRead;

  return (
    <Pressable
      accessibilityRole={unread ? 'button' : undefined}
      accessibilityLabel={
        unread ? t('notifications.markReadLabel', { title: notification.title }) : undefined
      }
      disabled={!unread || busy}
      onPress={() => onMarkRead(notification.id)}
      style={({ pressed }) => pressed && styles.pressed}>
      <Card style={[styles.card, unread && { borderColor: theme.primary }]}>
        <View style={styles.row}>
          <View
            style={[
              styles.dot,
              { backgroundColor: unread ? theme.primary : theme.border },
            ]}
          />
          <View style={styles.copy}>
            <View style={styles.titleRow}>
              <ThemedText type="labelStrong" style={styles.title}>
                {notification.title}
              </ThemedText>
              {unread ? <Badge variant="info">{tNotifications('new')}</Badge> : null}
            </View>
            <ThemedText type="label" themeColor="mutedForeground">
              {notification.message}
            </ThemedText>
            <ThemedText type="caption" themeColor="mutedForeground">
              {formatTimestamp(notification.createdAt)}
            </ThemedText>
          </View>
        </View>
      </Card>
    </Pressable>
  );
};

const NotificationsScreen = () => {
  const theme = useTheme();
  const { resource, pendingId, actionError, markRead, markAllRead } = useNotifications();
  const unreadCount = resource.state.status === 'ready' ? resource.state.data.unreadCount : 0;
  const { t } = useTranslation('app');
  const { t: tNotifications } = useTranslation('notifications');

  return (
    <Screen>
      <PageHeader
        title={tNotifications('title')}
        description={t('notifications.description')}
        icon="notifications"
        actions={
          unreadCount > 0 ? (
            <Button
              label={pendingId === 'all' ? t('notifications.marking') : tNotifications('markAll')}
              variant="outline"
              size="sm"
              loading={pendingId === 'all'}
              onPress={() => {
                void markAllRead();
              }}
            />
          ) : undefined
        }
      />

      {actionError === null ? null : (
        <ThemedText type="label" style={{ color: theme.destructive }}>
          {actionError}
        </ThemedText>
      )}

      <RemoteStateView
        state={resource.state}
        onRetry={resource.reload}
        emptyMessage={tNotifications('empty')}>
        {(page) => (
          <View style={styles.list}>
            {page.notifications.map((notification) => (
              <NotificationRow
                key={notification.id}
                notification={notification}
                busy={pendingId !== null}
                onMarkRead={(id) => {
                  void markRead(id);
                }}
              />
            ))}
          </View>
        )}
      </RemoteStateView>
    </Screen>
  );
};

const styles = StyleSheet.create({
  list: {
    gap: spacing.md,
  },
  card: {
    padding: spacing.lg,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
  },
  dot: {
    width: 10,
    height: 10,
    borderRadius: radii.full,
    marginTop: spacing.xs,
  },
  copy: {
    flex: 1,
    gap: spacing.xs,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  title: {
    flexShrink: 1,
  },
  pressed: {
    opacity: 0.7,
  },
});

export default NotificationsScreen;
