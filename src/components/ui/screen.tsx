import type { PropsWithChildren } from 'react';
import {
  ScrollView,
  StyleSheet,
  View,
  type ScrollViewProps,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { useBreakpoint } from '@/hooks/use-breakpoint';
import { useTheme } from '@/hooks/use-theme';
import { layout, spacing } from '@/theme';
import { screenPadding } from '@/theme/responsive';

export type ScreenProps = PropsWithChildren<{
  /** Wrap the content in a ScrollView (default) or render a plain View. */
  scroll?: boolean;
  style?: StyleProp<ViewStyle>;
  contentStyle?: StyleProp<ViewStyle>;
}> &
  Pick<
    ScrollViewProps,
    | 'keyboardShouldPersistTaps'
    | 'keyboardDismissMode'
    | 'refreshControl'
    | 'onScroll'
    | 'showsVerticalScrollIndicator'
    | 'contentInsetAdjustmentBehavior'
  >;

/**
 * Screen shell shared by every route: themed background, tablet-first content
 * column and breakpoint-aware horizontal padding.
 */
export const Screen = ({
  children,
  scroll = true,
  style,
  contentStyle,
  ...scrollProps
}: ScreenProps) => {
  const theme = useTheme();
  const breakpoint = useBreakpoint();
  const padding = screenPadding(breakpoint);
  const content = [styles.content, { paddingHorizontal: padding }, contentStyle];

  if (!scroll) {
    return (
      <View style={[styles.root, { backgroundColor: theme.background }, style]}>
        <View style={content}>{children}</View>
      </View>
    );
  }

  return (
    <ScrollView
      style={[styles.root, { backgroundColor: theme.background }, style]}
      contentContainerStyle={styles.scrollContent}
      keyboardShouldPersistTaps="handled"
      {...scrollProps}>
      <View style={content}>{children}</View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
  },
  content: {
    width: '100%',
    maxWidth: layout.maxContentWidth,
    alignSelf: 'center',
    paddingVertical: spacing.xxl,
    gap: layout.sectionGap,
  },
});
