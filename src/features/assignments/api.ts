/**
 * GraphQL adapter for student assignments, ported from the web client's
 * `features/assignment/api/assignment.api.ts`.
 */

import { z } from 'zod';

import { parsePayload } from '@/features/learning/api/payload';
import type { GraphQLClient } from '@/features/lms/graphql';

export type Assignment = {
  id: string;
  courseId: string;
  courseTitle: string;
  title: string;
  description: string;
  maxScore: number;
  dueDate: string | null;
  createdAt: string;
};

export type Submission = {
  id: string;
  assignmentId: string;
  status: string;
  grade: number | null;
  feedback: string | null;
  submittedAt: string | null;
};

export type SubmitAssignmentResult = {
  id: string;
  status: string;
};

export const assignmentPayloadSchema = z.object({
  id: z.string().min(1),
  courseId: z.string().min(1),
  courseTitle: z.string().min(1),
  title: z.string().min(1),
  description: z.string(),
  maxScore: z.number(),
  dueDate: z.string().nullable().optional(),
  createdAt: z.string().min(1),
});

export const allAssignmentsPayloadSchema = z.object({
  allAssignments: z.array(assignmentPayloadSchema),
});

export const submissionPayloadSchema = z.object({
  id: z.string().min(1),
  assignmentId: z.string().min(1),
  status: z.string().min(1),
  grade: z.number().nullable().optional(),
  feedback: z.string().nullable().optional(),
  submittedAt: z.string().nullable().optional(),
});

export const mySubmissionsPayloadSchema = z.object({
  mySubmissions: z.array(submissionPayloadSchema),
});

export const submitAssignmentPayloadSchema = z.object({
  submitAssignment: z.object({
    id: z.string().min(1),
    status: z.string().min(1),
  }),
});

export const GET_ALL_ASSIGNMENTS = `
  query GetAllAssignments {
    allAssignments {
      id
      courseId
      courseTitle
      title
      description
      maxScore
      dueDate
      createdAt
    }
  }
`;

export const GET_MY_SUBMISSIONS = `
  query GetMySubmissions {
    mySubmissions {
      id
      assignmentId
      status
      grade
      feedback
      submittedAt
    }
  }
`;

export const SUBMIT_ASSIGNMENT = `
  mutation SubmitAssignment($input: SubmitAssignmentInput!) {
    submitAssignment(input: $input) {
      id
      status
    }
  }
`;

export type AssignmentsApi = {
  fetchAssignments: (token: string) => Promise<Assignment[]>;
  fetchMySubmissions: (token: string) => Promise<Submission[]>;
  submitAssignment: (
    token: string,
    input: { assignmentId: string; content: string },
  ) => Promise<SubmitAssignmentResult>;
};

const toAssignment = (payload: z.infer<typeof assignmentPayloadSchema>): Assignment => ({
  id: payload.id,
  courseId: payload.courseId,
  courseTitle: payload.courseTitle,
  title: payload.title,
  description: payload.description,
  maxScore: payload.maxScore,
  dueDate: payload.dueDate ?? null,
  createdAt: payload.createdAt,
});

const toSubmission = (payload: z.infer<typeof submissionPayloadSchema>): Submission => ({
  id: payload.id,
  assignmentId: payload.assignmentId,
  status: payload.status,
  grade: payload.grade ?? null,
  feedback: payload.feedback ?? null,
  submittedAt: payload.submittedAt ?? null,
});

export const createAssignmentsApi = (client: GraphQLClient): AssignmentsApi => {
  const fetchAssignments = async (token: string): Promise<Assignment[]> => {
    const payload = parsePayload(
      allAssignmentsPayloadSchema,
      await client.request(GET_ALL_ASSIGNMENTS, {}, token),
    );
    return payload.allAssignments.map(toAssignment);
  };

  const fetchMySubmissions = async (token: string): Promise<Submission[]> => {
    const payload = parsePayload(
      mySubmissionsPayloadSchema,
      await client.request(GET_MY_SUBMISSIONS, {}, token),
    );
    return payload.mySubmissions.map(toSubmission);
  };

  const submitAssignment = async (
    token: string,
    input: { assignmentId: string; content: string },
  ): Promise<SubmitAssignmentResult> => {
    const payload = parsePayload(
      submitAssignmentPayloadSchema,
      await client.request(SUBMIT_ASSIGNMENT, { input }, token),
    );
    return payload.submitAssignment;
  };

  return { fetchAssignments, fetchMySubmissions, submitAssignment };
};
