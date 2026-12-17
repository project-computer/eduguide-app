import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { createTestDatabase, type TestDatabase } from '@/database/__tests__/helpers/test-database';
import { runMigrations } from '@/database/migrations';

import {
  createNotebook,
  deleteNotebook,
  getNotebook,
  listNotebooks,
  renameNotebook,
  reorderNotebooks,
} from '../repositories/notebook-repository';

const TIMESTAMP = '2026-12-17T00:00:00.000Z';

const insertWorkspace = async (db: TestDatabase, id: string, accountId: string): Promise<void> => {
  await db.runAsync(
    `INSERT INTO workspaces (id, account_id, name, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?)`,
    [id, accountId, 'Personal', TIMESTAMP, TIMESTAMP],
  );
};

const insertFolder = async (db: TestDatabase, id: string, workspaceId: string): Promise<void> => {
  await db.runAsync(
    `INSERT INTO folders (id, workspace_id, parent_folder_id, name, sort_order, created_at, updated_at)
     VALUES (?, ?, NULL, ?, ?, ?, ?)`,
    [id, workspaceId, 'Folder', 0, TIMESTAMP, TIMESTAMP],
  );
};

const setup = async (): Promise<TestDatabase> => {
  const db = createTestDatabase();
  await runMigrations(db);
  await insertWorkspace(db, 'workspace-1', 'account-1');
  await insertWorkspace(db, 'workspace-2', 'account-2');
  return db;
};

