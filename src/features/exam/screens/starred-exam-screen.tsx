import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useState } from 'react';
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
import { describeError } from '@/features/learning/api/client';
import { useTheme } from '@/hooks/use-theme';
import { useTranslation } from '@/i18n';
import { fontFamilies, radii, spacing } from '@/theme';

import { requireExamApi } from '../api';
import { ExamAuthBoundary } from '../components/exam-auth-boundary';
import { setPendingAttempt } from '../handoff';
import { useStarredQuestionsData } from '../hooks';
import type { StarredQuestionItem } from '../types';

const MINUTES_PER_QUESTION = 3;

export const StarredExamScreen = () => (
  <ExamAuthBoundary>
    <StarredExamView />
  </ExamAuthBoundary>
);

const StarredQuestionCard = ({
  item,
  index,
  expanded,
  busy,
  onToggleExpand,
  onUnstar,
}: {
  item: StarredQuestionItem;
  index: number;
  expanded: boolean;
  busy: boolean;
  onToggleExpand: () => void;
  onUnstar: () => void;
}) => {
  const { t } = useTranslation('mobileExam');
  const { t: tExam } = useTranslation('exam');
  const theme = useTheme();

  return (
    <View style={[styles.qCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
      <View style={styles.qHeader}>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded }}
          accessibilityLabel={`${expanded ? t('starred.collapse') : t('starred.expand')} · ${item.content}`}
          onPress={onToggleExpand}
          style={styles.qMain}>
          <View style={[styles.qIndex, { backgroundColor: theme.muted }]}>
            <ThemedText type="caption" style={styles.qIndexText}>
              {index + 1}
            </ThemedText>
          </View>
          <View style={styles.qText}>
            <ThemedText type="label" numberOfLines={expanded ? undefined : 2}>
              {item.content}
            </ThemedText>
            <View style={styles.tagRow}>
              {item.courseName ? (
                <ThemedText type="caption" themeColor="mutedForeground">
                  {item.courseName}
                </ThemedText>
              ) : null}
              {item.questionType ? (
                <Badge variant="secondary">{item.questionType}</Badge>
              ) : null}
              {item.homework ? (
                <Badge variant="outline">
                  {t('starred.homeworkTag', {
                    set: item.homework.set,
                    question: item.homework.question,
                  })}
                </Badge>
              ) : null}
              {item.wasIncorrect ? <Badge variant="warning">{t('starred.wasIncorrect')}</Badge> : null}
            </View>
          </View>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={tExam('unstarQuestion')}
          accessibilityState={{ disabled: busy, busy }}
          disabled={busy}
          onPress={onUnstar}
          hitSlop={8}
          style={({ pressed }) => [styles.starButton, pressed && styles.pressed]}>
          <Icon name="star" size={20} tintColor={theme.starIcon} />
        </Pressable>
      </View>

      {expanded ? (
        <View style={[styles.qBody, { borderTopColor: theme.line }]}>
          {item.imageUrl ? (
            <View style={[styles.imageWrap, { backgroundColor: theme.muted }]}>
              <Image
                source={{ uri: item.imageUrl }}
                style={styles.image}
                contentFit="contain"
                accessible
                accessibilityLabel={t('starred.image')}
              />
            </View>
          ) : null}
          {item.choices.length > 0 ? (
            <View style={styles.choices}>
              <ThemedText type="caption" themeColor="mutedForeground">
                {t('starred.choicesTitle')}
              </ThemedText>
              {item.choices.map((choice, i) => (
                <ThemedText key={`${i}-${choice}`} type="label">
                  {i + 1}. {choice}
                </ThemedText>
              ))}
            </View>
          ) : null}
        </View>
      ) : null}
      <Pressable
        accessibilityRole="button"
        onPress={onToggleExpand}
        style={styles.expandToggle}>
        <ThemedText type="caption" style={{ color: theme.primary }}>
          {expanded ? t('starred.collapse') : t('starred.expand')}
        </ThemedText>
        <Icon name={expanded ? 'chevronUp' : 'chevronDown'} size={14} tintColor={theme.primary} />
      </Pressable>
    </View>
  );
};

