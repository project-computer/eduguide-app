import { useLocalSearchParams } from 'expo-router';
import { Linking, Pressable, ScrollView, StyleSheet } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import type { LessonMaterialKind } from '@/features/learning/api/types';
import { RemoteStateView } from '@/features/learning/components/remote-state-view';
import { useLesson, useMaterials } from '@/features/learning/hooks';

const MATERIAL_KIND_LABEL: Record<LessonMaterialKind, string> = {
  document: 'Document',
  video: 'Video',
  link: 'Link',
  text: 'Text',
};

const LessonScreen = () => {
  const { lessonId } = useLocalSearchParams<{ lessonId: string }>();
  const lesson = useLesson(lessonId);
  const materials = useMaterials(lessonId);

  return (
    <ThemedView style={styles.container}>
      <ScrollView contentContainerStyle={styles.content}>
        <RemoteStateView
          state={lesson.state}
          onRetry={lesson.reload}
          emptyMessage="This lesson has no content yet.">
          {(data) => (
            <ThemedView style={styles.stack}>
              <ThemedText type="subtitle">{data.title}</ThemedText>
              {data.body === null ? null : <ThemedText>{data.body}</ThemedText>}

              <ThemedText type="smallBold">Materials</ThemedText>
              <RemoteStateView
                state={materials.state}
                onRetry={materials.reload}
                emptyMessage="No materials for this lesson.">
                {(items) => (
                  <ThemedView style={styles.stack}>
                    {items.map((material) => {
                      const url = material.url;
                      return (
                        <ThemedView
                          key={material.id}
                          type="backgroundElement"
                          style={styles.materialCard}>
                          <ThemedText type="smallBold">{material.title}</ThemedText>
                          <ThemedText type="small" themeColor="textSecondary">
                            {MATERIAL_KIND_LABEL[material.kind]}
                          </ThemedText>
                          {material.text === null ? null : (
                            <ThemedText type="small">{material.text}</ThemedText>
                          )}
                          {url === null ? null : (
                            <Pressable
                              onPress={() => {
                                void Linking.openURL(url);
                              }}>
                              <ThemedText type="linkPrimary">{url}</ThemedText>
                            </Pressable>
                          )}
                        </ThemedView>
                      );
                    })}
                  </ThemedView>
                )}
              </RemoteStateView>
            </ThemedView>
          )}
        </RemoteStateView>
      </ScrollView>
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
    maxWidth: 720,
    width: '100%',
    alignSelf: 'center',
  },
  stack: {
    gap: Spacing.three,
  },
  materialCard: {
    gap: Spacing.one,
    padding: Spacing.three,
    borderRadius: Spacing.three,
  },
});

export default LessonScreen;
