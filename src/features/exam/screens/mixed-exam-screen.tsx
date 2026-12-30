import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Switch, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import {
  Badge,
  Button,
  Card,
  ErrorState,
  Icon,
  Input,
  PageHeader,
  Screen,
  Spinner,
} from '@/components/ui';
import { useSession } from '@/features/auth/session-context';
import { describeError } from '@/features/learning/api/client';
import { useTheme } from '@/hooks/use-theme';
import { useTranslation } from '@/i18n';
import { radii, spacing } from '@/theme';

import { requireExamApi } from '../api';
import { ExamAuthBoundary } from '../components/exam-auth-boundary';
import { setPendingAttempt } from '../handoff';
import {
  useEnrolledCoursesWithCountsData,
  useMixedExamBuilder,
  useSavedMixedExamsData,
  useStarredIdsData,
} from '../hooks';
import { selectableCourses } from '../mixed-builder';
import type { EnrolledCourseQuestionCount, SavedMixedExamResponse } from '../types';

const MINUTES_PER_QUESTION = 3;

export const MixedExamScreen = () => (
  <ExamAuthBoundary>
    <MixedExamView />
  </ExamAuthBoundary>
);

const CourseRow = ({
  course,
  selected,
  count,
  onToggle,
  onCountChange,
}: {
  course: EnrolledCourseQuestionCount;
  selected: boolean;
  count: number;
  onToggle: () => void;
  onCountChange: (count: number) => void;
}) => {
  const { t } = useTranslation('mobileExam');
  const { t: tExam } = useTranslation('exam');
  const theme = useTheme();
  const max = course.totalQuestions;
  const value = count > 0 ? count : 1;

  return (
    <View
      style={[
        styles.courseRow,
        {
          backgroundColor: selected ? theme.tint : theme.card,
          borderColor: selected ? theme.tintBorder : theme.border,
        },
      ]}>
      <Pressable
        accessibilityRole="checkbox"
        accessibilityState={{ checked: selected }}
        accessibilityLabel={tExam('mixedExam.includeCourse', { courseName: course.courseName })}
        onPress={onToggle}
        style={styles.courseMain}>
        <View
          style={[
            styles.checkbox,
            {
              backgroundColor: selected ? theme.primary : theme.background,
              borderColor: selected ? theme.primary : theme.lineStrong,
            },
          ]}>
          {selected ? (
            <Icon name="check" size={14} tintColor={theme.primaryForeground} />
          ) : null}
        </View>
        <View style={styles.courseText}>
          <ThemedText type="labelStrong">{course.courseName}</ThemedText>
          <ThemedText type="caption" themeColor="mutedForeground">
            {tExam('mixedExam.chapterInfo', {
              chapters: course.totalChapters,
              questions: course.totalQuestions,
            })}
          </ThemedText>
        </View>
      </Pressable>

      {selected ? (
        <View style={styles.stepper}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('mixed.decrease')}
            accessibilityState={{ disabled: value <= 1 }}
            disabled={value <= 1}
            onPress={() => onCountChange(value - 1)}
            style={({ pressed }) => [
              styles.stepButton,
              { backgroundColor: theme.card, borderColor: theme.lineStrong },
              value <= 1 && styles.disabled,
              pressed && styles.pressed,
            ]}>
            <Icon name="remove" size={16} tintColor={theme.foreground} />
          </Pressable>
          <View
            accessible
            accessibilityLabel={t('mixed.countValue', { n: value })}
            style={styles.stepValue}>
            <ThemedText type="labelStrong" style={styles.stepValueText}>
              {value}
            </ThemedText>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('mixed.increase')}
            accessibilityState={{ disabled: value >= max }}
            disabled={value >= max}
            onPress={() => onCountChange(value + 1)}
            style={({ pressed }) => [
              styles.stepButton,
              { backgroundColor: theme.card, borderColor: theme.lineStrong },
              value >= max && styles.disabled,
              pressed && styles.pressed,
            ]}>
            <Icon name="add" size={16} tintColor={theme.foreground} />
          </Pressable>
        </View>
      ) : null}
    </View>
  );
};

