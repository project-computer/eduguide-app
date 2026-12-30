import { Modal, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Button } from '@/components/ui';
import { useTheme } from '@/hooks/use-theme';
import { useTranslation } from '@/i18n';
import { radii, shadows, spacing } from '@/theme';

import { describeSubmitProgress } from '../state';

export type SubmitConfirmModalProps = {
  visible: boolean;
  totalQuestions: number;
  /** 1-based numbers of the questions still without an answer. */
  unanswered: readonly number[];
  isSubmitting: boolean;
  onStay: () => void;
  onGo: () => void;
};

/**
 * Port of the web `SubmitQuizDialog`: shows how many questions are answered,
 * lists the missing ones and makes "keep working" the main action until every
 * question is answered. Submitting without any answer is not possible.
 */
export const SubmitConfirmModal = ({
  visible,
  totalQuestions,
  unanswered,
  isSubmitting,
  onStay,
  onGo,
}: SubmitConfirmModalProps) => {
  const { t } = useTranslation('answering');
  const theme = useTheme();
  const progress = describeSubmitProgress(totalQuestions, unanswered);

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onStay}>
      <View style={[styles.backdrop, { backgroundColor: theme.overlay }]}>
        <View
          accessibilityViewIsModal
          style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
          <ThemedText type="subheading" accessibilityRole="header">
            {t('confirmSubmit.title')}
          </ThemedText>
          <ThemedText type="body">
            {progress.complete
              ? t('confirmSubmit.all', { total: totalQuestions })
              : t('confirmSubmit.some', { answered: progress.answered, total: totalQuestions })}
          </ThemedText>
          {progress.answered > 0 && unanswered.length > 0 ? (
            <ThemedText type="body" themeColor="mutedForeground">
              {t('confirmSubmit.missing', { list: unanswered.join(', ') })}
            </ThemedText>
          ) : null}
          {progress.answered === 0 ? (
            <ThemedText type="body" themeColor="mutedForeground">
              {t('confirmSubmit.none')}
            </ThemedText>
          ) : null}
          <View style={styles.actions}>
            <Button
              label={t('confirmSubmit.stay')}
              variant={progress.main === 'stay' ? 'primary' : 'outline'}
              onPress={onStay}
              disabled={isSubmitting}
              style={styles.action}
            />
            <Button
              label={progress.complete ? t('confirmSubmit.goAll') : t('confirmSubmit.go')}
              variant={progress.main === 'go' ? 'primary' : 'secondary'}
              onPress={onGo}
              disabled={!progress.canSubmit || isSubmitting}
              loading={isSubmitting}
              style={styles.action}
            />
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'center',
    padding: spacing.xxl,
  },
  card: {
    gap: spacing.md,
    borderRadius: radii.xxl,
    borderWidth: 1,
    padding: spacing.xxl,
    ...shadows.lg,
  },
  actions: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  action: {
    flex: 1,
    minHeight: 48,
  },
});
