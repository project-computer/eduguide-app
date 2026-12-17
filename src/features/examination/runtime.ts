/**
 * Runtime wiring for the examination API. It shares the learning client's
 * base URL so an examination never talks to a different LMS than the rest of
 * the app.
 */

import { createApiClient } from '../learning/api/client';
import { getApiBaseUrl } from '../learning/api/runtime';
import { createExaminationApi, type ExaminationApi } from './api';

export const getExaminationApi = (): ExaminationApi | null => {
  const baseUrl = getApiBaseUrl();
  return baseUrl === null ? null : createExaminationApi(createApiClient({ baseUrl }));
};

export const requireExaminationApi = (): ExaminationApi => {
  const api = getExaminationApi();
  if (api === null) {
    throw new Error('The examination API is not configured. Set EXPO_PUBLIC_EDUGUIDE_API_URL.');
  }
  return api;
};
