import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { createTestDatabase } from '@/database/__tests__/helpers/test-database';
import { runMigrations } from '@/database/migrations';

import {
  createWorkspace,
  deleteWorkspace,
  getDefaultWorkspace,
  getWorkspace,
  listWorkspaces,
  renameWorkspace,
} from '../repositories/workspace-repository';

const now = '2026-12-17T00:00:00.000Z';

describe('workspace repository', () => {
  it('round trips create, get, list, rename and delete', async () => {
    const db = createTestDatabase();
    await runMigrations(db);

    const created = await createWorkspace(db, 'account-1', { id: 'workspace-1', name: 'Personal' });
    assert.equal(created.id, 'workspace-1');
    assert.equal(created.accountId, 'account-1');
    assert.equal(created.name, 'Personal');
    assert.equal(created.type, 'personal');

    assert.deepEqual(await getWorkspace(db, 'account-1', 'workspace-1'), created);
    assert.deepEqual(await listWorkspaces(db, 'account-1'), [created]);

    const renamed = await renameWorkspace(db, 'account-1', 'workspace-1', 'Clinic');
    assert.equal(renamed?.id, 'workspace-1');
    assert.equal(renamed?.name, 'Clinic');
    assert.equal((await getWorkspace(db, 'account-1', 'workspace-1'))?.name, 'Clinic');

    assert.equal(await deleteWorkspace(db, 'account-1', 'workspace-1'), true);
    assert.equal(await getWorkspace(db, 'account-1', 'workspace-1'), null);
    assert.deepEqual(await listWorkspaces(db, 'account-1'), []);
    assert.equal(await deleteWorkspace(db, 'account-1', 'workspace-1'), false);

    db.close();
  });

  it('lists workspaces in creation order and resolves the default workspace', async () => {
    const db = createTestDatabase();
    await runMigrations(db);

    await createWorkspace(db, 'account-1', { id: 'workspace-1', name: 'First' });
    await createWorkspace(db, 'account-1', { id: 'workspace-2', name: 'Second' });

    const listed = await listWorkspaces(db, 'account-1');
    assert.deepEqual(
      listed.map((workspace) => workspace.id),
      ['workspace-1', 'workspace-2'],
    );

    const defaultWorkspace = await getDefaultWorkspace(db, 'account-1');
    assert.equal(defaultWorkspace?.id, 'workspace-1');
    assert.equal(await getDefaultWorkspace(db, 'account-2'), null);

    db.close();
  });

  it('isolates accounts from each other', async () => {
    const db = createTestDatabase();
    await runMigrations(db);

    await createWorkspace(db, 'account-a', { id: 'workspace-a', name: 'A' });
    await createWorkspace(db, 'account-b', { id: 'workspace-b', name: 'B' });

    assert.equal(await getWorkspace(db, 'account-b', 'workspace-a'), null);
    assert.equal(await renameWorkspace(db, 'account-b', 'workspace-a', 'Hijacked'), null);
    assert.equal(await deleteWorkspace(db, 'account-b', 'workspace-a'), false);

    const listed = await listWorkspaces(db, 'account-b');
    assert.deepEqual(
      listed.map((workspace) => workspace.id),
      ['workspace-b'],
    );

    const untouched = await getWorkspace(db, 'account-a', 'workspace-a');
    assert.equal(untouched?.name, 'A');

    db.close();
  });

  it('cascades folders when a workspace is deleted and leaves other workspaces alone', async () => {
    const db = createTestDatabase();
    await runMigrations(db);

    await createWorkspace(db, 'account-1', { id: 'workspace-1', name: 'One' });
    await createWorkspace(db, 'account-1', { id: 'workspace-2', name: 'Two' });

    const insertFolder = (id: string, workspaceId: string) =>
      db.runAsync(
        `INSERT INTO folders (id, workspace_id, parent_folder_id, name, sort_order, created_at, updated_at)
         VALUES (?, ?, NULL, ?, 0, ?, ?)`,
        [id, workspaceId, id, now, now],
      );
    await insertFolder('folder-1', 'workspace-1');
    await insertFolder('folder-2', 'workspace-2');

    assert.equal(await deleteWorkspace(db, 'account-1', 'workspace-1'), true);

    const folders = await db.getAllAsync<{ id: string }>('SELECT id FROM folders ORDER BY id');
    assert.deepEqual(
      folders.map((folder) => folder.id),
      ['folder-2'],
    );

    db.close();
  });
});
