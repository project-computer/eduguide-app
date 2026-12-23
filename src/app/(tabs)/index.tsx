import * as Device from 'expo-device';
import { Link, type Href } from 'expo-router';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { HintRow } from '@/components/hint-row';
import { ThemedText } from '@/components/themed-text';
import { Card, Icon, Screen, type IconName } from '@/components/ui';
import { WebBadge } from '@/components/web-badge';
import { BottomTabInset } from '@/constants/theme';
import { useBreakpoint } from '@/hooks/use-breakpoint';
import { useTheme } from '@/hooks/use-theme';
import { isTablet } from '@/theme/responsive';
import { radii, spacing } from '@/theme';

type QuickAction = {
  href: Href;
  icon: IconName;
  title: string;
  description: string;
};

const QUICK_ACTIONS: QuickAction[] = [
  {
    href: '/courses',
    icon: 'book',
    title: 'Courses',
    description: 'Your enrolled courses and lessons.',
  },
  {
    href: '/practice',
    icon: 'quiz',
    title: 'Practice',
    description: 'Low-stakes rehearsal with instant feedback.',
  },
  {
    href: '/examinations',
    icon: 'assignment',
    title: 'Examinations',
    description: 'Timed attempts controlled by the server.',
  },
];

const getDevMenuHint = () => {
  if (Platform.OS === 'web') {
    return <ThemedText type="caption">use browser devtools</ThemedText>;
  }
  if (Device.isDevice) {
    return (
      <ThemedText type="caption">
        shake device or press <ThemedText type="code">m</ThemedText> in terminal
      </ThemedText>
    );
  }
  const shortcut = Platform.OS === 'android' ? 'cmd+m (or ctrl+m)' : 'cmd+d';
  return (
    <ThemedText type="caption">
      press <ThemedText type="code">{shortcut}</ThemedText>
    </ThemedText>
  );
};

const HomeScreen = () => {
  const theme = useTheme();
  const breakpoint = useBreakpoint();
  const tablet = isTablet(breakpoint);

  return (
    <SafeAreaView
      style={[styles.safeArea, { backgroundColor: theme.background }]}
      edges={['top']}>
      <Screen contentStyle={styles.content}>
        <View style={styles.hero}>
          <View style={[styles.brandChip, { backgroundColor: theme.primary }]}>
            <Icon name="school" size={28} tintColor={theme.primaryForeground} />
          </View>
          <ThemedText type="display" style={styles.center}>
            Learning Workspace
          </ThemedText>
          <ThemedText type="body" themeColor="mutedForeground" style={styles.center}>
            Your courses, practice and examinations in one place.
          </ThemedText>
        </View>

        <View style={styles.quickGrid}>
          {QUICK_ACTIONS.map((action) => (
            <Link key={action.title} href={action.href} asChild>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={action.title}
                style={({ pressed }) => [
                  styles.quickItem,
                  tablet && styles.quickItemTablet,
                  pressed && styles.pressed,
                ]}>
                <Card style={styles.quickCard}>
                  <View style={[styles.iconChip, { backgroundColor: theme.muted }]}>
                    <Icon name={action.icon} size={20} tintColor={theme.foreground} />
                  </View>
                  <View style={styles.quickCopy}>
                    <ThemedText type="labelStrong">{action.title}</ThemedText>
                    <ThemedText type="caption" themeColor="mutedForeground">
                      {action.description}
                    </ThemedText>
                  </View>
                  <Icon name="chevronRight" size={16} tintColor={theme.mutedForeground} />
                </Card>
              </Pressable>
            </Link>
          ))}
        </View>

        <Card style={styles.devCard}>
          <View style={styles.sectionTitleRow}>
            <Icon name="settings" size={18} tintColor={theme.foreground} />
            <ThemedText type="subheading">Developer tools</ThemedText>
          </View>
          <HintRow
            title="Sideload build"
            hint={<ThemedText type="caption">Android APK from CI</ThemedText>}
          />
          <HintRow
            title="Learning flow"
            hint={<ThemedText type="caption">sign in, courses, lessons</ThemedText>}
          />
          <HintRow title="Dev tools" hint={getDevMenuHint()} />
        </Card>

        {Platform.OS === 'web' && <WebBadge />}
      </Screen>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  content: {
    paddingBottom: BottomTabInset + spacing.xxl,
  },
  hero: {
    alignItems: 'center',
    gap: spacing.sm,
    paddingTop: spacing.lg,
  },
  brandChip: {
    width: 64,
    height: 64,
    borderRadius: radii.xxl,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.xs,
  },
  center: {
    textAlign: 'center',
  },
  quickGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.md,
  },
  quickItem: {
    flexBasis: '100%',
  },
  quickItemTablet: {
    flexBasis: '31%',
    flexGrow: 1,
  },
  quickCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.lg,
    minHeight: 72,
  },
  quickCopy: {
    flex: 1,
    gap: spacing.xxs,
  },
  iconChip: {
    width: 40,
    height: 40,
    borderRadius: radii.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  devCard: {
    gap: spacing.md,
    padding: spacing.lg,
  },
  sectionTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  pressed: {
    opacity: 0.7,
  },
});

export default HomeScreen;
