import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { useTheme } from '@/hooks/use-theme';
import { radii, spacing } from '@/theme';

import { Button } from './button';
import { Card } from './card';
import { Icon } from './icon';

export type ErrorStateProps = {
  title?: string;
  message?: string;
  onRetry?: () => void;
  retryLabel?: string;
};

export const ErrorState = ({
  title = 'Something went wrong',
  message,
  onRetry,
  retryLabel = 'Try again',
}: ErrorStateProps) => {
  const theme = useTheme();

  return (
    <Card style={styles.card}>
      <View style={[styles.iconCircle, { backgroundColor: theme.accentRedSoft }]}>
        <Icon name="error" size={24} tintColor={theme.destructive} />
      </View>
      <ThemedText type="subheading">{title}</ThemedText>
      {message === undefined ? null : (
        <ThemedText type="label" themeColor="mutedForeground">
          {message}
        </ThemedText>
      )}
      {onRetry === undefined ? null : (
        <Button label={retryLabel} variant="outline" onPress={onRetry} style={styles.action} />
      )}
    </Card>
  );
};

const styles = StyleSheet.create({
  card: {
    alignItems: 'flex-start',
    gap: spacing.sm,
    padding: spacing.xl,
  },
  iconCircle: {
    width: 48,
    height: 48,
    borderRadius: radii.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  action: {
    marginTop: spacing.xs,
  },
});
