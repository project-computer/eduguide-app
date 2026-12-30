import { useCallback } from 'react';

import { useRemote, type RemoteResource } from '@/features/learning/hooks';
import { requireGraphQLClient } from '@/features/lms/runtime';

import { createSearchApi, type SearchResults } from './api';

export const SEARCH_MIN_QUERY_LENGTH = 2;
export const SEARCH_LIMIT = 20;

export const EMPTY_SEARCH_RESULTS: SearchResults = {
  courses: [],
  lessons: [],
  questions: [],
};

export const isSearchEmpty = (results: SearchResults): boolean =>
  results.courses.length === 0 &&
  results.lessons.length === 0 &&
  results.questions.length === 0;

/**
 * Runs the committed `term` against the LMS. Terms shorter than the minimum
 * resolve locally so typing never fires a request; changing the term drops the
 * previous results while the new request is in flight.
 */
export const useSearch = (term: string): RemoteResource<SearchResults> => {
  const trimmed = term.trim();
  const load = useCallback(
    (token: string): Promise<SearchResults> => {
      if (trimmed.length < SEARCH_MIN_QUERY_LENGTH) {
        return Promise.resolve(EMPTY_SEARCH_RESULTS);
      }
      return createSearchApi(requireGraphQLClient()).search(token, trimmed, SEARCH_LIMIT);
    },
    [trimmed],
  );
  return useRemote(load, isSearchEmpty);
};
