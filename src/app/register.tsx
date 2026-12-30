import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Button, Icon, Input, Label } from '@/components/ui';
import { accountErrorKey, register, registerErrorKey } from '@/features/account/api';
import { AuthLink, AuthShell } from '@/features/account/components/auth-shell';
import { validateRegisterForm } from '@/features/account/validation';
import { useSession } from '@/features/auth/session-context';
import { useTheme } from '@/hooks/use-theme';
import { useTranslation } from '@/i18n';
import { radii, spacing } from '@/theme';

const CheckRow = ({
  checked,
  onToggle,
  label,
  disabled = false,
}: {
  checked: boolean;
  onToggle: () => void;
  label: string;
  disabled?: boolean;
}) => {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked, disabled }}
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onToggle}
      style={({ pressed }) => [styles.checkRow, pressed && styles.pressed]}>
      <View
        style={[
          styles.checkbox,
          {
            borderColor: checked ? theme.primary : theme.input,
            backgroundColor: checked ? theme.primary : theme.background,
          },
        ]}>
        {checked ? <Icon name="check" size={14} tintColor={theme.primaryForeground} /> : null}
      </View>
      <ThemedText type="caption" themeColor="mutedForeground" style={styles.checkLabel}>
        {label}
      </ThemedText>
    </Pressable>
  );
};

/** Mobile port of the web RegisterPage + RegisterForm. */
const RegisterScreen = () => {
  const { state, signIn } = useSession();
  const theme = useTheme();
  const { t } = useTranslation('mobileAccount');
  const { t: tCommon } = useTranslation('common');
  const { t: tApp } = useTranslation('app');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [parentalConsent, setParentalConsent] = useState(false);
  const [marketingOptIn, setMarketingOptIn] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const submit = async (): Promise<void> => {
    if (submitting) return;

    const validation = validateRegisterForm({ name, email, password, confirmPassword });
    if (!validation.ok) {
      setError(tCommon(validation.errorKey));
      return;
    }
    // Most learners are minors: signup requires a guardian's consent.
    if (!parentalConsent) {
      setError(tCommon('auth.parentalConsentRequired'));
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      await register({
        ...validation.data,
        marketingOptIn,
        parentalConsent,
      });
    } catch (caught) {
      setError(t(registerErrorKey(caught)));
      setSubmitting(false);
      return;
    }

    try {
      await signIn({ email: validation.data.email, password: validation.data.password });
      router.replace('/');
    } catch (caught) {
      setError(t(accountErrorKey(caught)));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthShell
      title={tCommon('auth.register')}
      description={t('register.subtitle')}
      footer={
        <>
          <ThemedText type="label" themeColor="mutedForeground">
            {tCommon('auth.haveAccount')}
          </ThemedText>
          <AuthLink label={t('register.signInLink')} onPress={() => router.replace('/sign-in')} />
          <ThemedText type="label" themeColor="mutedForeground">
            ·
          </ThemedText>
          <AuthLink
            label={t('register.forgotLink')}
            onPress={() => router.push('/forgot-password')}
          />
        </>
      }>
      {state.status === 'ready' ? (
        <View style={styles.stack}>
          <ThemedText type="body" style={styles.center}>
            {tApp('session.alreadySignedIn', { name: state.session.user.name })}
          </ThemedText>
          <Button
            label={tApp('session.goHome')}
            variant="secondary"
            fullWidth
            onPress={() => router.replace('/')}
          />
        </View>
      ) : (
        <View style={styles.form}>
          <View style={styles.field}>
            <Label nativeID="register-name">{tCommon('auth.username')}</Label>
            <Input
              value={name}
              onChangeText={setName}
              placeholder={tCommon('auth.username')}
              editable={!submitting}
              autoCapitalize="none"
              autoComplete="name"
              accessibilityLabel={tCommon('auth.username')}
            />
          </View>

          <View style={styles.field}>
            <Label nativeID="register-email">{tCommon('auth.email')}</Label>
            <Input
              value={email}
              onChangeText={setEmail}
              placeholder={tCommon('auth.email')}
              editable={!submitting}
              autoCapitalize="none"
              autoComplete="email"
              keyboardType="email-address"
              inputMode="email"
              accessibilityLabel={tCommon('auth.email')}
            />
          </View>

          <View style={styles.field}>
            <Label nativeID="register-password">{tCommon('auth.password')}</Label>
            <Input
              value={password}
              onChangeText={setPassword}
              placeholder={tCommon('auth.password')}
              editable={!submitting}
              secureTextEntry
              autoCapitalize="none"
              autoComplete="new-password"
              accessibilityLabel={tCommon('auth.password')}
            />
          </View>

          <View style={styles.field}>
            <Label nativeID="register-confirm-password">{tCommon('auth.confirmPassword')}</Label>
            <Input
              value={confirmPassword}
              onChangeText={setConfirmPassword}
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

          <CheckRow
            checked={parentalConsent}
            disabled={submitting}
            onToggle={() => {
              setParentalConsent((value) => !value);
              setError(null);
            }}
            label={tCommon('auth.parentalConsent')}
          />
          <CheckRow
            checked={marketingOptIn}
            disabled={submitting}
            onToggle={() => setMarketingOptIn((value) => !value)}
            label={tCommon('auth.marketingOptIn')}
          />

          <Button
            label={submitting ? tCommon('auth.registering') : tCommon('auth.register')}
            loading={submitting}
            disabled={submitting}
            fullWidth
            onPress={() => {
              void submit();
            }}
            style={styles.submit}
          />

          {error === null ? null : (
            <ThemedText type="label" style={[styles.center, { color: theme.destructive }]}>
              {error}
            </ThemedText>
          )}
        </View>
      )}
    </AuthShell>
  );
};

const styles = StyleSheet.create({
  stack: {
    gap: spacing.md,
  },
  form: {
    gap: spacing.lg,
  },
  field: {
    gap: spacing.xs,
  },
  submit: {
    marginTop: spacing.sm,
  },
  center: {
    textAlign: 'center',
  },
  checkRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    minHeight: 44,
  },
  checkbox: {
    width: 20,
    height: 20,
    borderRadius: radii.sm - 2,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  checkLabel: {
    flex: 1,
  },
  pressed: {
    opacity: 0.7,
  },
});

export default RegisterScreen;
