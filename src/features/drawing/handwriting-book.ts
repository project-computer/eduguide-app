/**
 * Autosaving store for one attempt's handwritten pages.
 *
 * Ported from the web client's scratchpad/handwriting-book.ts. It depends only
 * on the wire format, the shared paper types and the app's ApiError, so it can
 * be unit tested under node:test without React Native.
 */

import { ApiError, isApiError } from '@/features/learning/api/client';

import {
  FORMAT_VERSION,
  parseDocument,
  type DrawingDocument,
  type Stroke,
} from '@/features/drawing/format';
import { newStrokeId } from './paper-types';
import type { UnsentPage, UnsentPages } from './unsent-pages';

export type SaveStatus = 'loading' | 'saved' | 'saving' | 'error' | 'closed';

export interface StoredPage {
  questionId: string;
  revision: number;
  document: unknown;
}

export interface HandwritingApi {
  load: (attemptId: string) => Promise<StoredPage[]>;
  save: (
    attemptId: string,
    questionId: string,
    revision: number,
    document: DrawingDocument,
  ) => Promise<void>;
}

export const SAVE_DELAY_MS = 1500;
export const MAX_WAIT_MS = 8000;
export const BACKUP_DELAY_MS = 500;
export const BACKUP_READ_LIMIT_MS = 1000;
const RETRY_MS = [2000, 4000, 8000, 15000];
export const DEFAULT_HEIGHT = 1800;
export const PAGE_WIDTH = 768;

export interface PageView {
  strokes: readonly Stroke[];
  canUndo: boolean;
  canRedo: boolean;
  height: number;
}

const EMPTY: PageView = { strokes: [], canUndo: false, canRedo: false, height: 0 };

interface Page {
  view: PageView;
  strokes: Stroke[];
  undo: Stroke[][];
  redo: Stroke[][];
  height: number;
  revision: number;
  ownRevisions: number[];
  loaded?: DrawingDocument;
  dirty: boolean;
  unconfirmed: boolean;
  backedUp?: { strokes: Stroke[]; revision: number; stamp: string };
}

const NOT_ABOUT_THE_PAGE = [401, 429];

const isRefusal = (err: unknown) =>
  isApiError(err) &&
  err.status !== null &&
  err.status >= 400 &&
  err.status < 500 &&
  !NOT_ABOUT_THE_PAGE.includes(err.status);

function readDocument(raw: unknown): DrawingDocument | null {
  const result = parseDocument(raw);
  return result.ok ? result.document : null;
}

function toDocument(attemptId: string, questionId: string, page: Page): DrawingDocument {
  const loaded = page.loaded;
  return {
    text_elements: [],
    image_elements: [],
    metadata: { platform: 'android' },
    ...loaded,
    format_version: FORMAT_VERSION,
    page_id: loaded?.page_id ?? `${attemptId}/${questionId}`,
    coordinate_system: 'points-top-left',
    page_size: { width: PAGE_WIDTH, height: page.height || DEFAULT_HEIGHT },
    strokes: page.strokes,
  };
}

export class HandwritingBook {
  private readonly pages = new Map<string, Page>();
  private readonly listeners = new Set<() => void>();
  private timer: ReturnType<typeof setTimeout> | null = null;
  private backupTimer: ReturnType<typeof setTimeout> | null = null;
  private dirtySince = 0;
  private failures = 0;
  private running: Promise<void> | null = null;
  private loading = false;
  private loaded = false;
  private backupRead = false;
  private closed = false;
  private disposed = false;
  private status: SaveStatus = 'loading';

