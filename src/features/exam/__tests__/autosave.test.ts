import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';

import { ApiError } from '@/features/learning/api/client';

import {
  AnswerAutosave,
  finishExamAutosave,
  MAX_WAIT_MS,
  openExamAutosave,
  REQUEST_TIMEOUT_MS,
  SAVE_DELAY_MS,
  type AutosaveStatus,
} from '@/features/exam/autosave';
import type { ExamAnswerInput } from '@/features/exam/types';

const answer = (questionId: string, studentAnswer: string): ExamAnswerInput => ({
  questionId,
  studentAnswer,
  timeSpentSeconds: 0,
});
const answers = (record: Record<string, string>): ExamAnswerInput[] =>
  Object.entries(record).map(([q, a]) => answer(q, a));

class FakeServer {
  stored: Record<string, string> = {};
  requests: Record<string, string>[] = [];
  replyAfterMs: number[] = [];
  failWith: Error | null = null;

  send = (batch: ExamAnswerInput[], signal: AbortSignal) => {
    const sent = Object.fromEntries(batch.map((a) => [a.questionId, a.studentAnswer]));
    this.requests.push(sent);
    const { failWith } = this;
    return new Promise<void>((resolve, reject) => {
      const arrival = setTimeout(() => {
        if (failWith) return reject(failWith);
        Object.assign(this.stored, sent);
        resolve();
      }, this.replyAfterMs.shift() ?? 10);
      signal.addEventListener('abort', () => {
        clearTimeout(arrival);
        reject(new DOMException('aborted', 'AbortError'));
      });
    });
  };
}

const flush = (): Promise<void> => new Promise((resolve) => setImmediate(resolve));

function setup(t: TestContext) {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 0 });
  const server = new FakeServer();
  let kept: ExamAnswerInput[] = [];
  const stopped: number[] = [];
  const start = (onServer: Record<string, string> = {}): AnswerAutosave =>
    new AnswerAutosave('att-1', answers(onServer), {
      send: server.send,
      keepUnsaved: (a) => {
        kept = a;
      },
      onStopped: () => {
        stopped.push(1);
      },
    });
  const pass = async (ms: number, step = 25): Promise<void> => {
    let remaining = ms;
    while (remaining > 0) {
      const d = Math.min(step, remaining);
      t.mock.timers.tick(d);
      remaining -= d;
      await flush();
      await flush();
    }
  };
  return {
    server,
    start,
    pass,
    kept: () => kept,
    stopped: () => stopped.length,
    setKept: (a: ExamAnswerInput[]) => {
      kept = a;
    },
  };
}

test('a burst of taps is one request, and nothing is sent while answers stay the same', async (t) => {
  const { server, start, pass } = setup(t);
  const autosave = start();
  autosave.update(answers({ q1: 'A' }));
  await pass(300);
  autosave.update(answers({ q1: 'B' }));
  await pass(SAVE_DELAY_MS + 50);
  assert.deepEqual(server.requests, [{ q1: 'B' }]);
  await pass(60_000);
  autosave.update(answers({ q1: 'B' }));
  await pass(60_000);
  assert.equal(server.requests.length, 1);
  assert.equal(autosave.getStatus(), 'saved');
});

test('answers the server already holds are not sent again', async (t) => {
  const { server, start, pass } = setup(t);
  const autosave = start({ q1: 'A' });
  autosave.update(answers({ q1: 'A' }));
  await pass(60_000);
  assert.equal(server.requests.length, 0);
  assert.equal(autosave.getStatus(), 'saved');
});

test('a slow first request can never overwrite the newer answer: one request at a time', async (t) => {
  const { server, start, pass, kept } = setup(t);
  server.replyAfterMs = [4000, 10];
  const autosave = start();
  autosave.update(answers({ q1: 'old' }));
  await pass(SAVE_DELAY_MS);
  autosave.update(answers({ q1: 'new' }));
  await pass(SAVE_DELAY_MS + 500);
  assert.deepEqual(server.requests, [{ q1: 'old' }]);
  await pass(4000);
  assert.deepEqual(server.requests, [{ q1: 'old' }, { q1: 'new' }]);
  assert.deepEqual(server.stored, { q1: 'new' });
  assert.deepEqual(kept(), []);
});

