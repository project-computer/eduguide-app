import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Switch, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  Icon,
  Input,
  Label,
  PageHeader,
  ProgressBar,
  Screen,
  Spinner,
} from '@/components/ui';
import { BottomTabInset } from '@/constants/theme';
import { useAnalytics } from '@/features/analytics/provider';
import { useSession } from '@/features/auth/session-context';
import { QuickLink } from '@/features/home/components/quick-link';
import { RemoteStateView } from '@/features/learning/components/remote-state-view';
import type { ProfileData, StudentEnrollment } from '@/features/profile/api';
import { useProfile } from '@/features/profile/hooks';
import {
  activeEnrollments,
  initialsOf,
  profileStats,
} from '@/features/profile/profile-stats';
import { validateProfileForm } from '@/features/profile/profile-validation';
import { useTheme } from '@/hooks/use-theme';
import { useTranslation } from '@/i18n';
import { radii, spacing } from '@/theme';

const ROLE_KEYS: Record<string, 'roles.STUDENT' | 'roles.INSTRUCTOR' | 'roles.ADMIN'> = {
  STUDENT: 'roles.STUDENT',
  INSTRUCTOR: 'roles.INSTRUCTOR',
  ADMIN: 'roles.ADMIN',
};

const formatJoined = (iso: string): string => {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString('th-TH', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
};

const EditProfileForm = ({
  profile,
  saving,
  onSave,
  onCancel,
}: {
  profile: ProfileData['profile'];
  saving: boolean;
  onSave: (input: { name: string; email: string }) => Promise<boolean>;
  onCancel: () => void;
}) => {
  const theme = useTheme();
  const { t } = useTranslation('app');
  const [name, setName] = useState(profile.name);
  const [email, setEmail] = useState(profile.email);
  const [formError, setFormError] = useState<string | null>(null);

  const submit = async (): Promise<void> => {
    const validationError = validateProfileForm({ name, email });
    if (validationError !== null) {
      setFormError(t(`profile.${validationError}`));
      return;
    }
    setFormError(null);
    const saved = await onSave({ name: name.trim(), email: email.trim() });
    if (!saved) return;
  };

  return (
    <View style={styles.form}>
      <View style={styles.field}>
        <Label nativeID="profile-name">{t('profile.nameLabel')}</Label>
        <Input
          value={name}
          onChangeText={setName}
          editable={!saving}
          autoComplete="name"
          accessibilityLabel={t('profile.nameLabel')}
        />
      </View>
      <View style={styles.field}>
        <Label nativeID="profile-email">{t('profile.emailLabel')}</Label>
        <Input
          value={email}
          onChangeText={setEmail}
          editable={!saving}
          autoCapitalize="none"
          keyboardType="email-address"
          autoComplete="email"
          accessibilityLabel={t('profile.emailLabel')}
        />
      </View>
      {formError === null ? null : (
        <ThemedText type="label" style={{ color: theme.destructive }}>
          {formError}
        </ThemedText>
      )}
      <View style={styles.formActions}>
        <Button
          label={t('profile.saveChanges')}
          loading={saving}
          disabled={saving}
          onPress={() => {
            void submit();
          }}
        />
        <Button label={t('profile.cancel')} variant="outline" disabled={saving} onPress={onCancel} />
      </View>
    </View>
  );
};

const AccountCard = ({
  profile,
  saving,
  actionError,
  onSave,
}: {
  profile: ProfileData['profile'];
  saving: boolean;
  actionError: string | null;
  onSave: (input: { name: string; email: string }) => Promise<boolean>;
}) => {
  const theme = useTheme();
  const { t } = useTranslation('app');
  const [editing, setEditing] = useState(false);
  const roleKey = ROLE_KEYS[profile.role];

  return (
    <Card style={styles.card}>
      {editing ? (
        <>
          <ThemedText type="subheading">{t('profile.editTitle')}</ThemedText>
          <EditProfileForm
            profile={profile}
            saving={saving}
            onSave={async (input) => {
              const ok = await onSave(input);
              if (ok) setEditing(false);
              return ok;
            }}
            onCancel={() => setEditing(false)}
          />
          {actionError === null ? null : (
            <ThemedText type="label" style={{ color: theme.destructive }}>
              {actionError}
            </ThemedText>
          )}
        </>
      ) : (
        <>
          <View style={styles.identityRow}>
            <View style={[styles.avatar, { backgroundColor: theme.primary }]}>
              <ThemedText type="heading" style={{ color: theme.primaryForeground }}>
                {initialsOf(profile.name)}
              </ThemedText>
            </View>
            <View style={styles.identityCopy}>
              <ThemedText type="heading">{profile.name}</ThemedText>
              <ThemedText type="label" themeColor="mutedForeground">
                {profile.email}
              </ThemedText>
              <View style={styles.badges}>
                <Badge variant="info">
                  {roleKey === undefined ? profile.role : t(roleKey)}
                </Badge>
                <Badge variant="secondary">
                  {t('profile.joined', { date: formatJoined(profile.createdAt) })}
                </Badge>
              </View>
            </View>
          </View>
          <Button
            label={t('profile.editTitle')}
            variant="outline"
            size="sm"
            onPress={() => setEditing(true)}
            style={styles.selfStart}
          />
        </>
      )}
    </Card>
  );
};

const StatTile = ({
  label,
  value,
  color,
}: {
  label: string;
  value: number;
  color: string;
}) => (
  <View style={[styles.statTile, { backgroundColor: color }]}>
    <ThemedText type="heading">{value}</ThemedText>
    <ThemedText type="caption" themeColor="mutedForeground">
      {label}
    </ThemedText>
  </View>
);

const EnrollmentRow = ({ enrollment }: { enrollment: StudentEnrollment }) => {
  const { t } = useTranslation('app');
  return (
    <View style={styles.enrollmentRow}>
      <View style={styles.enrollmentHeader}>
        <ThemedText type="labelStrong" style={styles.flex} numberOfLines={2}>
          {enrollment.courseName}
        </ThemedText>
        <ThemedText type="caption" themeColor="mutedForeground">
          {Math.round(enrollment.completionPercentage)}%
        </ThemedText>
      </View>
      {enrollment.courseDescription === null ? null : (
        <ThemedText type="caption" themeColor="mutedForeground" numberOfLines={2}>
          {enrollment.courseDescription}
        </ThemedText>
      )}
      <ProgressBar
        value={enrollment.completionPercentage}
        accessibilityLabel={t('profile.progressLabel', { name: enrollment.courseName })}
      />
    </View>
  );
};

const LearningProgressCard = ({ enrollments }: { enrollments: StudentEnrollment[] }) => {
  const theme = useTheme();
  const { t } = useTranslation('app');
  const { t: tProfile } = useTranslation('profile');
  const stats = profileStats(enrollments);
  const active = activeEnrollments(enrollments);

  return (
    <Card style={styles.card}>
      <ThemedText type="subheading">{tProfile('learningProgress.title')}</ThemedText>

      <View style={styles.statsRow}>
        <StatTile label={t('profile.statsCourses')} value={stats.totalCourses} color={theme.accentBlueSoft} />
        <StatTile label={t('profile.statsInProgress')} value={stats.inProgress} color={theme.accentYellowSoft} />
        <StatTile label={t('profile.statsCompleted')} value={stats.completed} color={theme.successSoft} />
      </View>

      <View style={styles.overall}>
        <ThemedText type="labelStrong">{t('profile.overallProgress')}</ThemedText>
        <View style={styles.overallRow}>
          <ProgressBar
            value={stats.overallProgress}
            accessibilityLabel={t('profile.overallLabel')}
            style={styles.flex}
          />
          <ThemedText type="label">{Math.round(stats.overallProgress)}%</ThemedText>
        </View>
      </View>

      {active.length === 0 ? (
        <ThemedText type="label" themeColor="mutedForeground">
          {t('profile.noActiveCourses')}
        </ThemedText>
      ) : (
        <View style={styles.enrollmentList}>
          <ThemedText type="labelStrong">{t('profile.activeCourses')}</ThemedText>
          {active.map((enrollment) => (
            <EnrollmentRow key={enrollment.id} enrollment={enrollment} />
          ))}
        </View>
      )}

      <Button
        label={t('profile.allCourses')}
        variant="outline"
        onPress={() => router.push('/courses')}
        style={styles.selfStart}
      />
    </Card>
  );
};

const PrivacyCard = () => {
  const theme = useTheme();
  const analytics = useAnalytics();
  const { t } = useTranslation('app');

  return (
    <Card style={styles.privacyCard}>
      <View style={styles.privacyRow}>
        <View style={styles.privacyCopy}>
          <ThemedText type="labelStrong">{t('profile.analyticsTitle')}</ThemedText>
          <ThemedText type="caption" themeColor="mutedForeground">
            {t('profile.analyticsDescription')}
          </ThemedText>
        </View>
        <Switch
          accessibilityLabel={t('profile.analyticsLabel')}
          disabled={!analytics.ready}
          value={analytics.enabled}
          onValueChange={analytics.setEnabled}
          trackColor={{ false: theme.input, true: theme.primary }}
          thumbColor={theme.background}
        />
      </View>
    </Card>
  );
};

const ProfileTab = () => {
  const theme = useTheme();
  const { state, signOut } = useSession();
  const { resource, saving, actionError, save } = useProfile();
  const { t } = useTranslation('app');
  const { t: tCommon } = useTranslation('common');

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: theme.background }]} edges={['top']}>
      <Screen contentStyle={styles.content}>
        <PageHeader
          title={t('profile.title')}
          description={t('profile.description')}
          icon="person"
          actions={
            state.status === 'ready' ? (
              <Button
                label={t('profile.signOut')}
                variant="ghost"
                size="sm"
                onPress={() => {
                  void signOut();
                }}
              />
            ) : undefined
          }
        />

        {state.status === 'loading' ? <Spinner label={t('session.restoring')} /> : null}

        {state.status === 'signed-out' ? (
          <Card>
            <EmptyState
              icon={<Icon name="lock" size={30} tintColor={theme.mutedForeground} />}
              title={state.expired ? t('session.expiredTitle') : t('session.signedOutTitle')}
              description={t('session.signedOutProfile')}
            />
            <Button
              label={tCommon('auth.login')}
              fullWidth
              onPress={() => router.push('/sign-in')}
            />
          </Card>
        ) : null}

        {state.status === 'error' ? (
          <ErrorState title={t('session.restoreErrorTitle')} message={state.message} />
        ) : null}

        {state.status === 'ready' ? (
          <RemoteStateView state={resource.state} onRetry={resource.reload} emptyMessage="">
            {(data) => (
              <>
                <AccountCard
                  profile={data.profile}
                  saving={saving}
                  actionError={actionError}
                  onSave={save}
                />
                <LearningProgressCard enrollments={data.enrollments} />
                <View style={styles.shortcuts}>
                  <QuickLink
                    href="/progress"
                    icon="chart"
                    title={t('links.progress')}
                    description={t('links.progressDescription')}
                  />
                  <QuickLink
                    href="/certificates"
                    icon="certificate"
                    title={t('links.certificates')}
                    description={t('links.certificatesDescription')}
                  />
                  <QuickLink
                    href="/catalog"
                    icon="library"
                    title={t('links.catalog')}
                    description={t('links.catalogDescription')}
                  />
                </View>
              </>
            )}
          </RemoteStateView>
        ) : null}

        <PrivacyCard />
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
  card: {
    gap: spacing.lg,
    padding: spacing.lg,
  },
  shortcuts: {
    gap: spacing.md,
  },
  identityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.lg,
  },
  avatar: {
    width: 72,
    height: 72,
    borderRadius: radii.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  identityCopy: {
    flex: 1,
    gap: spacing.xs,
  },
  badges: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  form: {
    gap: spacing.md,
  },
  field: {
    gap: spacing.xs,
  },
  formActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  selfStart: {
    alignSelf: 'flex-start',
  },
  statsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  statTile: {
    flexGrow: 1,
    flexBasis: 96,
    gap: spacing.xxs,
    padding: spacing.md,
    borderRadius: radii.lg,
  },
  overall: {
    gap: spacing.xs,
  },
  overallRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  enrollmentList: {
    gap: spacing.md,
  },
  enrollmentRow: {
    gap: spacing.xs,
  },
  enrollmentHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  flex: {
    flex: 1,
  },
  privacyCard: {
    padding: spacing.lg,
  },
  privacyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  privacyCopy: {
    flex: 1,
    gap: spacing.xxs,
  },
});

export default ProfileTab;
