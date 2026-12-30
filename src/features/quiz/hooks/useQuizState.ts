/**
 * Local state for the True/False quiz. Ported from the web client's
 * `hooks/useQuizState.ts`; pure transitions live in `../state`.
 */

import { useCallback, useMemo, useState } from 'react';

import {
  afterAnswer,
  atNextQuestion,
  createInitialState,
  type QuizState,
} from '../state';

export interface QuizActions {
  selectAnswer: (answer: string) => void;
  checkAnswer: (correctAnswer: string) => void;
  moveToNextQuestion: (totalQuestions: number) => void;
  retryQuestion: () => void;
  resetQuiz: () => void;
  resume: (state: QuizState) => void;
}

export const useQuizState = (totalQuestions: number) => {
  const [state, setState] = useState<QuizState>(createInitialState);

  const selectAnswer = useCallback((answer: string) => {
    setState((prev) => {
      if (prev.isChecking) return prev;
      return { ...prev, selectedAnswer: answer };
    });
  }, []);

  const checkAnswer = useCallback((correctAnswer: string) => {
    setState((prev) =>
      prev.selectedAnswer ? afterAnswer(prev, prev.selectedAnswer, correctAnswer) : prev,
    );
  }, []);

  const moveToNextQuestion = useCallback((total: number) => {
    setState((prev) => atNextQuestion(prev, total));
  }, []);

  const retryQuestion = useCallback(() => {
    setState((prev) => ({
      ...prev,
      selectedAnswer: null,
      isChecking: false,
      isCorrect: null,
      showExplanation: false,
    }));
  }, []);

  const resetQuiz = useCallback(() => {
    setState(createInitialState());
  }, []);

  const resume = useCallback((next: QuizState) => {
    setState(next);
  }, []);

  const actions = useMemo<QuizActions>(
    () => ({
      selectAnswer,
      checkAnswer,
      moveToNextQuestion,
      retryQuestion,
      resetQuiz,
      resume,
    }),
    [selectAnswer, checkAnswer, moveToNextQuestion, retryQuestion, resetQuiz, resume],
  );

  const stats = useMemo(
    () => ({
      score: state.score,
      totalQuestions,
      totalAttempts: state.totalAttempts,
      streak: state.streak,
      maxStreak: state.streak,
      xp: state.score * 10,
    }),
    [state.score, state.totalAttempts, state.streak, totalQuestions],
  );

  const isAllMastered = useMemo(
    () => totalQuestions > 0 && state.masteredQuestions.size === totalQuestions,
    [state.masteredQuestions.size, totalQuestions],
  );

  const progressPercentage = useMemo(
    () => (totalQuestions > 0 ? (state.masteredQuestions.size / totalQuestions) * 100 : 0),
    [state.masteredQuestions.size, totalQuestions],
  );

  const remainingQuestions = useMemo(
    () => totalQuestions - state.masteredQuestions.size,
    [totalQuestions, state.masteredQuestions.size],
  );

  return {
    state,
    actions,
    stats,
    isAllMastered,
    progressPercentage,
    remainingQuestions,
  };
};
