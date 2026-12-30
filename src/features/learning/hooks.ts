/**
 * Data hooks for the learning flow.
 *
 * Each hook exposes one honest state at a time: loading, signed-out, expired,
 * empty, error or ready. Stale data is dropped as soon as a new request starts.
 */

import { useCallback, useEffect, useRef, useState } from 'react';

import { useSession } from '@/features/auth/session-context';

import { describeError, isUnauthorizedError } from './api/client';
import { requireLearningAdapter } from './api/runtime';
import type {
  Course,
  CourseDetail,
  Lesson,
  LessonMaterial,
  LessonSummary,
} from './api/types';

export type RemoteState<T> =
  | { status: 'loading' }
  | { status: 'signed-out' }
  | { status: 'expired' }
  | { status: 'empty' }
  | { status: 'ready'; data: T }
  | { status: 'error'; message: string };

export type RemoteResource<T> = {
  state: RemoteState<T>;
  reload: () => void;
};

const isEmptyArray = (data: readonly unknown[]): boolean => data.length === 0;

export const useRemote = <T,>(
  load: (token: string) => Promise<T>,
  isEmpty?: (data: T) => boolean,
): RemoteResource<T> => {
  const { session, expireSession } = useSession();
  const token = session?.token ?? null;
  const [state, setState] = useState<RemoteState<T>>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  // Callers often pass an inline predicate; keep the latest one in a ref so a
  // new function identity never re-triggers the request (which would loop).
  const isEmptyRef = useRef(isEmpty);
  isEmptyRef.current = isEmpty;

  useEffect(() => {
    let cancelled = false;

    if (token === null) {
      setState({ status: 'signed-out' });
      return () => {
        cancelled = true;
      };
    }

    setState({ status: 'loading' });
    load(token)
      .then((data) => {
        if (cancelled) return;
        setState(isEmptyRef.current?.(data) ? { status: 'empty' } : { status: 'ready', data });
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        if (isUnauthorizedError(error)) {
          void expireSession().then(() => {
            if (!cancelled) setState({ status: 'expired' });
          });
          return;
        }
        setState({ status: 'error', message: describeError(error) });
      });

    return () => {
      cancelled = true;
    };
  }, [token, attempt, expireSession, load]);

  const reload = useCallback(() => setAttempt((value) => value + 1), []);

  return { state, reload };
};

export const useCourses = (): RemoteResource<Course[]> => {
  const load = useCallback((token: string) => requireLearningAdapter().fetchCourses(token), []);
  return useRemote(load, isEmptyArray);
};

export const useCourse = (courseId: string): RemoteResource<CourseDetail> => {
  const load = useCallback(
    (token: string) => requireLearningAdapter().fetchCourse(token, courseId),
    [courseId],
  );
  return useRemote(load);
};

export const useLessons = (courseId: string): RemoteResource<LessonSummary[]> => {
  const load = useCallback(
    (token: string) => requireLearningAdapter().fetchLessons(token, courseId),
    [courseId],
  );
  return useRemote(load, isEmptyArray);
};

export const useLesson = (lessonId: string): RemoteResource<Lesson> => {
  const load = useCallback(
    (token: string) => requireLearningAdapter().fetchLesson(token, lessonId),
    [lessonId],
  );
  return useRemote(load);
};

export const useMaterials = (lessonId: string): RemoteResource<LessonMaterial[]> => {
  const load = useCallback(
    (token: string) => requireLearningAdapter().fetchMaterials(token, lessonId),
    [lessonId],
  );
  return useRemote(load, isEmptyArray);
};
