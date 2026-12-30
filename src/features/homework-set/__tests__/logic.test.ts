import assert from 'node:assert/strict';
import { test } from 'node:test';

import { clock, parseChapter, setNames, span, type Translate } from '../names';
import { buildStepText, roundOf } from '../next-step';
import {
  chunkRoundKind,
  chunkTarget,
  nextTarget,
  practicePath,
  resultPath,
  retryResult,
  reviewPath,
  setPath,
  targetPath,
} from '../paths';
import {
  leftAtStart,
  nextInPractice,
  phaseWhenOpened,
  questionNow,
  updateQuestion,
} from '../practice-order';
import { answerLine, answerText, openRows, rowState, wrongByChunk } from '../result-rows';
import type {
  HomeworkSet,
  PracticeQuestion,
  QuestionState,
  RoundQuestion,
  RoundResult,
  SetChunk,
  SetQuestion,
} from '../types';

const aSet = (over: Partial<HomeworkSet> = {}, states: Record<number, QuestionState> = {}): HomeworkSet => {
  const chunk = (
    index: number,
    from: number,
    to: number,
    status: SetChunk['status'],
  ): SetChunk => ({
    index,
    from,
    to,
    status,
    solved: 0,
    attempts: 0,
    lastAttempt: null,
    toPractise: [],
  });
  return {
    setId: 'S',
    number: 1,
    moduleId: 'M',
    courseId: 'C',
    courseName: 'บทที่ 2 กลศาสตร์',
    totalQuestions: 12,
    passPercent: 80,
    minutesPerQuestion: 3,
    status: 'open',
    chunks: [
      chunk(0, 1, 5, 'passed'),
      chunk(1, 6, 10, 'open'),
      chunk(2, 11, 12, 'locked'),
    ],
    questions: Array.from({ length: 12 }, (_, i) => ({
      number: i + 1,
      questionId: `q${i + 1}`,
      status: states[i + 1] ?? 'todo',
      answers: 0,
      solutions: 0,
    })),
    remaining: [],
    retryOf: null,
    attempts: [],
    next: { kind: 'practice', chunk: 1, question: 6, count: 5, running: null },
    nextSet: { setId: 'S2', number: 2, moduleId: 'M2' },
    ...over,
  };
};

const aQuestion = (number: number, over: Partial<RoundQuestion> = {}): RoundQuestion => ({
  number,
  questionId: `q${number}`,
  content: `โจทย์ ${number}`,
  imageUrl: null,
  choices: ['1', '2', '3', '4'],
  studentAnswer: '2',
  correct: true,
  correctAnswer: null,
  solution: null,
  ...over,
});

const aResult = (questions: RoundQuestion[], over: Partial<RoundResult> = {}): RoundResult => {
  const right = questions.filter((question) => question.correct).length;
  return {
    attemptId: 'a1',
    kind: 'chunk',
    chunk: 1,
    number: 1,
    finished: true,
    totalQuestions: questions.length,
    correctAnswers: right,
    passed: right === questions.length,
    keyShown: true,
    timeSpentSeconds: 700,
    minutes: questions.length * 3,
    questions,
    ...over,
  };
};

const fakeT: Translate = (key, options) => (options ? `${key}:${JSON.stringify(options)}` : key);

test('names: spans, clocks, chapter parsing and set names', () => {
  assert.deepEqual([span({ from: 6, to: 10 }), span({ from: 31, to: 31 })], ['6-10', '31']);
  assert.deepEqual([clock(700), clock(5400), clock(-3)], ['11:40', '90:00', '0:00']);
  assert.deepEqual(parseChapter('บทที่ 2 กลศาสตร์'), { n: 2, name: 'กลศาสตร์' });
  assert.deepEqual(parseChapter('กลศาสตร์'), { n: null, name: 'กลศาสตร์' });

  const tSet: Translate = (key, options) => `${key}:${String(options?.n ?? '')}`;
  const tChapter: Translate = (key, options) => `${key}:${String(options?.n ?? '')}`;
  const names = setNames({ number: 3, courseName: 'บทที่ 2 กลศาสตร์' }, tSet, tChapter);
  assert.deepEqual(names, {
    set: 'name:3',
    exam: 'examName:3',
    chapter: 'chapter:2',
    chapterFull: 'chapter:2 กลศาสตร์',
  });
});