const SavedExamCard = ({
  exam,
  busy,
  anyBusy,
  onStart,
  onDelete,
}: {
  exam: SavedMixedExamResponse;
  busy: 'start' | 'delete' | null;
  anyBusy: boolean;
  onStart: () => void;
  onDelete: () => void;
}) => {
  const { t } = useTranslation('mobileExam');
  const { t: tExam } = useTranslation('exam');
  const theme = useTheme();

  return (
    <Card style={styles.savedCard}>
      <View style={styles.savedHeader}>
        <ThemedText type="labelStrong" style={styles.savedTitle} numberOfLines={2}>
          {exam.title}
        </ThemedText>
        {exam.preferStarred ? (
          <Badge variant="warning">{t('mixed.savedPrefersStarred')}</Badge>
        ) : null}
      </View>
      <ThemedText type="caption" themeColor="mutedForeground">
        {t('mixed.savedMeta', {
          total: exam.totalQuestions,
          courses: exam.courses.length,
        })}
      </ThemedText>
      <View style={styles.savedActions}>
        <Button
          label={busy === 'start' ? tExam('mockExam.starting') : t('mixed.start')}
          size="sm"
          onPress={onStart}
          disabled={anyBusy}
          loading={busy === 'start'}
          style={styles.savedAction}
        />
        <Button
          label={t('mixed.delete')}
          variant="outline"
          size="sm"
          onPress={onDelete}
          disabled={anyBusy}
          loading={busy === 'delete'}
          style={styles.savedAction}
        />
      </View>
    </Card>
  );
};

