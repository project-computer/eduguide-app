import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  Icon,
  PageHeader,
  Screen,
  Spinner,
} from '@/components/ui';
import { useSession } from '@/features/auth/session-context';
import { createCatalogApi } from '@/features/catalog/api';
import { useCatalogCourses, useEnrolledCourseIds } from '@/features/catalog/hooks';
import { useBreakpoint } from '@/hooks/use-breakpoint';
import { useTheme } from '@/hooks/use-theme';
import { useTranslation } from '@/i18n';
import { describeError, isUnauthorizedError } from '@/features/learning/api/client';
import { requireGraphQLClient } from '@/features/lms/runtime';
import { spacing } from '@/theme';
import { isTablet } from '@/theme/responsive';

/** Mobile port of the web CourseCatalogPage + CourseCatalogGrid. */
const CatalogScreen = () => {
  const { state: sessionState, expireSession } = useSession();
  const token = sessionState.status === 'ready' ? sessionState.session.token : null;
  const catalog = useCatalogCourses(token);
  const enrollments = useEnrolledCourseIds();
  const theme = useTheme();
  const breakpoint = useBreakpoint();
  const tablet = isTablet(breakpoint);
  const { t } = useTranslation('courseCatalog');
  const { t: tMobile } = useTranslation('mobileAccount');
  const { t: tApp } = useTranslation('app');
  const { t: tCommon } = useTranslation('common');
  const [enrollingId, setEnrollingId] = useState<string | null>(null);
  const enrollingRef = useRef<string | null>(null);
  const [enrollError, setEnrollError] = useState<string | null>(null);
  const [locallyEnrolled, setLocallyEnrolled] = useState<ReadonlySet<string>>(
    () => new Set<string>(),
  );

  const enrolledIds = new Set<string>(locallyEnrolled);
  if (enrollments.state.status === 'ready') {
    for (const courseId of enrollments.state.data) enrolledIds.add(courseId);
  }

  const enroll = async (courseId: string): Promise<void> => {
    if (enrollingRef.current !== null) return;
    if (sessionState.status !== 'ready') {
      router.push('/sign-in');
      return;
    }

    enrollingRef.current = courseId;
    setEnrollingId(courseId);
    setEnrollError(null);
    try {
      await createCatalogApi(requireGraphQLClient()).enrollSelf(
        sessionState.session.token,
        courseId,
      );
      setLocallyEnrolled((previous) => new Set(previous).add(courseId));
      enrollments.reload();
    } catch (error) {
      if (isUnauthorizedError(error)) {
        await expireSession();
        return;
      }
      setEnrollError(describeError(error));
    } finally {
      enrollingRef.current = null;
      setEnrollingId(null);
    }
  };

  return (
    <Screen>
      <PageHeader title={t('title')} description={t('intro')} icon="library" />

      {sessionState.status === 'loading' ? <Spinner label={tApp('session.restoring')} /> : null}

      {sessionState.status === 'error' ? (
        <ErrorState title={tApp('session.restoreErrorTitle')} message={sessionState.message} />
      ) : null}

      {sessionState.status === 'signed-out' ? (
        <Card style={styles.noticeCard}>
          <View style={styles.noticeRow}>
            <View style={[styles.noticeIcon, { backgroundColor: theme.muted }]}>
              <Icon name="lock" size={20} tintColor={theme.mutedForeground} />
            </View>
            <View style={styles.noticeCopy}>
              <ThemedText type="labelStrong">{tMobile('catalog.signInTitle')}</ThemedText>
              <ThemedText type="caption" themeColor="mutedForeground">
                {tMobile('catalog.signInBody')}
              </ThemedText>
            </View>
          </View>
          <Button
            label={tCommon('auth.signIn')}
            variant="outline"
            fullWidth
            onPress={() => router.push('/sign-in')}
          />
        </Card>
      ) : null}

      {catalog.state.status === 'loading' ? <Spinner label={tCommon('common.loading')} /> : null}

      {catalog.state.status === 'error' ? (
        <ErrorState
          title={t('failed', { message: catalog.state.message })}
          onRetry={catalog.reload}
        />
      ) : null}

      {catalog.state.status === 'empty' ? (
        <EmptyState
          icon={<Icon name="book" size={40} tintColor={theme.mutedForeground} />}
          title={t('empty')}
          description={t('emptyBody')}
        />
      ) : null}

      {catalog.state.status === 'ready' ? (
        <>
          {enrollError === null ? null : (
            <View
              style={[
                styles.errorBanner,
                { backgroundColor: theme.accentRedSoft, borderColor: theme.destructive },
              ]}>
              <Icon name="error" size={18} tintColor={theme.destructive} />
              <ThemedText type="label" style={[styles.flex, { color: theme.destructive }]}>
                {enrollError}
              </ThemedText>
            </View>
          )}

          <View style={styles.grid}>
            {catalog.state.data.map((course) => {
              const enrolled = enrolledIds.has(course.id);
              const enrolling = enrollingId === course.id;
              return (
                <Card key={course.id} style={[styles.card, tablet && styles.cardTablet]}>
                  <View
                    style={[
                      styles.cover,
                      { backgroundColor: theme.muted, borderColor: theme.border },
                    ]}>
                    {course.coverImageUrl === null ? (
                      <Icon name="book" size={36} tintColor={theme.mutedForeground} />
                    ) : (
                      <Image
                        source={{ uri: course.coverImageUrl }}
                        style={styles.coverImage}
                        contentFit="cover"
                        accessibilityLabel={course.name}
                      />
                    )}
                  </View>
                  <View style={styles.body}>
                    <View style={styles.badges}>
                      {course.courseType === null ? null : (
                        <Badge variant="secondary">{course.courseType}</Badge>
                      )}
                      {enrolled ? (
                        <Badge variant="success">{tMobile('catalog.enrolled')}</Badge>
                      ) : null}
                    </View>
                    <ThemedText type="labelStrong" numberOfLines={2}>
                      {course.name}
                    </ThemedText>
                    <ThemedText type="caption" themeColor="mutedForeground" numberOfLines={3}>
                      {course.description ?? t('noDescription')}
                    </ThemedText>
                    <View style={styles.actions}>
                      <Button
                        label={t('view')}
                        variant="outline"
                        size="sm"
                        onPress={() => {
                          router.push({
                            pathname: '/course/[courseId]',
                            params: { courseId: course.id },
                          });
                        }}
                        style={styles.flex}
                      />
                      {enrolled ? (
                        <Button
                          label={tMobile('catalog.enrolled')}
                          variant="secondary"
                          size="sm"
                          disabled
                          style={styles.flex}
                        />
                      ) : (
                        <Button
                          label={t('enroll')}
                          size="sm"
                          loading={enrolling}
                          disabled={enrollingId !== null}
                          onPress={() => {
                            void enroll(course.id);
                          }}
                          style={styles.flex}
                        />
                      )}
                    </View>
                  </View>
                </Card>
              );
            })}
          </View>
        </>
      ) : null}
    </Screen>
  );
};

const styles = StyleSheet.create({
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.lg,
  },
  card: {
    flexBasis: '100%',
    minWidth: 0,
    padding: 0,
    overflow: 'hidden',
  },
  cardTablet: {
    flexBasis: '47%',
    flexGrow: 1,
  },
  cover: {
    width: '100%',
    aspectRatio: 16 / 9,
    alignItems: 'center',
    justifyContent: 'center',
    borderBottomWidth: 1,
  },
  coverImage: {
    width: '100%',
    height: '100%',
  },
  body: {
    gap: spacing.sm,
    padding: spacing.lg,
    flex: 1,
  },
  badges: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  actions: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: 'auto',
    paddingTop: spacing.xs,
  },
  flex: {
    flex: 1,
  },
  noticeCard: {
    gap: spacing.md,
    padding: spacing.lg,
  },
  noticeRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
  },
  noticeIcon: {
    width: 40,
    height: 40,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  noticeCopy: {
    flex: 1,
    gap: spacing.xxs,
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: 8,
    borderWidth: 1,
  },
});

export default CatalogScreen;