test('changing back to the saved answer while another one is on its way still ends right', async (t) => {
  const { server, start, pass } = setup(t);
  server.replyAfterMs = [3000];
  const autosave = start({ q1: 'A' });
  autosave.update(answers({ q1: 'B' }));
  await pass(SAVE_DELAY_MS);
  autosave.update(answers({ q1: 'A' }));
  await pass(5000);
  assert.deepEqual(server.stored, { q1: 'A' });
});

test('tapping on and on does not put the save off beyond the longest wait', async (t) => {
  const { server, start, pass } = setup(t);
  const autosave = start();
  for (let ms = 0; ms < MAX_WAIT_MS + 500; ms += 500) {
    autosave.update(answers({ q1: `after ${ms} ms` }));
    await pass(500);
  }
  assert.ok(server.requests.length >= 1);
});

test('offline: retries less and less often, keeps the device copy, recovers when online', async (t) => {
  const { server, start, pass, kept } = setup(t);
  server.failWith = new TypeError('offline');
  const autosave = start();
  autosave.update(answers({ q1: 'A' }));
  await pass(SAVE_DELAY_MS + 50);
  assert.equal(autosave.getStatus(), 'error');
  assert.deepEqual(kept(), answers({ q1: 'A' }));
  await pass(60_000);
  assert.ok(server.requests.length >= 4, `requests: ${server.requests.length}`);
  assert.ok(server.requests.length <= 8, `requests: ${server.requests.length}`);
  server.failWith = null;
  await pass(15_000);
  assert.deepEqual(server.stored, { q1: 'A' });
  assert.deepEqual(kept(), []);
  assert.equal(autosave.getStatus(), 'saved');
});

test('the network is back: retryNow sends at once with what was answered meanwhile', async (t) => {
  const { server, start, pass } = setup(t);
  server.failWith = new TypeError('offline');
  const autosave = start();
  autosave.update(answers({ q1: 'A' }));
  await pass(30_000);
  autosave.update(answers({ q1: 'A', q2: 'C' }));
  server.failWith = null;
  autosave.retryNow();
  await pass(20);
  assert.deepEqual(server.stored, { q1: 'A', q2: 'C' });
});

test('an answer taken back after a failed save does not stop later answers from saving', async (t) => {
  const { server, start, pass } = setup(t);
  server.failWith = new TypeError('offline');
  const autosave = start();
  autosave.update(answers({ q1: 'A' }));
  await pass(SAVE_DELAY_MS + 50);
  autosave.update([]);
  server.failWith = null;
  autosave.update(answers({ q2: 'B' }));
  await pass(SAVE_DELAY_MS + 50);
  assert.deepEqual(server.stored, { q2: 'B' });
});

test('a request that never ends is given up and sent again', async (t) => {
  const { server, start, pass } = setup(t);
  server.replyAfterMs = [10 * 60_000];
  const autosave = start();
  autosave.update(answers({ q1: 'A' }));
  await pass(SAVE_DELAY_MS + REQUEST_TIMEOUT_MS + 5000);
  assert.deepEqual(server.stored, { q1: 'A' });
});

test('app suspended: sends the newest at once in place of a request still on its way', async (t) => {
  const { server, start, pass } = setup(t);
  server.replyAfterMs = [4000, 10];
  const autosave = start();
  autosave.update(answers({ q1: 'old' }));
  await pass(SAVE_DELAY_MS);
  autosave.update(answers({ q1: 'new', q2: 'C' }));
  autosave.saveBeforeSuspend();
  await pass(20);
  assert.deepEqual(server.stored, { q1: 'new', q2: 'C' });
  await pass(10_000);
  assert.deepEqual(server.stored, { q1: 'new', q2: 'C' });
  assert.equal(server.requests.length, 2);
});

test('app suspended with everything already on its way: no second request', async (t) => {
  const { server, start, pass } = setup(t);
  server.replyAfterMs = [500];
  const autosave = start();
  autosave.update(answers({ q1: 'A' }));
  await pass(SAVE_DELAY_MS);
  autosave.saveBeforeSuspend();
  autosave.saveBeforeSuspend();
  await pass(1000);
  assert.equal(server.requests.length, 1);
});

