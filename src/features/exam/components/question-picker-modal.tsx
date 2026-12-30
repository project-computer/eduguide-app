import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { Button, Icon } from '@/components/ui';
import { useTheme } from '@/hooks/use-theme';
import { useTranslation } from '@/i18n';
import { radii, spacing, type ThemeColors } from '@/theme';

import type { QuestionStatus } from '../state';

export type QuestionPickerModalProps = {
  visible: boolean;
  statuses: readonly QuestionStatus[];
  currentIndex: number;
  numbers?: readonly number[];
  title?: string;
  submitLabel?: string;
  isSubmitting: boolean;
  onClose: () => void;
  onGoToQuestion: (index: number) => void;
  onSubmit: () => void;
};

const statusPalette = (
  status: QuestionStatus,
  theme: ThemeColors,
): { background: string; foreground: string; border: string } => {
  switch (status) {
    case 'answered':
      return {
        background: theme.questionAnswered,
        foreground: theme.questionAnsweredForeground,
        border: theme.questionAnswered,
      };
    case 'skipped':
      return {
        background: theme.questionSkipped,
        foreground: theme.questionSkippedForeground,
        border: theme.questionSkipped,
      };
    case 'unseen':
      return {
        background: theme.card,
        foreground: theme.foreground,
        border: theme.lineStrong,
      };
  }
};

/** Bottom-sheet port of the web QuestionPicker + QuestionGrid. */
export const QuestionPickerModal = ({
  visible,
  statuses,
  currentIndex,
  numbers,
  title,
  submitLabel,
  isSubmitting,
  onClose,
  onGoToQuestion,
  onSubmit,
}: QuestionPickerModalProps) => {
  const { t } = useTranslation('answering');
  const theme = useTheme();
  const insets = useSafeAreaInsets();

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      statusBarTranslucent
      onRequestClose={onClose}>
      <View style={[styles.backdrop, { backgroundColor: theme.overlay }]}>
        <Pressable
          style={styles.scrim}
          accessibilityRole="button"
          accessibilityLabel={t('closeGrid')}
          onPress={onClose}
        />
        <View
          accessibilityViewIsModal
          style={[
            styles.sheet,
            {
              backgroundColor: theme.card,
              borderColor: theme.border,
              paddingBottom: Math.max(insets.bottom, spacing.lg),
            },
          ]}>
          <View style={styles.header}>
            <ThemedText type="subheading" accessibilityRole="header" style={styles.headerTitle}>
              {title ?? t('gridTitle')}
            </ThemedText>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('closeGrid')}
              onPress={onClose}
              hitSlop={10}
              style={[styles.closeButton, { backgroundColor: theme.muted }]}>
              <Icon name="close" size={18} tintColor={theme.foreground} />
            </Pressable>
          </View>

          <ScrollView style={styles.scroll} contentContainerStyle={styles.grid}>
            {statuses.map((status, i) => {
              const current = i === currentIndex;
              const palette = statusPalette(status, theme);
              const number = numbers?.[i] ?? i + 1;
              return (
                <Pressable
                  key={i}
                  accessibilityRole="button"
                  accessibilityLabel={`${t('questionNumber', { n: number })} · ${t(`status.${status}`)}`}
                  accessibilityState={{ selected: current }}
                  onPress={() => onGoToQuestion(i)}
                  style={({ pressed }) => [
                    styles.cell,
                    {
                      backgroundColor: palette.background,
                      borderColor: current ? theme.foreground : palette.border,
                      borderWidth: current ? 2 : 1,
                    },
                    pressed && styles.pressed,
                  ]}>
                  <ThemedText style={[styles.cellText, { color: palette.foreground }]}>
                    {number}
                  </ThemedText>
                </Pressable>
              );
            })}
          </ScrollView>

          <View style={styles.legend}>
            {(['answered', 'skipped', 'unseen'] as const).map((status) => {
              const palette = statusPalette(status, theme);
              return (
                <View key={status} style={styles.legendItem}>
                  <View
                    style={[
                      styles.legendDot,
                      { backgroundColor: palette.background, borderColor: palette.border },
                    ]}
                  />
                  <ThemedText type="caption" themeColor="mutedForeground">
                    {t(`legend.${status}`)}
                  </ThemedText>
                </View>
              );
            })}
          </View>

          <Button
            label={isSubmitting ? t('submitting') : (submitLabel ?? t('submitNow'))}
            onPress={onSubmit}
            disabled={isSubmitting}
            loading={isSubmitting}
            fullWidth
            style={styles.submit}
          />
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  scrim: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  },
  sheet: {
    maxHeight: '78%',
    borderTopLeftRadius: radii.xxl,
    borderTopRightRadius: radii.xxl,
    borderWidth: 1,
    borderBottomWidth: 0,
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.lg,
    gap: spacing.md,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  headerTitle: {
    flex: 1,
  },
  closeButton: {
    width: 36,
    height: 36,
    borderRadius: radii.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scroll: {
    flexGrow: 0,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    paddingBottom: spacing.xs,
  },
  cell: {
    width: 48,
    height: 46,
    borderRadius: radii.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cellText: {
    fontSize: 16,
    lineHeight: 22,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  legend: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.md,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  legendDot: {
    width: 12,
    height: 12,
    borderRadius: 3,
    borderWidth: 1,
  },
  submit: {
    minHeight: 48,
  },
  pressed: {
    opacity: 0.75,
  },
});
