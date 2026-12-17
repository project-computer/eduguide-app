import type { SqliteDatabase } from '@/database/types';

import type { Workspace } from '../models';

export interface CreateWorkspaceInput {
  id: string;
  name: string;
}

interface WorkspaceRow {
  id: string;
  account_id: string;
  name: string;
  type: string;
  created_at: string;
  updated_at: string;
}

const workspaceColumns = 'id, account_id, name, type, created_at, updated_at';

const mapWorkspaceRow = (row: WorkspaceRow): Workspace => ({
  id: row.id,
  accountId: row.account_id,
  name: row.name,
  type: row.type,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

const selectWorkspace = async (
  db: SqliteDatabase,
  accountId: string,
  workspaceId: string,
): Promise<Workspace | null> => {
  const row = await db.getFirstAsync<WorkspaceRow>(
    `SELECT ${workspaceColumns} FROM workspaces WHERE id = ? AND account_id = ?`,
    [workspaceId, accountId],
  );
  return row ? mapWorkspaceRow(row) : null;
};

export const createWorkspace = async (
  db: SqliteDatabase,
  accountId: string,
  input: CreateWorkspaceInput,
): Promise<Workspace> => {
  const now = new Date().toISOString();
  await db.runAsync(
    `INSERT INTO workspaces (id, account_id, name, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?)`,
    [input.id, accountId, input.name, now, now],
  );
  const workspace = await selectWorkspace(db, accountId, input.id);
  if (!workspace) {
    throw new Error(`Workspace ${input.id} was not found after insert`);
  }
  return workspace;
};

export const getWorkspace = async (
  db: SqliteDatabase,
  accountId: string,
  workspaceId: string,
): Promise<Workspace | null> => selectWorkspace(db, accountId, workspaceId);

export const listWorkspaces = async (
  db: SqliteDatabase,
  accountId: string,
): Promise<Workspace[]> => {
  const rows = await db.getAllAsync<WorkspaceRow>(
    `SELECT ${workspaceColumns} FROM workspaces WHERE account_id = ? ORDER BY created_at ASC, rowid ASC`,
    [accountId],
  );
  return rows.map(mapWorkspaceRow);
};

export const getDefaultWorkspace = async (
  db: SqliteDatabase,
  accountId: string,
): Promise<Workspace | null> => {
  const row = await db.getFirstAsync<WorkspaceRow>(
    `SELECT ${workspaceColumns} FROM workspaces WHERE account_id = ? ORDER BY created_at ASC, rowid ASC LIMIT 1`,
    [accountId],
  );
  return row ? mapWorkspaceRow(row) : null;
};

export const renameWorkspace = async (
  db: SqliteDatabase,
  accountId: string,
  workspaceId: string,
  name: string,
): Promise<Workspace | null> => {
  await db.runAsync(
    'UPDATE workspaces SET name = ?, updated_at = ? WHERE id = ? AND account_id = ?',
    [name, new Date().toISOString(), workspaceId, accountId],
  );
  return selectWorkspace(db, accountId, workspaceId);
};

export const deleteWorkspace = async (
  db: SqliteDatabase,
  accountId: string,
  workspaceId: string,
): Promise<boolean> => {
  const result = await db.runAsync('DELETE FROM workspaces WHERE id = ? AND account_id = ?', [
    workspaceId,
    accountId,
  ]);
  return result.changes > 0;
};
