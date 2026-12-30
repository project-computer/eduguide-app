import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useCallback, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { Button, Card, Icon, Spinner } from '@/components/ui';
import { RemoteStateView } from '@/features/learning/components/remote-state-view';
import { useRemote } from '@/features/learning/hooks';
import { useTheme } from '@/hooks/use-theme';
import { useTranslation } from '@/i18n';
import { radii, spacing } from '@/theme';
import { openExternalUrl } from '@/utils/open-external';

import { checkAnswer, fetchChunk, fetchSet, openSolution } from '../api';
import { span, setNames, type Translate } from '../names';
import { openPath } from '../navigation';
import { reviewPath } from '../paths';
import {
  leftAtStart,
  nextInPractice,
  phaseWhenOpened,
  questionNow,
  updateQuestion,
  type Phase,
  type PracticeQuery,
} from '../practice-order';
import type { HomeworkSet, PracticeQuestion, SetChunk, Solution } from '../types';
import { SetGate } from './set-gate';
import { useStartRound } from './start-round';
import { ActionFailed, TroubleView } from './trouble';

type RunnerState = {
  questions: PracticeQuestion[];
  left: number[];
  current: number;
  phase: Phase;
  lastPicked: number | null;
};

export const PracticeScreen = ({
  setId,
  chunkIndex,
  query,
}: {
  setId: string;
  chunkIndex: number;
  query: PracticeQuery;
}) => (
  <SetGate>
    {(token) => (
      <PracticeLoader setId={setId} chunkIndex={chunkIndex} query={query} token={token} />
    )}
  </SetGate>
);

const PracticeLoader = ({
  setId,
  chunkIndex,
  query,
  token,
}: {
  setId: string;
  chunkIndex: number;
  query: PracticeQuery;
  token: string;
}) => {
  const theme = useTheme();
  const { t } = useTranslation('homeworkSet');
  const tSet = t as unknown as Translate;
  const load = useCallback(
    async (authToken: string) => {
      const [set, questions] = await Promise.all([
        fetchSet(authToken, setId),
        fetchChunk(authToken, setId, chunkIndex),
      ]);
      return { set, questions };
    },
    [setId, chunkIndex],
  );
  const remote = useRemote(load);

  return (
    <SafeAreaView
      style={[styles.safe, { backgroundColor: theme.background }]}
      edges={['bottom']}>
      {remote.state.status === 'error' ? (
        <View style={styles.pad}>
          <TroubleView error={remote.state} onRetry={remote.reload} setId={setId} />
        </View>
      ) : (
        <RemoteStateView
          state={remote.state}
          onRetry={remote.reload}
          emptyMessage={tSet('loadFailed')}>
          {({ set, questions }) => {
            const chunk =
              set.chunks.find((item) => item.index === chunkIndex) ?? set.chunks[chunkIndex];
            if (!chunk || questions.length === 0) {
              return (
                <View style={styles.pad}>
                  <TroubleView error={null} onRetry={remote.reload} setId={setId} />
                </View>
              );
            }
            return (
              <PracticeRunner
                key={`${set.setId}-${chunk.index}`}
                set={set}
                chunk={chunk}
                loaded={questions}
                token={token}
                query={query}
              />
            );
          }}
        </RemoteStateView>
      )}
    </SafeAreaView>
  );
};

const StatusBox = ({
  tone,
  title,
  note,
}: {
  tone: 'right' | 'wrong' | 'watching';
  title: string;
  note: string;
}) => {
  const theme = useTheme();
  const palette =
    tone === 'right'
      ? { background: theme.done, border: theme.doneBorder, text: theme.doneForeground }
      : tone === 'wrong'
        ? { background: theme.wrong, border: theme.wrongBorder, text: theme.wrongForeground }
        : { background: theme.star, border: theme.starBorder, text: theme.starForeground };
  return (
    <View style={[styles.statusBox, { backgroundColor: palette.background, borderColor: palette.border }]}>
      <ThemedText type="labelStrong" style={{ color: palette.text }}>
        {title}
      </ThemedText>
      <ThemedText type="caption" style={{ color: theme.foreground }}>
        {note}
      </ThemedText>
    </View>
  );
};

const openUrl = (url: string): void => openExternalUrl(url);

