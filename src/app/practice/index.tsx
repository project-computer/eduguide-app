import { router } from 'expo-router';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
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
  type IconName,
} from '@/components/ui';
import { useSession } from '@/features/auth/session-context';
import { isAssessmentLike } from '@/features/courses/content-locator';
import { createCoursesApi } from '@/features/courses/api';
import { useEnrolledCourses } from '@/features/courses/hooks';
import type { CourseContent, CourseStructure, EnrolledCourse } from '@/features/courses/models';
import { describeError } from '@/features/learning/api/client';
import { requireGraphQLClient } from '@/features/lms/runtime';
import { useTheme } from '@/hooks/use-theme';
import { useTranslation } from '@/i18n';
import { radii, spacing } from '@/theme';

type QuizEntry = {
  key: string;
  moduleId: string;
  moduleTitle: string;
  content: CourseContent;
};

type CoursePracticeState =
  | { status: 'loading' }
  | { status: 'ready'; quizzes: QuizEntry[] }
  | { status: 'error'; message: string };

const EMPTY_COURSES: readonly EnrolledCourse[] = [];

const collectQuizzes = (structure: CourseStructure): QuizEntry[] => {
  const quizzes: QuizEntry[] = [];
  for (const module of structure.modules) {
    for (const content of module.contents) {
      if (isAssessmentLike(content.type)) {
        quizzes.push({
          key: content.id,
          moduleId: module.id,
          moduleTitle: module.title,
          content,
        });
      }
    }
  }
  return quizzes;
};

/**
 * Fetches the structure of each enrolled course independently so one failed
 * course never blanks the hub. Hooks cannot run in a loop, so requests are
 * tracked per course id with a generation counter that ignores stale replies.
 */
const usePracticeStructures = (
  token: string | null,
  userId: string,
  courses: readonly EnrolledCourse[],
) => {
  const [states, setStates] = useState<Record<string, CoursePracticeState>>({});
  const requestIds = useRef<Record<string, number>>({});
  const coursesRef = useRef(courses);
  coursesRef.current = courses;
  const coursesKey = courses.map((course) => course.courseId).join('|');

  const loadCourse = useCallback(
    async (courseId: string): Promise<void> => {
      if (token === null) return;
      const requestId = (requestIds.current[courseId] ?? 0) + 1;
      requestIds.current[courseId] = requestId;
      setStates((previous) => ({ ...previous, [courseId]: { status: 'loading' } }));
      try {
        const structure = await createCoursesApi(requireGraphQLClient()).fetchCourseStructure(
          token,
          courseId,
          userId,
        );
        if (requestIds.current[courseId] !== requestId) return;
        setStates((previous) => ({
          ...previous,
          [courseId]: { status: 'ready', quizzes: collectQuizzes(structure) },
        }));
      } catch (error) {
        if (requestIds.current[courseId] !== requestId) return;
        setStates((previous) => ({
          ...previous,
          [courseId]: { status: 'error', message: describeError(error) },
        }));
      }
    },
    [token, userId],
  );

  useEffect(() => {
    if (token === null || coursesKey.length === 0) {
      setStates({});
      return;
    }
    for (const course of coursesRef.current) {
      void loadCourse(course.courseId);
    }
  }, [coursesKey, token, userId, loadCourse]);

  useEffect(
    () => () => {
      for (const key of Object.keys(requestIds.current)) {
        requestIds.current[key] += 1;
      }
    },
    [],
  );

  return { states, retry: loadCourse };
};

const QuickLinkCard = ({
  icon,
  title,
  body,
  onPress,
}: {
  icon: IconName;
  title: string;
  body: string;
  onPress: () => void;
}) => {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      onPress={onPress}
      style={({ pressed }) => [styles.linkItem, pressed && styles.pressed]}>
      <Card style={styles.linkCard}>
        <View style={[styles.iconChip, { backgroundColor: theme.muted }]}>
          <Icon name={icon} size={20} tintColor={theme.foreground} />
        </View>
        <ThemedText type="labelStrong" numberOfLines={1}>
          {title}
        </ThemedText>
        <ThemedText type="caption" themeColor="mutedForeground" numberOfLines={2}>
          {body}
        </ThemedText>
        <View style={styles.linkFooter}>
          <Icon name="chevronRight" size={14} tintColor={theme.primary} />
        </View>
      </Card>
    </Pressable>
  );
};