const MixedExamView = () => {
  const { t } = useTranslation('mobileExam');
  const { t: tExam } = useTranslation('exam');
  const theme = useTheme();
  const { session } = useSession();
  const token = session?.token ?? null;

  const coursesRes = useEnrolledCoursesWithCountsData();
  const starredRes = useStarredIdsData();
  const savedRes = useSavedMixedExamsData();

  const courses = useMemo(
    () => (coursesRes.state.status === 'ready' ? selectableCourses(coursesRes.state.data) : []),
    [coursesRes.state],
  );
  const starredIds = useMemo(
    () => (starredRes.state.status === 'ready' ? [...starredRes.state.data] : []),
    [starredRes.state],
  );
  const builder = useMixedExamBuilder(courses, starredIds);

  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);
  const [saveTitle, setSaveTitle] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  const [savedBusy, setSavedBusy] = useState<{ id: string; action: 'start' | 'delete' } | null>(null);
  const [savedError, setSavedError] = useState<string | null>(null);

  const minutes = builder.totalQuestions * MINUTES_PER_QUESTION;
  const summary =
    builder.totalStarred > 0
      ? tExam('mixedExam.summaryMixed', {
          random: builder.totalRandom,
          starred: builder.totalStarred,
          total: builder.totalQuestions,
          minutes,
        })
      : tExam('mixedExam.summarySimple', { total: builder.totalQuestions, minutes });

  const handleStart = async (): Promise<void> => {
    if (!token || starting || !builder.canStart) return;
    setStarting(true);
    setStartError(null);
    try {
      const data = await requireExamApi().startMixedExam(token, builder.buildRequest());
      setPendingAttempt(data);
      router.push(`/exam/${data.quizId}` as never);
    } catch (error) {
      setStartError(`${t('mixed.startFailed')} · ${describeError(error)}`);
    } finally {
      setStarting(false);
    }
  };

  const handleSave = async (): Promise<void> => {
    if (!token || saving) return;
    const title = saveTitle.trim();
    if (title.length === 0) {
      setSaveMessage({ kind: 'error', text: t('mixed.saveNeedTitle') });
      return;
    }
    if (!builder.canStart) {
      setSaveMessage({ kind: 'error', text: t('mixed.saveNeedQuestions') });
      return;
    }
    setSaving(true);
    setSaveMessage(null);
    try {
      await requireExamApi().saveMixedExam(token, { title, ...builder.buildRequest() });
      setSaveTitle('');
      setSaveMessage({ kind: 'ok', text: t('mixed.saved') });
      savedRes.reload();
    } catch (error) {
      setSaveMessage({ kind: 'error', text: `${t('mixed.saveFailed')} · ${describeError(error)}` });
    } finally {
      setSaving(false);
    }
  };

  const handleStartSaved = async (id: string): Promise<void> => {
    if (!token || savedBusy) return;
    setSavedBusy({ id, action: 'start' });
    setSavedError(null);
    try {
      const data = await requireExamApi().startSavedMixedExam(token, id);
      setPendingAttempt(data);
      router.push(`/exam/${data.quizId}` as never);
    } catch (error) {
      setSavedError(`${t('mixed.startSavedFailed')} · ${describeError(error)}`);
    } finally {
      setSavedBusy(null);
    }
  };

  const handleDeleteSaved = async (id: string): Promise<void> => {
    if (!token || savedBusy) return;
    setSavedBusy({ id, action: 'delete' });
    setSavedError(null);
    try {
      await requireExamApi().deleteSavedMixedExam(token, id);
      savedRes.reload();
    } catch (error) {
      setSavedError(`${t('mixed.deleteFailed')} · ${describeError(error)}`);
    } finally {
      setSavedBusy(null);
    }
  };

  const saved = savedRes.state.status === 'ready' ? savedRes.state.data : [];

  return (
    <Screen>
      <PageHeader
        title={tExam('mixedExam.title')}
        description={tExam('mixedExam.description')}
        icon="library"
      />

      {/* Course mix + starred switch */}
      <Card style={styles.card}>
        <ThemedText type="subheading">{tExam('mixedExam.courseMix')}</ThemedText>
        <View style={styles.switchRow}>
          <View style={styles.switchText}>
            <ThemedText type="labelStrong">{tExam('mixedExam.includeRandomStarred')}</ThemedText>
            <ThemedText type="caption" themeColor="mutedForeground">
              {builder.starredCount > 0
                ? t('mixed.starredHint', { count: builder.starredCount })
                : t('mixed.starredNone')}
            </ThemedText>
          </View>
          <Switch
            value={builder.preferStarred}
            onValueChange={builder.setPreferStarred}
            trackColor={{ false: theme.lineStrong, true: theme.primary }}
            thumbColor={theme.card}
            ios_backgroundColor={theme.lineStrong}
            accessibilityLabel={tExam('mixedExam.includeRandomStarred')}
          />
        </View>

        {coursesRes.state.status === 'loading' ? (
          <Spinner label={tExam('mixedExam.loadingCourses')} />
        ) : coursesRes.state.status === 'error' ? (
          <View style={styles.inlineError}>
            <ThemedText type="label" style={{ color: theme.destructive }}>
              {tExam('mixedExam.couldNotLoadCourses')}
            </ThemedText>
            <Button
              label={tExam('mixedExam.retry')}
              variant="outline"
              size="sm"
              onPress={coursesRes.reload}
            />
          </View>
        ) : courses.length === 0 ? (
          <ThemedText type="label" themeColor="mutedForeground">
            {tExam('mixedExam.notEnrolled')}
          </ThemedText>
        ) : (
          <View style={styles.courseList}>
            {courses.map((course) => {
              const selected = builder.isCourseSelected(course.courseId);
              return (
                <CourseRow
                  key={course.courseId}
                  course={course}
                  selected={selected}
                  count={builder.getCourseCount(course.courseId)}
                  onToggle={() => builder.toggleCourse(course.courseId)}
                  onCountChange={(n) => builder.setCourseCount(course.courseId, n)}
                />
              );
            })}
          </View>
        )}
      </Card>

      {/* Summary + actions + save */}
      <Card style={styles.card}>
        <ThemedText type="labelStrong" accessibilityLiveRegion="polite">
          {summary}
        </ThemedText>
        {startError ? (
          <ThemedText type="label" accessibilityRole="alert" style={{ color: theme.destructive }}>
            {startError}
          </ThemedText>
        ) : null}
        <Button
          label={starting ? tExam('mixedExam.generating') : tExam('mixedExam.start')}
          onPress={() => {
            void handleStart();
          }}
          disabled={!builder.canStart || starting}
          loading={starting}
          size="lg"
          fullWidth
        />

        <View style={[styles.saveBlock, { borderTopColor: theme.line }]}>
          <ThemedText type="labelStrong">{t('mixed.saveTitle')}</ThemedText>
          <View style={styles.saveRow}>
            <Input
              value={saveTitle}
              onChangeText={setSaveTitle}
              placeholder={tExam('mixedExam.namePlaceholder')}
              accessibilityLabel={t('mixed.saveNameLabel')}
              maxLength={80}
              editable={!saving}
              style={styles.saveInput}
            />
            <Button
              label={saving ? t('mixed.saving') : t('mixed.save')}
              variant="outline"
              onPress={() => {
                void handleSave();
              }}
              disabled={!builder.canStart || saving}
              loading={saving}
              style={styles.saveButton}
            />
          </View>
          {saveMessage ? (
            <ThemedText
              type="caption"
              accessibilityLiveRegion="polite"
              style={{
                color: saveMessage.kind === 'ok' ? theme.doneForeground : theme.destructive,
              }}>
              {saveMessage.text}
            </ThemedText>
          ) : null}
        </View>
      </Card>

      {/* Saved mixed exams */}
      <View style={styles.section}>
        <ThemedText type="subheading">{tExam('savedExams.title')}</ThemedText>
        <ThemedText type="label" themeColor="mutedForeground">
          {tExam('savedExams.description')}
        </ThemedText>
        {savedError ? (
          <ThemedText type="label" accessibilityRole="alert" style={{ color: theme.destructive }}>
            {savedError}
          </ThemedText>
        ) : null}
        {savedRes.state.status === 'loading' ? (
          <Spinner />
        ) : savedRes.state.status === 'error' ? (
          <ErrorState
            title={t('common.loadFailed')}
            message={savedRes.state.message}
            onRetry={savedRes.reload}
            retryLabel={t('common.retry')}
          />
        ) : saved.length === 0 ? (
          <ThemedText type="label" themeColor="mutedForeground">
            {t('mixed.savedEmpty')}
          </ThemedText>
        ) : (
          <View style={styles.savedList}>
            {saved.map((exam) => (
              <SavedExamCard
                key={exam.id}
                exam={exam}
                busy={savedBusy?.id === exam.id ? savedBusy.action : null}
                anyBusy={savedBusy !== null}
                onStart={() => {
                  void handleStartSaved(exam.id);
                }}
                onDelete={() => {
                  void handleDeleteSaved(exam.id);
                }}
              />
            ))}
          </View>
        )}
      </View>
    </Screen>
  );
};

