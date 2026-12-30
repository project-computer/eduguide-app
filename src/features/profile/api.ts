/**
 * GraphQL adapter for the student profile page, ported from the web client's
 * `features/identity` and `features/enrollment` GraphQL documents.
 */

import { z } from 'zod';

import { parsePayload } from '@/features/learning/api/payload';
import type { GraphQLClient } from '@/features/lms/graphql';

export type UserProfile = {
  id: string;
  email: string;
  name: string;
  role: string;
  createdAt: string;
  updatedAt: string;
};

export type StudentEnrollment = {
  id: string;
  courseId: string;
  courseName: string;
  courseDescription: string | null;
  coverImageUrl: string | null;
  completionPercentage: number;
  status: string;
  timeSpentSeconds: number;
  lastAccessedAt: string | null;
};

export type ProfileData = {
  profile: UserProfile;
  enrollments: StudentEnrollment[];
};

export type UpdateProfileInput = {
  name?: string;
  email?: string;
};

export const userProfilePayloadSchema = z.object({
  id: z.string().min(1),
  email: z.string().min(1),
  name: z.string().min(1),
  role: z.string().min(1),
  createdAt: z.string().min(1),
  updatedAt: z.string().min(1),
});

export const mePayloadSchema = z.object({
  me: userProfilePayloadSchema,
});

export const updateMePayloadSchema = z.object({
  updateMe: userProfilePayloadSchema,
});

export const studentEnrollmentPayloadSchema = z.object({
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

export const studentEnrollmentsPayloadSchema = z.object({
  getStudentEnrollments: z.array(studentEnrollmentPayloadSchema),
});

export const ME_QUERY = `
  query Me {
    me {
      id
      email
      name
      role
      createdAt
      updatedAt
    }
  }
`;

export const UPDATE_ME = `
  mutation UpdateMe($input: UpdateMeInput!) {
    updateMe(input: $input) {
      id
      email
      name
      role
      createdAt
      updatedAt
    }
  }
`;

export const GET_STUDENT_ENROLLMENTS = `
  query GetStudentEnrollments($studentId: UUID!) {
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

export type ProfileApi = {
  fetchProfile: (token: string) => Promise<UserProfile>;
  updateProfile: (token: string, input: UpdateProfileInput) => Promise<UserProfile>;
  fetchEnrollments: (token: string, studentId: string) => Promise<StudentEnrollment[]>;
};

const toEnrollment = (
  payload: z.infer<typeof studentEnrollmentPayloadSchema>,
): StudentEnrollment => ({
  id: payload.id,
  courseId: payload.course.id,
  courseName: payload.course.name,
  courseDescription: payload.course.description ?? null,
  coverImageUrl: payload.course.coverImageUrl ?? null,
  completionPercentage: payload.completionPercentage,
  status: payload.status,
  timeSpentSeconds: payload.timeSpentSeconds,
  lastAccessedAt: payload.lastAccessedAt ?? null,
});

export const createProfileApi = (client: GraphQLClient): ProfileApi => {
  const fetchProfile = async (token: string): Promise<UserProfile> =>
    parsePayload(mePayloadSchema, await client.request(ME_QUERY, {}, token)).me;

  const updateProfile = async (
    token: string,
    input: UpdateProfileInput,
  ): Promise<UserProfile> =>
    parsePayload(
      updateMePayloadSchema,
      await client.request(UPDATE_ME, { input }, token),
    ).updateMe;

  const fetchEnrollments = async (
    token: string,
    studentId: string,
  ): Promise<StudentEnrollment[]> => {
    const payload = parsePayload(
      studentEnrollmentsPayloadSchema,
      await client.request(GET_STUDENT_ENROLLMENTS, { studentId }, token),
    );
    return payload.getStudentEnrollments.map(toEnrollment);
  };

  return { fetchProfile, updateProfile, fetchEnrollments };
};
