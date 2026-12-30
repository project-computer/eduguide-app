/**
 * Domain types for the learning flow.
 *
 * These are the shapes the mobile UI renders. The LMS wire format is mapped
 * onto them in `learning-adapter.ts`; the LMS stays authoritative for what a
 * token is allowed to see.
 */

export type User = {
  id: string;
  name: string;
  email: string;
  /** LMS role (`STUDENT`, `INSTRUCTOR`, `ADMIN`) when the server includes it. */
  role?: string;
};

export type Credentials = {
  email: string;
  password: string;
};

export type Session = {
  token: string;
  user: User;
  /** ISO-8601 timestamp after which the token must no longer be used. */
  expiresAt: string;
};

export type Course = {
  id: string;
  title: string;
  summary: string | null;
  imageUrl: string | null;
};

/** A module of a course. The LMS payload calls these "modules". */
export type CourseModule = {
  id: string;
  title: string;
  position: number;
};

export type CourseDetail = Course & {
  modules: CourseModule[];
};

export type LessonSummary = {
  id: string;
  moduleId: string;
  courseId: string;
  title: string;
  position: number;
};

export type Lesson = LessonSummary & {
  body: string | null;
};

export type LessonMaterialKind = 'document' | 'video' | 'link' | 'text';

export type LessonMaterial = {
  id: string;
  title: string;
  kind: LessonMaterialKind;
  url: string | null;
  text: string | null;
};
