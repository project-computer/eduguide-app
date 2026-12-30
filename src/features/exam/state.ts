/**
 * Pure answering-state rules, ported from the web client's
 * `hooks/use-exam-state.ts` and `components/exam-content.tsx`.
 */

import type { ExamAnswerInput, ExamQuestion, StartExamResponse } from './types';

export type QuestionStatus = 'answered' | 'skipped' | 'unseen';

export type ResumableAnswers = Pick<
  StartExamResponse,
  'questions' | 'savedAnswers' | 'answersNotYetSaved'
>;

/** Answers restored from the server, with device-only answers winning on conflict. */
export const answersOf = (
  attempt: Pick<ResumableAnswers, 'savedAnswers' | 'answersNotYetSaved'>,
): Map<string, ExamAnswerInput> =>
  new Map(
    [...(attempt.savedAnswers ?? []), ...(attempt.answersNotYetSaved ?? [])].map((a) => [
      a.questionId,
      a,
    ]),
  );

/** Every question up to the last answered one counts as seen. */
export function questionsPassed(attempt: ResumableAnswers): ReadonlySet<number> {
  const answers = answersOf(attempt);
  let last = -1;
  for (let i = 0; i < attempt.questions.length; i += 1) {
    if (answers.has(attempt.questions[i].id)) last = i;
  }
  return new Set(Array.from({ length: last + 1 }, (_, i) => i));
}

export const withAnswer = (
  answers: ReadonlyMap<string, ExamAnswerInput>,
  questionId: string,
  studentAnswer: string,
): Map<string, ExamAnswerInput> => {
  const next = new Map(answers);
  const existing = next.get(questionId);
  next.set(questionId, {
    questionId,
    studentAnswer,
    timeSpentSeconds: existing?.timeSpentSeconds || 0,
  });
  return next;
};

export const withTimeSpent = (
  answers: ReadonlyMap<string, ExamAnswerInput>,
  questionId: string,
  seconds: number,
): Map<string, ExamAnswerInput> => {
  const existing = answers.get(questionId);
  if (!existing) return new Map(answers);
  const next = new Map(answers);
  next.set(questionId, { ...existing, timeSpentSeconds: seconds });
  return next;
};

/** Grid status per question: answered wins, then skipped if already passed, else unseen. */
export const questionStatuses = (
  questions: readonly ExamQuestion[],
  answers: ReadonlyMap<string, ExamAnswerInput>,
  passed: ReadonlySet<number>,
  currentIndex: number,
): QuestionStatus[] =>
  questions.map((q, i) =>
    answers.has(q.id) ? 'answered' : i !== currentIndex && passed.has(i) ? 'skipped' : 'unseen',
  );

/** 1-based numbers (or mapped numbers) of the questions still without an answer. */
export const unansweredNumbers = (
  questions: readonly ExamQuestion[],
  answers: ReadonlyMap<string, ExamAnswerInput>,
  numbers?: readonly number[],
): number[] =>
  questions.flatMap((q, i) => (answers.has(q.id) ? [] : [numbers?.[i] ?? i + 1]));

export const countAnswered = (
  questions: readonly ExamQuestion[],
  answers: ReadonlyMap<string, ExamAnswerInput>,
): number => questions.reduce((total, q) => total + (answers.has(q.id) ? 1 : 0), 0);

/** Statuses of the submit-confirm dialog, mirroring the web SubmitQuizDialog. */
export function describeSubmitProgress(
  totalQuestions: number,
  unanswered: readonly number[],
): { answered: number; complete: boolean; canSubmit: boolean; main: 'stay' | 'go' } {
  const answered = Math.max(0, totalQuestions - unanswered.length);
  const complete = totalQuestions > 0 && unanswered.length === 0;
  return {
    answered,
    complete,
    canSubmit: answered > 0,
    main: complete ? 'go' : 'stay',
  };
}
