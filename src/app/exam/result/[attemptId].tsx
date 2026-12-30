import { useLocalSearchParams } from 'expo-router';

import { ExamResultScreen } from '@/features/exam/screens/exam-result-screen';

/** Exam result route: `/exam/result/[attemptId]` (optional `autoSubmitted=1`). */
const ExamResultRoute = () => {
  const params = useLocalSearchParams();
  const rawAttemptId = params.attemptId;
  const attemptId = Array.isArray(rawAttemptId) ? (rawAttemptId[0] ?? '') : (rawAttemptId ?? '');
  const rawAuto = params.autoSubmitted;
  const auto = Array.isArray(rawAuto) ? rawAuto[0] : rawAuto;
  return <ExamResultScreen attemptId={attemptId} autoSubmitted={auto === '1' || auto === 'true'} />;
};

export default ExamResultRoute;
