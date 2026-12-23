import { Link, router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import {
  Badge,
  Button,
  Card,
  Icon,
  PageHeader,
  Screen,
} from '@/components/ui';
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
import { RemoteStateView, StatusMessage } from '@/features/learning/components/remote-state-view';
import { useTheme } from '@/hooks/use-theme';
import { radii, spacing } from '@/theme';

const ErrorNotice = ({ message }: { message: string }) => {
  const theme = useTheme();
  return (
    <View style={[styles.notice, { backgroundColor: theme.accentRedSoft }]}>
      <Icon name="error" size={18} tintColor={theme.destructive} />
      <View style={styles.noticeCopy}>
        <ThemedText type="labelStrong" style={{ color: theme.destructive }}>
          Something went wrong
        </ThemedText>
        <ThemedText type="caption" style={{ color: theme.destructive }}>
          {message}
        </ThemedText>
      </View>
    </View>
  );
};

const Notice = ({ message }: { message: string }) => {
  const theme = useTheme();
  return (
    <View style={[styles.notice, { backgroundColor: theme.muted }]}>
      <Icon name="checkCircle" size={18} tintColor={theme.mutedForeground} />
      <ThemedText type="caption" themeColor="mutedForeground" style={styles.flex}>
        {message}
      </ThemedText>
    </View>
  );
};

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
    <Card style={styles.questionCard}>
      <View style={styles.questionHeader}>
        <Badge variant="secondary">
          Question {index + 1} of {total}
        </Badge>
        <ThemedText type="labelStrong" style={styles.flex}>
          {question.prompt}
        </ThemedText>
      </View>

      {question.type === 'short_answer' ? (
        <View style={styles.stackSm}>
          <TextInput
            value={draft}
            onChangeText={setDraft}
            editable={!disabled}
            multiline
            placeholder="Type your answer"
            placeholderTextColor={theme.mutedForeground}
            accessibilityLabel="Your answer"
            style={[
              styles.answerInput,
              {
                backgroundColor: theme.background,
                borderColor: theme.input,
                color: theme.foreground,
              },
            ]}
          />
          <Button
            label="Save answer"
            variant="outline"
            size="sm"
            disabled={disabled || draft.trim().length === 0}
            onPress={() => {
              void runtime.answer(question.id, { kind: 'text', text: draft });
            }}
            style={styles.selfStart}
          />
        </View>
      ) : (
        <View style={styles.stackSm}>
          {question.choices.map((choice) => {
            const selected = selectedChoiceIds.includes(choice.id);
            return (
              <Pressable
                key={choice.id}
                disabled={disabled}
                accessibilityRole={multiple ? 'checkbox' : 'radio'}
                accessibilityState={{ checked: selected, disabled }}
                accessibilityLabel={choice.label}
                onPress={() => {
                  void runtime.answer(
                    question.id,
                    toggleChoice(stored?.answer ?? null, choice.id, multiple),
                  );
                }}>
                <View
                  style={[
                    styles.choiceRow,
                    {
                      backgroundColor: selected ? theme.selected : theme.background,
                      borderColor: selected ? theme.primary : theme.border,
                    },
                  ]}>
                  <View
                    style={[
                      styles.choiceIndicator,
                      { borderColor: selected ? theme.primary : theme.ring },
                    ]}>
                    {selected ? (
                      <View style={[styles.choiceDot, { backgroundColor: theme.primary }]} />
                    ) : null}
                  </View>
                  <ThemedText type="label" style={styles.flex}>
                    {choice.label}
                  </ThemedText>
                </View>
              </Pressable>
            );
          })}
          {multiple ? (
            <ThemedText type="caption" themeColor="mutedForeground">
              Select every answer that applies.
            </ThemedText>
          ) : null}
        </View>
      )}

      <View style={styles.saveRow}>
        {stored === undefined ? (
          <ThemedText type="caption" themeColor="mutedForeground">
            Not answered yet
          </ThemedText>
        ) : (
          <SaveStateBadge state={stored.saveState} />
        )}
        {stored?.saveState === 'failed' ? (
          <Button
            label="Retry"
            variant="ghost"
            size="sm"
            onPress={() => void runtime.retryAnswer(question.id)}
          />
        ) : null}
      </View>
    </Card>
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
}) => {
  const theme = useTheme();
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.navList}>
      {questions.map((question, index) => {
        const answered = !isAnswerEmpty(answers[question.id]?.answer ?? null);
        const active = index === activeIndex;
        return (
          <Pressable
            key={question.id}
            accessibilityRole="button"
            accessibilityLabel={`Question ${index + 1}${answered ? ', answered' : ''}`}
            accessibilityState={{ selected: active }}
            onPress={() => onSelect(index)}>
            <View
              style={[
                styles.navChip,
                {
                  backgroundColor: active ? theme.primary : theme.muted,
                  borderColor: active ? theme.primary : theme.border,
                },
              ]}>
              <ThemedText
                type="caption"
                style={{ color: active ? theme.primaryForeground : theme.foreground }}>
                {index + 1}
              </ThemedText>
              <View
                style={[
                  styles.navDot,
                  {
                    backgroundColor: answered
                      ? active
                        ? theme.primaryForeground
                        : theme.success
                      : 'transparent',
                    borderColor: active ? theme.primaryForeground : theme.mutedForeground,
                  },
                ]}
              />
            </View>
          </Pressable>
        );
      })}
    </ScrollView>
  );
};

