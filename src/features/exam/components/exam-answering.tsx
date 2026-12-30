import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { PaperDesk } from '@/features/drawing/components/paper-desk';
import type { HandwritingBook } from '@/features/drawing/handwriting-book';
import { ThemedText } from '@/components/themed-text';
import { Button, Icon } from '@/components/ui';
import { useTheme } from '@/hooks/use-theme';
import { useTranslation } from '@/i18n';
import { radii, spacing } from '@/theme';

import { choiceButtonLabel } from '../format';
import { useExamTimer } from '../hooks';
import type { QuestionStatus } from '../state';
import type { ExamQuestion } from '../types';
import { QuestionPickerModal } from './question-picker-modal';
import { SubmitConfirmModal } from './submit-confirm-modal';

export type ExamAnsweringProps = {
  book: HandwritingBook;
  title: string;
  note?: string;
  question: ExamQuestion;
  currentIndex: number;
  totalQuestions: number;
  statuses: readonly QuestionStatus[];
  hasTimeLimit: boolean;
  timeLimitMinutes: number | null;
  startedAt?: string | null;
  clockOffsetMs?: number | null;
  selectedAnswer?: string;
  isSubmitting: boolean;
  submitFailed: boolean;
  answersNotSaved: boolean;
  isTimeUp: boolean;
  isStarred: boolean;
  confirmOpen: boolean;
  onSelectChoice: (choice: string) => void;
  onPrevious: () => void;
  onNext: () => void;
  onGoToQuestion: (index: number) => void;
  onRequestSubmit: () => void;
  onConfirmSubmit: () => void;
  onCancelSubmit: () => void;
  onRetrySubmit: () => void;
  onToggleStar: () => void;
};

const RunningClock = ({
  timeLimitMinutes,
  startedAt,
  clockOffsetMs,
}: {
  timeLimitMinutes: number | null;
  startedAt?: string | null;
  clockOffsetMs?: number | null;
}) => {
  const { t } = useTranslation('answering');
  const theme = useTheme();
  const timer = useExamTimer({ timeLimitMinutes, startedAt, clockOffsetMs });
  const lowTime = timer.hasTimeLimit && timer.remainingSeconds < 60;

  return (
    <View
      accessible
      accessibilityLabel={`${t('timeLeft')} ${timer.formattedRemaining}`}
      style={styles.clock}>
      <Icon name="timer" size={18} tintColor={lowTime ? theme.destructive : theme.foreground} />
      <ThemedText
        type="labelStrong"
        style={[styles.clockText, { color: lowTime ? theme.destructive : theme.foreground }]}>
        {timer.formattedRemaining}
      </ThemedText>
    </View>
  );
};

/** Isolated one-second countdown so ticking never re-renders the paper screen. */
const ExamClock = ({
  hasTimeLimit,
  timeLimitMinutes,
  startedAt,
  clockOffsetMs,
}: {
  hasTimeLimit: boolean;
  timeLimitMinutes: number | null;
  startedAt?: string | null;
  clockOffsetMs?: number | null;
}) => {
  if (!hasTimeLimit) return <View style={styles.clock} />;
  return (
    <RunningClock
      timeLimitMinutes={timeLimitMinutes}
      startedAt={startedAt}
      clockOffsetMs={clockOffsetMs}
    />
  );
};

/**
 * Touch-first exam answering screen, modelled on the web `ExamPaperAnswering`:
 * the question is answered on the paper desk (handwriting book) and the answer
 * itself is picked in the bottom bar. A bottom sheet lists every question with
 * its answered / skipped / unseen state and carries the submit action.
 */
