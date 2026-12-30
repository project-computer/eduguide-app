import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { ErrorState, Spinner } from '@/components/ui';
import { useSession } from '@/features/auth/session-context';
import { RemoteStateView } from '@/features/learning/components/remote-state-view';
import { useTheme } from '@/hooks/use-theme';
import { useTranslation } from '@/i18n';
import { spacing } from '@/theme';

/**
 * Gates exam screens on the signed-in session so inner screens can assume a
 * token without breaking the rules of hooks. Signed-out/expired states reuse
 * the learning flow's RemoteStateView.
 */
export const ExamAuthBoundary = ({ children }: { children: ReactNode }) => {
  const { state } = useSession();
  const theme = useTheme();
  const { t } = useTranslation('app');

  if (state.status === 'loading') {
    return (
      <View style={[styles.center, { backgroundColor: theme.background }]}>
        <Spinner label={t('session.restoring')} />
      </View>
    );
  }
  if (state.status === 'error') {
    return (
      <View style={[styles.center, { backgroundColor: theme.background }]}>
        <ErrorState title={t('session.restoreErrorTitle')} message={state.message} />
      </View>
    );
  }
  if (state.status === 'signed-out') {
    return (
      <View style={[styles.center, { backgroundColor: theme.background }]}>
        <RemoteStateView<never>
          state={{ status: state.expired ? 'expired' : 'signed-out' }}
          emptyMessage="">
          {() => null}
        </RemoteStateView>
      </View>
    );
  }
  return <>{children}</>;
};

const styles = StyleSheet.create({
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xxl,
  },
});
