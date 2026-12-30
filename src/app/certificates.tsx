import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  Icon,
  PageHeader,
  Screen,
  Spinner,
} from '@/components/ui';
import { formatIssuedDate } from '@/features/achievements/format';
import { useCertificates } from '@/features/achievements/hooks';
import { useSession } from '@/features/auth/session-context';
import { useTheme } from '@/hooks/use-theme';
import { useTranslation } from '@/i18n';
import { radii, spacing } from '@/theme';

/** Student-facing list of earned certificates (GET_MY_CERTIFICATES). */
const CertificatesScreen = () => {
  const { state: sessionState } = useSession();
  const certificates = useCertificates();
  const theme = useTheme();
  const { t } = useTranslation('mobileAccount');
  const { t: tApp } = useTranslation('app');
  const { t: tCommon } = useTranslation('common');

  const renderSignedOut = (expired: boolean) => (
    <Card style={styles.noticeCard}>
      <EmptyState
        icon={<Icon name="lock" size={40} tintColor={theme.mutedForeground} />}
        title={expired ? tApp('session.expiredTitle') : tApp('session.signedOutTitle')}
        description={t('certificates.signedOut')}
      />
      <Button
        label={tCommon('auth.login')}
        fullWidth
        onPress={() => router.push('/sign-in')}
      />
    </Card>
  );

  return (
    <Screen>
      <PageHeader
        title={tApp('headers.certificates')}
        description={t('certificates.description')}
        icon="certificate"
      />

      {sessionState.status === 'loading' ? (
        <Spinner label={tApp('session.restoring')} />
      ) : null}

      {sessionState.status === 'error' ? (
        <ErrorState title={tApp('session.restoreErrorTitle')} message={sessionState.message} />
      ) : null}

      {sessionState.status === 'signed-out'
        ? renderSignedOut(sessionState.expired)
        : null}

      {sessionState.status === 'ready' ? (
        <>
          {certificates.state.status === 'loading' ? (
            <Spinner label={tCommon('common.loading')} />
          ) : null}

          {certificates.state.status === 'signed-out' ? renderSignedOut(false) : null}
          {certificates.state.status === 'expired' ? renderSignedOut(true) : null}

          {certificates.state.status === 'error' ? (
            <ErrorState
              title={tCommon('common.error')}
              message={certificates.state.message}
              onRetry={certificates.reload}
            />
          ) : null}

          {certificates.state.status === 'empty' ? (
            <EmptyState
              icon={<Icon name="certificate" size={40} tintColor={theme.mutedForeground} />}
              title={t('certificates.empty')}
              description={t('certificates.emptyBody')}
            />
          ) : null}

          {certificates.state.status === 'ready' ? (
            <View style={styles.list}>
              {certificates.state.data.map((certificate) => (
                <Card key={certificate.id} style={styles.card}>
                  <View style={styles.headerRow}>
                    <View style={[styles.iconChip, { backgroundColor: theme.accentYellowSoft }]}>
                      <Icon name="trophy" size={22} tintColor={theme.warning} />
                    </View>
                    <View style={styles.flex}>
                      <ThemedText type="subheading">{certificate.courseName}</ThemedText>
                      <ThemedText type="caption" themeColor="mutedForeground">
                        {t('certificates.recipient')}: {certificate.userName}
                      </ThemedText>
                    </View>
                  </View>

                  <View style={styles.metaRow}>
                    <ThemedText type="caption" themeColor="mutedForeground">
                      {t('certificates.issued')}
                    </ThemedText>
                    <ThemedText type="labelStrong">{formatIssuedDate(certificate.issuedAt)}</ThemedText>
                  </View>

                  <View
                    style={[
                      styles.codeBox,
                      { backgroundColor: theme.muted, borderColor: theme.border },
                    ]}>
                    <ThemedText type="caption" themeColor="mutedForeground">
                      {t('certificates.code')}
                    </ThemedText>
                    <ThemedText type="code" selectable>
                      {certificate.verificationCode}
                    </ThemedText>
                  </View>
                </Card>
              ))}
            </View>
          ) : null}
        </>
      ) : null}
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
    alignItems: 'center',
    gap: spacing.md,
  },
  iconChip: {
    width: 44,
    height: 44,
    borderRadius: radii.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  flex: {
    flex: 1,
    gap: spacing.xxs,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  codeBox: {
    gap: spacing.xxs,
    borderWidth: 1,
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  noticeCard: {
    paddingVertical: spacing.md,
  },
});

export default CertificatesScreen;
