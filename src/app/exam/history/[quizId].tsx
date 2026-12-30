import { useLocalSearchParams } from 'expo-router';

import { ExamHistoryScreen } from '@/features/exam/screens/exam-history-screen';

/** Exam history route: `/exam/history/[quizId]`. */
const ExamHistoryRoute = () => {
  const params = useLocalSearchParams();
  const rawQuizId = params.quizId;
  const quizId = Array.isArray(rawQuizId) ? (rawQuizId[0] ?? '') : (rawQuizId ?? '');
  return <ExamHistoryScreen quizId={quizId} />;
};

export default ExamHistoryRoute;
