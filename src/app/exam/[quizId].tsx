import { useLocalSearchParams } from 'expo-router';

import { ExamWorkspaceScreen } from '@/features/exam/components/exam-workspace';

/**
 * Exam workspace route: `/exam/[quizId]`.
 * Optional params: `attemptId`, `kind`, `chunk`, `setId`, `title`,
 * `totalQuestions`, `timeLimit` (pass-through for homework rounds).
 */
const ExamRoute = () => {
  const params = useLocalSearchParams();
  return <ExamWorkspaceScreen params={params} />;
};

export default ExamRoute;
