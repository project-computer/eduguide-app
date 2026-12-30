/**
 * Pure state transitions for the True/False quiz.
 * Ported from the web client's `hooks/useQuizState.ts`.
 */

import type { AttemptInput, QuizQuestion } from './types';

export interface QuizState {
  currentQuestionIndex: number;
  selectedAnswer: string | null;
  isChecking: boolean;
  isCorrect: boolean | null;
  showExplanation: boolean;
  score: number;
  streak: number;
  masteredQuestions: ReadonlySet<number>;
  answeredQuestions: ReadonlySet<number>;
  totalAttempts: number;
  showMilestone: boolean;
  milestoneMessage: string;
}

export const createInitialState = (): QuizState => ({
  currentQuestionIndex: 0,
  selectedAnswer: null,
  isChecking: false,
  isCorrect: null,
  showExplanation: false,
  score: 0,
  streak: 0,
  masteredQuestions: new Set<number>(),
  answeredQuestions: new Set<number>(),
  totalAttempts: 0,
  showMilestone: false,
  milestoneMessage: '',
});

export const initialState: QuizState = createInitialState();

export const correctAnswerOf = (question: Pick<QuizQuestion, 'correctAnswer'>): string => {
  const value = question.correctAnswer;
  if (Array.isArray(value)) return value[0] ?? '';
  return typeof value === 'string' ? value : '';
};

export const isRightAnswer = (answer: string, correctAnswer: string): boolean =>
  answer.trim().toLowerCase() === correctAnswer.trim().toLowerCase();

export function afterAnswer(state: QuizState, answer: string, correctAnswer: string): QuizState {
  const correct = isRightAnswer(answer, correctAnswer);
  const mastered = new Set(state.masteredQuestions);
  if (correct) mastered.add(state.currentQuestionIndex);
  return {
    ...state,
    isChecking: true,
    isCorrect: correct,
    showExplanation: true,
    score: correct ? state.score + 1 : state.score,
    streak: correct ? state.streak + 1 : 0,
    answeredQuestions: new Set([...state.answeredQuestions, state.currentQuestionIndex]),
    masteredQuestions: mastered,
    totalAttempts: state.totalAttempts + 1,
  };
}

export function atNextQuestion(state: QuizState, total: number): QuizState {
  if (total <= 0) return state;
  const following = Array.from(
    { length: total },
    (_, offset) => (state.currentQuestionIndex + 1 + offset) % total,
  );
  return {
    ...state,
    currentQuestionIndex:
      following.find((index) => !state.masteredQuestions.has(index)) ?? state.currentQuestionIndex,
    selectedAnswer: null,
    isChecking: false,
    isCorrect: null,
    showExplanation: false,
    showMilestone: false,
    milestoneMessage: '',
  };
}

export function stateAfter(questions: QuizQuestion[], answers: AttemptInput[]): QuizState {
  return answers.reduce((state, { questionId, studentAnswer }) => {
    const index = questions.findIndex((question) => question.id === questionId);
    if (index < 0) return state;
    const answered = afterAnswer(
      { ...state, currentQuestionIndex: index },
      studentAnswer,
      correctAnswerOf(questions[index]),
    );
    return atNextQuestion(answered, questions.length);
  }, createInitialState());
}

/** Next question that is not mastered yet, scanning forward and wrapping. */
export function nextIndex(current: number, mastered: ReadonlySet<number>, total: number): number {
  if (total <= 0) return current;
  for (let step = 1; step <= total; step += 1) {
    const index = (current + step) % total;
    if (!mastered.has(index)) return index;
  }
  return current;
}
