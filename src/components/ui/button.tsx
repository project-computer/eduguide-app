import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  type PressableProps,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { useTheme } from '@/hooks/use-theme';
import { radii, shadows, spacing, typography } from '@/theme';
import type { ThemeColors } from '@/theme/tokens';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'destructive' | 'outline';
export type ButtonSize = 'sm' | 'md' | 'lg';

export type ButtonProps = Omit<PressableProps, 'children' | 'style'> & {
  label: string;
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  fullWidth?: boolean;
  style?: StyleProp<ViewStyle>;
};

type ButtonPalette = {
  background: string;
  foreground: string;
  border: string;
  shadow: boolean;
};

/** Mirrors the web client's shadcn button variants (shared/ui/button.tsx). */
const buttonPalette = (
  variant: ButtonVariant,
  theme: ThemeColors,
): ButtonPalette => {
  switch (variant) {
    case 'primary':
      return {
        background: theme.primary,
        foreground: theme.primaryForeground,
        border: 'transparent',
        shadow: false,
      };
    case 'secondary':
      return {
        background: theme.secondary,
        foreground: theme.secondaryForeground,
        border: 'transparent',
        shadow: false,
      };
    case 'ghost':
      return {
        background: 'transparent',
        foreground: theme.foreground,
        border: 'transparent',
        shadow: false,
      };
    case 'destructive':
      return {
        background: theme.destructive,
        foreground: theme.destructiveForeground,
        border: 'transparent',
        shadow: false,
      };
    case 'outline':
      return {
        background: theme.background,
        foreground: theme.foreground,
        border: theme.border,
        shadow: true,
      };
  }
};

export const Button = ({
  label,
  variant = 'primary',
  size = 'md',
  loading = false,
  fullWidth = false,
  disabled = false,
  accessibilityLabel,
  accessibilityState,
  style,
  ...rest
}: ButtonProps) => {
  const theme = useTheme();
  const palette = buttonPalette(variant, theme);
  const isDisabled = disabled || loading;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: isDisabled, busy: loading, ...accessibilityState }}
      disabled={isDisabled}
      style={({ pressed }) => [
        styles.base,
        sizeStyles[size],
        { backgroundColor: palette.background, borderColor: palette.border },
        palette.shadow && shadows.sm,
        fullWidth && styles.fullWidth,
        pressed && !isDisabled && styles.pressed,
        pressed && !isDisabled && variant === 'ghost' && { backgroundColor: theme.accent },
        isDisabled && styles.disabled,
        style,
      ]}
      {...rest}>
      {loading ? <ActivityIndicator color={palette.foreground} size="small" /> : null}
      <Text
        numberOfLines={1}
        style={[typography.label, styles.label, { color: palette.foreground }]}>
        {label}
      </Text>
    </Pressable>
  );
};

const styles = StyleSheet.create({
  base: {
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: spacing.sm,
    borderRadius: radii.md,
    borderWidth: 1,
    flexShrink: 0,
  },
  label: {
    textAlign: 'center',
  },
  fullWidth: {
    alignSelf: 'stretch',
    width: '100%',
  },
  pressed: {
    opacity: 0.9,
  },
  disabled: {
    opacity: 0.5,
  },
});

const sizeStyles = StyleSheet.create({
  sm: {
    minHeight: 36,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
  },
  md: {
    minHeight: 40,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
  },
  lg: {
    minHeight: 44,
    paddingHorizontal: spacing.xxl,
    paddingVertical: spacing.md,
  },
});
