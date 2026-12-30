import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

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
import { BottomTabInset } from '@/constants/theme';
import { useSession } from '@/features/auth/session-context';
import { HomeFocus } from '@/features/home/components/home-focus';
import { QuickLink } from '@/features/home/components/quick-link';
import { useChapters, useRunningExams } from '@/features/home/hooks';
import { useBreakpoint } from '@/hooks/use-breakpoint';
import { useTheme } from '@/hooks/use-theme';
import { useTranslation } from '@/i18n';
import { spacing } from '@/theme';
import { isTablet } from '@/theme/responsive';

const ROLE_KEYS: Record<string, 'roles.STUDENT' | 'roles.INSTRUCTOR' | 'roles.ADMIN'> = {
  STUDENT: 'roles.STUDENT',
  INSTRUCTOR: 'roles.INSTRUCTOR',
  ADMIN: 'roles.ADMIN',
};

const HomeScreen = () => {
  const theme = useTheme();
  const breakpoint = useBreakpoint();
  const tablet = isTablet(breakpoint);
  const { state } = useSession();
  const { t } = useTranslation('app');
  const { t: tCommon } = useTranslation('common');
  const chapters = useChapters();
  const exams = useRunningExams();

  const greeting =
    state.status === 'ready'
      ? t('home.welcome', { name: state.session.user.name })
      : t('home.subtitle');
  const role = state.status === 'ready' ? (state.session.user.role ?? 'STUDENT') : null;
  const roleKey = role === null ? undefined : ROLE_KEYS[role];

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: theme.background }]} edges={['top']}>
      <Screen contentStyle={styles.content}>
        <PageHeader
          title={t('home.title')}
          description={greeting}
          icon="home"
          actions={
            role === null ? undefined : (
              <Badge variant="secondary">{roleKey === undefined ? role : t(roleKey)}</Badge>
            )
          }
        />

        {state.status === 'loading' ? <Spinner label={t('session.restoring')} /> : null}

        {state.status === 'signed-out' ? (
          <Card style={styles.noticeCard}>
            <EmptyState
              icon={<Icon name="lock" size={30} tintColor={theme.mutedForeground} />}
              title={state.expired ? t('session.expiredTitle') : t('session.signedOutTitle')}
              description={t('session.signedOutHome')}
            />
            <Button label={tCommon('auth.login')} fullWidth onPress={() => router.push('/sign-in')} />
          </Card>
        ) : null}

        {state.status === 'error' ? (
          <ErrorState title={t('session.restoreErrorTitle')} message={state.message} />
        ) : null}

        {state.status === 'ready' ? (
          <View style={styles.stack}>
            <HomeFocus chapters={chapters} exams={exams} />

            <View style={styles.section}>
              <ThemedText type="subheading">{t('home.explore')}</ThemedText>
              <View style={styles.quickGrid}>
                <QuickLink
                  href="/courses"
                  icon="book"
                  title={t('links.courses')}
                  description={t('links.coursesDescription')}
                  style={[styles.quickItem, tablet && styles.quickItemTabletCols]}
                />
                <QuickLink
                  href="/assignments"
                  icon="assignment"
                  title={t('links.assignments')}
                  description={t('links.assignmentsDescription')}
                  style={[styles.quickItem, tablet && styles.quickItemTabletCols]}
                />
                <QuickLink
                  href="/notifications"
                  icon="notifications"
                  title={t('links.notifications')}
                  description={t('links.notificationsDescription')}
                  style={[styles.quickItem, tablet && styles.quickItemTabletCols]}
                />
                <QuickLink
                  href="/search"
                  icon="search"
                  title={t('links.search')}
                  description={t('links.searchDescription')}
                  style={[styles.quickItem, tablet && styles.quickItemTabletCols]}
                />
                <QuickLink
                  href="/practice"
                  icon="quiz"
                  title={t('links.practice')}
                  description={t('links.practiceDescription')}
                  style={[styles.quickItem, tablet && styles.quickItemTabletCols]}
                />
                <QuickLink
                  href="/examinations"
                  icon="timer"
                  title={t('links.examinations')}
                  description={t('links.examinationsDescription')}
                  style={[styles.quickItem, tablet && styles.quickItemTabletCols]}
                />
              </View>
            </View>
          </View>
        ) : null}
      </Screen>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  content: {
    paddingBottom: BottomTabInset + spacing.xxl,
  },
  stack: {
    gap: spacing.xxl,
  },
  section: {
    gap: spacing.md,
  },
  quickGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.md,
  },
  quickItem: {
    flexBasis: '100%',
  },
  quickItemTabletCols: {
    flexBasis: '31%',
    flexGrow: 1,
  },
  noticeCard: {
    paddingVertical: spacing.md,
  },
});

export default HomeScreen;
