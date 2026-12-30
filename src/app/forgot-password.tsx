import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Button, Icon, Input, Label } from '@/components/ui';
import { accountErrorKey, requestPasswordReset } from '@/features/account/api';
import { AuthShell } from '@/features/account/components/auth-shell';
import { validateEmail } from '@/features/account/validation';
import { useTheme } from '@/hooks/use-theme';
import { useTranslation } from '@/i18n';
import { radii, spacing } from '@/theme';

/** Mobile port of the web ForgotPasswordPage, localised in Thai. */
const ForgotPasswordScreen = () => {
  const theme = useTheme();
  const { t } = useTranslation('mobileAccount');
  const { t: tCommon } = useTranslation('common');
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const submit = async (): Promise<void> => {
    if (submitting) return;
    const validation = validateEmail(email);
    if (!validation.ok) {
      setError(tCommon(validation.errorKey));
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      await requestPasswordReset(validation.email);
      setSubmitted(true);
    } catch (caught) {
      setError(t(accountErrorKey(caught)));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthShell title={t('forgot.title')} description={t('forgot.description')}>
      {submitted ? (
        <View style={styles.stack}>
          <View style={[styles.notice, { backgroundColor: theme.successSoft }]}>
            <Icon name="checkCircle" size={20} tintColor={theme.success} />
            <View style={styles.noticeCopy}>
              <ThemedText type="labelStrong" style={{ color: theme.success }}>
                {t('forgot.successTitle')}
              </ThemedText>
              <ThemedText type="label" themeColor="mutedForeground">
                {t('forgot.successBody')}
              </ThemedText>
            </View>
          </View>
          <Button
            label={t('forgot.backToSignIn')}
            variant="outline"
            fullWidth
            onPress={() => router.replace('/sign-in')}
          />
        </View>
      ) : (
        <View style={styles.form}>
          <View style={styles.field}>
            <Label nativeID="forgot-email">{tCommon('auth.email')}</Label>
            <Input
              value={email}
              onChangeText={(value) => {
                setEmail(value);
                setError(null);
              }}
              placeholder={tCommon('auth.email')}
              editable={!submitting}
              autoCapitalize="none"
              autoComplete="email"
              keyboardType="email-address"
              inputMode="email"
              accessibilityLabel={tCommon('auth.email')}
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
            label={submitting ? t('forgot.sending') : t('forgot.submit')}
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

export default ForgotPasswordScreen;
