import { useLocalSearchParams } from 'expo-router';

import { QuizTakeScreen } from '@/features/quiz/components/quiz-take-screen';

export default function TrueFalseQuizTakeRoute() {
  const params = useLocalSearchParams<{ quizId?: string | string[] }>();
  const quizId = Array.isArray(params.quizId) ? params.quizId[0] : (params.quizId ?? '');
  return <QuizTakeScreen quizId={quizId} />;
}
