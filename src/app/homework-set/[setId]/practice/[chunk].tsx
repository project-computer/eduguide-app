import { useLocalSearchParams } from 'expo-router';

import { PracticeScreen } from '@/features/homework-set/components/practice-screen';

const first = (value: string | string[] | undefined): string | undefined =>
  Array.isArray(value) ? value[0] : value;

export default function HomeworkSetPracticeRoute() {
  const params = useLocalSearchParams<{
    setId?: string | string[];
    chunk?: string | string[];
    q?: string | string[];
    missed?: string | string[];
    again?: string | string[];
  }>();
  const chunkIndex = Number(first(params.chunk) ?? '0');
  return (
    <PracticeScreen
      setId={first(params.setId) ?? ''}
      chunkIndex={Number.isFinite(chunkIndex) ? chunkIndex : 0}
      query={{
        q: first(params.q),
        missed: first(params.missed),
        again: first(params.again),
      }}
    />
  );
}