export const ExamAnswering = ({
  book,
  title,
  note,
  question,
  currentIndex,
  totalQuestions,
  statuses,
  hasTimeLimit,
  timeLimitMinutes,
  startedAt,
  clockOffsetMs,
  selectedAnswer,
  isSubmitting,
  submitFailed,
  answersNotSaved,
  isTimeUp,
  isStarred,
  confirmOpen,
  onSelectChoice,
  onPrevious,
  onNext,
  onGoToQuestion,
  onRequestSubmit,
  onConfirmSubmit,
  onCancelSubmit,
  onRetrySubmit,
  onToggleStar,
}: ExamAnsweringProps) => {
  const { t } = useTranslation('answering');
  const { t: tExam } = useTranslation('exam');
  const { t: tApp } = useTranslation('app');
  const theme = useTheme();
  const [pickerOpen, setPickerOpen] = useState(false);

  const locked = isSubmitting || isTimeUp;
  const isLast = currentIndex >= totalQuestions - 1;
  const place = t('questionFrom', { current: currentIndex + 1, total: totalQuestions });
  const unanswered = statuses.flatMap((status, i) =>
    status === 'answered' ? [] : [i + 1],
  );

  return (
    <SafeAreaView
      edges={['top', 'bottom']}
      style={[styles.root, { backgroundColor: theme.app }]}>
      {/* Top bar: timer + star + position chip */}
      <View
        style={[
          styles.topBar,
          { backgroundColor: theme.nav, borderBottomColor: theme.navBorder },
        ]}>
        <ExamClock
          hasTimeLimit={hasTimeLimit}
          timeLimitMinutes={timeLimitMinutes}
          startedAt={startedAt}
          clockOffsetMs={clockOffsetMs}
        />

        <View style={styles.topActions}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={tExam(isStarred ? 'unstarQuestion' : 'starQuestion')}
            accessibilityState={{ selected: isStarred }}
            onPress={onToggleStar}
            hitSlop={8}
            style={({ pressed }) => [styles.iconButton, pressed && styles.pressed]}>
            <Icon
              name={isStarred ? 'star' : 'starOutline'}
              size={22}
              tintColor={isStarred ? theme.starIcon : theme.mutedForeground}
            />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${place} · ${pickerOpen ? t('closeGrid') : t('openGrid')}`}
            accessibilityState={{ expanded: pickerOpen }}
            onPress={() => setPickerOpen(true)}
            style={({ pressed }) => [
              styles.positionChip,
              { backgroundColor: theme.card, borderColor: theme.lineStrong },
              pressed && styles.pressed,
            ]}>
            <ThemedText type="labelStrong">{place}</ThemedText>
            <Icon name="chevronDown" size={16} tintColor={theme.foreground} />
          </Pressable>
        </View>
      </View>

      {/* Title row */}
      <View
        style={[
          styles.titleRow,
          { backgroundColor: theme.nav, borderBottomColor: theme.line },
        ]}>
        <ThemedText
          type="label"
          themeColor="mutedForeground"
          numberOfLines={1}
          style={styles.title}>
          {title}
          {note ? ` · ${note}` : ''}
        </ThemedText>
        {answersNotSaved ? (
          <View style={styles.notSaved} accessibilityLiveRegion="polite">
            <Icon name="cloudOff" size={14} tintColor={theme.destructive} />
            <ThemedText
              type="caption"
              numberOfLines={1}
              style={{ color: theme.destructive }}>
              {t('paper.save.error')}
            </ThemedText>
          </View>
        ) : null}
      </View>

      {/* Paper desk */}
      <View style={styles.desk}>
        <PaperDesk book={book} question={question} answersNotSaved={answersNotSaved} />
      </View>

      {/* Submit state banners */}
      {isTimeUp ? (
        <View
          style={[
            styles.banner,
            { backgroundColor: theme.star, borderTopColor: theme.starBorder },
          ]}>
          <View style={styles.bannerText}>
            <ThemedText type="labelStrong">{tExam('timeout.title')}</ThemedText>
            <ThemedText type="caption" themeColor="mutedForeground">
              {isSubmitting
                ? t('submitting')
                : submitFailed
                  ? t('submitFailed')
                  : tExam('timeout.description')}
            </ThemedText>
          </View>
          {submitFailed && !isSubmitting ? (
            <Button
              label={tExam('timeout.submit')}
              size="sm"
              onPress={onRetrySubmit}
            />
          ) : null}
        </View>
      ) : submitFailed ? (
        <View
          accessibilityRole="alert"
          style={[
            styles.banner,
            { backgroundColor: theme.accentRedSoft, borderTopColor: theme.wrongBorder },
          ]}>
          <ThemedText type="label" style={[styles.bannerText, { color: theme.destructive }]}>
            {t('submitFailed')}
          </ThemedText>
          <Button
            label={tApp('common.tryAgain')}
            size="sm"
            variant="outline"
            onPress={onRetrySubmit}
          />
        </View>
      ) : null}

      {/* Bottom: answer choices + navigation */}
      <View
        style={[
          styles.footer,
          { backgroundColor: theme.nav, borderTopColor: theme.line },
        ]}>
        {question.choices.length > 0 ? (
          <View
            accessibilityRole="radiogroup"
            accessibilityLabel={t('paper.answers')}
            style={styles.choiceBar}>
            <ThemedText
              type="labelStrong"
              themeColor="mutedForeground"
              style={styles.choiceLabel}>
              {t('paper.answerLabel')}
            </ThemedText>
            {question.choices.map((choice, i) => {
              const selected = selectedAnswer === choice;
              const label = choiceButtonLabel(choice, i, question.choices);
              return (
                <Pressable
                  key={`${i}-${choice}`}
                  accessibilityRole="radio"
                  accessibilityLabel={t('paper.answer', { n: i + 1 })}
                  accessibilityState={{ selected, checked: selected, disabled: locked }}
                  disabled={locked}
                  onPress={() => onSelectChoice(choice)}
                  style={({ pressed }) => [
                    styles.choice,
                    {
                      backgroundColor: selected ? theme.primary : theme.card,
                      borderColor: selected ? theme.primary : theme.lineStrong,
                    },
                    pressed && !locked && styles.pressed,
                    locked && !selected && styles.locked,
                  ]}>
                  <ThemedText
                    type="labelStrong"
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    style={[
                      styles.choiceText,
                      { color: selected ? theme.primaryForeground : theme.foreground },
                    ]}>
                    {label}
                  </ThemedText>
                </Pressable>
              );
            })}
          </View>
        ) : null}

        <View style={styles.footerButtons}>
          {currentIndex > 0 ? (
            <Button
              label={`‹ ${t('questionNumber', { n: currentIndex })}`}
              variant="outline"
              onPress={onPrevious}
              disabled={isSubmitting}
              style={styles.previousButton}
            />
          ) : null}
          <Button
            label={
              isLast
                ? isSubmitting
                  ? t('submitting')
                  : t('paper.submitAll')
                : `${t('questionNumber', { n: currentIndex + 2 })} ›`
            }
            onPress={isLast ? onRequestSubmit : onNext}
            disabled={locked}
            loading={isLast && isSubmitting}
            style={styles.primaryButton}
          />
        </View>
      </View>

      <QuestionPickerModal
        visible={pickerOpen}
        statuses={statuses}
        currentIndex={currentIndex}
        isSubmitting={isSubmitting}
        onClose={() => setPickerOpen(false)}
        onGoToQuestion={(index) => {
          setPickerOpen(false);
          onGoToQuestion(index);
        }}
        onSubmit={() => {
          setPickerOpen(false);
          onRequestSubmit();
        }}
      />

      <SubmitConfirmModal
        visible={confirmOpen}
        totalQuestions={totalQuestions}
        unanswered={unanswered}
        isSubmitting={isSubmitting}
        onStay={onCancelSubmit}
        onGo={onConfirmSubmit}
      />
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    minHeight: 52,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.xs,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  clock: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    minHeight: 36,
  },
  clockText: {
    fontSize: 20,
    lineHeight: 26,
    fontVariant: ['tabular-nums'],
  },
  topActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    flexShrink: 1,
  },
  iconButton: {
    width: 40,
    height: 40,
    borderRadius: radii.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  positionChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xxs,
    minHeight: 40,
    paddingHorizontal: spacing.md,
    borderRadius: radii.full,
    borderWidth: 1,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: 36,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.xs,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  title: {
    flex: 1,
  },
  notSaved: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xxs,
    flexShrink: 0,
    maxWidth: '55%',
  },
  desk: {
    flex: 1,
    minHeight: 0,
  },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderTopWidth: 1,
  },
  bannerText: {
    flex: 1,
    gap: 2,
  },
  footer: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingBottom: spacing.xs,
  },
  choiceBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: 60,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
  },
  choiceLabel: {
    marginRight: spacing.xxs,
  },
  choice: {
    flex: 1,
    minWidth: 0,
    minHeight: 46,
    borderRadius: radii.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.xs,
  },
  choiceText: {
    fontSize: 16,
  },
  footerButtons: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.xl,
    paddingBottom: spacing.xs,
    paddingTop: spacing.xxs,
  },
  previousButton: {
    flexShrink: 0,
    minHeight: 48,
  },
  primaryButton: {
    flex: 1,
    minHeight: 50,
  },
  pressed: {
    opacity: 0.75,
  },
  locked: {
    opacity: 0.5,
  },
});
