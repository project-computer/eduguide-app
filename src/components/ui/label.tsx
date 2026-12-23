import { Text, type TextProps } from 'react-native';

import { useTheme } from '@/hooks/use-theme';
import { spacing, typography } from '@/theme';

export type LabelProps = TextProps;

export const Label = ({ style, ...rest }: LabelProps) => {
  const theme = useTheme();
  return (
    <Text style={[styles.label, { color: theme.foreground }, style]} {...rest} />
  );
};

const styles = {
  label: {
    marginBottom: spacing.xs,
    ...typography.label,
  },
} as const;
