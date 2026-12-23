import { useLocalSearchParams } from 'expo-router';
import { Linking, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import {
  Badge,
  Button,
  Card,
  Icon,
  PageHeader,
  Screen,
  type IconName,
} from '@/components/ui';
import type { LessonMaterialKind } from '@/features/learning/api/types';
import { RemoteStateView } from '@/features/learning/components/remote-state-view';
import { useLesson, useMaterials } from '@/features/learning/hooks';
import { useTheme } from '@/hooks/use-theme';
import { radii, spacing } from '@/theme';

const MATERIAL_KIND_LABEL: Record<LessonMaterialKind, string> = {
  document: 'Document',
  video: 'Video',
  link: 'Link',
  text: 'Text',
};

const MATERIAL_KIND_ICON: Record<LessonMaterialKind, IconName> = {
  document: 'document',
  video: 'video',
  link: 'link',
  text: 'document',
};

const LessonScreen = () => {
  const { lessonId } = useLocalSearchParams<{ lessonId: string }>();
  const lesson = useLesson(lessonId);
  const materials = useMaterials(lessonId);
  const theme = useTheme();

  return (
    <Screen>
      <RemoteStateView
        state={lesson.state}
        onRetry={lesson.reload}
        emptyMessage="This lesson has no content yet.">
        {(data) => (
          <View style={styles.stack}>
            <PageHeader title={data.title} icon="document" />

            {data.body === null ? null : (
              <Card style={styles.bodyCard}>
                <ThemedText type="body">{data.body}</ThemedText>
              </Card>
            )}

            <View style={styles.section}>
              <ThemedText type="subheading">Materials</ThemedText>
              <RemoteStateView
                state={materials.state}
                onRetry={materials.reload}
                emptyMessage="No materials for this lesson.">
                {(items) => (
                  <View style={styles.materialList}>
                    {items.map((material) => {
                      const url = material.url;
                      return (
                        <Card key={material.id} style={styles.materialCard}>
                          <View style={styles.materialHeader}>
                            <View style={[styles.iconChip, { backgroundColor: theme.muted }]}>
                              <Icon
                                name={MATERIAL_KIND_ICON[material.kind]}
                                size={20}
                                tintColor={theme.foreground}
                              />
                            </View>
                            <View style={styles.copy}>
                              <ThemedText type="labelStrong">{material.title}</ThemedText>
                              <Badge variant="outline">
                                {MATERIAL_KIND_LABEL[material.kind]}
                              </Badge>
                            </View>
                          </View>
                          {material.text === null ? null : (
                            <ThemedText type="label" themeColor="mutedForeground">
                              {material.text}
                            </ThemedText>
                          )}
                          {url === null ? null : (
                            <Button
                              label="Open material"
                              variant="outline"
                              size="sm"
                              accessibilityLabel={`Open ${material.title}`}
                              onPress={() => {
                                void Linking.openURL(url);
                              }}
                              style={styles.selfStart}
                            />
                          )}
                        </Card>
                      );
                    })}
                  </View>
                )}
              </RemoteStateView>
            </View>
          </View>
        )}
      </RemoteStateView>
    </Screen>
  );
};

const styles = StyleSheet.create({
  stack: {
    gap: spacing.xxl,
  },
  section: {
    gap: spacing.md,
  },
  bodyCard: {
    padding: spacing.xl,
  },
  materialList: {
    gap: spacing.md,
  },
  materialCard: {
    gap: spacing.md,
    padding: spacing.lg,
  },
  materialHeader: {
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
  copy: {
    flex: 1,
    gap: spacing.xxs,
  },
  selfStart: {
    alignSelf: 'flex-start',
  },
});

export default LessonScreen;
