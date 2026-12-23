import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { useBreakpoint } from '@/hooks/use-breakpoint';
import { useTheme } from '@/hooks/use-theme';
import { isTablet } from '@/theme/responsive';
import { radii, spacing } from '@/theme';

import { Icon, type IconName } from './icon';

export type PageHeaderProps = {
  title: string;
  description?: string;
  icon?: IconName;
  breadcrumbs?: ReactNode;
  actions?: ReactNode;
};

export const PageHeader = ({
  title,
  description,
  icon,
  breadcrumbs,
  actions,
}: PageHeaderProps) => {
  const theme = useTheme();
  const breakpoint = useBreakpoint();
  const tablet = isTablet(breakpoint);

  return (
    <View style={styles.header}>
      {breadcrumbs}
      <View style={[styles.row, tablet && styles.rowTablet]}>
        <View style={styles.titleRow}>
          {icon === undefined ? null : (
            <View style={[styles.iconChip, { backgroundColor: theme.muted }]}>
              <Icon name={icon} size={22} tintColor={theme.foreground} />
            </View>
          )}
          <View style={styles.titleBlock}>
            <ThemedText
              type={tablet ? 'display' : 'title'}
              accessibilityRole="header"
              style={styles.title}>
              {title}
            </ThemedText>
            {description === undefined ? null : (
              <ThemedText type="label" themeColor="mutedForeground">
                {description}
              </ThemedText>
            )}
          </View>
        </View>
        {actions === undefined ? null : <View style={styles.actions}>{actions}</View>}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  header: {
    gap: spacing.md,
  },
  row: {
    gap: spacing.md,
  },
  rowTablet: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
    flexShrink: 1,
  },
  iconChip: {
    width: 40,
    height: 40,
    borderRadius: radii.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleBlock: {
    gap: spacing.xxs,
    flexShrink: 1,
  },
  title: {
    flexShrink: 1,
  },
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing.sm,
  },
});
