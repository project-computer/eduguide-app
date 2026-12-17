/**
 * Small presentational pieces for the attempt screen. They render the state the
 * runtime actually knows - never an optimistic "saved" or a fake success.
 */

import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';

import type { AnswerSaveState } from '../types';
import type { RemainingDescription } from '../timer';

const SAVE_STATE_LABEL: Record<AnswerSaveState, string> = {
  pending: 'Saving…',
  saved: 'Saved',
  failed: 'Not saved',
};

const SAVE_STATE_COLOR: Record<AnswerSaveState, string> = {
  pending: '#b07d00',
  saved: '#1f8a4c',
  failed: '#c0392b',
};

export const SaveStateBadge = ({ state }: { state: AnswerSaveState }) => (
  <ThemedText type="small" style={{ color: SAVE_STATE_COLOR[state] }}>
    {SAVE_STATE_LABEL[state]}
  </ThemedText>
);

type AttemptTimerProps = {
  remaining: RemainingDescription | null;
  connectionLost: boolean;
};

export const AttemptTimer = ({ remaining, connectionLost }: AttemptTimerProps) => {
  const expired = remaining?.expired ?? false;
  const fraction = remaining?.fraction ?? 0;

  return (
    <ThemedView type="backgroundElement" style={styles.timerCard}>
      <View style={styles.timerRow}>
        <ThemedText type="subtitle" style={expired ? styles.expiredText : undefined}>
          {remaining === null ? '--:--' : remaining.label}
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          time left (server)
        </ThemedText>
      </View>
      <View style={styles.track}>
        <View
          style={[
            styles.fill,
            { width: `${Math.round(fraction * 100)}%` },
            expired ? styles.expiredFill : undefined,
          ]}
        />
      </View>
      {connectionLost ? (
        <ThemedText type="small" style={styles.warning}>
          Connection interrupted. The timer keeps running on the server.
        </ThemedText>
      ) : null}
    </ThemedView>
  );
};

const styles = StyleSheet.create({
  timerCard: {
    gap: Spacing.two,
    padding: Spacing.three,
    borderRadius: Spacing.three,
  },
  timerRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: Spacing.two,
  },
  track: {
    height: 6,
    borderRadius: 3,
    backgroundColor: 'rgba(128, 128, 128, 0.25)',
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    backgroundColor: '#3c87f7',
  },
  expiredFill: {
    backgroundColor: '#c0392b',
  },
  expiredText: {
    color: '#c0392b',
  },
  warning: {
    color: '#b07d00',
  },
});
