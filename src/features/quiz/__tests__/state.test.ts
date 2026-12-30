import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { QuizQuestion } from '../types';
import {
  afterAnswer,
  atNextQuestion,
  correctAnswerOf,
  createInitialState,
  nextIndex,
  stateAfter,
} from '../state';

const question = (id: string, correctAnswer: string | string[] = 'true'): QuizQuestion => ({
  id,
  questionType: 'TRUE_FALSE',
  content: id,
  imageUrl: null,
  choices: [],
  explanation: '',
  correctAnswer,
});

test('correctAnswerOf accepts strings and arrays', () => {
  assert.equal(correctAnswerOf(question('a', 'false')), 'false');
  assert.equal(correctAnswerOf(question('a', ['true', 'false'])), 'true');
  assert.equal(correctAnswerOf(question('a', [])), '');
});

test('afterAnswer marks the current question mastered only when correct', () => {
  const start = createInitialState();
  const wrong = afterAnswer(start, 'false', 'true');
  assert.equal(wrong.isChecking, true);
  assert.equal(wrong.isCorrect, false);
  assert.equal(wrong.score, 0);
  assert.equal(wrong.totalAttempts, 1);
  assert.equal(wrong.masteredQuestions.size, 0);
  assert.equal(wrong.answeredQuestions.has(0), true);

  const right = afterAnswer(start, 'TRUE', 'true');
  assert.equal(right.isCorrect, true);
  assert.equal(right.score, 1);
  assert.equal(right.totalAttempts, 1);
  assert.equal(right.masteredQuestions.has(0), true);
});

test('atNextQuestion skips mastered questions and wraps around', () => {
  const state = { ...createInitialState(), currentQuestionIndex: 2, masteredQuestions: new Set([0, 2]) };
  const next = atNextQuestion(state, 4);
  assert.equal(next.currentQuestionIndex, 3);
  assert.equal(next.selectedAnswer, null);
  assert.equal(next.isChecking, false);

  const wraps = atNextQuestion(
    { ...createInitialState(), currentQuestionIndex: 2, masteredQuestions: new Set([0, 2, 3]) },
    4,
  );
  assert.equal(wraps.currentQuestionIndex, 1);

  const allButOne = atNextQuestion(
    { ...createInitialState(), currentQuestionIndex: 0, masteredQuestions: new Set([0, 1, 2]) },
    4,
  );
  assert.equal(allButOne.currentQuestionIndex, 3);
});

test('stateAfter replays answers and resumes at the next unanswered question', () => {
  const questions = [question('a'), question('b'), question('c')];
  const state = stateAfter(questions, [
    { questionId: 'a', studentAnswer: 'true' },
    { questionId: 'b', studentAnswer: 'false' },
    { questionId: 'unknown', studentAnswer: 'true' },
  ]);

  assert.equal(state.currentQuestionIndex, 2);
  assert.equal(state.score, 1);
  assert.equal(state.totalAttempts, 2);
  assert.deepEqual([...state.masteredQuestions], [0]);
  assert.equal(state.isChecking, false);
});

test('stateAfter on a finished round lands on the last question with everything mastered', () => {
  const questions = [question('a'), question('b')];
  const state = stateAfter(questions, [
    { questionId: 'a', studentAnswer: 'true' },
    { questionId: 'b', studentAnswer: 'true' },
  ]);
  assert.equal(state.masteredQuestions.size, 2);
  assert.equal(state.currentQuestionIndex, 1);
});

test('nextIndex scans forward to the next unmastered question', () => {
  assert.equal(nextIndex(0, new Set([1]), 3), 2);
  assert.equal(nextIndex(2, new Set(), 3), 0);
  assert.equal(nextIndex(1, new Set([0, 1, 2]), 3), 1);
});
