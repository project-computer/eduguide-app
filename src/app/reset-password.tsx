import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Button, Icon, Input, Label } from '@/components/ui';
import { accountErrorKey, resetPassword } from '@/features/account/api';
import { AuthShell } from '@/features/account/components/auth-shell';
import { validateResetPasswordForm } from '@/features/account/validation';
import { useTheme } from '@/hooks/use-theme';
import { useTranslation } from '@/i18n';
import { radii, spacing } from '@/theme';

const ResetPasswordScreen = () => {
  const params = useLocalSearchParams<{ token?: string | string[] }>();
  const rawToken = params.token;
  const token = (Array.isArray(rawToken) ? rawToken[0] : rawToken)?.trim() ?? '';

  const theme = useTheme();
  const { t } = useTranslation('mobileAccount');
  const { t: tCommon } = useTranslation('common');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [succeeded, setSucceeded] = useState(false);

  const submit = async (): Promise<void> => {
    if (submitting) return;
    if (token.length === 0) return;

    const validation = validateResetPasswordForm({ password, confirmPassword });
    if (!validation.ok) {
      setError(tCommon(validation.errorKey));
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      await resetPassword(token, validation.data.password);
      setSucceeded(true);
    } catch (caught) {
      setError(t(accountErrorKey(caught)));
    } finally {
      setSubmitting(false);
    }
  };

  if (token.length === 0 && !succeeded) {
    return (
      <AuthShell title={t('reset.title')}>
        <View style={styles.stack}>
          <View style={[styles.notice, { backgroundColor: theme.accentRedSoft }]}>
            <Icon name="error" size={20} tintColor={theme.destructive} />
            <View style={styles.noticeCopy}>
              <ThemedText type="labelStrong" style={{ color: theme.destructive }}>
                {t('reset.missingTokenTitle')}
              </ThemedText>
              <ThemedText type="label" themeColor="mutedForeground">
                {t('reset.missingTokenBody')}
              </ThemedText>
            </View>
          </View>
          <Button
            label={t('reset.requestNew')}
            fullWidth
            onPress={() => router.replace('/forgot-password')}
          />
          <Button
            label={tCommon('auth.signIn')}
            variant="outline"
            fullWidth
            onPress={() => router.replace('/sign-in')}
          />
        </View>
      </AuthShell>
    );
  }

  return (
    <AuthShell title={t('reset.title')} description={t('reset.description')}>
      {succeeded ? (
        <View style={styles.stack}>
          <View style={[styles.notice, { backgroundColor: theme.successSoft }]}>
            <Icon name="checkCircle" size={20} tintColor={theme.success} />
            <View style={styles.noticeCopy}>
              <ThemedText type="labelStrong" style={{ color: theme.success }}>
                {t('reset.successTitle')}
              </ThemedText>
              <ThemedText type="label" themeColor="mutedForeground">
                {t('reset.successBody')}
              </ThemedText>
            </View>
          </View>
          <Button
            label={t('reset.goToSignIn')}
            fullWidth
            onPress={() => router.replace('/sign-in')}
          />
        </View>
      ) : (
        <View style={styles.form}>
          <View style={styles.field}>
            <Label nativeID="reset-password">{tCommon('auth.password')}</Label>
            <Input
              value={password}
              onChangeText={(value) => {
                setPassword(value);
                setError(null);
              }}
              placeholder={tCommon('auth.password')}
              editable={!submitting}
              secureTextEntry
              autoCapitalize="none"
              autoComplete="new-password"
              accessibilityLabel={tCommon('auth.password')}
            />
          </View>

          <View style={styles.field}>
            <Label nativeID="reset-confirm-password">{tCommon('auth.confirmPassword')}</Label>
            <Input
              value={confirmPassword}
              onChangeText={(value) => {
                setConfirmPassword(value);
                setError(null);
              }}
              placeholder={tCommon('auth.confirmPassword')}
              editable={!submitting}
              secureTextEntry
              autoCapitalize="none"
              autoComplete="new-password"
              accessibilityLabel={tCommon('auth.confirmPassword')}
              onSubmitEditing={() => {
                void submit();
              }}
            />
          </View>

          {error === null ? null : (
            <ThemedText type="label" style={{ color: theme.destructive }}>
              {error}
            </ThemedText>
          )}

          <Button
            label={submitting ? t('reset.submitting') : t('reset.submit')}
            loading={submitting}
            disabled={submitting}
            fullWidth
            onPress={() => {
              void submit();
            }}
          />
          <Button
            label={tCommon('common.cancel')}
            variant="outline"
            disabled={submitting}
            onPress={() => router.replace('/sign-in')}
          />
        </View>
      )}
    </AuthShell>
  );
};

const styles = StyleSheet.create({
  form: {
    gap: spacing.lg,
  },
  stack: {
    gap: spacing.lg,
  },
  field: {
    gap: spacing.xs,
  },
  notice: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radii.md,
  },
  noticeCopy: {
    flex: 1,
    gap: spacing.xxs,
  },
});

export default ResetPasswordScreen;
