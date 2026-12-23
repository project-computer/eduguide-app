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
import { Button, Card, Icon, Input, Label, Screen } from '@/components/ui';
import { useSession } from '@/features/auth/session-context';
import { describeError } from '@/features/learning/api/client';
import { useTheme } from '@/hooks/use-theme';
import { radii, spacing } from '@/theme';

const SignInScreen = () => {
  const { state, signIn } = useSession();
  const theme = useTheme();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const submit = async (): Promise<void> => {
    if (submitting) return;
    if (email.trim().length === 0 || password.length === 0) {
      setError('Enter your email and password.');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      await signIn({ email: email.trim(), password });
      router.replace('/courses');
    } catch (caught) {
      setError(describeError(caught));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Screen scroll={false} contentStyle={styles.screen}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <View style={styles.hero}>
            <View style={[styles.brandChip, { backgroundColor: theme.primary }]}>
              <Icon name="school" size={30} tintColor={theme.primaryForeground} />
            </View>
            <ThemedText type="display" style={styles.center}>
              Welcome back
            </ThemedText>
            <ThemedText type="body" themeColor="mutedForeground" style={styles.center}>
              Sign in with your EduGuide account to see your courses.
            </ThemedText>
          </View>

          <Card style={styles.card}>
            {state.status === 'signed-out' && state.expired ? (
              <View style={[styles.notice, { backgroundColor: theme.warningSoft }]}>
                <Icon name="timer" size={18} tintColor={theme.warning} />
                <ThemedText type="label" style={{ color: theme.warning }}>
                  Your session expired. Sign in again.
                </ThemedText>
              </View>
            ) : null}

            {state.status === 'ready' ? (
              <View style={styles.stack}>
                <ThemedText type="body">
                  You are already signed in as {state.session.user.name}.
                </ThemedText>
                <Button
                  label="Go to courses"
                  variant="secondary"
                  fullWidth
                  onPress={() => router.replace('/courses')}
                />
              </View>
            ) : (
              <View style={styles.form}>
                <View>
                  <Label nativeID="sign-in-email">Email</Label>
                  <Input
                    value={email}
                    onChangeText={setEmail}
                    placeholder="you@example.com"
                    autoCapitalize="none"
                    autoComplete="email"
                    keyboardType="email-address"
                    inputMode="email"
                    accessibilityLabel="Email"
                  />
                </View>

                <View>
                  <Label nativeID="sign-in-password">Password</Label>
                  <Input
                    value={password}
                    onChangeText={setPassword}
                    placeholder="Your password"
                    secureTextEntry
                    autoCapitalize="none"
                    autoComplete="current-password"
                    accessibilityLabel="Password"
                    onSubmitEditing={() => {
                      void submit();
                    }}
                  />
                </View>

                {error === null ? null : (
                  <View style={styles.errorRow}>
                    <Icon name="error" size={16} tintColor={theme.destructive} />
                    <ThemedText type="label" style={{ color: theme.destructive }}>
                      {error}
                    </ThemedText>
                  </View>
                )}

                <Button
                  label={submitting ? 'Signing in…' : 'Sign in'}
                  loading={submitting}
                  fullWidth
                  size="lg"
                  onPress={() => {
                    void submit();
                  }}
                />
              </View>
            )}
          </Card>

          <ThemedText type="caption" themeColor="mutedForeground" style={styles.center}>
            EduGuide · Learning that meets you where you are
          </ThemedText>
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
};

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  flex: {
    flex: 1,
  },
  scroll: {
    flexGrow: 1,
    justifyContent: 'center',
    gap: spacing.xxl,
    paddingVertical: spacing.xxl,
  },
  hero: {
    alignItems: 'center',
    gap: spacing.sm,
  },
  brandChip: {
    width: 64,
    height: 64,
    borderRadius: radii.xxl,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.xs,
  },
  center: {
    textAlign: 'center',
  },
  card: {
    gap: spacing.lg,
    padding: spacing.xl,
  },
  stack: {
    gap: spacing.md,
  },
  form: {
    gap: spacing.lg,
  },
  notice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radii.md,
  },
  errorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
});

export default SignInScreen;
