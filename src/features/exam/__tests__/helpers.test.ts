import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  answerText,
  choiceButtonLabel,
  formatThaiDate,
  splitDuration,
} from '@/features/exam/format';
import {
  clearPendingAttempts,
  peekPendingAttempt,
  setPendingAttempt,
  takePendingAttempt,
} from '@/features/exam/handoff';
import {
  buildMixedRequest,
  clampCourseCount,
  DEFAULT_PER_COURSE_COUNT,
  emptyMixedBuilder,
  MAX_TOTAL_QUESTIONS,
  mixedTotals,
  selectableCourses,
  setCourseCount,
  setPreferStarred,
  toggleCourse,
} from '@/features/exam/mixed-builder';
import { applyStarToggle, toStarredSet } from '@/features/exam/starred-ids';
import type { StartExamResponse } from '@/features/exam/types';

const attempt = (quizId: string): StartExamResponse => ({
  attemptId: `att-${quizId}`,
  quizId,
  title: 't',
  timeLimit: null,
  requiresFile: false,
  startedAt: '2026-03-01T10:00:00.000Z',
  dueAt: '',
  questions: [],
});

test('handoff stores one attempt per quiz, peeks without consuming and takes once', () => {
  clearPendingAttempts();
  const data = attempt('quiz-1');
  setPendingAttempt(data);
  assert.equal(peekPendingAttempt('quiz-1')?.attemptId, 'att-quiz-1');
  assert.equal(peekPendingAttempt('quiz-1')?.attemptId, 'att-quiz-1');
  assert.equal(takePendingAttempt('quiz-1')?.attemptId, 'att-quiz-1');
  assert.equal(takePendingAttempt('quiz-1'), null);
  assert.equal(peekPendingAttempt('quiz-1'), null);
  // A newer start for the same quiz replaces the older handoff.
  setPendingAttempt(attempt('quiz-2'));
  setPendingAttempt({ ...attempt('quiz-2'), attemptId: 'att-new' });
  assert.equal(takePendingAttempt('quiz-2')?.attemptId, 'att-new');
  clearPendingAttempts();
});

test('toStarredSet and applyStarToggle keep the local starred set in sync', () => {
  const initial = toStarredSet(['q1', 'q2']);
  assert.equal(initial.has('q1'), true);
  assert.equal(initial.has('q3'), false);
  const added = applyStarToggle(initial, { questionId: 'q3', isStarred: true });
  assert.equal(added.has('q3'), true);
  assert.equal(initial.has('q3'), false);
  const removed = applyStarToggle(added, { questionId: 'q1', isStarred: false });
  assert.equal(removed.has('q1'), false);
  assert.deepEqual([...removed].sort(), ['q2', 'q3']);
});

test('clampCourseCount keeps counts within 1..totalQuestions', () => {
  assert.equal(clampCourseCount(10, 0), 1);
  assert.equal(clampCourseCount(10, 5), 5);
  assert.equal(clampCourseCount(10, 99), 10);
  assert.equal(clampCourseCount(0, 5), 0);
  assert.equal(clampCourseCount(3, 2.7), 2);
});

test('mixed builder toggles courses, clamps counts and sums totals', () => {
  let state = emptyMixedBuilder;
  // Default count is 5, clamped to the course's question total.
  state = toggleCourse(state, 'c1', 10);
  assert.equal(state.counts.c1, DEFAULT_PER_COURSE_COUNT);
  state = toggleCourse(state, 'c2', 3);
  assert.equal(state.counts.c2, 3);
  // Courses without questions cannot be selected.
  assert.equal(toggleCourse(state, 'c3', 0), state);

  state = setCourseCount(state, 'c1', 99, 10);
  assert.equal(state.counts.c1, 10);
  state = setCourseCount(state, 'c1', -5, 10);
  assert.equal(state.counts.c1, 1);
  // Changing an unselected course is a no-op.
  assert.equal(setCourseCount(state, 'c9', 2, 10), state);

  assert.deepEqual(mixedTotals(state, []), {
    totalRandom: 4,
    totalStarred: 0,
    totalQuestions: 4,
    canStart: true,
  });
  assert.deepEqual(buildMixedRequest(state, ['q1', 'q2']), {
    courses: [
      { courseId: 'c1', count: 1 },
      { courseId: 'c2', count: 3 },
    ],
    preferStarred: false,
    starredQuestionIds: [],
  });

  const starred = setPreferStarred(state, true);
  // Starred questions only join the exam when the switch is on.
  assert.deepEqual(mixedTotals(starred, ['q1', 'q2']), {
    totalRandom: 4,
    totalStarred: 2,
    totalQuestions: 6,
    canStart: true,
  });
  assert.deepEqual(buildMixedRequest(starred, ['q1', 'q2']), {
    courses: [
      { courseId: 'c1', count: 1 },
      { courseId: 'c2', count: 3 },
    ],
    preferStarred: true,
    starredQuestionIds: ['q1', 'q2'],
  });

  // Deselecting removes the course from the request.
  state = toggleCourse(state, 'c1', 10);
  assert.deepEqual(Object.keys(state.counts), ['c2']);
});