describe('notebook repository', () => {
  it('appends sort order per folder and lists by folder', async () => {
    const db = await setup();
    await insertFolder(db, 'folder-1', 'workspace-1');

    const rootA = await createNotebook(db, 'account-1', {
      id: 'notebook-a',
      workspaceId: 'workspace-1',
      title: 'A',
    });
    const rootB = await createNotebook(db, 'account-1', {
      id: 'notebook-b',
      workspaceId: 'workspace-1',
      title: 'B',
    });
    const foldered = await createNotebook(db, 'account-1', {
      id: 'notebook-c',
      workspaceId: 'workspace-1',
      folderId: 'folder-1',
      title: 'C',
      cover: 'cover.png',
    });
    const folderedB = await createNotebook(db, 'account-1', {
      id: 'notebook-d',
      workspaceId: 'workspace-1',
      folderId: 'folder-1',
      title: 'D',
    });

    assert.equal(rootA.sortOrder, 0);
    assert.equal(rootB.sortOrder, 1);
    assert.equal(foldered.sortOrder, 0);
    assert.equal(folderedB.sortOrder, 1);
    assert.equal(rootA.folderId, null);
    assert.equal(foldered.folderId, 'folder-1');
    assert.equal(foldered.cover, 'cover.png');
    assert.ok(rootA.createdAt.length > 0);

    const rootList = await listNotebooks(db, 'account-1', 'workspace-1');
    assert.deepEqual(
      rootList.map((notebook) => notebook.id),
      ['notebook-a', 'notebook-b'],
    );

    const folderList = await listNotebooks(db, 'account-1', 'workspace-1', 'folder-1');
    assert.deepEqual(
      folderList.map((notebook) => notebook.id),
      ['notebook-c', 'notebook-d'],
    );

    db.close();
  });

  it('renames and deletes a notebook', async () => {
    const db = await setup();
    await createNotebook(db, 'account-1', {
      id: 'notebook-a',
      workspaceId: 'workspace-1',
      title: 'A',
    });

    const renamed = await renameNotebook(db, 'account-1', 'notebook-a', 'Renamed');
    assert.equal(renamed?.title, 'Renamed');
    assert.equal((await getNotebook(db, 'account-1', 'notebook-a'))?.title, 'Renamed');

    assert.equal(await deleteNotebook(db, 'account-1', 'notebook-a'), true);
    assert.equal(await deleteNotebook(db, 'account-1', 'notebook-a'), false);
    assert.equal(await getNotebook(db, 'account-1', 'notebook-a'), null);

    db.close();
  });

  it('reorders notebooks and rejects invalid id lists without changing order', async () => {
    const db = await setup();
    for (const id of ['notebook-a', 'notebook-b', 'notebook-c']) {
      await createNotebook(db, 'account-1', { id, workspaceId: 'workspace-1', title: id });
    }

    await reorderNotebooks(db, 'account-1', 'workspace-1', null, [
      'notebook-c',
      'notebook-a',
      'notebook-b',
    ]);
    assert.deepEqual(
      (await listNotebooks(db, 'account-1', 'workspace-1')).map((notebook) => notebook.id),
      ['notebook-c', 'notebook-a', 'notebook-b'],
    );

    const appended = await createNotebook(db, 'account-1', {
      id: 'notebook-d',
      workspaceId: 'workspace-1',
      title: 'D',
    });
    assert.equal(appended.sortOrder, 3);

    const order = ['notebook-c', 'notebook-a', 'notebook-b', 'notebook-d'];
    await assert.rejects(
      () => reorderNotebooks(db, 'account-1', 'workspace-1', null, ['notebook-c', 'notebook-c', 'notebook-a', 'notebook-b']),
      /duplicate/,
    );
    await assert.rejects(
      () => reorderNotebooks(db, 'account-1', 'workspace-1', null, ['notebook-c', 'notebook-a']),
      /exactly/,
    );
    await assert.rejects(
      () => reorderNotebooks(db, 'account-1', 'workspace-1', null, ['notebook-c', 'notebook-a', 'notebook-b', 'foreign']),
      /exactly/,
    );
    await assert.rejects(
      () => reorderNotebooks(db, 'account-2', 'workspace-1', null, []),
      /not owned/,
    );

    assert.deepEqual(
      (await listNotebooks(db, 'account-1', 'workspace-1')).map((notebook) => notebook.id),
      order,
    );

    db.close();
  });

  it('isolates notebooks by account and validates workspace and folder ownership', async () => {
    const db = await setup();
    await insertFolder(db, 'folder-1', 'workspace-1');
    await insertFolder(db, 'folder-2', 'workspace-2');

    await assert.rejects(
      () =>
        createNotebook(db, 'account-2', {
          id: 'notebook-x',
          workspaceId: 'workspace-1',
          title: 'X',
        }),
      /not owned/,
    );
    await assert.rejects(
      () =>
        createNotebook(db, 'account-1', {
          id: 'notebook-x',
          workspaceId: 'workspace-1',
          folderId: 'folder-2',
          title: 'X',
        }),
      /does not belong/,
    );
    await assert.rejects(
      () =>
        createNotebook(db, 'account-2', {
          id: 'notebook-x',
          workspaceId: 'workspace-2',
          folderId: 'folder-1',
          title: 'X',
        }),
      /does not belong/,
    );

    const notebook = await createNotebook(db, 'account-1', {
      id: 'notebook-a',
      workspaceId: 'workspace-1',
      title: 'A',
    });

    assert.equal(await getNotebook(db, 'account-2', notebook.id), null);
    assert.equal(await renameNotebook(db, 'account-2', notebook.id, 'Stolen'), null);
    assert.equal(await deleteNotebook(db, 'account-2', notebook.id), false);
    assert.equal((await getNotebook(db, 'account-1', notebook.id))?.title, 'A');

    db.close();
  });

  it('cascades sections and pages when a notebook is deleted', async () => {
    const db = await setup();
    const notebook = await createNotebook(db, 'account-1', {
      id: 'notebook-a',
      workspaceId: 'workspace-1',
      title: 'A',
    });

    await db.runAsync(
      `INSERT INTO sections (id, notebook_id, title, sort_order, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
      ['section-1', notebook.id, 'Section', 0, TIMESTAMP, TIMESTAMP],
    );
    await db.runAsync(
      `INSERT INTO pages (id, notebook_id, section_id, title, page_number, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      ['page-1', notebook.id, 'section-1', 'Page 1', 1, TIMESTAMP, TIMESTAMP],
    );
    await db.runAsync(
      `INSERT INTO pages (id, notebook_id, section_id, title, page_number, created_at, updated_at)
       VALUES (?, ?, NULL, ?, ?, ?, ?)`,
      ['page-2', notebook.id, 'Page 2', 2, TIMESTAMP, TIMESTAMP],
    );

    assert.equal(await deleteNotebook(db, 'account-1', notebook.id), true);

    const sections = await db.getFirstAsync<{ count: number }>(
      'SELECT COUNT(*) AS count FROM sections',
    );
    const pages = await db.getFirstAsync<{ count: number }>('SELECT COUNT(*) AS count FROM pages');
    assert.equal(sections?.count, 0);
    assert.equal(pages?.count, 0);

    db.close();
  });
});
