import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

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
import { useSession } from '@/features/auth/session-context';
import { describeError } from '@/features/learning/api/client';
import { useTheme } from '@/hooks/use-theme';
import { useTranslation } from '@/i18n';
import { radii, spacing } from '@/theme';

import { requireExamApi } from '../api';
import { ExamAuthBoundary } from '../components/exam-auth-boundary';
import { setPendingAttempt } from '../handoff';
import { useMockExamsData } from '../hooks';
import type { MockExamSummary } from '../types';

export const MockExamScreen = () => (
  <ExamAuthBoundary>
    <MockExamView />
  </ExamAuthBoundary>
);

const QUICK_START_ID = '__quick__';

const MockExamCard = ({
  exam,
  busyId,
  onStart,
}: {
  exam: MockExamSummary;
  busyId: string | null;
  onStart: (id: string) => void;
}) => {
  const { t } = useTranslation('mobileExam');
  const theme = useTheme();
  const busy = busyId === exam.id;
  const anyBusy = busyId !== null;
  const minutes = exam.timeLimit;

  return (
    <Card style={[styles.card, !exam.isActive && styles.inactive]}>
      <View style={styles.cardHeader}>
        <View style={[styles.iconChip, { backgroundColor: theme.accentPurpleSoft }]}>
          <Icon name="assignment" size={20} tintColor={theme.accentPurple} />
        </View>
        <View style={styles.cardTitleBlock}>
          <ThemedText type="labelStrong" style={styles.cardTitle}>
            {exam.title}
          </ThemedText>
          {exam.quizType ? (
            <ThemedText type="caption" themeColor="mutedForeground">
              {exam.quizType}
            </ThemedText>
          ) : null}
        </View>
        {!exam.isActive ? <Badge variant="secondary">{t('mock.inactive')}</Badge> : null}
      </View>

      <View style={styles.metaRow}>
        <View style={styles.metaItem}>
          <Icon name="quiz" size={14} tintColor={theme.mutedForeground} />
          <ThemedText type="caption" themeColor="mutedForeground">
            {t('mock.questions', { n: exam.totalQuestions })}
          </ThemedText>
        </View>
        <View style={styles.metaItem}>
          <Icon name="timer" size={14} tintColor={theme.mutedForeground} />
          <ThemedText type="caption" themeColor="mutedForeground">
            {exam.hasTimeLimit && minutes ? t('mock.minutes', { n: minutes }) : t('mock.noTimeLimit')}
          </ThemedText>
        </View>
        {exam.passingScore !== undefined && exam.passingScore !== null ? (
          <View style={styles.metaItem}>
            <Icon name="trophy" size={14} tintColor={theme.mutedForeground} />
            <ThemedText type="caption" themeColor="mutedForeground">
              {t('mock.passing', { n: Math.round(exam.passingScore) })}
            </ThemedText>
          </View>
        ) : null}
        {exam.requiresFile ? (
          <Badge variant="outline">{t('mock.requiresFile')}</Badge>
        ) : null}
      </View>

      <Button
        label={busy ? t('mock.starting') : t('mock.start')}
        onPress={() => onStart(exam.id)}
        disabled={anyBusy}
        loading={busy}
        fullWidth
        style={styles.startButton}
      />
    </Card>
  );
};

const MockExamView = () => {
  const { t } = useTranslation('mobileExam');
  const { t: tExam } = useTranslation('exam');
  const { session } = useSession();
  const theme = useTheme();
  const token = session?.token ?? null;
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const mocks = useMockExamsData();

  const start = async (id: string): Promise<void> => {
    if (!token || busyId !== null) return;
    setBusyId(id);
    setError(null);
    try {
      const api = requireExamApi();
      // Quick start uses POST /exams/mock/start; a card starts that mock quiz.
      const data =
        id === QUICK_START_ID ? await api.startMockExam(token) : await api.startExam(token, id);
      setPendingAttempt(data);
      router.push(`/exam/${data.quizId}` as never);
    } catch (err) {
      setError(describeError(err));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <Screen>
      <PageHeader
        title={tExam('mockExam.title')}
        description={t('mock.description')}
        icon="assignment"
      />

      {error ? (
        <View
          accessibilityRole="alert"
          style={[
            styles.errorBanner,
            { backgroundColor: theme.accentRedSoft, borderColor: theme.wrongBorder },
          ]}>
          <ThemedText type="label" style={{ color: theme.destructive }}>
            {t('mock.startFailed')} · {error}
          </ThemedText>
        </View>
      ) : null}

      <Button
        label={busyId === QUICK_START_ID ? tExam('mockExam.starting') : tExam('mockExam.quickStart')}
        onPress={() => {
          void start(QUICK_START_ID);
        }}
        disabled={busyId !== null}
        loading={busyId === QUICK_START_ID}
        size="lg"
        fullWidth
      />

      {mocks.state.status === 'loading' ? (
        <Spinner />
      ) : mocks.state.status === 'error' ? (
        <ErrorState
          title={t('common.loadFailed')}
          message={mocks.state.message}
          onRetry={mocks.reload}
          retryLabel={t('common.retry')}
        />
      ) : mocks.state.status === 'ready' && mocks.state.data.length > 0 ? (
        <View style={styles.list}>
          {mocks.state.data.map((exam) => (
            <MockExamCard
              key={exam.id}
              exam={exam}
              busyId={busyId}
              onStart={(id) => {
                void start(id);
              }}
            />
          ))}
        </View>
      ) : (
        <EmptyState
          icon={<Icon name="quiz" size={40} tintColor={theme.mutedForeground} />}
          title={t('mock.empty')}
        />
      )}
    </Screen>
  );
};

const styles = StyleSheet.create({
  list: {
    gap: spacing.md,
  },
  card: {
    gap: spacing.md,
    padding: spacing.lg,
  },
  inactive: {
    opacity: 0.65,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  iconChip: {
    width: 40,
    height: 40,
    borderRadius: radii.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardTitleBlock: {
    flex: 1,
    gap: 2,
  },
  cardTitle: {
    fontSize: 16,
    lineHeight: 22,
  },
  metaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing.md,
  },
  metaItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xxs,
  },
  startButton: {
    minHeight: 46,
  },
  errorBanner: {
    borderRadius: radii.xl,
    borderWidth: 1,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
});
