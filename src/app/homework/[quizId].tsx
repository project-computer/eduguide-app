import { useLocalSearchParams } from 'expo-router';

import { HomeworkHubScreen } from '@/features/homework/components/homework-hub-screen';

const first = (value: string | string[] | undefined): string | undefined => {
  if (Array.isArray(value)) return value[0];
  return value;
};

export default function HomeworkHubRoute() {
  const params = useLocalSearchParams<{
    quizId?: string | string[];
    attemptId?: string | string[];
    tab?: string | string[];
  }>();
  return (
    <HomeworkHubScreen
      quizId={first(params.quizId) ?? ''}
      initialAttemptId={first(params.attemptId)}
      initialTab={first(params.tab)}
    />
  );
}
