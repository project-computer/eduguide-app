/**
 * Domain types for the home dashboard, mirroring the web client's
 * `features/home` REST payloads.
 */

export type ChapterProgress = {
  courseId: string;
  courseName: string;
  totalContents: number;
  completedContents: number;
  percent: number;
  /** ISO-8601 timestamp of the last activity in the course, or null. */
  lastActivityAt: string | null;
};

export type RunningHomework = {
  setId: string;
  kind: 'chunk' | 'full' | 'retry';
  chunk: number | null;
};

export type RunningExam = {
  attemptId: string;
  quizId: string;
  title: string;
  courseId: string;
  courseName: string;
  dueAt: string;
  totalQuestions: number;
  answered: number;
  homework?: RunningHomework | null;
};

export type RunningExams = {
  items: RunningExam[];
  /** `serverNow - localNow` in milliseconds, used to correct the countdown. */
  clockOffsetMs: number;
};
