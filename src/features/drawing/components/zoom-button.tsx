import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text } from 'react-native';

import { useTheme } from '@/hooks/use-theme';
import { fontFamilies } from '@/theme';

/** Zoom percentage that snaps back to fit-width when tapped (web zoom-button.tsx). */
export function ZoomButton({ percent, onFit }: { percent: number; onFit: () => void }) {
  const { t } = useTranslation('answering');
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('paper.fitWidth', { percent })}
      onPress={onFit}
      testID="paper-zoom"
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: pressed ? theme.navHover : 'transparent' },
      ]}>
      <Text style={[styles.text, { color: theme.foreground }]}>{percent}%</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    height: 44,
    minWidth: 52,
    paddingHorizontal: 4,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  text: {
    fontFamily: fontFamilies.bold,
    fontSize: 14,
    lineHeight: 20,
    fontVariant: ['tabular-nums'],
  },
});
