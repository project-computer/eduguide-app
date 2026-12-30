import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  ApiError,
  type ApiClient,
  type RequestOptions,
} from '@/features/learning/api/client';

import { createExamApi, withClockOffset } from '@/features/exam/api';
import { createHandwritingApi } from '@/features/exam/handwriting';
import type { ExamAnswerInput, StartExamResponse } from '@/features/exam/types';

type Call = { path: string; options?: RequestOptions };

const fakeClient = (respond: (path: string, options?: RequestOptions) => unknown) => {
  const calls: Call[] = [];
  const client: ApiClient = {
    request: async (path, options) => {
      calls.push({ path, options });
      return respond(path, options);
    },
  };
  return { client, calls };
};

const SERVER_NOW = '2026-03-01T10:00:05.000Z';
const RECEIVED_AT = Date.parse('2026-03-01T10:00:00.000Z');

const startPayload = (overrides: Record<string, unknown> = {}) => ({
  attemptId: 'att-1',
  quizId: 'quiz-1',
  title: 'บทที่ 1',
  timeLimit: 20,
  requiresFile: false,
  startedAt: '2026-03-01T09:59:00.000Z',
  dueAt: '2026-03-01T10:19:00.000Z',
  serverNow: SERVER_NOW,
  expired: false,
  savedAnswers: [{ questionId: 'q1', studentAnswer: '1', timeSpentSeconds: 7 }],
  questions: [
    { id: 'q1', questionType: 'MULTIPLE_CHOICE', content: '1+1?', choices: ['1', '2', '3', '4'] },
    {
      id: 'q2',
      questionType: 'MULTIPLE_CHOICE',
      content: null,
      imageUrl: 'https://cdn/q2.png',
      choices: ['ก', 'ข'],
    },
  ],
  ...overrides,
});

test('withClockOffset stores serverNow minus the receive time and ignores bad timestamps', () => {
  const data = { ...startPayload(), serverNow: SERVER_NOW } as unknown as StartExamResponse;
  assert.equal(withClockOffset(data, RECEIVED_AT).clockOffsetMs, 5000);
  assert.equal(withClockOffset({ ...data, serverNow: undefined }, RECEIVED_AT).clockOffsetMs, 0);
  assert.equal(withClockOffset({ ...data, serverNow: 'nope' }, RECEIVED_AT).clockOffsetMs, 0);
});

test('startExam POSTs to /exams/{quizId}/start, applies the clock offset and restores unsaved answers', async () => {
  const unsaved: ExamAnswerInput[] = [{ questionId: 'q1', studentAnswer: '2', timeSpentSeconds: 0 }];
  const { client, calls } = fakeClient(() => startPayload());
  const api = createExamApi(client, {
    now: () => RECEIVED_AT,
    unsaved: { read: async (attemptId) => (attemptId === 'att-1' ? unsaved : undefined) },
  });

  const attempt = await api.startExam('token-1', 'quiz-1');

  assert.equal(calls[0].path, '/exams/quiz-1/start');
  assert.equal(calls[0].options?.method, 'POST');
  assert.equal(calls[0].options?.token, 'token-1');
  assert.equal(attempt.clockOffsetMs, 5000);
  assert.equal(attempt.timeLimit, 20);
  assert.deepEqual(attempt.savedAnswers, [
    { questionId: 'q1', studentAnswer: '1', timeSpentSeconds: 7 },
  ]);
  assert.deepEqual(attempt.answersNotYetSaved, unsaved);
  assert.deepEqual(attempt.questions[1], {
    id: 'q2',
    questionType: 'MULTIPLE_CHOICE',
    content: '',
    imageUrl: 'https://cdn/q2.png',
    choices: ['ก', 'ข'],
  });
});

test('startExam without a device copy has no answersNotYetSaved key', async () => {
  const { client } = fakeClient(() => startPayload());
  const api = createExamApi(client, { now: () => RECEIVED_AT });
  const attempt = await api.startExam('token-1', 'quiz-1');
  assert.equal('answersNotYetSaved' in attempt, false);
});

