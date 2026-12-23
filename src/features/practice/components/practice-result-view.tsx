import { Link } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Badge, Button, Card, PageHeader } from '@/components/ui';
import { StatusMessage } from '@/features/learning/components/remote-state-view';
import { useTheme } from '@/hooks/use-theme';
import { spacing } from '@/theme';

import type { PracticeResult } from '../api/types';

export const PracticeResultView = ({ result }: { result: PracticeResult | null }) => {
  const theme = useTheme();

  if (result === null) {
    return (
      <StatusMessage
        title="Attempt submitted"
        detail="The LMS did not return a result for this attempt."
      />
    );
  }

  return (
    <View style={styles.stack}>
      <PageHeader
        title="Practice complete"
        description="Your result from the LMS"
        icon="checkCircle"
        actions={<Badge variant="success">Submitted</Badge>}
      />
      <Card style={styles.card}>
        <ThemedText type="overline" themeColor="mutedForeground">
          SCORE
        </ThemedText>
        <ThemedText type="display" style={{ color: theme.primary }}>
          {result.score} / {result.maxScore}
        </ThemedText>
        <ThemedText type="label" themeColor="mutedForeground">
          {result.correctCount} of {result.questionCount} questions correct
        </ThemedText>
        <ThemedText type="caption" themeColor="mutedForeground">
          Completed {new Date(result.completedAt).toLocaleString()}
        </ThemedText>
      </Card>
      <Link href="/practice" asChild>
        <Button label="Back to practice sets" variant="secondary" />
      </Link>
    </View>
  );
};

const styles = StyleSheet.create({
  stack: {
    gap: spacing.xxl,
  },
  card: {
    gap: spacing.xs,
    padding: spacing.xl,
  },
});
