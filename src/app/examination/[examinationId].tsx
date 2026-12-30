import { router, useLocalSearchParams } from 'expo-router';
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
import { useTranslation } from '@/i18n';
import { radii, spacing } from '@/theme';

const ErrorNotice = ({ message }: { message: string }) => {
  const theme = useTheme();
  const { t } = useTranslation('app');
  return (
    <View style={[styles.notice, { backgroundColor: theme.accentRedSoft }]}>
      <Icon name="error" size={18} tintColor={theme.destructive} />
      <View style={styles.noticeCopy}>
        <ThemedText type="labelStrong" style={{ color: theme.destructive }}>
          {t('exam.somethingWrong')}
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
  const { t } = useTranslation('app');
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
          {t('exam.questionProgress', { current: index + 1, total })}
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
            placeholder={t('exam.answerPlaceholder')}
            placeholderTextColor={theme.mutedForeground}
            accessibilityLabel={t('exam.answerLabel')}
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
            label={t('exam.saveAnswer')}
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
              {t('exam.selectAll')}
            </ThemedText>
          ) : null}
        </View>
      )}

      <View style={styles.saveRow}>
        {stored === undefined ? (
          <ThemedText type="caption" themeColor="mutedForeground">
            {t('exam.notAnswered')}
          </ThemedText>
        ) : (
          <SaveStateBadge state={stored.saveState} />
        )}
        {stored?.saveState === 'failed' ? (
          <Button
            label={t('exam.retry')}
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
  const { t } = useTranslation('app');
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
            accessibilityLabel={
              answered
                ? t('exam.questionNavAnswered', { n: index + 1 })
                : t('exam.questionNavLabel', { n: index + 1 })
            }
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
                        : theme.accentGreen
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
  const { t } = useTranslation('app');
  const meta =
    examination.durationMinutes === null
      ? t('exam.headerMetaUntimed', { n: examination.questionCount })
      : t('exam.headerMeta', {
          n: examination.questionCount,
          minutes: examination.durationMinutes,
        });

  return (
    <View style={styles.stack}>
      <PageHeader
        title={examination.title}
        description={examination.description ?? meta}
        icon="assignment"
      />

      {examination.instructions === null ? null : (
        <Card style={styles.sectionCard}>
          <ThemedText type="subheading">{t('exam.instructions')}</ThemedText>
          <ThemedText type="label">{examination.instructions}</ThemedText>
        </Card>
      )}

      <Card style={styles.sectionCard}>
        <View style={styles.sectionTitleRow}>
          <Icon name="timer" size={18} tintColor={theme.foreground} />
          <ThemedText type="subheading">{t('exam.offlineTitle')}</ThemedText>
        </View>
        <ThemedText type="label" themeColor="mutedForeground">
          {examination.configuration.offlineAnswering === 'allowed'
            ? t('exam.offlineAllowed')
            : t('exam.offlineForbidden')}
        </ThemedText>
      </Card>

      {runtime.error === null ? null : <ErrorNotice message={runtime.error} />}
      {runtime.notice === null ? null : <Notice message={runtime.notice} />}

      {examination.availability !== 'available' ? (
        <StatusMessage
          title={t('exam.notOpenTitle')}
          detail={t('exam.notOpenDetail')}
        />
      ) : (
        <Button
          label={runtime.busy ? t('exam.starting') : t('exam.startAttempt')}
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
  const { t } = useTranslation('app');

  return (
    <View style={styles.stack}>
      <AttemptTimer remaining={runtime.remaining} connectionLost={offline} />

      {answerDisabled ? (
        <StatusMessage title={t('exam.pausedTitle')} detail={t('exam.pausedDetail')} />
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
        <StatusMessage title={t('exam.noQuestions')} />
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
          label={t('exam.previous')}
          variant="secondary"
          disabled={safeIndex === 0}
          onPress={() => setActiveIndex(Math.max(0, safeIndex - 1))}
        />
        <Button
          label={t('exam.next')}
          variant="secondary"
          disabled={safeIndex >= questions.length - 1}
          onPress={() => setActiveIndex(Math.min(questions.length - 1, safeIndex + 1))}
        />
      </View>

      <Button
        label={t('exam.reviewSubmit')}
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
  const { t } = useTranslation('app');
  const unanswered = questions.filter((question) =>
    isAnswerEmpty(runtime.answers[question.id]?.answer ?? null),
  ).length;

  return (
    <View style={styles.stack}>
      <PageHeader title={t('exam.submitTitle')} icon="checkCircle" />
      <Card style={styles.sectionCard}>
        <ThemedText type="label" themeColor="mutedForeground">
          {unanswered === 0
            ? t('exam.allAnswered')
            : t('exam.unanswered', { n: unanswered })}
          {t('exam.submitNote')}
        </ThemedText>
        {runtime.remaining === null ? null : (
          <ThemedText type="labelStrong">
            {t('exam.serverTimeLeft', { time: runtime.remaining.label })}
          </ThemedText>
        )}
      </Card>
      {runtime.error === null ? null : <ErrorNotice message={runtime.error} />}
      {runtime.notice === null ? null : <Notice message={runtime.notice} />}
      <View style={styles.navRow}>
        <Button label={t('exam.keepAnswering')} variant="secondary" onPress={runtime.cancelSubmit} />
        <Button
          label={runtime.busy ? t('exam.submitting') : t('exam.submitNow')}
          loading={runtime.busy}
          onPress={() => void runtime.confirmSubmit()}
        />
      </View>
    </View>
  );
};

const SubmissionPendingView = ({ runtime }: { runtime: AttemptRuntime }) => {
  const { t } = useTranslation('app');
  return (
    <View style={styles.stack}>
      <StatusMessage title={t('exam.pendingTitle')} detail={t('exam.pendingDetail')} />
      {runtime.error === null ? null : <ErrorNotice message={runtime.error} />}
      {runtime.notice === null ? null : <Notice message={runtime.notice} />}
      <Button
        label={runtime.busy ? t('exam.checking') : t('exam.retrySubmit')}
        loading={runtime.busy}
        fullWidth
        onPress={() => void runtime.retrySubmit()}
      />
    </View>
  );
};

const ExpiredView = ({ runtime }: { runtime: AttemptRuntime }) => {
  const { t } = useTranslation('app');
  return (
    <View style={styles.stack}>
      <StatusMessage
        title={t('exam.expiredTitle')}
        detail={runtime.error ?? t('exam.expiredDetail')}
      />
      {runtime.attempt === null ? null : (
        <Button
          label={t('exam.seeResult')}
          variant="outline"
          onPress={() =>
            router.push({
              pathname: '/examination/result/[attemptId]',
              params: { attemptId: runtime.attempt!.id },
            })
          }
          style={styles.selfStart}
        />
      )}
    </View>
  );
};

const AttemptBody = ({ examination }: { examination: ExaminationDetail }) => {
  const runtime = useAttemptRuntime(examination);
  const { t } = useTranslation('app');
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
        title={t('exam.recoveringTitle')}
        detail={t('exam.recoveringDetail')}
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
      return <StatusMessage title={t('exam.openingResult')} />;
    case 'CONNECTION_INTERRUPTED':
    case 'IN_PROGRESS':
      return <AttemptView questions={questions} runtime={runtime} />;
  }
};

const ExaminationScreen = () => {
  const { examinationId } = useLocalSearchParams<{ examinationId: string }>();
  const examination = useExamination(examinationId);
  const { t } = useTranslation('app');

  return (
    <Screen>
      <RemoteStateView
        state={examination.state}
        onRetry={examination.reload}
        emptyMessage={t('exam.notAvailable')}>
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