  constructor(
    private readonly attemptId: string,
    private readonly api: HandwritingApi,
    private readonly backup?: UnsentPages,
  ) {
    void this.open();
  }

  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  };

  getStatus = (): SaveStatus => this.status;

  private changed(status: SaveStatus = this.status) {
    this.status = status;
    for (const fn of this.listeners) fn();
  }

  private page(questionId: string): Page {
    let page = this.pages.get(questionId);
    if (!page) {
      page = {
        view: EMPTY,
        strokes: [],
        undo: [],
        redo: [],
        height: 0,
        revision: 0,
        ownRevisions: [],
        dirty: false,
        unconfirmed: false,
      };
      this.pages.set(questionId, page);
    }
    return page;
  }

  getPage = (questionId: string): PageView => this.pages.get(questionId)?.view ?? EMPTY;

  setHeight(questionId: string, height: number) {
    const page = this.page(questionId);
    page.height = Math.max(page.height, height);
  }

  commit(questionId: string, strokes: Stroke[]) {
    const page = this.page(questionId);
    page.undo.push(page.strokes);
    page.redo = [];
    this.put(page, strokes);
  }

  undo(questionId: string) {
    const page = this.page(questionId);
    const previous = page.undo.pop();
    if (!previous) return;
    page.redo.push(page.strokes);
    this.put(page, previous);
  }

  redo(questionId: string) {
    const page = this.page(questionId);
    const next = page.redo.pop();
    if (!next) return;
    page.undo.push(page.strokes);
    this.put(page, next);
  }

  private refresh(page: Page) {
    page.view = {
      strokes: page.strokes,
      canUndo: page.undo.length > 0,
      canRedo: page.redo.length > 0,
      height: page.height,
    };
  }

  private put(page: Page, strokes: Stroke[]) {
    page.strokes = strokes;
    this.refresh(page);
    page.dirty = true;
    page.unconfirmed = true;
    if (!this.dirtySince) this.dirtySince = Date.now();
    this.changed(this.closed || !this.loaded || this.failures > 0 ? undefined : 'saving');
    this.schedule();
    if (this.backup && !this.closed) {
      this.backupTimer ??= setTimeout(this.backUp, BACKUP_DELAY_MS);
    }
  }

  private backUp = () => {
    if (this.backupTimer) clearTimeout(this.backupTimer);
    this.backupTimer = null;
    if (!this.backup || !this.backupRead || this.closed) return;
    for (const [questionId, page] of this.pages) {
      const { strokes, revision, backedUp } = page;
      if (
        !page.unconfirmed ||
        (backedUp?.strokes === strokes && backedUp.revision === revision)
      ) {
        continue;
      }
      const stamp = newStrokeId();
      page.backedUp = { strokes, revision, stamp };
      this.backup.write({
        questionId,
        revision,
        ownRevisions: [...page.ownRevisions],
        stamp,
        document: JSON.stringify(this.documentOf(questionId, page)),
      });
    }
  };

  private documentOf(questionId: string, page: Page): DrawingDocument {
    return toDocument(this.attemptId, questionId, page);
  }

  private async open() {
    if (this.backup) {
      const tooSlow = new Promise((resolve) => setTimeout(resolve, BACKUP_READ_LIMIT_MS));
      await Promise.race([this.restore(this.backup), tooSlow]);
    }
    if (!this.disposed) await this.load();
  }

  private async restore(backup: UnsentPages) {
    let rows: UnsentPage[];
    try {
      rows = await backup.read();
    } catch {
      rows = [];
    }
    for (const { questionId, revision, ownRevisions, stamp, document } of rows) {
      let parsed: unknown;
      try {
        parsed = JSON.parse(document);
      } catch {
        parsed = null;
      }
      const doc = readDocument(parsed);
      if (!doc) continue;
      const page = this.page(questionId);
      this.putUnder(page, doc);
      page.revision = Math.max(page.revision, revision);
      page.ownRevisions.push(...ownRevisions);
      page.dirty = true;
      page.unconfirmed = true;
      page.backedUp = { strokes: doc.strokes, revision, stamp };
      if (!this.dirtySince) this.dirtySince = Date.now();
    }
    this.backupRead = true;
    this.backUp();
    if (this.disposed) return;
    this.changed();
    if (this.isDirty()) this.schedule();
  }

  private putUnder(page: Page, doc: DrawingDocument) {
    const known = new Set(doc.strokes.map((stroke) => stroke.id));
    page.strokes = [...doc.strokes, ...page.strokes.filter((stroke) => !known.has(stroke.id))];
    page.undo = page.undo.map((entry) => [
      ...doc.strokes,
      ...entry.filter((stroke) => !known.has(stroke.id)),
    ]);
    page.loaded = doc;
    page.height = Math.max(page.height, doc.page_size.height);
    this.refresh(page);
  }

  private async load() {
    if (this.loading) return;
    this.loading = true;
    try {
      const stored = await this.api.load(this.attemptId);
      if (this.disposed) return;
      for (const item of stored) {
        const doc = readDocument(item.document);
        const page = this.page(item.questionId);
        const ours = page.backedUp && page.ownRevisions.includes(item.revision);
        page.revision = Math.max(page.revision, item.revision);
        page.ownRevisions.push(item.revision);
        if (doc && !ours) this.putUnder(page, doc);
      }
      this.loaded = true;
      this.failures = 0;
      this.changed(this.isDirty() ? 'saving' : 'saved');
      if (this.isDirty()) this.schedule();
    } catch {
      if (this.disposed) return;
      this.changed('error');
      this.timer = setTimeout(() => void this.load(), this.retryDelay());
    } finally {
      this.loading = false;
    }
  }

  private retryDelay() {
    return RETRY_MS[Math.min(this.failures++, RETRY_MS.length - 1)];
  }

  private isDirty = () => [...this.pages.values()].some((page) => page.dirty);

  private schedule(delay?: number) {
    if (!this.loaded || this.closed || this.disposed) return;
    if (delay === undefined && this.failures > 0 && this.timer) return;
    if (this.timer) clearTimeout(this.timer);
    const left = MAX_WAIT_MS - (Date.now() - this.dirtySince);
    this.timer = setTimeout(
      () => void this.flush(),
      delay ?? Math.max(0, Math.min(SAVE_DELAY_MS, left)),
    );
  }

  flush = (): Promise<void> => {
    if (!this.loaded || this.closed) return Promise.resolve();
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    this.running ??= this.sendAll().finally(() => {
      this.running = null;
    });
    return this.running;
  };

  retryNow = () => {
    if (this.closed || this.disposed || this.failures === 0) return;
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    this.failures = 0;
    void (this.loaded ? this.flush() : this.load());
  };

  saveBeforeSuspend = () => {
    this.backUp();
    void this.flush();
  };

  private async sendAll() {
    const refused = new Set<string>();
    for (;;) {
      const next = [...this.pages].find(([id, page]) => page.dirty && !refused.has(id));
      if (!next) break;
      const [questionId, page] = next;
      page.revision = Math.max(page.revision + 1, Date.now());
      page.ownRevisions.push(page.revision);
      page.dirty = false;
      try {
        await this.api.save(
          this.attemptId,
          questionId,
          page.revision,
          this.documentOf(questionId, page),
        );
        page.unconfirmed = page.dirty;
        page.ownRevisions = [page.revision];
        if (!page.dirty && page.backedUp) {
          this.backup?.remove(questionId, page.backedUp.stamp);
        }
      } catch (err) {
        if (err instanceof ApiError && err.status === 409) {
          this.closed = true;
          for (const id of this.pages.keys()) this.backup?.remove(id);
          this.changed('closed');
          return;
        }
        page.dirty = true;
        this.backUp();
        if (isRefusal(err)) {
          refused.add(questionId);
          continue;
        }
        this.retryLater();
        return;
      }
      this.failures = 0;
    }
    if (refused.size > 0) {
      this.retryLater();
      return;
    }
    this.dirtySince = 0;
    if (!this.disposed) this.changed('saved');
  }

  private retryLater() {
    if (this.disposed) return;
    this.changed('error');
    this.schedule(this.retryDelay());
  }

  dispose() {
    this.saveBeforeSuspend();
    this.disposed = true;
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    this.listeners.clear();
  }
}
