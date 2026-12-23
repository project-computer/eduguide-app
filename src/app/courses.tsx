import { Link } from 'expo-router';
import { Image } from 'expo-image';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  Icon,
  PageHeader,
  Screen,
  Spinner,
} from '@/components/ui';
import { useSession } from '@/features/auth/session-context';
import { RemoteStateView } from '@/features/learning/components/remote-state-view';
import { useCourses } from '@/features/learning/hooks';
import { useBreakpoint } from '@/hooks/use-breakpoint';
import { useTheme } from '@/hooks/use-theme';
import { isTablet } from '@/theme/responsive';
import { radii, spacing } from '@/theme';

const CoursesScreen = () => {
  const { state, signOut } = useSession();
  const courses = useCourses();
  const theme = useTheme();
  const breakpoint = useBreakpoint();
  const tablet = isTablet(breakpoint);

  return (
    <Screen>
      <PageHeader
        title="Courses"
        description="Continue where you left off."
        icon="book"
        actions={
          state.status === 'ready' ? (
            <Badge variant="secondary">{state.session.user.name}</Badge>
          ) : undefined
        }
      />

      {state.status === 'loading' ? <Spinner label="Restoring your session…" /> : null}

      {state.status === 'signed-out' ? (
        <Card style={styles.noticeCard}>
          <EmptyState
            icon={<Icon name="lock" size={30} tintColor={theme.mutedForeground} />}
            title={state.expired ? 'Your session expired' : 'You are signed out'}
            description="Sign in to see the courses your account is enrolled in."
          />
          <Link href="/sign-in" asChild>
            <Button label="Sign in" fullWidth />
          </Link>
        </Card>
      ) : null}

      {state.status === 'error' ? (
        <ErrorState title="Could not restore your session" message={state.message} />
      ) : null}

      {state.status === 'ready' ? (
        <View style={styles.stack}>
          <RemoteStateView
            state={courses.state}
            onRetry={courses.reload}
            emptyMessage="No courses are available for this account.">
            {(data) => (
              <View style={styles.grid}>
                {data.map((course) => (
                  <Link
                    key={course.id}
                    href={{ pathname: '/course/[courseId]', params: { courseId: course.id } }}
                    asChild>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={course.title}
                      style={({ pressed }) => [
                        styles.gridItem,
                        tablet && styles.gridItemTablet,
                        pressed && styles.pressed,
                      ]}>
                      <Card style={styles.courseCard}>
                        {course.imageUrl === null ? (
                          <View style={[styles.iconChip, { backgroundColor: theme.muted }]}>
                            <Icon name="book" size={20} tintColor={theme.foreground} />
                          </View>
                        ) : (
                          <Image
                            source={{ uri: course.imageUrl }}
                            style={styles.thumbnail}
                            contentFit="cover"
                            accessibilityLabel={course.title}
                          />
                        )}
                        <View style={styles.copy}>
                          <ThemedText type="labelStrong" numberOfLines={2}>
                            {course.title}
                          </ThemedText>
                          {course.summary === null ? null : (
                            <ThemedText
                              type="caption"
                              themeColor="mutedForeground"
                              numberOfLines={2}>
                              {course.summary}
                            </ThemedText>
                          )}
                        </View>
                        <Icon
                          name="chevronRight"
                          size={16}
                          tintColor={theme.mutedForeground}
                        />
                      </Card>
                    </Pressable>
                  </Link>
                ))}
              </View>
            )}
          </RemoteStateView>

          <View style={styles.quickRow}>
            <Link href="/practice" asChild>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Open practice sets"
                style={({ pressed }) => [
                  styles.quickItem,
                  tablet && styles.quickItemTablet,
                  pressed && styles.pressed,
                ]}>
                <Card style={styles.quickCard}>
                  <View style={[styles.iconChip, { backgroundColor: theme.accentBlueSoft }]}>
                    <Icon name="quiz" size={20} tintColor={theme.primary} />
                  </View>
                  <View style={styles.copy}>
                    <ThemedText type="labelStrong">Practice</ThemedText>
                    <ThemedText type="caption" themeColor="mutedForeground">
                      Rehearse a topic before an exam.
                    </ThemedText>
                  </View>
                </Card>
              </Pressable>
            </Link>

            <Link href="/examinations" asChild>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Open examinations"
                style={({ pressed }) => [
                  styles.quickItem,
                  tablet && styles.quickItemTablet,
                  pressed && styles.pressed,
                ]}>
                <Card style={styles.quickCard}>
                  <View style={[styles.iconChip, { backgroundColor: theme.successSoft }]}>
                    <Icon name="assignment" size={20} tintColor={theme.success} />
                  </View>
                  <View style={styles.copy}>
                    <ThemedText type="labelStrong">Examinations</ThemedText>
                    <ThemedText type="caption" themeColor="mutedForeground">
                      Timed attempts with server-controlled timers.
                    </ThemedText>
                  </View>
                </Card>
              </Pressable>
            </Link>
          </View>

          <Button
            label="Sign out"
            variant="ghost"
            onPress={() => {
              void signOut();
            }}
            style={styles.selfStart}
          />
        </View>
      ) : null}
    </Screen>
  );
};

const styles = StyleSheet.create({
  stack: {
    gap: spacing.xxl,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.md,
  },
  gridItem: {
    flexBasis: '100%',
    minWidth: 0,
  },
  gridItemTablet: {
    flexBasis: '48%',
    flexGrow: 1,
  },
  courseCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.lg,
    minHeight: 72,
  },
  iconChip: {
    width: 40,
    height: 40,
    borderRadius: radii.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  thumbnail: {
    width: 48,
    height: 48,
    borderRadius: radii.lg,
  },
  copy: {
    flex: 1,
    gap: spacing.xxs,
  },
  quickRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.md,
  },
  quickItem: {
    flexBasis: '100%',
  },
  quickItemTablet: {
    flexBasis: '48%',
    flexGrow: 1,
  },
  quickCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.lg,
    minHeight: 72,
  },
  noticeCard: {
    paddingVertical: spacing.md,
  },
  pressed: {
    opacity: 0.7,
  },
  selfStart: {
    alignSelf: 'flex-start',
  },
});

export default CoursesScreen;
