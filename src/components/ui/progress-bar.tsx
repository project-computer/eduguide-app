import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { useTheme } from '@/hooks/use-theme';
import { radii } from '@/theme';

export type ProgressBarProps = {
  /** Completion between 0 and 100; values outside are clamped. */
  value: number;
  /** Track colour override (e.g. on coloured CTA cards). */
  trackColor?: string;
  /** Fill colour override (e.g. on coloured CTA cards). */
  fillColor?: string;
  /** Bar thickness in points. Defaults to 8 (h-2). */
  height?: number;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
};

/** Horizontal progress indicator matching the web client's Progress. */
export const ProgressBar = ({
  value,
  trackColor,
  fillColor,
  height = 8,
  accessibilityLabel,
  style,
}: ProgressBarProps) => {
  const theme = useTheme();
  const clamped = Math.min(100, Math.max(0, Number.isFinite(value) ? value : 0));

  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={accessibilityLabel}
      accessibilityValue={{ min: 0, max: 100, now: Math.round(clamped) }}
      style={[
        styles.track,
        { backgroundColor: trackColor ?? theme.secondary, height, borderRadius: height / 2 },
        style,
      ]}>
      <View
        style={[
          styles.fill,
          {
            backgroundColor: fillColor ?? theme.primary,
            width: `${clamped}%`,
            borderRadius: height / 2,
          },
        ]}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  track: {
    width: '100%',
    borderRadius: radii.full,
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    borderRadius: radii.full,
  },
});