const SolutionContent = ({
  question,
  solution,
}: {
  question: PracticeQuestion;
  solution: Solution;
}) => {
  const theme = useTheme();
  const { t } = useTranslation('homeworkSet');
  const { t: tMobile } = useTranslation('mobileLearn');
  const videoUrl = solution.videoUrl?.trim();
  const fileUrl = solution.fileUrl?.trim();
  const hasVideo = typeof videoUrl === 'string' && videoUrl.length > 0;
  const hasFile = typeof fileUrl === 'string' && fileUrl.length > 0;

  return (
    <Card style={styles.solutionCard}>
      {question.imageUrl ? (
        <Image
          source={{ uri: question.imageUrl }}
          style={styles.questionImage}
          contentFit="contain"
          accessibilityLabel={tMobile('homeworkSet.questionImageAlt')}
        />
      ) : (
        <ThemedText type="body">{question.content}</ThemedText>
      )}
      {hasVideo ? (
        <Button
          label={tMobile('homeworkSet.openVideo')}
          fullWidth
          onPress={() => openUrl(String(videoUrl))}
        />
      ) : null}
      {hasFile ? (
        <Button
          label={tMobile('homeworkSet.openFile')}
          variant="outline"
          fullWidth
          onPress={() => openUrl(String(fileUrl))}
        />
      ) : null}
      {!hasVideo && !hasFile ? (
        <ThemedText type="label" themeColor="soft">
          {t('practice.noClip')}
        </ThemedText>
      ) : null}
      <View style={[styles.solutionHint, { backgroundColor: theme.locked }]}>
        <ThemedText type="caption" themeColor="soft">
          {t('practice.watchingNote')}
        </ThemedText>
      </View>
    </Card>
  );
};

