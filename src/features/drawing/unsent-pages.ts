/**
 * Local backup of handwritten pages that have not been confirmed by the server.
 *
 * Web port: the browser's IndexedDB store ("eduguide-handwriting" / "pages")
 * becomes one expo-sqlite key-value entry per scope key. Rows older than
 * seven days are forgotten. The kv-store import is lazy so this module stays
 * loadable under node:test, and the pure row helpers are exported for tests.
 */

export const UNSENT_FORGET_AFTER_MS = 7 * 24 * 60 * 60 * 1000;

export const UNSENT_KEY_PREFIX = 'eduguide.drawing.unsent.v1:';

export interface UnsentPage {
  questionId: string;
  revision: number;
  /** Every revision under which the server may hold this device's own page; any other one is another device's. */
  ownRevisions: number[];
  stamp: string;
  document: string;
}

export interface UnsentPages {
  read: () => Promise<UnsentPage[]>;
  write: (page: UnsentPage) => void;
  /** Without a stamp the page goes whatever is in it; with one, only if nothing newer was put there since. */
  remove: (questionId: string, stamp?: string) => void;
}

export interface UnsentPageRow extends UnsentPage {
  storedAt: number;
}

export interface UnsentPagesStorage {
  getItem: (key: string) => Promise<string | null>;
  setItem: (key: string, value: string) => Promise<void>;
}

export const unsentKey = (scopeKey: string): string => `${UNSENT_KEY_PREFIX}${scopeKey}`;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isFiniteNumber = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value);

/** Validates stored rows and drops unreadable or expired ones. */
export function parseUnsentRows(
  raw: string | null | undefined,
  now: number,
  forgetAfterMs: number = UNSENT_FORGET_AFTER_MS,
): UnsentPageRow[] {
  if (!raw) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) return [];
  const rows: UnsentPageRow[] = [];
  for (const entry of parsed) {
    if (!isRecord(entry)) continue;
    const { questionId, revision, ownRevisions, stamp, document, storedAt } = entry;
    if (
      typeof questionId !== 'string' ||
      questionId.length === 0 ||
      !isFiniteNumber(revision) ||
      !Array.isArray(ownRevisions) ||
      !ownRevisions.every(isFiniteNumber) ||
      typeof stamp !== 'string' ||
      typeof document !== 'string' ||
      !isFiniteNumber(storedAt)
    ) {
      continue;
    }
    if (now - storedAt > forgetAfterMs) continue;
    rows.push({
      questionId,
      revision,
      ownRevisions: [...ownRevisions],
      stamp,
      document,
      storedAt,
    });
  }
  return rows;
}

/** Replaces the row for the page's question and stamps it with `now`. */
export function upsertUnsentRow(
  rows: readonly UnsentPageRow[],
  page: UnsentPage,
  now: number,
): UnsentPageRow[] {
  const next: UnsentPageRow = {
    questionId: page.questionId,
    revision: page.revision,
    ownRevisions: [...page.ownRevisions],
    stamp: page.stamp,
    document: page.document,
    storedAt: now,
  };
  const index = rows.findIndex((row) => row.questionId === page.questionId);
  if (index === -1) return [...rows, next];
  const copy = [...rows];
  copy[index] = next;
  return copy;
}

/** Removes a question's row. With a stamp, only if that exact backup is still stored. */
export function removeUnsentRow(
  rows: readonly UnsentPageRow[],
  questionId: string,
  stamp?: string,
): UnsentPageRow[] {
  return rows.filter(
    (row) => !(row.questionId === questionId && (stamp === undefined || row.stamp === stamp)),
  );
}

export function rowsToPages(rows: readonly UnsentPageRow[]): UnsentPage[] {
  return rows.map(({ questionId, revision, ownRevisions, stamp, document }) => ({
    questionId,
    revision,
    ownRevisions: [...ownRevisions],
    stamp,
    document,
  }));
}

/** Builds an UnsentPages over an injectable async key-value store. */
export function createUnsentPages(
  storage: UnsentPagesStorage,
  scopeKey: string,
  now: () => number = Date.now,
): UnsentPages {
  const key = unsentKey(scopeKey);
  let queue: Promise<void> = Promise.resolve();

  const readRows = async (at: number): Promise<UnsentPageRow[]> => {
    try {
      return parseUnsentRows(await storage.getItem(key), at);
    } catch {
      return [];
    }
  };

  const mutate = (change: (rows: UnsentPageRow[], at: number) => UnsentPageRow[]) => {
    queue = queue
      .then(async () => {
        const at = now();
        const rows = await readRows(at);
        await storage.setItem(key, JSON.stringify(change(rows, at)));
      })
      .catch(() => undefined);
  };

  return {
    read: async () => {
      await queue;
      return rowsToPages(await readRows(now()));
    },
    write: (page) => {
      mutate((rows, at) => upsertUnsentRow(rows, page, at));
    },
    remove: (questionId, stamp) => {
      mutate((rows) => removeUnsentRow(rows, questionId, stamp));
    },
  };
}

async function kvGet(key: string): Promise<string | null> {
  const store = await import('expo-sqlite/kv-store');
  return (await store.default.getItemAsync(key)) ?? null;
}

async function kvSet(key: string, value: string): Promise<void> {
  const store = await import('expo-sqlite/kv-store');
  await store.default.setItemAsync(key, value);
}

const kvStorage: UnsentPagesStorage = { getItem: kvGet, setItem: kvSet };

/** Backup store for one attempt scope (the app uses `attempt:${attemptId}`). */
export function unsentPagesOf(scopeKey: string): UnsentPages {
  return createUnsentPages(kvStorage, scopeKey);
}
