import assert from 'node:assert/strict';
import { test } from 'node:test';

import { ApiError } from '@/features/learning/api/client';
import type { GraphQLClient, GraphQLVariables } from '@/features/lms/graphql';
import {
  createCoursesApi,
  GET_COURSE_STRUCTURE,
  GET_STUDENT_COURSES,
} from '@/features/courses/api';

type Call = { query: string; variables?: GraphQLVariables; token?: string };

const fakeGraphQL = (respond: (query: string) => unknown) => {
  const calls: Call[] = [];
  const client: GraphQLClient = {
    request: async (query, variables, token) => {
      calls.push({ query, variables, token });
      return respond(query) as never;
    },
  };
  return { client, calls };
};

const enrollmentPayload = {
  getStudentEnrollments: [
    {
      id: 'enrollment_1',
      course: {
        id: 'course_1',
        name: 'Mechanics 1',
        description: 'Intro physics',
        coverImageUrl: null,
      },
      completionPercentage: 40,
      status: 'IN_PROGRESS',
      timeSpentSeconds: 3600,
      lastAccessedAt: '2026-01-02T10:00:00.000Z',
    },
    {
      id: 'enrollment_2',
      course: { id: 'course_2', name: 'Waves', description: null, coverImageUrl: null },
      completionPercentage: 0,
      status: 'NOT_STARTED',
      timeSpentSeconds: 0,
      lastAccessedAt: null,
    },
  ],
};

test('fetchEnrolledCourses maps enrollments and sends the student id', async () => {
  const { client, calls } = fakeGraphQL(() => enrollmentPayload);

  const courses = await createCoursesApi(client).fetchEnrolledCourses('token-1', 'user_1');

  assert.equal(calls[0].query, GET_STUDENT_COURSES);
  assert.deepEqual(calls[0].variables, { studentId: 'user_1' });
  assert.equal(calls[0].token, 'token-1');
  assert.equal(courses[0].courseId, 'course_1');
  assert.equal(courses[0].name, 'Mechanics 1');
  assert.equal(courses[0].completionPercentage, 40);
  assert.equal(courses[1].description, null);
  assert.equal(courses[1].lastAccessedAt, null);
});

const structurePayload = {
  getCourseStructure: {
    course: {
      id: 'course_1',
      name: 'Mechanics 1',
      description: 'Intro physics',
      coverImageUrl: 'https://cdn.example.test/cover.png',
    },
    progress: { completionPercentage: 50, completed: false },
    lastVisitedContentId: 'content_1',
    modules: [
      {
        id: 'module_1',
        title: 'Forces',
        orderIndex: 0,
        locked: false,
        opensAfterModuleId: null,
        contents: [
          {
            moduleContent: {
              id: 'content_1',
              title: 'Newton laws',
              contentType: 'INFO',
              duration: 300,
              referenceObject: {
                __typename: 'Lesson',
                id: 'lesson_1',
                title: 'Newton laws',
                contents: [
                  {
                    id: 'lc_1',
                    contentType: 'TEXT',
                    content: 'Force equals mass times acceleration.',
                    url: null,
                  },
                  {
                    id: 'lc_2',
                    contentType: 'VIDEO',
                    content: 'Watch the demo',
                    url: 'https://video.example.test/demo.mp4',
                  },
                ],
              },
            },
            progress: { completed: true },
          },
          {
            moduleContent: {
              id: 'content_2',
              title: 'Chapter quiz',
              contentType: 'QUIZ',
              duration: null,
              referenceObject: {
                __typename: 'Quiz',
                id: 'quiz_1',
                title: 'Chapter quiz',
                quizType: 'CHAPTER_QUIZ',
                totalQuestions: 10,
              },
            },
            progress: null,
          },
        ],
      },
      {
        id: 'module_2',
        title: 'Energy',
        orderIndex: 1,
        locked: true,
        opensAfterModuleId: 'module_1',
        contents: [],
      },
    ],
  },
};

test('fetchCourseStructure maps modules, contents and embedded lesson material', async () => {
  const { client, calls } = fakeGraphQL(() => structurePayload);

  const structure = await createCoursesApi(client).fetchCourseStructure(
    'token-1',
    'course_1',
    'user_1',
  );

  assert.equal(calls[0].query, GET_COURSE_STRUCTURE);
  assert.deepEqual(calls[0].variables, { courseId: 'course_1', userId: 'user_1' });
  assert.equal(structure.name, 'Mechanics 1');
  assert.equal(structure.completionPercentage, 50);
  assert.equal(structure.lastVisitedContentId, 'content_1');
  assert.equal(structure.modules.length, 2);

  const [first, second] = structure.modules;
  assert.equal(first.contents[0].type, 'info');
  assert.equal(first.contents[0].completed, true);
  assert.equal(first.contents[0].durationSeconds, 300);
  assert.deepEqual(first.contents[0].lessonContents, [
    {
      id: 'lc_1',
      contentType: 'TEXT',
      content: 'Force equals mass times acceleration.',
      url: null,
    },
    {
      id: 'lc_2',
      contentType: 'VIDEO',
      content: 'Watch the demo',
      url: 'https://video.example.test/demo.mp4',
    },
  ]);
  assert.equal(first.contents[1].type, 'quiz');
  assert.equal(first.contents[1].completed, false);
  assert.equal(first.contents[1].quizType, 'CHAPTER_QUIZ');
  assert.equal(first.contents[1].totalQuestions, 10);
  assert.deepEqual(first.contents[1].lessonContents, []);

  assert.equal(second.locked, true);
  assert.equal(second.opensAfterModuleId, 'module_1');
  assert.deepEqual(second.contents, []);
});

test('a malformed course structure surfaces as invalid_response', async () => {
  const { client } = fakeGraphQL(() => ({
    getCourseStructure: { course: { id: 'course_1' }, modules: [] },
  }));

  await assert.rejects(
    createCoursesApi(client).fetchCourseStructure('token-1', 'course_1', 'user_1'),
    (error: unknown) => {
      assert.ok(error instanceof ApiError);
      assert.equal(error.code, 'invalid_response');
      return true;
    },
  );
});
