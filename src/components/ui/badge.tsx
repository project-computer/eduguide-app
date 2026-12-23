import type { ReactNode } from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { useTheme } from '@/hooks/use-theme';
import { radii, spacing, typography } from '@/theme';
import type { ThemeColors } from '@/theme/tokens';

export type BadgeVariant =
  | 'default'
  | 'secondary'
  | 'success'
  | 'warning'
  | 'info'
  | 'outline'
  | 'destructive';

type BadgePalette = {
  background: string;
  foreground: string;
  border: string;
};

const badgePalette = (variant: BadgeVariant, theme: ThemeColors): BadgePalette => {
  switch (variant) {
    case 'default':
      return {
        background: theme.primary,
        foreground: theme.primaryForeground,
        border: 'transparent',
      };
    case 'secondary':
      return {
        background: theme.secondary,
        foreground: theme.secondaryForeground,
        border: 'transparent',
      };
    case 'success':
      return {
        background: theme.successSoft,
        foreground: theme.success,
        border: theme.successSoft,
      };
    case 'warning':
      return {
        background: theme.warningSoft,
        foreground: theme.warning,
        border: theme.warningSoft,
      };
    case 'info':
      return {
        background: theme.infoSoft,
        foreground: theme.info,
        border: theme.infoSoft,
      };
    case 'destructive':
      return {
        background: theme.accentRedSoft,
        foreground: theme.destructive,
        border: theme.accentRedSoft,
      };
    case 'outline':
      return {
        background: 'transparent',
        foreground: theme.foreground,
        border: theme.border,
      };
  }
};

export type BadgeProps = {
  children: ReactNode;
  variant?: BadgeVariant;
  style?: StyleProp<ViewStyle>;
};

export const Badge = ({ children, variant = 'default', style }: BadgeProps) => {
  const theme = useTheme();
  const palette = badgePalette(variant, theme);

  return (
    <View
      style={[
        styles.badge,
        { backgroundColor: palette.background, borderColor: palette.border },
        style,
      ]}>
      <Text
        numberOfLines={1}
        style={[typography.caption, styles.text, { color: palette.foreground }]}>
        {children}
      </Text>
    </View>
  );
};

const styles = StyleSheet.create({
  badge: {
    alignSelf: 'flex-start',
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    borderWidth: 1,
    borderRadius: radii.full,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xxs,
  },
  text: {
    fontWeight: '600',
  },
});
