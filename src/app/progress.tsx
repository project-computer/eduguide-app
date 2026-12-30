import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  Icon,
  PageHeader,
  ProgressBar,
  Screen,
  Spinner,
  type IconName,
} from '@/components/ui';
import { useSession } from '@/features/auth/session-context';
import { useEnrolledCourses } from '@/features/courses/hooks';
import {
  clampPercent,
  contentCompletion,
  formatStudyTime,
  formatThaiDate,
  recentAttempts,
  topicAccuracy,
  topicStrength,
} from '@/features/progress/format';
import { useLearningDashboard } from '@/features/progress/hooks';
import type { LearningDashboard } from '@/features/progress/types';
import { useTheme } from '@/hooks/use-theme';
import { useTranslation } from '@/i18n';
import { radii, spacing } from '@/theme';

const StatTile = ({
  icon,
  label,
  value,
  tone = 'muted',
}: {
  icon?: IconName;
  label: string;
  value: string;
  tone?: 'muted' | 'blue';
}) => {
  const theme = useTheme();
  return (
    <View
      style={[
        styles.statTile,
        { backgroundColor: tone === 'blue' ? theme.accentBlueSoft : theme.muted },
      ]}>
      <View style={styles.statLabelRow}>
        {icon === undefined ? null : (
          <Icon
            name={icon}
            size={14}
            tintColor={tone === 'blue' ? theme.primary : theme.mutedForeground}
          />
        )}
        <ThemedText type="caption" themeColor="mutedForeground" style={styles.flex}>
          {label}
        </ThemedText>
      </View>
      <ThemedText type="labelStrong" numberOfLines={2}>
        {value}
      </ThemedText>
    </View>
  );
};

