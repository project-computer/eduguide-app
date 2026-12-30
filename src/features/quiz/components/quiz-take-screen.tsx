import { Image } from 'expo-image';
import { router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  Icon,
  Spinner,
} from '@/components/ui';
import { useSession } from '@/features/auth/session-context';
import { RemoteStateView } from '@/features/learning/components/remote-state-view';
import { useTheme } from '@/hooks/use-theme';
import { useTranslation } from '@/i18n';
import { radii, spacing } from '@/theme';
import type { ThemeColors } from '@/theme/tokens';

import { useQuiz } from '../hooks/useQuiz';
import type { RoundOutcome } from '../round/send-round';
import { nextIndex } from '../state';
import type { Quiz, QuizQuestion } from '../types';

type AnsweringOption = {
  id: number;
  letter: string;
  text: string;
  value: string;
};

const buildOptions = (
  question: QuizQuestion,
  t: (key: string) => string,
): AnsweringOption[] => {
  if (question.questionType === 'TRUE_FALSE') {
    return [
      { id: 1, letter: '', text: t('true'), value: 'true' },
      { id: 2, letter: '', text: t('false'), value: 'false' },
    ];
  }
  return question.choices.map((choice, index) => ({
    id: index + 1,
    letter: String.fromCharCode(65 + index),
    text: choice,
    value: choice,
  }));
};

const optionResult = (
  option: AnsweringOption,
  selected: string | null,
  isChecking: boolean,
  correctAnswer: string,
): 'correct' | 'wrong' | null => {
  if (!isChecking) return null;
  const normalized = option.value.trim().toLowerCase();
  const correct = correctAnswer.trim().toLowerCase();
  if (normalized === correct) return 'correct';
  if (selected === option.value) return 'wrong';
  return null;
};

const OptionButton = ({
  option,
  pair,
  selected,
  isChecking,
  correctAnswer,
  onSelect,
}: {
  option: AnsweringOption;
  pair: boolean;
  selected: boolean;
  isChecking: boolean;
  correctAnswer: string;
  onSelect: () => void;
}) => {
  const theme = useTheme();
  const result = optionResult(option, selected ? option.value : null, isChecking, correctAnswer);
  const palette =
    result === 'correct'
      ? { background: theme.done, border: theme.solved, text: theme.doneForeground }
      : result === 'wrong'
        ? { background: theme.wrong, border: theme.destructive, text: theme.wrongForeground }
        : selected
          ? { background: theme.tint, border: theme.primary, text: theme.primary }
          : { background: theme.card, border: theme.line, text: theme.foreground };

  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ selected, checked: selected, disabled: isChecking }}
      disabled={isChecking}
      onPress={onSelect}
      style={({ pressed }) => [
        styles.option,
        pair ? styles.optionPair : styles.optionList,
        {
          backgroundColor: palette.background,
          borderColor: palette.border,
          opacity: pressed && !isChecking ? 0.85 : 1,
        },
      ]}>
      {pair ? null : (
        <View style={[styles.letterChip, { backgroundColor: theme.muted }]}>
          <ThemedText type="labelStrong" themeColor="mutedForeground">
            {option.letter}
          </ThemedText>
        </View>
      )}
      <ThemedText
        type={pair ? 'subheading' : 'labelStrong'}
        style={[pair ? styles.pairText : styles.flex, { color: palette.text }]}>
        {option.text}
      </ThemedText>
      {result === null ? null : (
        <Icon
          name={result === 'correct' ? 'checkCircle' : 'close'}
          size={20}
          tintColor={palette.text}
        />
      )}
    </Pressable>
  );
};

