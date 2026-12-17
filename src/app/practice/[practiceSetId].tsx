import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useSession } from '@/features/auth/session-context';
import {
  LoadingMessage,
  RemoteStateView,
  RetryButton,
  SignInLink,
  StatusMessage,
} from '@/features/learning/components/remote-state-view';
import { canSubmit, countsFor } from '@/features/practice/attempt-state';
import { PracticeQuestionCard } from '@/features/practice/components/practice-question-card';
import { PracticeResultView } from '@/features/practice/components/practice-result-view';
import { usePracticeAttempt, usePracticeSet } from '@/features/practice/hooks';

const PagerButton = ({
  label,
  disabled,
  onPress,
}: {
  label: string;
  disabled: boolean;
  onPress: () => void;
}) => (
  <Pressable
    disabled={disabled}
    onPress={onPress}
    style={({ pressed }) => [styles.pagerButton, (disabled || pressed) && styles.dimmed]}>
    <ThemedView type="backgroundElement" style={styles.pagerButtonInner}>
      <ThemedText type="smallBold">{label}</ThemedText>
    </ThemedView>
  </Pressable>
);

const PracticeAttemptScreen = () => {
  const { practiceSetId } = useLocalSearchParams<{ practiceSetId: string }>();
  const { state: sessionState } = useSession();
  const practiceSet = usePracticeSet(practiceSetId);
  const readySet = practiceSet.state.status === 'ready' ? practiceSet.state.data : null;
  const attempt = usePracticeAttempt(readySet);
  const [index, setIndex] = useState(0);
  const [drafts, setDrafts] = useState<Record<string, string>>({});

  if (sessionState.status === 'loading') {
    return (
      <ThemedView style={styles.container}>
        <ThemedView style={styles.content}>
          <StatusMessage title="Restoring your session…" />
        </ThemedView>
      </ThemedView>
    );
  }

  if (sessionState.status === 'signed-out') {
    return (
      <ThemedView style={styles.container}>
        <ThemedView style={styles.content}>
          <StatusMessage
            title={sessionState.expired ? 'Your session expired' : 'You are signed out'}
            detail="Sign in to continue this practice attempt."
          />
          <SignInLink label={sessionState.expired ? 'Sign in again' : 'Sign in'} />
        </ThemedView>
      </ThemedView>
    );
  }

  if (sessionState.status === 'error') {
    return (
      <ThemedView style={styles.container}>
        <ThemedView style={styles.content}>
          <StatusMessage title="Could not restore your session" detail={sessionState.message} />
        </ThemedView>
      </ThemedView>
    );
  }

  return (
    <ThemedView style={styles.container}>
      <ScrollView contentContainerStyle={styles.content}>
        <RemoteStateView
          state={practiceSet.state}
          onRetry={practiceSet.reload}
          emptyMessage="This practice set has no questions yet.">
          {(set) => {
            if (attempt.loading) {
              return <LoadingMessage label="Opening your practice attempt…" />;
            }

            if (attempt.loadError !== null) {
              return (
                <ThemedView style={styles.stack}>
                  <StatusMessage title="Could not open this attempt" detail={attempt.loadError} />
                  <RetryButton onRetry={attempt.reload} />
                </ThemedView>
              );
            }

            if (attempt.state.status === 'completed') {
              return <PracticeResultView result={attempt.state.result} />;
            }

            if (attempt.state.status === 'not-started' || set.questions.length === 0) {
              return <LoadingMessage label="Preparing your questions…" />;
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
              <ThemedView style={styles.stack}>
                <ThemedText type="subtitle">{set.title}</ThemedText>
                <ThemedText type="small" themeColor="textSecondary">
                  Question {currentIndex + 1} of {set.questions.length} · {counts.saved} saved
                  {counts.failed > 0 ? ` · ${counts.failed} not saved` : ''}
                </ThemedText>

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

                <ThemedView style={styles.pager}>
                  <PagerButton
                    label="Previous"
                    disabled={currentIndex === 0 || submitting}
                    onPress={() => setIndex(Math.max(0, currentIndex - 1))}
                  />
                  <PagerButton
                    label="Next"
                    disabled={currentIndex >= set.questions.length - 1 || submitting}
                    onPress={() =>
                      setIndex(Math.min(set.questions.length - 1, currentIndex + 1))
                    }
                  />
                </ThemedView>

                {attempt.state.error === null ? null : (
                  <StatusMessage
                    title="Could not submit the attempt"
                    detail={attempt.state.error}
                  />
                )}

                <Pressable
                  disabled={!submittable || submitting}
                  onPress={attempt.submit}
                  style={({ pressed }) =>
                    !submittable || submitting || pressed ? styles.dimmed : undefined
                  }>
                  <ThemedView type="backgroundSelected" style={styles.submitButton}>
                    <ThemedText type="smallBold">
                      {submitting ? 'Submitting…' : 'Finish attempt'}
                    </ThemedText>
                  </ThemedView>
                </Pressable>

                {!submittable && !submitting ? (
                  <ThemedText type="small" themeColor="textSecondary">
                    {counts.failed > 0
                      ? 'Some answers are not saved. Try them again before finishing.'
                      : 'Answers are still saving. You can finish once every answer is saved.'}
                  </ThemedText>
                ) : null}
              </ThemedView>
            );
          }}
        </RemoteStateView>
      </ScrollView>
    </ThemedView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    padding: Spacing.four,
    gap: Spacing.three,
    maxWidth: 720,
    width: '100%',
    alignSelf: 'center',
  },
  stack: {
    gap: Spacing.three,
  },
  pager: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  pagerButton: {
    flex: 1,
  },
  pagerButtonInner: {
    alignItems: 'center',
    borderRadius: Spacing.two,
    paddingVertical: Spacing.two,
  },
  submitButton: {
    alignItems: 'center',
    borderRadius: Spacing.two,
    paddingVertical: Spacing.three,
  },
  dimmed: {
    opacity: 0.5,
  },
});

export default PracticeAttemptScreen;
