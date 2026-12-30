import { Image } from 'expo-image';
import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  Icon,
  PageHeader,
  ProgressBar,
  Screen,
  Spinner,
} from '@/components/ui';
import { useSession } from '@/features/auth/session-context';
import { useEnrolledCourses } from '@/features/courses/hooks';
import { RemoteStateView } from '@/features/learning/components/remote-state-view';
import { useBreakpoint } from '@/hooks/use-breakpoint';
import { useTheme } from '@/hooks/use-theme';
import { useTranslation } from '@/i18n';
import { fontFamilies, spacing } from '@/theme';
import { isTablet } from '@/theme/responsive';

/** Status pill from the web client's CourseCard (soft tinted, rounded-md). */
const StatusPill = ({
  completed,
  started,
  label,
}: {
  completed: boolean;
  started: boolean;
  label: string;
}) => {
  const theme = useTheme();
  const palette = completed
    ? { background: theme.accentGreenSoft, foreground: theme.accentGreen }
    : started
      ? { background: theme.accentBlueSoft, foreground: theme.accentBlue }
      : { background: theme.muted, foreground: theme.mutedForeground };

  return (
    <View
      style={[
        styles.pill,
        {
          backgroundColor: palette.background,
          borderColor: completed || started ? palette.background : theme.border,
        },
      ]}>
      {completed ? <Icon name="check" size={10} tintColor={palette.foreground} /> : null}
      <ThemedText style={[styles.pillText, { color: palette.foreground }]}>{label}</ThemedText>
    </View>
  );
};

const CoursesScreen = () => {
  const { state } = useSession();
  const courses = useEnrolledCourses();
  const theme = useTheme();
  const breakpoint = useBreakpoint();
  const tablet = isTablet(breakpoint);
  const { t } = useTranslation('app');
  const { t: tCourseCard } = useTranslation('courseCard');
  const { t: tCommon } = useTranslation('common');

  const statusLabel = (status: string, percent: number): string => {
    if (status === 'COMPLETED' || percent >= 100) return tCourseCard('courseCompleted');
    if (status === 'NOT_STARTED' || percent === 0) return tCourseCard('notStarted');
    return tCourseCard('courseInProgress');
  };

  return (
    <Screen>
      <PageHeader title={t('courses.title')} description={t('courses.description')} icon="book" />

      {state.status === 'loading' ? <Spinner label={t('session.restoring')} /> : null}

      {state.status === 'signed-out' ? (
        <Card style={styles.noticeCard}>
          <EmptyState
            icon={<Icon name="lock" size={40} tintColor={theme.mutedForeground} />}
            title={state.expired ? t('session.expiredTitle') : t('session.signedOutTitle')}
            description={t('session.signedOutCourses')}
          />
          <Button label={tCommon('auth.login')} fullWidth onPress={() => router.push('/sign-in')} />
        </Card>
      ) : null}

      {state.status === 'error' ? (
        <ErrorState title={t('session.restoreErrorTitle')} message={state.message} />
      ) : null}

      {state.status === 'ready' ? (
        <RemoteStateView state={courses.state} onRetry={courses.reload} emptyMessage={t('courses.empty')}>
          {(items) => (
            <View style={styles.grid}>
              {items.map((course) => {
                const percent = Math.round(course.completionPercentage);
                const completed = course.status === 'COMPLETED' || percent >= 100;
                const notStarted = !completed && (course.status === 'NOT_STARTED' || percent === 0);
                return (
                  <Pressable
                    key={course.courseId}
                    accessibilityRole="button"
                    accessibilityLabel={course.name}
                    onPress={() => {
                      router.push({
                        pathname: '/course/[courseId]',
                        params: { courseId: course.courseId },
                      });
                    }}
                    style={({ pressed }) => [
                      styles.gridItem,
                      tablet && styles.gridItemTablet,
                      pressed && styles.pressed,
                    ]}>
                    <Card style={styles.courseCard}>
                      <View style={[styles.cover, { backgroundColor: theme.muted, borderColor: theme.border }]}>
                        {course.coverImageUrl === null ? (
                          <Icon name="book" size={32} tintColor={theme.mutedForeground} />
                        ) : (
                          <Image
                            source={{ uri: course.coverImageUrl }}
                            style={styles.coverImage}
                            contentFit="cover"
                            accessibilityLabel={course.name}
                          />
                        )}
                      </View>
                      <View style={styles.courseBody}>
                        <View style={styles.titleRow}>
                          <ThemedText type="labelStrong" style={styles.flex} numberOfLines={2}>
                            {course.name}
                          </ThemedText>
                          <Icon name="chevronRight" size={14} tintColor={theme.mutedForeground} />
                        </View>
                        <View style={styles.progressBlock}>
                          <ProgressBar
                            value={course.completionPercentage}
                            height={6}
                            trackColor={theme.muted}
                            fillColor={completed ? theme.accentGreen : theme.accentBlue}
                            accessibilityLabel={t('courses.progressLabel', { name: course.name })}
                          />
                          <View style={styles.progressMeta}>
                            <StatusPill
                              completed={completed}
                              started={!notStarted}
                              label={statusLabel(course.status, percent)}
                            />
                            <ThemedText style={[styles.percent, { color: theme.mutedForeground }]}>
                              {percent}%
                            </ThemedText>
                          </View>
                        </View>
                        {course.description === null ? null : (
                          <ThemedText type="caption" themeColor="mutedForeground" numberOfLines={2}>
                            {course.description}
                          </ThemedText>
                        )}
                      </View>
                    </Card>
                  </Pressable>
                );
              })}
            </View>
          )}
        </RemoteStateView>
      ) : null}
    </Screen>
  );
};

const styles = StyleSheet.create({
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.lg,
  },
  gridItem: {
    flexBasis: '100%',
    minWidth: 0,
  },
  gridItemTablet: {
    flexBasis: '47%',
    flexGrow: 1,
  },
  courseCard: {
    padding: 0,
    overflow: 'hidden',
  },
  cover: {
    width: '100%',
    aspectRatio: 16 / 9,
    alignItems: 'center',
    justifyContent: 'center',
    borderBottomWidth: 1,
  },
  coverImage: {
    width: '100%',
    height: '100%',
  },
  courseBody: {
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: 14,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
  },
  flex: {
    flex: 1,
  },
  progressBlock: {
    gap: 6,
  },
  progressMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  pillText: {
    fontSize: 11,
    lineHeight: 14,
    fontFamily: fontFamilies.regular,
  },
  percent: {
    fontSize: 12,
    lineHeight: 16,
    fontFamily: fontFamilies.regular,
  },
  noticeCard: {
    paddingVertical: spacing.md,
  },
  pressed: {
    opacity: 0.7,
  },
});

export default CoursesScreen;
