/**
 * Typed adapter in front of the LMS API.
 *
 * The LMS owns enrolment, authorization and course structure. This adapter
 * only validates payloads, maps them onto the domain types and follows the
 * pagination cursor the API returns. The endpoint paths below are placeholders
 * for the private LMS contract; they are not meant to be real endpoints.
 */

import { z } from 'zod';

import { ApiError, type ApiClient } from './client';
import {
  coursePayloadSchemaWithModules,
  coursesPayloadSchema,
  lessonPayloadEnvelopeSchema,
  lessonsPayloadSchema,
  materialsPayloadSchema,
  signInPayloadSchema,
  type CoursePayload,
  type LessonPayload,
  type LessonSummaryPayload,
  type MaterialPayload,
  type ModulePayload,
  type SignInPayload,
  type UserPayload,
} from './schemas';
import type {
  Course,
  CourseDetail,
  CourseModule,
  Credentials,
  Lesson,
  LessonMaterial,
  LessonSummary,
  Session,
  User,
} from './types';

export type LearningAdapter = {
  signIn: (credentials: Credentials) => Promise<Session>;
  fetchCourses: (token: string) => Promise<Course[]>;
  fetchCourse: (token: string, courseId: string) => Promise<CourseDetail>;
  fetchLessons: (token: string, courseId: string) => Promise<LessonSummary[]>;
  fetchLesson: (token: string, lessonId: string) => Promise<Lesson>;
  fetchMaterials: (token: string, lessonId: string) => Promise<LessonMaterial[]>;
};

export type LearningAdapterOptions = {
  /** Injectable clock so token expiry can be asserted in tests. */
  now?: () => number;
  /** Safety valve for a pagination cursor that never ends. */
  maxCoursePages?: number;
};

const ENDPOINTS = {
  signIn: '/auth/sign-in',
  courses: '/courses',
  course: (courseId: string) => `/courses/${encodeURIComponent(courseId)}`,
  lessons: (courseId: string) => `/courses/${encodeURIComponent(courseId)}/lessons`,
  lesson: (lessonId: string) => `/lessons/${encodeURIComponent(lessonId)}`,
  materials: (lessonId: string) => `/lessons/${encodeURIComponent(lessonId)}/materials`,
} as const;

const DEFAULT_MAX_COURSE_PAGES = 20;

const parsePayload = <S extends z.ZodType>(
  schema: S,
  payload: unknown,
): z.infer<S> => {
  const result = schema.safeParse(payload);
  if (!result.success) {
    throw new ApiError({
      status: null,
      code: 'invalid_response',
      message: 'The LMS response did not match the expected format.',
    });
  }
  return result.data;
};

const toUser = (payload: UserPayload): User => ({
  id: payload.id,
  name: payload.display_name,
  email: payload.email,
});

const toCourse = (payload: CoursePayload): Course => ({
  id: payload.id,
  title: payload.title,
  summary: payload.summary ?? null,
  imageUrl: payload.image_url ?? null,
});

const toModule = (payload: ModulePayload): CourseModule => ({
  id: payload.id,
  title: payload.title,
  position: payload.position,
});

const toLessonSummary = (payload: LessonSummaryPayload): LessonSummary => ({
  id: payload.id,
  moduleId: payload.module_id,
  courseId: payload.course_id,
  title: payload.title,
  position: payload.position,
});

const toLesson = (payload: LessonPayload): Lesson => ({
  ...toLessonSummary(payload),
  body: payload.body ?? null,
});

const toMaterial = (payload: MaterialPayload): LessonMaterial => ({
  id: payload.id,
  title: payload.title,
  kind: payload.kind,
  url: payload.url ?? null,
  text: payload.text ?? null,
});

const toSession = (payload: SignInPayload, now: number): Session => ({
  token: payload.access_token,
  user: toUser(payload.user),
  expiresAt: new Date(now + payload.expires_in * 1000).toISOString(),
});

export const createLearningAdapter = (
  client: ApiClient,
  { now = Date.now, maxCoursePages = DEFAULT_MAX_COURSE_PAGES }: LearningAdapterOptions = {},
): LearningAdapter => {
  const signIn = async (credentials: Credentials): Promise<Session> => {
    const payload = parsePayload(
      signInPayloadSchema,
      await client.request(ENDPOINTS.signIn, { method: 'POST', body: credentials }),
    );
    return toSession(payload, now());
  };

  const fetchCourses = async (token: string): Promise<Course[]> => {
    const courses = new Map<string, Course>();
    let cursor: string | null = null;

    for (let page = 0; page < maxCoursePages; page += 1) {
      const query: string = cursor === null ? '' : `?cursor=${encodeURIComponent(cursor)}`;
      const payload = parsePayload(
        coursesPayloadSchema,
        await client.request(`${ENDPOINTS.courses}${query}`, { token }),
      );
      payload.courses.forEach((course) => {
        const mapped = toCourse(course);
        courses.set(mapped.id, mapped);
      });

      cursor = payload.next_cursor ?? null;
      if (cursor === null) break;
    }

    return [...courses.values()];
  };

  const fetchCourse = async (token: string, courseId: string): Promise<CourseDetail> => {
    const payload = parsePayload(
      coursePayloadSchemaWithModules,
      await client.request(ENDPOINTS.course(courseId), { token }),
    );
    return { ...toCourse(payload.course), modules: payload.modules.map(toModule) };
  };

  const fetchLessons = async (token: string, courseId: string): Promise<LessonSummary[]> => {
    const payload = parsePayload(
      lessonsPayloadSchema,
      await client.request(ENDPOINTS.lessons(courseId), { token }),
    );
    return payload.lessons.map(toLessonSummary);
  };

  const fetchLesson = async (token: string, lessonId: string): Promise<Lesson> => {
    const payload = parsePayload(
      lessonPayloadEnvelopeSchema,
      await client.request(ENDPOINTS.lesson(lessonId), { token }),
    );
    return toLesson(payload.lesson);
  };

  const fetchMaterials = async (token: string, lessonId: string): Promise<LessonMaterial[]> => {
    const payload = parsePayload(
      materialsPayloadSchema,
      await client.request(ENDPOINTS.materials(lessonId), { token }),
    );
    return payload.materials.map(toMaterial);
  };

  return { signIn, fetchCourses, fetchCourse, fetchLessons, fetchLesson, fetchMaterials };
};
