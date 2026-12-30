/** Data hook for the learning dashboard (REST `/dashboard/learning/{courseId}`). */

import { useCallback } from 'react';

import { useRemote, type RemoteResource } from '@/features/learning/hooks';
import { requireLmsApiClient } from '@/features/lms/runtime';

import { createProgressApi } from './api';
import type { LearningDashboard } from './types';

export const useLearningDashboard = (courseId: string): RemoteResource<LearningDashboard> => {
  const load = useCallback(
    (token: string) =>
      createProgressApi(requireLmsApiClient()).fetchLearningDashboard(token, courseId),
    [courseId],
  );
  return useRemote(load);
};
