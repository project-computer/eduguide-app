import { Link } from 'expo-router';
import { Pressable, ScrollView, StyleSheet } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { RemoteStateView } from '@/features/learning/components/remote-state-view';
import { useExaminations } from '@/features/examination/hooks';
import type { ExaminationAvailability } from '@/features/examination/types';

const AVAILABILITY_LABEL: Record<ExaminationAvailability, string> = {
  available: 'Available now',
  upcoming: 'Not open yet',
  closed: 'Closed',
};

const ExaminationsScreen = () => {
  const examinations = useExaminations();

  return (
    <ThemedView style={styles.container}>
      <ScrollView contentContainerStyle={styles.content}>
        <RemoteStateView
          state={examinations.state}
          onRetry={examinations.reload}
          emptyMessage="No examinations are assigned to this account.">
          {(items) => (
            <ThemedView style={styles.list}>
              {items.map((examination) => (
                <Link
                  key={examination.id}
                  href={{
                    pathname: '/examination/[examinationId]',
                    params: { examinationId: examination.id },
                  }}
                  asChild>
                  <Pressable style={({ pressed }) => (pressed ? styles.pressed : undefined)}>
                    <ThemedView type="backgroundElement" style={styles.card}>
                      <ThemedText type="smallBold">{examination.title}</ThemedText>
                      {examination.description === null ? null : (
                        <ThemedText type="small" themeColor="textSecondary">
                          {examination.description}
                        </ThemedText>
                      )}
                      <ThemedText type="small" themeColor="textSecondary">
                        {examination.questionCount} question
                        {examination.questionCount === 1 ? '' : 's'}
                        {examination.durationMinutes === null
                          ? ''
                          : ` · ${examination.durationMinutes} min`}
                        {` · ${AVAILABILITY_LABEL[examination.availability]}`}
                      </ThemedText>
                    </ThemedView>
                  </Pressable>
                </Link>
              ))}
            </ThemedView>
          )}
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

export default ExaminationsScreen;
