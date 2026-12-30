import { router, useLocalSearchParams } from 'expo-router';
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
  Screen,
  Spinner,
} from '@/components/ui';
import { useSession } from '@/features/auth/session-context';
import {
  RemoteStateView,
  RetryButton,
  SignInLink,
  StatusMessage,
} from '@/features/learning/components/remote-state-view';
import { canSubmit, countsFor } from '@/features/practice/attempt-state';
import { PracticeQuestionCard } from '@/features/practice/components/practice-question-card';
import { PracticeResultView } from '@/features/practice/components/practice-result-view';
import { usePracticeAttempt, usePracticeSet } from '@/features/practice/hooks';
import { useTheme } from '@/hooks/use-theme';
import { useTranslation } from '@/i18n';
import { spacing } from '@/theme';

const PagerButton = ({
  label,
  disabled,
  onPress,
}: {
  label: string;
  disabled: boolean;
  onPress: () => void;
}) => (
  <Button
    label={label}
    variant="secondary"
    disabled={disabled}
    onPress={onPress}
    style={styles.pagerButton}
  />
);

const PracticeAttemptScreen = () => {
  const { practiceSetId } = useLocalSearchParams<{ practiceSetId: string }>();
  const { state: sessionState } = useSession();
  const practiceSet = usePracticeSet(practiceSetId);
  const readySet = practiceSet.state.status === 'ready' ? practiceSet.state.data : null;
  const attempt = usePracticeAttempt(readySet);
  const [index, setIndex] = useState(0);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const theme = useTheme();
  const { t } = useTranslation('app');
  const { t: tCommon } = useTranslation('common');

  if (sessionState.status === 'loading') {
    return (
      <Screen>
        <Spinner label={t('session.restoring')} />
      </Screen>
    );
  }

  if (sessionState.status === 'signed-out') {
    return (
      <Screen>
        <Card style={styles.noticeCard}>
          <EmptyState
            icon={<Icon name="lock" size={40} tintColor={theme.mutedForeground} />}
            title={sessionState.expired ? t('session.expiredTitle') : t('session.signedOutTitle')}
            description={t('practice.signedOut')}
          />
          <SignInLink label={sessionState.expired ? t('session.expiredSignInAgain') : tCommon('auth.login')} />
        </Card>
      </Screen>
    );
  }

  if (sessionState.status === 'error') {
    return (
      <Screen>
        <ErrorState title={t('session.restoreErrorTitle')} message={sessionState.message} />
      </Screen>
    );
  }

  return (
    <Screen>
      <RemoteStateView
        state={practiceSet.state}
        onRetry={practiceSet.reload}
        emptyMessage={t('practice.emptySet')}>
        {(set) => {
          if (attempt.loading) {
            return <Spinner label={t('practice.opening')} />;
          }

          if (attempt.loadError !== null) {
            return (
              <View style={styles.stack}>
                <StatusMessage title={t('practice.openErrorTitle')} detail={attempt.loadError} />
                <RetryButton onRetry={attempt.reload} />
              </View>
            );
          }

          if (attempt.state.status === 'completed') {
            return <PracticeResultView result={attempt.state.result} />;
          }

          if (attempt.state.status === 'not-started' || set.questions.length === 0) {
            return <Spinner label={t('practice.preparing')} />;
          }

          const currentIndex = Math.min(index, set.questions.length - 1);
          const question = set.questions[currentIndex];
          const answer = attempt.state.answers[question.id] ?? null;
          const counts = countsFor(attempt.state);
          const submitting = attempt.state.status === 'submitting';
          const draftText =
            drafts[question.id] ??
            (answer !== null && answer.value.kind === 'text' ? answer.value.text : '');
          const submittable = canSubmit(attempt.state);

          return (
            <View style={styles.stack}>
              <View style={styles.header}>
                <ThemedText type="title">{set.title}</ThemedText>
                <View style={styles.metaRow}>
                  <Badge variant="secondary">
                    {t('practice.questionProgress', {
                      current: currentIndex + 1,
                      total: set.questions.length,
                    })}
                  </Badge>
                  <Badge variant="success">{t('practice.saved', { n: counts.saved })}</Badge>
                  {counts.failed > 0 ? (
                    <Badge variant="destructive">
                      {t('practice.notSaved', { n: counts.failed })}
                    </Badge>
                  ) : null}
                </View>
              </View>

              <PracticeQuestionCard
                question={question}
                answer={answer}
                draftText={draftText}
                onChangeDraftText={(text) =>
                  setDrafts((current) => ({ ...current, [question.id]: text }))
                }
                onSelectChoice={(choiceId) =>
                  attempt.answer(question.id, { kind: 'choice', choiceId })
                }
                onSaveText={() => {
                  const text = draftText.trim();
                  if (text.length > 0) attempt.answer(question.id, { kind: 'text', text });
                }}
                onRetry={() => attempt.retry(question.id)}
              />

              <View style={styles.pager}>
                <PagerButton
                  label={tCommon('common.back')}
                  disabled={currentIndex === 0 || submitting}
                  onPress={() => setIndex(Math.max(0, currentIndex - 1))}
                />
                <PagerButton
                  label={tCommon('common.next')}
                  disabled={currentIndex >= set.questions.length - 1 || submitting}
                  onPress={() => setIndex(Math.min(set.questions.length - 1, currentIndex + 1))}
                />
              </View>

              {attempt.state.error === null ? null : (
                <StatusMessage title={t('practice.submitErrorTitle')} detail={attempt.state.error} />
              )}

              <Button
                label={submitting ? t('practice.submitting') : t('practice.finish')}
                loading={submitting}
                disabled={!submittable || submitting}
                fullWidth
                size="lg"
                onPress={attempt.submit}
              />

              {!submittable && !submitting ? (
                <ThemedText type="caption" themeColor="mutedForeground">
                  {counts.failed > 0 ? t('practice.failedHint') : t('practice.savingHint')}
                </ThemedText>
              ) : null}
            </View>
          );
        }}
      </RemoteStateView>
    </Screen>
  );
};

const styles = StyleSheet.create({
  stack: {
    gap: spacing.xxl,
  },
  header: {
    gap: spacing.sm,
  },
  metaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  pager: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  pagerButton: {
    flex: 1,
  },
  noticeCard: {
    alignItems: 'center',
    paddingVertical: spacing.md,
    gap: spacing.sm,
  },
});

export default PracticeAttemptScreen;
