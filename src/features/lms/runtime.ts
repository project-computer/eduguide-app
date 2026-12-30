/**
 * Runtime wiring for the real LMS endpoints.
 *
 * - REST API base (including the `/api/v1` prefix): `EXPO_PUBLIC_EDUGUIDE_API_URL`
 * - GraphQL endpoint: `EXPO_PUBLIC_EDUGUIDE_GRAPHQL_URL`
 *
 * Both values are public runtime configuration. When one is missing the
 * features that need it show an error state instead of crashing at import
 * time.
 */

import { createApiClient, type ApiClient } from '@/features/learning/api/client';
import { getApiBaseUrl } from '@/features/learning/api/runtime';

import { createGraphQLClient, type GraphQLClient } from './graphql';

export const getGraphQLUrl = (): string | null => {
  const url = process.env.EXPO_PUBLIC_EDUGUIDE_GRAPHQL_URL;
  return typeof url === 'string' && url.length > 0 ? url : null;
};

const requireBaseUrl = (): string => {
  const baseUrl = getApiBaseUrl();
  if (baseUrl === null) {
    throw new Error('The LMS API is not configured. Set EXPO_PUBLIC_EDUGUIDE_API_URL.');
  }
  return baseUrl;
};

const requireGraphQLUrl = (): string => {
  const url = getGraphQLUrl();
  if (url === null) {
    throw new Error('The LMS GraphQL endpoint is not configured. Set EXPO_PUBLIC_EDUGUIDE_GRAPHQL_URL.');
  }
  return url;
};

export const requireLmsApiClient = (): ApiClient => createApiClient({ baseUrl: requireBaseUrl() });

export const requireGraphQLClient = (): GraphQLClient =>
  createGraphQLClient({ url: requireGraphQLUrl() });
