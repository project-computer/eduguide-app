/**
 * Data hooks for the course list and course structure. Both reuse `useRemote`
 * so signed-out, expired, empty and error states behave like the rest of the
 * learning surfaces.
 */

import { useCallback } from 'react';

import { useSession } from '@/features/auth/session-context';
import { useRemote, type RemoteResource } from '@/features/learning/hooks';
import { requireGraphQLClient } from '@/features/lms/runtime';

import { createCoursesApi } from './api';
import type { CourseStructure, EnrolledCourse } from './models';

const isEmptyList = (data: readonly unknown[]): boolean => data.length === 0;

export const useEnrolledCourses = (): RemoteResource<EnrolledCourse[]> => {
  const { session } = useSession();
  const studentId = session?.user.id ?? '';
  const load = useCallback(
    (token: string) => createCoursesApi(requireGraphQLClient()).fetchEnrolledCourses(token, studentId),
    [studentId],
  );
  return useRemote(load, isEmptyList);
};

export const useCourseStructure = (courseId: string): RemoteResource<CourseStructure> => {
  const { session } = useSession();
  const userId = session?.user.id ?? '';
  const load = useCallback(
    (token: string) =>
      createCoursesApi(requireGraphQLClient()).fetchCourseStructure(token, courseId, userId),
    [courseId, userId],
  );
  return useRemote(load);
};
