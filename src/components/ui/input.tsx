import { useState, type ComponentProps } from 'react';
import { StyleSheet, TextInput, type TextInputProps } from 'react-native';

import { useTheme } from '@/hooks/use-theme';
import { layout, radii, spacing, typography } from '@/theme';

export type InputProps = TextInputProps & {
  ref?: ComponentProps<typeof TextInput>['ref'];
  invalid?: boolean;
};

export const Input = ({ style, ref, invalid = false, onFocus, onBlur, ...rest }: InputProps) => {
  const theme = useTheme();
  const [focused, setFocused] = useState(false);
  const borderColor = invalid ? theme.destructive : focused ? theme.ring : theme.input;

  return (
    <TextInput
      ref={ref}
      placeholderTextColor={theme.mutedForeground}
      accessibilityState={{ disabled: rest.editable === false }}
      onFocus={(event) => {
        setFocused(true);
        onFocus?.(event);
      }}
      onBlur={(event) => {
        setFocused(false);
        onBlur?.(event);
      }}
      style={[
        styles.input,
        {
          backgroundColor: theme.background,
          borderColor,
          color: theme.foreground,
        },
        rest.multiline && styles.multiline,
        style,
      ]}
      {...rest}
    />
  );
};

const styles = StyleSheet.create({
  input: {
    borderWidth: 1,
    borderRadius: radii.md,
    minHeight: layout.minTouchTarget,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    fontSize: typography.body.fontSize,
    lineHeight: typography.body.lineHeight,
  },
  multiline: {
    minHeight: 88,
    textAlignVertical: 'top',
  },
});
