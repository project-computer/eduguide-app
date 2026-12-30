import { router, type Href } from 'expo-router';
import {
  Pressable,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Card, Icon, type IconName } from '@/components/ui';
import { useTheme } from '@/hooks/use-theme';
import { radii, spacing } from '@/theme';

export type QuickLinkProps = {
  href: Href;
  icon: IconName;
  title: string;
  description: string;
  /** Shared row width inside the parent grid. */
  style?: StyleProp<ViewStyle>;
};

/**
 * Compact navigation card used on the home tab for student destinations.
 * Uses `router.push` directly: `Link asChild` overwrites a child Pressable's
 * `style` prop, which collapsed these cards into narrow auto-width tiles.
 */
export const QuickLink = ({ href, icon, title, description, style }: QuickLinkProps) => {
  const theme = useTheme();

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      onPress={() => {
        router.push(href);
      }}
      style={({ pressed }) => [style, pressed && styles.pressed]}>
      <Card style={styles.card}>
        <View style={[styles.iconChip, { backgroundColor: theme.muted }]}>
          <Icon name={icon} size={20} tintColor={theme.foreground} />
        </View>
        <View style={styles.copy}>
          <ThemedText type="labelStrong">{title}</ThemedText>
          <ThemedText type="caption" themeColor="mutedForeground" numberOfLines={2}>
            {description}
          </ThemedText>
        </View>
        <Icon name="chevronRight" size={16} tintColor={theme.mutedForeground} />
      </Card>
    </Pressable>
  );
};

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.lg,
    minHeight: 72,
  },
  iconChip: {
    width: 40,
    height: 40,
    borderRadius: radii.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  copy: {
    flex: 1,
    gap: spacing.xxs,
  },
  pressed: {
    opacity: 0.7,
  },
});
