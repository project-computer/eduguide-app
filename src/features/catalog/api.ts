/**
 * GraphQL adapter for the public course catalog and self-enrollment.
 *
 * Mirrors the web client's `PUBLIC_COURSES`, `ENROLL_SELF` and
 * `GET_STUDENT_ENROLLMENTS` documents so the mobile catalog marks courses the
 * student already joined and disables re-enrolling.
 */

import { z } from 'zod';

import { parsePayload } from '@/features/learning/api/payload';
import type { GraphQLClient } from '@/features/lms/graphql';

export type CatalogCourse = {
  id: string;
  name: string;
  description: string | null;
  coverImageUrl: string | null;
  courseType: string | null;
  visibility: string | null;
  createdAt: string | null;
};

export const PUBLIC_COURSES = `
  query PublicCourses {
    publicCourses {
      id
      name
      description
      coverImageUrl
      courseType
      visibility
      createdAt
    }
  }
`;

export const ENROLL_SELF = `
  mutation EnrollSelf($courseId: UUID!) {
    enrollSelf(courseId: $courseId) {
      id
    }
  }
`;

export const GET_STUDENT_ENROLLMENTS = `
  query GetStudentEnrollments($studentId: UUID!) {
    getStudentEnrollments(studentId: $studentId) {
      id
      course {
        id
      }
    }
  }
`;

const catalogCoursePayloadSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  description: z.string().nullish(),
  coverImageUrl: z.string().nullish(),
  courseType: z.string().nullish(),
  visibility: z.string().nullish(),
  createdAt: z.string().nullish(),
});

export const publicCoursesPayloadSchema = z.object({
  publicCourses: z.array(catalogCoursePayloadSchema),
});

export const enrollSelfPayloadSchema = z.object({
  enrollSelf: z.object({
    id: z.string().min(1),
  }),
});

export const enrollmentCourseIdsPayloadSchema = z.object({
  getStudentEnrollments: z.array(
    z.object({
      id: z.string().min(1),
      course: z.object({
        id: z.string().min(1),
      }),
    }),
  ),
});

export type CatalogApi = {
  fetchPublicCourses: (token?: string) => Promise<CatalogCourse[]>;
  fetchEnrolledCourseIds: (token: string, studentId: string) => Promise<string[]>;
  enrollSelf: (token: string, courseId: string) => Promise<string>;
};

const toCatalogCourse = (
  payload: z.infer<typeof catalogCoursePayloadSchema>,
): CatalogCourse => ({
  id: payload.id,
  name: payload.name,
  description: payload.description ?? null,
  coverImageUrl: payload.coverImageUrl ?? null,
  courseType: payload.courseType ?? null,
  visibility: payload.visibility ?? null,
  createdAt: payload.createdAt ?? null,
});

export const createCatalogApi = (client: GraphQLClient): CatalogApi => {
  const fetchPublicCourses = async (token?: string): Promise<CatalogCourse[]> => {
    const payload = parsePayload(
      publicCoursesPayloadSchema,
      await client.request(PUBLIC_COURSES, {}, token),
    );
    return payload.publicCourses.map(toCatalogCourse);
  };

  const fetchEnrolledCourseIds = async (
    token: string,
    studentId: string,
  ): Promise<string[]> => {
    const payload = parsePayload(
      enrollmentCourseIdsPayloadSchema,
      await client.request(GET_STUDENT_ENROLLMENTS, { studentId }, token),
    );
    // De-duplicate in case the LMS returns more than one enrollment per course.
    return [...new Set(payload.getStudentEnrollments.map((item) => item.course.id))];
  };

  const enrollSelf = async (token: string, courseId: string): Promise<string> => {
    const payload = parsePayload(
      enrollSelfPayloadSchema,
      await client.request(ENROLL_SELF, { courseId }, token),
    );
    return payload.enrollSelf.id;
  };

  return { fetchPublicCourses, fetchEnrolledCourseIds, enrollSelf };
};
