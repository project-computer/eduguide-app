/**
 * Display names & formatting for homework sets. Ported from the web client's
 * `names.ts` + `lesson/hooks/use-group-label.ts` (chapter parsing).
 */

import type { HomeworkSet } from './types';

export type Translate = (key: string, options?: Record<string, unknown>) => string;

export const span = (chunk: { from: number; to: number }): string =>
  chunk.from === chunk.to ? String(chunk.from) : `${chunk.from}-${chunk.to}`;

export function clock(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

const CHAPTER_RE = /^\s*บทที่\s*(\d+)\s*[:\-]?\s*(.*)$/u;

export function parseChapter(title: string): { n: number | null; name: string } {
  const match = CHAPTER_RE.exec(title);
  if (!match) return { n: null, name: title };
  return { n: Number(match[1]), name: match[2].trim() || title };
}

export function chapterName(title: string, tChapter: Translate): string {
  const { n, name } = parseChapter(title);
  return n === null ? name : tChapter('chapter', { n });
}

export function chapterFullName(title: string, tChapter: Translate): string {
  const { n, name } = parseChapter(title);
  const chapter = chapterName(title, tChapter);
  return n === null || name === title ? chapter : `${chapter} ${name}`;
}

export interface SetNames {
  set: string;
  exam: string;
  chapter: string;
  chapterFull: string;
}

export function setNames(
  set: Pick<HomeworkSet, 'number' | 'courseName'>,
  tSet: Translate,
  tChapter: Translate,
): SetNames {
  return {
    set: tSet('name', { n: set.number }),
    exam: tSet('examName', { n: set.number }),
    chapter: chapterName(set.courseName, tChapter),
    chapterFull: chapterFullName(set.courseName, tChapter),
  };
}
