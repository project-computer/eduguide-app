/**
 * Pure state machine for one practice attempt.
 *
 * It owns the transitions the UI must not invent: an answer only becomes
 * `saved` when the LMS acknowledged the exact value on screen, a failed save
 * can never become `saved`, and completion carries only the result the LMS
 * returned.
 */

import type { PracticeAnswerValue, PracticeResult } from './api/types';

export type AttemptStatus = 'not-started' | 'in-progress' | 'submitting' | 'completed';

export type AnswerStatus = 'pending' | 'saved' | 'failed';

export type AttemptAnswer = {
  questionId: string;
  value: PracticeAnswerValue;
  status: AnswerStatus;
  savedAt: string | null;
  error: string | null;
};

export type AttemptState = {
  status: AttemptStatus;
  attemptId: string | null;
  answers: Record<string, AttemptAnswer>;
  result: PracticeResult | null;
  error: string | null;
};

export type AttemptEvent =
  | {
      type: 'restore';
      attemptId: string;
      status: 'in-progress' | 'completed';
      answers: AttemptAnswer[];
      result: PracticeResult | null;
    }
  | { type: 'answer-changed'; questionId: string; value: PracticeAnswerValue }
  | { type: 'answer-retry'; questionId: string }
  | { type: 'answer-saved'; questionId: string; value: PracticeAnswerValue; savedAt: string }
  | { type: 'answer-save-failed'; questionId: string; value: PracticeAnswerValue; message: string }
  | { type: 'submit-requested' }
  | { type: 'submit-succeeded'; result: PracticeResult }
  | { type: 'submit-failed'; message: string };

export const createAttemptState = (): AttemptState => ({
  status: 'not-started',
  attemptId: null,
  answers: {},
  result: null,
  error: null,
});

export const valuesEqual = (a: PracticeAnswerValue, b: PracticeAnswerValue): boolean => {
  if (a.kind === 'choice') return b.kind === 'choice' && a.choiceId === b.choiceId;
  return b.kind === 'text' && a.text === b.text;
};

/** Submitting is only honest when every answer reached the LMS. */
export const canSubmit = (state: AttemptState): boolean =>
  state.status === 'in-progress' &&
  Object.values(state.answers).every((answer) => answer.status === 'saved');

export type AttemptCounts = {
  answered: number;
  saved: number;
  pending: number;
  failed: number;
};

export const countsFor = (state: AttemptState): AttemptCounts => {
  const answers = Object.values(state.answers);
  return {
    answered: answers.length,
    saved: answers.filter((answer) => answer.status === 'saved').length,
    pending: answers.filter((answer) => answer.status === 'pending').length,
    failed: answers.filter((answer) => answer.status === 'failed').length,
  };
};

const updateAnswer = (
  state: AttemptState,
  questionId: string,
  update: (answer: AttemptAnswer) => AttemptAnswer | null,
): AttemptState => {
  const answer = state.answers[questionId];
  if (answer === undefined) return state;
  const next = update(answer);
  if (next === null) return state;
  return { ...state, answers: { ...state.answers, [questionId]: next } };
};

export const attemptReducer = (state: AttemptState, event: AttemptEvent): AttemptState => {
  switch (event.type) {
    case 'restore': {
      const answers: Record<string, AttemptAnswer> = {};
      for (const answer of event.answers) {
        answers[answer.questionId] = answer;
      }
      return {
        status: event.status === 'completed' ? 'completed' : 'in-progress',
        attemptId: event.attemptId,
        answers,
        result: event.result,
        error: null,
      };
    }
    case 'answer-changed': {
      if (state.status !== 'in-progress') return state;
      return {
        ...state,
        answers: {
          ...state.answers,
          [event.questionId]: {
            questionId: event.questionId,
            value: event.value,
            status: 'pending',
            savedAt: null,
            error: null,
          },
        },
      };
    }
    case 'answer-retry': {
      if (state.status !== 'in-progress') return state;
      return updateAnswer(state, event.questionId, (answer) =>
        answer.status === 'failed' ? { ...answer, status: 'pending', error: null } : null,
      );
    }
    case 'answer-saved': {
      return updateAnswer(state, event.questionId, (answer) =>
        answer.status === 'pending' && valuesEqual(answer.value, event.value)
          ? { ...answer, status: 'saved', savedAt: event.savedAt, error: null }
          : null,
      );
    }
    case 'answer-save-failed': {
      return updateAnswer(state, event.questionId, (answer) =>
        answer.status === 'pending' && valuesEqual(answer.value, event.value)
          ? { ...answer, status: 'failed', savedAt: null, error: event.message }
          : null,
      );
    }
    case 'submit-requested':
      return canSubmit(state) ? { ...state, status: 'submitting', error: null } : state;
    case 'submit-succeeded':
      return state.status === 'submitting'
        ? { ...state, status: 'completed', result: event.result, error: null }
        : state;
    case 'submit-failed':
      return state.status === 'submitting'
        ? { ...state, status: 'in-progress', error: event.message }
        : state;
  }
};
