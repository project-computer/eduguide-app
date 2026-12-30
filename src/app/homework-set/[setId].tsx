import { useLocalSearchParams } from 'expo-router';

import { HomeworkSetScreen } from '@/features/homework-set/components/set-screen';

export default function HomeworkSetRoute() {
  const params = useLocalSearchParams<{ setId?: string | string[] }>();
  const setId = Array.isArray(params.setId) ? params.setId[0] : (params.setId ?? '');
  return <HomeworkSetScreen setId={setId} />;
}
