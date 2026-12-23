import { Link } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import {
  Badge,
  Card,
  Icon,
  PageHeader,
  Screen,
  type BadgeVariant,
} from '@/components/ui';
import { RemoteStateView } from '@/features/learning/components/remote-state-view';
import { useExaminations } from '@/features/examination/hooks';
import type { ExaminationAvailability } from '@/features/examination/types';
import { useBreakpoint } from '@/hooks/use-breakpoint';
import { useTheme } from '@/hooks/use-theme';
import { isTablet } from '@/theme/responsive';
import { radii, spacing } from '@/theme';

const AVAILABILITY_LABEL: Record<ExaminationAvailability, string> = {
  available: 'Available now',
  upcoming: 'Not open yet',
  closed: 'Closed',
};

const AVAILABILITY_VARIANT: Record<ExaminationAvailability, BadgeVariant> = {
  available: 'success',
  upcoming: 'warning',
  closed: 'secondary',
};

const ExaminationsScreen = () => {
  const examinations = useExaminations();
  const theme = useTheme();
  const breakpoint = useBreakpoint();
  const tablet = isTablet(breakpoint);

  return (
    <Screen>
      <PageHeader
        title="Examinations"
        description="Timed attempts. The server owns the clock and the final result."
        icon="assignment"
      />

      <RemoteStateView
        state={examinations.state}
        onRetry={examinations.reload}
        emptyMessage="No examinations are assigned to this account.">
        {(items) => (
          <View style={styles.grid}>
            {items.map((examination) => (
              <Link
                key={examination.id}
                href={{
                  pathname: '/examination/[examinationId]',
                  params: { examinationId: examination.id },
                }}
                asChild>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`${examination.title}, ${AVAILABILITY_LABEL[examination.availability]}`}
                  style={({ pressed }) => [
                    styles.gridItem,
                    tablet && styles.gridItemTablet,
                    pressed && styles.pressed,
                  ]}>
                  <Card style={styles.card}>
                    <View style={styles.cardHeader}>
                      <View style={[styles.iconChip, { backgroundColor: theme.muted }]}>
                        <Icon name="assignment" size={20} tintColor={theme.foreground} />
                      </View>
                      <Badge variant={AVAILABILITY_VARIANT[examination.availability]}>
                        {AVAILABILITY_LABEL[examination.availability]}
                      </Badge>
                    </View>
                    <ThemedText type="labelStrong" numberOfLines={2}>
                      {examination.title}
                    </ThemedText>
                    {examination.description === null ? null : (
                      <ThemedText
                        type="caption"
                        themeColor="mutedForeground"
                        numberOfLines={3}>
                        {examination.description}
                      </ThemedText>
                    )}
                    <View style={styles.metaRow}>
                      <View style={styles.metaItem}>
                        <Icon name="quiz" size={14} tintColor={theme.mutedForeground} />
                        <ThemedText type="caption" themeColor="mutedForeground">
                          {examination.questionCount} question
                          {examination.questionCount === 1 ? '' : 's'}
                        </ThemedText>
                      </View>
                      {examination.durationMinutes === null ? null : (
                        <View style={styles.metaItem}>
                          <Icon name="timer" size={14} tintColor={theme.mutedForeground} />
                          <ThemedText type="caption" themeColor="mutedForeground">
                            {examination.durationMinutes} min
                          </ThemedText>
                        </View>
                      )}
                    </View>
                  </Card>
                </Pressable>
              </Link>
            ))}
          </View>
        )}
      </RemoteStateView>
    </Screen>
  );
};

const styles = StyleSheet.create({
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.md,
  },
  gridItem: {
    flexBasis: '100%',
  },
  gridItemTablet: {
    flexBasis: '48%',
    flexGrow: 1,
  },
  card: {
    gap: spacing.sm,
    padding: spacing.lg,
    minHeight: 148,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  iconChip: {
    width: 40,
    height: 40,
    borderRadius: radii.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  metaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.md,
    marginTop: 'auto',
  },
  metaItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xxs,
  },
  pressed: {
    opacity: 0.7,
  },
});

export default ExaminationsScreen;
