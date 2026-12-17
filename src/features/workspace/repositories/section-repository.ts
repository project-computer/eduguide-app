import type { SqliteDatabase } from '@/database/types';

import type { Section } from '../models';

export interface CreateSectionInput {
  id: string;
  notebookId: string;
  title: string;
}

interface SectionRow {
  id: string;
  notebook_id: string;
  title: string;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

const toSection = (row: SectionRow): Section => ({
  id: row.id,
  notebookId: row.notebook_id,
  title: row.title,
  sortOrder: row.sort_order,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

const now = (): string => new Date().toISOString();

const SECTION_COLUMNS = 's.id, s.notebook_id, s.title, s.sort_order, s.created_at, s.updated_at';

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

export const createSection = async (
  db: SqliteDatabase,
  accountId: string,
  input: CreateSectionInput,
): Promise<Section> => {
  await assertNotebookOwned(db, accountId, input.notebookId);

  const order = await db.getFirstAsync<{ next: number }>(
    'SELECT COALESCE(MAX(sort_order), -1) + 1 AS next FROM sections WHERE notebook_id = ?',
    [input.notebookId],
  );
  const sortOrder = order?.next ?? 0;
  const timestamp = now();

  await db.runAsync(
    `INSERT INTO sections (id, notebook_id, title, sort_order, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [input.id, input.notebookId, input.title, sortOrder, timestamp, timestamp],
  );

  return {
    id: input.id,
    notebookId: input.notebookId,
    title: input.title,
    sortOrder,
    createdAt: timestamp,
    updatedAt: timestamp,
  };
};

export const getSection = async (
  db: SqliteDatabase,
  accountId: string,
  sectionId: string,
): Promise<Section | null> => {
  const row = await db.getFirstAsync<SectionRow>(
    `SELECT ${SECTION_COLUMNS}
     FROM sections s
     JOIN notebooks n ON n.id = s.notebook_id
     JOIN workspaces w ON w.id = n.workspace_id
     WHERE s.id = ? AND w.account_id = ?`,
    [sectionId, accountId],
  );
  return row ? toSection(row) : null;
};

export const listSections = async (
  db: SqliteDatabase,
  accountId: string,
  notebookId: string,
): Promise<Section[]> => {
  const rows = await db.getAllAsync<SectionRow>(
    `SELECT ${SECTION_COLUMNS}
     FROM sections s
     JOIN notebooks n ON n.id = s.notebook_id
     JOIN workspaces w ON w.id = n.workspace_id
     WHERE w.account_id = ? AND s.notebook_id = ?
     ORDER BY s.sort_order, s.created_at`,
    [accountId, notebookId],
  );
  return rows.map(toSection);
};

export const renameSection = async (
  db: SqliteDatabase,
  accountId: string,
  sectionId: string,
  title: string,
): Promise<Section | null> => {
  const result = await db.runAsync(
    `UPDATE sections
     SET title = ?, updated_at = ?
     WHERE id = ?
       AND EXISTS (
         SELECT 1 FROM notebooks n
         JOIN workspaces w ON w.id = n.workspace_id
         WHERE n.id = sections.notebook_id AND w.account_id = ?
       )`,
    [title, now(), sectionId, accountId],
  );
  if (result.changes === 0) {
    return null;
  }
  return getSection(db, accountId, sectionId);
};

export const reorderSections = async (
  db: SqliteDatabase,
  accountId: string,
  notebookId: string,
  orderedIds: string[],
): Promise<void> => {
  await db.withTransactionAsync(async () => {
    await assertNotebookOwned(db, accountId, notebookId);

    const rows = await db.getAllAsync<{ id: string }>(
      'SELECT id FROM sections WHERE notebook_id = ?',
      [notebookId],
    );
    assertSameIds(
      rows.map((row) => row.id),
      orderedIds,
    );

    for (const [index, id] of orderedIds.entries()) {
      await db.runAsync(
        'UPDATE sections SET sort_order = ? WHERE id = ? AND notebook_id = ?',
        [index, id, notebookId],
      );
    }
  });
};

export const deleteSection = async (
  db: SqliteDatabase,
  accountId: string,
  sectionId: string,
): Promise<boolean> => {
  const result = await db.runAsync(
    `DELETE FROM sections
     WHERE id = ?
       AND EXISTS (
         SELECT 1 FROM notebooks n
         JOIN workspaces w ON w.id = n.workspace_id
         WHERE n.id = sections.notebook_id AND w.account_id = ?
       )`,
    [sectionId, accountId],
  );
  return result.changes > 0;
};