const PracticeRunner = ({
  set,
  chunk,
  loaded,
  token,
  query,
}: {
  set: HomeworkSet;
  chunk: SetChunk;
  loaded: PracticeQuestion[];
  token: string;
  query: PracticeQuery;
}) => {
  const theme = useTheme();
  const { t } = useTranslation('homeworkSet');
  const { t: tChapter } = useTranslation('chapter');
  const tSet = t as unknown as Translate;
  const tChapterFn = tChapter as unknown as Translate;
  const names = setNames(set, tSet, tChapterFn);
  const missedOnly = query.missed === '1';

  const [state, setState] = useState<RunnerState>(() => {
    const left = leftAtStart(query, chunk, loaded);
    const first = questionNow(query, loaded, left) ?? loaded[0];
    return {
      questions: loaded,
      left,
      current: first.number,
      phase: phaseWhenOpened(left, first.number),
      lastPicked: null,
    };
  });
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  const { start, pending: starting, error: startError } = useStartRound({
    setId: set.setId,
    token,
    title: names.set,
    totalQuestions: set.totalQuestions,
  });

  const question = state.questions.find((item) => item.number === state.current) ?? state.questions[0];
  const size = chunk.to - chunk.from + 1;
  const next = nextInPractice(state.left, question.number);

  const ask = async (request: () => Promise<void>) => {
    setBusy(true);
    setFailed(false);
    try {
      await request();
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  const pick = (picked: number | null) => {
    setState((prev) => ({
      ...prev,
      phase: { kind: 'answer', picked },
      lastPicked: picked,
    }));
  };

  const go = (number: number) => {
    setFailed(false);
    setState((prev) => ({
      ...prev,
      current: number,
      phase: phaseWhenOpened(prev.left, number),
      lastPicked: null,
    }));
  };

  const check = (picked: number) =>
    ask(async () => {
      const answer = question.choices[picked] ?? '';
      const response = await checkAnswer(token, set.setId, question.questionId, answer);
      setState((prev) => {
        const updated = updateQuestion(prev.questions, question.number, {
          status: response.question.status,
          answers: response.question.answers,
          solutions: response.question.solutions,
        });
        return {
          ...prev,
          questions: updated,
          left: response.correct ? prev.left.filter((n) => n !== question.number) : prev.left,
          phase: response.correct
            ? { kind: 'right', fresh: true }
            : { kind: 'wrong', picked },
          lastPicked: picked,
        };
      });
    });

  const help = () =>
    ask(async () => {
      const solution = await openSolution(token, set.setId, question.questionId);
      setState((prev) => ({
        ...prev,
        questions: updateQuestion(prev.questions, question.number, {
          solutions: question.solutions + 1,
        }),
        phase: { kind: 'solution', solution },
      }));
    });

  const answerPhase = state.phase.kind === 'answer' ? state.phase : null;

  const choiceLook = (index: number) => {
    const selectedAnswer = answerPhase?.picked === index;
    if (state.phase.kind === 'right' && state.lastPicked === index) {
      return { background: theme.done, border: theme.solved, text: theme.doneForeground };
    }
    if (state.phase.kind === 'wrong' && state.lastPicked === index) {
      return { background: theme.wrong, border: theme.destructive, text: theme.wrongForeground };
    }
    if (selectedAnswer) {
      return { background: theme.tint, border: theme.primary, text: theme.primary };
    }
    return { background: theme.card, border: theme.lineStrong, text: theme.foreground };
  };

  const renderActions = () => {
    switch (state.phase.kind) {
      case 'answer':
        return (
          <>
            <Button
              label={busy ? t('practice.checking') : t('practice.check')}
              size="lg"
              fullWidth
              loading={busy}
              disabled={state.phase.picked === null}
              onPress={() => {
                if (state.phase.kind === 'answer' && state.phase.picked !== null) {
                  void check(state.phase.picked);
                }
              }}
            />
            <Button
              label={t('practice.help')}
              variant="ghost"
              fullWidth
              disabled={busy}
              onPress={() => void help()}
            />
          </>
        );
      case 'right': {
        const note = missedOnly
          ? next === null
            ? t('missed.rightLast', { n: question.number, count: size })
            : t('missed.right', { n: question.number })
          : t(question.status === 'helped' ? 'practice.rightHelped' : 'practice.rightSelf');
        return (
          <>
            <StatusBox tone="right" title={t('practice.right')} note={note} />
            {next !== null ? (
              <Button
                label={t('practice.toQuestion', { n: next })}
                size="lg"
                fullWidth
                onPress={() => go(next)}
              />
            ) : missedOnly ? (
              <Button
                label={t('missed.quiz', {
                  span: span(chunk),
                  minutes: size * set.minutesPerQuestion,
                })}
                size="lg"
                fullWidth
                loading={starting}
                onPress={() => void start('chunk', chunk.index)}
              />
            ) : (
              <Button
                label={t('practice.toReview')}
                size="lg"
                fullWidth
                onPress={() => openPath(reviewPath(set.setId, chunk.index))}
              />
            )}
            {!state.phase.fresh ? (
              <Button
                label={t('practice.again')}
                variant="outline"
                fullWidth
                onPress={() => pick(null)}
              />
            ) : null}
            {missedOnly && next === null ? (
              <ThemedText type="caption" themeColor="soft" style={styles.center}>
                {t('missed.done')}
              </ThemedText>
            ) : null}
          </>
        );
      }
      case 'wrong':
        return (
          <>
            <StatusBox
              tone="wrong"
              title={t('practice.wrong')}
              note={t('practice.wrongNote', { n: state.phase.picked + 1 })}
            />
            <Button
              label={t('practice.solution')}
              size="lg"
              fullWidth
              loading={busy}
              onPress={() => void help()}
            />
            <Button
              label={t('practice.again')}
              variant="outline"
              fullWidth
              onPress={() => pick(null)}
            />
          </>
        );
      case 'solution':
        return (
          <>
            <StatusBox
              tone="watching"
              title={t('practice.watching', { n: question.number })}
              note={t('practice.watchingNote')}
            />
            <SolutionContent question={question} solution={state.phase.solution} />
            <Button
              label={t('practice.redo', { n: question.number })}
              size="lg"
              fullWidth
              onPress={() => pick(null)}
            />
          </>
        );
    }
  };

  return (
    <View style={styles.flex}>
      <ScrollView contentContainerStyle={styles.scrollContent}>
        <View style={styles.inner}>
          <View style={styles.topRow}>
            <View style={[styles.badge, { backgroundColor: theme.locked, borderColor: theme.line }]}>
              <ThemedText type="caption" themeColor="soft">
                {t('practice.badge')}
              </ThemedText>
            </View>
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push(reviewPath(set.setId, chunk.index) as never)}
              style={styles.reviewLink}>
              <ThemedText type="caption" style={{ color: theme.primary }}>
                {t('practice.toReview')}
              </ThemedText>
            </Pressable>
          </View>

          {missedOnly ? (
            <View
              style={[
                styles.missedStrip,
                { backgroundColor: theme.retry, borderColor: theme.retryBorder },
              ]}>
              <ThemedText type="label" style={styles.flex}>
                {t('missed.strip', { span: span(chunk) })}
                <ThemedText type="labelStrong">{t('question', { n: question.number })}</ThemedText>
                {' · '}
                {t('missed.left', { count: state.left.length })}
              </ThemedText>
              <Button
                label={t('missed.skip')}
                size="sm"
                variant="outline"
                loading={starting}
                onPress={() => void start('chunk', chunk.index)}
              />
            </View>
          ) : (
            <View style={styles.strip}>
              <ThemedText type="caption" themeColor="soft">
                {t('practice.strip', { set: names.set, span: span(chunk) })}
                <ThemedText type="labelStrong">{t('question', { n: question.number })}</ThemedText>
              </ThemedText>
              <View style={styles.numbers}>
                {state.questions.map((item) => {
                  const isCurrent = item.number === question.number;
                  const palette = isCurrent
                    ? { background: theme.card, border: theme.foreground, text: theme.foreground }
                    : item.status === 'self'
                      ? { background: theme.solved, border: theme.solved, text: theme.primaryForeground }
                      : item.status === 'helped'
                        ? { background: theme.retryStrong, border: theme.retryStrong, text: theme.primaryForeground }
                        : { background: theme.card, border: theme.lineStrong, text: theme.lockedForeground };
                  return (
                    <Pressable
                      key={item.number}
                      accessibilityRole="button"
                      accessibilityState={{ selected: isCurrent }}
                      accessibilityLabel={`${t('question', { n: item.number })} · ${t(`practice.state.${item.status}`)}`}
                      onPress={() => go(item.number)}
                      style={[
                        styles.numberChip,
                        {
                          backgroundColor: palette.background,
                          borderColor: palette.border,
                          borderWidth: isCurrent ? 2 : 1,
                        },
                      ]}>
                      <ThemedText type="labelStrong" style={{ color: palette.text }}>
                        {item.number}
                      </ThemedText>
                    </Pressable>
                  );
                })}
              </View>
              <ThemedText type="caption" themeColor="soft">
                {t('practice.legend')}
              </ThemedText>
            </View>
          )}

          <Card style={styles.questionCard}>
            <ThemedText type="subheading">
              {t('question', { n: question.number })}
            </ThemedText>
            {question.content.length > 0 ? (
              <ThemedText type="body">{question.content}</ThemedText>
            ) : null}
            {question.imageUrl ? (
              <Image
                source={{ uri: question.imageUrl }}
                style={styles.questionImage}
                contentFit="contain"
                accessibilityLabel={question.content || `question ${question.number}`}
              />
            ) : null}

            <View style={styles.choices}>
              {question.choices.map((choice, index) => {
                const look = choiceLook(index);
                const disabled = state.phase.kind !== 'answer' || busy;
                return (
                  <Pressable
                    key={`${index}-${choice.slice(0, 12)}`}
                    accessibilityRole="radio"
                    accessibilityState={{
                      selected: answerPhase?.picked === index,
                      disabled,
                    }}
                    disabled={disabled}
                    onPress={() => pick(answerPhase?.picked === index ? null : index)}
                    style={({ pressed }) => [
                      styles.choice,
                      {
                        backgroundColor: look.background,
                        borderColor: look.border,
                        opacity: pressed ? 0.85 : 1,
                      },
                    ]}>
                    <View style={[styles.choiceNumber, { backgroundColor: theme.muted }]}>
                      <ThemedText type="labelStrong" themeColor="mutedForeground">
                        {index + 1}
                      </ThemedText>
                    </View>
                    <ThemedText type="body" style={[styles.flex, { color: look.text }]}>
                      {choice}
                    </ThemedText>
                  </Pressable>
                );
              })}
            </View>
          </Card>

          <View style={styles.actions}>
            {renderActions()}
            <ActionFailed show={failed || startError} />
          </View>

          {busy ? <Spinner label={t('practice.checking')} /> : null}
        </View>
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },
  flex: {
    flex: 1,
  },
  pad: {
    flex: 1,
    padding: spacing.xl,
    justifyContent: 'center',
  },
  scrollContent: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.lg,
    paddingBottom: spacing.giant,
  },
  inner: {
    width: '100%',
    maxWidth: 720,
    alignSelf: 'center',
    gap: spacing.md,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  badge: {
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderRadius: radii.full,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xxs,
  },
  reviewLink: {
    paddingVertical: spacing.xs,
  },
  strip: {
    gap: spacing.sm,
  },
  missedStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderWidth: 1,
    borderRadius: radii.lg,
    padding: spacing.md,
  },
  numbers: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  numberChip: {
    width: 38,
    height: 38,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  questionCard: {
    padding: spacing.lg,
    gap: spacing.md,
  },
  questionImage: {
    width: '100%',
    height: 190,
    borderRadius: radii.md,
  },
  choices: {
    gap: spacing.sm,
  },
  choice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderWidth: 2,
    borderRadius: radii.lg,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    minHeight: 52,
  },
  choiceNumber: {
    width: 30,
    height: 30,
    borderRadius: radii.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actions: {
    gap: spacing.sm,
  },
  statusBox: {
    borderWidth: 1,
    borderRadius: radii.lg,
    padding: spacing.md,
    gap: spacing.xxs,
  },
  solutionCard: {
    padding: spacing.md,
    gap: spacing.sm,
  },
  solutionHint: {
    borderRadius: radii.md,
    padding: spacing.sm,
  },
  center: {
    textAlign: 'center',
  },
});