test('409 (time up or handed in): stops for good and forgets the device copy', async (t) => {
  const { server, start, pass, kept, stopped } = setup(t);
  server.failWith = new ApiError({ status: 409, code: 'http_error', message: 'time is up' });
  const autosave = start();
  autosave.update(answers({ q1: 'A' }));
  await pass(5 * 60_000);
  autosave.update(answers({ q1: 'B' }));
  autosave.retryNow();
  await pass(5 * 60_000);
  assert.equal(server.requests.length, 1);
  assert.equal(autosave.getStatus(), 'closed');
  assert.deepEqual(kept(), []);
  assert.equal(stopped(), 1);
});

test('403 (not this student) stops without deleting the device copy', async (t) => {
  const { server, start, pass, kept, stopped } = setup(t);
  server.failWith = new ApiError({ status: 403, code: 'forbidden', message: 'nope' });
  const autosave = start();
  autosave.update(answers({ q1: 'A' }));
  await pass(SAVE_DELAY_MS + 100);
  assert.equal(autosave.getStatus(), 'closed');
  assert.deepEqual(kept(), answers({ q1: 'A' }));
  assert.equal(stopped(), 1);
});

test('a passing server error is not the end', async (t) => {
  const { server, start, pass } = setup(t);
  server.failWith = new ApiError({ status: 404, code: 'not_found', message: 'hiccup' });
  const autosave = start();
  autosave.update(answers({ q1: 'A' }));
  await pass(SAVE_DELAY_MS + 100);
  server.failWith = null;
  await pass(3000);
  assert.deepEqual(server.stored, { q1: 'A' });
});

test('leaving the page while offline stops trying and keeps the copy on the device', async (t) => {
  const { server, start, pass, kept, stopped } = setup(t);
  server.failWith = new TypeError('offline');
  const autosave = start();
  autosave.update(answers({ q1: 'A' }));
  autosave.leavePage();
  await pass(60_000);
  assert.equal(server.requests.length, 1);
  assert.deepEqual(kept(), answers({ q1: 'A' }));
  assert.equal(stopped(), 1);
});

test('flush sends pending answers at once and resolves when acknowledged', async (t) => {
  const { server, start, pass } = setup(t);
  const autosave = start();
  autosave.update(answers({ q1: 'A' }));
  let flushed = false;
  const promise = autosave.flush(4000).then(() => {
    flushed = true;
  });
  await pass(20);
  assert.deepEqual(server.stored, { q1: 'A' });
  assert.equal(flushed, true);
  await promise;
});

test('flush gives up after its cap when the network is down', async (t) => {
  const { server, start, pass } = setup(t);
  server.failWith = new TypeError('offline');
  const autosave = start();
  autosave.update(answers({ q1: 'A' }));
  const order: string[] = [];
  void autosave.flush(4000).then(() => order.push('flush'));
  await pass(3900);
  assert.deepEqual(order, []);
  await pass(200);
  assert.deepEqual(order, ['flush']);
});

test('openExamAutosave reuses the running autosave and finish closes + forgets', async (t) => {
  const { server, pass } = setup(t);
  const keptList: ExamAnswerInput[] = [];
  const ports = {
    send: server.send,
    keepUnsaved: (a: ExamAnswerInput[]) => {
      keptList.length = 0;
      keptList.push(...a);
    },
  };
  const first = openExamAutosave({ attemptId: 'att-9', savedAnswers: [], ...ports });
  const second = openExamAutosave({ attemptId: 'att-9', savedAnswers: [], ...ports });
  assert.equal(first, second);
  first.update(answers({ q1: 'A' }));
  await pass(SAVE_DELAY_MS + 50);
  assert.deepEqual(server.stored, { q1: 'A' });
  assert.equal(keptList.length, 0);
  finishExamAutosave('att-9');
  const closed: AutosaveStatus = first.getStatus();
  assert.equal(closed, 'closed');
  assert.deepEqual(keptList, []);
  // After finishing, the next open starts a fresh autosave.
  const third = openExamAutosave({ attemptId: 'att-9', savedAnswers: [], ...ports });
  assert.notEqual(third, first);
  assert.equal(third.getStatus(), 'saved');
  finishExamAutosave('att-9');
});
