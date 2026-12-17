/**
 * Domain types for practice.
 *
 * Practice is a low-stakes rehearsal before exams: the LMS serves the sets and
 * questions and stays the owner of grading, while the app keeps the attempt
 * and its answers on the device so nothing is lost to a restart.
 */

export type PracticeSetSummary = {
  id: string;
  title: string;
  description: string | null;
  questionCount: number;
};

export type PracticeChoice = {
  id: string;
  text: string;
};

/** Supported question types. More can be added without touching persistence. */
export type PracticeQuestionKind = 'multiple_choice' | 'short_answer';

export type MultipleChoiceQuestion = {
  id: string;
  kind: 'multiple_choice';
  prompt: string;
  choices: PracticeChoice[];
};

export type ShortAnswerQuestion = {
  id: string;
  kind: 'short_answer';
  prompt: string;
  maxLength: number | null;
};

export type PracticeQuestion = MultipleChoiceQuestion | ShortAnswerQuestion;

export type PracticeSet = PracticeSetSummary & {
  questions: PracticeQuestion[];
};

export type PracticeAttemptStatus = 'in-progress' | 'completed';

export type PracticeAttempt = {
  id: string;
  practiceSetId: string;
  startedAt: string;
  status: PracticeAttemptStatus;
};

/** The answer as it is sent to the LMS and kept on the device. */
export type PracticeAnswerValue =
  | { kind: 'choice'; choiceId: string }
  | { kind: 'text'; text: string };

/** Server acknowledgement that one answer was stored. */
export type PracticeAnswerAck = {
  questionId: string;
  savedAt: string;
};

/** The LMS-owned result of a completed attempt. */
export type PracticeResult = {
  attemptId: string;
  score: number;
  maxScore: number;
  correctCount: number;
  questionCount: number;
  completedAt: string;
};
