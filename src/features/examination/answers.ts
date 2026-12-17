/**
 * Answer values are shared by the LMS adapter, the local SQLite repository and
 * the attempt screen. The schema doubles as the validation for JSON read back
 * from the database, so a corrupt row is treated as "no answer" instead of
 * crashing the attempt.
 */

import { z } from 'zod';

import type { AnswerValue } from './types';

export const answerValueSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('choice'), choiceIds: z.array(z.string().min(1)) }),
  z.object({ kind: z.literal('text'), text: z.string() }),
]);

export const serializeAnswerValue = (value: AnswerValue | null): string | null =>
  value === null ? null : JSON.stringify(value);

export const parseAnswerValue = (raw: string | null): AnswerValue | null => {
  if (raw === null || raw.length === 0) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  const result = answerValueSchema.safeParse(parsed);
  return result.success ? result.data : null;
};

/** Is this answer empty enough that the UI should treat it as unanswered? */
export const isAnswerEmpty = (value: AnswerValue | null): boolean => {
  if (value === null) return true;
  if (value.kind === 'choice') return value.choiceIds.length === 0;
  return value.text.trim().length === 0;
};

/**
 * Toggles a choice for multiple-choice questions and replaces the selection
 * for single-choice ones. Pure so the screen does not have to duplicate the
 * rule.
 */
export const toggleChoice = (
  value: AnswerValue | null,
  choiceId: string,
  multiple: boolean,
): AnswerValue => {
  const selected = value !== null && value.kind === 'choice' ? value.choiceIds : [];
  if (!multiple) {
    return { kind: 'choice', choiceIds: selected.includes(choiceId) ? [] : [choiceId] };
  }
  return {
    kind: 'choice',
    choiceIds: selected.includes(choiceId)
      ? selected.filter((id) => id !== choiceId)
      : [...selected, choiceId],
  };
};
