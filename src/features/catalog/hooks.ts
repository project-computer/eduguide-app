/**
 * Data hooks for the catalog. The catalog is public, so it loads without a
 * session token; the enrolled-course ids use the shared `useRemote` hook and
 * therefore follow the signed-out / expired handling of the rest of the app.
 */

import { useCallback, useEffect, useState } from 'react';

import { useSession } from '@/features/auth/session-context';
import { describeError } from '@/features/learning/api/client';
import { useRemote, type RemoteResource, type RemoteState } from '@/features/learning/hooks';
import { requireGraphQLClient } from '@/features/lms/runtime';

import { createCatalogApi, type CatalogCourse } from './api';

const isEmptyList = (data: readonly unknown[]): boolean => data.length === 0;

export const useCatalogCourses = (token: string | null): RemoteResource<CatalogCourse[]> => {
  const [state, setState] = useState<RemoteState<CatalogCourse[]>>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setState({ status: 'loading' });
    createCatalogApi(requireGraphQLClient())
      .fetchPublicCourses(token ?? undefined)
      .then((courses) => {
        if (cancelled) return;
        setState(courses.length === 0 ? { status: 'empty' } : { status: 'ready', data: courses });
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setState({ status: 'error', message: describeError(error) });
      });
    return () => {
      cancelled = true;
    };
  }, [token, attempt]);

  const reload = useCallback(() => setAttempt((value) => value + 1), []);
  return { state, reload };
};

export const useEnrolledCourseIds = (): RemoteResource<string[]> => {
  const { session } = useSession();
  const studentId = session?.user.id ?? '';
  const load = useCallback(
    (token: string) =>
      studentId.length === 0
        ? Promise.resolve<string[]>([])
        : createCatalogApi(requireGraphQLClient()).fetchEnrolledCourseIds(token, studentId),
    [studentId],
  );
  return useRemote(load, isEmptyList);
};
