import { Pressable, StyleSheet, TextInput } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

import type { PracticeQuestion } from '../api/types';
import type { AnswerStatus, AttemptAnswer } from '../attempt-state';

const STATUS_LABEL: Record<AnswerStatus, string> = {
  pending: 'Saving…',
  saved: 'Saved',
  failed: 'Not saved',
};

const AnswerStatusRow = ({
  answer,
  onRetry,
}: {
  answer: AttemptAnswer | null;
  onRetry: () => void;
}) => {
  if (answer === null) {
    return null;
  }

  return (
    <ThemedView style={styles.statusRow}>
      <ThemedText type="small" themeColor="textSecondary">
        {STATUS_LABEL[answer.status]}
      </ThemedText>
      {answer.status === 'failed' ? (
        <>
          {answer.error === null ? null : (
            <ThemedText type="small" themeColor="textSecondary">
              {answer.error}
            </ThemedText>
          )}
          <Pressable onPress={onRetry}>
            <ThemedText type="linkPrimary">Try again</ThemedText>
          </Pressable>
        </>
      ) : null}
    </ThemedView>
  );
};

type PracticeQuestionCardProps = {
  question: PracticeQuestion;
  answer: AttemptAnswer | null;
  draftText: string;
  onChangeDraftText: (text: string) => void;
  onSelectChoice: (choiceId: string) => void;
  onSaveText: () => void;
  onRetry: () => void;
};

export const PracticeQuestionCard = ({
  question,
  answer,
  draftText,
  onChangeDraftText,
  onSelectChoice,
  onSaveText,
  onRetry,
}: PracticeQuestionCardProps) => {
  const theme = useTheme();
  const selectedChoiceId =
    answer !== null && answer.value.kind === 'choice' ? answer.value.choiceId : null;
  const savedText = answer !== null && answer.value.kind === 'text' ? answer.value.text : null;
  const trimmedDraft = draftText.trim();
  const canSaveText = trimmedDraft.length > 0 && trimmedDraft !== savedText;

  return (
    <ThemedView type="backgroundElement" style={styles.card}>
      <ThemedText type="smallBold">{question.prompt}</ThemedText>

      {question.kind === 'multiple_choice' ? (
        <ThemedView style={styles.choices}>
          {question.choices.map((choice) => {
            const selected = choice.id === selectedChoiceId;
            return (
              <Pressable key={choice.id} onPress={() => onSelectChoice(choice.id)}>
                <ThemedView
                  type={selected ? 'backgroundSelected' : 'background'}
                  style={styles.choice}>
                  <ThemedText type="small">{choice.text}</ThemedText>
                </ThemedView>
              </Pressable>
            );
          })}
        </ThemedView>
      ) : (
        <ThemedView style={styles.shortAnswer}>
          <TextInput
            value={draftText}
            onChangeText={onChangeDraftText}
            placeholder="Type your answer"
            placeholderTextColor={theme.textSecondary}
            multiline
            maxLength={question.maxLength ?? undefined}
            style={[styles.input, { backgroundColor: theme.background, color: theme.text }]}
          />
          <Pressable
            disabled={!canSaveText}
            onPress={onSaveText}
            style={({ pressed }) => [
              styles.saveButton,
              { backgroundColor: theme.backgroundSelected },
              (!canSaveText || pressed) && styles.pressed,
            ]}>
            <ThemedText type="smallBold">Save answer</ThemedText>
          </Pressable>
        </ThemedView>
      )}

      <AnswerStatusRow answer={answer} onRetry={onRetry} />
    </ThemedView>
  );
};

const styles = StyleSheet.create({
  card: {
    gap: Spacing.two,
    padding: Spacing.three,
    borderRadius: Spacing.three,
  },
  choices: {
    gap: Spacing.one,
  },
  choice: {
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    borderRadius: Spacing.two,
  },
  shortAnswer: {
    gap: Spacing.two,
  },
  input: {
    borderRadius: Spacing.two,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.three,
    minHeight: 88,
    fontSize: 16,
    textAlignVertical: 'top',
  },
  saveButton: {
    alignSelf: 'flex-start',
    borderRadius: Spacing.two,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
  },
  statusRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: Spacing.two,
  },
  pressed: {
    opacity: 0.6,
  },
});