test('getActiveExam returns null when there is no attempt and parses an existing one', async () => {
  const { client, calls } = fakeClient(() => ({}));
  const api = createExamApi(client, { now: () => RECEIVED_AT });
  assert.equal(await api.getActiveExam('token-1', 'quiz-1'), null);
  assert.equal(calls[0].path, '/exams/quiz-1/active');
  assert.equal(calls[0].options?.method, undefined);

  const active = fakeClient(() => startPayload({ expired: true }));
  const parsed = await createExamApi(active.client, { now: () => RECEIVED_AT }).getActiveExam(
    'token-1',
    'quiz-1',
  );
  assert.equal(parsed?.expired, true);
  assert.equal(parsed?.clockOffsetMs, 5000);
  assert.equal(parsed?.attemptId, 'att-1');
});

test('saveExamAnswers PUTs { answers } to /exams/{attemptId}/answers', async () => {
  const { client, calls } = fakeClient(() => ({}));
  const api = createExamApi(client);
  const answers: ExamAnswerInput[] = [{ questionId: 'q1', studentAnswer: '2', timeSpentSeconds: 3 }];
  await api.saveExamAnswers('token-1', 'att-1', answers);
  assert.deepEqual(calls, [
    {
      path: '/exams/att-1/answers',
      options: { method: 'PUT', token: 'token-1', body: { answers } },
    },
  ]);
});

test('submitExam POSTs the request and parses the grading summary', async () => {
  const { client, calls } = fakeClient(() => ({
    attemptId: 'att-1',
    totalQuestions: 10,
    correctAnswers: 8,
    incorrectAnswers: 2,
    scorePercentage: 80,
    performanceLevel: 'GOOD',
    timeSpentSeconds: 300,
    autoStarredIds: ['q3'],
    rank: null,
    examMean: 62.5,
    standardDev: 12,
    totalAttempts: 20,
    averageScore: 70,
    scoreTrajectory: [{ attemptNumber: 1, score: 80, timestamp: '2026-03-01T10:10:00.000Z' }],
    isPassed: true,
    passingScore: 70,
  }));
  const api = createExamApi(client);
  const request = {
    answers: [{ questionId: 'q1', studentAnswer: '1', timeSpentSeconds: 10 }],
    timeSpentSeconds: 300,
  };
  const result = await api.submitExam('token-1', 'att-1', request);
  assert.equal(calls[0].path, '/exams/att-1/submit');
  assert.equal(calls[0].options?.method, 'POST');
  assert.deepEqual(calls[0].options?.body, request);
  assert.equal(result.scorePercentage, 80);
  assert.equal(result.isPassed, true);
  assert.equal(result.passingScore, 70);
  assert.equal(result.rank, undefined);
  assert.deepEqual(result.autoStarredIds, ['q3']);
});

test('fetchExamHistory and fetchExamResult map server payloads', async () => {
  const { client, calls } = fakeClient((path) => {
    if (path === '/exams/quiz-1/history') {
      return [
        {
          attemptId: 'att-1',
          attemptNumber: 2,
          score: 8,
          scorePercentage: 80,
          totalQuestions: 10,
          correctAnswers: 8,
          performanceLevel: 'GOOD',
          timeSpentSeconds: 120,
          isBaseline: false,
          isBestAttempt: true,
          rank: 3,
          status: 'COMPLETED',
          startedAt: '2026-03-01T10:00:00.000Z',
          completedAt: '2026-03-01T10:02:00.000Z',
          hasFile: false,
        },
      ];
    }
    return {
      attemptId: 'att-1',
      quizId: 'quiz-1',
      scorePercentage: 80,
      totalQuestions: 10,
      correctAnswers: 8,
      performanceLevel: 'GOOD',
      timeSpentSeconds: 120,
      rank: 3,
      percentile: 90,
      totalAttempts: 20,
      averageScore: 70,
      examMean: 62.5,
      standardDev: 12,
      scoreTrajectory: [],
      startedAt: '2026-03-01T10:00:00.000Z',
      completedAt: null,
      answers: [{ questionId: 'q1', studentAnswer: '1', isCorrect: true, timeSpentSeconds: 5 }],
      hasFile: true,
      fileName: 'work.pdf',
      isBaseline: false,
      isPassed: true,
      passingScore: 70,
    };
  });
  const api = createExamApi(client);

  const history = await api.fetchExamHistory('token-1', 'quiz-1');
  assert.equal(history.length, 1);
  assert.equal(history[0].attemptNumber, 2);
  assert.equal(history[0].isBestAttempt, true);
  assert.equal(history[0].fileName, undefined);

  const result = await api.fetchExamResult('token-1', 'att-1');
  assert.equal(calls[1].path, '/exams/att-1/result');
  assert.equal(result.quizId, 'quiz-1');
  assert.equal(result.completedAt, null);
  assert.equal(result.isPassed, true);
  assert.equal(result.passingScore, 70);
  assert.equal(result.hasFile, true);
  assert.equal(result.fileName, 'work.pdf');
  assert.deepEqual(result.answers, [
    { questionId: 'q1', studentAnswer: '1', isCorrect: true, timeSpentSeconds: 5 },
  ]);
});