const QuizRow = ({ quiz }: { quiz: QuizEntry }) => {
  const theme = useTheme();
  const { t } = useTranslation('mobileAccount');
  const { t: tApp } = useTranslation('app');
  const { content } = quiz;
  const locked = content.locked;
  const typeLabel =
    content.quizType === 'TRUE_FALSE'
      ? tApp('headers.quizIntro')
      : content.quizType === 'HOMEWORK'
        ? tApp('headers.homework')
        : content.type === 'exam'
          ? tApp('courses.exam')
          : content.type === 'subquiz'
            ? tApp('courses.subquiz')
            : tApp('courses.quiz');
  const meta = [
    quiz.moduleTitle,
    typeLabel,
    content.totalQuestions === null
      ? null
      : tApp('courses.questions', { n: content.totalQuestions }),
  ]
    .filter((part): part is string => part !== null && part.length > 0)
    .join(' · ');

  const open = (): void => {
    if (locked) return;
    const quizId = content.referenceId ?? content.id;
    if (content.quizType === 'TRUE_FALSE') {
      router.push({
        pathname: '/quiz/tf/[quizId]/intro',
        params: { quizId },
      });
      return;
    }
    if (content.quizType === 'HOMEWORK') {
      router.push({ pathname: '/homework/[quizId]', params: { quizId } });
      return;
    }
    router.push({
      pathname: '/exam/[quizId]',
      params: {
        quizId,
        title: content.title,
        totalQuestions: content.totalQuestions ?? undefined,
      },
    });
  };

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: locked }}
      accessibilityLabel={`${typeLabel}: ${content.title}`}
      disabled={locked}
      onPress={open}
      style={({ pressed }) => [
        styles.quizRow,
        { borderColor: theme.border, opacity: locked ? 0.65 : 1 },
        pressed && !locked && styles.pressed,
      ]}>
      <View
        style={[
          styles.quizIcon,
          { backgroundColor: locked ? theme.muted : theme.accentBlueSoft },
        ]}>
        <Icon
          name={locked ? 'lock' : 'quiz'}
          size={18}
          tintColor={locked ? theme.mutedForeground : theme.primary}
        />
      </View>
      <View style={styles.flex}>
        <ThemedText type="labelStrong" numberOfLines={2}>
          {content.title}
        </ThemedText>
        <ThemedText type="caption" themeColor="mutedForeground" numberOfLines={2}>
          {meta}
        </ThemedText>
      </View>
      {content.completed ? (
        <Icon name="checkCircle" size={18} tintColor={theme.success} />
      ) : null}
      {locked ? (
        <Badge variant="secondary">{t('practice.locked')}</Badge>
      ) : (
        <Icon name="chevronRight" size={16} tintColor={theme.mutedForeground} />
      )}
    </Pressable>
  );
};

const CoursePracticeCard = ({
  course,
  state,
  onRetry,
}: {
  course: EnrolledCourse;
  state: CoursePracticeState;
  onRetry: () => void;
}) => {
  const theme = useTheme();
  const { t } = useTranslation('mobileAccount');
  const { t: tApp } = useTranslation('app');
  const { t: tCommon } = useTranslation('common');

  return (
    <Card style={styles.courseCard}>
      <View style={styles.courseHeader}>
        <View style={[styles.iconChip, { backgroundColor: theme.accentBlueSoft }]}>
          <Icon name="book" size={20} tintColor={theme.primary} />
        </View>
        <View style={styles.flex}>
          <ThemedText type="labelStrong" numberOfLines={2}>
            {course.name}
          </ThemedText>
          <ThemedText type="caption" themeColor="mutedForeground">
            {tApp('courses.percentComplete', { percent: Math.round(course.completionPercentage) })}
          </ThemedText>
        </View>
      </View>

      {state.status === 'loading' ? <Spinner label={tCommon('common.loading')} /> : null}

      {state.status === 'error' ? (
        <View style={styles.courseError}>
          <View style={styles.errorRow}>
            <Icon name="error" size={16} tintColor={theme.destructive} />
            <ThemedText type="label" style={[styles.flex, { color: theme.destructive }]}>
              {t('practice.courseLoadFailed')}
            </ThemedText>
          </View>
          <Button
            label={t('practice.retry')}
            variant="outline"
            size="sm"
            onPress={onRetry}
            style={styles.selfStart}
          />
        </View>
      ) : null}

      {state.status === 'ready' ? (
        state.quizzes.length === 0 ? (
          <ThemedText type="label" themeColor="mutedForeground">
            {t('practice.noQuizzes')}
          </ThemedText>
        ) : (
          <View style={styles.quizList}>
            {state.quizzes.map((quiz) => (
              <QuizRow key={quiz.key} quiz={quiz} />
            ))}
          </View>
        )
      ) : null}
    </Card>
  );
};

