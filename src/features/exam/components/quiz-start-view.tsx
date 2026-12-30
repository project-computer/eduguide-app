import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Button, Card, Icon } from '@/components/ui';
import { useTheme } from '@/hooks/use-theme';
import { useTranslation } from '@/i18n';
import { radii, spacing } from '@/theme';

import { formatThaiDayMonth } from '../format';
import { useExamHistoryList, useQuizInfo } from '../hooks';

export type QuizStartViewProps = {
  quizId: string;
  title?: string;
  totalQuestions?: number;
  timeLimit?: number | null;
  onStart: () => void;
  starting: boolean;
  error: string | null;
  /** The resumed attempt was expired and handing it in failed. */
  closingFailed: boolean;
  onRetryClose: () => void;
};

type Fact = { label: string; value: string };

/**
 * Pre-exam screen, ported from the web `QuizStart`: title, facts (questions /
 * minutes / pass mark) from `GET /exams/{quizId}/info`, what to know before
 * starting and the student's completed attempts.
 */
export const QuizStartView = ({
  quizId,
  title,
  totalQuestions,
  timeLimit,
  onStart,
  starting,
  error,
  closingFailed,
  onRetryClose,
}: QuizStartViewProps) => {
  const { t } = useTranslation('quizPages');
  const { t: tExam } = useTranslation('exam');
  const { t: tMobile } = useTranslation('mobileExam');
  const theme = useTheme();

  const infoRes = useQuizInfo(quizId);
  const historyRes = useExamHistoryList(quizId);
  const info = infoRes.state.status === 'ready' ? infoRes.state.data : null;

  const heading = title ?? (info?.title || tExam('startScreen.badge'));
  const minutes: number | null | undefined = info
    ? info.timeLimit
    : totalQuestions !== undefined
      ? timeLimit
      : undefined;

  let facts: Fact[] | null = null;
  if (info) {
    facts = [
      { label: t('start.questions'), value: String(info.totalQuestions) },
      {
        label: minutes === null ? t('start.noClock') : t('start.minutes'),
        value: minutes === null ? '–' : String(minutes),
      },
      { label: t('start.pass'), value: `${Math.round(info.passingScore)}%` },
    ];
  } else if (totalQuestions !== undefined) {
    facts = [
      { label: t('start.questions'), value: String(totalQuestions) },
      {
        label: t('start.minutes'),
        value: minutes === undefined || minutes === null ? '–' : String(minutes),
      },
    ];
  }

  const bullets = [
    tMobile('start.pencil'),
    ...(minutes !== null && minutes !== undefined ? [t('start.clock')] : []),
    t('start.again'),
  ];

  const past =
    historyRes.state.status === 'ready'
      ? historyRes.state.data
          .filter((h) => h.status === 'COMPLETED')
          .sort((a, b) => b.attemptNumber - a.attemptNumber)
          .slice(0, 5)
      : [];
  const passMark = info ? info.passingScore : null;

  const startLabel = starting
    ? t('start.preparing')
    : minutes === null || minutes === undefined
      ? t('start.go')
      : t('start.goTimed', { minutes });

  return (
    <View style={styles.root}>
      <View style={styles.header}>
        <ThemedText type="title" accessibilityRole="header">
          {heading}
        </ThemedText>
        <ThemedText type="body" themeColor="mutedForeground">
          {tExam('startScreen.subtitle')}
        </ThemedText>
      </View>

      {facts ? (
        <View style={styles.facts}>
          {facts.map((fact) => (
            <View
              key={fact.label}
              style={[
                styles.fact,
                { backgroundColor: theme.card, borderColor: theme.line },
              ]}>
              <ThemedText style={styles.factValue}>{fact.value}</ThemedText>
              <ThemedText type="caption" themeColor="mutedForeground">
                {fact.label}
              </ThemedText>
            </View>
          ))}
        </View>
      ) : infoRes.state.status === 'error' ? (
        <ThemedText type="label" style={{ color: theme.destructive }}>
          {t('loadFailed')}
        </ThemedText>
      ) : null}

      <View
        style={[
          styles.beforeCard,
          { backgroundColor: theme.star, borderColor: theme.starBorder },
        ]}>
        <ThemedText type="labelStrong">{t('start.before')}</ThemedText>
        {bullets.map((bullet) => (
          <View key={bullet} style={styles.bulletRow}>
            <ThemedText type="label" style={{ color: theme.starForeground }}>
              ·
            </ThemedText>
            <ThemedText type="label" style={[styles.bulletText, { color: theme.starForeground }]}>
              {bullet}
            </ThemedText>
          </View>
        ))}
      </View>

      {closingFailed ? (
        <Card style={[styles.notice, { backgroundColor: theme.warningSoft, borderColor: theme.starBorder }]}>
          <ThemedText type="label" style={{ color: theme.foreground }}>
            {tMobile('start.expiredTitle')}
          </ThemedText>
          <Button
            label={tMobile('start.expiredRetry')}
            variant="outline"
            size="sm"
            onPress={onRetryClose}
            style={styles.selfStart}
          />
        </Card>
      ) : null}

      {error ? (
        <ThemedText type="label" accessibilityRole="alert" style={{ color: theme.destructive }}>
          {error}
        </ThemedText>
      ) : null}

      <Button
        label={startLabel}
        onPress={onStart}
        disabled={starting || infoRes.state.status === 'loading'}
        loading={starting}
        size="lg"
        fullWidth
        style={styles.startButton}
      />

      {past.length > 0 ? (
        <View style={styles.past}>
          <ThemedText type="subheading">{t('start.past')}</ThemedText>
          {past.map((attempt) => {
            const passed = passMark !== null && attempt.scorePercentage >= passMark;
            return (
              <Pressable
                key={attempt.attemptId}
                accessibilityRole="button"
                onPress={() => router.push(`/exam/result/${attempt.attemptId}` as never)}
                style={({ pressed }) => [
                  styles.pastRow,
                  { backgroundColor: theme.card, borderColor: theme.line },
                  pressed && styles.pressed,
                ]}>
                <View style={styles.pastText}>
                  <ThemedText type="labelStrong">
                    {t('start.attempt', {
                      n: attempt.attemptNumber,
                      day: formatThaiDayMonth(attempt.startedAt),
                    })}
                  </ThemedText>
                  <ThemedText
                    type="caption"
                    style={{
                      color: passed ? theme.doneForeground : theme.mutedForeground,
                    }}>
                    {t('start.score', {
                      correct: attempt.correctAnswers,
                      total: attempt.totalQuestions,
                    })}
                    {passMark !== null ? ` · ${t(passed ? 'passed' : 'notPassed')}` : ''}
                  </ThemedText>
                </View>
                <View style={styles.pastOpen}>
                  <ThemedText type="labelStrong" style={{ color: theme.primary }}>
                    {t('start.open')}
                  </ThemedText>
                  <Icon name="chevronRight" size={14} tintColor={theme.primary} />
                </View>
              </Pressable>
            );
          })}
        </View>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  root: {
    gap: spacing.lg,
  },
  header: {
    gap: spacing.xs,
  },
  facts: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  fact: {
    flexGrow: 1,
    flexBasis: 96,
    gap: spacing.xxs,
    borderRadius: radii.xl,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
  },
  factValue: {
    fontSize: 24,
    lineHeight: 30,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  beforeCard: {
    gap: spacing.sm,
    borderRadius: radii.xl,
    borderWidth: 1,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  bulletRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    alignItems: 'flex-start',
  },
  bulletText: {
    flex: 1,
  },
  notice: {
    gap: spacing.sm,
    padding: spacing.lg,
  },
  selfStart: {
    alignSelf: 'flex-start',
  },
  startButton: {
    minHeight: 52,
  },
  past: {
    gap: spacing.sm,
  },
  pastRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    minHeight: 56,
    borderRadius: radii.xl,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  pastText: {
    flex: 1,
    gap: 2,
  },
  pastOpen: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    flexShrink: 1,
  },
  pressed: {
    opacity: 0.7,
  },
});
