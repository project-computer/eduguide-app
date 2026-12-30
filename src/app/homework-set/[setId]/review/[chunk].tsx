import { useLocalSearchParams } from 'expo-router';

import { ReviewScreen } from '@/features/homework-set/components/review-screen';

export default function HomeworkSetReviewRoute() {
  const params = useLocalSearchParams<{
    setId?: string | string[];
    chunk?: string | string[];
  }>();
  const setId = Array.isArray(params.setId) ? params.setId[0] : (params.setId ?? '');
  const rawChunk = Array.isArray(params.chunk) ? params.chunk[0] : params.chunk;
  const chunkIndex = Number(rawChunk ?? '0');
  return (
    <ReviewScreen
      setId={setId}
      chunkIndex={Number.isFinite(chunkIndex) ? chunkIndex : 0}
    />
  );
}
