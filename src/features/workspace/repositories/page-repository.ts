import type { SqliteDatabase } from '@/database/types';

import type { Page } from '../models';

export interface CreatePageInput {
  id: string;
  notebookId: string;
  sectionId?: string | null;
  title: string;
}

interface PageRow {
  id: string;
  notebook_id: string;
  section_id: string | null;
  title: string;
  page_number: number;
  document_version: number;
  created_at: string;
  updated_at: string;
}

const toPage = (row: PageRow): Page => ({
  id: row.id,
  notebookId: row.notebook_id,
  sectionId: row.section_id,
  title: row.title,
  pageNumber: row.page_number,
  documentVersion: row.document_version,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

const now = (): string => new Date().toISOString();

const PAGE_COLUMNS = `
  p.id, p.notebook_id, p.section_id, p.title, p.page_number, p.document_version, p.created_at, p.updated_at
`;

const assertSameIds = (currentIds: string[], orderedIds: string[]): void => {
  const requested = new Set(orderedIds);
  if (requested.size !== orderedIds.length) {
    throw new Error('Reorder list contains duplicate ids');
  }
  const current = new Set(currentIds);
  if (current.size !== requested.size || [...requested].some((id) => !current.has(id))) {
    throw new Error('Reorder list must contain exactly the ids of the parent');
  }
};

const assertNotebookOwned = async (
  db: SqliteDatabase,
  accountId: string,
  notebookId: string,
): Promise<void> => {
  const notebook = await db.getFirstAsync<{ id: string }>(
    `SELECT n.id FROM notebooks n
     JOIN workspaces w ON w.id = n.workspace_id
     WHERE n.id = ? AND w.account_id = ?`,
    [notebookId, accountId],
  );
  if (!notebook) {
    throw new Error(`Notebook ${notebookId} is not owned by account ${accountId}`);
  }
};

export const createPage = async (
  db: SqliteDatabase,
  accountId: string,
  input: CreatePageInput,
): Promise<Page> => {
  await assertNotebookOwned(db, accountId, input.notebookId);

  const sectionId = input.sectionId ?? null;
  if (sectionId !== null) {
    const section = await db.getFirstAsync<{ id: string }>(
      `SELECT s.id FROM sections s
       JOIN notebooks n ON n.id = s.notebook_id
       JOIN workspaces w ON w.id = n.workspace_id
       WHERE s.id = ? AND s.notebook_id = ? AND w.account_id = ?`,
      [sectionId, input.notebookId, accountId],
    );
    if (!section) {
      throw new Error(`Section ${sectionId} does not belong to notebook ${input.notebookId}`);
    }
  }

  const number = await db.getFirstAsync<{ next: number }>(
    'SELECT COALESCE(MAX(page_number), 0) + 1 AS next FROM pages WHERE notebook_id = ?',
    [input.notebookId],
  );
  const pageNumber = number?.next ?? 1;
  const timestamp = now();

  await db.runAsync(
    `INSERT INTO pages (id, notebook_id, section_id, title, page_number, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [input.id, input.notebookId, sectionId, input.title, pageNumber, timestamp, timestamp],
  );

  return {
    id: input.id,
    notebookId: input.notebookId,
    sectionId,
    title: input.title,
    pageNumber,
    documentVersion: 1,
    createdAt: timestamp,
    updatedAt: timestamp,
  };
};

export const getPage = async (
  db: SqliteDatabase,
  accountId: string,
  pageId: string,
): Promise<Page | null> => {
  const row = await db.getFirstAsync<PageRow>(
    `SELECT ${PAGE_COLUMNS}
     FROM pages p
     JOIN notebooks n ON n.id = p.notebook_id
     JOIN workspaces w ON w.id = n.workspace_id
     WHERE p.id = ? AND w.account_id = ?`,
    [pageId, accountId],
  );
  return row ? toPage(row) : null;
};

export const listPages = async (
  db: SqliteDatabase,
  accountId: string,
  notebookId: string,
): Promise<Page[]> => {
  const rows = await db.getAllAsync<PageRow>(
    `SELECT ${PAGE_COLUMNS}
     FROM pages p
     JOIN notebooks n ON n.id = p.notebook_id
     JOIN workspaces w ON w.id = n.workspace_id
     WHERE w.account_id = ? AND p.notebook_id = ?
     ORDER BY p.page_number, p.created_at`,
    [accountId, notebookId],
  );
  return rows.map(toPage);
};

export const renamePage = async (
  db: SqliteDatabase,
  accountId: string,
  pageId: string,
  title: string,
): Promise<Page | null> => {
  const result = await db.runAsync(
    `UPDATE pages
     SET title = ?, updated_at = ?
     WHERE id = ?
       AND EXISTS (
         SELECT 1 FROM notebooks n
         JOIN workspaces w ON w.id = n.workspace_id
         WHERE n.id = pages.notebook_id AND w.account_id = ?
       )`,
    [title, now(), pageId, accountId],
  );
  if (result.changes === 0) {
    return null;
  }
  return getPage(db, accountId, pageId);
};

export const reorderPages = async (
  db: SqliteDatabase,
  accountId: string,
  notebookId: string,
  orderedIds: string[],
): Promise<void> => {
  await db.withTransactionAsync(async () => {
    await assertNotebookOwned(db, accountId, notebookId);

    const rows = await db.getAllAsync<{ id: string }>(
      'SELECT id FROM pages WHERE notebook_id = ?',
      [notebookId],
    );
    assertSameIds(
      rows.map((row) => row.id),
      orderedIds,
    );

    // (notebook_id, page_number) is UNIQUE, so move every page to a temporary
    // negative number before writing the final positions.
    for (const [index, id] of orderedIds.entries()) {
      await db.runAsync(
        'UPDATE pages SET page_number = ? WHERE id = ? AND notebook_id = ?',
        [-(index + 1), id, notebookId],
      );
    }
    for (const [index, id] of orderedIds.entries()) {
      await db.runAsync(
        'UPDATE pages SET page_number = ? WHERE id = ? AND notebook_id = ?',
        [index + 1, id, notebookId],
      );
    }
  });
};

export const deletePage = async (
  db: SqliteDatabase,
  accountId: string,
  pageId: string,
): Promise<boolean> => {
  const result = await db.runAsync(
    `DELETE FROM pages
     WHERE id = ?
       AND EXISTS (
         SELECT 1 FROM notebooks n
         JOIN workspaces w ON w.id = n.workspace_id
         WHERE n.id = pages.notebook_id AND w.account_id = ?
       )`,
    [pageId, accountId],
  );
  return result.changes > 0;
};
