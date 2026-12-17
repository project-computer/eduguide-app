import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { createTestDatabase } from '@/database/__tests__/helpers/test-database';
import { runMigrations } from '@/database/migrations';

import {
  createFolder,
  deleteFolder,
  getFolder,
  listFolders,
  renameFolder,
  reorderFolders,
} from '../repositories/folder-repository';

const now = '2026-12-17T00:00:00.000Z';

type TestDatabase = ReturnType<typeof createTestDatabase>;

const setupDatabase = async (): Promise<TestDatabase> => {
  const db = createTestDatabase();
  await runMigrations(db);
  return db;
};

const insertWorkspace = (db: TestDatabase, id: string, accountId: string) =>
  db.runAsync(
    `INSERT INTO workspaces (id, account_id, name, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?)`,
    [id, accountId, id, now, now],
  );

describe('folder repository', () => {
  it('appends sort order per parent, lists in order and renames', async () => {
    const db = await setupDatabase();
    await insertWorkspace(db, 'workspace-1', 'account-1');

    const first = await createFolder(db, 'account-1', {
      id: 'folder-a',
      workspaceId: 'workspace-1',
      name: 'A',
    });
    const second = await createFolder(db, 'account-1', {
      id: 'folder-b',
      workspaceId: 'workspace-1',
      name: 'B',
    });
    const child = await createFolder(db, 'account-1', {
      id: 'folder-child',
      workspaceId: 'workspace-1',
      parentFolderId: 'folder-a',
      name: 'Child',
    });

    assert.equal(first.sortOrder, 0);
    assert.equal(second.sortOrder, 1);
    assert.equal(child.sortOrder, 0);
    assert.equal(child.parentFolderId, 'folder-a');

    const rootFolders = await listFolders(db, 'account-1', 'workspace-1');
    assert.deepEqual(
      rootFolders.map((folder) => folder.id),
      ['folder-a', 'folder-b'],
    );

    const childFolders = await listFolders(db, 'account-1', 'workspace-1', 'folder-a');
    assert.deepEqual(
      childFolders.map((folder) => folder.id),
      ['folder-child'],
    );

    const renamed = await renameFolder(db, 'account-1', 'folder-a', 'Renamed');
    assert.equal(renamed?.name, 'Renamed');
    assert.equal((await getFolder(db, 'account-1', 'folder-a'))?.name, 'Renamed');

    db.close();
  });

  it('persists a reordered list and can swap it back', async () => {
    const db = await setupDatabase();
    await insertWorkspace(db, 'workspace-1', 'account-1');
    for (const id of ['folder-a', 'folder-b', 'folder-c']) {
      await createFolder(db, 'account-1', { id, workspaceId: 'workspace-1', name: id });
    }

    await reorderFolders(db, 'account-1', 'workspace-1', null, [
      'folder-c',
      'folder-a',
      'folder-b',
    ]);

    let listed = await listFolders(db, 'account-1', 'workspace-1');
    assert.deepEqual(
      listed.map((folder) => folder.id),
      ['folder-c', 'folder-a', 'folder-b'],
    );
    assert.deepEqual(
      listed.map((folder) => folder.sortOrder),
      [0, 1, 2],
    );

    await reorderFolders(db, 'account-1', 'workspace-1', null, [
      'folder-a',
      'folder-b',
      'folder-c',
    ]);

    listed = await listFolders(db, 'account-1', 'workspace-1');
    assert.deepEqual(
      listed.map((folder) => folder.id),
      ['folder-a', 'folder-b', 'folder-c'],
    );

    db.close();
  });

  it('rejects invalid reorder requests without changing the stored order', async () => {
    const db = await setupDatabase();
    await insertWorkspace(db, 'workspace-1', 'account-1');
    await insertWorkspace(db, 'workspace-2', 'account-2');

    await createFolder(db, 'account-1', {
      id: 'folder-a',
      workspaceId: 'workspace-1',
      name: 'A',
    });
    await createFolder(db, 'account-1', {
      id: 'folder-b',
      workspaceId: 'workspace-1',
      name: 'B',
    });
    await createFolder(db, 'account-2', {
      id: 'folder-foreign',
      workspaceId: 'workspace-2',
      name: 'Foreign',
    });

    const before = await listFolders(db, 'account-1', 'workspace-1');

    await assert.rejects(
      () => reorderFolders(db, 'account-1', 'workspace-1', null, ['folder-a', 'folder-a']),
      /duplicate/,
    );
    await assert.rejects(
      () => reorderFolders(db, 'account-1', 'workspace-1', null, ['folder-a']),
      /exactly/,
    );
    await assert.rejects(
      () =>
        reorderFolders(db, 'account-1', 'workspace-1', null, [
          'folder-a',
          'folder-b',
          'folder-missing',
        ]),
      /exactly/,
    );
    await assert.rejects(
      () => reorderFolders(db, 'account-1', 'workspace-1', null, ['folder-a', 'folder-foreign']),
      /exactly/,
    );

    const after = await listFolders(db, 'account-1', 'workspace-1');
    assert.deepEqual(after, before);

    db.close();
  });

  it('rejects creating a folder in a foreign workspace or under a foreign parent', async () => {
    const db = await setupDatabase();
    await insertWorkspace(db, 'workspace-1', 'account-1');
    await insertWorkspace(db, 'workspace-2', 'account-1');
    await insertWorkspace(db, 'workspace-foreign', 'account-2');

    await assert.rejects(
      () =>
        createFolder(db, 'account-2', {
          id: 'folder-x',
          workspaceId: 'workspace-1',
          name: 'X',
        }),
      /does not belong to account/,
    );

    await createFolder(db, 'account-1', {
      id: 'folder-other',
      workspaceId: 'workspace-2',
      name: 'Other',
    });
    await assert.rejects(
      () =>
        createFolder(db, 'account-1', {
          id: 'folder-y',
          workspaceId: 'workspace-1',
          parentFolderId: 'folder-other',
          name: 'Y',
        }),
      /is not a folder in workspace/,
    );

    await createFolder(db, 'account-2', {
      id: 'folder-foreign',
      workspaceId: 'workspace-foreign',
      name: 'Foreign',
    });
    await assert.rejects(
      () =>
        createFolder(db, 'account-1', {
          id: 'folder-z',
          workspaceId: 'workspace-1',
          parentFolderId: 'folder-foreign',
          name: 'Z',
        }),
      /is not a folder in workspace/,
    );

    db.close();
  });

  it('cascades nested folders on delete and detaches notebooks', async () => {
    const db = await setupDatabase();
    await insertWorkspace(db, 'workspace-1', 'account-1');

    await createFolder(db, 'account-1', {
      id: 'folder-parent',
      workspaceId: 'workspace-1',
      name: 'Parent',
    });
    await createFolder(db, 'account-1', {
      id: 'folder-child',
      workspaceId: 'workspace-1',
      parentFolderId: 'folder-parent',
      name: 'Child',
    });

    await db.runAsync(
      `INSERT INTO notebooks (id, workspace_id, folder_id, title, sort_order, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      ['notebook-1', 'workspace-1', 'folder-parent', 'Notebook', 0, now, now],
    );

    assert.equal(await deleteFolder(db, 'account-1', 'folder-parent'), true);
    assert.equal(await getFolder(db, 'account-1', 'folder-parent'), null);
    assert.equal(await getFolder(db, 'account-1', 'folder-child'), null);

    const notebook = await db.getFirstAsync<{ folder_id: string | null }>(
      'SELECT folder_id FROM notebooks WHERE id = ?',
      ['notebook-1'],
    );
    assert.equal(notebook?.folder_id, null);

    assert.equal(await deleteFolder(db, 'account-1', 'folder-parent'), false);

    db.close();
  });

  it('isolates accounts from each other', async () => {
    const db = await setupDatabase();
    await insertWorkspace(db, 'workspace-1', 'account-1');

    await createFolder(db, 'account-1', {
      id: 'folder-a',
      workspaceId: 'workspace-1',
      name: 'A',
    });

    assert.equal(await getFolder(db, 'account-2', 'folder-a'), null);
    assert.equal(await renameFolder(db, 'account-2', 'folder-a', 'Hijacked'), null);
    assert.equal(await deleteFolder(db, 'account-2', 'folder-a'), false);
    assert.deepEqual(await listFolders(db, 'account-2', 'workspace-1'), []);

    const untouched = await getFolder(db, 'account-1', 'folder-a');
    assert.equal(untouched?.name, 'A');

    db.close();
  });
});
