import Constants from 'expo-constants';
import { useFonts } from 'expo-font';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useRef } from 'react';
import { Platform, useColorScheme } from 'react-native';

import { AnimatedSplashOverlay } from '@/components/animated-icon';
import { fontAssets } from '@/constants/fonts';
import { createConsoleTransport } from '@/features/analytics/client';
import type { AnalyticsPlatform } from '@/features/analytics/event-schema';
import { AnalyticsProvider, useAnalytics } from '@/features/analytics/provider';
import { SessionProvider } from '@/features/auth/session-context';
import { useTranslation } from '@/i18n';
import { darkColors, lightColors } from '@/theme/tokens';
import { fontFamilies } from '@/theme/fonts';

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
  const { t } = useTranslation('app');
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
          headerTitleStyle: { fontFamily: fontFamilies.bold, fontSize: 18 },
          headerTitleAlign: 'left',
        }}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="sign-in" options={{ title: t('headers.signIn') }} />
        <Stack.Screen name="register" options={{ title: t('headers.register') }} />
        <Stack.Screen name="forgot-password" options={{ title: t('headers.forgotPassword') }} />
        <Stack.Screen name="reset-password" options={{ title: t('headers.resetPassword') }} />
        <Stack.Screen name="catalog" options={{ title: t('headers.catalog') }} />
        <Stack.Screen name="certificates" options={{ title: t('headers.certificates') }} />
        <Stack.Screen name="progress" options={{ title: t('headers.progress') }} />
        <Stack.Screen name="quiz/tf/[quizId]/intro" options={{ title: t('headers.quizIntro') }} />
        <Stack.Screen name="quiz/tf/[quizId]/take" options={{ title: t('headers.quizTake') }} />
        <Stack.Screen name="homework/[quizId]" options={{ title: t('headers.homework') }} />
        <Stack.Screen name="homework-set/[setId]" options={{ title: t('headers.homeworkSet') }} />
        <Stack.Screen
          name="homework-set/[setId]/practice/[chunk]"
          options={{ title: t('headers.homeworkPractice') }}
        />
        <Stack.Screen
          name="homework-set/[setId]/review/[chunk]"
          options={{ title: t('headers.homeworkReview') }}
        />
        <Stack.Screen
          name="homework-set/[setId]/result/[attemptId]"
          options={{ title: t('headers.homeworkResult') }}
        />
        <Stack.Screen name="assignments" options={{ title: t('headers.assignments') }} />
        <Stack.Screen name="notifications" options={{ title: t('headers.notifications') }} />
        <Stack.Screen name="search" options={{ title: t('headers.search') }} />
        <Stack.Screen name="courses" options={{ title: t('headers.courses') }} />
        <Stack.Screen name="course/[courseId]" options={{ title: t('headers.course') }} />
        <Stack.Screen name="lesson/[lessonId]" options={{ title: t('headers.lesson') }} />
        <Stack.Screen name="practice/index" options={{ title: t('headers.practice') }} />
        <Stack.Screen name="practice/[practiceSetId]" options={{ title: t('headers.practiceAttempt') }} />
        <Stack.Screen name="examinations" options={{ title: t('headers.examinations') }} />
        <Stack.Screen name="exam/mock" options={{ title: t('headers.examMock') }} />
        <Stack.Screen name="exam/starred" options={{ title: t('headers.examStarred') }} />
        <Stack.Screen name="exam/mixed" options={{ title: t('headers.examMixed') }} />
        <Stack.Screen name="exam/[quizId]" options={{ title: t('headers.exam') }} />
        <Stack.Screen
          name="exam/history/[quizId]"
          options={{ title: t('headers.examHistory') }}
        />
        <Stack.Screen
          name="exam/result/[attemptId]"
          options={{ title: t('headers.examResult') }}
        />
        <Stack.Screen name="examination/[examinationId]" options={{ title: t('headers.examination') }} />
        <Stack.Screen
          name="examination/result/[attemptId]"
          options={{ title: t('headers.attemptResult') }}
        />
      </Stack>
    </SessionProvider>
  );
};

const RootLayout = () => {
  const colorScheme = useColorScheme();
  const scheme = colorScheme === 'dark' ? 'dark' : 'light';
  const [fontsLoaded, fontError] = useFonts(fontAssets);

  if (!fontsLoaded && fontError === null) {
    // Keep the native splash visible until LINE Seed Sans is ready.
    return null;
  }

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