const PracticeContent = () => {
  const { session } = useSession();
  const token = session?.token ?? null;
  const userId = session?.user.id ?? '';
  const enrollments = useEnrolledCourses();
  const courses = enrollments.state.status === 'ready' ? enrollments.state.data : EMPTY_COURSES;
  const { states, retry } = usePracticeStructures(token, userId, courses);
  const theme = useTheme();
  const { t } = useTranslation('mobileAccount');
  const { t: tApp } = useTranslation('app');
  const { t: tCommon } = useTranslation('common');

  let coursesBody: ReactNode;
  switch (enrollments.state.status) {
    case 'loading':
      coursesBody = <Spinner label={tCommon('common.loading')} />;
      break;
    case 'signed-out':
    case 'expired':
      coursesBody = (
        <Card style={styles.noticeCard}>
          <EmptyState
            icon={<Icon name="lock" size={40} tintColor={theme.mutedForeground} />}
            title={
              enrollments.state.status === 'expired'
                ? tApp('session.expiredTitle')
                : tApp('session.signedOutTitle')
            }
            description={tApp('practice.signedOut')}
          />
          <Button
            label={tCommon('auth.login')}
            fullWidth
            onPress={() => router.push('/sign-in')}
          />
        </Card>
      );
      break;
    case 'error':
      coursesBody = (
        <ErrorState
          title={tCommon('common.error')}
          message={enrollments.state.message}
          onRetry={enrollments.reload}
        />
      );
      break;
    case 'empty':
      coursesBody = (
        <EmptyState
          icon={<Icon name="book" size={40} tintColor={theme.mutedForeground} />}
          title={t('practice.noCoursesTitle')}
          description={t('practice.noCoursesBody')}
          action={{
            label: t('practice.browseCatalog'),
            onPress: () => router.push('/catalog'),
          }}
        />
      );
      break;
    case 'ready':
      coursesBody = (
        <View style={styles.courseList}>
          {enrollments.state.data.map((course) => (
            <CoursePracticeCard
              key={course.courseId}
              course={course}
              state={states[course.courseId] ?? { status: 'loading' }}
              onRetry={() => {
                void retry(course.courseId);
              }}
            />
          ))}
        </View>
      );
      break;
  }

  return (
    <View style={styles.sections}>
      <View style={styles.section}>
        <ThemedText type="subheading">{t('practice.quickLinks')}</ThemedText>
        <View style={styles.linkGrid}>
          <QuickLinkCard
            icon="quiz"
            title={t('practice.mockTitle')}
            body={t('practice.mockBody')}
            onPress={() => router.push('/exam/mock')}
          />
          <QuickLinkCard
            icon="star"
            title={t('practice.starredTitle')}
            body={t('practice.starredBody')}
            onPress={() => router.push('/exam/starred')}
          />
          <QuickLinkCard
            icon="library"
            title={t('practice.mixedTitle')}
            body={t('practice.mixedBody')}
            onPress={() => router.push('/exam/mixed')}
          />
          <QuickLinkCard
            icon="book"
            title={t('practice.catalogTitle')}
            body={t('practice.catalogBody')}
            onPress={() => router.push('/catalog')}
          />
        </View>
      </View>

      <View style={styles.section}>
        <ThemedText type="subheading">{t('practice.coursesSection')}</ThemedText>
        {coursesBody}
      </View>
    </View>
  );
};

/** Practice hub: practice modes + quizzes/exams found in enrolled courses. */
const PracticeScreen = () => {
  const { state: sessionState } = useSession();
  const theme = useTheme();
  const { t } = useTranslation('mobileAccount');
  const { t: tApp } = useTranslation('app');
  const { t: tCommon } = useTranslation('common');

  return (
    <Screen>
      <PageHeader
        title={t('practice.title')}
        description={t('practice.description')}
        icon="quiz"
      />

      {sessionState.status === 'loading' ? <Spinner label={tApp('session.restoring')} /> : null}

      {sessionState.status === 'signed-out' ? (
        <Card style={styles.noticeCard}>
          <EmptyState
            icon={<Icon name="lock" size={40} tintColor={theme.mutedForeground} />}
            title={sessionState.expired ? tApp('session.expiredTitle') : tApp('session.signedOutTitle')}
            description={tApp('practice.signedOut')}
          />
          <Button
            label={tCommon('auth.login')}
            fullWidth
            onPress={() => router.push('/sign-in')}
          />
        </Card>
      ) : null}

      {sessionState.status === 'error' ? (
        <ErrorState title={tApp('session.restoreErrorTitle')} message={sessionState.message} />
      ) : null}

      {sessionState.status === 'ready' ? <PracticeContent /> : null}
    </Screen>
  );
};

const styles = StyleSheet.create({
  sections: {
    gap: spacing.xxl,
  },
  section: {
    gap: spacing.md,
  },
  flex: {
    flex: 1,
    gap: spacing.xxs,
  },
  linkGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.md,
  },
  linkItem: {
    flexBasis: '47%',
    flexGrow: 1,
    minWidth: 0,
  },
  linkCard: {
    gap: spacing.xs,
    padding: spacing.lg,
    minHeight: 136,
  },
  linkFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 'auto',
  },
  iconChip: {
    width: 40,
    height: 40,
    borderRadius: radii.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  courseList: {
    gap: spacing.md,
  },
  courseCard: {
    gap: spacing.md,
    padding: spacing.lg,
  },
  courseHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  courseError: {
    gap: spacing.sm,
  },
  errorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  selfStart: {
    alignSelf: 'flex-start',
  },
  quizList: {
    gap: spacing.sm,
  },
  quizRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.sm,
    borderWidth: 1,
    borderRadius: radii.md,
    minHeight: 56,
  },
  quizIcon: {
    width: 36,
    height: 36,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  noticeCard: {
    paddingVertical: spacing.md,
  },
  pressed: {
    opacity: 0.7,
  },
});

export default PracticeScreen;
