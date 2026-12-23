import { StyleSheet, View, type ViewProps } from 'react-native';

import { ThemedText, type ThemedTextProps } from '@/components/themed-text';
import { useTheme } from '@/hooks/use-theme';
import { radii, shadows, spacing } from '@/theme';

export const Card = ({ style, ...rest }: ViewProps) => {
  const theme = useTheme();
  return (
    <View
      style={[
        styles.card,
        { backgroundColor: theme.card, borderColor: theme.border },
        shadows.sm,
        style,
      ]}
      {...rest}
    />
  );
};

export const CardHeader = ({ style, ...rest }: ViewProps) => (
  <View style={[styles.header, style]} {...rest} />
);

export const CardTitle = ({ style, ...rest }: ThemedTextProps) => (
  <ThemedText type="heading" style={style} {...rest} />
);

export const CardDescription = ({ style, ...rest }: ThemedTextProps) => (
  <ThemedText type="label" themeColor="mutedForeground" style={style} {...rest} />
);

export const CardContent = ({ style, ...rest }: ViewProps) => (
  <View style={[styles.content, style]} {...rest} />
);

export const CardFooter = ({ style, ...rest }: ViewProps) => (
  <View style={[styles.footer, style]} {...rest} />
);

const styles = StyleSheet.create({
  card: {
    borderRadius: radii.xl,
    borderWidth: StyleSheet.hairlineWidth,
  },
  header: {
    gap: spacing.xs,
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.xl,
    paddingBottom: spacing.md,
  },
  content: {
    paddingHorizontal: spacing.xl,
    paddingBottom: spacing.xl,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.xl,
    paddingBottom: spacing.xl,
  },
});
