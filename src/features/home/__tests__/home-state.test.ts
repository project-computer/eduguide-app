import assert from 'node:assert/strict';
import { test } from 'node:test';

import { clockText, homeState, isChapterDone, secondsUntil } from '@/features/home/home-state';
import type { ChapterProgress } from '@/features/home/models';

const chapter = (overrides: Partial<ChapterProgress>): ChapterProgress => ({
  courseId: 'course_1',
  courseName: 'Course 1',
  totalContents: 4,
  completedContents: 0,
  percent: 0,
  lastActivityAt: null,
  ...overrides,
});

test('homeState returns empty when no chapter has content', () => {
  assert.deepEqual(homeState([]), { kind: 'empty' });
  assert.deepEqual(
    homeState([chapter({ totalContents: 0, completedContents: 0 })]),
    { kind: 'empty' },
  );
});

test('homeState starts the first chapter when nobody has any activity', () => {
  const first = chapter({ courseId: 'course_1' });
  const second = chapter({ courseId: 'course_2' });
  const state = homeState([first, second]);

  assert.equal(state.kind, 'chapter');
  if (state.kind !== 'chapter') return;
  assert.equal(state.chapter.courseId, 'course_1');
  assert.equal(state.fresh, true);
});

test('homeState continues the most recently active unfinished chapter', () => {
  const older = chapter({
    courseId: 'course_old',
    completedContents: 1,
    lastActivityAt: '2026-01-01T10:00:00.000Z',
  });
  const recent = chapter({
    courseId: 'course_recent',
    completedContents: 2,
    lastActivityAt: '2026-01-02T10:00:00.000Z',
  });
  const state = homeState([older, recent]);

  assert.equal(state.kind, 'chapter');
  if (state.kind !== 'chapter') return;
  assert.equal(state.chapter.courseId, 'course_recent');
  assert.equal(state.fresh, false);
});

test('homeState suggests unfinished chapters after the latest one is done', () => {
  const finished = chapter({
    courseId: 'course_done',
    completedContents: 4,
    percent: 100,
    lastActivityAt: '2026-01-03T10:00:00.000Z',
  });
  const next = chapter({
    courseId: 'course_next',
    completedContents: 0,
    lastActivityAt: null,
  });
  const halfWay = chapter({
    courseId: 'course_half',
    completedContents: 2,
    percent: 50,
    lastActivityAt: '2026-01-02T10:00:00.000Z',
  });
  const otherHalf = chapter({
    courseId: 'course_half_old',
    completedContents: 1,
    percent: 25,
    lastActivityAt: '2026-01-01T10:00:00.000Z',
  });

  const state = homeState([otherHalf, halfWay, next, finished]);

  assert.equal(state.kind, 'done');
  if (state.kind !== 'done') return;
  assert.equal(state.chapter.courseId, 'course_done');
  // Order in the list wins: after the last chapter, wrap around to the first
  // unfinished course, then the remaining started courses by recent activity.
  assert.deepEqual(
    state.suggestions.map((item) => item.courseId),
    ['course_half_old', 'course_half'],
  );
});

test('isChapterDone requires content and all contents completed', () => {
  assert.equal(isChapterDone(chapter({ totalContents: 0, completedContents: 0 })), false);
  assert.equal(isChapterDone(chapter({ totalContents: 4, completedContents: 3 })), false);
  assert.equal(isChapterDone(chapter({ totalContents: 4, completedContents: 4 })), true);
});

test('clockText formats minutes and hours and clamps negatives', () => {
  assert.equal(clockText(0), '0:00');
  assert.equal(clockText(65), '1:05');
  assert.equal(clockText(3661), '1:01:01');
  assert.equal(clockText(-30), '0:00');
  assert.equal(clockText(59.9), '0:59');
});

test('secondsUntil corrects for server clock skew and never goes negative', () => {
  const now = Date.UTC(2026, 0, 1, 12, 0, 0);
  const due = new Date(now + 90_000).toISOString();

  // Server clock is 10 seconds ahead of the device clock.
  assert.equal(secondsUntil(due, 10_000, now), 80);
  assert.equal(secondsUntil(due, 0, now), 90);
  assert.equal(secondsUntil('not-a-date', 0, now), 0);
  assert.equal(secondsUntil(new Date(now - 5_000).toISOString(), 0, now), 0);
});
