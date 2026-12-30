import type { Assignment, Submission } from './api';

export type AssignmentStatusKind = 'graded' | 'submitted' | 'overdue' | 'open';

export type AssignmentStatus = {
  kind: AssignmentStatusKind;
};

export const submissionFor = (
  submissions: readonly Submission[],
  assignmentId: string,
): Submission | undefined =>
  submissions.find((submission) => submission.assignmentId === assignmentId);

/**
 * Derives the student-facing status for an assignment. A grade wins over a
 * plain submission; an unfinished assignment past its due date is overdue.
 * The UI translates the kind into the active language.
 */
export const assignmentStatus = (
  assignment: Assignment,
  submission: Submission | undefined,
  now: number = Date.now(),
): AssignmentStatus => {
  if (submission !== undefined) {
    return { kind: submission.grade !== null ? 'graded' : 'submitted' };
  }

  if (assignment.dueDate !== null) {
    const due = Date.parse(assignment.dueDate);
    if (!Number.isNaN(due) && due < now) {
      return { kind: 'overdue' };
    }
  }

  return { kind: 'open' };
};