const styles = StyleSheet.create({
  card: {
    gap: spacing.md,
    padding: spacing.lg,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  switchText: {
    flex: 1,
    gap: 2,
  },
  inlineError: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    flexWrap: 'wrap',
  },
  courseList: {
    gap: spacing.sm,
  },
  courseRow: {
    gap: spacing.sm,
    borderRadius: radii.lg,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  courseMain: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: 44,
  },
  checkbox: {
    width: 24,
    height: 24,
    borderRadius: radii.sm,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  courseText: {
    flex: 1,
    gap: 2,
  },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    alignSelf: 'flex-end',
  },
  stepButton: {
    width: 44,
    height: 40,
    borderRadius: radii.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepValue: {
    minWidth: 44,
    alignItems: 'center',
  },
  stepValueText: {
    fontSize: 16,
    fontVariant: ['tabular-nums'],
  },
  disabled: {
    opacity: 0.4,
  },
  pressed: {
    opacity: 0.75,
  },
  saveBlock: {
    gap: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: spacing.md,
  },
  saveRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  saveInput: {
    flex: 1,
  },
  saveButton: {
    flexShrink: 0,
  },
  section: {
    gap: spacing.sm,
  },
  savedList: {
    gap: spacing.md,
  },
  savedCard: {
    gap: spacing.sm,
    padding: spacing.lg,
  },
  savedHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  savedTitle: {
    flex: 1,
    fontSize: 16,
    lineHeight: 22,
  },
  savedActions: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  savedAction: {
    flex: 1,
  },
});
