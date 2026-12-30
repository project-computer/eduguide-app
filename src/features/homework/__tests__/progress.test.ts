import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  countByStatus,
  deriveCurrent,
  deriveProgress,
  effectiveRounds,
  initItems,
  initStatuses,
  overlayServerItems,
} from '../progress';
import type { HomeworkProgressItem } from '../types';

const serverItem = (over: Partial<HomeworkProgressItem>): HomeworkProgressItem => ({
  questionIndex: 0,
  status: 'todo',
  rounds: 0,
  solutionOpenedAt: '',
  updatedAt: '',
  ...over,
});

test('init helpers create the requested number of todo items', () => {
  assert.deepEqual(initStatuses(3), ['todo', 'todo', 'todo']);
  assert.deepEqual(initStatuses(0), []);
  assert.deepEqual(initStatuses(-1), []);
  assert.equal(initItems(2).length, 2);
  assert.deepEqual(initItems(2)[1], { index: 1, status: 'todo', rounds: 0 });
});

test('overlayServerItems applies valid entries only and keeps defaults for the rest', () => {
  const items = overlayServerItems(3, [
    serverItem({ questionIndex: 0, status: 'written', rounds: 2 }),
    serverItem({ questionIndex: 1, status: 'solution', rounds: 1 }),
    serverItem({ questionIndex: 9, status: 'written', rounds: 1 }),
    serverItem({ questionIndex: 2, status: 'nonsense' as HomeworkProgressItem['status'] }),
  ]);

  assert.equal(items.length, 3);
  assert.equal(items[0].status, 'written');
  assert.equal(items[0].rounds, 2);
  assert.equal(items[1].status, 'solution');
  assert.equal(items[2].status, 'todo');
  assert.equal(overlayServerItems(2, undefined)[0].status, 'todo');
});

test('progress helpers derive done counts, current index and status counts', () => {
  const items = overlayServerItems(4, [
    serverItem({ questionIndex: 0, status: 'written', rounds: 1 }),
    serverItem({ questionIndex: 1, status: 'self' }),
    serverItem({ questionIndex: 3, status: 'written', rounds: 2 }),
  ]);

  assert.deepEqual(deriveProgress(items), { done: 2, total: 4 });
  assert.equal(deriveCurrent(items), 1);
  assert.equal(countByStatus(items, 'written'), 2);
  assert.equal(countByStatus(items, 'self'), 1);
  assert.equal(deriveCurrent([]), null);
  assert.deepEqual(deriveProgress([]), { done: 0, total: 0 });
});

test('effectiveRounds opens the first rewrite round when the solution is viewed', () => {
  assert.equal(effectiveRounds(0, 'solution'), 1);
  assert.equal(effectiveRounds(2, 'solution'), 2);
  assert.equal(effectiveRounds(0, 'self'), 0);
  assert.equal(effectiveRounds(0, 'written', 3), 3);
});
