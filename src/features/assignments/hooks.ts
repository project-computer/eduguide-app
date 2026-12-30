/**
 * Student assignments: loads assignments and the student's submissions in
 * parallel, and exposes the submit mutation. Submitting reloads both lists so
 * the status badge always reflects the server's answer.
 */

import { useCallback, useState } from 'react';

import { useSession } from '@/features/auth/session-context';
import { describeError, isUnauthorizedError } from '@/features/learning/api/client';
import { useRemote, type RemoteResource } from '@/features/learning/hooks';
import { requireGraphQLClient } from '@/features/lms/runtime';

import {
  createAssignmentsApi,
  type Assignment,
  type AssignmentsApi,
  type Submission,
} from './api';

export type AssignmentsData = {
  assignments: Assignment[];
  submissions: Submission[];
};

export type AssignmentsState = {
  resource: RemoteResource<AssignmentsData>;
  /** Assignment id currently being submitted, else null. */
  submittingId: string | null;
  actionError: string | null;
  submit: (assignmentId: string, content: string) => Promise<boolean>;
};

const hasNoAssignments = (data: AssignmentsData): boolean => data.assignments.length === 0;

const getAssignmentsApi = (): AssignmentsApi =>
  createAssignmentsApi(requireGraphQLClient());

export const useAssignments = (): AssignmentsState => {
  const { session, expireSession } = useSession();
  const token = session?.token ?? null;
  const load = useCallback(async (accessToken: string): Promise<AssignmentsData> => {
    const api = getAssignmentsApi();
    const [assignments, submissions] = await Promise.all([
      api.fetchAssignments(accessToken),
      api.fetchMySubmissions(accessToken),
    ]);
    return { assignments, submissions };
  }, []);
  const { state, reload } = useRemote(load, hasNoAssignments);
  const [submittingId, setSubmittingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const submit = useCallback(
    async (assignmentId: string, content: string): Promise<boolean> => {
      if (token === null || submittingId !== null) return false;
      if (content.trim().length === 0) {
        setActionError('Write your answer before submitting.');
        return false;
      }
      setSubmittingId(assignmentId);
      setActionError(null);
      try {
        await getAssignmentsApi().submitAssignment(token, {
          assignmentId,
          content: content.trim(),
        });
        reload();
        return true;
      } catch (error) {
        if (isUnauthorizedError(error)) {
          await expireSession();
          return false;
        }
        setActionError(describeError(error));
        return false;
      } finally {
        setSubmittingId(null);
      }
    },
    [token, submittingId, reload, expireSession],
  );

  return {
    resource: { state, reload },
    submittingId,
    actionError,
    submit,
  };
};
