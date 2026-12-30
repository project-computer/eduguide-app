/**
 * GraphQL adapter for the student course list and course structure.
 *
 * Mirrors the web client's `GET_STUDENT_ENROLLMENTS` and
 * `GET_COURSE_STRUCTURE` documents. The LMS decides which modules are locked
 * and which contents are complete; this adapter only validates and maps.
 */

import { z } from 'zod';

import { parsePayload } from '@/features/learning/api/payload';
import type { GraphQLClient } from '@/features/lms/graphql';

import type {
  CourseContent,
  CourseModule,
  CourseStructure,
  EnrolledCourse,
  LessonContent,
  LessonContentType,
} from './models';

export const enrolledCoursePayloadSchema = z.object({
  id: z.string().min(1),
  course: z.object({
    id: z.string().min(1),
    name: z.string().min(1),
    description: z.string().nullable().optional(),
    coverImageUrl: z.string().nullable().optional(),
  }),
  completionPercentage: z.number(),
  status: z.string().min(1),
  timeSpentSeconds: z.number().int().nonnegative(),
  lastAccessedAt: z.string().nullable().optional(),
});

export const studentCoursesPayloadSchema = z.object({
  getStudentEnrollments: z.array(enrolledCoursePayloadSchema),
});

const lessonContentPayloadSchema = z.object({
  id: z.string().min(1),
  contentType: z.enum(['TEXT', 'VIDEO', 'IMAGE', 'FILE']),
  content: z.string(),
  url: z.string().nullable().optional(),
});

const referenceObjectPayloadSchema = z.object({
  __typename: z.string().min(1),
  id: z.string().nullable().optional(),
  title: z.string().nullable().optional(),
  quizType: z.string().nullable().optional(),
  totalQuestions: z.number().int().nullable().optional(),
  contents: z.array(lessonContentPayloadSchema).nullable().optional(),
});

const moduleContentPayloadSchema = z.object({
  moduleContent: z.object({
    id: z.string().min(1),
    title: z.string().min(1),
    contentType: z.string().min(1),
    duration: z.number().nullable().optional(),
    referenceObject: referenceObjectPayloadSchema.nullable().optional(),
  }),
  progress: z
    .object({
      completed: z.boolean(),
    })
    .nullable()
    .optional(),
});

const courseModulePayloadSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  orderIndex: z.number().int(),
  locked: z.boolean(),
  opensAfterModuleId: z.string().nullable().optional(),
  contents: z.array(moduleContentPayloadSchema),
});

export const courseStructurePayloadSchema = z.object({
  getCourseStructure: z.object({
    course: z.object({
      id: z.string().min(1),
      name: z.string().min(1),
      description: z.string().nullable().optional(),
      coverImageUrl: z.string().nullable().optional(),
    }),
    progress: z.object({
      completionPercentage: z.number(),
      completed: z.boolean(),
    }),
    lastVisitedContentId: z.string().nullable().optional(),
    modules: z.array(courseModulePayloadSchema),
  }),
});

export const GET_STUDENT_COURSES = `
  query GetStudentCourses($studentId: UUID!) {
    getStudentEnrollments(studentId: $studentId) {
      id
      course {
        id
        name
        description
        coverImageUrl
      }
      completionPercentage
      status
      timeSpentSeconds
      lastAccessedAt
    }
  }
`;

export const GET_COURSE_STRUCTURE = `
  query GetCourseStructure($courseId: UUID!, $userId: UUID) {
    getCourseStructure(courseId: $courseId, userId: $userId) {
      course {
        id
        name
        description
        coverImageUrl
      }
      progress {
        completionPercentage
        completed
      }
      lastVisitedContentId
      modules {
        id
        title
        orderIndex
        locked
        opensAfterModuleId
        contents {
          moduleContent {
            id
            title
            contentType
            duration
            referenceObject {
              __typename
              ... on Quiz {
                id
                title
                quizType
                totalQuestions
              }
              ... on Lesson {
                id
                title
                contents {
                  id
                  contentType
                  content
                  url
                }
              }
            }
          }
          progress {
            completed
          }
        }
      }
    }
  }
`;

export type CoursesApi = {
  fetchEnrolledCourses: (token: string, studentId: string) => Promise<EnrolledCourse[]>;
  fetchCourseStructure: (
    token: string,
    courseId: string,
    userId: string,
  ) => Promise<CourseStructure>;
};

const toEnrolledCourse = (
  payload: z.infer<typeof enrolledCoursePayloadSchema>,
): EnrolledCourse => ({
  enrollmentId: payload.id,
  courseId: payload.course.id,
  name: payload.course.name,
  description: payload.course.description ?? null,
  coverImageUrl: payload.course.coverImageUrl ?? null,
  completionPercentage: payload.completionPercentage,
  status: payload.status,
  timeSpentSeconds: payload.timeSpentSeconds,
  lastAccessedAt: payload.lastAccessedAt ?? null,
});

const toLessonContent = (
  payload: z.infer<typeof lessonContentPayloadSchema>,
): LessonContent => ({
  id: payload.id,
  contentType: payload.contentType as LessonContentType,
  content: payload.content,
  url: payload.url ?? null,
});

const toContent = (
  payload: z.infer<typeof moduleContentPayloadSchema>,
  moduleLocked: boolean,
): CourseContent => {
  const { moduleContent } = payload;
  const reference = moduleContent.referenceObject ?? null;
  return {
    id: moduleContent.id,
    title: moduleContent.title,
    type: moduleContent.contentType.toLowerCase(),
    completed: payload.progress?.completed === true,
    locked: moduleLocked,
    referenceId: reference?.id ?? null,
    durationSeconds: moduleContent.duration ?? null,
    totalQuestions: reference?.totalQuestions ?? null,
    quizType: reference?.quizType ?? null,
    lessonContents: (reference?.contents ?? []).map(toLessonContent),
  };
};

const toModule = (payload: z.infer<typeof courseModulePayloadSchema>): CourseModule => ({
  id: payload.id,
  title: payload.title,
  orderIndex: payload.orderIndex,
  locked: payload.locked,
  opensAfterModuleId: payload.opensAfterModuleId ?? null,
  contents: payload.contents.map((content) => toContent(content, payload.locked)),
});

export const createCoursesApi = (client: GraphQLClient): CoursesApi => {
  const fetchEnrolledCourses = async (
    token: string,
    studentId: string,
  ): Promise<EnrolledCourse[]> => {
    const payload = parsePayload(
      studentCoursesPayloadSchema,
      await client.request(GET_STUDENT_COURSES, { studentId }, token),
    );
    return payload.getStudentEnrollments.map(toEnrolledCourse);
  };

  const fetchCourseStructure = async (
    token: string,
    courseId: string,
    userId: string,
  ): Promise<CourseStructure> => {
    const payload = parsePayload(
      courseStructurePayloadSchema,
      await client.request(GET_COURSE_STRUCTURE, { courseId, userId }, token),
    );
    const { getCourseStructure: structure } = payload;
    return {
      courseId: structure.course.id,
      name: structure.course.name,
      description: structure.course.description ?? null,
      coverImageUrl: structure.course.coverImageUrl ?? null,
      completionPercentage: structure.progress.completionPercentage,
      completed: structure.progress.completed,
      lastVisitedContentId: structure.lastVisitedContentId ?? null,
      modules: structure.modules.map(toModule),
    };
  };

  return { fetchEnrolledCourses, fetchCourseStructure };
};
