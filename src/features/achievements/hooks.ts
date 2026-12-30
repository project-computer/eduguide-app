/**
 * Data hook for the certificates screen. Reuses `useRemote` so signed-out,
 * expired, empty and error states match the rest of the app.
 */

import { useCallback } from 'react';

import { useRemote, type RemoteResource } from '@/features/learning/hooks';
import { requireGraphQLClient } from '@/features/lms/runtime';

import { createCertificatesApi, type Certificate } from './api';

const isEmptyList = (data: readonly unknown[]): boolean => data.length === 0;

export const useCertificates = (): RemoteResource<Certificate[]> => {
  const load = useCallback(
    (token: string) => createCertificatesApi(requireGraphQLClient()).fetchMyCertificates(token),
    [],
  );
  return useRemote(load, isEmptyList);
};
