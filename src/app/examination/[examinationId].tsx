import { Link, router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { isAnswerEmpty, toggleChoice } from '@/features/examination/answers';
import {
  AttemptTimer,
  SaveStateBadge,
} from '@/features/examination/components/attempt-status';
import {
  useAttemptRuntime,
  useExamination,
  type AttemptRuntime,
} from '@/features/examination/hooks';
import type {
  ExaminationDetail,
  ExaminationQuestion,
} from '@/features/examination/types';
import {
  RemoteStateView,
  StatusMessage,
} from '@/features/learning/components/remote-state-view';
import { useTheme } from '@/hooks/use-theme';

const ErrorNotice = ({ message }: { message: string }) => (
  <ThemedView type="backgroundElement" style={styles.card}>
    <ThemedText type="smallBold" style={styles.errorText}>
      Something went wrong
    </ThemedText>
    <ThemedText type="small" style={styles.errorText}>
      {message}
    </ThemedText>
  </ThemedView>
);

const Notice = ({ message }: { message: string }) => (
  <ThemedView type="backgroundElement" style={styles.card}>
    <ThemedText type="small">{message}</ThemedText>
  </ThemedView>
);

type QuestionCardProps = {
  question: ExaminationQuestion;
  index: number;
  total: number;
  runtime: AttemptRuntime;
  disabled: boolean;
};

const QuestionCard = ({ question, index, total, runtime, disabled }: QuestionCardProps) => {
  const theme = useTheme();
  const stored = runtime.answers[question.id];
  const [draft, setDraft] = useState(() =>
    stored?.answer?.kind === 'text' ? stored.answer.text : '',
  );

  const selectedChoiceIds =
    stored?.answer?.kind === 'choice' ? stored.answer.choiceIds : [];
  const multiple = question.type === 'multiple_choice';

  return (
    <ThemedView type="backgroundElement" style={styles.card}>
      <ThemedText type="small" themeColor="textSecondary">
        Question {index + 1} of {total}
      </ThemedText>
      <ThemedText type="smallBold">{question.prompt}</ThemedText>

      {question.type === 'short_answer' ? (
        <View style={styles.stack}>
          <TextInput
            value={draft}
            onChangeText={setDraft}
            editable={!disabled}
            multiline
            placeholder="Type your answer"
            placeholderTextColor={theme.textSecondary}
            style={[
              styles.answerInput,
              { backgroundColor: theme.backgroundSelected, color: theme.text },
            ]}
          />
          <Pressable
            disabled={disabled || draft.trim().length === 0}
            onPress={() => {
              void runtime.answer(question.id, { kind: 'text', text: draft });
            }}>
            <ThemedText type="linkPrimary">Save answer</ThemedText>
          </Pressable>
        </View>
      ) : (
        <View style={styles.stack}>
          {question.choices.map((choice) => {
            const selected = selectedChoiceIds.includes(choice.id);
            return (
              <Pressable
                key={choice.id}
                disabled={disabled}
                onPress={() => {
                  void runtime.answer(
                    question.id,
                    toggleChoice(stored?.answer ?? null, choice.id, multiple),
                  );
                }}>
                <ThemedView
                  type={selected ? 'backgroundSelected' : 'background'}
                  style={styles.choiceRow}>
                  <ThemedText type="small">
                    {selected ? '✓ ' : ''}
                    {choice.label}
                  </ThemedText>
                </ThemedView>
              </Pressable>
            );
          })}
          {multiple ? (
            <ThemedText type="small" themeColor="textSecondary">
              Select every answer that applies.
            </ThemedText>
          ) : null}
        </View>
      )}

      <View style={styles.saveRow}>
        {stored === undefined ? (
          <ThemedText type="small" themeColor="textSecondary">
            Not answered yet
          </ThemedText>
        ) : (
          <SaveStateBadge state={stored.saveState} />
        )}
        {stored?.saveState === 'failed' ? (
          <Pressable onPress={() => void runtime.retryAnswer(question.id)}>
            <ThemedText type="linkPrimary">Retry</ThemedText>
          </Pressable>
        ) : null}
      </View>
    </ThemedView>
  );
};

const QuestionNavigation = ({
  questions,
  answers,
  activeIndex,
  onSelect,
}: {
  questions: ExaminationQuestion[];
  answers: AttemptRuntime['answers'];
  activeIndex: number;
  onSelect: (index: number) => void;
}) => (
  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.navList}>
    {questions.map((question, index) => {
      const answered = !isAnswerEmpty(answers[question.id]?.answer ?? null);
      const active = index === activeIndex;
      return (
        <Pressable key={question.id} onPress={() => onSelect(index)}>
          <ThemedView
            type={active ? 'backgroundSelected' : 'backgroundElement'}
            style={styles.navChip}>
            <ThemedText type="smallBold">{index + 1}</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              {answered ? '●' : '○'}
            </ThemedText>
          </ThemedView>
        </Pressable>
      );
    })}
  </ScrollView>
);

