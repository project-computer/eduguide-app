/**
 * Data hooks for the home dashboard. They reuse the learning flow's
 * `useRemote` so loading, signed-out, expired, empty and error states keep
 * one shape across the app.
 */

import { useCallback, useEffect, useState } from 'react';

import { useRemote, type RemoteResource } from '@/features/learning/hooks';
import { requireLmsApiClient } from '@/features/lms/runtime';

import { createHomeApi } from './api';
import { secondsUntil } from './home-state';
import type { ChapterProgress, RunningExams } from './models';

const getHomeApi = () => createHomeApi(requireLmsApiClient());

const isEmptyList = (data: readonly unknown[]): boolean => data.length === 0;

export const useChapters = (): RemoteResource<ChapterProgress[]> => {
  const load = useCallback((token: string) => getHomeApi().fetchChapters(token), []);
  return useRemote(load, isEmptyList);
};

export const useRunningExams = (): RemoteResource<RunningExams> => {
  const load = useCallback((token: string) => getHomeApi().fetchRunningExams(token), []);
  return useRemote(load);
};

/** Ticking countdown against a server deadline, corrected for clock skew. */
export const useSecondsLeft = (dueAt: string, clockOffsetMs: number): number => {
  const [left, setLeft] = useState(() => secondsUntil(dueAt, clockOffsetMs));

  useEffect(() => {
    const update = (): number => {
      const next = secondsUntil(dueAt, clockOffsetMs);
      setLeft(next);
      return next;
    };
    if (update() <= 0) return;
    const timer = setInterval(() => {
      if (update() <= 0) clearInterval(timer);
    }, 1000);
    return () => clearInterval(timer);
  }, [dueAt, clockOffsetMs]);

  return left;
};