const FeedbackCard = ({
  isCorrect,
  explanation,
  answerText,
}: {
  isCorrect: boolean;
  explanation: string;
  answerText: string;
}) => {
  const theme = useTheme();
  const { t } = useTranslation('answering');
  const palette = isCorrect
    ? { background: theme.done, border: theme.doneBorder, text: theme.doneForeground }
    : { background: theme.wrong, border: theme.wrongBorder, text: theme.wrongForeground };
  return (
    <View style={[styles.feedback, { backgroundColor: palette.background, borderColor: palette.border }]}>
      <ThemedText type="heading" style={{ color: palette.text }}>
        {t(isCorrect ? 'tf.right' : 'tf.notRight')}
      </ThemedText>
      {isCorrect ? null : (
        <ThemedText type="labelStrong" style={{ color: theme.foreground }}>
          {t('tf.answerIs', { answer: answerText })}
        </ThemedText>
      )}
      {explanation.length > 0 ? (
        <ThemedText type="body">{explanation}</ThemedText>
      ) : null}
    </View>
  );
};

const QuestionImage = ({ uri }: { uri: string }) => (
  <Image
    source={{ uri }}
    style={styles.questionImage}
    contentFit="contain"
    accessibilityLabel="question image"
  />
);

type AnsweringProps = {
  quiz: Quiz;
  index: number;
  mastered: ReadonlySet<number>;
  question: QuizQuestion;
  selectedAnswer: string | null;
  isChecking: boolean;
  isCorrect: boolean | null;
  showExplanation: boolean;
  isAllMastered: boolean;
  onSelect: (answer: string) => void;
  onNext: () => void;
};

const AnsweringView = ({
  quiz,
  index,
  mastered,
  question,
  selectedAnswer,
  isChecking,
  isCorrect,
  showExplanation,
  isAllMastered,
  onSelect,
  onNext,
}: AnsweringProps) => {
  const theme = useTheme();
  const { t } = useTranslation('answering');
  const options = buildOptions(question, t);
  const pair = options.length === 2;
  const correctAnswer = Array.isArray(question.correctAnswer)
    ? question.correctAnswer[0] ?? ''
    : question.correctAnswer ?? '';
  const correctOption = options.find(
    (option) => option.value.trim().toLowerCase() === correctAnswer.trim().toLowerCase(),
  );
  const total = quiz.questions.length;
  const next = nextIndex(index, mastered, total);

  const nextLabel =
    isChecking && isAllMastered
      ? t('seeResult')
      : isChecking
        ? `${t('questionNumber', { n: next + 1 })} >`
        : t('check');

  return (
    <View style={styles.flex}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled">
        <View style={styles.inner}>
          <View style={[styles.badge, { backgroundColor: theme.locked, borderColor: theme.line }]}>
            <ThemedText type="caption" themeColor="soft">
              {t('questionFrom', { current: index + 1, total })}
            </ThemedText>
          </View>

          <View style={styles.segments} accessibilityLabel={t('questionFrom', { current: index + 1, total })}>
            {Array.from({ length: total }, (_, i) => (
              <View
                key={i}
                style={[
                  styles.segment,
                  {
                    backgroundColor: mastered.has(i)
                      ? theme.primary
                      : i === index
                        ? theme.tintBorder
                        : theme.line,
                  },
                ]}
              />
            ))}
          </View>

          <ThemedText type="caption" themeColor="soft" numberOfLines={1}>
            {t('tf.kicker', { name: quiz.title })}
          </ThemedText>

          <View style={[styles.questionCard, { backgroundColor: theme.card, borderColor: theme.line }]}>
            {question.content.length > 0 ? (
              <ThemedText type="subheading" style={styles.questionText}>
                {question.content}
              </ThemedText>
            ) : null}
            {question.imageUrl ? <QuestionImage uri={question.imageUrl} /> : null}
          </View>

          <View style={[styles.options, pair ? styles.optionsPair : styles.optionsList]}>
            {options.map((option) => (
              <OptionButton
                key={option.id}
                option={option}
                pair={pair}
                selected={selectedAnswer === option.value}
                isChecking={isChecking}
                correctAnswer={correctAnswer}
                onSelect={() => onSelect(option.value)}
              />
            ))}
          </View>

          {showExplanation && isCorrect !== null ? (
            <FeedbackCard
              isCorrect={isCorrect}
              explanation={question.explanation}
              answerText={correctOption?.text ?? correctAnswer}
            />
          ) : null}
        </View>
      </ScrollView>

      <View style={[styles.footer, { backgroundColor: theme.background, borderTopColor: theme.line }]}>
        <View style={styles.footerInner}>
          <Button
            label={nextLabel}
            size="lg"
            fullWidth
            disabled={!isChecking && !selectedAnswer}
            onPress={onNext}
          />
        </View>
      </View>
    </View>
  );
};

