import { router } from 'expo-router';
import { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
} from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useSession } from '@/features/auth/session-context';
import { describeError } from '@/features/learning/api/client';
import { useTheme } from '@/hooks/use-theme';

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
    <ThemedView style={styles.container}>
      <KeyboardAvoidingView
        style={styles.container}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <ThemedText type="subtitle">Welcome back</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            Sign in with your EduGuide account to see your courses.
          </ThemedText>

          {state.status === 'signed-out' && state.expired ? (
            <ThemedView type="backgroundElement" style={styles.notice}>
              <ThemedText type="small">Your session expired. Sign in again.</ThemedText>
            </ThemedView>
          ) : null}

          {state.status === 'ready' ? (
            <ThemedView style={styles.stack}>
              <ThemedText type="small">
                You are already signed in as {state.session.user.name}.
              </ThemedText>
              <Pressable onPress={() => router.replace('/courses')}>
                <ThemedText type="linkPrimary">Go to courses</ThemedText>
              </Pressable>
            </ThemedView>
          ) : (
            <ThemedView style={styles.form}>
              <TextInput
                value={email}
                onChangeText={setEmail}
                placeholder="Email"
                placeholderTextColor={theme.textSecondary}
                autoCapitalize="none"
                autoComplete="email"
                keyboardType="email-address"
                inputMode="email"
                style={[
                  styles.input,
                  { backgroundColor: theme.backgroundElement, color: theme.text },
                ]}
              />
              <TextInput
                value={password}
                onChangeText={setPassword}
                placeholder="Password"
                placeholderTextColor={theme.textSecondary}
                secureTextEntry
                autoCapitalize="none"
                autoComplete="current-password"
                onSubmitEditing={() => {
                  void submit();
                }}
                style={[
                  styles.input,
                  { backgroundColor: theme.backgroundElement, color: theme.text },
                ]}
              />

              {error === null ? null : (
                <ThemedText type="small" style={styles.error}>
                  {error}
                </ThemedText>
              )}

              <Pressable
                disabled={submitting}
                onPress={() => {
                  void submit();
                }}
                style={({ pressed }) => [
                  styles.submit,
                  { backgroundColor: theme.backgroundSelected },
                  (pressed || submitting) && styles.submitPressed,
                ]}>
                <ThemedText type="smallBold">
                  {submitting ? 'Signing in…' : 'Sign in'}
                </ThemedText>
              </Pressable>
            </ThemedView>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    padding: Spacing.four,
    gap: Spacing.three,
    maxWidth: 520,
    width: '100%',
    alignSelf: 'center',
  },
  form: {
    gap: Spacing.two,
  },
  stack: {
    gap: Spacing.two,
    alignItems: 'flex-start',
  },
  notice: {
    padding: Spacing.three,
    borderRadius: Spacing.three,
  },
  input: {
    borderRadius: Spacing.two,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.three,
    fontSize: 16,
  },
  error: {
    color: '#d33',
  },
  submit: {
    alignItems: 'center',
    borderRadius: Spacing.two,
    paddingVertical: Spacing.three,
  },
  submitPressed: {
    opacity: 0.6,
  },
});

export default SignInScreen;
