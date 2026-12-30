import type { StudentEnrollment } from './api';

export type ProfileStats = {
  totalCourses: number;
  inProgress: number;
  completed: number;
  overallProgress: number;
};

export const profileStats = (
  enrollments: readonly StudentEnrollment[],
): ProfileStats => {
  const total = enrollments.length;
  const overallProgress =
    total === 0
      ? 0
      : enrollments.reduce(
          (sum, enrollment) => sum + (enrollment.completionPercentage ?? 0),
          0,
        ) / total;

  return {
    totalCourses: total,
    inProgress: enrollments.filter((enrollment) => enrollment.status === 'IN_PROGRESS')
      .length,
    completed: enrollments.filter((enrollment) => enrollment.status === 'COMPLETED')
      .length,
    overallProgress,
  };
};

const chapterNumber = (name: string): number => {
  const match = name.match(/\d+/);
  return match === null ? Number.MAX_SAFE_INTEGER : Number.parseInt(match[0], 10);
};

/** Active courses, ordered by chapter number like the rest of the product. */
export const activeEnrollments = (
  enrollments: readonly StudentEnrollment[],
): StudentEnrollment[] =>
  enrollments
    .filter(
      (enrollment) =>
        enrollment.status === 'IN_PROGRESS' ||
        (enrollment.status === 'NOT_STARTED' && enrollment.completionPercentage > 0),
    )
    .slice()
    .sort((a, b) => chapterNumber(a.courseName) - chapterNumber(b.courseName));

export const initialsOf = (name: string): string => {
  const parts = name.trim().split(/\s+/).filter((part) => part.length > 0);
  if (parts.length === 0) return '?';
  return parts
    .map((part) => part[0] ?? '')
    .join('')
    .slice(0, 2)
    .toUpperCase();
};
