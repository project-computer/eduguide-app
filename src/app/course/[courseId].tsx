import { Link, useLocalSearchParams } from 'expo-router';
import { Pressable, ScrollView, StyleSheet } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import type { LessonSummary } from '@/features/learning/api/types';
import {
  RemoteStateView,
  RetryButton,
} from '@/features/learning/components/remote-state-view';
import { useCourse, useLessons, type RemoteResource } from '@/features/learning/hooks';

const LessonList = ({
  moduleId,
  lessons,
}: {
  moduleId: string;
  lessons: RemoteResource<LessonSummary[]>;
}) => {
  const { state } = lessons;

  if (state.status === 'ready') {
    const moduleLessons = state.data.filter((lesson) => lesson.moduleId === moduleId);
    if (moduleLessons.length === 0) {
      return (
        <ThemedText type="small" themeColor="textSecondary">
          No lessons in this module yet.
        </ThemedText>
      );
    }
    return (
      <ThemedView style={styles.lessonList}>
        {moduleLessons.map((lesson) => (
          <Link
            key={lesson.id}
            href={{ pathname: '/lesson/[lessonId]', params: { lessonId: lesson.id } }}
            asChild>
            <Pressable style={({ pressed }) => (pressed ? styles.pressed : undefined)}>
              <ThemedView type="backgroundSelected" style={styles.lessonRow}>
                <ThemedText type="small">{lesson.title}</ThemedText>
              </ThemedView>
            </Pressable>
          </Link>
        ))}
      </ThemedView>
    );
  }

  if (state.status === 'loading') {
    return (
      <ThemedText type="small" themeColor="textSecondary">
        Loading lessons…
      </ThemedText>
    );
  }

  if (state.status === 'error') {
    return (
      <ThemedView style={styles.stack}>
        <ThemedText type="small" themeColor="textSecondary">
          {state.message}
        </ThemedText>
        <RetryButton onRetry={lessons.reload} />
      </ThemedView>
    );
  }

  if (state.status === 'empty') {
    return (
      <ThemedText type="small" themeColor="textSecondary">
        No lessons yet.
      </ThemedText>
    );
  }

  return (
    <ThemedText type="small" themeColor="textSecondary">
      Sign in to see lessons.
    </ThemedText>
  );
};

const CourseScreen = () => {
  const { courseId } = useLocalSearchParams<{ courseId: string }>();
  const course = useCourse(courseId);
  const lessons = useLessons(courseId);

  return (
    <ThemedView style={styles.container}>
      <ScrollView contentContainerStyle={styles.content}>
        <RemoteStateView
          state={course.state}
          onRetry={course.reload}
          emptyMessage="This course has no content yet.">
          {(detail) => (
            <ThemedView style={styles.stack}>
              <ThemedText type="subtitle">{detail.title}</ThemedText>
              {detail.summary === null ? null : (
                <ThemedText type="small" themeColor="textSecondary">
                  {detail.summary}
                </ThemedText>
              )}

              {detail.modules.length === 0 ? (
                <ThemedText type="small" themeColor="textSecondary">
                  This course has no modules yet.
                </ThemedText>
              ) : (
                detail.modules.map((module) => (
                  <ThemedView key={module.id} type="backgroundElement" style={styles.moduleCard}>
                    <ThemedText type="smallBold">{module.title}</ThemedText>
                    <LessonList moduleId={module.id} lessons={lessons} />
                  </ThemedView>
                ))
              )}
            </ThemedView>
          )}
        </RemoteStateView>
      </ScrollView>
    </ThemedView>
  );
}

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
  moduleCard: {
    gap: Spacing.two,
    padding: Spacing.three,
    borderRadius: Spacing.three,
  },
  lessonList: {
    gap: Spacing.one,
  },
  lessonRow: {
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    borderRadius: Spacing.two,
  },
  pressed: {
    opacity: 0.7,
  },
});

export default CourseScreen;
