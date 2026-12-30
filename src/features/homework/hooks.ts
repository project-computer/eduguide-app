/**
 * Data hooks for homework progress. `useRemote` provides the honest
 * loading/signed-out/error states and the server snapshot; local state layers
 * optimistic checklist updates on top and rolls them back if the PUT fails.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { useSession } from '@/features/auth/session-context';
import { describeError, isUnauthorizedError } from '@/features/learning/api/client';
import { useRemote, type RemoteResource } from '@/features/learning/hooks';

import { fetchHomeworkProgress, saveHomeworkProgress } from './api';
import {
  deriveCurrent,
  deriveProgress,
  effectiveRounds,
  overlayServerItems,
  type HomeworkChecklistItem,
  type HomeworkProgress,
  type HomeworkQuestionStatus,
} from './progress';

const safeTotalOf = (totalQuestions: number): number =>
  Number.isFinite(totalQuestions) && totalQuestions > 0 ? Math.floor(totalQuestions) : 0;

export interface UseHomeworkChecklistResult {
  items: HomeworkChecklistItem[];
  setStatus: (index: number, status: HomeworkQuestionStatus, rounds?: number) => void;
  current: number | null;
  progress: HomeworkProgress;
  saving: boolean;
  saveError: string | null;
  remote: RemoteResource<unknown>;
  reload: () => void;
}

export function useHomeworkChecklist(
  quizId: string,
  totalQuestions: number,
): UseHomeworkChecklistResult {
  const { session, expireSession } = useSession();
  const token = session?.token ?? null;
  const safeTotal = safeTotalOf(totalQuestions);

  const load = useCallback(
    (authToken: string) => fetchHomeworkProgress(authToken, quizId),
    [quizId],
  );
  const remote = useRemote(load);
  const serverItems = remote.state.status === 'ready' ? remote.state.data : undefined;

  const [items, setItems] = useState<HomeworkChecklistItem[]>(() =>
    overlayServerItems(safeTotal, undefined),
  );
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const inFlight = useRef(0);
  const editSeq = useRef<number[]>([]);

  useEffect(() => {
    if (inFlight.current > 0) return;
    setItems(overlayServerItems(safeTotal, serverItems));
  }, [safeTotal, serverItems]);

  const setStatus = useCallback(
    (index: number, status: HomeworkQuestionStatus, rounds?: number) => {
      if (!token || index < 0 || index >= safeTotal) return;
      const currentItem = items[index];
      if (!currentItem) return;
      const effective = effectiveRounds(currentItem.rounds, status, rounds);
      const seq = (editSeq.current[index] ?? 0) + 1;
      editSeq.current[index] = seq;
      const next = items.map((item) =>
        item.index === index ? { ...item, status, rounds: effective } : item,
      );
      setItems(next);
      setSaveError(null);
      inFlight.current += 1;
      setSaving(true);
      void saveHomeworkProgress(token, quizId, index, status, effective)
        .then((saved) => {
          if (editSeq.current[index] !== seq) return;
          setItems((prev) =>
            prev.map((item) =>
              item.index === index
                ? { ...item, status: saved.status, rounds: saved.rounds }
                : item,
            ),
          );
        })
        .catch((error: unknown) => {
          if (isUnauthorizedError(error)) void expireSession();
          setSaveError(describeError(error));
          if (editSeq.current[index] !== seq) return;
          setItems((prev) =>
            prev.map((item) => (item.index === index ? currentItem : item)),
          );
        })
        .finally(() => {
          inFlight.current = Math.max(0, inFlight.current - 1);
          if (inFlight.current === 0) setSaving(false);
        });
    },
    [token, quizId, safeTotal, items, expireSession],
  );

  const current = useMemo(() => deriveCurrent(items), [items]);
  const progress = useMemo(() => deriveProgress(items), [items]);

  return {
    items,
    setStatus,
    current,
    progress,
    saving,
    saveError,
    remote,
    reload: remote.reload,
  };
}

export function useHomeworkProgressPreview(
  quizId: string,
  totalQuestions: number,
): HomeworkProgress {
  const safeTotal = safeTotalOf(totalQuestions);
  const load = useCallback(
    (token: string) => fetchHomeworkProgress(token, quizId),
    [quizId],
  );
  const remote = useRemote(load);
  return useMemo(
    () =>
      deriveProgress(
        overlayServerItems(
          safeTotal,
          remote.state.status === 'ready' ? remote.state.data : undefined,
        ),
      ),
    [safeTotal, remote.state],
  );
}