const InstructionsView = ({
  examination,
  runtime,
}: {
  examination: ExaminationDetail;
  runtime: AttemptRuntime;
}) => {
  const theme = useTheme();

  return (
    <View style={styles.stack}>
      <PageHeader
        title={examination.title}
        description={
          examination.description ??
          `${examination.questionCount} question${examination.questionCount === 1 ? '' : 's'}${
            examination.durationMinutes === null ? '' : ` · ${examination.durationMinutes} min`
          } · timer controlled by the server`
        }
        icon="assignment"
      />

      {examination.instructions === null ? null : (
        <Card style={styles.sectionCard}>
          <ThemedText type="subheading">Instructions</ThemedText>
          <ThemedText type="label">{examination.instructions}</ThemedText>
        </Card>
      )}

      <Card style={styles.sectionCard}>
        <View style={styles.sectionTitleRow}>
          <Icon name="timer" size={18} tintColor={theme.foreground} />
          <ThemedText type="subheading">Offline answering</ThemedText>
        </View>
        <ThemedText type="label" themeColor="mutedForeground">
          {examination.configuration.offlineAnswering === 'allowed'
            ? 'This examination allows answers while offline. They are queued on this device and sent when you reconnect.'
            : 'This examination does not allow answers while offline. Stay connected while answering.'}
        </ThemedText>
      </Card>

      {runtime.error === null ? null : <ErrorNotice message={runtime.error} />}
      {runtime.notice === null ? null : <Notice message={runtime.notice} />}

      {examination.availability !== 'available' ? (
        <StatusMessage
          title="This examination is not open"
          detail="The LMS reports it as unavailable. Come back when it opens."
        />
      ) : (
        <Button
          label={runtime.busy ? 'Starting…' : 'Start attempt'}
          loading={runtime.busy}
          size="lg"
          fullWidth
          onPress={() => void runtime.start()}
        />
      )}
    </View>
  );
};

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
    <View style={styles.stack}>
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
        <Button
          label="Previous"
          variant="secondary"
          disabled={safeIndex === 0}
          onPress={() => setActiveIndex(Math.max(0, safeIndex - 1))}
        />
        <Button
          label="Next"
          variant="secondary"
          disabled={safeIndex >= questions.length - 1}
          onPress={() => setActiveIndex(Math.min(questions.length - 1, safeIndex + 1))}
        />
      </View>

      <Button
        label="Review and submit"
        size="lg"
        fullWidth
        onPress={runtime.requestSubmit}
      />
    </View>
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
    <View style={styles.stack}>
      <PageHeader title="Submit this attempt?" icon="checkCircle" />
      <Card style={styles.sectionCard}>
        <ThemedText type="label" themeColor="mutedForeground">
          {unanswered === 0
            ? 'Every question has an answer. '
            : `${unanswered} question${unanswered === 1 ? '' : 's'} still unanswered. `}
          The server decides the final result, and answers cannot be changed after a successful
          submission.
        </ThemedText>
        {runtime.remaining === null ? null : (
          <ThemedText type="labelStrong">Time left (server): {runtime.remaining.label}</ThemedText>
        )}
      </Card>
      {runtime.error === null ? null : <ErrorNotice message={runtime.error} />}
      {runtime.notice === null ? null : <Notice message={runtime.notice} />}
      <View style={styles.navRow}>
        <Button label="Keep answering" variant="secondary" onPress={runtime.cancelSubmit} />
        <Button
          label={runtime.busy ? 'Submitting…' : 'Submit now'}
          loading={runtime.busy}
          onPress={() => void runtime.confirmSubmit()}
        />
      </View>
    </View>
  );
};

