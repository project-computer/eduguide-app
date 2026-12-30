import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  answersOf,
  countAnswered,
  describeSubmitProgress,
  questionStatuses,
  questionsPassed,
  unansweredNumbers,
  withAnswer,
  withTimeSpent,
} from '@/features/exam/state';
import type { ExamAnswerInput, ExamQuestion } from '@/features/exam/types';

const question = (id: string): ExamQuestion => ({
  id,
  questionType: 'MULTIPLE_CHOICE',
  content: `content ${id}`,
  choices: ['1', '2', '3', '4'],
});
const questions = ['q1', 'q2', 'q3', 'q4', 'q5'].map(question);
const answer = (questionId: string, studentAnswer: string, timeSpentSeconds = 0): ExamAnswerInput => ({
  questionId,
  studentAnswer,
  timeSpentSeconds,
});

test('answersOf merges saved answers with device-only answers winning on conflict', () => {
  const restored = answersOf({
    savedAnswers: [answer('q1', '1'), answer('q2', '2')],
    answersNotYetSaved: [answer('q2', '3'), answer('q3', '4')],
  });
  assert.deepEqual([...restored.keys()], ['q1', 'q2', 'q3']);
  assert.equal(restored.get('q2')?.studentAnswer, '3');
  assert.equal(restored.get('q3')?.studentAnswer, '4');
  assert.equal(answersOf({}).size, 0);
});

test('questionsPassed marks every question up to the last answered one', () => {
  const passed = questionsPassed({
    questions,
    savedAnswers: [answer('q1', '1'), answer('q3', '2')],
  });
  assert.deepEqual([...passed].sort(), [0, 1, 2]);
  assert.equal(questionsPassed({ questions, savedAnswers: [] }).size, 0);
});

test('restoring from saved + unsaved answers counts device-only answers as seen', () => {
  const passed = questionsPassed({
    questions,
    savedAnswers: [answer('q1', '1')],
    answersNotYetSaved: [answer('q4', '2')],
  });
  assert.deepEqual([...passed].sort(), [0, 1, 2, 3]);
});

test('questionStatuses: answered wins, skipped only for passed non-current, others unseen', () => {
  const answers = answersOf({
    savedAnswers: [answer('q1', '1'), answer('q4', '2')],
    answersNotYetSaved: [answer('q3', '3')],
  });
  // Passed = up to q4 => indices 0..3. Current is q4 (index 3).
  const passed = questionsPassed({ questions, savedAnswers: [answer('q4', '2')] });
  const statuses = questionStatuses(questions, answers, passed, 3);
  assert.deepEqual(statuses, ['answered', 'skipped', 'answered', 'answered', 'unseen']);
  // The current question is never shown as skipped.
  const passedToCurrent = new Set([0, 1, 2]);
  const atCurrent = questionStatuses(questions, new Map(), passedToCurrent, 1);
  assert.deepEqual(atCurrent, ['skipped', 'unseen', 'skipped', 'unseen', 'unseen']);
});

test('unansweredNumbers lists 1-based numbers, or mapped numbers when provided', () => {
  const answers = answersOf({ savedAnswers: [answer('q2', '1'), answer('q5', '2')] });
  assert.deepEqual(unansweredNumbers(questions, answers), [1, 3, 4]);
  assert.deepEqual(
    unansweredNumbers(questions, answers, [11, 12, 13, 14, 15]),
    [11, 13, 14],
  );
  assert.equal(countAnswered(questions, answers), 2);
});

test('withAnswer keeps the time already spent on the question and does not mutate', () => {
  const before = new Map([['q1', answer('q1', '1', 12)]]);
  const next = withAnswer(before, 'q1', '2');
  assert.equal(before.get('q1')?.studentAnswer, '1');
  assert.deepEqual(next.get('q1'), { questionId: 'q1', studentAnswer: '2', timeSpentSeconds: 12 });
  assert.deepEqual(withAnswer(before, 'q2', '4').get('q2'), {
    questionId: 'q2',
    studentAnswer: '4',
    timeSpentSeconds: 0,
  });
  const timed = withTimeSpent(next, 'q1', 30);
  assert.equal(timed.get('q1')?.timeSpentSeconds, 30);
  assert.equal(timed.get('q1')?.studentAnswer, '2');
  // Unknown questions are left alone rather than inventing an answer.
  assert.equal(withTimeSpent(next, 'q9', 30).has('q9'), false);
});

test('describeSubmitProgress mirrors the submit dialog rules', () => {
  assert.deepEqual(describeSubmitProgress(5, []), {
    answered: 5,
    complete: true,
    canSubmit: true,
    main: 'go',
  });
  assert.deepEqual(describeSubmitProgress(5, [2, 4]), {
    answered: 3,
    complete: false,
    canSubmit: true,
    main: 'stay',
  });
  assert.deepEqual(describeSubmitProgress(5, [1, 2, 3, 4, 5]), {
    answered: 0,
    complete: false,
    canSubmit: false,
    main: 'stay',
  });
  assert.equal(describeSubmitProgress(0, []).complete, false);
});
