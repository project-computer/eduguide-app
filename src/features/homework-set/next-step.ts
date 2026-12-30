/**
 * Pure "next step" copy builder, ported from the web client's `next-step.ts`.
 * The hook wrapper there is replaced by passing `t` and the set names in.
 */

import { span, type SetNames, type Translate } from './names';
import type { HomeworkSet } from './types';

export interface StepText {
  eyebrow: string;
  title: string;
  left: string;
  action: string;
}

export function buildStepText(
  set: HomeworkSet,
  t: Translate,
  names: Pick<SetNames, 'exam'>,
): StepText | null {
  const { next, minutesPerQuestion: per } = set;
  if (next.kind === 'done') return null;
  const chunk = set.chunks[next.chunk ?? 0] ?? set.chunks[0];
  if (!chunk) return null;
  const size = chunk.to - chunk.from + 1;
  const range = span(chunk);
  const exam = names.exam;
  const full = { name: exam, count: set.totalQuestions, minutes: set.totalQuestions * per };

  if (next.running) {
    const kind = roundOf(next.kind);
    return {
      eyebrow: t('next.running.eyebrow'),
      title:
        kind === 'chunk'
          ? t('next.running.chunk', { span: range })
          : kind === 'retry'
            ? t('next.running.retry', { count: next.count })
            : exam,
      left: '',
      action: t('next.running.go'),
    };
  }

  switch (next.kind) {
    case 'practice': {
      const begun =
        chunk.solved > 0 ||
        next.question !== chunk.from ||
        (set.questions[(next.question ?? chunk.from) - 1]?.answers ?? 0) > 0;
      const questionNumber = next.question ?? chunk.from;
      return {
        eyebrow: t('next.practice.eyebrow', { span: range, done: chunk.solved, total: size }),
        title: t(begun ? 'next.practice.title' : 'next.practice.titleNew', { n: questionNumber }),
        left: t('home.practice', { done: chunk.solved, total: size, span: range }),
        action: t(begun ? 'next.practice.go' : 'next.practice.goNew'),
      };
    }
    case 'practice_wrong':
      return {
        eyebrow: t('next.missed.eyebrow', { span: range }),
        title: t('next.missed.title', { n: next.question ?? chunk.from }),
        left: t('home.missed', { span: range, count: next.count }),
        action: t('next.missed.go'),
      };
    case 'chunk_quiz':
      return {
        eyebrow: t('next.quiz.eyebrow', { span: range }),
        title: t('next.quiz.title', { span: range, minutes: size * per }),
        left: t('home.quiz'),
        action: t('next.quiz.go'),
      };
    case 'full':
      return {
        eyebrow: t('next.full.eyebrow'),
        title: t('next.full.title', full),
        left: t('home.full', { pass: set.passPercent }),
        action: t('next.full.go'),
      };
    case 'retry':
      return {
        eyebrow: t('next.retry.eyebrow', { pass: set.passPercent }),
        title: t('next.retry.title', { count: next.count, minutes: next.count * per }),
        left: t('home.retry'),
        action: t('next.retry.go'),
      };
    default:
      return null;
  }
}

/** Maps a next-step kind to the round kind that `POST /start` expects. */
export function roundOf(kind: HomeworkSet['next']['kind']): 'chunk' | 'retry' | 'full' {
  return kind === 'chunk_quiz' ? 'chunk' : kind === 'retry' ? 'retry' : 'full';
}
