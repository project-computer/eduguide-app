import { Image } from 'expo-image';
import { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Badge, Button, Card, Screen, Spinner } from '@/components/ui';
import { RemoteStateView } from '@/features/learning/components/remote-state-view';
import { useRemote } from '@/features/learning/hooks';
import { useTheme } from '@/hooks/use-theme';
import { useTranslation } from '@/i18n';
import { radii, spacing } from '@/theme';

import { fetchRoundResult, fetchSet, openSolution } from '../api';
import { ChunkMap } from './chunk-map';
import { clock, span, setNames, type SetNames, type Translate } from '../names';
import { leaveToCourseHome, openPath, replacePath } from '../navigation';
import {
  chunkTarget,
  practicePath,
  setPath,
  targetPath,
} from '../paths';
import { answerLine, rowState } from '../result-rows';
import type {
  HomeworkSet,
  RoundQuestion,
  RoundResult,
  Solution,
} from '../types';
import { SetGate } from './set-gate';
import { useStartRound } from './start-round';
import { ActionFailed, TroubleView } from './trouble';

export const ResultScreen = ({ setId, attemptId }: { setId: string; attemptId: string }) => (
  <SetGate>
    {(token) => <ResultLoader setId={setId} attemptId={attemptId} token={token} />}
  </SetGate>
);

const ResultLoader = ({
  setId,
  attemptId,
  token,
}: {
  setId: string;
  attemptId: string;
  token: string;
}) => {
  const { t } = useTranslation('homeworkSet');
  const tSet = t as unknown as Translate;
  const load = useCallback(
    async (authToken: string) => {
      const [set, result] = await Promise.all([
        fetchSet(authToken, setId),
        fetchRoundResult(authToken, setId, attemptId),
      ]);
      let full: RoundResult | null = null;
      if (result.kind === 'retry' && set.retryOf) {
        full = await fetchRoundResult(authToken, setId, set.retryOf).catch(() => null);
      }
      return { set, result, full };
    },
    [setId, attemptId],
  );
  const remote = useRemote(load);

  return (
    <Screen>
      {remote.state.status === 'error' ? (
        <TroubleView error={remote.state} onRetry={remote.reload} setId={setId} />
      ) : (
        <RemoteStateView
          state={remote.state}
          onRetry={remote.reload}
          emptyMessage={tSet('loadFailed')}>
          {({ set, result, full }) => (
            <ResultContent
              key={result.attemptId}
              set={set}
              result={result}
              full={full}
              token={token}
            />
          )}
        </RemoteStateView>
      )}
    </Screen>
  );
};

import { openExternalUrl } from '@/utils/open-external';

const openUrl = (url: string): void => openExternalUrl(url);

const SolutionLinks = ({ solution }: { solution: Solution }) => {
  const { t } = useTranslation('homeworkSet');
  const { t: tMobile } = useTranslation('mobileLearn');
  const videoUrl = solution.videoUrl?.trim();
  const fileUrl = solution.fileUrl?.trim();
  const hasVideo = typeof videoUrl === 'string' && videoUrl.length > 0;
  const hasFile = typeof fileUrl === 'string' && fileUrl.length > 0;
  if (!hasVideo && !hasFile) {
    return (
      <ThemedText type="label" themeColor="soft">
        {t('practice.noClip')}
      </ThemedText>
    );
  }
  return (
    <View style={styles.solutionLinks}>
      {hasVideo ? (
        <Button
          label={tMobile('homeworkSet.openVideo')}
          size="sm"
          onPress={() => openUrl(String(videoUrl))}
        />
      ) : null}
      {hasFile ? (
        <Button
          label={tMobile('homeworkSet.openFile')}
          size="sm"
          variant="outline"
          onPress={() => openUrl(String(fileUrl))}
        />
      ) : null}
    </View>
  );
};

