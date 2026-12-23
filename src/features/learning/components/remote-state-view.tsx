/**
 * Small presentational helpers shared by the learning screens. They render
 * exactly one state at a time so stale content is never shown as success.
 */

import { Link } from 'expo-router';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Button, EmptyState, ErrorState, Icon, Spinner } from '@/components/ui';
import { useTheme } from '@/hooks/use-theme';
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

export const SignInLink = ({ label = 'Sign in' }: { label?: string }) => (
  <Link href="/sign-in" asChild>
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={label}
      style={({ pressed }) => [styles.link, pressed && styles.pressed]}>
      <ThemedText type="linkPrimary">{label}</ThemedText>
    </Pressable>
  </Link>
);

export const RetryButton = ({ onRetry }: { onRetry: () => void }) => (
  <Button
    label="Try again"
    variant="outline"
    size="sm"
    onPress={onRetry}
    style={styles.selfStart}
  />
);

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

  switch (state.status) {
    case 'loading':
      return <LoadingMessage label="Loading from the LMS…" />;
    case 'signed-out':
      return (
        <View style={styles.centered}>
          <EmptyState
            icon={<Icon name="lock" size={30} tintColor={theme.mutedForeground} />}
            title="You are signed out"
            description="Sign in to see your learning."
          />
          <SignInLink />
        </View>
      );
    case 'expired':
      return (
        <View style={styles.centered}>
          <EmptyState
            icon={<Icon name="timer" size={30} tintColor={theme.mutedForeground} />}
            title="Your session expired"
            description="Sign in again to continue where you left off."
          />
          <SignInLink label="Sign in again" />
        </View>
      );
    case 'empty':
      return <EmptyState title={emptyMessage} />;
    case 'error':
      return <ErrorState message={state.message} onRetry={onRetry} />;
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
    borderWidth: StyleSheet.hairlineWidth,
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
