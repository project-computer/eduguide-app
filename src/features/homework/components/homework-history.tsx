import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Badge, Button, Card, EmptyState, Icon } from '@/components/ui';
import { useTheme } from '@/hooks/use-theme';
import { useTranslation } from '@/i18n';
import { spacing } from '@/theme';

import { openExamResult } from '../navigation';
import type { HomeworkHistoryItem } from '../types';

const formatDate = (iso: string): string => {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString('th-TH');
};

export const HomeworkHistoryList = ({
  history,
  onOpenSolutions,
}: {
  history: HomeworkHistoryItem[];
  onOpenSolutions: (attemptId: string) => void;
}) => {
  const theme = useTheme();
  const { t } = useTranslation('subExamHistory');
  const { t: tMobile } = useTranslation('mobileLearn');

  if (history.length === 0) {
    return (
      <EmptyState
        icon={<Icon name="assignment" size={40} tintColor={theme.mutedForeground} />}
        title={t('empty')}
      />
    );
  }

  return (
    <View style={styles.list}>
      {history.map((item) => {
        const scoreColor =
          item.scorePercentage >= 70
            ? theme.doneForeground
            : item.scorePercentage >= 50
              ? theme.retryStrong
              : theme.destructive;
        const date = formatDate(item.startedAt);
        return (
          <Card key={item.attemptId} style={styles.card}>
            <View style={styles.topRow}>
              <View style={styles.flex}>
                <View style={styles.titleRow}>
                  <ThemedText type="labelStrong" numberOfLines={2} style={styles.title}>
                    {item.quizTitle || tMobile('homework.attemptTitle')}
                  </ThemedText>
                  <ThemedText type="caption" themeColor="mutedForeground">
                    #{item.attemptNumber}
                  </ThemedText>
                </View>
                <ThemedText type="caption" themeColor="mutedForeground">
                  {[
                    date,
                    t('correct', { correct: item.correctAnswers, total: item.totalQuestions }),
                    item.performanceLevel ? t('grade', { level: item.performanceLevel }) : '',
                  ]
                    .filter((part) => part.length > 0)
                    .join(' · ')}
                </ThemedText>
              </View>
              <View style={styles.scoreBlock}>
                <ThemedText type="subheading" style={{ color: scoreColor }}>
                  {item.scorePercentage.toFixed(0)}%
                </ThemedText>
                {item.isBestAttempt ? (
                  <Badge variant="success">{t('best')}</Badge>
                ) : null}
              </View>
            </View>
            <View style={styles.actions}>
              <Button
                label={tMobile('homework.viewResult')}
                size="sm"
                onPress={() => openExamResult(item.attemptId)}
              />
              <Button
                label={tMobile('homework.viewSolutions')}
                size="sm"
                variant="outline"
                onPress={() => onOpenSolutions(item.attemptId)}
              />
            </View>
          </Card>
        );
      })}
    </View>
  );
};

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  list: {
    gap: spacing.sm,
  },
  card: {
    padding: spacing.md,
    gap: spacing.sm,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  title: {
    flexShrink: 1,
  },
  scoreBlock: {
    alignItems: 'flex-end',
    gap: spacing.xxs,
  },
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
});
