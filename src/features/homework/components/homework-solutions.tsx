import { Image } from 'expo-image';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Badge, Button, Card, EmptyState, Icon } from '@/components/ui';
import { RemoteStateView } from '@/features/learning/components/remote-state-view';
import { useRemote } from '@/features/learning/hooks';
import { useTheme } from '@/hooks/use-theme';
import { useTranslation } from '@/i18n';
import { radii, spacing } from '@/theme';

import { openExternalUrl } from '@/utils/open-external';

import { fetchAttemptSolutions } from '../api';
import type { HomeworkHistoryItem, SolutionItem } from '../types';

const openUrl = (url: string): void => openExternalUrl(url);

const SolutionCard = ({ item }: { item: SolutionItem }) => {
  const theme = useTheme();
  const { t } = useTranslation('solutions');
  const { t: tMobile } = useTranslation('mobileLearn');
  const answerLine = item.isCorrect
    ? t('answer', { right: item.correctAnswer })
    : item.studentAnswer.trim().length === 0
      ? t('unanswered', { right: item.correctAnswer })
      : t('mine', { mine: item.studentAnswer, right: item.correctAnswer });
  const videoUrl = item.solutionVideoUrl?.trim();
  const fileUrl = item.solutionFileUrl?.trim();
  const hasVideo = typeof videoUrl === 'string' && videoUrl.length > 0;
  const hasFile = typeof fileUrl === 'string' && fileUrl.length > 0;

  return (
    <Card style={styles.solutionCard}>
      <View style={styles.solutionHeader}>
        <ThemedText type="labelStrong">{t('question', { n: item.questionNumber })}</ThemedText>
        <Badge variant={item.isCorrect ? 'success' : 'destructive'}>
          {tMobile(item.isCorrect ? 'homework.correct' : 'homework.wrong')}
        </Badge>
      </View>

      {item.questionContent.length > 0 ? (
        <ThemedText type="body">{item.questionContent}</ThemedText>
      ) : null}
      {item.imageUrl ? (
        <Image
          source={{ uri: item.imageUrl }}
          style={styles.image}
          contentFit="contain"
          accessibilityLabel={tMobile('homework.questionImage')}
        />
      ) : null}

      <ThemedText
        type="labelStrong"
        style={{ color: item.isCorrect ? theme.doneForeground : theme.foreground }}>
        {answerLine}
      </ThemedText>

      {item.explanation ? (
        <View style={[styles.explanation, { backgroundColor: theme.muted, borderColor: theme.border }]}>
          <ThemedText type="caption" themeColor="mutedForeground">
            {item.explanation}
          </ThemedText>
        </View>
      ) : null}

      <View style={styles.links}>
        {hasVideo ? (
          <Button
            label={tMobile('homework.openVideo')}
            size="sm"
            onPress={() => openUrl(String(videoUrl))}
          />
        ) : null}
        {hasFile ? (
          <Button
            label={tMobile('homework.openFile')}
            size="sm"
            variant="outline"
            onPress={() => openUrl(String(fileUrl))}
          />
        ) : null}
        {!hasVideo && !hasFile ? (
          <ThemedText type="caption" themeColor="mutedForeground">
            {t('noClip')}
          </ThemedText>
        ) : null}
      </View>
    </Card>
  );
};

const SolutionsList = ({ attemptId }: { attemptId: string }) => {
  const theme = useTheme();
  const { t } = useTranslation('solutions');
  const { t: tMobile } = useTranslation('mobileLearn');
  const load = useCallback(
    (token: string) => fetchAttemptSolutions(token, attemptId),
    [attemptId],
  );
  const remote = useRemote(load);

  return (
    <RemoteStateView
      state={remote.state}
      onRetry={remote.reload}
      emptyMessage={tMobile('homework.noSolutions')}>
      {(data) =>
        data.solutions.length === 0 ? (
          <EmptyState
            icon={<Icon name="document" size={40} tintColor={theme.mutedForeground} />}
            title={tMobile('homework.noSolutions')}
          />
        ) : (
          <View style={styles.list}>
            {data.solutions.map((item, index) => (
              <SolutionCard key={`${item.questionId}-${item.questionNumber}-${index}`} item={item} />
            ))}
          </View>
        )
      }
    </RemoteStateView>
  );
};

export const HomeworkSolutionsSection = ({
  history,
  initialAttemptId,
}: {
  history: HomeworkHistoryItem[];
  initialAttemptId?: string;
}) => {
  const theme = useTheme();
  const { t } = useTranslation('mobileLearn');
  const [selected, setSelected] = useState<string | null>(initialAttemptId ?? null);
  const activeAttemptId = selected ?? history[0]?.attemptId ?? null;

  if (activeAttemptId === null) {
    return (
      <EmptyState
        icon={<Icon name="document" size={40} tintColor={theme.mutedForeground} />}
        title={t('homework.noSolutions')}
      />
    );
  }

  return (
    <View style={styles.section}>
      {history.length > 1 ? (
        <View style={styles.chips}>
          {history.map((item) => {
            const active = item.attemptId === activeAttemptId;
            return (
              <Pressable
                key={item.attemptId}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                onPress={() => setSelected(item.attemptId)}
                style={[
                  styles.chip,
                  {
                    backgroundColor: active ? theme.primary : theme.card,
                    borderColor: active ? theme.primary : theme.border,
                  },
                ]}>
                <ThemedText
                  type="caption"
                  style={{ color: active ? theme.primaryForeground : theme.foreground }}>
                  {`${t('homework.attempt')} ${item.attemptNumber}`}
                </ThemedText>
              </Pressable>
            );
          })}
        </View>
      ) : null}
      <SolutionsList key={activeAttemptId} attemptId={activeAttemptId} />
    </View>
  );
};

const styles = StyleSheet.create({
  section: {
    gap: spacing.md,
  },
  list: {
    gap: spacing.sm,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  chip: {
    borderWidth: 1,
    borderRadius: radii.full,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
  },
  solutionCard: {
    padding: spacing.md,
    gap: spacing.sm,
  },
  solutionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  image: {
    width: '100%',
    height: 180,
    borderRadius: radii.md,
  },
  explanation: {
    borderWidth: 1,
    borderRadius: radii.md,
    padding: spacing.sm,
  },
  links: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing.sm,
  },
});
