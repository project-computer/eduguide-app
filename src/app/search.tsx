import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Input,
  PageHeader,
  Screen,
} from '@/components/ui';
import { RemoteStateView } from '@/features/learning/components/remote-state-view';
import { SEARCH_MIN_QUERY_LENGTH, useSearch } from '@/features/search/hooks';
import { useTranslation } from '@/i18n';
import { spacing } from '@/theme';

const SearchScreen = () => {
  const [query, setQuery] = useState('');
  const [term, setTerm] = useState('');
  const results = useSearch(term);
  const tooShort = term.trim().length < SEARCH_MIN_QUERY_LENGTH;
  const { t } = useTranslation('app');
  const { t: tSearch } = useTranslation('search');

  const submit = (): void => {
    const next = query.trim();
    if (next.length < SEARCH_MIN_QUERY_LENGTH) return;
    setTerm(next);
  };

  return (
    <Screen>
      <PageHeader
        title={tSearch('page.title')}
        description={t('search.description')}
        icon="search"
      />

      <View style={styles.searchRow}>
        <Input
          value={query}
          onChangeText={setQuery}
          placeholder={tSearch('page.placeholder')}
          accessibilityLabel={t('search.searchLabel')}
          returnKeyType="search"
          autoCapitalize="none"
          onSubmitEditing={submit}
          style={styles.input}
        />
        <Button
          label={tSearch('page.submit')}
          disabled={query.trim().length < SEARCH_MIN_QUERY_LENGTH}
          onPress={submit}
        />
      </View>

      {tooShort ? (
        <EmptyState
          title={t('search.tooShortTitle')}
          description={t('search.tooShortBody', { n: SEARCH_MIN_QUERY_LENGTH })}
        />
      ) : (
        <RemoteStateView
          state={results.state}
          onRetry={results.reload}
          emptyMessage={tSearch('page.noResults', { term })}>
          {(data) => (
            <View style={styles.results}>
              {data.courses.length === 0 ? null : (
                <View style={styles.section}>
                  <ThemedText type="subheading">
                    {tSearch('sections.courses')} ({data.courses.length})
                  </ThemedText>
                  {data.courses.map((course) => (
                    <Pressable
                      key={course.id}
                      accessibilityRole="button"
                      accessibilityLabel={course.name}
                      onPress={() => {
                        router.push({
                          pathname: '/course/[courseId]',
                          params: { courseId: course.id },
                        });
                      }}
                      style={({ pressed }) => pressed && styles.pressed}>
                      <Card style={styles.card}>
                        <View style={styles.row}>
                          <View style={styles.copy}>
                            <ThemedText type="labelStrong">{course.name}</ThemedText>
                            {course.description === null ? null : (
                              <ThemedText
                                type="caption"
                                themeColor="mutedForeground"
                                numberOfLines={2}>
                                {course.description}
                              </ThemedText>
                            )}
                          </View>
                          <Badge variant="secondary">{t('search.kindCourse')}</Badge>
                        </View>
                      </Card>
                    </Pressable>
                  ))}
                </View>
              )}

              {data.lessons.length === 0 ? null : (
                <View style={styles.section}>
                  <ThemedText type="subheading">
                    {tSearch('sections.lessons')} ({data.lessons.length})
                  </ThemedText>
                  {data.lessons.map((lesson) => (
                    <Card key={lesson.id} style={styles.card}>
                      <View style={styles.row}>
                        <View style={styles.copy}>
                          <ThemedText type="labelStrong">{lesson.title}</ThemedText>
                          {lesson.moduleTitle === null ? null : (
                            <ThemedText type="caption" themeColor="mutedForeground">
                              {lesson.moduleTitle}
                            </ThemedText>
                          )}
                        </View>
                        <Badge variant="outline">{t('search.kindLesson')}</Badge>
                      </View>
                    </Card>
                  ))}
                </View>
              )}

              {data.questions.length === 0 ? null : (
                <View style={styles.section}>
                  <ThemedText type="subheading">
                    {tSearch('sections.questions')} ({data.questions.length})
                  </ThemedText>
                  {data.questions.map((question) => (
                    <Card key={question.id} style={styles.card}>
                      <View style={styles.row}>
                        <ThemedText type="label" style={styles.copy}>
                          {question.content}
                        </ThemedText>
                        <Badge variant="outline">{question.questionType}</Badge>
                      </View>
                    </Card>
                  ))}
                </View>
              )}

              {results.state.status === 'ready' ? (
                <ThemedText type="caption" themeColor="mutedForeground">
                  {t('search.showing', { term })}
                </ThemedText>
              ) : null}
            </View>
          )}
        </RemoteStateView>
      )}
    </Screen>
  );
};

const styles = StyleSheet.create({
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  input: {
    flex: 1,
  },
  results: {
    gap: spacing.xxl,
  },
  section: {
    gap: spacing.sm,
  },
  card: {
    padding: spacing.lg,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
  },
  copy: {
    flex: 1,
    gap: spacing.xxs,
  },
  pressed: {
    opacity: 0.7,
  },
});

export default SearchScreen;
