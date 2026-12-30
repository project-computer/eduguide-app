/**
 * Domain types for the student course flow, mapped from the LMS GraphQL
 * `getStudentEnrollments` and `getCourseStructure` queries (the same queries
 * the web client uses).
 */

export type EnrolledCourse = {
  enrollmentId: string;
  courseId: string;
  name: string;
  description: string | null;
  coverImageUrl: string | null;
  completionPercentage: number;
  status: string;
  timeSpentSeconds: number;
  lastAccessedAt: string | null;
};

export type LessonContentType = 'TEXT' | 'VIDEO' | 'IMAGE' | 'FILE';

export type LessonContent = {
  id: string;
  contentType: LessonContentType;
  content: string;
  url: string | null;
};

export type CourseContent = {
  id: string;
  title: string;
  /** Lower-cased LMS ContentType: info, video, quiz, exam, subquiz, ... */
  type: string;
  completed: boolean;
  locked: boolean;
  referenceId: string | null;
  durationSeconds: number | null;
  totalQuestions: number | null;
  quizType: string | null;
  lessonContents: LessonContent[];
};

export type CourseModule = {
  id: string;
  title: string;
  orderIndex: number;
  locked: boolean;
  opensAfterModuleId: string | null;
  contents: CourseContent[];
};

export type CourseStructure = {
  courseId: string;
  name: string;
  description: string | null;
  coverImageUrl: string | null;
  completionPercentage: number;
  completed: boolean;
  lastVisitedContentId: string | null;
  modules: CourseModule[];
};

export type LocatedContent = {
  module: CourseModule;
  content: CourseContent;
};