test('quiz info, review, solutions, homework history and sub-exams hit their endpoints', async () => {
  const { client, calls } = fakeClient((path) => {
    if (path.endsWith('/info')) {
      return { quizId: 'quiz-1', title: 'สอบ', totalQuestions: 10, timeLimit: null, passingScore: 80 };
    }
    if (path.endsWith('/review')) {
      return {
        attemptId: 'att-1',
        quizId: 'quiz-1',
        timeLimit: 20,
        passingScore: 80,
        questions: [
          {
            number: 1,
            questionId: 'q1',
            content: '1+1?',
            choices: ['1', '2'],
            answered: true,
            studentAnswer: '2',
            correctAnswer: '2',
            isCorrect: true,
          },
        ],
      };
    }
    if (path.endsWith('/solutions')) {
      return {
        attemptId: 'att-1',
        solutions: [
          {
            questionNumber: 1,
            questionId: 'q1',
            questionContent: '1+1?',
            studentAnswer: '2',
            correctAnswer: '2',
            isCorrect: true,
            explanation: 'เพราะ 1+1=2',
            solutionVideoUrl: 'https://video/1',
          },
        ],
      };
    }
    if (path.endsWith('/homework-history')) {
      return [
        {
          attemptId: 'att-9',
          attemptNumber: 1,
          quizTitle: 'ชุดที่ 1',
          score: 4,
          scorePercentage: 40,
          totalQuestions: 10,
          correctAnswers: 4,
          performanceLevel: 'FAIR',
          timeSpentSeconds: 100,
          isBaseline: true,
          isBestAttempt: true,
          status: 'COMPLETED',
          startedAt: '2026-03-01T10:00:00.000Z',
          completedAt: null,
        },
      ];
    }
    return [{ id: 'sub-1', title: 'ตอนที่ 1', totalQuestions: 5, timeLimit: 15 }];
  });
  const api = createExamApi(client);

  const info = await api.fetchQuizInfo('token-1', 'quiz-1');
  assert.deepEqual(info, {
    quizId: 'quiz-1',
    title: 'สอบ',
    totalQuestions: 10,
    timeLimit: null,
    passingScore: 80,
  });

  const review = await api.fetchAttemptReview('token-1', 'att-1');
  assert.equal(review.questions[0].isCorrect, true);
  assert.equal(review.questions[0].imageUrl, undefined);
  assert.equal(review.questions[0].explanation, undefined);

  const solutions = await api.fetchAttemptSolutions('token-1', 'att-1');
  assert.equal(solutions.solutions[0].explanation, 'เพราะ 1+1=2');
  assert.equal(solutions.solutions[0].solutionVideoUrl, 'https://video/1');
  assert.equal(solutions.solutions[0].lessonTitle, undefined);

  const homework = await api.fetchHomeworkHistory('token-1', 'parent-1');
  assert.equal(homework[0].quizTitle, 'ชุดที่ 1');
  assert.equal(homework[0].rank, undefined);

  const subs = await api.fetchSubExams('token-1', 'quiz-1');
  assert.deepEqual(subs, [{ id: 'sub-1', title: 'ตอนที่ 1', totalQuestions: 5, timeLimit: 15 }]);

  assert.deepEqual(
    calls.map((c) => c.path),
    [
      '/exams/quiz-1/info',
      '/attempts/att-1/review',
      '/attempts/att-1/solutions',
      '/exams/parent-1/homework-history',
      '/exams/quiz-1/sub-exams',
    ],
  );
});

