import { router } from 'expo-router';
import { useCallback } from 'react';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  Icon,
  Screen,
  Spinner,
} from '@/components/ui';
import { useSession } from '@/features/auth/session-context';
import { RemoteStateView } from '@/features/learning/components/remote-state-view';
import { useRemote } from '@/features/learning/hooks';
import { useTheme } from '@/hooks/use-theme';
import { useTranslation } from '@/i18n';
import { radii, spacing } from '@/theme';

import { fetchQuizById } from '../api';

type IntroContentProps = {
  quizId: string;
  title: string;
  quizType: string;
  questionCount: number;
  onStart: () => void;
};

const IntroContent = ({
  quizId,
  title,
  quizType,
  questionCount,
  onStart,
}: IntroContentProps) => {
  const theme = useTheme();
  const { t } = useTranslation('quiz');
  const rawList = t('QuizIntro.instructionsList', { returnObjects: true });
  const list = Array.isArray(rawList) ? (rawList as string[]) : [];
  const firstInstruction =
    quizType === 'TRUE_FALSE'
      ? t('QuizIntro.firstInstructionsList_TRUE_FALSE')
      : t('QuizIntro.firstInstructionsList_FORMULA');
  const instructions = [firstInstruction, ...list];

  const stats = [
    {
      key: 'questions',
      value: String(questionCount || '-'),
      label: t('Quiz.questionNumber'),
      hint: '',
      icon: 'quiz' as const,
      color: theme.primary,
      soft: theme.accentBlueSoft,
    },
    {
      key: 'time',
      value: t('Quiz.noTimeLimit'),
      label: t('Quiz.timeRemaining'),
      hint: '',
      icon: 'timer' as const,
      color: theme.accentGreen,
      soft: theme.accentGreenSoft,
    },
    {
      key: 'feedback',
      value: t('Quiz.instantFeedback'),
      label: t('Quiz.instantFeedbackDesc'),
      hint: '',
      icon: 'insights' as const,
      color: theme.accentYellow,
      soft: theme.accentYellowSoft,
    },
  ];

  return (
    <View style={styles.container}>
      <View style={styles.hero}>
        <View style={[styles.heroIcon, { backgroundColor: theme.primary }]}>
          <Icon name="school" size={30} tintColor={theme.primaryForeground} />
        </View>
        <ThemedText type="title" style={styles.center}>
          {title || t('QuizIntro.title')}
        </ThemedText>
        <ThemedText type="label" themeColor="mutedForeground" style={styles.center}>
          {t('QuizIntro.description')}
        </ThemedText>
      </View>

      <View style={styles.stats}>
        {stats.map((stat) => (
          <Card
            key={stat.key}
            style={[styles.statCard, { backgroundColor: stat.soft, borderColor: stat.soft }]}>
            <View style={[styles.statIcon, { backgroundColor: stat.color }]}>
              <Icon name={stat.icon} size={18} tintColor={theme.primaryForeground} />
            </View>
            <ThemedText type="subheading" style={styles.center} numberOfLines={2}>
              {stat.value}
            </ThemedText>
            <ThemedText
              type="caption"
              themeColor="mutedForeground"
              style={styles.center}
              numberOfLines={3}>
              {stat.label}
            </ThemedText>
          </Card>
        ))}
      </View>

      <Card style={styles.card}>
        <View style={styles.cardHeader}>
          <View style={[styles.smallIcon, { backgroundColor: theme.accentBlueSoft }]}>
            <Icon name="checkCircle" size={16} tintColor={theme.primary} />
          </View>
          <ThemedText type="labelStrong">{t('QuizIntro.instructions')}</ThemedText>
        </View>
        <View style={styles.list}>
          {instructions.map((item, index) => (
            <View key={`${index}-${item.slice(0, 12)}`} style={styles.listRow}>
              <View style={[styles.numberChip, { backgroundColor: theme.muted, borderColor: theme.border }]}>
                <ThemedText type="caption" themeColor="mutedForeground">
                  {index + 1}
                </ThemedText>
              </View>
              <ThemedText type="label" themeColor="mutedForeground" style={styles.flex}>
                {item}
              </ThemedText>
            </View>
          ))}
        </View>
      </Card>

      <Card style={[styles.rememberCard, { backgroundColor: theme.accentYellowSoft, borderColor: theme.accentYellowSoft }]}>
        <View style={styles.rememberRow}>
          <View style={[styles.smallIcon, { backgroundColor: theme.accentYellow }]}>
            <Icon name="info" size={16} tintColor={theme.primaryForeground} />
          </View>
          <ThemedText type="label" style={styles.flex}>
            <ThemedText type="labelStrong">{t('Quiz.remember')}</ThemedText> {t('Quiz.rememberNote')}
          </ThemedText>
        </View>
      </Card>

      <Button
        label={t('Quiz.startQuiz')}
        size="lg"
        fullWidth
        disabled={!quizId}
        onPress={onStart}
      />

      <ThemedText type="caption" themeColor="mutedForeground" style={styles.center}>
        {t('Quiz.footerTip')}
      </ThemedText>
    </View>
  );
};

