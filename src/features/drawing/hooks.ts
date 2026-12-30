import { useEffect, useState, useSyncExternalStore } from 'react';

import {
  HandwritingBook,
  type HandwritingApi,
  type PageView,
  type SaveStatus,
} from './handwriting-book';
import { unsentPagesOf } from './unsent-pages';

/**
 * Creates a HandwritingBook for the attempt and disposes it when the attempt
 * or the api object changes (memoise `api` at module level or with useMemo).
 */
export function useHandwritingBook(
  attemptId: string | null,
  api: HandwritingApi | null,
): HandwritingBook | null {
  const [book, setBook] = useState<HandwritingBook | null>(null);
  useEffect(() => {
    if (!attemptId || !api) {
      setBook(null);
      return;
    }
    const next = new HandwritingBook(attemptId, api, unsentPagesOf(`attempt:${attemptId}`));
    setBook(next);
    return () => {
      next.dispose();
      setBook(null);
    };
  }, [attemptId, api]);
  return book;
}

export function useSaveStatus(book: HandwritingBook): SaveStatus {
  return useSyncExternalStore(book.subscribe, book.getStatus);
}

/**
 * Subscribes to one page. The book caches each page's PageView object until
 * the page changes, so the snapshot stays referentially stable between
 * notifications (required by useSyncExternalStore).
 */
export function usePageView(book: HandwritingBook, questionId: string): PageView {
  return useSyncExternalStore(book.subscribe, () => book.getPage(questionId));
}
