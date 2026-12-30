/**
 * Device copy of answers that have not reached the server yet.
 *
 * Ported from the web client's `autosave/unsaved-answers.ts`: entries are
 * scoped per student + attempt, older than seven days are forgotten, and an
 * empty answer list removes the entry. Storage is `expo-sqlite/kv-store`
 * (AsyncStorage-compatible), imported lazily so unit tests never touch it.
 */

import type { ExamAnswerInput } from './types';

export const UNSAVED_PREFIX = 'eduguide:unsaved-answers:';
export const FORGET_AFTER_MS = 7 * 24 * 60 * 60 * 1000;

export type KeyValueStorage = {
  getItem: (key: string) => Promise<string | null>;
  setItem: (key: string, value: string) => Promise<void>;
  removeItem: (key: string) => Promise<void>;
  getAllKeys: () => Promise<readonly string[]>;
};

export type StorageLoader = () => Promise<KeyValueStorage>;

let cachedStorage: Promise<KeyValueStorage> | null = null;

export const loadKvStorage: StorageLoader = () => {
  if (cachedStorage === null) {
    cachedStorage = import('expo-sqlite/kv-store')
      .then((mod) => mod.default as unknown as KeyValueStorage)
      .catch((error: unknown) => {
        cachedStorage = null;
        throw error;
      });
  }
  return cachedStorage;
};

interface Entry {
  storedAt: number;
  answers: ExamAnswerInput[];
}

const parseEntry = (raw: string | null): Entry | null => {
  if (raw === null) return null;
  try {
    const value = JSON.parse(raw) as unknown;
    if (typeof value !== 'object' || value === null) return null;
    const record = value as Record<string, unknown>;
    if (typeof record.storedAt !== 'number' || !Array.isArray(record.answers)) return null;
    const answers: ExamAnswerInput[] = [];
    for (const item of record.answers) {
      if (typeof item !== 'object' || item === null) continue;
      const a = item as Record<string, unknown>;
      if (typeof a.questionId !== 'string' || typeof a.studentAnswer !== 'string') continue;
      answers.push({
        questionId: a.questionId,
        studentAnswer: a.studentAnswer,
        timeSpentSeconds: typeof a.timeSpentSeconds === 'number' ? a.timeSpentSeconds : 0,
      });
    }
    return { storedAt: record.storedAt, answers };
  } catch {
    return null;
  }
};

const entryKey = (studentId: string, attemptId: string): string =>
  `${UNSAVED_PREFIX}${studentId}:${attemptId}`;

async function forgetOldEntries(
  storage: KeyValueStorage,
  now: number,
): Promise<void> {
  const keys = (await storage.getAllKeys()).filter((key) => key.startsWith(UNSAVED_PREFIX));
  for (const key of keys) {
    let storedAt = 0;
    try {
      storedAt = parseEntry(await storage.getItem(key))?.storedAt ?? 0;
    } catch {
      storedAt = 0;
    }
    if (now - storedAt > FORGET_AFTER_MS) {
      try {
        await storage.removeItem(key);
      } catch {
        // Best effort: an entry we cannot delete is simply read again later.
      }
    }
  }
}

export async function readUnsavedAnswers(
  studentId: string | null,
  load: StorageLoader = loadKvStorage,
  now: number = Date.now(),
): Promise<Map<string, ExamAnswerInput[]>> {
  const byAttempt = new Map<string, ExamAnswerInput[]>();
  if (!studentId) return byAttempt;
  const prefix = `${UNSAVED_PREFIX}${studentId}:`;
  try {
    const storage = await load();
    const keys = (await storage.getAllKeys()).filter(
      (key) => key.startsWith(prefix) && key.length > prefix.length,
    );
    for (const key of keys) {
      const entry = parseEntry(await storage.getItem(key));
      if (entry === null) continue;
      if (now - entry.storedAt > FORGET_AFTER_MS) continue;
      if (entry.answers.length === 0) continue;
      byAttempt.set(key.slice(prefix.length), entry.answers);
    }
  } catch {
    return byAttempt;
  }
  return byAttempt;
}

export async function writeUnsavedAnswers(
  studentId: string | null,
  attemptId: string,
  answers: readonly ExamAnswerInput[],
  load: StorageLoader = loadKvStorage,
  now: number = Date.now(),
  sweepExpired: boolean = true,
): Promise<void> {
  if (!studentId) return;
  try {
    const storage = await load();
    const key = entryKey(studentId, attemptId);
    if (answers.length === 0) {
      await storage.removeItem(key);
      return;
    }
    if (sweepExpired) await forgetOldEntries(storage, now);
    const entry: Entry = {
      storedAt: now,
      answers: answers.map((a) => ({
        questionId: a.questionId,
        studentAnswer: a.studentAnswer,
        timeSpentSeconds: a.timeSpentSeconds,
      })),
    };
    await storage.setItem(key, JSON.stringify(entry));
  } catch {
    // Local persistence is a safety net; a failed write must not break answering.
  }
}

export type UnsavedAnswersWriter = {
  /** Queues a write; writes land in call order so an older snapshot can never win. */
  write: (attemptId: string, answers: readonly ExamAnswerInput[]) => void;
  flush: () => Promise<void>;
};

export const createUnsavedAnswersWriter = (
  studentId: string | null,
  load: StorageLoader = loadKvStorage,
  now: () => number = Date.now,
): UnsavedAnswersWriter => {
  let chain: Promise<void> = Promise.resolve();
  let swept = false;
  return {
    write: (attemptId, answers) => {
      if (!studentId) return;
      const snapshot = answers.map((a) => ({ ...a }));
      const sweep = !swept;
      swept = true;
      chain = chain
        .then(() => writeUnsavedAnswers(studentId, attemptId, snapshot, load, now(), sweep))
        .catch(() => undefined);
    },
    flush: () => chain,
  };
};

const writers = new Map<string, UnsavedAnswersWriter>();

/** One serialized writer per student for the lifetime of the process. */
export const unsavedAnswersWriterFor = (studentId: string | null): UnsavedAnswersWriter => {
  if (!studentId) return createUnsavedAnswersWriter(null);
  let writer = writers.get(studentId);
  if (!writer) {
    writer = createUnsavedAnswersWriter(studentId);
    writers.set(studentId, writer);
  }
  return writer;
};

export type UnsavedAnswersSource = {
  read: (attemptId: string) => Promise<ExamAnswerInput[] | undefined>;
};

export const createUnsavedAnswersSource = (
  studentId: string | null,
  load: StorageLoader = loadKvStorage,
): UnsavedAnswersSource => ({
  read: async (attemptId) => {
    try {
      const all = await readUnsavedAnswers(studentId, load);
      const answers = all.get(attemptId);
      return answers && answers.length > 0 ? answers : undefined;
    } catch {
      return undefined;
    }
  },
});
