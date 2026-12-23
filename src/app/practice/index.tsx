import { Link } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  Icon,
  PageHeader,
  Screen,
  Spinner,
} from '@/components/ui';
import { useSession } from '@/features/auth/session-context';
import { RemoteStateView } from '@/features/learning/components/remote-state-view';
import { usePracticeSets } from '@/features/practice/hooks';
import { useBreakpoint } from '@/hooks/use-breakpoint';
import { useTheme } from '@/hooks/use-theme';
import { isTablet } from '@/theme/responsive';
import { radii, spacing } from '@/theme';

const PracticeScreen = () => {
  const { state: sessionState } = useSession();
  const practiceSets = usePracticeSets();
  const theme = useTheme();
  const breakpoint = useBreakpoint();
  const tablet = isTablet(breakpoint);

  return (
    <Screen>
      <PageHeader
        title="Practice"
        description="Low-stakes rehearsal before an exam. The LMS grades these attempts."
        icon="quiz"
      />

      {sessionState.status === 'loading' ? (
        <Spinner label="Restoring your session…" />
      ) : null}

      {sessionState.status === 'signed-out' ? (
        <Card style={styles.noticeCard}>
          <EmptyState
            icon={<Icon name="lock" size={30} tintColor={theme.mutedForeground} />}
            title={sessionState.expired ? 'Your session expired' : 'You are signed out'}
            description="Sign in to see the practice sets your account can access."
          />
          <Link href="/sign-in" asChild>
            <Button label="Sign in" fullWidth />
          </Link>
        </Card>
      ) : null}

      {sessionState.status === 'error' ? (
        <ErrorState title="Could not restore your session" message={sessionState.message} />
      ) : null}

      {sessionState.status === 'ready' ? (
        <RemoteStateView
          state={practiceSets.state}
          onRetry={practiceSets.reload}
          emptyMessage="No practice sets are available for this account.">
          {(sets) => (
            <View style={styles.grid}>
              {sets.map((set) => (
                <Link
                  key={set.id}
                  href={{
                    pathname: '/practice/[practiceSetId]',
                    params: { practiceSetId: set.id },
                  }}
                  asChild>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`${set.title}, ${set.questionCount} questions`}
                    style={({ pressed }) => [
                      styles.gridItem,
                      tablet && styles.gridItemTablet,
                      pressed && styles.pressed,
                    ]}>
                    <Card style={styles.card}>
                      <View style={styles.cardHeader}>
                        <View style={[styles.iconChip, { backgroundColor: theme.accentBlueSoft }]}>
                          <Icon name="quiz" size={20} tintColor={theme.primary} />
                        </View>
                        <Badge variant="secondary">
                          {set.questionCount} {set.questionCount === 1 ? 'question' : 'questions'}
                        </Badge>
                      </View>
                      <ThemedText type="labelStrong" numberOfLines={2}>
                        {set.title}
                      </ThemedText>
                      {set.description === null ? null : (
                        <ThemedText
                          type="caption"
                          themeColor="mutedForeground"
                          numberOfLines={3}>
                          {set.description}
                        </ThemedText>
                      )}
                      <View style={styles.cardFooter}>
                        <ThemedText type="caption" style={{ color: theme.primary }}>
                          Start practice
                        </ThemedText>
                        <Icon name="chevronRight" size={14} tintColor={theme.primary} />
                      </View>
                    </Card>
                  </Pressable>
                </Link>
              ))}
            </View>
          )}
        </RemoteStateView>
      ) : null}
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
    minHeight: 132,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  cardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xxs,
    marginTop: 'auto',
  },
  iconChip: {
    width: 40,
    height: 40,
    borderRadius: radii.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  noticeCard: {
    paddingVertical: spacing.md,
  },
  pressed: {
    opacity: 0.7,
  },
});

export default PracticeScreen;