const WAITING_KEYS = {
  saving: 'tf.saving',
  retrying: 'tf.notSaved',
  refused: 'tf.resultUnknown',
} as const;

const EndView = ({
  title,
  score,
  attempts,
  outcome,
  onRetry,
}: {
  title: string;
  score: number;
  attempts: number;
  outcome: RoundOutcome | null;
  onRetry: () => void;
}) => {
  const theme = useTheme();
  const { t } = useTranslation('answering');
  const { t: tCommon } = useTranslation('common');
  const name = title || t('tf.thisTopic');
  const status = outcome?.status ?? 'saving';
  const ok = outcome?.result?.passed === true;
  const tone = status !== 'saved' ? theme.soft : ok ? theme.doneForeground : theme.wrongForeground;
  const verdict =
    status !== 'saved'
      ? t(WAITING_KEYS[status])
      : ok
        ? t('tf.passed', { name })
        : t('tf.notPassed');
  const showAgain = status === 'saved' || status === 'refused';

  return (
    <ScrollView contentContainerStyle={styles.scrollContent}>
      <View style={styles.inner}>
        <View style={[styles.badge, { backgroundColor: theme.locked, borderColor: theme.line }]}>
          <ThemedText type="caption" themeColor="soft">
            {t('tf.done')}
          </ThemedText>
        </View>
        <Card style={styles.endCard}>
          <ThemedText type="label" themeColor="soft" style={styles.center}>
            {t('tf.of', { name })}
          </ThemedText>
          <ThemedText style={[styles.bigScore, { color: tone }]}>
            {score} / {attempts}
          </ThemedText>
          <ThemedText type="labelStrong" style={[styles.center, { color: tone }]}>
            {verdict}
          </ThemedText>
          {attempts > score ? (
            <ThemedText type="caption" themeColor="soft" style={styles.center}>
              {t('tf.attempts', { score, attempts })}
            </ThemedText>
          ) : null}
        </Card>

        {showAgain ? (
          <Button label={t('tf.again', { name })} size="lg" fullWidth onPress={onRetry} />
        ) : (
          <Spinner label={t(status === 'retrying' ? 'tf.notSaved' : 'tf.saving')} />
        )}
        <Button
          label={tCommon('common.back')}
          variant="outline"
          fullWidth
          onPress={() => router.back()}
        />
      </View>
    </ScrollView>
  );
};

const takeStyles = StyleSheet.create({
  container: {
    flex: 1,
  },
  signedOutCard: {
    padding: spacing.lg,
    gap: spacing.sm,
  },
});

