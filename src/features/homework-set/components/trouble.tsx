import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Button, Card, ErrorState, Icon } from '@/components/ui';
import { isApiError } from '@/features/learning/api/client';
import { useTheme } from '@/hooks/use-theme';
import { useTranslation } from '@/i18n';
import { radii, spacing } from '@/theme';

import { replacePath } from '../navigation';
import { setPath } from '../paths';

/** 403/404 is the server saying the set has not opened yet. */
export const TroubleView = ({
  error,
  onRetry,
  setId,
}: {
  error: unknown;
  onRetry: () => void;
  setId?: string;
}) => {
  const theme = useTheme();
  const { t } = useTranslation('homeworkSet');
  const { t: tCommon } = useTranslation('common');
  const locked = isApiError(error) && (error.status === 403 || error.status === 404);

  if (locked && setId) {
    return (
      <Card style={styles.card}>
        <View style={styles.titleRow}>
          <Icon name="lock" size={20} tintColor={theme.foreground} />
          <ThemedText type="subheading" style={styles.flex}>
            {t('notYet')}
          </ThemedText>
        </View>
        <Button
          label={t('toSet')}
          onPress={() => replacePath(setPath(setId))}
          fullWidth
        />
      </Card>
    );
  }

  return (
    <ErrorState
      title={t(locked ? 'notYet' : 'loadFailed')}
      message={isApiError(error) ? error.message : undefined}
      onRetry={onRetry}
      retryLabel={t('reload')}
    />
  );
};

export const ActionFailed = ({ show }: { show: boolean }) => {
  const { t } = useTranslation('homeworkSet');
  const theme = useTheme();
  if (!show) return null;
  return (
    <ThemedText type="label" style={{ color: theme.destructive }}>
      {t('actionFailed')}
    </ThemedText>
  );
};

const styles = StyleSheet.create({
  card: {
    padding: spacing.lg,
    gap: spacing.md,
    borderRadius: radii.xl,
  },
  flex: {
    flex: 1,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
});
