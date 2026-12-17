/**
 * Runtime wiring for the practice API. It reuses the learning API base URL:
 * both are the same LMS.
 */

import { createApiClient } from '@/features/learning/api/client';
import { getApiBaseUrl } from '@/features/learning/api/runtime';

import { createPracticeAdapter, type PracticeAdapter } from './practice-adapter';

export const getPracticeAdapter = (): PracticeAdapter | null => {
  const baseUrl = getApiBaseUrl();
  return baseUrl === null ? null : createPracticeAdapter(createApiClient({ baseUrl }));
};

export const requirePracticeAdapter = (): PracticeAdapter => {
  const adapter = getPracticeAdapter();
  if (adapter === null) {
    throw new Error('The learning API is not configured. Set EXPO_PUBLIC_EDUGUIDE_API_URL.');
  }
  return adapter;
};
