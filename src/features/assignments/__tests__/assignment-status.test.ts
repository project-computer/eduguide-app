import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { Assignment, Submission } from '@/features/assignments/api';
import {
  assignmentStatus,
  submissionFor,
} from '@/features/assignments/assignment-status';

const now = Date.UTC(2026, 0, 15, 12, 0, 0);

const assignment = (overrides: Partial<Assignment> = {}): Assignment => ({
  id: 'assignment_1',
  courseId: 'course_1',
  courseTitle: 'Mechanics 1',
  title: 'Lab report',
  description: '',
  maxScore: 10,
  dueDate: new Date(now + 86_400_000).toISOString(),
  createdAt: '2026-01-01T00:00:00.000Z',
  ...overrides,
});

const submission = (overrides: Partial<Submission> = {}): Submission => ({
  id: 'submission_1',
  assignmentId: 'assignment_1',
  status: 'SUBMITTED',
  grade: null,
  feedback: null,
  submittedAt: '2026-01-10T00:00:00.000Z',
  ...overrides,
});

test('open when there is no submission and the due date is in the future', () => {
  assert.deepEqual(assignmentStatus(assignment(), undefined, now), { kind: 'open' });
});

test('open when there is no due date', () => {
  assert.deepEqual(assignmentStatus(assignment({ dueDate: null }), undefined, now), {
    kind: 'open',
  });
});

test('overdue when there is no submission and the due date has passed', () => {
  const past = assignment({ dueDate: new Date(now - 1000).toISOString() });
  assert.deepEqual(assignmentStatus(past, undefined, now), { kind: 'overdue' });
});

test('submitted when a submission exists without a grade, even after the due date', () => {
  const past = assignment({ dueDate: new Date(now - 1000).toISOString() });
  assert.deepEqual(assignmentStatus(past, submission(), now), { kind: 'submitted' });
});

test('graded when a submission carries a grade, including a zero grade', () => {
  assert.deepEqual(assignmentStatus(assignment(), submission({ grade: 8 }), now), {
    kind: 'graded',
  });
  assert.deepEqual(assignmentStatus(assignment(), submission({ grade: 0 }), now), {
    kind: 'graded',
  });
});

test('submissionFor matches by assignment id and ignores other assignments', () => {
  const other = submission({ id: 'submission_other', assignmentId: 'assignment_other' });
  const mine = submission();
  assert.equal(submissionFor([other, mine], 'assignment_1'), mine);
  assert.equal(submissionFor([other], 'assignment_1'), undefined);
});