const ProgressDashboard = ({ courseId, courseName }: { courseId: string; courseName: string }) => {
  const dashboard = useLearningDashboard(courseId);
  const theme = useTheme();
  const { t } = useTranslation('mobileAccount');
  const { t: tDashboard } = useTranslation('courseDashboard');
  const { t: tProgress } = useTranslation('progress');

  if (dashboard.state.status === 'loading') {
    return <Spinner label={tDashboard('Dashboard.loading')} />;
  }
  if (dashboard.state.status === 'error') {
    return (
      <ErrorState
        title={t('progress.loadFailedTitle')}
        message={dashboard.state.message}
        onRetry={dashboard.reload}
      />
    );
  }
  if (dashboard.state.status !== 'ready') return null;

  const data: LearningDashboard = dashboard.state.data;
  const completion = clampPercent(data.courseProgress.completionPercentage);
  const attempts = recentAttempts(data.examAttempts);
  const contentDone = contentCompletion(data.contentProgress);
  const lastAccessed = formatThaiDate(data.courseProgress.lastAccessedAt);
  const writeRounds =
    data.writeRounds === null
      ? t('progress.none')
      : `${Math.round(data.writeRounds * 10) / 10} ${t('progress.roundsUnit')}`;

  const contentLabel = (referenceType: string): string => {
    const type = referenceType.toLowerCase();
    if (type === 'quiz' || type === 'exam' || type === 'subquiz') {
      return tDashboard('Dashboard.content.quiz');
    }
    if (type === 'info' || type === 'video' || type === 'lesson') {
      return tDashboard('Dashboard.content.lesson');
    }
    return tDashboard('Dashboard.content.content');
  };

  return (
    <View style={styles.dashboard}>
      <Card style={styles.card}>
        <View style={styles.overviewHeader}>
          <View style={styles.flex}>
            <ThemedText type="caption" themeColor="mutedForeground">
              {tDashboard('Dashboard.overview.title')}
            </ThemedText>
            <ThemedText type="heading" numberOfLines={2}>
              {courseName}
            </ThemedText>
          </View>
          <Badge variant={data.courseProgress.completed ? 'success' : 'info'}>
            {data.courseProgress.completed ? t('progress.completed') : t('progress.inProgress')}
          </Badge>
        </View>

        <View style={styles.completionBlock}>
          <ThemedText type="display">{completion}%</ThemedText>
          <ThemedText type="caption" themeColor="mutedForeground">
            {tDashboard('Dashboard.overview.completion')}
          </ThemedText>
        </View>
        <ProgressBar
          value={completion}
          accessibilityLabel={`${tDashboard('Dashboard.overview.completion')} ${courseName}`}
        />

        <View style={styles.tileGrid}>
          <StatTile
            icon="timer"
            tone="blue"
            label={t('progress.studyTime')}
            value={formatStudyTime(data.courseProgress.totalTimeSpentSeconds)}
          />
          <StatTile
            icon="chart"
            label={t('progress.lastAccessed')}
            value={lastAccessed ?? t('progress.never')}
          />
        </View>
      </Card>

      <View style={styles.tileGrid}>
        <StatTile
          icon="assignment"
          label={t('progress.worksheets')}
          value={String(data.worksheetsSubmitted)}
        />
        <StatTile
          icon="video"
          label={t('progress.clips')}
          value={t('progress.clipsValue', {
            watched: data.solutionClipsWatched,
            total: data.solutionClipsTotal,
          })}
        />
        <StatTile
          icon="refresh"
          label={t('progress.writeRounds')}
          value={writeRounds}
        />
      </View>

      {data.classExamStatistics === null ? null : (
        <Card style={styles.card}>
          <ThemedText type="subheading">{t('progress.classCompare')}</ThemedText>
          <View style={styles.tileGrid}>
            <StatTile
              tone="blue"
              label={t('progress.yourScore')}
              value={`${clampPercent(data.classExamStatistics.userScore)}%`}
            />
            <StatTile
              label={t('progress.classMean')}
              value={`${clampPercent(data.classExamStatistics.meanScore)}%`}
            />
            {data.classExamStatistics.userPercentile === null ? null : (
              <StatTile
                label={t('progress.percentile')}
                value={`${clampPercent(data.classExamStatistics.userPercentile)}`}
              />
            )}
          </View>
          <ThemedText type="caption" themeColor="mutedForeground">
            {t('progress.attemptsCount', { count: data.classExamStatistics.totalAttempts })}
          </ThemedText>
        </Card>
      )}

      <Card style={styles.card}>
        <View style={styles.sectionHeader}>
          <ThemedText type="subheading" style={styles.flex}>
            {tProgress('Progress.topicBreakdownTitle')}
          </ThemedText>
          {data.understandTier.assessed > 0 ? (
            <Badge variant="info">
              {t('progress.understandValue', {
                understood: data.understandTier.understood,
                assessed: data.understandTier.assessed,
              })}
            </Badge>
          ) : null}
        </View>

        {data.topicBreakdown.length === 0 ? (
          <View style={styles.emptyBlock}>
            <ThemedText type="label" themeColor="mutedForeground">
              {tProgress('Progress.topicBreakdownEmpty')}
            </ThemedText>
            <ThemedText type="caption" themeColor="mutedForeground">
              {tProgress('Progress.topicBreakdownEmptyHint')}
            </ThemedText>
          </View>
        ) : (
          data.topicBreakdown.map((topic) => {
            const accuracy = topicAccuracy(topic);
            const strength = topicStrength(topic);
            const fillColor =
              strength === 'strong'
                ? theme.accentGreen
                : strength === 'weak'
                  ? theme.warning
                  : theme.primary;
            return (
              <View key={topic.moduleId} style={styles.topicRow}>
                <View style={styles.topicHeader}>
                  <ThemedText type="labelStrong" style={styles.flex} numberOfLines={2}>
                    {topic.moduleTitle}
                  </ThemedText>
                  {strength === 'strong' ? (
                    <Badge variant="success">{t('progress.strengths')}</Badge>
                  ) : null}
                  {strength === 'weak' ? (
                    <Badge variant="warning">{t('progress.needsWork')}</Badge>
                  ) : null}
                  <ThemedText type="labelStrong" style={{ color: fillColor }}>
                    {accuracy === null ? t('progress.none') : `${accuracy}%`}
                  </ThemedText>
                </View>
                <ProgressBar
                  value={accuracy ?? 0}
                  height={6}
                  trackColor={theme.muted}
                  fillColor={fillColor}
                  accessibilityLabel={topic.moduleTitle}
                />
                <ThemedText type="caption" themeColor="mutedForeground">
                  {topic.total === 0
                    ? tProgress('Progress.topicNoAttempt')
                    : tProgress('Progress.topicCorrect', {
                        correct: topic.correct,
                        total: topic.total,
                      })}
                  {topic.assessed > 0
                    ? ` · ${t('progress.understandValue', {
                        understood: topic.understood,
                        assessed: topic.assessed,
                      })}`
                    : ''}
                </ThemedText>
              </View>
            );
          })
        )}
      </Card>

      <Card style={styles.card}>
        <ThemedText type="subheading">{tDashboard('Dashboard.exams.title')}</ThemedText>
        {attempts.length === 0 ? (
          <ThemedText type="label" themeColor="mutedForeground">
            {tDashboard('Dashboard.exams.empty')}
          </ThemedText>
        ) : (
          attempts.map((attempt) => (
            <View
              key={attempt.attemptId}
              style={[styles.rowItem, { borderColor: theme.border }]}>
              <View style={styles.flex}>
                <ThemedText type="labelStrong" numberOfLines={2}>
                  {attempt.quizTitle}
                </ThemedText>
                <ThemedText type="caption" themeColor="mutedForeground">
                  {t('progress.attemptLabel', { n: attempt.attemptNumber })}
                  {attempt.completedAt === null
                    ? ''
                    : ` · ${formatThaiDate(attempt.completedAt) ?? ''}`}
                </ThemedText>
              </View>
              <View style={styles.attemptScore}>
                <ThemedText type="labelStrong" style={{ color: theme.primary }}>
                  {clampPercent(attempt.scorePercentage)}%
                </ThemedText>
                <ThemedText type="caption" themeColor="mutedForeground">
                  {t('progress.correctOf', {
                    correct: attempt.correctAnswers,
                    total: attempt.totalQuestions,
                  })}
                </ThemedText>
                {attempt.isBestAttempt ? (
                  <Badge variant="success">{tDashboard('Dashboard.exams.best')}</Badge>
                ) : null}
              </View>
            </View>
          ))
        )}
      </Card>

      <Card style={styles.card}>
        <ThemedText type="subheading">{tDashboard('Dashboard.tfQuizzes.title')}</ThemedText>
        {data.trueFalseQuizzes.length === 0 ? (
          <View style={styles.emptyBlock}>
            <ThemedText type="label" themeColor="mutedForeground">
              {tDashboard('Dashboard.tfQuizzes.empty')}
            </ThemedText>
            <ThemedText type="caption" themeColor="mutedForeground">
              {tDashboard('Dashboard.tfQuizzes.emptyHint')}
            </ThemedText>
          </View>
        ) : (
          data.trueFalseQuizzes.map((quiz) => (
            <View key={quiz.quizId} style={[styles.rowItem, { borderColor: theme.border }]}>
              <View style={styles.flex}>
                <ThemedText type="labelStrong" numberOfLines={2}>
                  {quiz.quizTitle}
                </ThemedText>
                <ThemedText type="caption" themeColor="mutedForeground">
                  {tDashboard('Dashboard.tfQuizzes.attempts', { count: quiz.totalAttempts })}
                  {' · '}
                  {tDashboard('Dashboard.tfQuizzes.questionsTried', {
                    count: quiz.uniqueQuestionsAttempted,
                  })}
                </ThemedText>
              </View>
              <View style={styles.attemptScore}>
                <ThemedText type="labelStrong" style={{ color: theme.primary }}>
                  {clampPercent(quiz.efficiencyPercentage)}%
                </ThemedText>
                <ThemedText type="caption" themeColor="mutedForeground">
                  {tDashboard('Dashboard.tfQuizzes.efficiency')}
                </ThemedText>
              </View>
            </View>
          ))
        )}
      </Card>

      <Card style={styles.card}>
        <View style={styles.sectionHeader}>
          <ThemedText type="subheading" style={styles.flex}>
            {tDashboard('Dashboard.content.title')}
          </ThemedText>
          <ThemedText type="caption" themeColor="mutedForeground">
            {tDashboard('Dashboard.content.completed', {
              done: contentDone.done,
              total: contentDone.total,
            })}
          </ThemedText>
        </View>
        {data.contentProgress.length === 0 ? (
          <ThemedText type="label" themeColor="mutedForeground">
            {tDashboard('Dashboard.content.empty')}
          </ThemedText>
        ) : (
          <>
            <ProgressBar
              value={contentDone.total === 0 ? 0 : (contentDone.done / contentDone.total) * 100}
              height={6}
              trackColor={theme.muted}
              accessibilityLabel={tDashboard('Dashboard.content.title')}
            />
            <View style={styles.contentList}>
              {data.contentProgress.slice(0, 12).map((item) => (
                <View
                  key={`${item.referenceType}-${item.referenceId}`}
                  style={styles.contentRow}>
                  <Icon
                    name={item.completed ? 'checkCircle' : 'document'}
                    size={16}
                    tintColor={item.completed ? theme.success : theme.mutedForeground}
                  />
                  <ThemedText type="label" style={styles.flex} numberOfLines={1}>
                    {contentLabel(item.referenceType)}
                  </ThemedText>
                  <ThemedText type="caption" themeColor="mutedForeground">
                    {clampPercent(item.completionPercentage)}%
                  </ThemedText>
                </View>
              ))}
            </View>
          </>
        )}
      </Card>
    </View>
  );
};

