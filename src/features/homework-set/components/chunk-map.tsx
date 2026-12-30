import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Card } from '@/components/ui';
import { useTheme } from '@/hooks/use-theme';
import { useTranslation } from '@/i18n';
import { radii, spacing } from '@/theme';

import { span, type Translate } from '../names';
import type { HomeworkSet } from '../types';

export const ChunkMap = ({ set, current }: { set: HomeworkSet; current?: number }) => {
  const theme = useTheme();
  const { t } = useTranslation('homeworkSet');
  const tSet = t as unknown as Translate;
  const total = set.chunks.length;
  const done = set.chunks.filter((chunk) => chunk.status === 'passed').length;
  const name = tSet('examName', { n: set.number });
  const plan = {
    total,
    name,
    count: set.totalQuestions,
    minutes: set.totalQuestions * set.minutesPerQuestion,
  };

  return (
    <Card style={styles.card}>
      <View style={styles.header}>
        <ThemedText type="labelStrong">{tSet('name', { n: set.number })}</ThemedText>
        <ThemedText type="caption" themeColor="soft">
          {tSet('chunkResult.chunks', { done, total })}
        </ThemedText>
      </View>
      <View style={styles.chunks}>
        {set.chunks.map((chunk) => {
          const passed = chunk.status === 'passed';
          const isCurrent = chunk.index === current;
          return (
            <View
              key={chunk.index}
              style={[
                styles.chunk,
                passed
                  ? { backgroundColor: theme.solved, borderColor: theme.solved }
                  : isCurrent
                    ? { borderColor: theme.primary, borderWidth: 2, backgroundColor: theme.card }
                    : { borderColor: theme.lineStrong, backgroundColor: theme.card },
              ]}>
              <ThemedText
                type="caption"
                style={{
                  color: passed
                    ? theme.primaryForeground
                    : isCurrent
                      ? theme.primary
                      : theme.lockedForeground,
                  fontWeight: '700',
                }}>
                {span(chunk)}
              </ThemedText>
            </View>
          );
        })}
      </View>
      <ThemedText type="caption" themeColor="soft">
        {set.nextSet
          ? tSet('chunkResult.planNext', { ...plan, n: set.nextSet.number })
          : tSet('chunkResult.planLast', plan)}
      </ThemedText>
    </Card>
  );
};

const styles = StyleSheet.create({
  card: {
    padding: spacing.md,
    gap: spacing.sm,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  chunks: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  chunk: {
    flex: 1,
    minHeight: 40,
    borderWidth: 1,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
});
