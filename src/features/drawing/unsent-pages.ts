/**
 * Local backup of handwritten pages that have not been confirmed by the server.
 *
 * Web port: the browser's IndexedDB store ("eduguide-handwriting" / "pages")
 * becomes one expo-sqlite key-value entry per page. Keeping one key per page
 * means an edit or a server acknowledgement only touches that page instead of
 * rewriting every page of the attempt. Rows older than seven days are swept on
 * read (book open), and legacy per-attempt array entries are migrated lazily.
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
  removeItem: (key: string) => Promise<void>;
  getAllKeys: () => Promise<readonly string[]>;
}

/** Legacy scope key (still checked once to migrate old per-attempt array blobs). */
export const unsentKey = (scopeKey: string): string => `${UNSENT_KEY_PREFIX}${scopeKey}`;

/** Key of one backed-up page inside a scope. */
export const unsentPageKey = (scopeKey: string, questionId: string): string =>
  `${unsentKey(scopeKey)}:${encodeURIComponent(questionId)}`;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isFiniteNumber = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value);

/** Validates one stored row and drops unreadable or expired entries. */
function parseRowEntry(
  entry: unknown,
  now: number,
  forgetAfterMs: number,
): UnsentPageRow | null {
  if (!isRecord(entry)) return null;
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
    return null;
  }
  if (now - storedAt > forgetAfterMs) return null;
  return {
    questionId,
    revision,
    ownRevisions: [...ownRevisions],
    stamp,
    document,
    storedAt,
  };
}

function parseJson(raw: string | null | undefined): unknown {
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

/** Validates one stored page row and drops unreadable or expired entries. */
export function parseUnsentRow(
  raw: string | null | undefined,
  now: number,
  forgetAfterMs: number = UNSENT_FORGET_AFTER_MS,
): UnsentPageRow | null {
  return parseRowEntry(parseJson(raw), now, forgetAfterMs);
}

/** Validates stored legacy array rows and drops unreadable or expired ones. */
export function parseUnsentRows(
  raw: string | null | undefined,
  now: number,
  forgetAfterMs: number = UNSENT_FORGET_AFTER_MS,
): UnsentPageRow[] {
  const parsed = parseJson(raw);
  if (!Array.isArray(parsed)) return [];
  const rows: UnsentPageRow[] = [];
  for (const entry of parsed) {
    const row = parseRowEntry(entry, now, forgetAfterMs);
    if (row) rows.push(row);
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
  const pagePrefix = `${unsentKey(scopeKey)}:`;
  const legacyKey = unsentKey(scopeKey);
  let queue: Promise<void> = Promise.resolve();

  const safeGet = async (key: string): Promise<string | null> => {
    try {
      return await storage.getItem(key);
    } catch {
      return null;
    }
  };
  const safeRemove = async (key: string): Promise<void> => {
    try {
      await storage.removeItem(key);
    } catch {
      // ignore storage failures
    }
  };

  /** Reads this scope's pages, sweeps expired keys and migrates the legacy blob. */
  const readRows = async (at: number): Promise<UnsentPageRow[]> => {
    const rows: UnsentPageRow[] = [];
    try {
      const keys = await storage.getAllKeys();
      for (const key of keys) {
        if (!key.startsWith(UNSENT_KEY_PREFIX) || key === legacyKey) continue;
        const row = parseUnsentRow(await safeGet(key), at);
        if (row === null) {
          await safeRemove(key);
        } else if (key.startsWith(pagePrefix)) {
          rows.push(row);
        }
      }
    } catch {
      return rows;
    }

    const legacyRows = parseUnsentRows(await safeGet(legacyKey), at);
    if (legacyRows.length > 0) {
      for (const row of legacyRows) {
        if (rows.some((existing) => existing.questionId === row.questionId)) continue;
        rows.push(row);
        try {
          await storage.setItem(
            unsentPageKey(scopeKey, row.questionId),
            JSON.stringify(row),
          );
        } catch {
          // Keep the legacy blob if migration cannot write.
          return rows;
        }
      }
      await safeRemove(legacyKey);
    }
    return rows;
  };

  const enqueue = (task: () => Promise<void>): void => {
    queue = queue.then(task).catch(() => undefined);
  };

  return {
    read: async () => {
      await queue;
      return rowsToPages(await readRows(now()));
    },
    write: (page) => {
      const at = now();
      enqueue(async () => {
        await storage.setItem(
          unsentPageKey(scopeKey, page.questionId),
          JSON.stringify({
            questionId: page.questionId,
            revision: page.revision,
            ownRevisions: [...page.ownRevisions],
            stamp: page.stamp,
            document: page.document,
            storedAt: at,
          } satisfies UnsentPageRow),
        );
      });
    },
    remove: (questionId, stamp) => {
      enqueue(async () => {
        const key = unsentPageKey(scopeKey, questionId);
        if (stamp !== undefined) {
          const row = parseUnsentRow(await safeGet(key), 0, Number.MAX_SAFE_INTEGER);
          if (row === null || row.stamp !== stamp) return;
        }
        await storage.removeItem(key);
      });
    },
  };
}

async function kvStore() {
  const store = await import('expo-sqlite/kv-store');
  return store.default;
}

const kvStorage: UnsentPagesStorage = {
  getItem: async (key) => (await (await kvStore()).getItemAsync(key)) ?? null,
  setItem: async (key, value) => {
    await (await kvStore()).setItemAsync(key, value);
  },
  removeItem: async (key) => {
    await (await kvStore()).removeItemAsync(key);
  },
  getAllKeys: async () => (await kvStore()).getAllKeysAsync(),
};

/** Backup store for one attempt scope (the app uses `attempt:${attemptId}`). */
export function unsentPagesOf(scopeKey: string): UnsentPages {
  return createUnsentPages(kvStorage, scopeKey);
}
