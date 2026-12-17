import type { SqliteDatabase } from '@/database/types';

import type { Folder } from '../models';

export interface CreateFolderInput {
  id: string;
  workspaceId: string;
  parentFolderId?: string | null;
  name: string;
}

interface FolderRow {
  id: string;
  workspace_id: string;
  parent_folder_id: string | null;
  name: string;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

const folderColumns =
  'f.id, f.workspace_id, f.parent_folder_id, f.name, f.sort_order, f.created_at, f.updated_at';

const mapFolderRow = (row: FolderRow): Folder => ({
  id: row.id,
  workspaceId: row.workspace_id,
  parentFolderId: row.parent_folder_id,
  name: row.name,
  sortOrder: row.sort_order,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

const selectFolder = async (
  db: SqliteDatabase,
  accountId: string,
  folderId: string,
): Promise<Folder | null> => {
  const row = await db.getFirstAsync<FolderRow>(
    `SELECT ${folderColumns}
     FROM folders f
     JOIN workspaces w ON w.id = f.workspace_id
     WHERE f.id = ? AND w.account_id = ?`,
    [folderId, accountId],
  );
  return row ? mapFolderRow(row) : null;
};

export const createFolder = async (
  db: SqliteDatabase,
  accountId: string,
  input: CreateFolderInput,
): Promise<Folder> => {
  const workspace = await db.getFirstAsync<{ id: string }>(
    'SELECT id FROM workspaces WHERE id = ? AND account_id = ?',
    [input.workspaceId, accountId],
  );
  if (!workspace) {
    throw new Error(`Workspace ${input.workspaceId} does not belong to account ${accountId}`);
  }

  const parentFolderId = input.parentFolderId ?? null;
  if (parentFolderId) {
    const parent = await db.getFirstAsync<{ id: string }>(
      `SELECT f.id
       FROM folders f
       JOIN workspaces w ON w.id = f.workspace_id
       WHERE f.id = ? AND f.workspace_id = ? AND w.account_id = ?`,
      [parentFolderId, input.workspaceId, accountId],
    );
    if (!parent) {
      throw new Error(`Parent folder ${parentFolderId} is not a folder in workspace ${input.workspaceId}`);
    }
  }

  const next = await db.getFirstAsync<{ next_order: number }>(
    `SELECT COALESCE(MAX(sort_order), -1) + 1 AS next_order
     FROM folders
     WHERE workspace_id = ? AND parent_folder_id IS ?`,
    [input.workspaceId, parentFolderId],
  );
  const sortOrder = next?.next_order ?? 0;
  const now = new Date().toISOString();

  await db.runAsync(
    `INSERT INTO folders (id, workspace_id, parent_folder_id, name, sort_order, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [input.id, input.workspaceId, parentFolderId, input.name, sortOrder, now, now],
  );

  const folder = await selectFolder(db, accountId, input.id);
  if (!folder) {
    throw new Error(`Folder ${input.id} was not found after insert`);
  }
  return folder;
};

export const getFolder = async (
  db: SqliteDatabase,
  accountId: string,
  folderId: string,
): Promise<Folder | null> => selectFolder(db, accountId, folderId);

export const listFolders = async (
  db: SqliteDatabase,
  accountId: string,
  workspaceId: string,
  parentFolderId: string | null = null,
): Promise<Folder[]> => {
  const rows = await db.getAllAsync<FolderRow>(
    `SELECT ${folderColumns}
     FROM folders f
     JOIN workspaces w ON w.id = f.workspace_id
     WHERE w.account_id = ? AND f.workspace_id = ? AND f.parent_folder_id IS ?
     ORDER BY f.sort_order ASC, f.created_at ASC, f.id ASC`,
    [accountId, workspaceId, parentFolderId],
  );
  return rows.map(mapFolderRow);
};

export const renameFolder = async (
  db: SqliteDatabase,
  accountId: string,
  folderId: string,
  name: string,
): Promise<Folder | null> => {
  await db.runAsync(
    `UPDATE folders
     SET name = ?, updated_at = ?
     WHERE id = ? AND workspace_id IN (SELECT id FROM workspaces WHERE account_id = ?)`,
    [name, new Date().toISOString(), folderId, accountId],
  );
  return selectFolder(db, accountId, folderId);
};

export const reorderFolders = async (
  db: SqliteDatabase,
  accountId: string,
  workspaceId: string,
  parentFolderId: string | null,
  orderedIds: string[],
): Promise<void> => {
  await db.withTransactionAsync(async () => {
    const rows = await db.getAllAsync<{ id: string }>(
      `SELECT f.id
       FROM folders f
       JOIN workspaces w ON w.id = f.workspace_id
       WHERE w.account_id = ? AND f.workspace_id = ? AND f.parent_folder_id IS ?`,
      [accountId, workspaceId, parentFolderId],
    );
    const existingIds = new Set(rows.map((row) => row.id));
    const requestedIds = new Set(orderedIds);

    if (requestedIds.size !== orderedIds.length) {
      throw new Error('orderedIds contains duplicate folder ids');
    }
    if (requestedIds.size !== existingIds.size || orderedIds.some((id) => !existingIds.has(id))) {
      throw new Error(
        `orderedIds must contain exactly the child folders of workspace ${workspaceId}`,
      );
    }

    const now = new Date().toISOString();
    for (const [index, folderId] of orderedIds.entries()) {
      await db.runAsync(
        'UPDATE folders SET sort_order = ?, updated_at = ? WHERE id = ? AND workspace_id = ?',
        [index, now, folderId, workspaceId],
      );
    }
  });
};

export const deleteFolder = async (
  db: SqliteDatabase,
  accountId: string,
  folderId: string,
): Promise<boolean> => {
  const result = await db.runAsync(
    `DELETE FROM folders
     WHERE id = ? AND workspace_id IN (SELECT id FROM workspaces WHERE account_id = ?)`,
    [folderId, accountId],
  );
  return result.changes > 0;
};