test('next-step copy covers practice, missed, quiz, full, retry, running and done', () => {
  const tSet = fakeT;
  const names = { exam: 'ข้อสอบ ชุดที่ 1' };

  const practice = buildStepText(aSet(), tSet, names);
  assert.equal(practice?.eyebrow, 'next.practice.eyebrow:{"span":"6-10","done":0,"total":5}');
  assert.equal(practice?.title, 'next.practice.titleNew:{"n":6}');
  assert.equal(practice?.action, 'next.practice.goNew');

  const begun = aSet({}, { 6: 'self' });
  begun.chunks[1].solved = 1;
  assert.equal(buildStepText(begun, tSet, names)?.title, 'next.practice.title:{"n":6}');

  const missed = aSet({ next: { kind: 'practice_wrong', chunk: 1, question: 7, count: 2, running: null } });
  assert.equal(buildStepText(missed, tSet, names)?.action, 'next.missed.go');

  const quiz = aSet({ next: { kind: 'chunk_quiz', chunk: 1, question: null, count: 5, running: null } });
  assert.equal(buildStepText(quiz, tSet, names)?.title, 'next.quiz.title:{"span":"6-10","minutes":15}');

  const full = aSet({ next: { kind: 'full', chunk: null, question: null, count: 0, running: null } });
  assert.equal(buildStepText(full, tSet, names)?.action, 'next.full.go');

  const retry = aSet({ next: { kind: 'retry', chunk: null, question: null, count: 2, running: null } });
  assert.equal(buildStepText(retry, tSet, names)?.title, 'next.retry.title:{"count":2,"minutes":6}');

  const running = aSet({ next: { kind: 'retry', chunk: null, question: null, count: 2, running: 'r1' } });
  assert.equal(buildStepText(running, tSet, names)?.title, 'next.running.retry:{"count":2}');

  const done = aSet({ next: { kind: 'done', chunk: null, question: null, count: 0, running: null } });
  assert.equal(buildStepText(done, tSet, names), null);

  assert.equal(roundOf('chunk_quiz'), 'chunk');
  assert.equal(roundOf('retry'), 'retry');
  assert.equal(roundOf('full'), 'full');
  assert.equal(chunkRoundKind('chunk_quiz'), 'chunk');
});

test('paths build app routes with query params', () => {
  assert.equal(setPath('S'), '/homework-set/S');
  assert.equal(practicePath('S', 1, { question: 8 }), '/homework-set/S/practice/1?q=8');
  assert.equal(
    practicePath('S', 1, { question: 8, missed: true }),
    '/homework-set/S/practice/1?q=8&missed=1',
  );
  assert.equal(
    practicePath('S', 1, { question: 7, again: [7, 8] }),
    '/homework-set/S/practice/1?q=7&again=7-8',
  );
  assert.equal(reviewPath('S', 1), '/homework-set/S/review/1');
  assert.equal(resultPath('S', 'a1', 3), '/homework-set/S/result/a1?q=3');
  assert.equal(resultPath('S', 'a1'), '/homework-set/S/result/a1');
});

test('nextTarget follows the server next step', () => {
  const target = (over: Partial<HomeworkSet['next']>) =>
    nextTarget(aSet({ next: { kind: 'practice', chunk: 1, question: null, count: 0, running: null, ...over } }));

  assert.deepEqual(target({ question: 8 }), {
    mode: 'practice',
    chunk: 1,
    question: 8,
    missed: false,
  });
  assert.deepEqual(target({ kind: 'practice_wrong', question: 8 }), {
    mode: 'practice',
    chunk: 1,
    question: 8,
    missed: true,
  });
  assert.deepEqual(target({ kind: 'chunk_quiz' }), { mode: 'review', chunk: 1 });
  assert.deepEqual(target({ kind: 'full', chunk: null }), { mode: 'full' });
  assert.deepEqual(target({ kind: 'done', chunk: null }), { mode: 'set' });
});

test('retry starts from the newest retry or full result', () => {
  const attempt = (
    attemptId: string,
    kind: 'full' | 'retry',
    finished = true,
  ): HomeworkSet['attempts'][number] => ({
    attemptId,
    kind,
    finished,
    chunk: null,
    number: 1,
    totalQuestions: 12,
    correctAnswers: 10,
  });
  const attempts = [attempt('f1', 'full'), attempt('r1', 'retry'), attempt('f2', 'full')];
  assert.equal(retryResult({ attempts, retryOf: 'f2' }), 'f2');
  assert.equal(
    retryResult({ attempts: [...attempts, attempt('r2', 'retry'), attempt('r3', 'retry', false)], retryOf: 'f2' }),
    'r2',
  );
  const set = aSet({
    attempts,
    retryOf: 'f2',
    next: { kind: 'retry', chunk: null, question: null, count: 2, running: null },
  });
  assert.deepEqual(nextTarget(set), { mode: 'result', attemptId: 'f2' });
  assert.equal(targetPath('S', nextTarget(set)), '/homework-set/S/result/f2');
  assert.equal(targetPath('S', { mode: 'full' }), null);
});

