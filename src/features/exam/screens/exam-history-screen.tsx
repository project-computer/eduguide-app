import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  Icon,
  PageHeader,
  Screen,
  Spinner,
} from '@/components/ui';
import { useTheme } from '@/hooks/use-theme';
import { useTranslation } from '@/i18n';
import { radii, spacing } from '@/theme';

import { ExamAuthBoundary } from '../components/exam-auth-boundary';
import { formatThaiDate } from '../format';
import { useExamHistoryList } from '../hooks';
import type { ExamHistoryItem } from '../types';

export const ExamHistoryScreen = ({ quizId }: { quizId: string }) => {
  const { t } = useTranslation('mobileExam');
  if (!quizId) {
    return (
      <Screen>
        <EmptyState title={t('history.emptyQuiz')} />
      </Screen>
    );
  }
  return (
    <ExamAuthBoundary>
      <ExamHistoryView key={quizId} quizId={quizId} />
    </ExamAuthBoundary>
  );
};

const HistoryCard = ({
  item,
  onPress,
}: {
  item: ExamHistoryItem;
  onPress: () => void;
}) => {
  const { t } = useTranslation('exam');
  const { t: tMobile } = useTranslation('mobileExam');
  const theme = useTheme();
  const scoreColorValue =
    item.scorePercentage >= 70
      ? theme.doneForeground
      : item.scorePercentage >= 50
        ? theme.retryForeground
        : theme.wrongForeground;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${t('history.attemptNumber', { number: item.attemptNumber })} · ${Math.round(item.scorePercentage)}%`}
      onPress={onPress}
      style={({ pressed }) => [pressed && styles.pressed]}>
      <Card style={styles.card}>
        <View style={styles.cardTop}>
          <ThemedText type="labelStrong" style={styles.attemptTitle}>
            {t('history.attemptNumber', { number: item.attemptNumber })}
          </ThemedText>
          <ThemedText type="subheading" style={{ color: scoreColorValue }}>
            {Math.round(item.scorePercentage)}%
          </ThemedText>
        </View>
        <ThemedText type="caption" themeColor="mutedForeground">
          {tMobile('history.attemptMeta', {
            date: formatThaiDate(item.startedAt),
            correct: item.correctAnswers,
            total: item.totalQuestions,
          })}
          {item.performanceLevel ? ` · ${t('history.grade', { level: item.performanceLevel })}` : ''}
        </ThemedText>
        <View style={styles.badges}>
          {item.isBestAttempt ? <Badge variant="success">{t('history.best')}</Badge> : null}
          {item.isBaseline ? <Badge variant="info">{t('history.baseline')}</Badge> : null}
          {item.hasFile ? <Badge variant="outline">{t('history.file')}</Badge> : null}
        </View>
        <View style={styles.cardFooter}>
          <ThemedText type="labelStrong" style={{ color: theme.primary }}>
            {tMobile('history.open')}
          </ThemedText>
          <Icon name="chevronRight" size={14} tintColor={theme.primary} />
        </View>
      </Card>
    </Pressable>
  );
};

const ExamHistoryView = ({ quizId }: { quizId: string }) => {
  const { t } = useTranslation('exam');
  const { t: tMobile } = useTranslation('mobileExam');
  const historyRes = useExamHistoryList(quizId);

  return (
    <Screen>
      <PageHeader
        title={t('history.title')}
        description={tMobile('history.description')}
        icon="assignment"
      />
      <Button
        label={tMobile('history.retake')}
        variant="outline"
        onPress={() => router.push(`/exam/${quizId}` as never)}
        style={styles.selfStart}
      />
      {historyRes.state.status === 'loading' ? (
        <Spinner label={t('history.loading')} />
      ) : historyRes.state.status === 'error' ? (
        <ErrorState
          title={tMobile('common.loadFailed')}
          message={historyRes.state.message}
          onRetry={historyRes.reload}
          retryLabel={tMobile('common.retry')}
        />
      ) : historyRes.state.status === 'ready' && historyRes.state.data.length > 0 ? (
        <View style={styles.list}>
          {historyRes.state.data
            .slice()
            .sort((a, b) => b.attemptNumber - a.attemptNumber)
            .map((item) => (
              <HistoryCard
                key={item.attemptId}
                item={item}
                onPress={() => router.push(`/exam/result/${item.attemptId}` as never)}
              />
            ))}
        </View>
      ) : historyRes.state.status === 'signed-out' || historyRes.state.status === 'expired' ? (
        <EmptyState title={t('history.noAttempts')} />
      ) : (
        <EmptyState title={t('history.noAttempts')} />
      )}
    </Screen>
  );
};

const styles = StyleSheet.create({
  selfStart: {
    alignSelf: 'flex-start',
  },
  list: {
    gap: spacing.md,
  },
  card: {
    gap: spacing.sm,
    padding: spacing.lg,
  },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  attemptTitle: {
    flex: 1,
  },
  badges: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  cardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    alignSelf: 'flex-end',
  },
  pressed: {
    opacity: 0.75,
  },
});
