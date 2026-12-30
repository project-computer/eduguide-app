import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import {
  Badge,
  Card,
  EmptyState,
  Icon,
  PageHeader,
  Screen,
  type IconName,
} from '@/components/ui';
import { clockText } from '@/features/home/home-state';
import { useRunningExams, useSecondsLeft } from '@/features/home/hooks';
import type { RunningExam } from '@/features/home/models';
import { RemoteStateView } from '@/features/learning/components/remote-state-view';
import { useTheme } from '@/hooks/use-theme';
import { useTranslation } from '@/i18n';
import { radii, spacing } from '@/theme';

const RunningExamCard = ({
  exam,
  clockOffsetMs,
}: {
  exam: RunningExam;
  clockOffsetMs: number;
}) => {
  const { t } = useTranslation('home');
  const { t: tMobile } = useTranslation('mobileExam');
  const theme = useTheme();
  const left = useSecondsLeft(exam.dueAt, clockOffsetMs);

  const open = (): void => {
    const params: Record<string, string> = {
      quizId: exam.quizId,
      attemptId: exam.attemptId,
      title: exam.title,
      totalQuestions: String(exam.totalQuestions),
    };
    if (exam.homework) {
      // Running homework-set rounds resume in the same workspace; `setId`
      // tells it to hand the result over to the homework-set result route.
      params.setId = exam.homework.setId;
      params.kind = exam.homework.kind;
      if (exam.homework.chunk !== null) params.chunk = String(exam.homework.chunk);
    }
    router.push({ pathname: '/exam/[quizId]', params } as never);
  };

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${exam.title} · ${t('exam.action')}`}
      onPress={open}
      style={({ pressed }) => [pressed && styles.pressed]}>
      <Card style={styles.runningCard}>
        <View style={styles.runningTop}>
          <View style={styles.runningTitleBlock}>
            <ThemedText type="caption" themeColor="mutedForeground" numberOfLines={1}>
              {exam.courseName}
            </ThemedText>
            <ThemedText type="labelStrong" style={styles.runningTitle}>
              {exam.title}
            </ThemedText>
          </View>
          <Badge variant="destructive">{`${t('exam.left')} ${clockText(left)}`}</Badge>
        </View>
        <View style={styles.runningMeta}>
          <ThemedText type="label" themeColor="mutedForeground">
            {t('exam.answered', { done: exam.answered, total: exam.totalQuestions })}
          </ThemedText>
          <View style={styles.runningAction}>
            <ThemedText type="labelStrong" style={{ color: theme.primary }}>
              {tMobile('hub.open')}
            </ThemedText>
            <Icon name="chevronRight" size={14} tintColor={theme.primary} />
          </View>
        </View>
      </Card>
    </Pressable>
  );
};

const LinkCard = ({
  icon,
  title,
  description,
  onPress,
}: {
  icon: IconName;
  title: string;
  description: string;
  onPress: () => void;
}) => {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      onPress={onPress}
      style={({ pressed }) => [pressed && styles.pressed]}>
      <Card style={styles.linkCard}>
        <View style={[styles.iconChip, { backgroundColor: theme.accentBlueSoft }]}>
          <Icon name={icon} size={22} tintColor={theme.primary} />
        </View>
        <View style={styles.linkText}>
          <ThemedText type="labelStrong" style={styles.linkTitle}>
            {title}
          </ThemedText>
          <ThemedText type="caption" themeColor="mutedForeground">
            {description}
          </ThemedText>
        </View>
        <Icon name="chevronRight" size={18} tintColor={theme.mutedForeground} />
      </Card>
    </Pressable>
  );
};

/** Exam hub: exams in progress, then links to mock, starred and mixed exams. */
const ExamHubScreen = () => {
  const { t: tApp } = useTranslation('app');
  const { t } = useTranslation('mobileExam');
  const theme = useTheme();
  const exams = useRunningExams();

  return (
    <Screen>
      <PageHeader
        title={tApp('headers.examinations')}
        description={tApp('exam.description')}
        icon="assignment"
      />

      <View style={styles.section}>
        <ThemedText type="subheading">{t('hub.running')}</ThemedText>
        <RemoteStateView
          state={exams.state}
          emptyMessage={t('hub.noRunning')}
          onRetry={exams.reload}>
          {(data) =>
            data.items.length === 0 ? (
              <EmptyState
                icon={<Icon name="assignment" size={40} tintColor={theme.mutedForeground} />}
                title={t('hub.noRunning')}
                description={t('hub.noRunningHint')}
              />
            ) : (
              <View style={styles.runningList}>
                {data.items.map((exam) => (
                  <RunningExamCard
                    key={exam.attemptId}
                    exam={exam}
                    clockOffsetMs={data.clockOffsetMs}
                  />
                ))}
              </View>
            )
          }
        </RemoteStateView>
      </View>

      <View style={styles.section}>
        <ThemedText type="subheading">{t('hub.more')}</ThemedText>
        <View style={styles.linkList}>
          <LinkCard
            icon="assignment"
            title={t('hub.mockTitle')}
            description={t('hub.mockDesc')}
            onPress={() => router.push('/exam/mock' as never)}
          />
          <LinkCard
            icon="star"
            title={t('hub.starredTitle')}
            description={t('hub.starredDesc')}
            onPress={() => router.push('/exam/starred' as never)}
          />
          <LinkCard
            icon="library"
            title={t('hub.mixedTitle')}
            description={t('hub.mixedDesc')}
            onPress={() => router.push('/exam/mixed' as never)}
          />
        </View>

        <Card style={styles.hintCard}>
          <View style={[styles.iconChip, { backgroundColor: theme.muted }]}>
            <Icon name="book" size={22} tintColor={theme.foreground} />
          </View>
          <View style={styles.linkText}>
            <ThemedText type="labelStrong">{t('hub.courseQuizTitle')}</ThemedText>
            <ThemedText type="caption" themeColor="mutedForeground">
              {t('hub.courseQuizDesc')}
            </ThemedText>
          </View>
        </Card>
      </View>
    </Screen>
  );
};

const styles = StyleSheet.create({
  section: {
    gap: spacing.md,
  },
  runningList: {
    gap: spacing.sm,
  },
  runningCard: {
    gap: spacing.sm,
    padding: spacing.lg,
  },
  runningTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
  },
  runningTitleBlock: {
    flex: 1,
    gap: 2,
  },
  runningTitle: {
    fontSize: 16,
    lineHeight: 22,
  },
  runningMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  runningAction: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  linkList: {
    gap: spacing.sm,
  },
  linkCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.lg,
  },
  hintCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
    padding: spacing.lg,
  },
  iconChip: {
    width: 44,
    height: 44,
    borderRadius: radii.xl,
    alignItems: 'center',
    justifyContent: 'center',
  },
  linkText: {
    flex: 1,
    gap: 2,
  },
  linkTitle: {
    fontSize: 16,
    lineHeight: 22,
  },
  pressed: {
    opacity: 0.75,
  },
});

export default ExamHubScreen;
