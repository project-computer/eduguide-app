import { useCallback, useState } from 'react';

import { startRound } from '../api';
import { pushExam } from '../navigation';
import type { RoundKind } from '../types';

export interface UseStartRoundArgs {
  setId: string;
  token: string;
  title: string;
  totalQuestions: number;
}

export function useStartRound({ setId, token, title, totalQuestions }: UseStartRoundArgs) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(false);

  const start = useCallback(
    async (kind: RoundKind, chunk = 0): Promise<boolean> => {
      setPending(true);
      setError(false);
      try {
        const response = await startRound(token, setId, kind, chunk);
        pushExam({
          quizId: response.quizId,
          attemptId: response.attemptId,
          kind,
          chunk,
          setId,
          title,
          totalQuestions,
        });
        return true;
      } catch {
        setError(true);
        return false;
      } finally {
        setPending(false);
      }
    },
    [setId, token, title, totalQuestions],
  );

  return { start, pending, error };
}
