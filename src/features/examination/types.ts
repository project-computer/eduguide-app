/**
 * Domain types for the examination flow.
 *
 * The LMS wire format is mapped onto these shapes in `api.ts`. Examinations are
 * stricter than the notebook: the server owns the timer, the answer revisions
 * and the final result, so nothing here is optimistically "completed" on the
 * device.
 */

export type OfflineAnsweringPolicy = 'allowed' | 'forbidden';

export type ExaminationAvailability = 'available' | 'upcoming' | 'closed';

export type ExaminationSummary = {
  id: string;
  title: string;
  description: string | null;
  questionCount: number;
  durationMinutes: number | null;
  availability: ExaminationAvailability;
};

export type ExaminationChoice = {
  id: string;
  label: string;
};

export type ExaminationQuestionType = 'single_choice' | 'multiple_choice' | 'short_answer';

export type ExaminationQuestion = {
  id: string;
  position: number;
  prompt: string;
  type: ExaminationQuestionType;
  choices: ExaminationChoice[];
};

export type ExaminationConfiguration = {
  /**
   * Offline answering is opt-in per examination. Missing LMS configuration is
   * mapped to `forbidden`, never to `allowed`.
   */
  offlineAnswering: OfflineAnsweringPolicy;
};

export type ExaminationDetail = ExaminationSummary & {
  instructions: string | null;
  questions: ExaminationQuestion[];
  configuration: ExaminationConfiguration;
};

export type AnswerValue =
  | { kind: 'choice'; choiceIds: string[] }
  | { kind: 'text'; text: string };

/** An answer the server has acknowledged, with its authoritative revision. */
export type AcknowledgedAnswer = {
  questionId: string;
  answer: AnswerValue | null;
  revision: number;
  savedAt: string;
};

export type AttemptStart = {
  attemptId: string;
  examinationId: string;
  startedAt: string;
  expiresAt: string;
  /** Server timestamp captured when the response arrived. */
  serverTime: string;
  revision: number;
  answers: AcknowledgedAnswer[];
};

export type AnswerAck = {
  operationId: string;
  questionId: string;
  answer: AnswerValue | null;
  revision: number;
  savedAt: string;
  serverTime: string;
};

export type AttemptResultStatus = 'submitted' | 'pending_grading' | 'expired' | 'invalid';

/** Local save state shown next to every answer. */
export type AnswerSaveState = 'pending' | 'saved' | 'failed';

export type AttemptResult = {
  attemptId: string;
  examinationId: string;
  submissionId: string;
  status: AttemptResultStatus;
  score: number | null;
  maxScore: number | null;
  passed: boolean | null;
  message: string | null;
  submittedAt: string | null;
  serverTime: string;
};

export type SaveAnswerInput = {
  attemptId: string;
  questionId: string;
  answer: AnswerValue;
  /** Next revision for this question, derived from the last acknowledged one. */
  revision: number;
  /** Client-generated idempotency key; a retry reuses the same id. */
  operationId: string;
};

export type SubmitAttemptInput = {
  attemptId: string;
  /** Client-generated idempotency key; a repeated submit reuses the same id. */
  submissionId: string;
};
