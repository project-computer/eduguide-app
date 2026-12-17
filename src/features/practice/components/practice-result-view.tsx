import { Link } from 'expo-router';
import { Pressable, StyleSheet } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { StatusMessage } from '@/features/learning/components/remote-state-view';

import type { PracticeResult } from '../api/types';

export const PracticeResultView = ({ result }: { result: PracticeResult | null }) => {
  if (result === null) {
    return (
      <StatusMessage
        title="Attempt submitted"
        detail="The LMS did not return a result for this attempt."
      />
    );
  }

  return (
    <ThemedView style={styles.stack}>
      <ThemedText type="subtitle">Practice complete</ThemedText>
      <ThemedView type="backgroundElement" style={styles.card}>
        <ThemedText type="smallBold">Your result from the LMS</ThemedText>
        <ThemedText type="subtitle">
          {result.score} / {result.maxScore}
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          {result.correctCount} of {result.questionCount} questions correct
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          Completed {new Date(result.completedAt).toLocaleString()}
        </ThemedText>
      </ThemedView>
      <Link href="/practice" asChild>
        <Pressable style={({ pressed }) => (pressed ? styles.pressed : undefined)}>
          <ThemedText type="linkPrimary">Back to practice sets</ThemedText>
        </Pressable>
      </Link>
    </ThemedView>
  );
};

const styles = StyleSheet.create({
  stack: {
    gap: Spacing.three,
    alignItems: 'flex-start',
  },
  card: {
    alignSelf: 'stretch',
    gap: Spacing.one,
    padding: Spacing.three,
    borderRadius: Spacing.three,
  },
  pressed: {
    opacity: 0.7,
  },
});
