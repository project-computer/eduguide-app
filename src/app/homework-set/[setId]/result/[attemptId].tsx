import { useLocalSearchParams } from 'expo-router';

import { ResultScreen } from '@/features/homework-set/components/result-screen';

const first = (value: string | string[] | undefined): string =>
  Array.isArray(value) ? (value[0] ?? '') : (value ?? '');

export default function HomeworkSetResultRoute() {
  const params = useLocalSearchParams<{
    setId?: string | string[];
    attemptId?: string | string[];
  }>();
  return <ResultScreen setId={first(params.setId)} attemptId={first(params.attemptId)} />;
}