test('handwriting endpoints load pages and PUT { revision, document }', async () => {
  const document = { format_version: 1, strokes: [] };
  const { client, calls } = fakeClient((path) => {
    if (path === '/exams/att-1/handwriting') {
      return {
        items: [
          {
            questionId: 'q1',
            number: 1,
            content: '1+1?',
            choices: ['1', '2'],
            revision: 4,
            document,
          },
        ],
      };
    }
    return {};
  });
  const api = createExamApi(client);

  const pages = await api.fetchHandwriting('token-1', 'att-1');
  assert.deepEqual(pages, [
    {
      questionId: 'q1',
      number: 1,
      content: '1+1?',
      imageUrl: null,
      choices: ['1', '2'],
      revision: 4,
      document,
    },
  ]);

  await api.saveHandwriting('token-1', 'att-1', 'q1', 5, document);
  assert.deepEqual(calls[1], {
    path: '/exams/att-1/handwriting/q1',
    options: { method: 'PUT', token: 'token-1', body: { revision: 5, document } },
  });
});

test('createHandwritingApi maps the drawing HandwritingApi contract onto the exam endpoints', async () => {
  const document = { format_version: 1, page_id: 'p', strokes: [] };
  const { client, calls } = fakeClient((path) => {
    if (path === '/exams/att-1/handwriting') {
      return {
        items: [
          {
            questionId: 'q1',
            number: 1,
            content: 'x',
            imageUrl: 'https://img',
            choices: [],
            revision: 2,
            document,
          },
        ],
      };
    }
    return {};
  });
  const handwriting = createHandwritingApi(createExamApi(client), 'token-1');
  const stored = await handwriting.load('att-1');
  assert.deepEqual(stored, [{ questionId: 'q1', revision: 2, document }]);
  await handwriting.save('att-1', 'q1', 3, document as never);
  assert.equal(calls[1].path, '/exams/att-1/handwriting/q1');
  assert.deepEqual(calls[1].options?.body, { revision: 3, document });
});

