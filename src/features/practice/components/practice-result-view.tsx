import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Badge, Button, Card, PageHeader } from '@/components/ui';
import { StatusMessage } from '@/features/learning/components/remote-state-view';
import { useTheme } from '@/hooks/use-theme';
import { useTranslation } from '@/i18n';
import { spacing } from '@/theme';

import type { PracticeResult } from '../api/types';

export const PracticeResultView = ({ result }: { result: PracticeResult | null }) => {
  const theme = useTheme();
  const { t } = useTranslation('app');

  if (result === null) {
    return (
      <StatusMessage
        title={t('practice.noResultTitle')}
        detail={t('practice.noResultDetail')}
      />
    );
  }

  return (
    <View style={styles.stack}>
      <PageHeader
        title={t('practice.completedTitle')}
        description={t('practice.completedDescription')}
        icon="checkCircle"
        actions={<Badge variant="success">{t('practice.submitted')}</Badge>}
      />
      <Card style={styles.card}>
        <ThemedText type="overline" themeColor="mutedForeground">
          {t('practice.score')}
        </ThemedText>
        <ThemedText type="display" style={{ color: theme.primary }}>
          {result.score} / {result.maxScore}
        </ThemedText>
        <ThemedText type="label" themeColor="mutedForeground">
          {t('practice.correctOf', {
            correct: result.correctCount,
            total: result.questionCount,
          })}
        </ThemedText>
        <ThemedText type="caption" themeColor="mutedForeground">
          {t('practice.completedAt', {
            date: new Date(result.completedAt).toLocaleString('th-TH'),
          })}
        </ThemedText>
      </Card>
      <Button
        label={t('practice.backToSets')}
        variant="secondary"
        onPress={() => router.push('/practice')}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  stack: {
    gap: spacing.xxl,
  },
  card: {
    gap: spacing.xs,
    padding: spacing.xl,
  },
});
