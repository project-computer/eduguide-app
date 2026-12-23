/**
 * Small presentational pieces for the attempt screen. They render the state the
 * runtime actually knows - never an optimistic "saved" or a fake success.
 */

import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Badge, Card, Icon } from '@/components/ui';
import { useTheme } from '@/hooks/use-theme';
import { radii, spacing } from '@/theme';

import type { AnswerSaveState } from '../types';
import type { RemainingDescription } from '../timer';

const SAVE_STATE_LABEL: Record<AnswerSaveState, string> = {
  pending: 'Saving…',
  saved: 'Saved',
  failed: 'Not saved',
};

const SAVE_STATE_VARIANT: Record<AnswerSaveState, 'warning' | 'success' | 'destructive'> = {
  pending: 'warning',
  saved: 'success',
  failed: 'destructive',
};

export const SaveStateBadge = ({ state }: { state: AnswerSaveState }) => (
  <Badge variant={SAVE_STATE_VARIANT[state]}>{SAVE_STATE_LABEL[state]}</Badge>
);

type AttemptTimerProps = {
  remaining: RemainingDescription | null;
  connectionLost: boolean;
};

export const AttemptTimer = ({ remaining, connectionLost }: AttemptTimerProps) => {
  const theme = useTheme();
  const expired = remaining?.expired ?? false;
  const fraction = remaining?.fraction ?? 0;

  return (
    <Card style={styles.timerCard}>
      <View style={styles.timerRow}>
        <ThemedText type="title" style={expired ? { color: theme.destructive } : undefined}>
          {remaining === null ? '--:--' : remaining.label}
        </ThemedText>
        <ThemedText type="caption" themeColor="mutedForeground">
          time left (server)
        </ThemedText>
      </View>
      <View style={[styles.track, { backgroundColor: theme.chartTrack }]}>
        <View
          style={[
            styles.fill,
            {
              width: `${Math.round(fraction * 100)}%`,
              backgroundColor: expired ? theme.destructive : theme.primary,
            },
          ]}
        />
      </View>
      {connectionLost ? (
        <View style={[styles.warning, { backgroundColor: theme.warningSoft }]}>
          <Icon name="error" size={16} tintColor={theme.warning} />
          <ThemedText type="caption" style={{ color: theme.warning }}>
            Connection interrupted. The timer keeps running on the server.
          </ThemedText>
        </View>
      ) : null}
    </Card>
  );
};

const styles = StyleSheet.create({
  timerCard: {
    gap: spacing.sm,
    padding: spacing.lg,
  },
  timerRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: spacing.sm,
  },
  track: {
    height: 6,
    borderRadius: radii.sm,
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
  },
  warning: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: radii.md,
  },
});
