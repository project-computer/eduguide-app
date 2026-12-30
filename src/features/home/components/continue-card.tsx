import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Icon } from '@/components/ui';
import { useTheme } from '@/hooks/use-theme';
import { fontFamilies, spacing } from '@/theme';

export type ContinueCardProps = {
  eyebrow?: string;
  title: string;
  children?: ReactNode;
  actionLabel: string;
  onAction: () => void;
  urgent?: boolean;
  busy?: boolean;
};

/** Primary call-to-action card, ported from the web client's ContinueCard. */
export const ContinueCard = ({
  eyebrow,
  title,
  children,
  actionLabel,
  onAction,
  urgent = false,
  busy = false,
}: ContinueCardProps) => {
  const theme = useTheme();
  const background = urgent ? theme.destructive : theme.primary;
  const foreground = urgent ? theme.destructiveForeground : theme.primaryForeground;

  return (
    <View style={[styles.card, { backgroundColor: background }]}>
      {eyebrow === undefined || eyebrow === title ? null : (
        <ThemedText style={[styles.eyebrow, { color: foreground }]}>{eyebrow}</ThemedText>
      )}
      <ThemedText style={[styles.title, { color: foreground }]}>{title}</ThemedText>
      {children === undefined ? null : (
        <View style={styles.body}>{children}</View>
      )}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={actionLabel}
        accessibilityState={{ disabled: busy, busy }}
        disabled={busy}
        onPress={onAction}
        style={({ pressed }) => [
          styles.action,
          { backgroundColor: theme.card },
          pressed && styles.pressed,
          busy && styles.disabled,
        ]}>
        <Icon name="play" size={18} tintColor={urgent ? theme.destructive : theme.primary} />
        <ThemedText
          style={[
            styles.actionLabel,
            { color: urgent ? theme.destructive : theme.primary },
          ]}>
          {actionLabel}
        </ThemedText>
      </Pressable>
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    gap: 6,
    padding: 18,
    borderRadius: 16,
  },
  eyebrow: {
    fontSize: 13,
    lineHeight: 18,
    fontFamily: fontFamilies.regular,
    opacity: 0.85,
  },
  title: {
    fontSize: 22,
    lineHeight: 30,
    fontFamily: fontFamilies.bold,
  },
  body: {
    gap: spacing.xs,
  },
  action: {
    marginTop: 10,
    minHeight: 52,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.xxl,
  },
  actionLabel: {
    fontSize: 17,
    lineHeight: 24,
    fontFamily: fontFamilies.bold,
  },
  pressed: {
    opacity: 0.85,
  },
  disabled: {
    opacity: 0.6,
  },
});
