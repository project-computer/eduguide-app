/** Pure formatters/derivations for the learning progress dashboard. */

import type { ExamAttemptItem, TopicBreakdownItem } from './types';

/** Rounds and clamps a percentage into 0-100; non-finite values become 0. */
export const clampPercent = (value: number): number => {
  if (!Number.isFinite(value)) return 0;
  return Math.min(100, Math.max(0, Math.round(value)));
};

/** Formats study seconds as Thai hours/minutes ("2 ชั่วโมง 15 นาที"). */
export const formatStudyTime = (seconds: number): string => {
  const safe = Number.isFinite(seconds) && seconds > 0 ? Math.floor(seconds) : 0;
  const totalMinutes = Math.floor(safe / 60);
  if (totalMinutes < 1) return 'น้อยกว่า 1 นาที';
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours === 0) return `${minutes} นาที`;
  if (minutes === 0) return `${hours} ชั่วโมง`;
  return `${hours} ชั่วโมง ${minutes} นาที`;
};

/** Formats an ISO timestamp as a Thai Buddhist-era date; null/invalid pass through. */
export const formatThaiDate = (iso: string | null): string | null => {
  if (iso === null) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString('th-TH', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
};

/** Accuracy percentage for a topic, or null when nothing was attempted. */
export const topicAccuracy = (item: TopicBreakdownItem): number | null => {
  if (item.total <= 0) return null;
  return clampPercent((item.correct / item.total) * 100);
};

export type TopicStrength = 'strong' | 'weak' | 'neutral' | 'none';

/** Buckets a topic into strength tiers used for the strength/needs-practice badges. */
export const topicStrength = (item: TopicBreakdownItem): TopicStrength => {
  const accuracy = topicAccuracy(item);
  if (accuracy === null) return 'none';
  if (accuracy >= 80) return 'strong';
  if (accuracy < 50) return 'weak';
  return 'neutral';
};

/** Most recent exam attempts first (by completion/start time), capped at `limit`. */
export const recentAttempts = (
  attempts: readonly ExamAttemptItem[],
  limit = 5,
): ExamAttemptItem[] => {
  const timeOf = (attempt: ExamAttemptItem): number => {
    const raw = attempt.completedAt ?? attempt.startedAt;
    if (raw === null) return 0;
    const parsed = Date.parse(raw);
    return Number.isNaN(parsed) ? 0 : parsed;
  };
  return attempts
    .slice()
    .sort((a, b) => timeOf(b) - timeOf(a) || b.attemptNumber - a.attemptNumber)
    .slice(0, limit);
};

/** Counts completed content items out of the total. */
export const contentCompletion = (
  items: readonly { completed: boolean }[],
): { done: number; total: number } => ({
  done: items.filter((item) => item.completed).length,
  total: items.length,
});