const SubmissionPendingView = ({ runtime }: { runtime: AttemptRuntime }) => (
  <View style={styles.stack}>
    <StatusMessage
      title="Submission pending"
      detail="The LMS has not confirmed the submission yet. Retrying is safe: the same submission id is reused, so it cannot be submitted twice."
    />
    {runtime.error === null ? null : <ErrorNotice message={runtime.error} />}
    {runtime.notice === null ? null : <Notice message={runtime.notice} />}
    <Button
      label={runtime.busy ? 'Checking with the LMS…' : 'Retry submission'}
      loading={runtime.busy}
      fullWidth
      onPress={() => void runtime.retrySubmit()}
    />
  </View>
);

const ExpiredView = ({ runtime }: { runtime: AttemptRuntime }) => (
  <View style={styles.stack}>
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
  </View>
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
    return (
      <StatusMessage
        title="Restoring your attempt…"
        detail="Loading the answers saved on this device."
      />
    );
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
    <Screen>
      <RemoteStateView
        state={examination.state}
        onRetry={examination.reload}
        emptyMessage="This examination is not available.">
        {(detail) => <AttemptBody examination={detail} />}
      </RemoteStateView>
    </Screen>
  );
};

const styles = StyleSheet.create({
  stack: {
    gap: spacing.xxl,
  },
  stackSm: {
    gap: spacing.sm,
  },
  questionCard: {
    gap: spacing.md,
    padding: spacing.lg,
  },
  questionHeader: {
    gap: spacing.xs,
  },
  choiceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: 44,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radii.md,
    borderWidth: 1,
  },
  choiceIndicator: {
    width: 18,
    height: 18,
    borderRadius: radii.full,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  choiceDot: {
    width: 8,
    height: 8,
    borderRadius: radii.full,
  },
  answerInput: {
    borderRadius: radii.md,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    minHeight: 88,
    fontSize: 16,
    textAlignVertical: 'top',
  },
  saveRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    flexWrap: 'wrap',
  },
  navList: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  navChip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xxs,
    minWidth: 44,
    minHeight: 44,
    paddingHorizontal: spacing.sm,
    borderRadius: radii.md,
    borderWidth: 1,
  },
  navDot: {
    width: 6,
    height: 6,
    borderRadius: radii.full,
    borderWidth: 1,
  },
  navRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.sm,
  },
  sectionCard: {
    gap: spacing.sm,
    padding: spacing.lg,
  },
  sectionTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  notice: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radii.md,
  },
  noticeCopy: {
    flex: 1,
    gap: spacing.xxs,
  },
  flex: {
    flex: 1,
  },
  selfStart: {
    alignSelf: 'flex-start',
  },
});

export default ExaminationScreen;
