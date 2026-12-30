/**
 * GraphQL adapter for the student search page, ported from the web client's
 * `features/search/api/search.api.ts`.
 */

import { z } from 'zod';

import { parsePayload } from '@/features/learning/api/payload';
import type { GraphQLClient } from '@/features/lms/graphql';

export type SearchCourse = {
  id: string;
  name: string;
  description: string | null;
};

export type SearchLesson = {
  id: string;
  title: string;
  courseId: string | null;
  moduleTitle: string | null;
};

export type SearchQuestion = {
  id: string;
  content: string;
  questionType: string;
};

export type SearchResults = {
  courses: SearchCourse[];
  lessons: SearchLesson[];
  questions: SearchQuestion[];
};

export const searchCoursePayloadSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  description: z.string().nullable().optional(),
});

export const searchLessonPayloadSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  courseId: z.string().nullable().optional(),
  moduleTitle: z.string().nullable().optional(),
});

export const searchQuestionPayloadSchema = z.object({
  id: z.string().min(1),
  content: z.string().min(1),
  questionType: z.string().min(1),
});

export const searchPayloadSchema = z.object({
  search: z.object({
    courses: z.array(searchCoursePayloadSchema),
    lessons: z.array(searchLessonPayloadSchema),
    questions: z.array(searchQuestionPayloadSchema),
  }),
});

export const SEARCH_QUERY = `
  query Search($query: String!, $limit: Int) {
    search(query: $query, limit: $limit) {
      courses {
        id
        name
        description
      }
      lessons {
        id
        title
        courseId
        moduleTitle
      }
      questions {
        id
        content
        questionType
      }
    }
  }
`;

export type SearchApi = {
  search: (token: string, query: string, limit: number) => Promise<SearchResults>;
};

export const createSearchApi = (client: GraphQLClient): SearchApi => {
  const search = async (
    token: string,
    query: string,
    limit: number,
  ): Promise<SearchResults> => {
    const payload = parsePayload(
      searchPayloadSchema,
      await client.request(SEARCH_QUERY, { query, limit }, token),
    );
    return {
      courses: payload.search.courses.map((course) => ({
        id: course.id,
        name: course.name,
        description: course.description ?? null,
      })),
      lessons: payload.search.lessons.map((lesson) => ({
        id: lesson.id,
        title: lesson.title,
        courseId: lesson.courseId ?? null,
        moduleTitle: lesson.moduleTitle ?? null,
      })),
      questions: payload.search.questions.map((question) => ({
        id: question.id,
        content: question.content,
        questionType: question.questionType,
      })),
    };
  };

  return { search };
};