const ResultQuestionRow = ({
  question,
  expanded,
  loading,
  error,
  solution,
  onToggle,
}: {
  question: RoundQuestion;
  expanded: boolean;
  loading: boolean;
  error: boolean;
  solution: Solution | undefined;
  onToggle: () => void;
}) => {
  const theme = useTheme();
  const { t } = useTranslation('homeworkSet');
  const { t: tMobile } = useTranslation('mobileLearn');
  const tSet = t as unknown as Translate;
  const state = rowState(question);
  const badgeText =
    state === 'right'
      ? tSet('result.right')
      : state === 'wrong'
        ? tSet('result.wrong')
        : tSet('result.noneOnly');

  return (
    <Card style={styles.questionRow}>
      <View style={styles.questionHeader}>
        <View style={[styles.numberChip, { backgroundColor: theme.locked }]}>
          <ThemedText type="labelStrong" themeColor="soft">
            {question.number}
          </ThemedText>
        </View>
        <ThemedText type="labelStrong" style={styles.flex}>
          {tSet('question', { n: question.number })}
        </ThemedText>
        <Badge
          variant={
            state === 'right' ? 'success' : state === 'wrong' ? 'destructive' : 'secondary'
          }>
          {badgeText}
        </Badge>
      </View>

      {question.content.length > 0 ? (
        <ThemedText type="body">{question.content}</ThemedText>
      ) : null}
      {question.imageUrl ? (
        <Image
          source={{ uri: question.imageUrl }}
          style={styles.questionImage}
          contentFit="contain"
          accessibilityLabel={tMobile('homeworkSet.questionImageAlt')}
        />
      ) : null}
      <ThemedText
        type="label"
        style={{ color: state === 'right' ? theme.doneForeground : theme.soft }}>
        {answerLine(question, tSet)}
      </ThemedText>

      <View style={styles.questionActions}>
        <Button
          label={expanded ? tMobile('homeworkSet.hideSolution') : tSet('result.solution')}
          size="sm"
          variant="outline"
          onPress={onToggle}
        />
      </View>

      {expanded ? (
        <View style={[styles.solutionBox, { backgroundColor: theme.muted, borderColor: theme.border }]}>
          {loading ? (
            <Spinner />
          ) : error ? (
            <ThemedText type="caption" style={{ color: theme.destructive }}>
              {tSet('actionFailed')}
            </ThemedText>
          ) : solution ? (
            <SolutionLinks solution={solution} />
          ) : (
            <Spinner />
          )}
        </View>
      ) : null}
    </Card>
  );
};

const ScoreCard = ({
  what,
  score,
  verdict,
  good,
  time,
  extra,
}: {
  what: string;
  score: string;
  verdict: string;
  good: boolean;
  time: string;
  extra?: string;
}) => {
  const theme = useTheme();
  const tone = good ? theme.doneForeground : theme.retryStrong;
  return (
    <Card style={styles.scoreCard}>
      <ThemedText type="label" themeColor="soft">
        {what}
      </ThemedText>
      <ThemedText style={[styles.bigScore, { color: tone }]}>{score}</ThemedText>
      <ThemedText type="labelStrong" style={{ color: good ? theme.doneForeground : theme.retryForeground }}>
        {verdict}
      </ThemedText>
      <ThemedText type="caption" themeColor="soft">
        {time}
      </ThemedText>
      {extra ? (
        <ThemedText type="labelStrong" style={styles.extra}>
          {extra}
        </ThemedText>
      ) : null}
    </Card>
  );
};

type ResultAction = {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'outline' | 'secondary';
  loading?: boolean;
};

