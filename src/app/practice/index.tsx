import { Link } from 'expo-router';
import { Pressable, ScrollView, StyleSheet } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useSession } from '@/features/auth/session-context';
import {
  RemoteStateView,
  SignInLink,
  StatusMessage,
} from '@/features/learning/components/remote-state-view';
import { usePracticeSets } from '@/features/practice/hooks';

const PracticeScreen = () => {
  const { state: sessionState } = useSession();
  const practiceSets = usePracticeSets();

  return (
    <ThemedView style={styles.container}>
      <ScrollView contentContainerStyle={styles.content}>
        {sessionState.status === 'loading' ? (
          <StatusMessage title="Restoring your session…" />
        ) : null}

        {sessionState.status === 'signed-out' ? (
          <ThemedView style={styles.stack}>
            <StatusMessage
              title={sessionState.expired ? 'Your session expired' : 'You are signed out'}
              detail="Sign in to see the practice sets your account can access."
            />
            <SignInLink />
          </ThemedView>
        ) : null}

        {sessionState.status === 'error' ? (
          <StatusMessage title="Could not restore your session" detail={sessionState.message} />
        ) : null}

        {sessionState.status === 'ready' ? (
          <ThemedView style={styles.stack}>
            <ThemedText type="subtitle">Practice</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              Low-stakes rehearsal before an exam. The LMS grades these attempts.
            </ThemedText>

            <RemoteStateView
              state={practiceSets.state}
              onRetry={practiceSets.reload}
              emptyMessage="No practice sets are available for this account.">
              {(sets) => (
                <ThemedView style={styles.list}>
                  {sets.map((set) => (
                    <Link
                      key={set.id}
                      href={{
                        pathname: '/practice/[practiceSetId]',
                        params: { practiceSetId: set.id },
                      }}
                      asChild>
                      <Pressable style={({ pressed }) => (pressed ? styles.pressed : undefined)}>
                        <ThemedView type="backgroundElement" style={styles.card}>
                          <ThemedText type="smallBold">{set.title}</ThemedText>
                          {set.description === null ? null : (
                            <ThemedText type="small" themeColor="textSecondary">
                              {set.description}
                            </ThemedText>
                          )}
                          <ThemedText type="small" themeColor="textSecondary">
                            {set.questionCount} {set.questionCount === 1 ? 'question' : 'questions'}
                          </ThemedText>
                        </ThemedView>
                      </Pressable>
                    </Link>
                  ))}
                </ThemedView>
              )}
            </RemoteStateView>
          </ThemedView>
        ) : null}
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
  list: {
    gap: Spacing.two,
  },
  card: {
    gap: Spacing.one,
    padding: Spacing.three,
    borderRadius: Spacing.three,
  },
  pressed: {
    opacity: 0.7,
  },
});

export default PracticeScreen;
