import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { StyleSheet } from 'react-native';

import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  Icon,
  Screen,
  Spinner,
} from '@/components/ui';
import { useSession } from '@/features/auth/session-context';
import { useTheme } from '@/hooks/use-theme';
import { useTranslation } from '@/i18n';
import { spacing } from '@/theme';

/**
 * Session gate shared by every homework-set route: waits for the stored
 * session, renders the signed-out / error cards, then hands the bearer token
 * to the screen content.
 */
export const SetGate = ({ children }: { children: (token: string) => ReactNode }) => {
  const theme = useTheme();
  const { t } = useTranslation('common');
  const { state } = useSession();

  if (state.status === 'loading') {
    return (
      <Screen>
        <Spinner label={t('common.loading')} />
      </Screen>
    );
  }

  if (state.status === 'error') {
    return (
      <Screen>
        <ErrorState title={t('common.error')} message={state.message} />
      </Screen>
    );
  }

  if (state.status !== 'ready') {
    return (
      <Screen>
        <Card style={styles.card}>
          <EmptyState
            icon={<Icon name="lock" size={40} tintColor={theme.mutedForeground} />}
            title={t('error.unauthorized')}
          />
          <Button
            label={t('auth.login')}
            fullWidth
            onPress={() => router.push('/sign-in' as never)}
          />
        </Card>
      </Screen>
    );
  }

  return <>{children(state.session.token)}</>;
};

const styles = StyleSheet.create({
  card: {
    padding: spacing.lg,
    gap: spacing.sm,
  },
});
