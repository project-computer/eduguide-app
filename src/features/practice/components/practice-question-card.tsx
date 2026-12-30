import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Badge, Button, Card, Icon, Input } from '@/components/ui';
import { useTheme } from '@/hooks/use-theme';
import { useTranslation } from '@/i18n';
import { radii, spacing } from '@/theme';

import type { PracticeQuestion } from '../api/types';
import type { AnswerStatus, AttemptAnswer } from '../attempt-state';

const STATUS_VARIANT: Record<AnswerStatus, 'warning' | 'success' | 'destructive'> = {
  pending: 'warning',
  saved: 'success',
  failed: 'destructive',
};

const AnswerStatusRow = ({
  answer,
  onRetry,
}: {
  answer: AttemptAnswer | null;
  onRetry: () => void;
}) => {
  const { t } = useTranslation('app');
  if (answer === null) {
    return null;
  }
  const statusLabel =
    answer.status === 'pending'
      ? t('practice.saving')
      : answer.status === 'saved'
        ? t('practice.savedOne')
        : t('practice.failedOne');

  return (
    <View style={styles.statusRow}>
      <Badge variant={STATUS_VARIANT[answer.status]}>{statusLabel}</Badge>
      {answer.status === 'failed' ? (
        <>
          {answer.error === null ? null : (
            <ThemedText type="caption" themeColor="mutedForeground">
              {answer.error}
            </ThemedText>
          )}
          <Button label={t('common.tryAgain')} variant="ghost" size="sm" onPress={onRetry} />
        </>
      ) : null}
    </View>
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
  const { t } = useTranslation('app');
  const selectedChoiceId =
    answer !== null && answer.value.kind === 'choice' ? answer.value.choiceId : null;
  const savedText = answer !== null && answer.value.kind === 'text' ? answer.value.text : null;
  const trimmedDraft = draftText.trim();
  const canSaveText = trimmedDraft.length > 0 && trimmedDraft !== savedText;

  return (
    <Card style={styles.card}>
      <ThemedText type="labelStrong">{question.prompt}</ThemedText>

      {question.kind === 'multiple_choice' ? (
        <View style={styles.choices}>
          {question.choices.map((choice) => {
            const selected = choice.id === selectedChoiceId;
            return (
              <Pressable
                key={choice.id}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
                accessibilityLabel={choice.text}
                onPress={() => onSelectChoice(choice.id)}>
                <View
                  style={[
                    styles.choice,
                    {
                      backgroundColor: selected ? theme.selected : theme.background,
                      borderColor: selected ? theme.primary : theme.border,
                    },
                  ]}>
                  <View
                    style={[
                      styles.radio,
                      { borderColor: selected ? theme.primary : theme.ring },
                    ]}>
                    {selected ? (
                      <View style={[styles.radioDot, { backgroundColor: theme.primary }]} />
                    ) : null}
                  </View>
                  <ThemedText type="label" style={styles.choiceText}>
                    {choice.text}
                  </ThemedText>
                </View>
              </Pressable>
            );
          })}
        </View>
      ) : (
        <View style={styles.shortAnswer}>
          <Input
            value={draftText}
            onChangeText={onChangeDraftText}
            placeholder={t('practice.answerPlaceholder')}
            multiline
            maxLength={question.maxLength ?? undefined}
            accessibilityLabel={t('practice.answerLabel')}
          />
          <Button
            label={t('practice.saveAnswer')}
            size="sm"
            disabled={!canSaveText}
            onPress={onSaveText}
            style={styles.selfStart}
          />
        </View>
      )}

      <AnswerStatusRow answer={answer} onRetry={onRetry} />
    </Card>
  );
};

const styles = StyleSheet.create({
  card: {
    gap: spacing.md,
    padding: spacing.lg,
  },
  choices: {
    gap: spacing.sm,
  },
  choice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: 44,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radii.md,
    borderWidth: 1,
  },
  choiceText: {
    flex: 1,
  },
  radio: {
    width: 18,
    height: 18,
    borderRadius: radii.full,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioDot: {
    width: 8,
    height: 8,
    borderRadius: radii.full,
  },
  shortAnswer: {
    gap: spacing.sm,
  },
  selfStart: {
    alignSelf: 'flex-start',
  },
  statusRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing.sm,
  },
});
