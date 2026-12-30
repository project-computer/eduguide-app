/** Helpers for keeping the locally known set of starred question ids in sync. */

import type { ToggleStarResponse } from './types';

export const toStarredSet = (ids: readonly string[]): ReadonlySet<string> => new Set(ids);

export const applyStarToggle = (
  current: ReadonlySet<string>,
  result: Pick<ToggleStarResponse, 'questionId' | 'isStarred'>,
): ReadonlySet<string> => {
  const next = new Set(current);
  if (result.isStarred) next.add(result.questionId);
  else next.delete(result.questionId);
  return next;
};
