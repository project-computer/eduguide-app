/**
 * Pure home dashboard rules, ported from the web client's
 * `continue-target.ts`. They decide which chapter to surface next and how
 * long a running exam has left.
 */

import type { ChapterProgress } from './models';

const hasContent = (chapter: ChapterProgress): boolean => chapter.totalContents > 0;

export const isChapterDone = (chapter: ChapterProgress): boolean =>
  hasContent(chapter) && chapter.completedContents >= chapter.totalContents;

const activity = (chapter: ChapterProgress): number =>
  chapter.lastActivityAt === null ? 0 : Date.parse(chapter.lastActivityAt) || 0;

export type HomeState =
  | { kind: 'empty' }
  | { kind: 'chapter'; chapter: ChapterProgress; fresh: boolean }
  | { kind: 'done'; chapter: ChapterProgress; suggestions: ChapterProgress[] };

const MAX_SUGGESTIONS = 3;

/**
 * - no chapter with content -> empty
 * - no activity yet -> first chapter, marked fresh
 * - latest activity is an unfinished chapter -> continue it
 * - latest activity finished the chapter -> celebrate and suggest up to three
 *   unfinished chapters (next in list first, then most recent activity)
 */
export const homeState = (all: readonly ChapterProgress[]): HomeState => {
  const chapters = all.filter(hasContent);
  if (chapters.length === 0) return { kind: 'empty' };

  const latest = chapters.reduce((a, b) => (activity(b) > activity(a) ? b : a));
  if (activity(latest) === 0) {
    return { kind: 'chapter', chapter: chapters[0], fresh: true };
  }
  if (!isChapterDone(latest)) {
    return { kind: 'chapter', chapter: latest, fresh: false };
  }

  const latestIndex = chapters.indexOf(latest);
  const next = [...chapters.slice(latestIndex + 1), ...chapters.slice(0, latestIndex)].find(
    (chapter) => !isChapterDone(chapter),
  );
  const halfWay = chapters
    .filter((chapter) => !isChapterDone(chapter) && chapter !== next && activity(chapter) > 0)
    .sort((a, b) => activity(b) - activity(a));

  return {
    kind: 'done',
    chapter: latest,
    suggestions: [...(next ? [next] : []), ...halfWay].slice(0, MAX_SUGGESTIONS),
  };
};

/** Formats a duration as `m:ss` or `h:mm:ss`. Negative values clamp to zero. */
export const clockText = (totalSeconds: number): string => {
  const seconds = Math.max(0, Math.floor(totalSeconds));
  const two = (value: number): string => String(value).padStart(2, '0');
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  return hours > 0
    ? `${hours}:${two(minutes)}:${two(seconds % 60)}`
    : `${minutes}:${two(seconds % 60)}`;
};

/** Seconds left until a server-supplied deadline, correcting for clock skew. */
export const secondsUntil = (
  dueAt: string,
  clockOffsetMs: number,
  now: number = Date.now(),
): number => {
  const due = Date.parse(dueAt);
  if (Number.isNaN(due)) return 0;
  return Math.max(0, Math.floor((due - (now + clockOffsetMs)) / 1000));
};
