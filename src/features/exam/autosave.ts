/**
 * Answer autosave, ported from the web client's
 * `autosave/answer-autosave.ts` + `autosave/exam-autosave.ts`.
 *
 * - Changes are debounced 1000 ms after the last change, at most 5000 ms
 *   after the first unsaved change.
 * - One request at a time; whatever is still unsaved goes out afterwards.
 * - Failures retry after 2s, 4s, 8s, 15s, 15s, ... and keep the device copy.
 * - 409 (time up or handed in) closes the autosave and forgets the copy.
 * - 403 (not this student's attempt) or leaving the page while offline stops.
 */

import { ApiError } from '@/features/learning/api/client';

import type { ExamAnswerInput } from './types';

export const SAVE_DELAY_MS = 1000;
export const MAX_WAIT_MS = 5000;
export const REQUEST_TIMEOUT_MS = 15_000;
export const RETRY_DELAYS_MS = [2000, 4000, 8000, 15_000];

export type AutosaveStatus = 'saved' | 'saving' | 'error' | 'closed';

export interface AutosavePorts {
  send: (answers: ExamAnswerInput[], signal: AbortSignal) => Promise<void>;
  keepUnsaved: (answers: ExamAnswerInput[]) => void;
  onStopped: () => void;
}

interface SaveRequest {
  answers: ExamAnswerInput[];
  controller: AbortController;
}

const TIME_IS_UP_OR_HANDED_IN = 409;
const NOT_THIS_STUDENTS_ATTEMPT = 403;

function statusOf(err: unknown): number | null {
  return err instanceof ApiError ? err.status : null;
}

const sameAnswers = (a: ExamAnswerInput[], b: ExamAnswerInput[]): boolean =>
  a.length === b.length &&
  a.every((x, i) => x.questionId === b[i].questionId && x.studentAnswer === b[i].studentAnswer);

export class AnswerAutosave {
  private answers: ExamAnswerInput[];
  private readonly acknowledged: Map<string, string>;
  private request: SaveRequest | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private unsavedSince: number | null = null;
  private failures = 0;
  private sendAfterRequest = false;
  private pageLeft = false;
  private status: AutosaveStatus = 'saved';
  private readonly listeners = new Set<() => void>();

  constructor(
    readonly attemptId: string,
    answersOnServer: ExamAnswerInput[],
    private readonly ports: AutosavePorts,
  ) {
    this.answers = answersOnServer;
    this.acknowledged = new Map(answersOnServer.map((a) => [a.questionId, a.studentAnswer]));
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };

  getStatus = (): AutosaveStatus => this.status;

  update(answers: Iterable<ExamAnswerInput>): void {
    if (this.status === 'closed') return;
    this.answers = [...answers];
    const unsaved = this.unsaved();
    this.ports.keepUnsaved(unsaved);
    if (unsaved.length === 0) {
      this.clearTimer();
      this.unsavedSince = null;
      this.failures = 0;
      this.setStatus('saved');
      return;
    }
    this.unsavedSince ??= Date.now();
    if (this.failures > 0) return;
    this.setStatus('saving');
    this.scheduleAfterLastChange();
  }

  retryNow = (): void => {
    if (this.failures > 0 && !this.request) void this.sendUnsaved();
  };

  saveBeforeSuspend = (): void => {
    if (this.status === 'closed') return;
    const unsaved = this.unsaved();
    if (unsaved.length === 0 || (this.request && sameAnswers(this.request.answers, unsaved))) return;
    this.abandonRequest();
    void this.sendUnsaved();
  };

  returnToPage(): void {
    this.pageLeft = false;
  }

  leavePage(): void {
    this.pageLeft = true;
    this.saveBeforeSuspend();
    this.stopIfIdle();
  }

  close(): void {
    this.abandonRequest();
    this.clearTimer();
    this.ports.keepUnsaved([]);
    this.stop();
  }

