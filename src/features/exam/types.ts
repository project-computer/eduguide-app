/**
 * Domain types for the exam flow, ported from the web client
 * (`eduguide/client/src/features/exam/types/exam.types.ts`).
 */

export interface ExamQuestion {
  id: string;
  questionType: string;
  content: string;
  imageUrl?: string;
  choices: string[];
}

export interface StartExamResponse {
  attemptId: string;
  quizId: string;
  title: string;
  timeLimit: number | null;
  requiresFile: boolean;
  startedAt: string;
  dueAt: string;
  serverNow?: string;
  clockOffsetMs?: number;
  expired?: boolean;
  savedAnswers?: ExamAnswerInput[];
  answersNotYetSaved?: ExamAnswerInput[];
  questions: ExamQuestion[];
}

export interface ExamAnswerInput {
  questionId: string;
  studentAnswer: string;
  timeSpentSeconds: number;
}

export interface SubmitExamRequest {
  answers: ExamAnswerInput[];
  timeSpentSeconds: number;
}

export interface SubmitExamResponse {
  attemptId: string;
  totalQuestions: number;
  correctAnswers: number;
  incorrectAnswers: number;
  scorePercentage: number;
  performanceLevel: string;
  timeSpentSeconds: number;
  autoStarredIds: string[];
  rank?: number;
  percentile?: number;
  examMean: number;
  standardDev: number;
  totalAttempts: number;
  averageScore: number;
  scoreTrajectory: ScorePoint[];
  isPassed?: boolean;
  passingScore?: number | null;
}

export interface FileUploadResponse {
  url: string;
  filename: string;
}

export interface PresignedUploadResponse {
  uploadUrl: string;
  fileKey: string;
  version: number;
  expiresIn: number;
}

export interface ConfirmUploadResponse {
  success: boolean;
}

export interface DownloadURLResponse {
  downloadUrl: string;
  filename: string;
  expiresIn: number;
}

export interface ExamHistoryItem {
  attemptId: string;
  attemptNumber: number;
  score: number;
  scorePercentage: number;
  totalQuestions: number;
  correctAnswers: number;
  performanceLevel: string;
  timeSpentSeconds: number;
  isBaseline: boolean;
  isBestAttempt: boolean;
  status: string;
  startedAt: string;
  completedAt: string | null;
  rank?: number;
  hasFile: boolean;
  fileName?: string;
}

export interface ExamAnswerResult {
  questionId: string;
  studentAnswer: string;
  isCorrect: boolean;
  timeSpentSeconds: number;
}

export interface ScorePoint {
  attemptNumber: number;
  score: number;
  timestamp: string;
}

export interface TimeBucket {
  range: string;
  count: number;
}

export interface ExamResultResponse {
  attemptId: string;
  quizId: string;
  scorePercentage: number;
  totalQuestions: number;
  correctAnswers: number;
  performanceLevel: string;
  timeSpentSeconds: number;
  answers: ExamAnswerResult[];
  rank?: number;
  percentile?: number;
  totalAttempts: number;
  averageScore: number;
  examMean: number;
  standardDev: number;
  scoreTrajectory: ScorePoint[];
  startedAt: string;
  completedAt: string | null;
  hasFile: boolean;
  fileName?: string;
  isBaseline: boolean;
  /** Present in the server payload; optional for older responses. */
  isPassed?: boolean;
  passingScore?: number | null;
}

export interface HomeworkHistoryItem {
  attemptId: string;
  attemptNumber: number;
  quizTitle: string;
  score: number;
  scorePercentage: number;
  totalQuestions: number;
  correctAnswers: number;
  performanceLevel: string;
  timeSpentSeconds: number;
  isBaseline: boolean;
  isBestAttempt: boolean;
  status: string;
  startedAt: string;
  completedAt: string | null;
  rank?: number;
}

export interface AnswerKeyItem {
  questionNumber: number;
  questionId: string;
  content: string;
  correctAnswer: string;
  studentAnswer: string;
  isCorrect: boolean;
  explanation?: string;
}

export interface AnswerKeyResponse {
  attemptId: string;
  items: AnswerKeyItem[];
}

export interface SolutionItem {
  questionNumber: number;
  questionId: string;
  questionContent: string;
  imageUrl?: string;
  studentAnswer: string;
  correctAnswer: string;
  isCorrect: boolean;
  explanation?: string;
  solutionVideoUrl?: string;
  solutionFileUrl?: string;
  lessonTitle?: string;
  courseName?: string;
}

export interface AttemptSolutionsResponse {
  attemptId: string;
  solutions: SolutionItem[];
}

export interface QuizInfo {
  quizId: string;
  title: string;
  totalQuestions: number;
  timeLimit: number | null;
  passingScore: number;
}

export interface ReviewQuestion {
  number: number;
  questionId: string;
  content: string;
  imageUrl?: string;
  choices: string[];
  answered: boolean;
  studentAnswer: string;
  correctAnswer: string;
  isCorrect: boolean;
  explanation?: string;
  solutionVideoUrl?: string;
  solutionFileUrl?: string;
}

export interface AttemptReview {
  attemptId: string;
  quizId: string;
  timeLimit: number | null;
  passingScore: number;
  questions: ReviewQuestion[];
}

export interface SubExamItem {
  id: string;
  title: string;
  totalQuestions: number;
  timeLimit?: number;
}

export interface StarredQuestionItem {
  questionId: string;
  questionType: string;
  content: string;
  imageUrl?: string;
  choices: string[];
  courseId: string;
  courseName: string;
  addedAt: string;
  wasIncorrect: boolean;
  homework?: { set: number; question: number } | null;
}

export interface ToggleStarResponse {
  questionId: string;
  isStarred: boolean;
}

export interface EnrolledCourseQuestionCount {
  courseId: string;
  courseName: string;
  totalChapters: number;
  totalQuestions: number;
}

export interface SavedMixedExamCourseInput {
  courseId: string;
  count: number;
}

export interface SaveMixedExamRequest {
  title: string;
  courses: SavedMixedExamCourseInput[];
  preferStarred: boolean;
  starredQuestionIds: string[];
}

export interface SavedMixedExamResponse {
  id: string;
  title: string;
  courses: SavedMixedExamCourseInput[];
  preferStarred: boolean;
  starredQuestionIds: string[];
  totalQuestions: number;
  createdAt: string;
  updatedAt: string;
}

export interface StartMixedExamCourseInput {
  courseId: string;
  count: number;
}

export interface StartMixedExamRequest {
  courses: StartMixedExamCourseInput[];
  preferStarred: boolean;
  starredQuestionIds: string[];
}

export interface MockExamSummary {
  id: string;
  title: string;
  quizType: string;
  totalQuestions: number;
  timeLimit: number | null;
  hasTimeLimit: boolean;
  requiresFile: boolean;
  isActive: boolean;
  /** Not part of the current server summary payload; null when absent. */
  passingScore?: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface HandwritingPage {
  questionId: string;
  number: number;
  content: string;
  imageUrl?: string | null;
  choices: string[];
  revision: number;
  document: unknown;
}

export interface AssessUnderstandingRequest {
  questionId: string;
  attemptId: string;
  courseId: string;
  understood: boolean;
}
