import type { ReactNode } from 'react';
import { View, StyleSheet } from 'react-native';

import { useTheme } from '@/hooks/use-theme';
import { radii, spacing } from '@/theme';

import { ThemedText } from './themed-text';

type HintRowProps = {
  title?: string;
  hint?: ReactNode;
};

export const HintRow = ({ title = 'Try editing', hint = 'app/index.tsx' }: HintRowProps) => {
  const theme = useTheme();

  return (
    <View style={styles.stepRow}>
      <ThemedText type="label">{title}</ThemedText>
      <View style={[styles.codeSnippet, { backgroundColor: theme.muted }]}>
        <ThemedText type="caption" themeColor="mutedForeground">
          {hint}
        </ThemedText>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  stepRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  codeSnippet: {
    borderRadius: radii.sm,
    paddingVertical: spacing.xxs,
    paddingHorizontal: spacing.sm,
    flexShrink: 1,
  },
});
