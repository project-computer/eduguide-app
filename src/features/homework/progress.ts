/**
 * Pure checklist logic for homework progress. Ported from the web client's
 * `hooks/useHomeworkChecklist.ts` (the non-React helpers are unchanged).
 */

import type { HomeworkProgressItem, HomeworkStatus } from './types';

export type HomeworkQuestionStatus = HomeworkStatus;

export interface HomeworkChecklistItem {
  index: number;
  status: HomeworkQuestionStatus;
  rounds: number;
}

export interface HomeworkProgress {
  done: number;
  total: number;
}

const VALID_STATUSES: readonly HomeworkQuestionStatus[] = ['todo', 'self', 'solution', 'written'];

const isStatus = (value: unknown): value is HomeworkQuestionStatus =>
  typeof value === 'string' && (VALID_STATUSES as readonly string[]).includes(value);

export function initStatuses(n: number): HomeworkQuestionStatus[] {
  if (!Number.isInteger(n) || n <= 0) return [];
  return Array.from({ length: n }, () => 'todo');
}

export function initItems(n: number): HomeworkChecklistItem[] {
  if (!Number.isInteger(n) || n <= 0) return [];
  return Array.from({ length: n }, (_, index) => ({
    index,
    status: 'todo',
    rounds: 0,
  }));
}

export function deriveProgress(items: HomeworkChecklistItem[]): HomeworkProgress {
  const total = items.length;
  const done = items.reduce((acc, item) => (item.status === 'written' ? acc + 1 : acc), 0);
  return { done, total };
}

export function deriveCurrent(items: HomeworkChecklistItem[]): number | null {
  for (const item of items) {
    if (item.status !== 'written') return item.index;
  }
  return null;
}

export function countByStatus(
  items: HomeworkChecklistItem[],
  status: HomeworkQuestionStatus,
): number {
  return items.reduce((acc, item) => (item.status === status ? acc + 1 : acc), 0);
}

export function overlayServerItems(
  total: number,
  server: HomeworkProgressItem[] | undefined,
): HomeworkChecklistItem[] {
  const base = initItems(total);
  if (!server) return base;
  for (const item of server) {
    if (
      Number.isInteger(item.questionIndex) &&
      item.questionIndex >= 0 &&
      item.questionIndex < base.length &&
      isStatus(item.status)
    ) {
      base[item.questionIndex] = {
        ...base[item.questionIndex],
        status: item.status,
      };
      if (Number.isInteger(item.rounds) && item.rounds >= 0) {
        base[item.questionIndex].rounds = item.rounds;
      }
    }
  }
  return base;
}

/** Effective rewrite-round count when a status is changed (web setStatus logic). */
export function effectiveRounds(
  currentRounds: number,
  status: HomeworkQuestionStatus,
  rounds?: number,
): number {
  if (rounds !== undefined) return rounds;
  return status === 'solution' && currentRounds === 0 ? 1 : currentRounds;
}
