import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import {
  Badge,
  Button,
  Card,
  Input,
  PageHeader,
  Screen,
  type BadgeVariant,
} from '@/components/ui';
import {
  assignmentStatus,
  submissionFor,
  type AssignmentStatusKind,
} from '@/features/assignments/assignment-status';
import type { Assignment, Submission } from '@/features/assignments/api';
import { useAssignments } from '@/features/assignments/hooks';
import { RemoteStateView } from '@/features/learning/components/remote-state-view';
import { useTheme } from '@/hooks/use-theme';
import { useTranslation } from '@/i18n';
import { spacing } from '@/theme';

const STATUS_VARIANT: Record<AssignmentStatusKind, BadgeVariant> = {
  graded: 'success',
  submitted: 'info',
  overdue: 'destructive',
  open: 'secondary',
};

const formatDate = (iso: string | null): string | null => {
  if (iso === null) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString('th-TH', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
};

const AssignmentCard = ({
  assignment,
  submission,
  submitting,
  onSubmit,
}: {
  assignment: Assignment;
  submission: Submission | undefined;
  submitting: boolean;
  onSubmit: (content: string) => Promise<boolean>;
}) => {
  const theme = useTheme();
  const { t } = useTranslation('app');
  const { t: tCommon } = useTranslation('common');
  const [draft, setDraft] = useState('');
  const [open, setOpen] = useState(false);
  const status = assignmentStatus(assignment, submission);
  const due = formatDate(assignment.dueDate);
  const submittedAt = formatDate(submission?.submittedAt ?? null);
  const canSubmit = submission === undefined;

  const statusLabel = (): string => {
    switch (status.kind) {
      case 'graded':
        return t('assignments.graded', {
          grade: submission?.grade ?? 0,
          max: assignment.maxScore,
        });
      case 'submitted':
        return t('assignments.submitted');
      case 'overdue':
        return t('assignments.overdue');
      case 'open':
        return t('assignments.open');
    }
  };

  return (
    <Card style={styles.card}>
      <View style={styles.headerRow}>
        <View style={styles.titleBlock}>
          <ThemedText type="subheading">{assignment.title}</ThemedText>
          <ThemedText type="caption" themeColor="mutedForeground">
            {assignment.courseTitle}
          </ThemedText>
        </View>
        <Badge variant={STATUS_VARIANT[status.kind]}>{statusLabel()}</Badge>
      </View>

      {assignment.description.length === 0 ? null : (
        <ThemedText type="label" themeColor="mutedForeground">
          {assignment.description}
        </ThemedText>
      )}

      <View style={styles.metaRow}>
        <ThemedText type="caption" themeColor="mutedForeground">
          {due === null ? t('assignments.noDueDate') : t('assignments.due', { date: due })}
        </ThemedText>
        <ThemedText type="caption" themeColor="mutedForeground">
          {t('assignments.maxScore', { score: assignment.maxScore })}
        </ThemedText>
      </View>

      {submission === undefined ? null : (
        <View style={[styles.submission, { backgroundColor: theme.muted }]}>
          <ThemedText type="labelStrong">
            {submittedAt === null
              ? t('assignments.submissionReceived')
              : t('assignments.submittedAt', { date: submittedAt })}
          </ThemedText>
          {submission.feedback === null ? null : (
            <ThemedText type="label" themeColor="mutedForeground">
              {t('assignments.feedback', { feedback: submission.feedback })}
            </ThemedText>
          )}
        </View>
      )}

      {canSubmit ? (
        <View style={styles.submitArea}>
          <Button
            label={open ? tCommon('common.cancel') : t('assignments.submitAnswer')}
            variant="outline"
            size="sm"
            onPress={() => setOpen((value) => !value)}
            style={styles.selfStart}
          />
          {open ? (
            <View style={styles.form}>
              <Input
                value={draft}
                onChangeText={setDraft}
                placeholder={t('assignments.answerPlaceholder')}
                multiline
                editable={!submitting}
                accessibilityLabel={t('assignments.answerLabel', { title: assignment.title })}
              />
              <Button
                label={submitting ? t('assignments.submitting') : tCommon('common.submit')}
                loading={submitting}
                disabled={draft.trim().length === 0}
                onPress={() => {
                  void onSubmit(draft).then((ok) => {
                    if (ok) {
                      setDraft('');
                      setOpen(false);
                    }
                  });
                }}
                style={styles.selfStart}
              />
            </View>
          ) : null}
        </View>
      ) : null}
    </Card>
  );
};

const AssignmentsScreen = () => {
  const theme = useTheme();
  const { resource, submittingId, actionError, submit } = useAssignments();
  const { t } = useTranslation('app');
  const { t: tAssignments } = useTranslation('assignments');
  const { t: tCommon } = useTranslation('common');

  return (
    <Screen>
      <PageHeader
        title={tAssignments('all')}
        description={t('assignments.description')}
        icon="assignment"
      />

      {actionError === null ? null : (
        <ThemedText type="label" style={{ color: theme.destructive }}>
          {actionError}
        </ThemedText>
      )}

      <RemoteStateView
        state={resource.state}
        onRetry={resource.reload}
        emptyMessage={tAssignments('empty')}>
        {(data) => (
          <View style={styles.list}>
            {data.assignments.map((assignment) => (
              <AssignmentCard
                key={assignment.id}
                assignment={assignment}
                submission={submissionFor(data.submissions, assignment.id)}
                submitting={submittingId === assignment.id}
                onSubmit={(content) => submit(assignment.id, content)}
              />
            ))}
          </View>
        )}
      </RemoteStateView>
    </Screen>
  );
};

const styles = StyleSheet.create({
  list: {
    gap: spacing.md,
  },
  card: {
    gap: spacing.md,
    padding: spacing.lg,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  titleBlock: {
    flex: 1,
    gap: spacing.xxs,
  },
  metaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  submission: {
    gap: spacing.xs,
    padding: spacing.md,
    borderRadius: spacing.md,
  },
  submitArea: {
    gap: spacing.md,
  },
  form: {
    gap: spacing.sm,
  },
  selfStart: {
    alignSelf: 'flex-start',
  },
});

export default AssignmentsScreen;
