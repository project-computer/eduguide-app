import { useCallback } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Button, Card, Icon, Screen } from '@/components/ui';
import { RemoteStateView } from '@/features/learning/components/remote-state-view';
import { useRemote } from '@/features/learning/hooks';
import { useTheme } from '@/hooks/use-theme';
import { useTranslation } from '@/i18n';
import { radii, spacing } from '@/theme';

import { fetchSet } from '../api';
import { buildStepText } from '../next-step';
import { span, setNames, type SetNames, type Translate } from '../names';
import { leaveToCourseHome, openPath } from '../navigation';
import {
  chunkTarget,
  nextTarget,
  setPath,
  targetPath,
} from '../paths';
import type { HomeworkSet, SetChunk } from '../types';
import { SetGate } from './set-gate';
import { useStartRound } from './start-round';
import { ActionFailed, TroubleView } from './trouble';

export const HomeworkSetScreen = ({ setId }: { setId: string }) => (
  <SetGate>{(token) => <SetPageLoader setId={setId} token={token} />}</SetGate>
);

const SetPageLoader = ({ setId, token }: { setId: string; token: string }) => {
  const { t } = useTranslation('homeworkSet');
  const tSet = t as unknown as Translate;
  const load = useCallback((authToken: string) => fetchSet(authToken, setId), [setId]);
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
          {(set) => <SetView set={set} token={token} />}
        </RemoteStateView>
      )}
    </Screen>
  );
};

const ChunkBox = ({
  set,
  chunk,
  names,
  onOpen,
}: {
  set: HomeworkSet;
  chunk: SetChunk;
  names: SetNames;
  onOpen: () => void;
}) => {
  const theme = useTheme();
  const { t } = useTranslation('homeworkSet');
  const tSet = t as unknown as Translate;
  const size = chunk.to - chunk.from + 1;
  const current = chunk.status === 'open' && set.next.chunk === chunk.index;
  const passed = chunk.status === 'passed';
  const locked = chunk.status === 'locked';
  const prev = set.chunks[chunk.index - 1] ?? chunk;
  const tone = passed ? theme.doneForeground : locked ? theme.lockedForeground : theme.primary;
  const status = passed
    ? tSet('set.chunkPassed', { n: size })
    : locked
      ? tSet('set.chunkLocked', { span: span(prev) })
      : chunk.toPractise.length > 0
        ? tSet('set.chunkFailed', { count: chunk.toPractise.length })
        : chunk.solved === size
          ? tSet('set.chunkReady')
          : chunk.solved > 0 || current
            ? tSet('set.chunkLearning', { done: chunk.solved, total: size })
            : tSet('set.chunkOpen');

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: locked }}
      disabled={locked}
      onPress={onOpen}
      style={({ pressed }) => [
        styles.chunkBox,
        passed
          ? { backgroundColor: theme.done, borderColor: theme.doneBorder, borderWidth: 1 }
          : current
            ? { backgroundColor: theme.tint, borderColor: theme.primary, borderWidth: 2 }
            : locked
              ? { backgroundColor: theme.locked, borderColor: theme.line, borderWidth: 1 }
              : { backgroundColor: theme.card, borderColor: theme.line, borderWidth: 1 },
        pressed && !locked && styles.pressed,
      ]}>
      <View style={styles.chunkTop}>
        <ThemedText type="labelStrong">
          {tSet('questions', { span: span(chunk) })}
        </ThemedText>
        <Icon
          name={passed ? 'check' : locked ? 'lock' : 'play'}
          size={passed ? 18 : 15}
          tintColor={tone}
        />
      </View>
      <ThemedText type="caption" style={{ color: tone }}>
        {status}
      </ThemedText>
    </Pressable>
  );
};

const NextAfterSetCard = ({ set }: { set: HomeworkSet }) => {
  const { t } = useTranslation('homeworkSet');
  const tSet = t as unknown as Translate;
  if (set.nextSet) {
    return (
      <Button
        label={tSet('done.next', { name: tSet('name', { n: set.nextSet.number }) })}
        size="lg"
        fullWidth
        onPress={() => openPath(setPath(set.nextSet!.setId))}
      />
    );
  }
  return (
    <Button
      label={tSet('done.homePlain')}
      size="lg"
      fullWidth
      onPress={leaveToCourseHome}
    />
  );
};

