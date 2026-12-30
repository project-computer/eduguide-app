/**
 * Small presentational helpers shared by the learning screens. They render
 * exactly one state at a time so stale content is never shown as success.
 */

import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Button, EmptyState, ErrorState, Icon, Spinner } from '@/components/ui';
import { useTheme } from '@/hooks/use-theme';
import { useTranslation } from '@/i18n';
import { radii, spacing } from '@/theme';

import type { RemoteState } from '../hooks';
export const StatusMessage = ({ title, detail }: { title: string; detail?: string }) => {
  const theme = useTheme();
  return (
    <View
      style={[styles.notice, { backgroundColor: theme.muted, borderColor: theme.border }]}>
      <ThemedText type="labelStrong">{title}</ThemedText>
      {detail === undefined ? null : (
        <ThemedText type="label" themeColor="mutedForeground">
          {detail}
        </ThemedText>
      )}
    </View>
  );
};

export const LoadingMessage = ({ label }: { label: string }) => <Spinner label={label} />;

export const SignInLink = ({ label }: { label?: string }) => {
  const { t } = useTranslation('common');
  const text = label ?? t('auth.login');
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={text}
      onPress={() => router.push('/sign-in')}
      style={({ pressed }) => [styles.link, pressed && styles.pressed]}>
      <ThemedText type="linkPrimary">{text}</ThemedText>
    </Pressable>
  );
};

export const RetryButton = ({ onRetry }: { onRetry: () => void }) => {
  const { t } = useTranslation('app');
  return (
    <Button
      label={t('common.tryAgain')}
      variant="outline"
      size="sm"
      onPress={onRetry}
      style={styles.selfStart}
    />
  );
};

type RemoteStateViewProps<T> = {
  state: RemoteState<T>;
  emptyMessage: string;
  onRetry?: () => void;
  children: (data: T) => ReactNode;
};

export const RemoteStateView = <T,>({
  state,
  emptyMessage,
  onRetry,
  children,
}: RemoteStateViewProps<T>) => {
  const theme = useTheme();
  const { t: tCommon } = useTranslation('common');
  const { t: tApp } = useTranslation('app');

  switch (state.status) {
    case 'loading':
      return <LoadingMessage label={tCommon('common.loading')} />;
    case 'signed-out':
      return (
        <View style={styles.centered}>
          <EmptyState
            icon={<Icon name="lock" size={40} tintColor={theme.mutedForeground} />}
            title={tApp('session.signedOutTitle')}
            description={tApp('session.signedOutHome')}
          />
          <SignInLink />
        </View>
      );
    case 'expired':
      return (
        <View style={styles.centered}>
          <EmptyState
            icon={<Icon name="timer" size={40} tintColor={theme.mutedForeground} />}
            title={tApp('session.expiredTitle')}
            description={tApp('session.expiredSignInAgain')}
          />
          <SignInLink />
        </View>
      );
    case 'empty':
      return <EmptyState title={emptyMessage} />;
    case 'error':
      return <ErrorState title={tCommon('common.error')} message={state.message} onRetry={onRetry} />;
    case 'ready':
      return <>{children(state.data)}</>;
  }
};

const styles = StyleSheet.create({
  notice: {
    gap: spacing.xs,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderRadius: radii.lg,
    borderWidth: 1,
  },
  centered: {
    alignItems: 'center',
    gap: spacing.sm,
  },
  link: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: spacing.sm,
  },
  selfStart: {
    alignSelf: 'flex-start',
  },
  pressed: {
    opacity: 0.7,
  },
});
