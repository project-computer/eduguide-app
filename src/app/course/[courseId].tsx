import { Link, useLocalSearchParams } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import {
  Badge,
  Card,
  ErrorState,
  Icon,
  PageHeader,
  Screen,
  Spinner,
} from '@/components/ui';
import type { LessonSummary } from '@/features/learning/api/types';
import { RemoteStateView } from '@/features/learning/components/remote-state-view';
import { useCourse, useLessons, type RemoteResource } from '@/features/learning/hooks';
import { useBreakpoint } from '@/hooks/use-breakpoint';
import { useTheme } from '@/hooks/use-theme';
import { isTablet } from '@/theme/responsive';
import { radii, spacing } from '@/theme';

const LessonList = ({
  moduleId,
  lessons,
}: {
  moduleId: string;
  lessons: RemoteResource<LessonSummary[]>;
}) => {
  const { state } = lessons;
  const theme = useTheme();

  if (state.status === 'ready') {
    const moduleLessons = state.data.filter((lesson) => lesson.moduleId === moduleId);
    if (moduleLessons.length === 0) {
      return (
        <ThemedText type="caption" themeColor="mutedForeground">
          No lessons in this module yet.
        </ThemedText>
      );
    }
    return (
      <View style={styles.lessonList}>
        {moduleLessons.map((lesson, index) => (
          <Link
            key={lesson.id}
            href={{ pathname: '/lesson/[lessonId]', params: { lessonId: lesson.id } }}
            asChild>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={lesson.title}
              style={({ pressed }) => [
                styles.lessonRow,
                { borderColor: theme.border },
                pressed && styles.pressed,
              ]}>
              <View style={[styles.lessonIndex, { backgroundColor: theme.muted }]}>
                <ThemedText type="caption" themeColor="mutedForeground">
                  {index + 1}
                </ThemedText>
              </View>
              <ThemedText type="label" style={styles.flex} numberOfLines={2}>
                {lesson.title}
              </ThemedText>
              <Icon name="chevronRight" size={16} tintColor={theme.mutedForeground} />
            </Pressable>
          </Link>
        ))}
      </View>
    );
  }

  if (state.status === 'loading') {
    return <Spinner label="Loading lessons…" />;
  }

  if (state.status === 'error') {
    return (
      <ErrorState
        title="Could not load lessons"
        message={state.message}
        onRetry={lessons.reload}
      />
    );
  }

  if (state.status === 'empty') {
    return (
      <ThemedText type="caption" themeColor="mutedForeground">
        No lessons yet.
      </ThemedText>
    );
  }

  return (
    <ThemedText type="caption" themeColor="mutedForeground">
      Sign in to see lessons.
    </ThemedText>
  );
};

const CourseScreen = () => {
  const { courseId } = useLocalSearchParams<{ courseId: string }>();
  const course = useCourse(courseId);
  const lessons = useLessons(courseId);
  const breakpoint = useBreakpoint();
  const tablet = isTablet(breakpoint);

  return (
    <Screen>
      <RemoteStateView
        state={course.state}
        onRetry={course.reload}
        emptyMessage="This course has no content yet.">
        {(detail) => (
          <View style={styles.stack}>
            <PageHeader
              title={detail.title}
              description={detail.summary ?? undefined}
              icon="book"
              actions={<Badge variant="secondary">{detail.modules.length} modules</Badge>}
            />

            {detail.modules.length === 0 ? (
              <ThemedText type="label" themeColor="mutedForeground">
                This course has no modules yet.
              </ThemedText>
            ) : (
              <View style={[styles.moduleGrid, tablet && styles.moduleGridTablet]}>
                {detail.modules.map((module) => (
                  <Card key={module.id} style={[styles.moduleCard, tablet && styles.moduleCardTablet]}>
                    <ThemedText type="subheading">{module.title}</ThemedText>
                    <LessonList moduleId={module.id} lessons={lessons} />
                  </Card>
                ))}
              </View>
            )}
          </View>
        )}
      </RemoteStateView>
    </Screen>
  );
};

const styles = StyleSheet.create({
  stack: {
    gap: spacing.xxl,
  },
  moduleGrid: {
    gap: spacing.lg,
  },
  moduleGridTablet: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  moduleCard: {
    gap: spacing.md,
    padding: spacing.lg,
  },
  moduleCardTablet: {
    flexBasis: '48%',
    flexGrow: 1,
  },
  lessonList: {
    gap: spacing.xs,
  },
  lessonRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 44,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: radii.md,
    borderWidth: StyleSheet.hairlineWidth,
  },
  lessonIndex: {
    width: 28,
    height: 28,
    borderRadius: radii.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  flex: {
    flex: 1,
  },
  pressed: {
    opacity: 0.7,
  },
});

export default CourseScreen;
