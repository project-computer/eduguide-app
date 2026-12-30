import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import {
  Card,
  EmptyState,
  ErrorState,
  Icon,
  ProgressBar,
  Spinner,
} from '@/components/ui';
import type { RemoteResource } from '@/features/learning/hooks';
import { useTranslation } from '@/i18n';
import { useTheme } from '@/hooks/use-theme';
import { spacing } from '@/theme';

import { clockText, homeState } from '../home-state';
import { useSecondsLeft } from '../hooks';
import type { ChapterProgress, RunningExam, RunningExams } from '../models';
import { ContinueCard } from './continue-card';

const openCourse = (courseId: string): void => {
  router.push({ pathname: '/course/[courseId]', params: { courseId } });
};

const RunningExamCard = ({
  exam,
  clockOffsetMs,
}: {
  exam: RunningExam;
  clockOffsetMs: number;
}) => {
  const { t } = useTranslation('home');
  const left = useSecondsLeft(exam.dueAt, clockOffsetMs);
  const theme = useTheme();

  return (
    <ContinueCard
      urgent
      eyebrow={`${t('exam.running')} · ${t('exam.left')} ${clockText(left)}`}
      title={exam.title}
      actionLabel={t('exam.action')}
      onAction={() =>
        router.push({ pathname: '/exam/[quizId]', params: { quizId: exam.quizId } })
      }>
      <ThemedText type="labelStrong" style={{ color: theme.destructiveForeground }}>
        {t('exam.answered', { done: exam.answered, total: exam.totalQuestions })}
      </ThemedText>
    </ContinueCard>
  );
};

const SuggestionCard = ({ chapter }: { chapter: ChapterProgress }) => {
  const { t } = useTranslation('app');
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('homeFocus.openCourse', { name: chapter.courseName })}
      onPress={() => openCourse(chapter.courseId)}
      style={({ pressed }) => pressed && styles.pressed}>
      <Card style={styles.suggestionCard}>
        <View style={styles.suggestionCopy}>
          <ThemedText type="labelStrong" numberOfLines={2}>
            {chapter.courseName}
          </ThemedText>
          <ThemedText type="caption" themeColor="mutedForeground">
            {t('homeFocus.completedOf', {
              done: chapter.completedContents,
              total: chapter.totalContents,
              percent: Math.round(chapter.percent),
            })}
          </ThemedText>
          <ProgressBar
            value={chapter.percent}
            accessibilityLabel={t('homeFocus.progressLabel', { name: chapter.courseName })}
          />
        </View>
        <Icon name="chevronRight" size={16} tintColor={theme.mutedForeground} />
      </Card>
    </Pressable>
  );
};

export type HomeFocusProps = {
  chapters: RemoteResource<ChapterProgress[]>;
  exams: RemoteResource<RunningExams>;
};

/** The "what should I do now" card at the top of the home tab. */
export const HomeFocus = ({ chapters, exams }: HomeFocusProps) => {
  const { t } = useTranslation('home');
  const { t: tApp } = useTranslation('app');

  if (chapters.state.status === 'loading') {
    return <Spinner label={tApp('homeFocus.loading')} />;
  }
  if (chapters.state.status === 'error') {
    return (
      <ErrorState
        title={tApp('homeFocus.loadErrorTitle')}
        message={chapters.state.message}
        onRetry={chapters.reload}
        retryLabel={t('reload')}
      />
    );
  }
  if (chapters.state.status === 'empty') {
    return (
      <Card>
        <EmptyState
          title={t('empty.title')}
          description={t('empty.body')}
          action={{ label: tApp('homeFocus.browseCourses'), onPress: () => router.push('/courses') }}
        />
      </Card>
    );
  }
  if (chapters.state.status !== 'ready') return null;

  if (exams.state.status === 'loading') {
    return <Spinner label={tApp('homeFocus.checkingExams')} />;
  }

  const exam = exams.state.status === 'ready' ? exams.state.data.items[0] : undefined;
  if (exam !== undefined && exams.state.status === 'ready') {
    return (
      <RunningExamCard exam={exam} clockOffsetMs={exams.state.data.clockOffsetMs} />
    );
  }

  const state = homeState(chapters.state.data);

  if (state.kind === 'chapter') {
    const { chapter, fresh } = state;
    return (
      <View style={styles.stack}>
        <ContinueCard
          eyebrow={fresh ? t('action.start') : t('action.continue')}
          title={chapter.courseName}
          actionLabel={fresh ? t('action.start') : t('action.continue')}
          onAction={() => openCourse(chapter.courseId)}>
          <ThemedText type="labelStrong">
            {tApp('homeFocus.completedOf', {
              done: chapter.completedContents,
              total: chapter.totalContents,
              percent: Math.round(chapter.percent),
            })}
          </ThemedText>
          <ProgressBar
            value={chapter.percent}
            trackColor="rgba(255, 255, 255, 0.25)"
            fillColor="#FFFFFF"
            accessibilityLabel={tApp('homeFocus.progressLabel', { name: chapter.courseName })}
          />
        </ContinueCard>
      </View>
    );
  }

  if (state.kind === 'done') {
    return (
      <View style={styles.stack}>
        <ContinueCard
          eyebrow={t('done.eyebrow')}
          title={tApp('homeFocus.finishedCourse', { name: state.chapter.courseName })}
          actionLabel={tApp('homeFocus.browseCourses')}
          onAction={() => router.push('/courses')}>
          <ThemedText type="labelStrong">
            {state.suggestions.length > 0 ? t('done.choose') : t('done.all')}
          </ThemedText>
        </ContinueCard>

        {state.suggestions.length === 0 ? null : (
          <View style={styles.suggestions}>
            <ThemedText type="subheading">{tApp('homeFocus.upNext')}</ThemedText>
            {state.suggestions.map((chapter) => (
              <SuggestionCard key={chapter.courseId} chapter={chapter} />
            ))}
          </View>
        )}
      </View>
    );
  }

  return null;
};

const styles = StyleSheet.create({
  stack: {
    gap: spacing.lg,
  },
  suggestions: {
    gap: spacing.md,
  },
  suggestionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.lg,
  },
  suggestionCopy: {
    flex: 1,
    gap: spacing.xs,
  },
  pressed: {
    opacity: 0.7,
  },
});