const SetView = ({ set, token }: { set: HomeworkSet; token: string }) => {
  const theme = useTheme();
  const { t } = useTranslation('homeworkSet');
  const { t: tChapter } = useTranslation('chapter');
  const tSet = t as unknown as Translate;
  const tChapterFn = tChapter as unknown as Translate;
  const names = setNames(set, tSet, tChapterFn);
  const { start, pending, error } = useStartRound({
    setId: set.setId,
    token,
    title: names.set,
    totalQuestions: set.totalQuestions,
  });

  const passed = set.status === 'passed';
  const chunksDone = set.chunks.filter((chunk) => chunk.status === 'passed').length;
  const nextText = buildStepText(set, tSet, names);
  const total = set.totalQuestions;

  const goNext = () => {
    if (set.next.running) {
      void start(set.next.kind === 'chunk_quiz' ? 'chunk' : set.next.kind === 'retry' ? 'retry' : 'full', set.next.chunk ?? 0);
      return;
    }
    const target = nextTarget(set);
    if (target.mode === 'full') {
      void start('full', 0);
      return;
    }
    const path = targetPath(set.setId, target);
    if (path) openPath(path);
  };

  const openChunk = (chunk: SetChunk) => {
    const target = chunkTarget(set, chunk.index);
    const path = targetPath(set.setId, target);
    if (path) openPath(path);
  };

  return (
    <View style={styles.container}>
      <View style={[styles.badge, { backgroundColor: theme.locked, borderColor: theme.line }]}>
        <ThemedText type="caption" themeColor="soft">
          {passed
            ? tSet('set.badgePassed', { n: set.number })
            : tSet('set.badge', { n: set.number, done: chunksDone, total: set.chunks.length })}
        </ThemedText>
      </View>

      <View style={styles.headerBlock}>
        <ThemedText type="caption" themeColor="soft">
          {names.chapterFull}
        </ThemedText>
        <ThemedText type="title">{tSet('set.title', { n: set.number, total })}</ThemedText>
      </View>

      {set.next.kind === 'done' ? (
        <Card style={[styles.passedCard, { backgroundColor: theme.done, borderColor: theme.doneBorder }]}>
          <View style={styles.passedTitleRow}>
            <Icon name="checkCircle" size={22} tintColor={theme.doneForeground} />
            <ThemedText type="subheading" style={{ color: theme.doneForeground, flex: 1 }}>
              {tSet('next.done', { n: set.number })}
            </ThemedText>
          </View>
          <NextAfterSetCard set={set} />
        </Card>
      ) : nextText ? (
        <View style={[styles.nextCard, { backgroundColor: theme.primary }]}>
          <ThemedText type="label" style={{ color: theme.primaryForeground, opacity: 0.85 }}>
            {nextText.eyebrow}
          </ThemedText>
          <ThemedText type="subheading" style={{ color: theme.primaryForeground }}>
            {nextText.title}
          </ThemedText>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ disabled: pending }}
            disabled={pending}
            onPress={goNext}
            style={({ pressed }) => [
              styles.nextButton,
              { backgroundColor: theme.card },
              (pressed || pending) && styles.pressed,
            ]}>
            <Icon name="play" size={16} tintColor={theme.primary} />
            <ThemedText type="labelStrong" style={{ color: theme.primary }}>
              {nextText.action}
            </ThemedText>
          </Pressable>
        </View>
      ) : null}
      <ActionFailed show={error} />

      <View style={styles.chunks}>
        {set.chunks.map((chunk) => (
          <View key={chunk.index} style={styles.chunkCell}>
            <ChunkBox set={set} chunk={chunk} names={names} onOpen={() => openChunk(chunk)} />
          </View>
        ))}
      </View>

      <Card style={styles.fullCard}>
        <View style={styles.flex}>
          <ThemedText type="subheading">
            {tSet('set.full', {
              name: names.exam,
              count: total,
              minutes: total * set.minutesPerQuestion,
            })}
          </ThemedText>
          {passed ? null : (
            <ThemedText type="caption" themeColor="soft">
              {tSet('set.fullPass', { pass: set.passPercent })}
            </ThemedText>
          )}
        </View>
        <Button
          label={tSet(passed ? 'set.fullGoAgain' : 'set.fullGo')}
          variant="outline"
          loading={pending}
          onPress={() => void start('full', 0)}
        />
      </Card>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    gap: spacing.lg,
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
  headerBlock: {
    gap: spacing.xxs,
  },
  passedCard: {
    padding: spacing.lg,
    gap: spacing.md,
    borderRadius: radii.xl,
  },
  passedTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  nextCard: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.lg,
    borderRadius: radii.xl,
    gap: spacing.sm,
  },
  nextButton: {
    minHeight: 52,
    borderRadius: radii.lg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    marginTop: spacing.xs,
  },
  chunks: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  chunkCell: {
    flexBasis: '47%',
    flexGrow: 1,
  },
  chunkBox: {
    minHeight: 84,
    borderRadius: radii.lg,
    padding: spacing.md,
    justifyContent: 'space-between',
    gap: spacing.xs,
  },
  chunkTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing.xs,
  },
  fullCard: {
    padding: spacing.lg,
    gap: spacing.md,
    alignItems: 'stretch',
  },
  pressed: {
    opacity: 0.75,
  },
});
