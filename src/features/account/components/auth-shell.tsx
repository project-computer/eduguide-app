import { Image } from 'expo-image';
import type { ReactNode } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Card } from '@/components/ui';
import { useTheme } from '@/hooks/use-theme';
import { radii, spacing } from '@/theme';

/**
 * Mobile port of the web `shared/ui/AuthLayout.tsx`, matching the existing
 * sign-in screen: Enhance logo, centred card on a muted background.
 */
export const AuthShell = ({
  title,
  description,
  children,
  footer,
}: {
  title: string;
  description?: string;
  children: ReactNode;
  footer?: ReactNode;
}) => {
  const theme = useTheme();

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
              {title}
            </ThemedText>
            {description === undefined ? null : (
              <ThemedText type="label" themeColor="mutedForeground" style={styles.center}>
                {description}
              </ThemedText>
            )}
          </View>
          {children}
        </Card>

        {footer === undefined ? null : <View style={styles.footer}>{footer}</View>}
      </ScrollView>
    </KeyboardAvoidingView>
  );
};

export const AuthLink = ({
  label,
  onPress,
  accessibilityLabel,
}: {
  label: string;
  onPress: () => void;
  accessibilityLabel?: string;
}) => (
  <Pressable
    accessibilityRole="link"
    accessibilityLabel={accessibilityLabel ?? label}
    onPress={onPress}
    style={({ pressed }) => [styles.link, pressed && styles.pressed]}>
    <ThemedText type="linkPrimary">{label}</ThemedText>
  </Pressable>
);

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
  footer: {
    marginTop: spacing.xxl,
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    alignItems: 'center',
    gap: spacing.xs,
  },
  link: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: spacing.xs,
  },
  pressed: {
    opacity: 0.7,
  },
});
