import { useLocalSearchParams } from 'expo-router';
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

  if (sessionState.status === 'loading') {
    return (
      <Screen>
        <Spinner label="Restoring your session…" />
      </Screen>
    );
  }

  if (sessionState.status === 'signed-out') {
    return (
      <Screen>
        <Card style={styles.noticeCard}>
          <EmptyState
            icon={<Icon name="lock" size={30} tintColor={theme.mutedForeground} />}
            title={sessionState.expired ? 'Your session expired' : 'You are signed out'}
            description="Sign in to continue this practice attempt."
          />
          <SignInLink label={sessionState.expired ? 'Sign in again' : 'Sign in'} />
        </Card>
      </Screen>
    );
  }

  if (sessionState.status === 'error') {
    return (
      <Screen>
        <ErrorState title="Could not restore your session" message={sessionState.message} />
      </Screen>
    );
  }

  return (
    <Screen>
      <RemoteStateView
        state={practiceSet.state}
        onRetry={practiceSet.reload}
        emptyMessage="This practice set has no questions yet.">
        {(set) => {
          if (attempt.loading) {
            return <Spinner label="Opening your practice attempt…" />;
          }

          if (attempt.loadError !== null) {
            return (
              <View style={styles.stack}>
                <StatusMessage title="Could not open this attempt" detail={attempt.loadError} />
                <RetryButton onRetry={attempt.reload} />
              </View>
            );
          }

          if (attempt.state.status === 'completed') {
            return <PracticeResultView result={attempt.state.result} />;
          }

          if (attempt.state.status === 'not-started' || set.questions.length === 0) {
            return <Spinner label="Preparing your questions…" />;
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
                    Question {currentIndex + 1} of {set.questions.length}
                  </Badge>
                  <Badge variant="success">{counts.saved} saved</Badge>
                  {counts.failed > 0 ? (
                    <Badge variant="destructive">{counts.failed} not saved</Badge>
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
                  label="Previous"
                  disabled={currentIndex === 0 || submitting}
                  onPress={() => setIndex(Math.max(0, currentIndex - 1))}
                />
                <PagerButton
                  label="Next"
                  disabled={currentIndex >= set.questions.length - 1 || submitting}
                  onPress={() => setIndex(Math.min(set.questions.length - 1, currentIndex + 1))}
                />
              </View>

              {attempt.state.error === null ? null : (
                <StatusMessage title="Could not submit the attempt" detail={attempt.state.error} />
              )}

              <Button
                label={submitting ? 'Submitting…' : 'Finish attempt'}
                loading={submitting}
                disabled={!submittable || submitting}
                fullWidth
                size="lg"
                onPress={attempt.submit}
              />

              {!submittable && !submitting ? (
                <ThemedText type="caption" themeColor="mutedForeground">
                  {counts.failed > 0
                    ? 'Some answers are not saved. Try them again before finishing.'
                    : 'Answers are still saving. You can finish once every answer is saved.'}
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
