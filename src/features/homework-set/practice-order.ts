/**
 * Pure practice ordering helpers, ported from the web client's
 * `practice-order.ts`. Query params are plain strings so the helpers work
 * without browser URL APIs.
 */

import type { PracticeQuestion, SetChunk, SetQuestion, Solution } from './types';

export type PracticeQuery = {
  q?: string;
  missed?: string;
  again?: string;
};

export type Phase =
  | { kind: 'answer'; picked: number | null }
  | { kind: 'right'; fresh: boolean }
  | { kind: 'wrong'; picked: number }
  | { kind: 'solution'; solution: Solution };

export const solved = (question: Pick<SetQuestion, 'status'>): boolean =>
  question.status === 'self' || question.status === 'helped';

export function nextInPractice(left: readonly number[], number: number): number | null {
  const others = left.filter((n) => n !== number);
  return others.find((n) => n > number) ?? others[0] ?? null;
}

export function leftAtStart(
  query: PracticeQuery,
  chunk: Pick<SetChunk, 'toPractise'>,
  questions: readonly SetQuestion[],
): number[] {
  if (query.missed === '1') return [...chunk.toPractise];
  const again = query.again
    ?.split('-')
    .map((part) => Number(part))
    .filter((n) => Number.isFinite(n));
  return questions
    .filter((question) =>
      again && again.length > 0 ? again.includes(question.number) : !solved(question),
    )
    .map((question) => question.number);
}

export const questionNow = <Q extends SetQuestion>(
  query: PracticeQuery,
  questions: readonly Q[],
  left: readonly number[],
): Q => {
  const asked = Number(query.q);
  return (
    questions.find((question) => question.number === asked) ??
    questions.find((question) => left.includes(question.number)) ??
    questions[0]
  );
};

export const phaseWhenOpened = (left: readonly number[], number: number): Phase =>
  left.includes(number) ? { kind: 'answer', picked: null } : { kind: 'right', fresh: false };

export function updateQuestion(
  questions: readonly PracticeQuestion[],
  number: number,
  changed: Partial<PracticeQuestion>,
): PracticeQuestion[] {
  return questions.map((question) =>
    question.number === number ? { ...question, ...changed } : question,
  );
}
