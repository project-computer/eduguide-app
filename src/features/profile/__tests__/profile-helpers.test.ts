import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { StudentEnrollment } from '@/features/profile/api';
import {
  activeEnrollments,
  initialsOf,
  profileStats,
} from '@/features/profile/profile-stats';
import { validateProfileForm } from '@/features/profile/profile-validation';

const enrollment = (
  overrides: Partial<StudentEnrollment> & { id: string },
): StudentEnrollment => ({
  courseId: `course_${overrides.id}`,
  courseName: 'Course',
  courseDescription: null,
  coverImageUrl: null,
  completionPercentage: 0,
  status: 'NOT_STARTED',
  timeSpentSeconds: 0,
  lastAccessedAt: null,
  ...overrides,
});

test('validateProfileForm enforces name length and email shape', () => {
  assert.equal(validateProfileForm({ name: '', email: 'a@b.co' }), 'nameRequired');
  assert.equal(validateProfileForm({ name: 'A', email: 'a@b.co' }), 'nameTooShort');
  assert.equal(
    validateProfileForm({ name: 'a'.repeat(51), email: 'a@b.co' }),
    'nameTooLong',
  );
  assert.equal(
    validateProfileForm({ name: 'Sam', email: 'not-an-email' }),
    'emailInvalid',
  );
  assert.equal(validateProfileForm({ name: ' Sam ', email: ' sam@example.test ' }), null);
});

test('profileStats counts statuses and averages completion', () => {
  const stats = profileStats([
    enrollment({ id: '1', status: 'IN_PROGRESS', completionPercentage: 40 }),
    enrollment({ id: '2', status: 'IN_PROGRESS', completionPercentage: 60 }),
    enrollment({ id: '3', status: 'COMPLETED', completionPercentage: 100 }),
    enrollment({ id: '4', status: 'NOT_STARTED', completionPercentage: 0 }),
  ]);

  assert.deepEqual(stats, {
    totalCourses: 4,
    inProgress: 2,
    completed: 1,
    overallProgress: 50,
  });
  assert.deepEqual(profileStats([]), {
    totalCourses: 0,
    inProgress: 0,
    completed: 0,
    overallProgress: 0,
  });
});

test('activeEnrollments keeps in-progress and started courses ordered by chapter number', () => {
  const active = activeEnrollments([
    enrollment({ id: 'a', courseName: 'บทที่ 10 Waves', status: 'IN_PROGRESS' }),
    enrollment({ id: 'b', courseName: 'บทที่ 2 Mechanics', status: 'IN_PROGRESS' }),
    enrollment({ id: 'c', courseName: 'บทที่ 1 Intro', status: 'NOT_STARTED', completionPercentage: 10 }),
    enrollment({ id: 'd', courseName: 'บทที่ 3 Unstarted', status: 'NOT_STARTED' }),
    enrollment({ id: 'e', courseName: 'บทที่ 4 Done', status: 'COMPLETED', completionPercentage: 100 }),
  ]);

  assert.deepEqual(
    active.map((item) => item.id),
    ['c', 'b', 'a'],
  );
});

test('initialsOf builds up to two uppercase initials', () => {
  assert.equal(initialsOf('Sam Student'), 'SS');
  assert.equal(initialsOf('somchai'), 'S');
  assert.equal(initialsOf('  ada  lovelace  '), 'AL');
  assert.equal(initialsOf('   '), '?');
});