const StarredExamView = () => {
  const { t } = useTranslation('mobileExam');
  const { t: tExam } = useTranslation('exam');
  const theme = useTheme();
  const { session } = useSession();
  const token = session?.token ?? null;

  const starredRes = useStarredQuestionsData();
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const items = starredRes.state.status === 'ready' ? starredRes.state.data : [];
  const count = items.length;
  const totalMinutes = count * MINUTES_PER_QUESTION;

  const handleStart = async (): Promise<void> => {
    if (!token || starting || count === 0) return;
    setStarting(true);
    setError(null);
    try {
      const data = await requireExamApi().startStarredExam(token);
      setPendingAttempt(data);
      router.push(`/exam/${data.quizId}` as never);
    } catch (err) {
      setError(`${t('starred.startFailed')} · ${describeError(err)}`);
    } finally {
      setStarting(false);
    }
  };

  const handleUnstar = async (questionId: string): Promise<void> => {
    if (!token || busyId !== null) return;
    setBusyId(questionId);
    setError(null);
    try {
      await requireExamApi().toggleStarQuestion(token, questionId);
      starredRes.reload();
    } catch (err) {
      setError(`${t('starred.unstarFailed')} · ${describeError(err)}`);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <Screen>
      <PageHeader
        title={tExam('starredList.title')}
        description={tExam('starredList.subtitle')}
        icon="star"
      />

      <Card style={[styles.introCard, { backgroundColor: theme.star, borderColor: theme.starBorder }]}>
        <View style={styles.introHeader}>
          <View style={[styles.introIcon, { backgroundColor: theme.card }]}>
            <Icon name="star" size={22} tintColor={theme.starIcon} />
          </View>
          <View style={styles.introText}>
            <ThemedText type="labelStrong">{tExam('starredList.infoTitle')}</ThemedText>
            <ThemedText type="label" style={{ color: theme.starForeground }}>
              {tExam('starredList.infoBody')}
            </ThemedText>
          </View>
        </View>

        {count > 0 ? (
          <>
            <View style={styles.statsRow}>
              <View style={[styles.stat, { backgroundColor: theme.card, borderColor: theme.starBorder }]}>
                <ThemedText style={styles.statValue}>{count}</ThemedText>
                <ThemedText type="caption" themeColor="mutedForeground">
                  {tExam('starredList.stats.questions')}
                </ThemedText>
              </View>
              <View style={[styles.stat, { backgroundColor: theme.card, borderColor: theme.starBorder }]}>
                <ThemedText style={styles.statValue}>{MINUTES_PER_QUESTION}</ThemedText>
                <ThemedText type="caption" themeColor="mutedForeground">
                  {tExam('starredList.stats.minutesPerQuestion')}
                </ThemedText>
              </View>
              <View style={[styles.stat, { backgroundColor: theme.card, borderColor: theme.starBorder }]}>
                <ThemedText style={styles.statValue}>{totalMinutes}</ThemedText>
                <ThemedText type="caption" themeColor="mutedForeground">
                  {tExam('starredList.stats.totalMinutes')}
                </ThemedText>
              </View>
            </View>
            <Button
              label={starting ? tExam('starredList.starting') : tExam('starredList.startButton', { count })}
              onPress={() => {
                void handleStart();
              }}
              disabled={starting}
              loading={starting}
              size="lg"
              fullWidth
            />
          </>
        ) : null}
      </Card>

      {error ? (
        <View
          accessibilityRole="alert"
          style={[
            styles.errorBanner,
            { backgroundColor: theme.accentRedSoft, borderColor: theme.wrongBorder },
          ]}>
          <ThemedText type="label" style={{ color: theme.destructive }}>
            {error}
          </ThemedText>
        </View>
      ) : null}

      {starredRes.state.status === 'loading' ? (
        <Spinner label={tExam('starredList.loading')} />
      ) : starredRes.state.status === 'error' ? (
        <ErrorState
          title={t('common.loadFailed')}
          message={starredRes.state.message}
          onRetry={starredRes.reload}
          retryLabel={t('common.retry')}
        />
      ) : count === 0 ? (
        <EmptyState
          icon={<Icon name="starOutline" size={40} tintColor={theme.mutedForeground} />}
          title={tExam('starredList.empty.title')}
          description={tExam('starredList.empty.body')}
        />
      ) : (
        <View style={styles.list}>
          <ThemedText type="labelStrong" themeColor="mutedForeground">
            {tExam('starredList.count', { count })}
          </ThemedText>
          {items.map((item, index) => (
            <StarredQuestionCard
              key={item.questionId}
              item={item}
              index={index}
              expanded={expandedId === item.questionId}
              busy={busyId === item.questionId}
              onToggleExpand={() =>
                setExpandedId((prev) => (prev === item.questionId ? null : item.questionId))
              }
              onUnstar={() => {
                void handleUnstar(item.questionId);
              }}
            />
          ))}
        </View>
      )}
    </Screen>
  );
};

const styles = StyleSheet.create({
  introCard: {
    gap: spacing.lg,
    padding: spacing.lg,
  },
  introHeader: {
    flexDirection: 'row',
    gap: spacing.md,
    alignItems: 'flex-start',
  },
  introIcon: {
    width: 44,
    height: 44,
    borderRadius: radii.xl,
    alignItems: 'center',
    justifyContent: 'center',
  },
  introText: {
    flex: 1,
    gap: spacing.xs,
  },
  statsRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  stat: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
    borderRadius: radii.xl,
    borderWidth: 1,
    paddingHorizontal: spacing.xs,
    paddingVertical: spacing.sm,
  },
  statValue: {
    fontSize: 22,
    lineHeight: 28,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  errorBanner: {
    borderRadius: radii.xl,
    borderWidth: 1,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  list: {
    gap: spacing.sm,
  },
  qCard: {
    borderRadius: radii.xl,
    borderWidth: 1,
    overflow: 'hidden',
  },
  qHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  qMain: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    padding: spacing.md,
    paddingRight: 0,
  },
  qIndex: {
    width: 28,
    height: 28,
    borderRadius: radii.full,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  qIndexText: {
    fontFamily: fontFamilies.bold,
  },
  qText: {
    flex: 1,
    gap: spacing.xs,
  },
  tagRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing.xs,
  },
  starButton: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  qBody: {
    gap: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
    paddingBottom: spacing.xs,
    marginLeft: spacing.xl,
  },
  imageWrap: {
    height: 180,
    borderRadius: radii.lg,
    overflow: 'hidden',
  },
  image: {
    width: '100%',
    height: '100%',
  },
  choices: {
    gap: spacing.xs,
  },
  expandToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    minHeight: 36,
    marginLeft: spacing.xl,
  },
  pressed: {
    opacity: 0.7,
  },
});
