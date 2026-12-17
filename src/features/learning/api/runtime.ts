/**
 * Runtime wiring for the learning API.
 *
 * The base URL is public runtime configuration and comes from the
 * `EXPO_PUBLIC_EDUGUIDE_API_URL` environment variable. When it is missing the
 * app shows an error state instead of crashing at import time.
 */

import { createApiClient } from './client';
import { createLearningAdapter, type LearningAdapter } from './learning-adapter';

export const getApiBaseUrl = (): string | null => {
  const baseUrl = process.env.EXPO_PUBLIC_EDUGUIDE_API_URL;
  return typeof baseUrl === 'string' && baseUrl.length > 0 ? baseUrl : null;
};

export const getLearningAdapter = (): LearningAdapter | null => {
  const baseUrl = getApiBaseUrl();
  return baseUrl === null ? null : createLearningAdapter(createApiClient({ baseUrl }));
};

export const requireLearningAdapter = (): LearningAdapter => {
  const adapter = getLearningAdapter();
  if (adapter === null) {
    throw new Error('The learning API is not configured. Set EXPO_PUBLIC_EDUGUIDE_API_URL.');
  }
  return adapter;
};
