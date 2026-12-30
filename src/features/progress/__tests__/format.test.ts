import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  clampPercent,
  contentCompletion,
  formatStudyTime,
  formatThaiDate,
  recentAttempts,
  topicAccuracy,
  topicStrength,
} from '@/features/progress/format';
import type { ExamAttemptItem, TopicBreakdownItem } from '@/features/progress/types';

test('formatStudyTime renders Thai hours and minutes', () => {
  assert.equal(formatStudyTime(0), 'น้อยกว่า 1 นาที');
  assert.equal(formatStudyTime(59), 'น้อยกว่า 1 นาที');
  assert.equal(formatStudyTime(60), '1 นาที');
  assert.equal(formatStudyTime(3540), '59 นาที');
  assert.equal(formatStudyTime(3600), '1 ชั่วโมง');
  assert.equal(formatStudyTime(5400), '1 ชั่วโมง 30 นาที');
  assert.equal(formatStudyTime(86399), '23 ชั่วโมง 59 นาที');
});

test('formatStudyTime guards against negative and non-finite input', () => {
  assert.equal(formatStudyTime(-10), 'น้อยกว่า 1 นาที');
  assert.equal(formatStudyTime(Number.NaN), 'น้อยกว่า 1 นาที');
  assert.equal(formatStudyTime(Number.POSITIVE_INFINITY), 'น้อยกว่า 1 นาที');
});

test('clampPercent rounds and clamps to 0-100', () => {
  assert.equal(clampPercent(62.4), 62);
  assert.equal(clampPercent(62.5), 63);
  assert.equal(clampPercent(-5), 0);
  assert.equal(clampPercent(140), 100);
  assert.equal(clampPercent(Number.NaN), 0);
});

test('formatThaiDate formats valid ISO dates in the Thai Buddhist calendar', () => {
  const formatted = formatThaiDate('2026-01-15T12:00:00.000Z');
  assert.ok(formatted !== null);
  assert.match(formatted, /มกราคม/);
  assert.match(formatted, /2569/);
  assert.equal(formatThaiDate(null), null);
  assert.equal(formatThaiDate('not-a-date'), 'not-a-date');
});

const topic = (overrides: Partial<TopicBreakdownItem>): TopicBreakdownItem => ({
  moduleId: 'module_1',
  moduleTitle: 'Forces',
  total: 10,
  correct: 8,
  understood: 0,
  assessed: 0,
  ...overrides,
});

test('topicAccuracy returns null when nothing was attempted and a percentage otherwise', () => {
  assert.equal(topicAccuracy(topic({ total: 0, correct: 0 })), null);
  assert.equal(topicAccuracy(topic({ total: 4, correct: 3 })), 75);
  assert.equal(topicAccuracy(topic({ total: 3, correct: 3 })), 100);
});

test('topicStrength classifies strong, weak, neutral and unattempted topics', () => {
  assert.equal(topicStrength(topic({ total: 10, correct: 8 })), 'strong');
  assert.equal(topicStrength(topic({ total: 10, correct: 7 })), 'neutral');
  assert.equal(topicStrength(topic({ total: 10, correct: 4 })), 'weak');
  assert.equal(topicStrength(topic({ total: 0, correct: 0 })), 'none');
});

const attempt = (overrides: Partial<ExamAttemptItem>): ExamAttemptItem => ({
  attemptId: 'attempt_1',
  quizId: 'quiz_1',
  quizTitle: 'Exam',
  attemptNumber: 1,
  score: 0,
  scorePercentage: 0,
  totalQuestions: 0,
  correctAnswers: 0,
  incorrectAnswers: 0,
  performanceLevel: '',
  timeSpentSeconds: 0,
  isBestAttempt: false,
  status: 'SUBMITTED',
  startedAt: null,
  completedAt: null,
  ...overrides,
});

test('recentAttempts sorts newest first and respects the limit', () => {
  const attempts = [
    attempt({ attemptId: 'old', attemptNumber: 1, completedAt: '2026-01-01T08:00:00.000Z' }),
    attempt({ attemptId: 'newest', attemptNumber: 3, completedAt: '2026-01-05T08:00:00.000Z' }),
    attempt({ attemptId: 'middle', attemptNumber: 2, completedAt: '2026-01-03T08:00:00.000Z' }),
    attempt({ attemptId: 'started-only', attemptNumber: 4, startedAt: '2026-01-04T08:00:00.000Z' }),
    attempt({ attemptId: 'undated', attemptNumber: 5 }),
  ];

  const recent = recentAttempts(attempts, 3);

  assert.deepEqual(
    recent.map((item) => item.attemptId),
    ['newest', 'started-only', 'middle'],
  );
  // Does not mutate the input.
  assert.equal(attempts[0].attemptId, 'old');
});

test('contentCompletion counts completed items', () => {
  assert.deepEqual(
    contentCompletion([{ completed: true }, { completed: false }, { completed: true }]),
    { done: 2, total: 3 },
  );
  assert.deepEqual(contentCompletion([]), { done: 0, total: 0 });
});
