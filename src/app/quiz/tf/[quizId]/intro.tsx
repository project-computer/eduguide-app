import { useLocalSearchParams } from 'expo-router';

import { QuizIntroScreen } from '@/features/quiz/components/quiz-intro-screen';

export default function TrueFalseQuizIntroRoute() {
  const params = useLocalSearchParams<{ quizId?: string | string[] }>();
  const quizId = Array.isArray(params.quizId) ? params.quizId[0] : (params.quizId ?? '');
  return <QuizIntroScreen quizId={quizId} />;
}