export const QuizTakeScreen = ({ quizId }: { quizId: string }) => {
  const theme = useTheme();
  const { t } = useTranslation('answering');
  const { t: tCommon } = useTranslation('common');
  const { t: tQuiz } = useTranslation('quiz');
  const { state: sessionState } = useSession();
  const {
    remote,
    reload,
    quiz,
    state,
    actions,
    stats,
    isAllMastered,
    showResults,
    handleNext,
    handleRetry,
    outcome,
  } = useQuiz(quizId);

  if (sessionState.status === 'loading') {
    return (
      <SafeAreaView style={[takeStyles.container, { backgroundColor: theme.background }]}>
        <View style={styles.statePadding}>
          <Spinner label={tCommon('common.loading')} />
        </View>
      </SafeAreaView>
    );
  }

  if (sessionState.status === 'error') {
    return (
      <SafeAreaView style={[takeStyles.container, { backgroundColor: theme.background }]}>
        <View style={styles.statePadding}>
          <ErrorState title={tCommon('common.error')} message={sessionState.message} />
        </View>
      </SafeAreaView>
    );
  }

  if (sessionState.status !== 'ready') {
    return (
      <SafeAreaView style={[takeStyles.container, { backgroundColor: theme.background }]}>
        <View style={styles.statePadding}>
          <Card style={takeStyles.signedOutCard}>
            <EmptyState
              icon={<Icon name="lock" size={40} tintColor={theme.mutedForeground} />}
              title={tCommon('error.unauthorized')}
            />
            <Button
              label={tCommon('auth.login')}
              fullWidth
              onPress={() => router.push('/sign-in' as never)}
            />
          </Card>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView
      style={[takeStyles.container, { backgroundColor: theme.background }]}
      edges={['bottom']}>
      <RemoteStateView
        state={remote}
        onRetry={reload}
        emptyMessage={tCommon('common.noContent')}>
        {(loadedQuiz) => {
          if (loadedQuiz.questions.length === 0) {
            return (
              <View style={styles.statePadding}>
                <ErrorState
                  title={tQuiz('Quiz.noQuestionsTitle')}
                  message={tQuiz('Quiz.noQuestionsDescription')}
                  onRetry={reload}
                />
              </View>
            );
          }
          if (showResults) {
            return (
              <EndView
                title={loadedQuiz.title}
                score={stats.score}
                attempts={stats.totalAttempts}
                outcome={outcome}
                onRetry={handleRetry}
              />
            );
          }
          const currentQuestion = loadedQuiz.questions[state.currentQuestionIndex];
          if (!currentQuestion) {
            return (
              <View style={styles.statePadding}>
                <ErrorState
                  title={tQuiz('Quiz.questionNotFoundTitle')}
                  message={tQuiz('Quiz.questionNotFoundDescription')}
                />
              </View>
            );
          }
          return (
            <AnsweringView
              quiz={loadedQuiz}
              index={state.currentQuestionIndex}
              mastered={state.masteredQuestions}
              question={currentQuestion}
              selectedAnswer={state.selectedAnswer}
              isChecking={state.isChecking}
              isCorrect={state.isCorrect}
              showExplanation={state.showExplanation}
              isAllMastered={isAllMastered}
              onSelect={actions.selectAnswer}
              onNext={handleNext}
            />
          );
        }}
      </RemoteStateView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  center: {
    textAlign: 'center',
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.lg,
    paddingBottom: spacing.xxl,
  },
  inner: {
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
    gap: spacing.md,
  },
  badge: {
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderRadius: radii.full,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xxs,
  },
  segments: {
    flexDirection: 'row',
    gap: 6,
  },
  segment: {
    flex: 1,
    height: 6,
    borderRadius: radii.full,
  },
  questionCard: {
    borderWidth: 1,
    borderRadius: radii.lg,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.xl,
    gap: spacing.md,
  },
  questionText: {
    lineHeight: 28,
  },
  questionImage: {
    width: '100%',
    height: 200,
    borderRadius: radii.md,
  },
  options: {
    gap: spacing.sm,
  },
  optionsPair: {
    flexDirection: 'row',
  },
  optionsList: {
    flexDirection: 'column',
  },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderWidth: 2,
    borderRadius: radii.lg,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  optionPair: {
    flex: 1,
    minHeight: 84,
    justifyContent: 'center',
    gap: spacing.xs,
  },
  optionList: {
    minHeight: 56,
  },
  pairText: {
    textAlign: 'center',
    fontSize: 22,
    lineHeight: 28,
  },
  letterChip: {
    width: 32,
    height: 32,
    borderRadius: radii.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  feedback: {
    borderWidth: 1,
    borderRadius: radii.lg,
    padding: spacing.md,
    gap: spacing.xs,
  },
  footer: {
    borderTopWidth: 1,
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.md,
    paddingBottom: spacing.md,
  },
  footerInner: {
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
  },
  endCard: {
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.xxl,
  },
  bigScore: {
    fontSize: 44,
    lineHeight: 52,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  statePadding: {
    flex: 1,
    padding: spacing.xl,
    justifyContent: 'center',
  },
});