const ResultContent = ({
  set,
  result,
  full,
  token,
}: {
  set: HomeworkSet;
  result: RoundResult;
  full: RoundResult | null;
  token: string;
}) => {
  const theme = useTheme();
  const { t } = useTranslation('homeworkSet');
  const { t: tChapter } = useTranslation('chapter');
  const tSet = t as unknown as Translate;
  const names: SetNames = setNames(set, tSet, tChapter as unknown as Translate);
  const { start, pending: starting, error: startError } = useStartRound({
    setId: set.setId,
    token,
    title: names.set,
    totalQuestions: set.totalQuestions,
  });

  const [expanded, setExpanded] = useState<number | null>(null);
  const [solutions, setSolutions] = useState<Record<string, Solution>>(() => {
    const initial: Record<string, Solution> = {};
    for (const question of result.questions) {
      if (question.solution) initial[question.questionId] = question.solution;
    }
    return initial;
  });
  const [solutionLoading, setSolutionLoading] = useState<number | null>(null);
  const [solutionError, setSolutionError] = useState<number | null>(null);

  const toggleSolution = async (question: RoundQuestion) => {
    if (expanded === question.number) {
      setExpanded(null);
      return;
    }
    setExpanded(question.number);
    setSolutionError(null);
    if (solutions[question.questionId]) return;
    setSolutionLoading(question.number);
    try {
      const solution = await openSolution(token, set.setId, question.questionId);
      setSolutions((prev) => ({ ...prev, [question.questionId]: solution }));
    } catch {
      setSolutionError(question.number);
    } finally {
      setSolutionLoading(null);
    }
  };

  const chunkInfo =
    result.kind === 'chunk'
      ? set.chunks.find((chunk) => chunk.index === (result.chunk ?? 0)) ?? set.chunks[result.chunk ?? 0]
      : undefined;
  const range = chunkInfo ? span(chunkInfo) : '';
  const isChunk = result.kind === 'chunk';
  const isRetry = result.kind === 'retry';
  const total = Math.max(1, result.totalQuestions);
  const percent = Math.round((result.correctAnswers * 100) / total);
  const overallPassed = isRetry ? set.status === 'passed' || result.passed : result.passed;
  const nextChunk = set.chunks.find((chunk) => chunk.status === 'open');

  const badge = isChunk
    ? tSet('chunkResult.badge', { span: range, n: result.number })
    : tSet(isRetry ? 'fullResult.badgeRetry' : 'fullResult.badge', {
        name: names.exam,
        n: result.number,
      });
  const what = isChunk
    ? tSet('chunkResult.what', { set: names.set, span: range })
    : tSet('fullResult.what', {
        name: names.exam,
        count: result.totalQuestions,
        chapter: names.chapter,
      });
  const verdict = isChunk
    ? result.passed
      ? tSet('chunkResult.passed', { span: range })
      : tSet('chunkResult.failed')
    : overallPassed
      ? tSet('fullResult.passed', { percent, pass: set.passPercent })
      : tSet('fullResult.failed', { percent, pass: set.passPercent });
  const extra =
    isRetry && overallPassed && full
      ? tSet('fullResult.retried', {
          n: result.number,
          correct: result.correctAnswers,
          total: result.totalQuestions,
        })
      : undefined;

  const actions: ResultAction[] = [];
  const goSet = () => openPath(setPath(set.setId));

  if (isChunk) {
    if (result.passed) {
      if (nextChunk) {
        actions.push({
          label: tSet('chunkResult.next', { span: span(nextChunk) }),
          onPress: () => {
            const path = targetPath(set.setId, chunkTarget(set, nextChunk.index));
            if (path) openPath(path);
          },
        });
      } else {
        actions.push({
          label: tSet('chunkResult.nextFull', {
            name: names.exam,
            count: set.totalQuestions,
            minutes: set.totalQuestions * set.minutesPerQuestion,
          }),
          onPress: () => void start('full', 0),
          loading: starting,
        });
      }
    } else {
      const wrong = result.questions.filter((question) => !question.correct);
      const missedFirst = (chunkInfo?.toPractise.length ?? 0) > 0;
      const left = missedFirst
        ? chunkInfo!.toPractise
        : wrong.map((question) => question.number);
      if (left.length > 0) {
        actions.push({
          label: tSet('chunkResult.practise', { list: left.join(', ') }),
          onPress: () =>
            openPath(
              practicePath(set.setId, chunkInfo?.index ?? result.chunk ?? 0, {
                question: left[0],
                missed: missedFirst,
                again: missedFirst ? undefined : left,
              }),
            ),
        });
      }
      actions.push({
        label: tSet('chunkResult.quiz', { span: range, minutes: result.minutes }),
        variant: left.length > 0 ? 'outline' : 'primary',
        onPress: () => void start('chunk', chunkInfo?.index ?? result.chunk ?? 0),
        loading: starting,
      });
    }
    actions.push({
      label: tSet('chunkResult.all', { set: names.set }),
      variant: 'secondary',
      onPress: goSet,
    });
  } else if (overallPassed) {
    if (set.nextSet) {
      actions.push({
        label: tSet('done.next', { name: tSet('name', { n: set.nextSet.number }) }),
        onPress: () => replacePath(setPath(set.nextSet!.setId)),
      });
    } else {
      actions.push({
        label: tSet('done.homePlain'),
        onPress: leaveToCourseHome,
      });
    }
    actions.push({
      label: tSet('chunkResult.all', { set: names.set }),
      variant: 'secondary',
      onPress: goSet,
    });
  } else {
    actions.push({
      label: tSet('fullResult.practise'),
      onPress: goSet,
    });
    const retryCount =
      set.remaining.length > 0
        ? set.remaining.length
        : result.questions.filter((question) => !question.correct).length;
    if (set.status === 'retry') {
      actions.push({
        label:
          set.next.kind === 'retry' && set.next.running
            ? tSet('fullResult.retryResume')
            : tSet('fullResult.retry', {
                count: retryCount,
                minutes: retryCount * set.minutesPerQuestion,
              }),
        variant: 'outline',
        onPress: () => void start('retry', 0),
        loading: starting,
      });
    } else {
      actions.push({
        label: tSet('fullResult.again', {
          count: set.totalQuestions,
          minutes: result.minutes,
        }),
        variant: 'outline',
        onPress: () => void start('full', 0),
        loading: starting,
      });
    }
    actions.push({
      label: tSet('chunkResult.all', { set: names.set }),
      variant: 'secondary',
      onPress: goSet,
    });
  }

  return (
    <View style={styles.container}>
      <View style={[styles.badge, { backgroundColor: theme.locked, borderColor: theme.line }]}>
        <ThemedText type="caption" themeColor="soft">
          {badge}
        </ThemedText>
      </View>

      <ScoreCard
        what={what}
        score={tSet('result.score', {
          correct: result.correctAnswers,
          total: result.totalQuestions,
        })}
        verdict={verdict}
        good={overallPassed}
        time={tSet('result.time', {
          time: clock(result.timeSpentSeconds),
          limit: clock(result.minutes * 60),
        })}
        extra={extra}
      />

      {isChunk && result.passed ? (
        <ChunkMap set={set} current={nextChunk?.index} />
      ) : null}

      <View style={styles.questionsHeader}>
        <ThemedText type="subheading">{tSet('fullResult.all')}</ThemedText>
        <ThemedText type="caption" themeColor="soft">
          {tSet('fullResult.wrongCount', {
            count: result.questions.filter((question) => !question.correct).length,
          })}
        </ThemedText>
      </View>

      <View style={styles.questions}>
        {result.questions.map((question) => (
          <ResultQuestionRow
            key={`${question.number}-${question.questionId}`}
            question={question}
            expanded={expanded === question.number}
            loading={solutionLoading === question.number}
            error={solutionError === question.number}
            solution={solutions[question.questionId]}
            onToggle={() => void toggleSolution(question)}
          />
        ))}
      </View>

      <ActionFailed show={startError} />
      <View style={styles.actions}>
        {actions.map((action) => (
          <Button
            key={action.label}
            label={action.label}
            variant={action.variant ?? 'primary'}
            size="lg"
            fullWidth
            loading={action.loading}
            onPress={action.onPress}
          />
        ))}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    gap: spacing.md,
    width: '100%',
    maxWidth: 760,
    alignSelf: 'center',
  },
  flex: {
    flex: 1,
  },
  badge: {
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderRadius: radii.full,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xxs,
  },
  scoreCard: {
    padding: spacing.lg,
    gap: spacing.xs,
  },
  bigScore: {
    fontSize: 36,
    lineHeight: 44,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  extra: {
    borderTopWidth: 1,
    borderTopColor: 'rgba(128,128,128,0.25)',
    paddingTop: spacing.sm,
    marginTop: spacing.xs,
  },
  questionsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  questions: {
    gap: spacing.sm,
  },
  questionRow: {
    padding: spacing.md,
    gap: spacing.sm,
  },
  questionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  numberChip: {
    width: 30,
    height: 30,
    borderRadius: radii.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  questionImage: {
    width: '100%',
    height: 160,
    borderRadius: radii.md,
  },
  questionActions: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  solutionBox: {
    borderWidth: 1,
    borderRadius: radii.md,
    padding: spacing.md,
    gap: spacing.xs,
  },
  solutionLinks: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  actions: {
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
});
