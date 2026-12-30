import { router } from 'expo-router';
import { useState } from 'react';
import { Linking, Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  Icon,
  ProgressBar,
  Screen,
  Spinner,
} from '@/components/ui';
import { useSession } from '@/features/auth/session-context';
import { HandwritingViewer } from '@/features/drawing/components/handwriting-viewer';
import { describeError } from '@/features/learning/api/client';
import { useTheme } from '@/hooks/use-theme';
import { useTranslation } from '@/i18n';
import { radii, spacing, type ThemeColors } from '@/theme';
import { openExternalUrl } from '@/utils/open-external';
import { toSafeExternalUrl } from '@/utils/url';

import { requireExamApi } from '../api';
import { ExamAuthBoundary } from '../components/exam-auth-boundary';
import { answerText, formatThaiDate, splitDuration } from '../format';
import {
  useAttemptReviewData,
  useAttemptSolutionsData,
  useExamResultData,
  useHandwritingPages,
  type InkPage,
} from '../hooks';
import type { ExamResultResponse, ReviewQuestion, SolutionItem } from '../types';

export const ExamResultScreen = ({
  attemptId,
  autoSubmitted = false,
}: {
  attemptId: string;
  autoSubmitted?: boolean;
}) => {
  const { t } = useTranslation('mobileExam');
  if (!attemptId) {
    return (
      <Screen>
        <EmptyState title={t('result.resultLoadFailed')} />
      </Screen>
    );
  }
  return (
    <ExamAuthBoundary>
      <ExamResultView key={attemptId} attemptId={attemptId} autoSubmitted={autoSubmitted} />
    </ExamAuthBoundary>
  );
};

const scoreColor = (score: number, theme: ThemeColors): string => {
  if (score >= 70) return theme.doneForeground;
  if (score >= 50) return theme.retryForeground;
  return theme.wrongForeground;
};

