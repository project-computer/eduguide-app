import { router } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import {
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
import { useRemote } from '@/features/learning/hooks';
import { fetchQuizById } from '@/features/quiz/api';
import type { Quiz } from '@/features/quiz/types';
import { useTheme } from '@/hooks/use-theme';
import { useTranslation } from '@/i18n';
import { radii, spacing } from '@/theme';

import {
  fetchHomeworkHistory,
  fetchQuizInfo,
  fetchSubExams,
} from '../api';
import { openExam, openTrueFalseQuiz } from '../navigation';
import type {
  HomeworkHistoryItem,
  QuizInfo,
  SubExamItem,
} from '../types';
import { HomeworkChecklistView, SubExamSetCard } from './homework-checklist';
import { HomeworkHistoryList } from './homework-history';
import { HomeworkSolutionsSection } from './homework-solutions';

type HubTab = 'homework' | 'history' | 'solutions';

type HubData = {
  info: QuizInfo | null;
  quiz: Quiz | null;
  subExams: SubExamItem[];
  history: HomeworkHistoryItem[];
};

const loadHub = async (token: string, quizId: string): Promise<HubData> => {
  const [infoResult, quizResult, subExamsResult, historyResult] = await Promise.allSettled([
    fetchQuizInfo(token, quizId),
    fetchQuizById(quizId, token),
    fetchSubExams(token, quizId),
    fetchHomeworkHistory(token, quizId),
  ]);
  if (subExamsResult.status === 'rejected') throw subExamsResult.reason;
  return {
    info: infoResult.status === 'fulfilled' ? infoResult.value : null,
    quiz: quizResult.status === 'fulfilled' ? quizResult.value : null,
    subExams: subExamsResult.value,
    history: historyResult.status === 'fulfilled' ? historyResult.value : [],
  };
};

const HubContent = ({
  quizId,
  data,
  initialTab,
  initialAttemptId,
}: {
  quizId: string;
  data: HubData;
  initialTab: HubTab;
  initialAttemptId?: string;
}) => {
  const theme = useTheme();
  const { t } = useTranslation('homework');
  const { t: tMobile } = useTranslation('mobileLearn');
  const [tab, setTab] = useState<HubTab>(initialTab);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [solutionsAttemptId, setSolutionsAttemptId] = useState<string | undefined>(
    initialAttemptId,
  );

  const sets = data.subExams;
  const selectedSet =
    sets.find((set) => set.id === selectedId) ?? (sets.length === 1 ? sets[0] : null);
  const title = data.info?.title || data.quiz?.title || t('Homework.title');
  const isTrueFalse = data.quiz?.quizType === 'TRUE_FALSE';

  const startExam = (set: SubExamItem) => {
    openExam(set.id, {
      title: set.title,
      totalQuestions: String(set.totalQuestions),
    });
  };

  const tabs: { key: HubTab; label: string }[] = [
    { key: 'homework', label: tMobile('homework.tabs.homework') },
    { key: 'history', label: tMobile('homework.tabs.history') },
    { key: 'solutions', label: tMobile('homework.tabs.solutions') },
  ];

  return (
    <View style={styles.stack}>
      <PageHeader
        title={title}
        description={t('Homework.subtitle')}
        icon="assignment"
        actions={
          isTrueFalse ? (
            <Button
              label={tMobile('homework.openTfQuiz')}
              size="sm"
              variant="outline"
              onPress={() => openTrueFalseQuiz(quizId)}
            />
          ) : undefined
        }
      />

      <View style={[styles.tabs, { backgroundColor: theme.muted, borderColor: theme.border }]}>
        {tabs.map((item) => {
          const active = tab === item.key;
          const count =
            item.key === 'history'
              ? data.history.length
              : item.key === 'homework'
                ? sets.length
                : undefined;
          return (
            <Pressable
              key={item.key}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              onPress={() => setTab(item.key)}
              style={[
                styles.tab,
                active && { backgroundColor: theme.card, borderColor: theme.border },
              ]}>
              <ThemedText
                type="labelStrong"
                style={{ color: active ? theme.foreground : theme.mutedForeground }}>
                {count === undefined ? item.label : `${item.label} (${count})`}
              </ThemedText>
            </Pressable>
          );
        })}
      </View>

      {tab === 'homework' ? (
        <Button
          label={tMobile('homework.openSet')}
          variant="outline"
          size="sm"
          onPress={() => router.push(`/homework-set/${quizId}` as never)}
          style={styles.selfStart}
        />
      ) : null}

      {tab === 'homework' ? (
        sets.length === 0 ? (
          <EmptyState
            icon={<Icon name="assignment" size={40} tintColor={theme.mutedForeground} />}
            title={t('Homework.emptyTitle')}
            description={t('Homework.emptyDesc')}
          />
        ) : selectedSet ? (
          <HomeworkChecklistView
            key={selectedSet.id}
            set={selectedSet}
            onBack={sets.length > 1 ? () => setSelectedId(null) : undefined}
            onStart={() => startExam(selectedSet)}
          />
        ) : (
          <View style={styles.stack}>
            <View style={styles.sectionHeader}>
              <ThemedText type="subheading">{t('Homework.selectSetTitle')}</ThemedText>
              <ThemedText type="caption" themeColor="mutedForeground">
                {t('Homework.selectSetSubtitle')}
              </ThemedText>
            </View>
            <View style={styles.list}>
              {sets.map((set, index) => (
                <SubExamSetCard
                  key={set.id}
                  index={index}
                  set={set}
                  onSelect={() => setSelectedId(set.id)}
                  onStart={() => startExam(set)}
                />
              ))}
            </View>
          </View>
        )
      ) : null}

      {tab === 'history' ? (
        <HomeworkHistoryList
          history={data.history}
          onOpenSolutions={(attemptId) => {
            setSolutionsAttemptId(attemptId);
            setTab('solutions');
          }}
        />
      ) : null}

      {tab === 'solutions' ? (
        <HomeworkSolutionsSection
          key={solutionsAttemptId ?? 'latest'}
          history={data.history}
          initialAttemptId={solutionsAttemptId}
        />
      ) : null}
    </View>
  );
};

const SignedOutCard = () => {
  const theme = useTheme();
  const { t } = useTranslation('common');
  return (
    <Card style={styles.signedOutCard}>
      <EmptyState
        icon={<Icon name="lock" size={40} tintColor={theme.mutedForeground} />}
        title={t('error.unauthorized')}
      />
      <Button label={t('auth.login')} fullWidth onPress={() => router.push('/sign-in' as never)} />
    </Card>
  );
};

export const HomeworkHubScreen = ({
  quizId,
  initialAttemptId,
  initialTab,
}: {
  quizId: string;
  initialAttemptId?: string;
  initialTab?: string;
}) => {
  const { t } = useTranslation('homework');
  const { t: tCommon } = useTranslation('common');
  const { state: sessionState } = useSession();
  const load = useCallback((token: string) => loadHub(token, quizId), [quizId]);
  const remote = useRemote(load);
  const resolvedTab: HubTab =
    initialTab === 'history' || initialTab === 'solutions' || initialTab === 'homework'
      ? initialTab
      : initialAttemptId
        ? 'solutions'
        : 'homework';

  if (sessionState.status === 'loading') {
    return (
      <Screen>
        <Spinner label={tCommon('common.loading')} />
      </Screen>
    );
  }

  if (sessionState.status === 'error') {
    return (
      <Screen>
        <ErrorState title={tCommon('common.error')} message={sessionState.message} />
      </Screen>
    );
  }

  if (sessionState.status !== 'ready') {
    return (
      <Screen>
        <SignedOutCard />
      </Screen>
    );
  }

  return (
    <Screen>
      <RemoteStateView
        state={remote.state}
        onRetry={remote.reload}
        emptyMessage={t('Homework.emptyTitle')}>
        {(data) => (
          <HubContent
            quizId={quizId}
            data={data}
            initialTab={resolvedTab}
            initialAttemptId={initialAttemptId}
          />
        )}
      </RemoteStateView>
    </Screen>
  );
};

const styles = StyleSheet.create({
  stack: {
    gap: spacing.lg,
  },
  tabs: {
    flexDirection: 'row',
    borderWidth: 1,
    borderRadius: radii.lg,
    padding: 4,
    gap: 4,
  },
  tab: {
    flex: 1,
    minHeight: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: 'transparent',
    paddingHorizontal: spacing.xs,
  },
  list: {
    gap: spacing.sm,
  },
  sectionHeader: {
    gap: spacing.xxs,
  },
  signedOutCard: {
    padding: spacing.lg,
    gap: spacing.sm,
  },
  selfStart: {
    alignSelf: 'flex-start',
  },
});
