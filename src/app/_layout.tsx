import Constants from 'expo-constants';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useRef } from 'react';
import { Platform, useColorScheme } from 'react-native';

import { AnimatedSplashOverlay } from '@/components/animated-icon';
import { createConsoleTransport } from '@/features/analytics/client';
import type { AnalyticsPlatform } from '@/features/analytics/event-schema';
import { AnalyticsProvider, useAnalytics } from '@/features/analytics/provider';
import { SessionProvider } from '@/features/auth/session-context';
import { darkColors, lightColors } from '@/theme/tokens';

SplashScreen.preventAutoHideAsync();

// Swap this for a vendor adapter in production; see docs/analytics.md.
const analyticsTransport = __DEV__ ? createConsoleTransport() : undefined;
const appVersion = Constants.expoConfig?.version ?? 'unknown';

const analyticsPlatform = (): AnalyticsPlatform => {
  switch (Platform.OS) {
    case 'android':
    case 'ios':
    case 'web':
      return Platform.OS;
    default:
      return 'unknown';
  }
};

const navigationTheme = (scheme: 'light' | 'dark') => {
  const base = scheme === 'dark' ? DarkTheme : DefaultTheme;
  const colors = scheme === 'dark' ? darkColors : lightColors;

  return {
    ...base,
    colors: {
      ...base.colors,
      primary: colors.primary,
      background: colors.background,
      card: colors.background,
      text: colors.foreground,
      border: colors.border,
      notification: colors.destructive,
    },
  };
};

const RootNavigator = () => {
  const { ready, track } = useAnalytics();
  const reportedOpen = useRef(false);

  useEffect(() => {
    if (!ready || reportedOpen.current) return;
    reportedOpen.current = true;
    track({ name: 'app_open', properties: { coldStart: true } });
  }, [ready, track]);

  return (
    <SessionProvider>
      <Stack
        screenOptions={{
          headerBackButtonDisplayMode: 'minimal',
          headerTitleStyle: { fontWeight: '700' },
        }}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="sign-in" options={{ title: 'Sign in' }} />
        <Stack.Screen name="courses" options={{ title: 'Courses' }} />
        <Stack.Screen name="course/[courseId]" options={{ title: 'Course' }} />
        <Stack.Screen name="lesson/[lessonId]" options={{ title: 'Lesson' }} />
        <Stack.Screen name="practice/index" options={{ title: 'Practice' }} />
        <Stack.Screen name="practice/[practiceSetId]" options={{ title: 'Practice attempt' }} />
        <Stack.Screen name="examinations" options={{ title: 'Examinations' }} />
        <Stack.Screen name="examination/[examinationId]" options={{ title: 'Examination' }} />
        <Stack.Screen
          name="examination/result/[attemptId]"
          options={{ title: 'Attempt result' }}
        />
      </Stack>
    </SessionProvider>
  );
};

const RootLayout = () => {
  const colorScheme = useColorScheme();
  const scheme = colorScheme === 'dark' ? 'dark' : 'light';

  return (
    <ThemeProvider value={navigationTheme(scheme)}>
      <AnimatedSplashOverlay />
      <AnalyticsProvider
        transport={analyticsTransport}
        appVersion={appVersion}
        platform={analyticsPlatform()}>
        <RootNavigator />
      </AnalyticsProvider>
    </ThemeProvider>
  );
};

export default RootLayout;
