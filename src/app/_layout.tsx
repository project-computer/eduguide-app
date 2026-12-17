import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useColorScheme } from 'react-native';

import { AnimatedSplashOverlay } from '@/components/animated-icon';
import { SessionProvider } from '@/features/auth/session-context';

SplashScreen.preventAutoHideAsync();

const RootLayout = () => {
  const colorScheme = useColorScheme();
  return (
    <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
      <AnimatedSplashOverlay />
      <SessionProvider>
        <Stack>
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
    </ThemeProvider>
  );
}

export default RootLayout;
