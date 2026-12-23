import { Platform, StyleSheet, Text, type TextProps } from 'react-native';

import { Fonts, type ThemeColor } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { typography, type TypeVariant } from '@/theme/tokens';

export type ThemedTextType =
  | 'default'
  | 'title'
  | 'small'
  | 'smallBold'
  | 'subtitle'
  | 'link'
  | 'linkPrimary'
  | 'code'
  | 'display'
  | 'heading'
  | 'subheading'
  | 'body'
  | 'label'
  | 'labelStrong'
  | 'caption'
  | 'overline';

export type ThemedTextProps = TextProps & {
  type?: ThemedTextType;
  themeColor?: ThemeColor;
};

const TYPE_STYLES: Record<Exclude<ThemedTextType, 'code'>, TypeVariant> = {
  default: 'bodyMedium',
  title: 'display',
  small: 'label',
  smallBold: 'labelStrong',
  subtitle: 'heading',
  link: 'label',
  linkPrimary: 'label',
  display: 'display',
  heading: 'heading',
  subheading: 'subheading',
  body: 'body',
  label: 'label',
  labelStrong: 'labelStrong',
  caption: 'caption',
  overline: 'overline',
};

export const ThemedText = ({ style, type = 'default', themeColor, ...rest }: ThemedTextProps) => {
  const theme = useTheme();
  const color = type === 'linkPrimary' ? theme.primary : theme[themeColor ?? 'foreground'];

  return (
    <Text
      style={[
        { color },
        type === 'code' ? styles.code : typography[TYPE_STYLES[type]],
        style,
      ]}
      {...rest}
    />
  );
};

const styles = StyleSheet.create({
  code: {
    fontFamily: Fonts.mono,
    fontWeight: Platform.select({ android: '700' }) ?? '500',
    fontSize: 12,
    lineHeight: 16,
  },
});