const InstructionsView = ({
  examination,
  runtime,
}: {
  examination: ExaminationDetail;
  runtime: AttemptRuntime;
}) => (
  <ThemedView style={styles.stack}>
    <ThemedText type="subtitle">{examination.title}</ThemedText>
    {examination.description === null ? null : (
      <ThemedText type="small" themeColor="textSecondary">
        {examination.description}
      </ThemedText>
    )}
    {examination.instructions === null ? null : (
      <ThemedText type="small">{examination.instructions}</ThemedText>
    )}
    <ThemedText type="small" themeColor="textSecondary">
      {examination.questionCount} question{examination.questionCount === 1 ? '' : 's'}
      {examination.durationMinutes === null ? '' : ` · ${examination.durationMinutes} min`}
      {' · timer controlled by the server'}
    </ThemedText>

    <ThemedView type="backgroundElement" style={styles.card}>
      <ThemedText type="smallBold">Offline answering</ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        {examination.configuration.offlineAnswering === 'allowed'
          ? 'This examination allows answers while offline. They are queued on this device and sent when you reconnect.'
          : 'This examination does not allow answers while offline. Stay connected while answering.'}
      </ThemedText>
    </ThemedView>

    {runtime.error === null ? null : <ErrorNotice message={runtime.error} />}
    {runtime.notice === null ? null : <Notice message={runtime.notice} />}

    {examination.availability !== 'available' ? (
      <StatusMessage
        title="This examination is not open"
        detail="The LMS reports it as unavailable. Come back when it opens."
      />
    ) : (
      <Pressable
        disabled={runtime.busy}
        onPress={() => void runtime.start()}
        style={({ pressed }) => [
          styles.primaryButton,
          pressed && styles.pressed,
          runtime.busy && styles.pressed,
        ]}>
        <ThemedText type="smallBold">
          {runtime.busy ? 'Starting…' : 'Start attempt'}
        </ThemedText>
      </Pressable>
    )}
  </ThemedView>
);

const AttemptView = ({
  questions,
  runtime,
}: {
  questions: ExaminationQuestion[];
  runtime: AttemptRuntime;
}) => {
  const [activeIndex, setActiveIndex] = useState(0);
  const safeIndex = Math.min(activeIndex, Math.max(0, questions.length - 1));
  const active = questions[safeIndex] ?? null;
  const offline = runtime.machine.name === 'CONNECTION_INTERRUPTED';
  const answerDisabled = offline && runtime.offlineAnswering === 'forbidden';

  return (
    <ThemedView style={styles.stack}>
      <AttemptTimer remaining={runtime.remaining} connectionLost={offline} />

      {answerDisabled ? (
        <StatusMessage
          title="Answers are paused"
          detail="You are offline and this examination does not allow offline answers. Reconnect to keep answering."
        />
      ) : null}

      {runtime.error === null ? null : <ErrorNotice message={runtime.error} />}
      {runtime.notice === null ? null : <Notice message={runtime.notice} />}

      <QuestionNavigation
        questions={questions}
        answers={runtime.answers}
        activeIndex={safeIndex}
        onSelect={setActiveIndex}
      />

      {active === null ? (
        <StatusMessage title="This examination has no questions." />
      ) : (
        <QuestionCard
          key={active.id}
          question={active}
          index={safeIndex}
          total={questions.length}
          runtime={runtime}
          disabled={answerDisabled}
        />
      )}

      <View style={styles.navRow}>
        <Pressable
          disabled={safeIndex === 0}
          onPress={() => setActiveIndex(Math.max(0, safeIndex - 1))}>
          <ThemedText type="link">Previous</ThemedText>
        </Pressable>
        <Pressable
          disabled={safeIndex >= questions.length - 1}
          onPress={() => setActiveIndex(Math.min(questions.length - 1, safeIndex + 1))}>
          <ThemedText type="link">Next</ThemedText>
        </Pressable>
      </View>

      <Pressable
        onPress={runtime.requestSubmit}
        style={({ pressed }) => [styles.primaryButton, pressed && styles.pressed]}>
        <ThemedText type="smallBold">Review and submit</ThemedText>
      </Pressable>
    </ThemedView>
  );
};

const SubmitConfirmationView = ({
  questions,
  runtime,
}: {
  questions: ExaminationQuestion[];
  runtime: AttemptRuntime;
}) => {
  const unanswered = questions.filter((question) =>
    isAnswerEmpty(runtime.answers[question.id]?.answer ?? null),
  ).length;

  return (
    <ThemedView style={styles.stack}>
      <ThemedText type="subtitle">Submit this attempt?</ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        {unanswered === 0
          ? 'Every question has an answer.'
          : `${unanswered} question${unanswered === 1 ? '' : 's'} still unanswered.`}{' '}
        The server decides the final result, and answers cannot be changed after a successful
        submission.
      </ThemedText>
      {runtime.remaining === null ? null : (
        <ThemedText type="small">Time left (server): {runtime.remaining.label}</ThemedText>
      )}
      {runtime.error === null ? null : <ErrorNotice message={runtime.error} />}
      {runtime.notice === null ? null : <Notice message={runtime.notice} />}
      <View style={styles.navRow}>
        <Pressable onPress={runtime.cancelSubmit}>
          <ThemedText type="link">Keep answering</ThemedText>
        </Pressable>
        <Pressable disabled={runtime.busy} onPress={() => void runtime.confirmSubmit()}>
          <ThemedText type="linkPrimary">
            {runtime.busy ? 'Submitting…' : 'Submit now'}
          </ThemedText>
        </Pressable>
      </View>
    </ThemedView>
  );
};

