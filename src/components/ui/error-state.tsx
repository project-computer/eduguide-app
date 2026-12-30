import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { useTheme } from '@/hooks/use-theme';
import { useTranslation } from '@/i18n';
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
  title,
  message,
  onRetry,
  retryLabel,
}: ErrorStateProps) => {
  const theme = useTheme();
  const { t } = useTranslation('app');
  const { t: tCommon } = useTranslation('common');
  const resolvedTitle = title ?? tCommon('common.error');
  const resolvedRetry = retryLabel ?? t('common.tryAgain');

  return (
    <Card style={styles.card}>
      <View style={[styles.iconCircle, { backgroundColor: theme.accentRedSoft }]}>
        <Icon name="error" size={24} tintColor={theme.destructive} />
      </View>
      <ThemedText type="subheading">{resolvedTitle}</ThemedText>
      {message === undefined ? null : (
        <ThemedText type="label" themeColor="mutedForeground">
          {message}
        </ThemedText>
      )}
      {onRetry === undefined ? null : (
        <Button label={resolvedRetry} variant="outline" onPress={onRetry} style={styles.action} />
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
