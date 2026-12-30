/**
 * Domain types for the student learning dashboard, mirroring the web client's
 * `features/progress/types/progress.types.ts` (`LearningDashboardResponse`).
 * Fields the LMS may omit are normalised to safe defaults by the adapter.
 */

export type CourseProgressSummary = {
  completionPercentage: number;
  totalTimeSpentSeconds: number;
  lastAccessedAt: string | null;
  completed: boolean;
};

export type ContentProgressItem = {
  referenceId: string;
  referenceType: string;
  completed: boolean;
  completionPercentage: number;
  timeSpentSeconds: number;
  completedAt: string | null;
  lastAccessedAt: string | null;
};

export type TrueFalseQuizStats = {
  quizId: string;
  quizTitle: string;
  totalAttempts: number;
  correctAttempts: number;
  uniqueQuestionsAttempted: number;
  efficiencyPercentage: number;
  performanceLevel: string;
  firstAttemptAt: string | null;
  lastAttemptAt: string | null;
};

export type ExamAttemptItem = {
  attemptId: string;
  quizId: string;
  quizTitle: string;
  attemptNumber: number;
  score: number;
  scorePercentage: number;
  totalQuestions: number;
  correctAnswers: number;
  incorrectAnswers: number;
  performanceLevel: string;
  timeSpentSeconds: number;
  isBestAttempt: boolean;
  status: string;
  startedAt: string | null;
  completedAt: string | null;
};

export type ScoreDistributionBucket = {
  scoreRangeStart: number;
  scoreRangeEnd: number;
  count: number;
};

export type ClassExamStatistics = {
  courseId: string | null;
  meanScore: number;
  medianScore: number;
  standardDeviation: number;
  userScore: number;
  userPercentile: number | null;
  minScore: number;
  maxScore: number;
  totalAttempts: number;
  scoreDistribution: ScoreDistributionBucket[];
};

export type TopicBreakdownItem = {
  moduleId: string;
  moduleTitle: string;
  total: number;
  correct: number;
  understood: number;
  assessed: number;
};

export type UnderstandTier = {
  understood: number;
  assessed: number;
  percentage: number;
};

export type LearningDashboard = {
  courseProgress: CourseProgressSummary;
  contentProgress: ContentProgressItem[];
  trueFalseQuizzes: TrueFalseQuizStats[];
  examAttempts: ExamAttemptItem[];
  classExamStatistics: ClassExamStatistics | null;
  worksheetsSubmitted: number;
  topicBreakdown: TopicBreakdownItem[];
  solutionClipsWatched: number;
  solutionClipsTotal: number;
  understandTier: UnderstandTier;
  writeRounds: number | null;
};
