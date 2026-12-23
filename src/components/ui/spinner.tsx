import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { useTheme } from '@/hooks/use-theme';
import { spacing } from '@/theme';

export type SpinnerProps = {
  label?: string;
  size?: 'small' | 'large';
};

export const Spinner = ({ label, size = 'small' }: SpinnerProps) => {
  const theme = useTheme();

  return (
    <View
      style={styles.row}
      accessibilityRole={label === undefined ? undefined : 'progressbar'}
      accessibilityLabel={label}>
      <ActivityIndicator color={theme.primary} size={size} />
      {label === undefined ? null : (
        <ThemedText type="label" themeColor="mutedForeground">
          {label}
        </ThemedText>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
});
