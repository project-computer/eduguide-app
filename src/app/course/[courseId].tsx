import { router, useLocalSearchParams } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import {
  Badge,
  Card,
  EmptyState,
  Icon,
  PageHeader,
  ProgressBar,
  Screen,
  type IconName,
} from '@/components/ui';
import { isAssessmentLike, isLessonLike } from '@/features/courses/content-locator';
import { useCourseStructure } from '@/features/courses/hooks';
import type { CourseContent } from '@/features/courses/models';
import { RemoteStateView } from '@/features/learning/components/remote-state-view';
import { useTheme } from '@/hooks/use-theme';
import { useTranslation } from '@/i18n';
import { radii, spacing } from '@/theme';

const CONTENT_ICONS: Record<string, IconName> = {
  info: 'document',
  video: 'video',
  quiz: 'quiz',
  exam: 'timer',
  subquiz: 'quiz',
};

const contentIcon = (type: string): IconName => CONTENT_ICONS[type] ?? 'document';

const ContentRow = ({
  courseId,
  content,
}: {
  courseId: string;
  content: CourseContent;
}) => {
  const theme = useTheme();
  const { t } = useTranslation('app');
  const label =
    content.quizType === 'TRUE_FALSE'
      ? t('headers.quizIntro')
      : content.quizType === 'HOMEWORK'
        ? t('headers.homework')
        : t(`courses.${content.type === 'info' ? 'lesson' : content.type}`, {
            defaultValue: content.type,
          });
  let detail: string | null;
  if (content.totalQuestions !== null && content.totalQuestions > 0) {
    detail = t('courses.questions', { n: content.totalQuestions });
  } else if (content.durationSeconds !== null && content.durationSeconds > 0) {
    const minutes = Math.round(content.durationSeconds / 60);
    detail =
      minutes >= 1
        ? t('courses.minutes', { n: minutes })
        : t('courses.seconds', { n: content.durationSeconds });
  } else {
    detail = label;
  }
  const navigable = !content.locked && (isLessonLike(content.type) || isAssessmentLike(content.type));

  const openContent = (): void => {
    if (!navigable) return;
    if (isLessonLike(content.type)) {
      router.push({
        pathname: '/lesson/[lessonId]',
        params: { lessonId: content.id, courseId },
      });
    } else if (content.quizType === 'TRUE_FALSE') {
      router.push({
        pathname: '/quiz/tf/[quizId]/intro',
        params: { quizId: content.referenceId ?? content.id },
      });
    } else if (content.quizType === 'HOMEWORK') {
      router.push({
        pathname: '/homework/[quizId]',
        params: { quizId: content.referenceId ?? content.id },
      });
    } else {
      router.push({
        pathname: '/exam/[quizId]',
        params: {
          quizId: content.referenceId ?? content.id,
          title: content.title,
          totalQuestions: content.totalQuestions ?? undefined,
        },
      });
    }
  };

  return (
    <Pressable
      accessibilityRole={navigable ? 'button' : undefined}
      accessibilityLabel={content.title}
      disabled={!navigable}
      onPress={openContent}
      style={({ pressed }) => [
        styles.contentRow,
        { borderColor: theme.border },
        pressed && styles.pressed,
      ]}>
      <View style={[styles.contentIcon, { backgroundColor: theme.muted }]}>
        <Icon name={contentIcon(content.type)} size={18} tintColor={theme.foreground} />
      </View>
      <View style={styles.contentCopy}>
        <ThemedText type="label" numberOfLines={2}>
          {content.title}
        </ThemedText>
        {detail === null ? null : (
          <ThemedText type="caption" themeColor="mutedForeground">
            {detail}
          </ThemedText>
        )}
      </View>
      {content.locked ? (
        <Icon name="lock" size={16} tintColor={theme.lockedForeground} />
      ) : content.completed ? (
        <Icon name="checkCircle" size={18} tintColor={theme.accentGreen} />
      ) : navigable ? (
        <Icon name="chevronRight" size={16} tintColor={theme.mutedForeground} />
      ) : null}
    </Pressable>
  );
};

const CourseScreen = () => {
  const { courseId } = useLocalSearchParams<{ courseId: string }>();
  const structure = useCourseStructure(courseId);
  const { t } = useTranslation('app');

  return (
    <Screen>
      <RemoteStateView
        state={structure.state}
        onRetry={structure.reload}
        emptyMessage={t('courses.noContent')}>
        {(data) => (
          <View style={styles.stack}>
            <PageHeader
              title={data.name}
              description={data.description ?? undefined}
              icon="book"
              actions={
                <Badge variant={data.completed ? 'success' : 'secondary'}>
                  {t('courses.percentComplete', {
                    percent: Math.round(data.completionPercentage),
                  })}
                </Badge>
              }
            />

            <ProgressBar
              value={data.completionPercentage}
              accessibilityLabel={t('courses.progressLabel', { name: data.name })}
            />

            {data.modules.length === 0 ? (
              <EmptyState
                title={t('courses.noModulesTitle')}
                description={t('courses.noModulesDescription')}
              />
            ) : (
              data.modules.map((module) => {
                const done = module.contents.filter((content) => content.completed).length;
                const opener =
                  module.opensAfterModuleId === null
                    ? undefined
                    : data.modules.find((item) => item.id === module.opensAfterModuleId);

                return (
                  <Card key={module.id} style={styles.moduleCard}>
                    <View style={styles.moduleHeader}>
                      <ThemedText type="subheading" style={styles.flex}>
                        {module.title}
                      </ThemedText>
                      {module.locked ? (
                        <Badge variant="outline">{t('courses.locked')}</Badge>
                      ) : (
                        <Badge variant="secondary">
                          {done}/{module.contents.length}
                        </Badge>
                      )}
                    </View>

                    {module.locked ? (
                      <ThemedText type="caption" themeColor="mutedForeground">
                        {opener === undefined
                          ? t('courses.lockedHint')
                          : t('courses.lockedHintNamed', { name: opener.title })}
                      </ThemedText>
                    ) : null}

                    {module.contents.length === 0 ? (
                      <ThemedText type="caption" themeColor="mutedForeground">
                        {t('courses.noModuleContent')}
                      </ThemedText>
                    ) : (
                      <View style={styles.contentList}>
                        {module.contents.map((content) => (
                          <ContentRow key={content.id} courseId={courseId} content={content} />
                        ))}
                      </View>
                    )}
                  </Card>
                );
              })
            )}
          </View>
        )}
      </RemoteStateView>
    </Screen>
  );
};

const styles = StyleSheet.create({
  stack: {
    gap: spacing.xl,
  },
  moduleCard: {
    gap: spacing.md,
    padding: spacing.lg,
  },
  moduleHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  flex: {
    flex: 1,
  },
  contentList: {
    gap: spacing.xs,
  },
  contentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 48,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: radii.md,
    borderWidth: 1,
  },
  contentIcon: {
    width: 32,
    height: 32,
    borderRadius: radii.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  contentCopy: {
    flex: 1,
    gap: spacing.xxs,
  },
  pressed: {
    opacity: 0.7,
  },
});

export default CourseScreen;
