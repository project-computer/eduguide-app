import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import {
  Badge,
  Card,
  EmptyState,
  ErrorState,
  Icon,
  PageHeader,
  Screen,
  Spinner,
  type BadgeVariant,
} from '@/components/ui';
import { useSession } from '@/features/auth/session-context';
import { getExaminationDatabase } from '@/features/examination/database';
import { SignInLink } from '@/features/learning/components/remote-state-view';
import type { AttemptResult } from '@/features/examination/types';
import { describeError } from '@/features/learning/api/client';
import { requireExaminationApi } from '@/features/examination/runtime';
import {
  getAttempt,
  recordAttemptResult,
} from '@/features/examination/repositories/attempt-repository';
import { useTheme } from '@/hooks/use-theme';
import { useTranslation } from '@/i18n';
import { radii, spacing } from '@/theme';

type ResultState =
  | { status: 'loading' }
  | { status: 'signed-out' }
  | { status: 'missing' }
  | { status: 'error'; message: string }
  | { status: 'ready'; result: AttemptResult };

const STATUS_VARIANT: Record<AttemptResult['status'], BadgeVariant> = {
  submitted: 'success',
  pending_grading: 'warning',
  expired: 'destructive',
  invalid: 'destructive',
};

const ResultView = ({ result }: { result: AttemptResult }) => {
  const theme = useTheme();
  const { t } = useTranslation('app');
  const honest = result.status !== 'submitted' && result.status !== 'pending_grading';

  return (
    <View style={styles.stack}>
      <PageHeader
        title={t(`exam.result.${result.status}`)}
        icon={honest ? 'error' : 'checkCircle'}
        description={t('exam.result.description')}
        actions={<Badge variant={STATUS_VARIANT[result.status]}>{t(`exam.result.${result.status}`)}</Badge>}
      />

      {result.score === null || result.maxScore === null ? null : (
        <Card style={styles.scoreCard}>
          <ThemedText type="overline" themeColor="mutedForeground">
            {t('exam.result.score')}
          </ThemedText>
          <ThemedText
            type="display"
            style={{ color: honest ? theme.destructive : theme.primary }}>
            {result.score} / {result.maxScore}
          </ThemedText>
          {result.passed === null ? null : (
            <Badge variant={result.passed ? 'success' : 'destructive'}>
              {result.passed ? t('exam.result.passed') : t('exam.result.notPassed')}
            </Badge>
          )}
        </Card>
      )}

      {result.message === null ? null : (
        <Card style={styles.messageCard}>
          <ThemedText type="label">{result.message}</ThemedText>
        </Card>
      )}

      <View style={styles.timestamps}>
        <ThemedText type="caption" themeColor="mutedForeground">
          {result.submittedAt === null
            ? t('exam.result.noSubmittedAt')
            : t('exam.result.submittedAt', { date: result.submittedAt })}
        </ThemedText>
        <ThemedText type="caption" themeColor="mutedForeground">
          {t('exam.result.receivedAt', { date: result.serverTime })}
        </ThemedText>
      </View>
    </View>
  );
};

const ResultScreen = () => {
  const { attemptId } = useLocalSearchParams<{ attemptId: string }>();
  const { session } = useSession();
  const [state, setState] = useState<ResultState>({ status: 'loading' });
  const theme = useTheme();
  const { t } = useTranslation('app');

  useEffect(() => {
    if (session === null) {
      setState({ status: 'signed-out' });
      return undefined;
    }
    let cancelled = false;

    const load = async (): Promise<void> => {
      const db = await getExaminationDatabase();
      const attempt = await getAttempt(db, session.user.id, attemptId);
      if (cancelled) return;
      if (attempt === null) {
        setState({ status: 'missing' });
        return;
      }
      if (attempt.result !== null) {
        setState({ status: 'ready', result: attempt.result });
        return;
      }
      try {
        const result = await requireExaminationApi().fetchAttemptResult(session.token, attemptId);
        await recordAttemptResult(db, session.user.id, attemptId, result, Date.now());
        if (!cancelled) setState({ status: 'ready', result });
      } catch (caught) {
        if (!cancelled) setState({ status: 'error', message: describeError(caught) });
      }
    };

    setState({ status: 'loading' });
    load().catch((caught: unknown) => {
      if (!cancelled) setState({ status: 'error', message: describeError(caught) });
    });

    return () => {
      cancelled = true;
    };
  }, [attemptId, session]);

  return (
    <Screen>
      {state.status === 'loading' ? <Spinner label={t('exam.result.loading')} /> : null}
      {state.status === 'signed-out' ? (
        <Card style={styles.noticeCard}>
          <EmptyState
            icon={<Icon name="lock" size={40} tintColor={theme.mutedForeground} />}
            title={t('session.signedOutTitle')}
            description={t('exam.result.signedOut')}
          />
          <SignInLink />
        </Card>
      ) : null}
      {state.status === 'missing' ? (
        <EmptyState
          icon={<Icon name="search" size={40} tintColor={theme.mutedForeground} />}
          title={t('exam.result.notFoundTitle')}
          description={t('exam.result.notFoundDescription')}
        />
      ) : null}
      {state.status === 'error' ? (
        <ErrorState title={t('exam.result.loadErrorTitle')} message={state.message} />
      ) : null}
      {state.status === 'ready' ? <ResultView result={state.result} /> : null}
    </Screen>
  );
};

const styles = StyleSheet.create({
  stack: {
    gap: spacing.xxl,
  },
  scoreCard: {
    gap: spacing.xs,
    padding: spacing.xl,
  },
  messageCard: {
    padding: spacing.lg,
  },
  timestamps: {
    gap: spacing.xxs,
  },
  noticeCard: {
    alignItems: 'center',
    paddingVertical: spacing.md,
    gap: spacing.sm,
    borderRadius: radii.lg,
  },
});

export default ResultScreen;
