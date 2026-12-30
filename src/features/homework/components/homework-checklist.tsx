import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Badge, Button, Card, ErrorState, Icon, ProgressBar, Spinner } from '@/components/ui';
import { useTheme } from '@/hooks/use-theme';
import { useTranslation } from '@/i18n';
import { radii, spacing } from '@/theme';

import { useHomeworkChecklist, useHomeworkProgressPreview } from '../hooks';
import { countByStatus, type HomeworkQuestionStatus } from '../progress';
import type { SubExamItem } from '../types';

const STATUS_LABEL_KEYS: Record<HomeworkQuestionStatus, string> = {
  todo: 'Homework.statusTodo',
  self: 'Homework.statusSelf',
  solution: 'Homework.statusSolution',
  written: 'Homework.statusWritten',
};

const ChecklistRow = ({
  index,
  status,
  rounds,
  isCurrent,
  onSetStatus,
}: {
  index: number;
  status: HomeworkQuestionStatus;
  rounds: number;
  isCurrent: boolean;
  onSetStatus: (index: number, status: HomeworkQuestionStatus) => void;
}) => {
  const theme = useTheme();
  const { t } = useTranslation('homework');
  const isDone = status === 'written';
  const badgePalette =
    status === 'written'
      ? { background: theme.accentGreen, foreground: '#FFFFFF' }
      : status === 'self'
        ? { background: theme.done, foreground: theme.doneForeground }
        : status === 'solution'
          ? { background: theme.retry, foreground: theme.retryForeground }
          : { background: theme.muted, foreground: theme.mutedForeground };
  const meta = isDone
    ? t('Homework.roundsLabel', { rounds })
    : isCurrent
      ? t('Homework.currentHint')
      : t(STATUS_LABEL_KEYS[status]);

  return (
    <Card
      style={[
        styles.row,
        {
          borderColor: isCurrent ? theme.primary : theme.border,
          borderWidth: isCurrent ? 2 : 1,
          opacity: isDone ? 0.85 : 1,
        },
      ]}>
      <View style={styles.rowTop}>
        <View style={[styles.indexCircle, { backgroundColor: badgePalette.background }]}>
          {isDone ? (
            <Icon name="check" size={16} tintColor={badgePalette.foreground} />
          ) : (
            <ThemedText type="labelStrong" style={{ color: badgePalette.foreground }}>
              {index + 1}
            </ThemedText>
          )}
        </View>
        <View style={styles.flex}>
          <ThemedText type="labelStrong">
            {t('Homework.questionLabel', { number: index + 1 })}
          </ThemedText>
          <ThemedText type="caption" themeColor="mutedForeground">
            {meta}
          </ThemedText>
          {status === 'solution' ? (
            <View style={styles.hintRow}>
              <Icon name="edit" size={12} tintColor={theme.retryStrong} />
              <ThemedText type="caption" style={{ color: theme.retryStrong }}>
                {t('Homework.writeFromMemory')}
              </ThemedText>
            </View>
          ) : null}
        </View>
      </View>
      <View style={styles.actions}>
        <Button
          label={t('Homework.statusSelf')}
          size="sm"
          variant={status === 'self' ? 'primary' : 'outline'}
          onPress={() => onSetStatus(index, 'self')}
        />
        <Button
          label={t('Homework.statusSolution')}
          size="sm"
          variant={status === 'solution' ? 'primary' : 'outline'}
          onPress={() => onSetStatus(index, 'solution')}
        />
        <Button
          label={t('Homework.statusWritten')}
          size="sm"
          variant={isDone ? 'secondary' : 'primary'}
          onPress={() => onSetStatus(index, 'written')}
        />
      </View>
    </Card>
  );
};

