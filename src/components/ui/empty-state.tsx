import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { useTheme } from '@/hooks/use-theme';
import { radii, spacing } from '@/theme';

import { Button } from './button';
import { Icon } from './icon';

export type EmptyStateProps = {
  /** Optional icon override; defaults to the inbox glyph. */
  icon?: ReactNode;
  title: string;
  description?: string;
  action?: {
    label: string;
    onPress: () => void;
  };
};

/** Mirrors the web client's EmptyState (shared/ui/EmptyState.tsx). */
export const EmptyState = ({ icon, title, description, action }: EmptyStateProps) => {
  const theme = useTheme();

  return (
    <View style={styles.container}>
      <View style={[styles.iconCircle, { backgroundColor: theme.muted }]}>
        {icon ?? <Icon name="inbox" size={40} tintColor={theme.mutedForeground} />}
      </View>
      <ThemedText type="subheading" style={styles.centered}>
        {title}
      </ThemedText>
      {description === undefined ? null : (
        <ThemedText type="label" themeColor="mutedForeground" style={[styles.centered, styles.description]}>
          {description}
        </ThemedText>
      )}
      {action === undefined ? null : (
        <Button
          label={action.label}
          variant="outline"
          onPress={action.onPress}
          style={styles.action}
        />
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.xxl,
    paddingVertical: spacing.giant,
  },
  iconCircle: {
    width: 72,
    height: 72,
    borderRadius: radii.full,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.lg,
  },
  centered: {
    textAlign: 'center',
  },
  description: {
    maxWidth: 360,
    marginTop: spacing.xs,
  },
  action: {
    marginTop: spacing.lg,
  },
});
