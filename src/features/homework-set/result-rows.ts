/**
 * Pure result-row helpers, ported from the web client's `result-rows.ts`
 * (plus `answerText` from the exam feature used by the result screens).
 */

import { span } from './names';
import type { HomeworkSet, RoundQuestion, RoundResult } from './types';

export type RowState = 'right' | 'wrong' | 'none';

export const rowState = (question: Pick<RoundQuestion, 'correct' | 'studentAnswer'>): RowState =>
  question.correct ? 'right' : question.studentAnswer.trim() === '' ? 'none' : 'wrong';

export function openRows(
  remaining: readonly number[],
  full: RoundResult,
  retry?: RoundResult | null,
): RoundQuestion[] {
  return remaining.flatMap(
    (number) =>
      retry?.questions.find((question) => question.number === number) ??
      full.questions.find((question) => question.number === number) ??
      [],
  );
}

export function wrongByChunk(
  set: Pick<HomeworkSet, 'chunks'>,
  result: Pick<RoundResult, 'questions'>,
): { span: string; count: number }[] {
  return set.chunks.flatMap((chunk) => {
    const count = result.questions.filter(
      (question) => !question.correct && question.number >= chunk.from && question.number <= chunk.to,
    ).length;
    return count > 0 ? [{ span: span(chunk), count }] : [];
  });
}

/** Mirrors the web client's `answerText`: a choice index if it matches, else raw. */
export function answerText(answer: string, choices: readonly string[]): string {
  const index = choices.findIndex((choice) => choice.trim() === answer.trim());
  return index >= 0 ? String(index + 1) : answer;
}

export function answerLine(
  question: RoundQuestion,
  t: (key: string, options?: Record<string, unknown>) => string,
): string {
  const mine = answerText(question.studentAnswer, question.choices);
  const right =
    question.correctAnswer === null ? null : answerText(question.correctAnswer, question.choices);
  if (rowState(question) === 'none') {
    return right === null ? t('result.noneOnly') : t('result.none', { right });
  }
  return right === null ? t('result.answeredOnly', { mine }) : t('result.answered', { mine, right });
}
