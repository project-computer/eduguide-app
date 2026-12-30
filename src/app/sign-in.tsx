import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Button, Card, Icon, Input, Label } from '@/components/ui';
import { useSession } from '@/features/auth/session-context';
import { describeError } from '@/features/learning/api/client';
import { useTheme } from '@/hooks/use-theme';
import { useTranslation } from '@/i18n';
import { radii, spacing } from '@/theme';

/** Mirrors the web client's AuthLayout + LoginPage (shared/ui/AuthLayout.tsx). */
const SignInScreen = () => {
  const { state, signIn } = useSession();
  const theme = useTheme();
  const { t } = useTranslation('app');
  const { t: tCommon } = useTranslation('common');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const submit = async (): Promise<void> => {
    if (submitting) return;
    if (email.trim().length === 0 || password.length === 0) {
      setError(t('session.missingCredentials'));
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      await signIn({ email: email.trim(), password });
      router.replace('/');
    } catch (caught) {
      setError(describeError(caught));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={[styles.flex, { backgroundColor: theme.muted }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}>
        <View style={styles.brand}>
          <Image
            source={require('@/assets/images/logo-enhance.png')}
            style={styles.logo}
            contentFit="contain"
            accessibilityLabel="Enhance"
          />
        </View>

        <Card style={styles.card}>
          <View style={styles.header}>
            <ThemedText type="title" style={styles.center}>
              {tCommon('auth.login')}
            </ThemedText>
            <ThemedText type="label" themeColor="mutedForeground" style={styles.center}>
              {t('signIn.subtitle')}
            </ThemedText>
          </View>

          {state.status === 'signed-out' && state.expired ? (
            <View style={[styles.notice, { backgroundColor: theme.retry }]}>
              <Icon name="timer" size={18} tintColor={theme.retryForeground} />
              <ThemedText type="label" style={{ color: theme.retryForeground, flex: 1 }}>
                {t('session.expiredSignInAgain')}
              </ThemedText>
            </View>
          ) : null}

          {state.status === 'ready' ? (
            <View style={styles.stack}>
              <ThemedText type="body" style={styles.center}>
                {t('session.alreadySignedIn', { name: state.session.user.name })}
              </ThemedText>
              <Button
                label={t('session.goHome')}
                variant="secondary"
                fullWidth
                onPress={() => router.replace('/')}
              />
            </View>
          ) : (
            <View style={styles.form}>
              <View style={styles.field}>
                <Label nativeID="sign-in-email">{tCommon('auth.email')}</Label>
                <Input
                  value={email}
                  onChangeText={setEmail}
                  placeholder={tCommon('auth.email')}
                  autoCapitalize="none"
                  autoComplete="email"
                  keyboardType="email-address"
                  inputMode="email"
                  accessibilityLabel={tCommon('auth.email')}
                />
              </View>

              <View style={styles.field}>
                <Label nativeID="sign-in-password">{tCommon('auth.password')}</Label>
                <Input
                  value={password}
                  onChangeText={setPassword}
                  placeholder={tCommon('auth.password')}
                  secureTextEntry
                  autoCapitalize="none"
                  autoComplete="current-password"
                  accessibilityLabel={tCommon('auth.password')}
                  onSubmitEditing={() => {
                    void submit();
                  }}
                />
              </View>

              <Button
                label={submitting ? tCommon('auth.loggingIn') : tCommon('auth.login')}
                loading={submitting}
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

              <View style={styles.links}>
                <Button
                  label={tCommon('auth.forgotPassword')}
                  variant="ghost"
                  size="sm"
                  onPress={() => router.push('/forgot-password')}
                />
                <View style={styles.registerRow}>
                  <ThemedText type="caption" themeColor="mutedForeground">
                    {tCommon('auth.haveAccount')}
                  </ThemedText>
                  <Button
                    label={tCommon('auth.register')}
                    variant="ghost"
                    size="sm"
                    onPress={() => router.push('/register')}
                  />
                </View>
              </View>
            </View>
          )}
        </Card>

        <ThemedText type="label" themeColor="mutedForeground" style={[styles.center, styles.footer]}>
          {t('signIn.footer')}
        </ThemedText>
      </ScrollView>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  scroll: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.huge,
  },
  brand: {
    marginBottom: spacing.xxl,
    alignItems: 'center',
  },
  logo: {
    height: 48,
    width: 180,
  },
  card: {
    width: '100%',
    maxWidth: 448,
    borderRadius: radii.lg,
    paddingHorizontal: spacing.xxl,
    paddingVertical: spacing.xxl,
    gap: spacing.lg,
  },
  header: {
    gap: spacing.xs,
    marginBottom: spacing.xs,
  },
  center: {
    textAlign: 'center',
  },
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
  links: {
    alignItems: 'center',
    gap: spacing.xs,
  },
  registerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    flexWrap: 'wrap',
  },
  notice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radii.md,
  },
  footer: {
    marginTop: spacing.xxl,
  },
});

export default SignInScreen;
