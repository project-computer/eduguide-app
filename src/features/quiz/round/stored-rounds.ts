/**
 * Pending true/false rounds, persisted per student and quiz.
 *
 * Ported from the web client's `round/stored-rounds.ts`. The web version uses
 * `localStorage`; on mobile the default store is `expo-sqlite/kv-store`, loaded
 * lazily so the pure helpers can be tested in Node with an injected store.
 */

import type { AttemptInput } from '../types';

const PREFIX = 'eduguide:true-false-round:';
export const FORGET_AFTER_MS = 7 * 24 * 60 * 60 * 1000;

export interface Round {
  sessionId: string;
  quizId: string;
  answers: AttemptInput[];
  timeSpentSeconds: number;
  finished: boolean;
}

interface StoredRound extends Round {
  storedAt: number;
}

export interface RoundStore {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem: (key: string) => void;
  keys: () => string[];
}

type KeyValueStore = {
  getItemSync: (key: string) => string | null;
  setItemSync: (key: string, value: string) => void;
  removeItemSync: (key: string) => boolean;
  getAllKeysSync: () => string[];
};

const kvStore = (): KeyValueStore => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const mod = require('expo-sqlite/kv-store') as { default: KeyValueStore };
  return mod.default;
};

const defaultStore = (): RoundStore => ({
  getItem: (key) => kvStore().getItemSync(key),
  setItem: (key, value) => kvStore().setItemSync(key, value),
  removeItem: (key) => {
    kvStore().removeItemSync(key);
  },
  keys: () => kvStore().getAllKeysSync(),
});

let storeOverride: RoundStore | null = null;

export const setRoundStoreForTests = (store: RoundStore | null): void => {
  storeOverride = store;
};

const store = (): RoundStore => storeOverride ?? defaultStore();

export const roundKey = (studentId: string, quizId: string): string =>
  `${PREFIX}${studentId}:${quizId}`;

function readKey(key: string, now: number, s: RoundStore): StoredRound | null {
  try {
    const raw = s.getItem(key);
    if (raw === null) return null;
    const round = JSON.parse(raw) as StoredRound | null;
    if (!round || !Array.isArray(round.answers)) return null;
    return now - round.storedAt > FORGET_AFTER_MS ? null : round;
  } catch {
    return null;
  }
}

function keysStartingWith(prefix: string, s: RoundStore): string[] {
  try {
    return s.keys().filter((key) => key.startsWith(prefix));
  } catch {
    return [];
  }
}

function forgetOldRounds(now: number, s: RoundStore): void {
  for (const key of keysStartingWith(PREFIX, s)) {
    if (!readKey(key, now, s)) s.removeItem(key);
  }
}

export const readRound = (
  studentId: string,
  quizId: string,
  now: number = Date.now(),
): Round | null => {
  const stored = readKey(roundKey(studentId, quizId), now, store());
  if (!stored) return null;
  const { storedAt: _storedAt, ...round } = stored;
  return round;
};

export const finishedRounds = (studentId: string, now: number = Date.now()): Round[] => {
  const s = store();
  return keysStartingWith(`${PREFIX}${studentId}:`, s).flatMap((key) => {
    const stored = readKey(key, now, s);
    if (!stored?.finished) return [];
    const { storedAt: _storedAt, ...round } = stored;
    return [round];
  });
};

export function writeRound(
  studentId: string,
  round: Round,
  now: number = Date.now(),
): void {
  try {
    const s = store();
    forgetOldRounds(now, s);
    const stored: StoredRound = { ...round, storedAt: now };
    s.setItem(roundKey(studentId, round.quizId), JSON.stringify(stored));
  } catch {
    // Storage is best-effort; the round still lives in memory.
  }
}

export function forgetRound(
  studentId: string,
  round: Pick<Round, 'quizId' | 'sessionId'>,
): void {
  try {
    const s = store();
    const key = roundKey(studentId, round.quizId);
    const stored = readKey(key, Date.now(), s);
    if (stored?.sessionId !== round.sessionId) return;
    s.removeItem(key);
  } catch {
    // ignore storage failures
  }
}
