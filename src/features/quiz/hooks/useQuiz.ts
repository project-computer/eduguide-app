/**
 * Orchestrates the True/False quiz: loads the quiz over REST, resumes the
 * stored round for the signed-in student, checks answers, advances through
 * questions and finishes the round on the server. Ported from the web client's
 * `hooks/useQuiz.ts` (always waiting for the student to tap "next" on mobile,
 * i.e. the web's `waitForStudent: true` behaviour).
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { useRemote, type RemoteState } from '@/features/learning/hooks';

import { fetchQuizById } from '../api';
import { useRound } from '../round/use-round';
import type { RoundOutcome } from '../round/send-round';
import { afterAnswer, correctAnswerOf, stateAfter, type QuizState } from '../state';
import type { Quiz, QuizQuestion } from '../types';
import { useQuizState, type QuizActions } from './useQuizState';

export interface QuizStats {
  score: number;
  totalQuestions: number;
  totalAttempts: number;
  streak: number;
  maxStreak: number;
  xp: number;
}

export interface UseQuizReturn {
  remote: RemoteState<Quiz>;
  reload: () => void;
  quiz: Quiz | null;
  state: QuizState;
  actions: QuizActions;
  stats: QuizStats;
  isAllMastered: boolean;
  progressPercentage: number;
  remainingQuestions: number;
  showResults: boolean;
  setShowResults: (show: boolean) => void;
  handleNext: () => void;
  handleRetry: () => void;
  outcome: RoundOutcome | null;
}

export function useQuiz(quizId: string): UseQuizReturn {
  const load = useCallback((token: string) => fetchQuizById(quizId, token), [quizId]);
  const { state: remote, reload } = useRemote(load);

  const quiz = remote.status === 'ready' ? remote.data : null;
  const questions = useMemo<QuizQuestion[]>(() => quiz?.questions ?? [], [quiz]);
  const totalQuestions = questions.length;

  const { state, actions, stats, isAllMastered, progressPercentage, remainingQuestions } =
    useQuizState(totalQuestions);
  const round = useRound(quizId);
  const [showResults, setShowResults] = useState(false);

  const openedQuiz = useRef<string | null>(null);
  const loadedQuizId = quiz?.id ?? null;
  const resume = actions.resume;
  const openRound = round.open;

  useEffect(() => {
    if (!quiz || loadedQuizId === null || openedQuiz.current === loadedQuizId) return;
    const opened = openRound();
    if (!opened) return;
    openedQuiz.current = loadedQuizId;
    resume(stateAfter(questions, opened.answers));
    setShowResults(opened.finished);
  }, [quiz, loadedQuizId, questions, openRound, resume]);

  const handleCheck = useCallback(() => {
    const currentQuestion = questions[state.currentQuestionIndex];
    if (!state.selectedAnswer || !currentQuestion) return;
    const correctAnswer = correctAnswerOf(currentQuestion);
    const answered = afterAnswer(state, state.selectedAnswer, correctAnswer);
    round.record(
      currentQuestion.id,
      state.selectedAnswer,
      answered.masteredQuestions.size === totalQuestions,
    );
    actions.checkAnswer(correctAnswer);
  }, [state, questions, totalQuestions, actions, round]);

  const advance = useCallback(() => {
    if (isAllMastered) {
      setShowResults(true);
      return;
    }
    actions.moveToNextQuestion(totalQuestions);
  }, [isAllMastered, actions, totalQuestions]);

  const handleNext = useCallback(() => {
    if (state.isChecking) {
      advance();
      return;
    }
    handleCheck();
  }, [state.isChecking, handleCheck, advance]);

  const handleRetry = useCallback(() => {
    actions.resetQuiz();
    setShowResults(false);
    round.restart();
  }, [actions, round]);

  return {
    remote,
    reload,
    quiz,
    state,
    actions,
    stats,
    isAllMastered,
    progressPercentage,
    remainingQuestions,
    showResults,
    setShowResults,
    handleNext,
    handleRetry,
    outcome: round.outcome,
  };
}
