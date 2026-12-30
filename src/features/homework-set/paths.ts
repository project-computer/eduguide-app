/**
 * Pure navigation targets for homework sets, adapted from the web client's
 * `paths.ts` to the app's expo-router routes:
 *   /homework-set/[setId]
 *   /homework-set/[setId]/practice/[chunk]
 *   /homework-set/[setId]/review/[chunk]
 *   /homework-set/[setId]/result/[attemptId]
 */

import type { HomeworkSet, RoundKind, SetAttempt } from './types';

export const setPath = (setId: string): string =>
  `/homework-set/${encodeURIComponent(setId)}`;

export function practicePath(
  setId: string,
  chunk: number,
  options: { question?: number | null; missed?: boolean; again?: number[] } = {},
): string {
  const query: string[] = [];
  if (options.question != null) query.push(`q=${options.question}`);
  if (options.missed) query.push('missed=1');
  else if (options.again && options.again.length > 0) query.push(`again=${options.again.join('-')}`);
  const suffix = query.length > 0 ? `?${query.join('&')}` : '';
  return `/homework-set/${encodeURIComponent(setId)}/practice/${chunk}${suffix}`;
}

export const reviewPath = (setId: string, chunk: number): string =>
  `/homework-set/${encodeURIComponent(setId)}/review/${chunk}`;

export function resultPath(setId: string, attemptId: string, question?: number): string {
  const suffix = question === undefined ? '' : `?q=${question}`;
  return `/homework-set/${encodeURIComponent(setId)}/result/${encodeURIComponent(attemptId)}${suffix}`;
}

export type SetTarget =
  | { mode: 'practice'; chunk: number; question: number | null; missed: boolean; again?: number[] }
  | { mode: 'review'; chunk: number }
  | { mode: 'result'; attemptId: string }
  | { mode: 'set' }
  | { mode: 'full' };

export function practiceTarget(
  chunk: number,
  options: { question?: number | null; missed?: boolean; again?: number[] } = {},
): SetTarget {
  return {
    mode: 'practice',
    chunk,
    question: options.question ?? null,
    missed: options.missed === true,
    ...(options.again ? { again: options.again } : {}),
  };
}

export function targetPath(setId: string, target: SetTarget): string | null {
  switch (target.mode) {
    case 'practice':
      return practicePath(setId, target.chunk, {
        question: target.question,
        missed: target.missed,
        again: target.again,
      });
    case 'review':
      return reviewPath(setId, target.chunk);
    case 'result':
      return resultPath(setId, target.attemptId);
    case 'set':
      return setPath(setId);
    case 'full':
      return null;
  }
}

export function retryResult(set: Pick<HomeworkSet, 'attempts' | 'retryOf'>): string | null {
  const at = set.attempts.findIndex((attempt) => attempt.attemptId === set.retryOf);
  const isRetry = (attempt: SetAttempt) => attempt.kind === 'retry' && attempt.finished;
  for (let index = set.attempts.length - 1; index > at; index -= 1) {
    const attempt = set.attempts[index];
    if (isRetry(attempt)) return attempt.attemptId;
  }
  return set.retryOf;
}

/** The server's next step mapped onto an app target. */
export function nextTarget(set: HomeworkSet): SetTarget {
  const { kind, chunk, question } = set.next;
  switch (kind) {
    case 'practice':
      return practiceTarget(chunk ?? 0, { question });
    case 'practice_wrong':
      return practiceTarget(chunk ?? 0, { question, missed: true });
    case 'chunk_quiz':
      return { mode: 'review', chunk: chunk ?? 0 };
    case 'full':
      return { mode: 'full' };
    case 'retry': {
      const result = retryResult(set);
      return result ? { mode: 'result', attemptId: result } : { mode: 'set' };
    }
    case 'done':
      return { mode: 'set' };
  }
}

/** A tap on a chunk: practise what is left, else read through. */
export function chunkTarget(set: HomeworkSet, index: number): SetTarget {
  const chunk = set.chunks[index];
  if (!chunk) return { mode: 'set' };
  if (chunk.status === 'open') {
    if (chunk.toPractise.length > 0) {
      return practiceTarget(index, { question: chunk.toPractise[0], missed: true });
    }
    const todo = set.questions.find(
      (question) =>
        question.number >= chunk.from &&
        question.number <= chunk.to &&
        (question.status === 'todo' || question.status === 'wrong'),
    );
    if (todo) return practiceTarget(index, { question: todo.number });
  }
  return { mode: 'review', chunk: index };
}

export const chunkRoundKind = (kind: HomeworkSet['next']['kind']): RoundKind =>
  kind === 'chunk_quiz' ? 'chunk' : kind === 'retry' ? 'retry' : 'full';