test('mixed, mock and starred endpoints use the expected paths and bodies', async () => {
  const { client, calls } = fakeClient((path) => {
    if (path === '/exams/mock') {
      return [
        {
          id: 'mock-1',
          title: 'จำลอง 1',
          quizType: 'MOCK',
          totalQuestions: 30,
          timeLimit: 90,
          hasTimeLimit: true,
          requiresFile: false,
          isActive: true,
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      ];
    }
    if (path === '/courses/enrolled/question-counts') {
      return [{ courseId: 'c1', courseName: 'ฟิสิกส์', totalChapters: 3, totalQuestions: 40 }];
    }
    if (path === '/questions/starred') {
      return [
        {
          questionId: 'q1',
          questionType: 'MULTIPLE_CHOICE',
          content: 'x',
          choices: ['1', '2'],
          courseId: 'c1',
          courseName: 'ฟิสิกส์',
          addedAt: '2026-01-01T00:00:00.000Z',
          wasIncorrect: true,
          homework: { set: 2, question: 5 },
        },
      ];
    }
    if (path === '/questions/starred/ids') return ['q1', 'q2'];
    if (path === '/questions/q1/star') return { questionId: 'q1', isStarred: false };
    if (path === '/exams/saved-mixed') {
      if (calls[calls.length - 1]?.options?.method === 'POST') {
        return {
          id: 'saved-1',
          title: 'ชุดสอบ',
          courses: [{ courseId: 'c1', count: 5 }],
          preferStarred: true,
          starredQuestionIds: ['q1'],
          totalQuestions: 6,
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        };
      }
      return [];
    }
    if (path.startsWith('/exams/saved-mixed/') && calls[calls.length - 1]?.options?.method === 'DELETE') {
      return { success: true };
    }
    return startPayload();
  });
  const api = createExamApi(client, { now: () => RECEIVED_AT });

  const mockList = await api.fetchMockExams('token-1');
  assert.equal(mockList[0].passingScore, null);
  assert.equal(mockList[0].hasTimeLimit, true);

  const counts = await api.fetchEnrolledCoursesWithCounts('token-1');
  assert.deepEqual(counts, [{ courseId: 'c1', courseName: 'ฟิสิกส์', totalChapters: 3, totalQuestions: 40 }]);

  const starred = await api.fetchStarredQuestions('token-1');
  assert.deepEqual(starred[0].homework, { set: 2, question: 5 });
  assert.equal(starred[0].wasIncorrect, true);
  assert.deepEqual(await api.fetchStarredQuestionIds('token-1'), ['q1', 'q2']);
  assert.deepEqual(await api.toggleStarQuestion('token-1', 'q1'), { questionId: 'q1', isStarred: false });

  const mixedRequest = {
    courses: [{ courseId: 'c1', count: 5 }],
    preferStarred: true,
    starredQuestionIds: ['q1'],
  };
  const mixed = await api.startMixedExam('token-1', mixedRequest);
  assert.equal(mixed.clockOffsetMs, 5000);
  assert.deepEqual(calls[calls.length - 1], {
    path: '/exams/mixed/start',
    options: { method: 'POST', token: 'token-1', body: mixedRequest },
  });

  const mock = await api.startMockExam('token-1');
  assert.equal(mock.attemptId, 'att-1');
  assert.equal(calls[calls.length - 1].path, '/exams/mock/start');

  const starredExam = await api.startStarredExam('token-1');
  assert.equal(starredExam.clockOffsetMs, 5000);
  assert.equal(calls[calls.length - 1].path, '/exams/starred/start');

  const saved = await api.saveMixedExam('token-1', { title: 'ชุดสอบ', ...mixedRequest });
  assert.equal(saved.id, 'saved-1');
  assert.equal(saved.preferStarred, true);
  assert.deepEqual(calls[calls.length - 1].options?.body, { title: 'ชุดสอบ', ...mixedRequest });

  assert.deepEqual(await api.fetchSavedMixedExams('token-1'), []);
  assert.deepEqual(await api.deleteSavedMixedExam('token-1', 'saved-1'), { success: true });
  assert.equal(calls[calls.length - 1].options?.method, 'DELETE');
  assert.equal(calls[calls.length - 1].path, '/exams/saved-mixed/saved-1');

  const fromSaved = await api.startSavedMixedExam('token-1', 'saved-1');
  assert.equal(fromSaved.attemptId, 'att-1');
  assert.deepEqual(calls[calls.length - 1], {
    path: '/exams/saved-mixed/saved-1/start',
    options: { method: 'POST', token: 'token-1', body: undefined },
  });
});

test('upload, download and understanding helpers hit their endpoints', async () => {
  const { client, calls } = fakeClient((path) => {
    if (path.includes('/upload-url')) {
      return { uploadUrl: 'https://s3/put', fileKey: 'k', version: 1, expiresIn: 300 };
    }
    if (path.endsWith('/confirm-upload')) return { success: true };
    if (path.endsWith('/download')) {
      return { downloadUrl: 'https://s3/get', filename: 'work.pdf', expiresIn: 300 };
    }
    return {};
  });
  const api = createExamApi(client);
  const upload = await api.requestUploadURL('token-1', 'att-1', 'work sheet.pdf');
  assert.equal(upload.fileKey, 'k');
  assert.equal(calls[0].path, '/exams/att-1/upload-url?filename=work%20sheet.pdf');
  assert.deepEqual(await api.confirmUpload('token-1', 'att-1', 'k', 'work.pdf'), { success: true });
  assert.deepEqual(calls[1].options?.body, { fileKey: 'k', fileName: 'work.pdf' });
  const download = await api.requestDownloadURL('token-1', 'att-1');
  assert.equal(download.downloadUrl, 'https://s3/get');
  await api.assessUnderstanding('token-1', {
    questionId: 'q1',
    attemptId: 'att-1',
    courseId: 'c1',
    understood: true,
  });
  assert.equal(calls[3].path, '/understanding/assess');
  assert.equal(calls[3].options?.method, 'POST');
});

test('a malformed payload surfaces as ApiError(invalid_response)', async () => {
  const { client } = fakeClient(() => ({ attemptId: 'att-1' }));
  const api = createExamApi(client);
  await assert.rejects(
    () => api.submitExam('token-1', 'att-1', { answers: [], timeSpentSeconds: 0 }),
    (error: unknown) =>
      error instanceof ApiError &&
      error.code === 'invalid_response' &&
      error.status === null,
  );
  await assert.rejects(
    () => api.startExam('token-1', 'quiz-1'),
    (error: unknown) => error instanceof ApiError && error.code === 'invalid_response',
  );
});
