/**
 * Small presentational helpers shared by the learning screens. They render
 * exactly one state at a time so stale content is never shown as success.
 */

import { Link } from 'expo-router';
import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';

import type { RemoteState } from '../hooks';

export const StatusMessage = ({ title, detail }: { title: string; detail?: string }) => (
  <ThemedView type="backgroundElement" style={styles.card}>
    <ThemedText type="smallBold">{title}</ThemedText>
    {detail === undefined ? null : (
      <ThemedText type="small" themeColor="textSecondary">
        {detail}
      </ThemedText>
    )}
  </ThemedView>
);

export const LoadingMessage = ({ label }: { label: string }) => (
  <ThemedView style={styles.loadingRow}>
    <ActivityIndicator />
    <ThemedText type="small" themeColor="textSecondary">
      {label}
    </ThemedText>
  </ThemedView>
);

export const SignInLink = ({ label = 'Sign in' }: { label?: string }) => (
  <Link href="/sign-in" asChild>
    <Pressable style={({ pressed }) => (pressed ? styles.pressed : undefined)}>
      <ThemedText type="linkPrimary">{label}</ThemedText>
    </Pressable>
  </Link>
);

export const RetryButton = ({ onRetry }: { onRetry: () => void }) => (
  <Pressable
    onPress={onRetry}
    style={({ pressed }) => (pressed ? styles.pressed : undefined)}>
    <ThemedText type="linkPrimary">Try again</ThemedText>
  </Pressable>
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
  switch (state.status) {
    case 'loading':
      return <LoadingMessage label="Loading from the LMS…" />;
    case 'signed-out':
      return (
        <ThemedView style={styles.stack}>
          <StatusMessage title="You are signed out" detail="Sign in to see your learning." />
          <SignInLink />
        </ThemedView>
      );
    case 'expired':
      return (
        <ThemedView style={styles.stack}>
          <StatusMessage
            title="Your session expired"
            detail="Sign in again to continue where you left off."
          />
          <SignInLink label="Sign in again" />
        </ThemedView>
      );
    case 'empty':
      return <StatusMessage title={emptyMessage} />;
    case 'error':
      return (
        <ThemedView style={styles.stack}>
          <StatusMessage title="Something went wrong" detail={state.message} />
          {onRetry === undefined ? null : <RetryButton onRetry={onRetry} />}
        </ThemedView>
      );
    case 'ready':
      return <>{children(state.data)}</>;
  }
};

const styles = StyleSheet.create({
  card: {
    gap: Spacing.one,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.three,
    borderRadius: Spacing.three,
  },
  stack: {
    gap: Spacing.two,
    alignItems: 'flex-start',
  },
  loadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  pressed: {
    opacity: 0.7,
  },
});
