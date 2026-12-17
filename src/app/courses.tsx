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
import { useCourses } from '@/features/learning/hooks';

const CoursesScreen = () => {
  const { state, signOut } = useSession();
  const courses = useCourses();

  return (
    <ThemedView style={styles.container}>
      <ScrollView contentContainerStyle={styles.content}>
        {state.status === 'loading' ? (
          <StatusMessage title="Restoring your session…" />
        ) : null}

        {state.status === 'signed-out' ? (
          <ThemedView style={styles.stack}>
            <StatusMessage
              title={state.expired ? 'Your session expired' : 'You are signed out'}
              detail="Sign in to see the courses your account is enrolled in."
            />
            <SignInLink />
          </ThemedView>
        ) : null}

        {state.status === 'error' ? (
          <StatusMessage title="Could not restore your session" detail={state.message} />
        ) : null}

        {state.status === 'ready' ? (
          <ThemedView style={styles.stack}>
            <ThemedText type="small" themeColor="textSecondary">
              Signed in as {state.session.user.name}
            </ThemedText>

            <RemoteStateView
              state={courses.state}
              onRetry={courses.reload}
              emptyMessage="No courses are available for this account.">
              {(data) => (
                <ThemedView style={styles.list}>
                  {data.map((course) => (
                    <Link
                      key={course.id}
                      href={{ pathname: '/course/[courseId]', params: { courseId: course.id } }}
                      asChild>
                      <Pressable style={({ pressed }) => (pressed ? styles.pressed : undefined)}>
                        <ThemedView type="backgroundElement" style={styles.card}>
                          <ThemedText type="smallBold">{course.title}</ThemedText>
                          {course.summary === null ? null : (
                            <ThemedText type="small" themeColor="textSecondary">
                              {course.summary}
                            </ThemedText>
                          )}
                        </ThemedView>
                      </Pressable>
                    </Link>
                  ))}
                </ThemedView>
              )}
            </RemoteStateView>

            <Link href="/practice" asChild>
              <Pressable style={({ pressed }) => (pressed ? styles.pressed : undefined)}>
                <ThemedView type="backgroundSelected" style={styles.card}>
                  <ThemedText type="smallBold">Practice</ThemedText>
                  <ThemedText type="small" themeColor="textSecondary">
                    Rehearse a topic before an exam.
                  </ThemedText>
                </ThemedView>
              </Pressable>
            </Link>

            <Link href="/examinations" asChild>
              <Pressable style={({ pressed }) => (pressed ? styles.pressed : undefined)}>
                <ThemedView type="backgroundSelected" style={styles.card}>
                  <ThemedText type="smallBold">Examinations</ThemedText>
                  <ThemedText type="small" themeColor="textSecondary">
                    Timed attempts with server-controlled timers.
                  </ThemedText>
                </ThemedView>
              </Pressable>
            </Link>

            <Pressable
              onPress={() => {
                void signOut();
              }}>
              <ThemedText type="link">Sign out</ThemedText>
            </Pressable>
          </ThemedView>
        ) : null}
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

export default CoursesScreen;
