import type { SqliteDatabase } from '@/database/types';

import type { Notebook } from '../models';

export interface CreateNotebookInput {
  id: string;
  workspaceId: string;
  folderId?: string | null;
  title: string;
  cover?: string | null;
}

interface NotebookRow {
  id: string;
  workspace_id: string;
  folder_id: string | null;
  title: string;
  cover: string | null;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

const toNotebook = (row: NotebookRow): Notebook => ({
  id: row.id,
  workspaceId: row.workspace_id,
  folderId: row.folder_id,
  title: row.title,
  cover: row.cover,
  sortOrder: row.sort_order,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

const now = (): string => new Date().toISOString();

const NOTEBOOK_COLUMNS = `
  n.id, n.workspace_id, n.folder_id, n.title, n.cover, n.sort_order, n.created_at, n.updated_at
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

const assertWorkspaceOwned = async (
  db: SqliteDatabase,
  accountId: string,
  workspaceId: string,
): Promise<void> => {
  const workspace = await db.getFirstAsync<{ id: string }>(
    'SELECT id FROM workspaces WHERE id = ? AND account_id = ?',
    [workspaceId, accountId],
  );
  if (!workspace) {
    throw new Error(`Workspace ${workspaceId} is not owned by account ${accountId}`);
  }
};

export const createNotebook = async (
  db: SqliteDatabase,
  accountId: string,
  input: CreateNotebookInput,
): Promise<Notebook> => {
  await assertWorkspaceOwned(db, accountId, input.workspaceId);

  const folderId = input.folderId ?? null;
  if (folderId !== null) {
    const folder = await db.getFirstAsync<{ id: string }>(
      `SELECT f.id FROM folders f
       JOIN workspaces w ON w.id = f.workspace_id
       WHERE f.id = ? AND f.workspace_id = ? AND w.account_id = ?`,
      [folderId, input.workspaceId, accountId],
    );
    if (!folder) {
      throw new Error(`Folder ${folderId} does not belong to workspace ${input.workspaceId}`);
    }
  }

  const order = await db.getFirstAsync<{ next: number }>(
    `SELECT COALESCE(MAX(sort_order), -1) + 1 AS next
     FROM notebooks
     WHERE workspace_id = ? AND folder_id IS ?`,
    [input.workspaceId, folderId],
  );
  const sortOrder = order?.next ?? 0;
  const timestamp = now();

  await db.runAsync(
    `INSERT INTO notebooks (id, workspace_id, folder_id, title, cover, sort_order, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      input.id,
      input.workspaceId,
      folderId,
      input.title,
      input.cover ?? null,
      sortOrder,
      timestamp,
      timestamp,
    ],
  );

  return {
    id: input.id,
    workspaceId: input.workspaceId,
    folderId,
    title: input.title,
    cover: input.cover ?? null,
    sortOrder,
    createdAt: timestamp,
    updatedAt: timestamp,
  };
};

export const getNotebook = async (
  db: SqliteDatabase,
  accountId: string,
  notebookId: string,
): Promise<Notebook | null> => {
  const row = await db.getFirstAsync<NotebookRow>(
    `SELECT ${NOTEBOOK_COLUMNS}
     FROM notebooks n
     JOIN workspaces w ON w.id = n.workspace_id
     WHERE n.id = ? AND w.account_id = ?`,
    [notebookId, accountId],
  );
  return row ? toNotebook(row) : null;
};

export const listNotebooks = async (
  db: SqliteDatabase,
  accountId: string,
  workspaceId: string,
  folderId: string | null = null,
): Promise<Notebook[]> => {
  const rows = await db.getAllAsync<NotebookRow>(
    `SELECT ${NOTEBOOK_COLUMNS}
     FROM notebooks n
     JOIN workspaces w ON w.id = n.workspace_id
     WHERE w.account_id = ? AND n.workspace_id = ? AND n.folder_id IS ?
     ORDER BY n.sort_order, n.created_at`,
    [accountId, workspaceId, folderId],
  );
  return rows.map(toNotebook);
};

export const renameNotebook = async (
  db: SqliteDatabase,
  accountId: string,
  notebookId: string,
  title: string,
): Promise<Notebook | null> => {
  const result = await db.runAsync(
    `UPDATE notebooks
     SET title = ?, updated_at = ?
     WHERE id = ?
       AND EXISTS (
         SELECT 1 FROM workspaces w
         WHERE w.id = notebooks.workspace_id AND w.account_id = ?
       )`,
    [title, now(), notebookId, accountId],
  );
  if (result.changes === 0) {
    return null;
  }
  return getNotebook(db, accountId, notebookId);
};

export const reorderNotebooks = async (
  db: SqliteDatabase,
  accountId: string,
  workspaceId: string,
  folderId: string | null,
  orderedIds: string[],
): Promise<void> => {
  await db.withTransactionAsync(async () => {
    await assertWorkspaceOwned(db, accountId, workspaceId);

    const rows = await db.getAllAsync<{ id: string }>(
      'SELECT id FROM notebooks WHERE workspace_id = ? AND folder_id IS ?',
      [workspaceId, folderId],
    );
    assertSameIds(
      rows.map((row) => row.id),
      orderedIds,
    );

    for (const [index, id] of orderedIds.entries()) {
      await db.runAsync(
        'UPDATE notebooks SET sort_order = ? WHERE id = ? AND workspace_id = ?',
        [index, id, workspaceId],
      );
    }
  });
};

export const deleteNotebook = async (
  db: SqliteDatabase,
  accountId: string,
  notebookId: string,
): Promise<boolean> => {
  const result = await db.runAsync(
    `DELETE FROM notebooks
     WHERE id = ?
       AND EXISTS (
         SELECT 1 FROM workspaces w
         WHERE w.id = notebooks.workspace_id AND w.account_id = ?
       )`,
    [notebookId, accountId],
  );
  return result.changes > 0;
};