const SubmissionPendingView = ({ runtime }: { runtime: AttemptRuntime }) => (
  <ThemedView style={styles.stack}>
    <StatusMessage
      title="Submission pending"
      detail="The LMS has not confirmed the submission yet. Retrying is safe: the same submission id is reused, so it cannot be submitted twice."
    />
    {runtime.error === null ? null : <ErrorNotice message={runtime.error} />}
    {runtime.notice === null ? null : <Notice message={runtime.notice} />}
    <Pressable
      disabled={runtime.busy}
      onPress={() => void runtime.retrySubmit()}
      style={({ pressed }) => [styles.primaryButton, pressed && styles.pressed]}>
      <ThemedText type="smallBold">
        {runtime.busy ? 'Checking with the LMS…' : 'Retry submission'}
      </ThemedText>
    </Pressable>
  </ThemedView>
);

const ExpiredView = ({ runtime }: { runtime: AttemptRuntime }) => (
  <ThemedView style={styles.stack}>
    <StatusMessage
      title="This attempt has expired"
      detail={
        runtime.error ??
        'The server no longer accepts answers for this attempt. Nothing was submitted on your behalf.'
      }
    />
    {runtime.attempt === null ? null : (
      <Link
        href={{
          pathname: '/examination/result/[attemptId]',
          params: { attemptId: runtime.attempt.id },
        }}>
        <ThemedText type="linkPrimary">See the server result</ThemedText>
      </Link>
    )}
  </ThemedView>
);

const AttemptBody = ({ examination }: { examination: ExaminationDetail }) => {
  const runtime = useAttemptRuntime(examination);
  const questions = useMemo(
    () => [...examination.questions].sort((left, right) => left.position - right.position),
    [examination.questions],
  );

  useEffect(() => {
    if (runtime.attempt === null) return;
    if (runtime.machine.name === 'SUBMITTED' || runtime.machine.name === 'RESULTS') {
      router.replace({
        pathname: '/examination/result/[attemptId]',
        params: { attemptId: runtime.attempt.id },
      });
    }
  }, [runtime.machine.name, runtime.attempt]);

  if (runtime.recovery === 'recovering' || runtime.machine.name === 'RECOVERING') {
    return <StatusMessage title="Restoring your attempt…" detail="Loading the answers saved on this device." />;
  }

  switch (runtime.machine.name) {
    case 'NOT_STARTED':
    case 'INSTRUCTIONS':
      return <InstructionsView examination={examination} runtime={runtime} />;
    case 'SUBMIT_CONFIRMATION':
      return <SubmitConfirmationView questions={questions} runtime={runtime} />;
    case 'SUBMISSION_PENDING':
      return <SubmissionPendingView runtime={runtime} />;
    case 'EXPIRED':
      return <ExpiredView runtime={runtime} />;
    case 'SUBMITTED':
    case 'RESULTS':
      return <StatusMessage title="Opening the result…" />;
    case 'CONNECTION_INTERRUPTED':
    case 'IN_PROGRESS':
      return <AttemptView questions={questions} runtime={runtime} />;
  }
};

const ExaminationScreen = () => {
  const { examinationId } = useLocalSearchParams<{ examinationId: string }>();
  const examination = useExamination(examinationId);

  return (
    <ThemedView style={styles.container}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <RemoteStateView
          state={examination.state}
          onRetry={examination.reload}
          emptyMessage="This examination is not available.">
          {(detail) => <AttemptBody examination={detail} />}
        </RemoteStateView>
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
    gap: Spacing.two,
    padding: Spacing.three,
    borderRadius: Spacing.three,
  },
  choiceRow: {
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    borderRadius: Spacing.two,
  },
  answerInput: {
    borderRadius: Spacing.two,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.three,
    minHeight: 88,
    fontSize: 16,
    textAlignVertical: 'top',
  },
  saveRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
  },
  navList: {
    gap: Spacing.two,
  },
  navChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    borderRadius: Spacing.two,
  },
  navRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  primaryButton: {
    alignItems: 'center',
    borderRadius: Spacing.two,
    paddingVertical: Spacing.three,
    backgroundColor: 'rgba(60, 135, 247, 0.18)',
  },
  pressed: {
    opacity: 0.6,
  },
  errorText: {
    color: '#c0392b',
  },
});

export default ExaminationScreen;