export const HomeworkChecklistView = ({
  set,
  onBack,
  onStart,
}: {
  set: SubExamItem;
  onBack?: () => void;
  onStart: () => void;
}) => {
  const theme = useTheme();
  const { t } = useTranslation('homework');
  const { t: tMobile } = useTranslation('mobileLearn');
  const { items, setStatus, current, progress, saving, saveError, remote } =
    useHomeworkChecklist(set.id, set.totalQuestions);

  const total = progress.total || set.totalQuestions || 0;
  const percent = total > 0 ? Math.round((progress.done / total) * 100) : 0;
  const selfCount = countByStatus(items, 'self');
  const solutionCount = countByStatus(items, 'solution');
  const isComplete = total > 0 && progress.done === total;

  return (
    <View style={styles.stack}>
      <Card style={styles.headerCard}>
        <View style={styles.headerRow}>
          {onBack ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={tMobile('homework.backToSets')}
              hitSlop={10}
              onPress={onBack}
              style={styles.backButton}>
              <Icon name="chevronLeft" size={22} tintColor={theme.foreground} />
            </Pressable>
          ) : null}
          <View style={styles.flex}>
            <ThemedText type="subheading">{set.title}</ThemedText>
            <ThemedText type="caption" themeColor="mutedForeground">
              {t('Homework.subtitle')}
            </ThemedText>
          </View>
        </View>
        <ThemedText type="caption" themeColor="mutedForeground">
          {tMobile('homework.checklistHint')}
        </ThemedText>
        <Button label={tMobile('homework.startExam')} onPress={onStart} fullWidth />
      </Card>

      <View style={[styles.pdfBar, { backgroundColor: theme.muted, borderColor: theme.border }]}>
        <Icon name="document" size={20} tintColor={theme.mutedForeground} />
        <View style={styles.flex}>
          <ThemedText type="labelStrong" numberOfLines={1}>
            {t('Homework.pdfFileName')}
          </ThemedText>
          <ThemedText type="caption" themeColor="mutedForeground" numberOfLines={2}>
            {t('Homework.pdfHint')}
          </ThemedText>
        </View>
      </View>

      <View style={styles.summaryRow}>
        <ThemedText type="caption" themeColor="mutedForeground" style={styles.flex}>
          {t('Homework.progressCaption')}
        </ThemedText>
        <Badge variant="info">
          {t('Homework.summary', { self: selfCount, solution: solutionCount })}
        </Badge>
      </View>

      <View style={styles.progressBlock}>
        <View style={styles.summaryRow}>
          <ThemedText type="labelStrong">
            {t('Homework.progressLabel', { done: progress.done, total })}
          </ThemedText>
          {saving ? <Spinner /> : null}
        </View>
        <ProgressBar
          value={percent}
          accessibilityLabel={t('Homework.progressCaption')}
        />
      </View>

      {saveError ? (
        <ThemedText type="caption" style={{ color: theme.destructive }}>
          {tMobile('homework.saveFailed')}
        </ThemedText>
      ) : null}

      {remote.state.status === 'loading' ? (
        <Spinner label={t('Homework.progressCaption')} />
      ) : remote.state.status === 'error' ? (
        <ErrorState message={remote.state.message} onRetry={remote.reload} />
      ) : items.length === 0 ? (
        <ThemedText type="label" themeColor="mutedForeground" style={styles.emptyText}>
          {t('Homework.emptyDesc')}
        </ThemedText>
      ) : (
        <View style={styles.list}>
          {items.map((item) => (
            <ChecklistRow
              key={item.index}
              index={item.index}
              status={item.status}
              rounds={item.rounds}
              isCurrent={current === item.index}
              onSetStatus={(index, status) => setStatus(index, status)}
            />
          ))}
        </View>
      )}

      {isComplete ? (
        <View style={[styles.complete, { backgroundColor: theme.done, borderColor: theme.doneBorder }]}>
          <Icon name="checkCircle" size={18} tintColor={theme.doneForeground} />
          <ThemedText type="labelStrong" style={{ color: theme.doneForeground, flex: 1 }}>
            {t('Homework.complete')}
          </ThemedText>
        </View>
      ) : null}
    </View>
  );
};

export const SubExamSetCard = ({
  index,
  set,
  onSelect,
  onStart,
}: {
  index: number;
  set: SubExamItem;
  onSelect: () => void;
  onStart: () => void;
}) => {
  const theme = useTheme();
  const { t } = useTranslation('homework');
  const { t: tMobile } = useTranslation('mobileLearn');
  const preview = useHomeworkProgressPreview(set.id, set.totalQuestions);
  const hasProgress = preview.total > 0 && preview.done > 0;

  return (
    <Card style={styles.setCard}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${set.title} ${t('Homework.questionsCount', { count: set.totalQuestions })}`}
        onPress={onSelect}
        style={({ pressed }) => [styles.setMain, pressed && styles.pressed]}>
        <View style={[styles.setIndex, { backgroundColor: theme.tint }]}>
          <ThemedText type="labelStrong" style={{ color: theme.primary }}>
            {index + 1}
          </ThemedText>
        </View>
        <View style={styles.flex}>
          <ThemedText type="labelStrong">{set.title}</ThemedText>
          <ThemedText type="caption" themeColor="mutedForeground">
            {t('Homework.questionsCount', { count: set.totalQuestions })}
            {hasProgress
              ? ` · ${t('Homework.progressLabel', { done: preview.done, total: preview.total })}`
              : ''}
          </ThemedText>
        </View>
        <Icon name="chevronRight" size={18} tintColor={theme.mutedForeground} />
      </Pressable>
      <Button label={tMobile('homework.start')} size="sm" onPress={onStart} />
    </Card>
  );
};

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  stack: {
    gap: spacing.md,
  },
  headerCard: {
    padding: spacing.lg,
    gap: spacing.md,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
  },
  backButton: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pdfBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderWidth: 1,
    borderRadius: radii.md,
    padding: spacing.md,
  },
  summaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  progressBlock: {
    gap: spacing.xs,
  },
  list: {
    gap: spacing.sm,
  },
  row: {
    padding: spacing.md,
    gap: spacing.sm,
  },
  rowTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  indexCircle: {
    width: 34,
    height: 34,
    borderRadius: radii.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hintRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 2,
  },
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  emptyText: {
    textAlign: 'center',
    paddingVertical: spacing.xxl,
  },
  complete: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderWidth: 1,
    borderRadius: radii.md,
    padding: spacing.md,
  },
  setCard: {
    padding: spacing.md,
    gap: spacing.sm,
  },
  setMain: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  setIndex: {
    width: 34,
    height: 34,
    borderRadius: radii.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.75,
  },
});
