import type { ReactNode } from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { useTheme } from '@/hooks/use-theme';
import { fontFamilies, radii, spacing } from '@/theme';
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

/** Mirrors the web client's shadcn badge variants (shared/ui/badge.tsx). */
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
        background: theme.accentGreen,
        foreground: '#FFFFFF',
        border: 'transparent',
      };
    case 'warning':
      return {
        background: theme.accentOrange,
        foreground: '#FFFFFF',
        border: 'transparent',
      };
    case 'info':
      return {
        background: theme.accentBlueSoft,
        foreground: theme.primary,
        border: 'transparent',
      };
    case 'destructive':
      return {
        background: theme.destructive,
        foreground: theme.destructiveForeground,
        border: 'transparent',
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
        style={[styles.text, { color: palette.foreground }]}>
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
    paddingHorizontal: 10,
    paddingVertical: 2,
  },
  text: {
    fontSize: 12,
    lineHeight: 16,
    fontFamily: fontFamilies.bold,
  },
});
