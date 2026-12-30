import { Image } from 'expo-image';
import { useCallback } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Button, Card, Screen } from '@/components/ui';
import { RemoteStateView } from '@/features/learning/components/remote-state-view';
import { useRemote } from '@/features/learning/hooks';
import { useTheme } from '@/hooks/use-theme';
import { useTranslation } from '@/i18n';
import { radii, spacing } from '@/theme';

import { fetchChunk, fetchSet } from '../api';
import { buildStepText } from '../next-step';
import { span, setNames, type Translate } from '../names';
import { openPath } from '../navigation';
import { practicePath } from '../paths';
import { solved } from '../practice-order';
import type { HomeworkSet, PracticeQuestion, QuestionState, SetChunk } from '../types';
import { SetGate } from './set-gate';
import { useStartRound } from './start-round';
import { ActionFailed, TroubleView } from './trouble';

export const ReviewScreen = ({ setId, chunkIndex }: { setId: string; chunkIndex: number }) => (
  <SetGate>
    {(token) => <ReviewLoader setId={setId} chunkIndex={chunkIndex} token={token} />}
  </SetGate>
);

const ReviewLoader = ({
  setId,
  chunkIndex,
  token,
}: {
  setId: string;
  chunkIndex: number;
  token: string;
}) => {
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
    <Screen>
      {remote.state.status === 'error' ? (
        <TroubleView error={remote.state} onRetry={remote.reload} setId={setId} />
      ) : (
        <RemoteStateView
          state={remote.state}
          onRetry={remote.reload}
          emptyMessage={tSet('loadFailed')}>
          {({ set, questions }) => {
            const chunk =
              set.chunks.find((item) => item.index === chunkIndex) ?? set.chunks[chunkIndex];
            if (!chunk) {
              return <TroubleView error={null} onRetry={remote.reload} setId={setId} />;
            }
            return (
              <ReviewView
                key={`${set.setId}-${chunk.index}`}
                set={set}
                chunk={chunk}
                questions={questions}
                token={token}
              />
            );
          }}
        </RemoteStateView>
      )}
    </Screen>
  );
};

const tagPalette = (status: QuestionState, theme: ReturnType<typeof useTheme>) => {
  switch (status) {
    case 'self':
      return { background: theme.done, border: theme.doneBorder, text: theme.doneForeground };
    case 'helped':
      return { background: theme.retry, border: theme.retryBorder, text: theme.retryForeground };
    case 'wrong':
      return { background: theme.wrong, border: theme.wrongBorder, text: theme.wrongForeground };
    case 'todo':
      return { background: theme.locked, border: theme.line, text: theme.soft };
  }
};

const ReviewView = ({
  set,
  chunk,
  questions,
  token,
}: {
  set: HomeworkSet;
  chunk: SetChunk;
  questions: PracticeQuestion[];
  token: string;
}) => {
  const theme = useTheme();
  const { t } = useTranslation('homeworkSet');
  const { t: tChapter } = useTranslation('chapter');
  const tSet = t as unknown as Translate;
  const names = setNames(set, tSet, tChapter as unknown as Translate);
  const { start, pending, error } = useStartRound({
    setId: set.setId,
    token,
    title: names.set,
    totalQuestions: set.totalQuestions,
  });

  const range = span(chunk);
  const count = questions.length;
  const minutes = count * set.minutesPerQuestion;
  const passed = chunk.status === 'passed';
  const done = questions.filter(solved).length;
  const again = questions.filter((question) => question.status !== 'self').map((question) => question.number);
  const running = set.next.kind === 'chunk_quiz' && set.next.chunk === chunk.index && !!set.next.running;
  const nextText = buildStepText(set, tSet, names);

  return (
    <View style={styles.container}>
      <View style={[styles.badge, { backgroundColor: theme.locked, borderColor: theme.line }]}>
        <ThemedText type="caption" themeColor="soft">
          {tSet('review.badge', { set: names.set, span: range })}
        </ThemedText>
      </View>
      <ThemedText type="title">
        {passed
          ? tSet('review.titlePassed', { span: range })
          : done === count
            ? tSet('review.title')
            : tSet('review.titleOpen', { span: range, done, total: count })}
      </ThemedText>

      <View style={styles.grid}>
        {questions.map((item) => {
          const tag = tagPalette(item.status, theme);
          return (
            <Pressable
              key={item.number}
              accessibilityRole="button"
              onPress={() =>
                openPath(practicePath(set.setId, chunk.index, { question: item.number }))
              }
              style={({ pressed }) => [
                styles.cardCell,
                pressed && styles.pressed,
              ]}>
              <Card style={styles.questionCard}>
                <View style={styles.questionTop}>
                  <ThemedText type="labelStrong">
                    {tSet('question', { n: item.number })}
                  </ThemedText>
                  <View
                    style={[
                      styles.tag,
                      { backgroundColor: tag.background, borderColor: tag.border },
                    ]}>
                    <ThemedText type="caption" style={{ color: tag.text, fontWeight: '700' }}>
                      {tSet(`practice.state.${item.status}`)}
                    </ThemedText>
                  </View>
                </View>
                {item.imageUrl ? (
                  <Image
                    source={{ uri: item.imageUrl }}
                    style={styles.previewImage}
                    contentFit="contain"
                  />
                ) : (
                  <ThemedText type="body" numberOfLines={5} style={styles.flex}>
                    {item.content}
                  </ThemedText>
                )}
                <ThemedText type="caption" style={{ color: theme.primary, fontWeight: '700' }}>
                  {tSet('review.open')}
                </ThemedText>
              </Card>
            </Pressable>
          );
        })}
      </View>

      {nextText ? (
        <ThemedText type="caption" themeColor="soft">
          {nextText.eyebrow} · {nextText.title}
        </ThemedText>
      ) : null}
      <ActionFailed show={error} />

      <Button
        label={
          running
            ? tSet('review.resume', { span: range })
            : passed
              ? tSet('review.quizAgain', { span: range })
              : tSet('review.go', { span: range, minutes })
        }
        size="lg"
        fullWidth
        loading={pending}
        onPress={() => void start('chunk', chunk.index)}
      />
      {again.length > 0 ? (
        <Button
          label={tSet('review.again', { list: again.join(', ') })}
          variant="outline"
          fullWidth
          onPress={() =>
            openPath(
              practicePath(set.setId, chunk.index, { question: again[0], again }),
            )
          }
        />
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    gap: spacing.lg,
    width: '100%',
    maxWidth: 820,
    alignSelf: 'center',
  },
  badge: {
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderRadius: radii.full,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xxs,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  cardCell: {
    flexBasis: '47%',
    flexGrow: 1,
  },
  questionCard: {
    padding: spacing.md,
    gap: spacing.sm,
    minHeight: 170,
  },
  questionTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  tag: {
    borderWidth: 1,
    borderRadius: radii.full,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
  },
  previewImage: {
    width: '100%',
    height: 110,
    borderRadius: radii.sm,
  },
  flex: {
    flex: 1,
  },
  pressed: {
    opacity: 0.8,
  },
});
