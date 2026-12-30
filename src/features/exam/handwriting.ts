/**
 * Binds the exam REST endpoints to the drawing feature's `HandwritingApi`
 * contract:
 *   load: GET  /exams/{attemptId}/handwriting              -> { items: HandwritingPage[] }
 *   save: PUT  /exams/{attemptId}/handwriting/{questionId} -> { revision, document }
 */

import type { DrawingDocument } from '@/features/drawing/format';
import type { HandwritingApi, StoredPage } from '@/features/drawing/handwriting-book';

import type { ExamApi } from './api';

export type ExamHandwritingEndpoints = Pick<ExamApi, 'fetchHandwriting' | 'saveHandwriting'>;

export const createHandwritingApi = (
  api: ExamHandwritingEndpoints,
  token: string,
): HandwritingApi => ({
  load: async (attemptId: string): Promise<StoredPage[]> => {
    const pages = await api.fetchHandwriting(token, attemptId);
    return pages.map((page) => ({
      questionId: page.questionId,
      revision: page.revision,
      document: page.document,
    }));
  },
  save: async (
    attemptId: string,
    questionId: string,
    revision: number,
    document: DrawingDocument,
  ): Promise<void> => {
    await api.saveHandwriting(token, attemptId, questionId, revision, document);
  },
});