const ProgressContent = () => {
  const enrollments = useEnrolledCourses();
  const theme = useTheme();
  const { t } = useTranslation('mobileAccount');
  const { t: tApp } = useTranslation('app');
  const { t: tCommon } = useTranslation('common');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  if (enrollments.state.status === 'loading') {
    return <Spinner label={tCommon('common.loading')} />;
  }
  if (enrollments.state.status === 'signed-out' || enrollments.state.status === 'expired') {
    return (
      <Card style={styles.noticeCard}>
        <EmptyState
          icon={<Icon name="lock" size={40} tintColor={theme.mutedForeground} />}
          title={
            enrollments.state.status === 'expired'
              ? tApp('session.expiredTitle')
              : tApp('session.signedOutTitle')
          }
          description={t('progress.signedOut')}
        />
        <Button
          label={tCommon('auth.login')}
          fullWidth
          onPress={() => router.push('/sign-in')}
        />
      </Card>
    );
  }
  if (enrollments.state.status === 'error') {
    return (
      <ErrorState
        title={tCommon('common.error')}
        message={enrollments.state.message}
        onRetry={enrollments.reload}
      />
    );
  }
  if (enrollments.state.status === 'empty') {
    return (
      <EmptyState
        icon={<Icon name="book" size={40} tintColor={theme.mutedForeground} />}
        title={t('progress.noCourses')}
        description={t('progress.noCoursesBody')}
        action={{
          label: t('progress.browseCatalog'),
          onPress: () => router.push('/catalog'),
        }}
      />
    );
  }

  const courses = enrollments.state.data;
  const selected = courses.find((course) => course.courseId === selectedId) ?? courses[0];

  return (
    <View style={styles.content}>
      <View style={styles.selector}>
        <ThemedText type="labelStrong" themeColor="mutedForeground">
          {t('progress.selectCourse')}
        </ThemedText>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chips}>
          {courses.map((course) => {
            const active = course.courseId === selected.courseId;
            return (
              <Pressable
                key={course.courseId}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                accessibilityLabel={course.name}
                onPress={() => setSelectedId(course.courseId)}
                style={({ pressed }) => [
                  styles.chip,
                  {
                    backgroundColor: active ? theme.primary : theme.muted,
                    borderColor: active ? theme.primary : theme.border,
                  },
                  pressed && styles.pressed,
                ]}>
                <ThemedText
                  type="labelStrong"
                  numberOfLines={1}
                  style={{ color: active ? theme.primaryForeground : theme.foreground }}>
                  {course.name}
                </ThemedText>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      <ProgressDashboard courseId={selected.courseId} courseName={selected.name} />
    </View>
  );
};

/** Student learning progress: enrolled course selector + per-course dashboard. */
const ProgressScreen = () => {
  const { state } = useSession();
  const theme = useTheme();
  const { t } = useTranslation('mobileAccount');
  const { t: tApp } = useTranslation('app');
  const { t: tCommon } = useTranslation('common');

  return (
    <Screen>
      <PageHeader
        title={tApp('headers.progress')}
        description={t('progress.description')}
        icon="insights"
      />

      {state.status === 'loading' ? <Spinner label={tApp('session.restoring')} /> : null}

      {state.status === 'signed-out' ? (
        <Card style={styles.noticeCard}>
          <EmptyState
            icon={<Icon name="lock" size={40} tintColor={theme.mutedForeground} />}
            title={state.expired ? tApp('session.expiredTitle') : tApp('session.signedOutTitle')}
            description={t('progress.signedOut')}
          />
          <Button
            label={tCommon('auth.login')}
            fullWidth
            onPress={() => router.push('/sign-in')}
          />
        </Card>
      ) : null}

      {state.status === 'error' ? (
        <ErrorState title={tApp('session.restoreErrorTitle')} message={state.message} />
      ) : null}

      {state.status === 'ready' ? <ProgressContent /> : null}
    </Screen>
  );
};

const styles = StyleSheet.create({
  content: {
    gap: spacing.lg,
  },
  selector: {
    gap: spacing.sm,
  },
  chips: {
    flexDirection: 'row',
    gap: spacing.sm,
    paddingVertical: spacing.xxs,
  },
  chip: {
    minHeight: 40,
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
    borderRadius: radii.full,
    borderWidth: 1,
    maxWidth: 240,
  },
  pressed: {
    opacity: 0.7,
  },
  dashboard: {
    gap: spacing.lg,
  },
  card: {
    gap: spacing.md,
    padding: spacing.lg,
  },
  overviewHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
  },
  completionBlock: {
    gap: spacing.xxs,
  },
  tileGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  statTile: {
    flexGrow: 1,
    flexBasis: 140,
    gap: spacing.xs,
    padding: spacing.md,
    borderRadius: radii.lg,
  },
  statLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  emptyBlock: {
    gap: spacing.xxs,
  },
  topicRow: {
    gap: spacing.xs,
    paddingBottom: spacing.sm,
  },
  topicHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  rowItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
    paddingBottom: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  attemptScore: {
    alignItems: 'flex-end',
    gap: spacing.xxs,
  },
  contentList: {
    gap: spacing.sm,
  },
  contentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  flex: {
    flex: 1,
  },
  noticeCard: {
    paddingVertical: spacing.md,
  },
});

export default ProgressScreen;