const ExamResultView = ({
  attemptId,
  autoSubmitted,
}: {
  attemptId: string;
  autoSubmitted: boolean;
}) => {
  const { t } = useTranslation('mobileExam');
  const { t: tResult } = useTranslation('examResultSection');
  const { t: tExam } = useTranslation('exam');
  const { t: tQuiz } = useTranslation('quizPages');
  const { t: tAnswering } = useTranslation('answering');
  const { t: tSolutions } = useTranslation('solutions');
  const theme = useTheme();
  const { session } = useSession();
  const token = session?.token ?? null;

  const resultRes = useExamResultData(attemptId);
  const reviewRes = useAttemptReviewData(attemptId);
  const solutionsRes = useAttemptSolutionsData(attemptId);
  const inkRes = useHandwritingPages(attemptId);

  // The viewer is keyed by question id so its page stays put if the review
  // list finishes loading after the student opened a page.
  const [openQuestionId, setOpenQuestionId] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [openingFile, setOpeningFile] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);

  const result: ExamResultResponse | null =
    resultRes.state.status === 'ready' ? resultRes.state.data : null;

  if (result === null) {
    const state = resultRes.state;
    return (
      <Screen>
        {state.status === 'loading' ? (
          <Spinner size="large" label={tResult('ExamResultSection.loadingResults')} />
        ) : state.status === 'error' ? (
          <ErrorState
            title={t('common.loadFailed')}
            message={state.message}
            onRetry={resultRes.reload}
            retryLabel={t('common.retry')}
          />
        ) : (
          <EmptyState title={t('result.resultLoadFailed')} />
        )}
      </Screen>
    );
  }

  const reviewQuestions: ReviewQuestion[] =
    reviewRes.state.status === 'ready' ? reviewRes.state.data.questions : [];
  const solutions: SolutionItem[] =
    solutionsRes.state.status === 'ready' ? solutionsRes.state.data.solutions : [];
  const inkPages: InkPage[] = inkRes.state.status === 'ready' ? inkRes.state.data : [];
  const inkByQuestion = new Map(inkPages.map((page) => [page.questionId, page]));

  // Pages for the handwriting viewer: every reviewed question (with its ink,
  // possibly empty) or, when the review is unavailable, the inked pages only.
  const workPages: InkPage[] =
    reviewQuestions.length > 0
      ? reviewQuestions.map((q) => {
          const ink = inkByQuestion.get(q.questionId);
          return {
            questionId: q.questionId,
            number: q.number,
            content: q.content,
            imageUrl: q.imageUrl ?? null,
            choices: q.choices,
            strokes: ink?.strokes ?? [],
            height: ink?.height,
          };
        })
      : inkPages;
  const inkedPages = workPages.filter((page) => page.strokes.length > 0);
  const workIndexByQuestion = new Map(workPages.map((page, index) => [page.questionId, index]));
  const foundOpenIndex =
    openQuestionId === null ? -1 : (workIndexByQuestion.get(openQuestionId) ?? -1);
  const viewerOpenIndex = foundOpenIndex >= 0 ? foundOpenIndex : null;
  const handleViewerOpen = (index: number | null): void => {
    setOpenQuestionId(index === null ? null : (workPages[index]?.questionId ?? null));
  };

  const durationText = (totalSeconds: number): string => {
    const { hours, minutes, seconds } = splitDuration(totalSeconds);
    const parts: string[] = [];
    if (hours > 0) parts.push(t('result.hours', { n: hours }));
    if (minutes > 0 || hours > 0) parts.push(t('result.minutes', { n: minutes }));
    if (seconds > 0 || parts.length === 0) parts.push(t('result.seconds', { n: seconds }));
    return parts.join(' ');
  };

  const passed = typeof result.isPassed === 'boolean' ? result.isPassed : null;
  const answeredCount = result.answers.filter((a) => a.studentAnswer.trim() !== '').length;
  const tone = passed === false ? theme.wrongForeground : passed === true ? theme.doneForeground : scoreColor(result.scorePercentage, theme);

  const stats: { label: string; value: string }[] = [];
  if (result.rank !== undefined) stats.push({ label: t('result.statRank'), value: `#${result.rank}` });
  if (result.percentile !== undefined) {
    stats.push({ label: t('result.statPercentile'), value: `${Math.round(result.percentile)}%` });
  }
  stats.push({ label: t('result.statAverage'), value: `${Math.round(result.averageScore)}%` });
  stats.push({ label: t('result.statAttempts'), value: String(result.totalAttempts) });
  stats.push({ label: t('result.statMean'), value: `${Math.round(result.examMean)}%` });

  const handleOpenFile = async (): Promise<void> => {
    if (!token || openingFile) return;
    setOpeningFile(true);
    setFileError(null);
    try {
      const { downloadUrl } = await requireExamApi().requestDownloadURL(token, attemptId);
      const safeUrl = toSafeExternalUrl(downloadUrl);
      if (safeUrl === null) throw new Error('Invalid download URL');
      await Linking.openURL(safeUrl);
    } catch (error) {
      setFileError(`${t('result.fileOpenFailed')}: ${describeError(error)}`);
    } finally {
      setOpeningFile(false);
    }
  };

  const openExternal = (url: string): void => {
    openExternalUrl(url);
  };

  return (
    <Screen>
      <HandwritingViewer
        pages={workPages}
        openIndex={viewerOpenIndex}
        onOpen={handleViewerOpen}
      />

      {autoSubmitted ? (
        <View
          accessibilityRole="alert"
          style={[styles.note, { backgroundColor: theme.star, borderColor: theme.starBorder }]}>
          <ThemedText type="label" style={{ color: theme.starForeground }}>
            {answeredCount > 0
              ? t('result.autoSubmitted', { n: answeredCount })
              : tAnswering('autoSubmitted.none')}
          </ThemedText>
        </View>
      ) : null}

      {/* Score card */}
      <Card style={styles.scoreCard}>
        <ThemedText
          type="display"
          accessibilityRole="header"
          style={[styles.scoreValue, { color: tone }]}>
          {Math.round(result.scorePercentage)}%
        </ThemedText>
        <ThemedText type="body" themeColor="mutedForeground">
          {tResult('ExamResultSection.overallPerformance')} · {tQuiz('result.score', { correct: result.correctAnswers, total: result.totalQuestions })}
        </ThemedText>
        <ProgressBar
          value={result.scorePercentage}
          fillColor={tone}
          height={10}
          accessibilityLabel={t('result.scoreOf', { correct: result.correctAnswers, total: result.totalQuestions })}
        />
        <View style={styles.badgeRow}>
          {passed !== null ? (
            <Badge variant={passed ? 'success' : 'destructive'}>
              {result.passingScore !== undefined && result.passingScore !== null
                ? t(passed ? 'result.passedWith' : 'result.failedWith', {
                    score: Math.round(result.passingScore),
                  })
                : tExam(passed ? 'result.passed' : 'result.failed')}
            </Badge>
          ) : null}
          {result.performanceLevel ? (
            <Badge variant="secondary">
              {tExam('result.grade', { level: result.performanceLevel })}
            </Badge>
          ) : null}
        </View>
        <View style={styles.metaRow}>
          <View style={styles.metaItem}>
            <Icon name="timer" size={14} tintColor={theme.mutedForeground} />
            <ThemedText type="caption" themeColor="mutedForeground">
              {t('result.timeUsed', { time: durationText(result.timeSpentSeconds) })}
            </ThemedText>
          </View>
          <View style={styles.metaItem}>
            <Icon name="assignment" size={14} tintColor={theme.mutedForeground} />
            <ThemedText type="caption" themeColor="mutedForeground">
              {formatThaiDate(result.completedAt ?? result.startedAt, { withTime: true })}
            </ThemedText>
          </View>
        </View>
      </Card>

      {/* Stats */}
      <View style={styles.statsGrid}>
        {stats.map((stat) => (
          <View
            key={stat.label}
            style={[styles.statTile, { backgroundColor: theme.card, borderColor: theme.border }]}>
            <ThemedText style={styles.statValue}>{stat.value}</ThemedText>
            <ThemedText type="caption" themeColor="mutedForeground">
              {stat.label}
            </ThemedText>
          </View>
        ))}
      </View>

      {/* File submission note */}
      {result.hasFile ? (
        <Card style={[styles.fileCard, { backgroundColor: theme.accentGreenSoft, borderColor: theme.doneBorder }]}>
          <View style={styles.fileText}>
            <ThemedText type="labelStrong" style={{ color: theme.doneForeground }}>
              {t('result.fileNote')}
            </ThemedText>
            {result.fileName ? (
              <ThemedText type="caption" themeColor="mutedForeground" numberOfLines={1}>
                {result.fileName}
              </ThemedText>
            ) : null}
          </View>
          <Button
            label={openingFile ? t('result.openingFile') : t('result.openFile')}
            variant="outline"
            size="sm"
            loading={openingFile}
            onPress={() => {
              void handleOpenFile();
            }}
          />
        </Card>
      ) : (
        <View
          style={[
            styles.note,
            { backgroundColor: theme.accentBlueSoft, borderColor: theme.tintBorder },
          ]}>
          <ThemedText type="label" style={{ color: theme.primary }}>
            {t('result.noFileNote')}
          </ThemedText>
        </View>
      )}
      {fileError ? (
        <ThemedText type="caption" style={{ color: theme.destructive }}>
          {fileError}
        </ThemedText>
      ) : null}

      {/* Actions */}
      <View style={styles.actions}>
        <Button
          label={t('result.retry')}
          onPress={() => router.push(`/exam/${result.quizId}` as never)}
          style={styles.actionButton}
        />
        <Button
          label={t('result.history')}
          variant="outline"
          onPress={() => router.push(`/exam/history/${result.quizId}` as never)}
          style={styles.actionButton}
        />
        <Button
          label={t('result.back')}
          variant="ghost"
          onPress={() => {
            if (router.canGoBack()) router.back();
            else router.replace('/examinations' as never);
          }}
          style={styles.actionButton}
        />
      </View>

      {/* Handwritten work */}
      <View style={styles.section}>
        <ThemedText type="subheading">{t('result.workTitle')}</ThemedText>
        {inkRes.state.status === 'loading' ? (
          <Spinner />
        ) : inkRes.state.status === 'error' ? (
          <View style={styles.inlineError}>
            <ThemedText type="label" style={{ color: theme.destructive }}>
              {t('result.workLoadFailed')}
            </ThemedText>
            <Button label={t('common.retry')} variant="outline" size="sm" onPress={inkRes.reload} />
          </View>
        ) : inkedPages.length === 0 ? (
          <ThemedText type="label" themeColor="mutedForeground">
            {t('result.noWork')}
          </ThemedText>
        ) : (
          <>
            <ThemedText type="caption" themeColor="mutedForeground">
              {t('result.workHint')}
            </ThemedText>
            <View style={styles.workChips}>
              {inkedPages.map((page) => (
                <Pressable
                  key={page.questionId}
                  accessibilityRole="button"
                  accessibilityLabel={tAnswering('paper.reviewTitle', { n: page.number })}
                  onPress={() => setOpenQuestionId(page.questionId)}
                  style={({ pressed }) => [
                    styles.workChip,
                    { backgroundColor: theme.tint, borderColor: theme.tintBorder },
                    pressed && styles.pressed,
                  ]}>
                  <Icon name="edit" size={14} tintColor={theme.primary} />
                  <ThemedText type="labelStrong" style={{ color: theme.primary }}>
                    {tAnswering('questionNumber', { n: page.number })}
                  </ThemedText>
                </Pressable>
              ))}
            </View>
          </>
        )}
      </View>

      {/* Per-question review */}
      <View style={styles.section}>
        <ThemedText type="subheading">{t('result.reviewTitle')}</ThemedText>
        {reviewRes.state.status === 'loading' ? (
          <Spinner />
        ) : reviewRes.state.status === 'error' ? (
          <View style={styles.inlineError}>
            <ThemedText type="label" style={{ color: theme.destructive }}>
              {t('result.reviewLoadFailed')}
            </ThemedText>
            <Button label={t('common.retry')} variant="outline" size="sm" onPress={reviewRes.reload} />
          </View>
        ) : reviewQuestions.length === 0 ? (
          <ThemedText type="label" themeColor="mutedForeground">
            {t('result.reviewEmpty')}
          </ThemedText>
        ) : (
          <>
            <ThemedText type="caption" themeColor="mutedForeground">
              {t('result.reviewHint')}
            </ThemedText>
            <View style={styles.list}>
              {reviewQuestions.map((q) => {
                const expanded = expandedId === q.questionId;
                const right = q.answered && q.isCorrect;
                const none = !q.answered;
                const dotColor = none ? theme.muted : right ? theme.done : theme.wrong;
                const dotIcon = none ? 'remove' : right ? 'check' : 'close';
                const fg = none ? theme.soft : right ? theme.doneForeground : theme.wrongForeground;
                const workIndex = workIndexByQuestion.get(q.questionId) ?? -1;
                return (
                  <View
                    key={q.questionId}
                    style={[styles.reviewCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityState={{ expanded }}
                      onPress={() => setExpandedId(expanded ? null : q.questionId)}
                      style={styles.reviewHeader}>
                      <View style={[styles.dot, { backgroundColor: dotColor }]}>
                        <Icon name={dotIcon} size={14} tintColor={fg} />
                      </View>
                      <View style={styles.reviewHeaderText}>
                        <ThemedText type="labelStrong">
                          {tExam('result.questionLabel', { number: q.number })}
                          {' · '}
                          {right
                            ? tQuiz('result.right')
                            : none
                              ? tQuiz('result.none')
                              : tQuiz('result.wrong', {
                                  mine: answerText(q.studentAnswer, q.choices),
                                  right: answerText(q.correctAnswer, q.choices),
                                })}
                        </ThemedText>
                        <ThemedText type="label" numberOfLines={expanded ? undefined : 2}>
                          {q.content}
                        </ThemedText>
                      </View>
                      <Icon name={expanded ? 'chevronUp' : 'chevronDown'} size={18} tintColor={theme.mutedForeground} />
                    </Pressable>

                    {expanded ? (
                      <View style={styles.reviewBody}>
                        <View style={styles.answerRow}>
                          <ThemedText type="label" themeColor="mutedForeground" style={styles.answerLabel}>
                            {tExam('result.yourAnswer')}
                          </ThemedText>
                          <ThemedText
                            type="labelStrong"
                            style={{ color: none ? theme.mutedForeground : right ? theme.doneForeground : theme.wrongForeground }}>
                            {none ? tExam('result.noAnswer') : answerText(q.studentAnswer, q.choices)}
                          </ThemedText>
                        </View>
                        {q.correctAnswer ? (
                          <View style={styles.answerRow}>
                            <ThemedText type="label" themeColor="mutedForeground" style={styles.answerLabel}>
                              {tExam('result.correctAnswerLabel')}
                            </ThemedText>
                            <ThemedText type="labelStrong" style={{ color: theme.doneForeground }}>
                              {answerText(q.correctAnswer, q.choices)}
                            </ThemedText>
                          </View>
                        ) : null}
                        {q.explanation ? (
                          <View style={styles.explanation}>
                            <ThemedText type="labelStrong">{t('result.explanation')}</ThemedText>
                            <ThemedText type="label" themeColor="mutedForeground">
                              {q.explanation}
                            </ThemedText>
                          </View>
                        ) : null}
                        <View style={styles.reviewActions}>
                          {workIndex >= 0 ? (
                            <Button
                              label={t('result.openWork')}
                              variant="outline"
                              size="sm"
                              onPress={() => setOpenQuestionId(q.questionId)}
                            />
                          ) : null}
                          {q.solutionVideoUrl ? (
                            <Button
                              label={t('result.openVideo')}
                              variant="outline"
                              size="sm"
                              onPress={() => openExternal(q.solutionVideoUrl as string)}
                            />
                          ) : null}
                          {q.solutionFileUrl ? (
                            <Button
                              label={t('result.openSolutionFile')}
                              variant="outline"
                              size="sm"
                              onPress={() => openExternal(q.solutionFileUrl as string)}
                            />
                          ) : null}
                        </View>
                      </View>
                    ) : null}
                  </View>
                );
              })}
            </View>
          </>
        )}
      </View>

      {/* Solutions */}
      <View style={styles.section}>
        <ThemedText type="subheading">{t('result.solutionsTitle')}</ThemedText>
        {solutionsRes.state.status === 'loading' ? (
          <Spinner />
        ) : solutionsRes.state.status === 'error' ? (
          <View style={styles.inlineError}>
            <ThemedText type="label" style={{ color: theme.destructive }}>
              {t('result.solutionsLoadFailed')}
            </ThemedText>
            <Button label={t('common.retry')} variant="outline" size="sm" onPress={solutionsRes.reload} />
          </View>
        ) : solutions.length === 0 ? (
          <ThemedText type="label" themeColor="mutedForeground">
            {t('result.solutionsEmpty')}
          </ThemedText>
        ) : (
          <View style={styles.list}>
            {solutions.map((item) => (
              <Card key={item.questionId} style={styles.solutionCard}>
                <View style={styles.solutionHeader}>
                  <ThemedText type="labelStrong">{tSolutions('question', { n: item.questionNumber })}</ThemedText>
                  <Badge variant={item.isCorrect ? 'success' : 'destructive'}>
                    {t(item.isCorrect ? 'result.correctBadge' : 'result.wrongBadge')}
                  </Badge>
                </View>
                <ThemedText type="body">{item.questionContent}</ThemedText>
                <ThemedText type="label" themeColor="mutedForeground">
                  {item.studentAnswer.trim() === ''
                    ? tSolutions('unanswered', { right: item.correctAnswer })
                    : tSolutions('mine', { mine: item.studentAnswer, right: item.correctAnswer })}
                </ThemedText>
                {item.explanation ? (
                  <View style={styles.explanation}>
                    <ThemedText type="labelStrong">{t('result.explanation')}</ThemedText>
                    <ThemedText type="label" themeColor="mutedForeground">
                      {item.explanation}
                    </ThemedText>
                  </View>
                ) : null}
                {item.lessonTitle || item.courseName ? (
                  <ThemedText type="caption" themeColor="mutedForeground">
                    {[item.courseName, item.lessonTitle].filter(Boolean).join(' · ')}
                  </ThemedText>
                ) : null}
                {item.solutionVideoUrl || item.solutionFileUrl ? (
                  <View style={styles.reviewActions}>
                    {item.solutionVideoUrl ? (
                      <Button
                        label={t('result.openVideo')}
                        variant="outline"
                        size="sm"
                        onPress={() => openExternal(item.solutionVideoUrl as string)}
                      />
                    ) : null}
                    {item.solutionFileUrl ? (
                      <Button
                        label={t('result.openSolutionFile')}
                        variant="outline"
                        size="sm"
                        onPress={() => openExternal(item.solutionFileUrl as string)}
                      />
                    ) : null}
                  </View>
                ) : null}
              </Card>
            ))}
          </View>
        )}
      </View>
    </Screen>
  );
};

const styles = StyleSheet.create({
  note: {
    borderRadius: radii.xl,
    borderWidth: 1,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  scoreCard: {
    alignItems: 'stretch',
    gap: spacing.sm,
    padding: spacing.xl,
  },
  scoreValue: {
    fontSize: 44,
    lineHeight: 52,
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
  },
  badgeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  metaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: spacing.md,
    marginTop: spacing.xs,
  },
  metaItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xxs,
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  statTile: {
    flexGrow: 1,
    flexBasis: 96,
    gap: 2,
    borderRadius: radii.xl,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    alignItems: 'center',
  },
  statValue: {
    fontSize: 20,
    lineHeight: 26,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  fileCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.lg,
  },
  fileText: {
    flex: 1,
    gap: 2,
  },
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  actionButton: {
    flexGrow: 1,
    minHeight: 46,
  },
  section: {
    gap: spacing.sm,
  },
  inlineError: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    flexWrap: 'wrap',
  },
  workChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  workChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    minHeight: 40,
    paddingHorizontal: spacing.md,
    borderRadius: radii.full,
    borderWidth: 1,
  },
  list: {
    gap: spacing.sm,
  },
  reviewCard: {
    borderRadius: radii.xl,
    borderWidth: 1,
    overflow: 'hidden',
  },
  reviewHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    padding: spacing.md,
    minHeight: 52,
  },
  reviewHeaderText: {
    flex: 1,
    gap: 2,
  },
  dot: {
    width: 28,
    height: 28,
    borderRadius: radii.full,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  reviewBody: {
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.md,
  },
  answerRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'baseline',
    gap: spacing.xs,
  },
  answerLabel: {
    marginRight: spacing.xs,
  },
  explanation: {
    gap: 2,
  },
  reviewActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  solutionCard: {
    gap: spacing.sm,
    padding: spacing.lg,
  },
  solutionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  pressed: {
    opacity: 0.75,
  },
});