  /**
   * Waits until everything is acknowledged (or the autosave stops), then
   * sends what is left right away. Never waits longer than `maxWaitMs`.
   */
  flush(maxWaitMs: number = 4000): Promise<void> {
    if (this.status === 'closed') return Promise.resolve();
    if (this.unsaved().length === 0) return Promise.resolve();
    if (!this.request) void this.sendUnsaved();
    return new Promise((resolve) => {
      let done = false;
      const finish = (): void => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        unsubscribe();
        resolve();
      };
      const check = (): void => {
        if (this.status === 'closed' || this.unsaved().length === 0) finish();
      };
      const unsubscribe = this.subscribe(check);
      const timer = setTimeout(finish, maxWaitMs);
      check();
    });
  }

  private stop(): void {
    this.clearTimer();
    this.setStatus('closed');
    this.ports.onStopped();
  }

  private stopIfIdle(): void {
    if (this.pageLeft && !this.request && this.status !== 'closed') this.stop();
  }

  private unsaved(): ExamAnswerInput[] {
    return this.answers.filter((a) => this.acknowledged.get(a.questionId) !== a.studentAnswer);
  }

  private setStatus(status: AutosaveStatus): void {
    if (this.status === status) return;
    this.status = status;
    for (const listener of this.listeners) listener();
  }

  private clearTimer(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
  }

  private sendIn(delay: number): void {
    this.clearTimer();
    this.timer = setTimeout(() => void this.sendUnsaved(), delay);
  }

  private scheduleAfterLastChange(): void {
    const waited = Date.now() - (this.unsavedSince ?? Date.now());
    this.sendIn(Math.max(0, Math.min(SAVE_DELAY_MS, MAX_WAIT_MS - waited)));
  }

  private abandonRequest(): void {
    this.request?.controller.abort();
    this.request = null;
  }

  private async sendUnsaved(): Promise<void> {
    this.clearTimer();
    if (this.request) {
      this.sendAfterRequest = true;
      return;
    }
    const answers = this.unsaved();
    if (this.status === 'closed' || answers.length === 0) return;

    this.sendAfterRequest = false;
    this.unsavedSince = null;
    const request: SaveRequest = { answers, controller: new AbortController() };
    this.request = request;
    for (const a of answers) this.acknowledged.delete(a.questionId);
    const timeout = setTimeout(() => request.controller.abort(), REQUEST_TIMEOUT_MS);
    let error: unknown = null;
    try {
      await this.ports.send(answers, request.controller.signal);
    } catch (err) {
      error = err ?? new Error('save failed');
    } finally {
      clearTimeout(timeout);
    }

    if (this.request !== request) return;
    this.request = null;
    if (error) this.onFailed(error);
    else this.onAcknowledged(answers);
  }

  private onAcknowledged(answers: ExamAnswerInput[]): void {
    this.failures = 0;
    for (const a of answers) this.acknowledged.set(a.questionId, a.studentAnswer);
    const unsaved = this.unsaved();
    this.ports.keepUnsaved(unsaved);
    if (unsaved.length === 0) {
      this.clearTimer();
      this.unsavedSince = null;
      this.setStatus('saved');
    } else {
      this.setStatus('saving');
      if (this.sendAfterRequest || this.pageLeft) void this.sendUnsaved();
      else if (!this.timer) this.scheduleAfterLastChange();
    }
    this.stopIfIdle();
  }

  private onFailed(error: unknown): void {
    if (statusOf(error) === TIME_IS_UP_OR_HANDED_IN) return this.close();
    if (this.pageLeft || statusOf(error) === NOT_THIS_STUDENTS_ATTEMPT) return this.stop();
    this.setStatus('error');
    this.sendIn(RETRY_DELAYS_MS[Math.min(this.failures, RETRY_DELAYS_MS.length - 1)]);
    this.failures += 1;
  }
}

export interface OpenExamAutosaveOptions {
  attemptId: string;
  /** Account that owns the running autosave; keeps instances separate on account switches. */
  owner?: string;
  savedAnswers?: ExamAnswerInput[];
  send: (answers: ExamAnswerInput[], signal: AbortSignal) => Promise<void>;
  keepUnsaved: (answers: ExamAnswerInput[]) => void;
}

const running = new Map<string, AnswerAutosave>();
const runningKey = (owner: string | undefined, attemptId: string): string =>
  `${owner ?? ''}\u0000${attemptId}`;

/**
 * One autosave per owner + attempt while the attempt is alive. Re-opening the
 * same attempt (coming back to the screen) resumes the running one.
 */
export function openExamAutosave(options: OpenExamAutosaveOptions): AnswerAutosave {
  const key = runningKey(options.owner, options.attemptId);
  const current = running.get(key);
  if (current) {
    current.returnToPage();
    return current;
  }
  const autosave = new AnswerAutosave(options.attemptId, options.savedAnswers ?? [], {
    send: options.send,
    keepUnsaved: options.keepUnsaved,
    onStopped: () => {
      if (running.get(key) === autosave) running.delete(key);
    },
  });
  running.set(key, autosave);
  return autosave;
}

/** Stops the autosave for good; closing also forgets the device copy. */
export function finishExamAutosave(attemptId: string): void {
  const suffix = `\u0000${attemptId}`;
  for (const [key, autosave] of running) {
    if (!key.endsWith(suffix)) continue;
    running.delete(key);
    autosave.close();
  }
}
