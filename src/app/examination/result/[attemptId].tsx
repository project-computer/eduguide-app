import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useSession } from '@/features/auth/session-context';
import { getExaminationDatabase } from '@/features/examination/database';
import {
  SignInLink,
  StatusMessage,
} from '@/features/learning/components/remote-state-view';
import type { AttemptResult } from '@/features/examination/types';
import { describeError } from '@/features/learning/api/client';
import { requireExaminationApi } from '@/features/examination/runtime';
import {
  getAttempt,
  recordAttemptResult,
} from '@/features/examination/repositories/attempt-repository';

type ResultState =
  | { status: 'loading' }
  | { status: 'signed-out' }
  | { status: 'missing' }
  | { status: 'error'; message: string }
  | { status: 'ready'; result: AttemptResult };

const STATUS_TITLE: Record<AttemptResult['status'], string> = {
  submitted: 'Attempt submitted',
  pending_grading: 'Attempt submitted - grading in progress',
  expired: 'Attempt expired',
  invalid: 'Attempt not accepted',
};

const ResultView = ({ result }: { result: AttemptResult }) => {
  const honest = result.status !== 'submitted' && result.status !== 'pending_grading';

  return (
    <ThemedView style={styles.stack}>
      <ThemedText type="subtitle" style={honest ? styles.expiredTitle : undefined}>
        {STATUS_TITLE[result.status]}
      </ThemedText>

      {result.score === null || result.maxScore === null ? null : (
        <ThemedText type="small">
          Score: {result.score} / {result.maxScore}
        </ThemedText>
      )}
      {result.passed === null ? null : (
        <ThemedText type="small">{result.passed ? 'Passed' : 'Not passed'}</ThemedText>
      )}
      {result.message === null ? null : (
        <ThemedView type="backgroundElement" style={styles.card}>
          <ThemedText type="small">{result.message}</ThemedText>
        </ThemedView>
      )}

      <ThemedText type="small" themeColor="textSecondary">
        {result.submittedAt === null
          ? 'The server did not record a submission time.'
          : `Server submission time: ${result.submittedAt}`}
      </ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        Result received from the server at {result.serverTime}.
      </ThemedText>
    </ThemedView>
  );
};

const ResultScreen = () => {
  const { attemptId } = useLocalSearchParams<{ attemptId: string }>();
  const { session } = useSession();
  const [state, setState] = useState<ResultState>({ status: 'loading' });

  useEffect(() => {
    if (session === null) {
      setState({ status: 'signed-out' });
      return undefined;
    }
    let cancelled = false;

    const load = async (): Promise<void> => {
      const db = await getExaminationDatabase();
      const attempt = await getAttempt(db, session.user.id, attemptId);
      if (cancelled) return;
      if (attempt === null) {
        setState({ status: 'missing' });
        return;
      }
      if (attempt.result !== null) {
        setState({ status: 'ready', result: attempt.result });
        return;
      }
      try {
        const result = await requireExaminationApi().fetchAttemptResult(session.token, attemptId);
        await recordAttemptResult(db, session.user.id, attemptId, result, Date.now());
        if (!cancelled) setState({ status: 'ready', result });
      } catch (caught) {
        if (!cancelled) setState({ status: 'error', message: describeError(caught) });
      }
    };

    setState({ status: 'loading' });
    load().catch((caught: unknown) => {
      if (!cancelled) setState({ status: 'error', message: describeError(caught) });
    });

    return () => {
      cancelled = true;
    };
  }, [attemptId, session]);

  return (
    <ThemedView style={styles.container}>
      <ScrollView contentContainerStyle={styles.content}>
        {state.status === 'loading' ? (
          <StatusMessage title="Loading the result…" />
        ) : null}
        {state.status === 'signed-out' ? (
          <ThemedView style={styles.stack}>
            <StatusMessage
              title="You are signed out"
              detail="Sign in to see this attempt result."
            />
            <SignInLink />
          </ThemedView>
        ) : null}
        {state.status === 'missing' ? (
          <StatusMessage
            title="Result not found"
            detail="This attempt is not stored for the signed-in account."
          />
        ) : null}
        {state.status === 'error' ? (
          <StatusMessage title="Could not load the result" detail={state.message} />
        ) : null}
        {state.status === 'ready' ? <ResultView result={state.result} /> : null}
      </ScrollView>
    </ThemedView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    padding: Spacing.four,
    gap: Spacing.three,
    maxWidth: 720,
    width: '100%',
    alignSelf: 'center',
  },
  stack: {
    gap: Spacing.three,
  },
  card: {
    padding: Spacing.three,
    borderRadius: Spacing.three,
  },
  expiredTitle: {
    color: '#c0392b',
  },
});

export default ResultScreen;
