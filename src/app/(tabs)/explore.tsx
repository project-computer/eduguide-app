import { Image } from 'expo-image';
import { Platform, StyleSheet, Switch, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { ExternalLink } from '@/components/external-link';
import { ThemedText } from '@/components/themed-text';
import { Collapsible } from '@/components/ui/collapsible';
import { Button, Card, PageHeader, Screen } from '@/components/ui';
import { WebBadge } from '@/components/web-badge';
import { BottomTabInset } from '@/constants/theme';
import { useAnalytics } from '@/features/analytics/provider';
import { useTheme } from '@/hooks/use-theme';
import { radii, spacing } from '@/theme';

const TabTwoScreen = () => {
  const safeAreaInsets = useSafeAreaInsets();
  const analytics = useAnalytics();
  const theme = useTheme();

  return (
    <SafeAreaView
      style={[styles.safeArea, { backgroundColor: theme.background }]}
      edges={['top']}>
      <Screen
        contentStyle={{
          paddingBottom: safeAreaInsets.bottom + BottomTabInset + spacing.xxl,
        }}>
        <PageHeader
          title="Explore"
          description="Library, settings and developer references."
          icon="explore"
        />

        <Card style={styles.privacyCard}>
          <View style={styles.privacyRow}>
            <View style={styles.privacyCopy}>
              <ThemedText type="labelStrong">Usage analytics</ThemedText>
              <ThemedText type="caption" themeColor="mutedForeground">
                Share anonymous usage and error events. Note contents, file names and tokens are
                never sent.
              </ThemedText>
            </View>
            <Switch
              accessibilityLabel="Usage analytics"
              disabled={!analytics.ready}
              value={analytics.enabled}
              onValueChange={analytics.setEnabled}
              trackColor={{ false: theme.input, true: theme.primary }}
              thumbColor={theme.background}
            />
          </View>
        </Card>

        <View style={styles.sections}>
          <ThemedText type="subheading">Learn more</ThemedText>

          <Collapsible title="File-based routing">
            <ThemedText type="label">
              This app has two tabs: <ThemedText type="code">src/app/(tabs)/index.tsx</ThemedText>{' '}
              and <ThemedText type="code">src/app/(tabs)/explore.tsx</ThemedText>
            </ThemedText>
            <ThemedText type="label">
              The layout file in <ThemedText type="code">src/app/_layout.tsx</ThemedText> sets up
              the stack navigator.
            </ThemedText>
            <ExternalLink href="https://docs.expo.dev/router/introduction">
              <ThemedText type="linkPrimary">Learn more</ThemedText>
            </ExternalLink>
          </Collapsible>

          <Collapsible title="Android, iOS, and web support">
            <View style={styles.collapsibleContent}>
              <ThemedText type="label">
                You can open this project on Android, iOS, and the web. To open the web version,
                press <ThemedText type="labelStrong">w</ThemedText> in the terminal running this
                project.
              </ThemedText>
              <Image
                source={require('@/assets/images/tutorial-web.png')}
                style={styles.imageTutorial}
              />
            </View>
          </Collapsible>

          <Collapsible title="Images">
            <ThemedText type="label">
              For static images, use the <ThemedText type="code">@2x</ThemedText> and{' '}
              <ThemedText type="code">@3x</ThemedText> suffixes to provide files for different
              screen densities.
            </ThemedText>
            <Image source={require('@/assets/images/react-logo.png')} style={styles.imageReact} />
            <ExternalLink href="https://reactnative.dev/docs/images">
              <ThemedText type="linkPrimary">Learn more</ThemedText>
            </ExternalLink>
          </Collapsible>

          <Collapsible title="Light and dark mode components">
            <ThemedText type="label">
              This template has light and dark mode support. The{' '}
              <ThemedText type="code">useColorScheme()</ThemedText> hook lets you inspect what the
              user&apos;s current color scheme is, so you can adjust UI colors accordingly.
            </ThemedText>
            <ExternalLink href="https://docs.expo.dev/develop/user-interface/color-themes/">
              <ThemedText type="linkPrimary">Learn more</ThemedText>
            </ExternalLink>
          </Collapsible>

          <Collapsible title="Animations">
            <ThemedText type="label">
              This template includes an example of an animated component. The{' '}
              <ThemedText type="code">src/components/ui/collapsible.tsx</ThemedText> component uses
              the powerful <ThemedText type="code">react-native-reanimated</ThemedText> library to
              animate opening this hint.
            </ThemedText>
          </Collapsible>
        </View>

        <ExternalLink href="https://docs.expo.dev" asChild>
          <Button label="Expo documentation" variant="outline" />
        </ExternalLink>

        {Platform.OS === 'web' && <WebBadge />}
      </Screen>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  privacyCard: {
    padding: spacing.lg,
  },
  privacyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  privacyCopy: {
    flex: 1,
    gap: spacing.xxs,
  },
  sections: {
    gap: spacing.md,
  },
  collapsibleContent: {
    alignItems: 'center',
    gap: spacing.sm,
  },
  imageTutorial: {
    width: '100%',
    aspectRatio: 296 / 171,
    borderRadius: radii.lg,
  },
  imageReact: {
    width: 100,
    height: 100,
    alignSelf: 'center',
  },
});

export default TabTwoScreen;
