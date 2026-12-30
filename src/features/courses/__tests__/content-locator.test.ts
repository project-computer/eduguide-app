import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  findContent,
  isAssessmentLike,
  isLessonLike,
} from '@/features/courses/content-locator';
import type { CourseStructure } from '@/features/courses/models';

const content = (id: string, overrides: Record<string, unknown> = {}) => ({
  id,
  title: `Content ${id}`,
  type: 'info',
  completed: false,
  locked: false,
  referenceId: null,
  durationSeconds: null,
  totalQuestions: null,
  quizType: null,
  lessonContents: [],
  ...overrides,
});

const structure: CourseStructure = {
  courseId: 'course_1',
  name: 'Mechanics 1',
  description: null,
  coverImageUrl: null,
  completionPercentage: 0,
  completed: false,
  lastVisitedContentId: null,
  modules: [
    {
      id: 'module_1',
      title: 'Forces',
      orderIndex: 0,
      locked: false,
      opensAfterModuleId: null,
      contents: [content('content_1'), content('content_2', { type: 'quiz' })],
    },
    {
      id: 'module_2',
      title: 'Energy',
      orderIndex: 1,
      locked: true,
      opensAfterModuleId: 'module_1',
      contents: [content('content_3', { locked: true })],
    },
  ],
};

test('findContent returns the module and content for an id', () => {
  const located = findContent(structure, 'content_3');
  assert.equal(located?.module.id, 'module_2');
  assert.equal(located?.content.id, 'content_3');
});

test('findContent returns undefined for an unknown id', () => {
  assert.equal(findContent(structure, 'missing'), undefined);
});

test('content type predicates classify lesson-like and assessment-like items', () => {
  assert.equal(isLessonLike('info'), true);
  assert.equal(isLessonLike('video'), true);
  assert.equal(isLessonLike('quiz'), false);
  assert.equal(isAssessmentLike('quiz'), true);
  assert.equal(isAssessmentLike('exam'), true);
  assert.equal(isAssessmentLike('subquiz'), true);
  assert.equal(isAssessmentLike('info'), false);
});
