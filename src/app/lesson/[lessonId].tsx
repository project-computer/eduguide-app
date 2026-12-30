import { Image } from 'expo-image';
import { useLocalSearchParams } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import {
  Button,
  Card,
  EmptyState,
  Icon,
  PageHeader,
  Screen,
} from '@/components/ui';
import { findContent } from '@/features/courses/content-locator';
import { useCourseStructure } from '@/features/courses/hooks';
import type { LessonContent } from '@/features/courses/models';
import { RemoteStateView } from '@/features/learning/components/remote-state-view';
import { useTheme } from '@/hooks/use-theme';
import { useTranslation } from '@/i18n';
import { radii, spacing } from '@/theme';

import { openExternalUrl } from '@/utils/open-external';

const openUrl = (url: string): void => openExternalUrl(url);

const MediaCard = ({
  item,
  icon,
  label,
}: {
  item: LessonContent;
  icon: 'video' | 'download';
  label: string;
}) => {
  const theme = useTheme();
  const { t } = useTranslation('app');
  const url = item.url;

  return (
    <Card style={styles.mediaCard}>
      <View style={styles.mediaRow}>
        <View style={[styles.iconChip, { backgroundColor: theme.muted }]}>
          <Icon name={icon} size={20} tintColor={theme.foreground} />
        </View>
        <ThemedText type="labelStrong" style={styles.flex}>
          {item.content.length > 0 ? item.content : label}
        </ThemedText>
      </View>
      {url === null ? (
        <ThemedText type="caption" themeColor="mutedForeground">
          {t('lesson.noLink')}
        </ThemedText>
      ) : (
        <Button
          label={label}
          variant="outline"
          size="sm"
          accessibilityLabel={`${label}: ${item.content}`}
          onPress={() => openUrl(url)}
          style={styles.selfStart}
        />
      )}
    </Card>
  );
};

const LessonItem = ({ item }: { item: LessonContent }) => {
  const theme = useTheme();
  const { t } = useTranslation('app');

  switch (item.contentType) {
    case 'TEXT':
      return (
        <Card style={styles.textCard}>
          <ThemedText type="body">{item.content}</ThemedText>
        </Card>
      );
    case 'IMAGE':
      if (item.url === null) return null;
      return (
        <Image
          source={{ uri: item.url }}
          style={styles.image}
          contentFit="contain"
          accessibilityLabel={item.content.length > 0 ? item.content : t('lesson.imageLabel')}
        />
      );
    case 'VIDEO':
      return (
        <MediaCard
          item={item}
          icon="video"
          label={
            item.content.length > 0
              ? t('lesson.openVideo')
              : t('lesson.openVideoLesson')
          }
        />
      );
    case 'FILE':
      return (
        <MediaCard
          item={item}
          icon="download"
          label={
            item.content.length > 0
              ? t('lesson.download', { name: item.content })
              : t('lesson.downloadFile')
          }
        />
      );
    default:
      return (
        <ThemedText type="label" style={{ color: theme.mutedForeground }}>
          {t('lesson.unsupported')}
        </ThemedText>
      );
  }
};

const LessonView = ({ courseId, lessonId }: { courseId: string; lessonId: string }) => {
  const structure = useCourseStructure(courseId);
  const { t } = useTranslation('app');

  return (
    <Screen>
      <RemoteStateView
        state={structure.state}
        onRetry={structure.reload}
        emptyMessage={t('courses.noContent')}>
        {(data) => {
          const located = findContent(data, lessonId);
          if (located === undefined) {
            return (
              <EmptyState
                title={t('lesson.notFoundTitle')}
                description={t('lesson.notFoundBody')}
              />
            );
          }

          const { module, content } = located;
          return (
            <View style={styles.stack}>
              <PageHeader
                title={content.title}
                description={module.title}
                icon="document"
              />
              {content.lessonContents.length === 0 ? (
                <EmptyState
                  title={t('lesson.noContentTitle')}
                  description={t('lesson.noContentBody')}
                />
              ) : (
                <View style={styles.stack}>
                  {content.lessonContents.map((item) => (
                    <LessonItem key={item.id} item={item} />
                  ))}
                </View>
              )}
            </View>
          );
        }}
      </RemoteStateView>
    </Screen>
  );
};

const LessonScreen = () => {
  const { lessonId, courseId } = useLocalSearchParams<{
    lessonId: string;
    courseId?: string;
  }>();
  const { t } = useTranslation('app');

  if (courseId === undefined || courseId.length === 0) {
    return (
      <Screen>
        <PageHeader title={t('lesson.title')} icon="document" />
        <EmptyState
          title={t('lesson.openFromCourseTitle')}
          description={t('lesson.openFromCourseBody')}
        />
      </Screen>
    );
  }

  return <LessonView courseId={courseId} lessonId={lessonId} />;
};

const styles = StyleSheet.create({
  stack: {
    gap: spacing.lg,
  },
  textCard: {
    padding: spacing.xxl,
  },
  image: {
    width: '100%',
    aspectRatio: 16 / 9,
    borderRadius: radii.lg,
  },
  mediaCard: {
    gap: spacing.md,
    padding: spacing.lg,
  },
  mediaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  iconChip: {
    width: 40,
    height: 40,
    borderRadius: radii.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  flex: {
    flex: 1,
  },
  selfStart: {
    alignSelf: 'flex-start',
  },
});

export default LessonScreen;