test('chunkTarget: practise what is left, else review', () => {
  assert.equal(
    targetPath('S', chunkTarget(aSet({}, { 6: 'self', 7: 'helped', 8: 'wrong' }), 1)),
    '/homework-set/S/practice/1?q=8',
  );
  assert.equal(
    targetPath(
      'S',
      chunkTarget(aSet({}, { 6: 'self', 7: 'self', 8: 'self', 9: 'helped', 10: 'self' }), 1),
    ),
    '/homework-set/S/review/1',
  );
  assert.equal(targetPath('S', chunkTarget(aSet(), 0)), '/homework-set/S/review/0');

  const missed = aSet();
  missed.chunks[1].toPractise = [7, 9];
  assert.deepEqual(chunkTarget(missed, 1), {
    mode: 'practice',
    chunk: 1,
    question: 7,
    missed: true,
  });
  assert.equal(
    targetPath('S', chunkTarget(missed, 1)),
    '/homework-set/S/practice/1?q=7&missed=1',
  );
});

test('practice-order: next, left, start question and phase', () => {
  assert.equal(nextInPractice([6, 8, 9], 8), 9);
  assert.equal(nextInPractice([6, 9], 9), 6);
  assert.equal(nextInPractice([9], 9), null);
  assert.equal(nextInPractice([], 9), null);

  const questions = (['self', 'todo', 'wrong', 'helped'] as const).map(
    (status, i) => ({ number: i + 6, status }) as SetQuestion,
  );
  const chunk = { toPractise: [6, 8] } as SetChunk;

  assert.deepEqual(leftAtStart({}, chunk, questions), [7, 8]);
  assert.deepEqual(leftAtStart({ missed: '1' }, chunk, questions), [6, 8]);
  assert.deepEqual(leftAtStart({ again: '6-9' }, chunk, questions), [6, 9]);

  assert.equal(questionNow({ q: '9' }, questions, [7, 8]).number, 9);
  assert.equal(questionNow({ q: '99' }, questions, [7, 8]).number, 7);
  assert.equal(questionNow({}, questions, []).number, 6);

  assert.deepEqual(phaseWhenOpened([7], 7), { kind: 'answer', picked: null });
  assert.deepEqual(phaseWhenOpened([7], 6), { kind: 'right', fresh: false });
});

test('practice-order: updateQuestion replaces only the matching question', () => {
  const questions: PracticeQuestion[] = [
    { number: 1, questionId: 'q1', status: 'todo', answers: 0, solutions: 0, content: 'a', imageUrl: null, choices: ['x'], revision: 0 },
    { number: 2, questionId: 'q2', status: 'todo', answers: 0, solutions: 0, content: 'b', imageUrl: null, choices: ['y'], revision: 0 },
  ];
  const updated = updateQuestion(questions, 2, { status: 'self', answers: 1 });
  assert.equal(updated[0].status, 'todo');
  assert.equal(updated[1].status, 'self');
  assert.equal(updated[1].answers, 1);
  assert.equal(updated[1].content, 'b');
});

test('result rows: state, open rows, wrong chunks, answer text', () => {
  const q = (number: number, over: Partial<RoundQuestion> = {}) => aQuestion(number, over);
  assert.equal(rowState(q(1)), 'right');
  assert.equal(rowState(q(2, { correct: false })), 'wrong');
  assert.equal(rowState(q(3, { correct: false, studentAnswer: '  ' })), 'none');

  const full = aResult([q(1), q(2, { correct: false })]);
  const retry = aResult([q(2, { correct: true, studentAnswer: '4' })]);
  assert.equal(openRows([1, 2], full, retry).length, 2);
  assert.equal(openRows([2], full, retry)[0].correct, true);
  assert.equal(openRows([1], full, null)[0].correct, true);

  const chunks: SetChunk[] = aSet().chunks;
  assert.deepEqual(
    wrongByChunk({ chunks }, aResult([q(1, { correct: false }), q(8, { correct: false })])),
    [
      { span: '1-5', count: 1 },
      { span: '6-10', count: 1 },
    ],
  );

  assert.equal(answerText('2', ['1', '2', '3']), '2');
  assert.equal(answerText(' respuesta ', [' respuesta ', 'b']), '1');
  const t: Translate = (key, options) =>
    options ? `${key}:${Object.values(options).join('/')}` : key;
  assert.equal(
    answerLine(q(1, { correct: false, studentAnswer: '2', correctAnswer: '3' }), t),
    'result.answered:2/3',
  );
  assert.equal(
    answerLine(q(1, { correct: false, studentAnswer: '', correctAnswer: null }), t),
    'result.noneOnly',
  );
});