const SignedOutCard = () => {
  const theme = useTheme();
  const { t } = useTranslation('common');
  return (
    <Card style={styles.signedOutCard}>
      <EmptyState
        icon={<Icon name="lock" size={40} tintColor={theme.mutedForeground} />}
        title={t('error.unauthorized')}
      />
      <Button label={t('auth.login')} fullWidth onPress={() => router.push('/sign-in' as never)} />
    </Card>
  );
};

export const QuizIntroScreen = ({ quizId }: { quizId: string }) => {
  const { state: sessionState } = useSession();
  const { t } = useTranslation('quiz');
  const { t: tCommon } = useTranslation('common');
  const load = useCallback((token: string) => fetchQuizById(quizId, token), [quizId]);
  const remote = useRemote(load);

  if (sessionState.status === 'loading') {
    return (
      <Screen>
        <Spinner label={tCommon('common.loading')} />
      </Screen>
    );
  }

  if (sessionState.status === 'error') {
    return (
      <Screen>
        <ErrorState title={tCommon('common.error')} message={sessionState.message} />
      </Screen>
    );
  }

  if (sessionState.status !== 'ready') {
    return (
      <Screen>
        <SignedOutCard />
      </Screen>
    );
  }

  return (
    <Screen>
      <RemoteStateView
        state={remote.state}
        onRetry={remote.reload}
        emptyMessage={t('QuizIntro.notFound')}>
        {(quiz) => {
          if (quiz.questions.length === 0) {
            return (
              <ErrorState
                title={t('Quiz.noQuestionsTitle')}
                message={t('Quiz.noQuestionsDescription')}
              />
            );
          }
          return (
            <IntroContent
              quizId={quizId}
              title={quiz.title}
              quizType={quiz.quizType}
              questionCount={quiz.questions.length}
              onStart={() =>
                router.push({ pathname: '/quiz/tf/[quizId]/take', params: { quizId } } as never)
              }
            />
          );
        }}
      </RemoteStateView>
    </Screen>
  );
};

const styles = StyleSheet.create({
  container: {
    gap: spacing.xl,
    width: '100%',
    maxWidth: 600,
    alignSelf: 'center',
  },
  hero: {
    alignItems: 'center',
    gap: spacing.sm,
    paddingTop: spacing.md,
  },
  heroIcon: {
    width: 64,
    height: 64,
    borderRadius: radii.xl,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.xs,
  },
  center: {
    textAlign: 'center',
  },
  stats: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  statCard: {
    flex: 1,
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.xs,
    paddingVertical: spacing.md,
    borderRadius: radii.lg,
  },
  statIcon: {
    width: 38,
    height: 38,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  card: {
    padding: spacing.lg,
    gap: spacing.md,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  smallIcon: {
    width: 30,
    height: 30,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  list: {
    gap: spacing.sm,
  },
  listRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
  },
  numberChip: {
    width: 24,
    height: 24,
    borderRadius: radii.sm,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  flex: {
    flex: 1,
  },
  rememberCard: {
    padding: spacing.md,
  },
  rememberRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
  },
  signedOutCard: {
    padding: spacing.lg,
    gap: spacing.sm,
  },
});