test('mixed builder only allows starting with 1..MAX_TOTAL_QUESTIONS questions', () => {
  assert.equal(mixedTotals(emptyMixedBuilder, []).canStart, false);
  assert.equal(mixedTotals(setPreferStarred(emptyMixedBuilder, true), ['q1']).canStart, true);
  const many = Array.from({ length: MAX_TOTAL_QUESTIONS + 1 }, (_, i) => `q${i}`);
  assert.equal(mixedTotals(setPreferStarred(emptyMixedBuilder, true), many).canStart, false);
  const exact = many.slice(0, MAX_TOTAL_QUESTIONS);
  assert.equal(mixedTotals(setPreferStarred(emptyMixedBuilder, true), exact).canStart, true);
});

test('selectableCourses drops courses without questions', () => {
  const courses = [
    { courseId: 'c1', courseName: 'A', totalChapters: 1, totalQuestions: 5 },
    { courseId: 'c2', courseName: 'B', totalChapters: 1, totalQuestions: 0 },
  ];
  assert.deepEqual(
    selectableCourses(courses).map((c) => c.courseId),
    ['c1'],
  );
});

test('answerText maps an answer to its choice number when it matches a choice', () => {
  assert.equal(answerText('2', ['1', '2', '3']), '2');
  assert.equal(answerText('ข', ['ก', 'ข', 'ค']), '2');
  assert.equal(answerText('other', ['ก', 'ข']), 'other');
});

test('choiceButtonLabel shows short choices with text and long/placeholder choices as numbers', () => {
  assert.equal(choiceButtonLabel('ถูก', 0, ['ถูก', 'ผิด']), '1) ถูก');
  assert.equal(choiceButtonLabel('ผิด', 1, ['ถูก', 'ผิด']), '2) ผิด');
  assert.equal(choiceButtonLabel('1', 0, ['1', '2', '3', '4']), '1');
  assert.equal(
    choiceButtonLabel('ตัวเลือกที่ 2', 1, ['ตัวเลือกที่ 1', 'ตัวเลือกที่ 2']),
    '2',
  );
  const long = 'เพราะแรงโน้มถ่วงกระทำต่อวัตถุ';
  const other = 'อีกคำตอบที่ยาวมากเช่นกัน';
  assert.equal(choiceButtonLabel(long, 0, [long, other]), '1');
  assert.equal(choiceButtonLabel(other, 1, [long, other]), '2');
  assert.equal(choiceButtonLabel('ข', 1, ['ก', 'ข', 'ค', 'ง']), '2) ข');
});

test('splitDuration and formatThaiDate produce readable Thai values', () => {
  assert.deepEqual(splitDuration(3661), { hours: 1, minutes: 1, seconds: 1 });
  assert.deepEqual(splitDuration(-4), { hours: 0, minutes: 0, seconds: 0 });
  assert.deepEqual(splitDuration(59), { hours: 0, minutes: 0, seconds: 59 });
  assert.equal(formatThaiDate(null), '-');
  assert.equal(formatThaiDate('not-a-date'), '-');
  const formatted = formatThaiDate('2026-12-28T10:00:00.000Z');
  assert.ok(formatted.length > 0 && formatted !== '-');
});
