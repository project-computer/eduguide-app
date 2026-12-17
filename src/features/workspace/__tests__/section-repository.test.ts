import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { createTestDatabase, type TestDatabase } from '@/database/__tests__/helpers/test-database';
import { runMigrations } from '@/database/migrations';

import {
  createSection,
  deleteSection,
  getSection,
  listSections,
  renameSection,
  reorderSections,
} from '../repositories/section-repository';

const TIMESTAMP = '2026-12-17T00:00:00.000Z';

const insertWorkspace = async (db: TestDatabase, id: string, accountId: string): Promise<void> => {
  await db.runAsync(
    `INSERT INTO workspaces (id, account_id, name, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?)`,
    [id, accountId, 'Personal', TIMESTAMP, TIMESTAMP],
  );
};

const insertNotebook = async (db: TestDatabase, id: string, workspaceId: string): Promise<void> => {
  await db.runAsync(
    `INSERT INTO notebooks (id, workspace_id, folder_id, title, cover, sort_order, created_at, updated_at)
     VALUES (?, ?, NULL, ?, NULL, ?, ?, ?)`,
    [id, workspaceId, 'Notebook', 0, TIMESTAMP, TIMESTAMP],
  );
};

const setup = async (): Promise<TestDatabase> => {
  const db = createTestDatabase();
  await runMigrations(db);
  await insertWorkspace(db, 'workspace-1', 'account-1');
  await insertWorkspace(db, 'workspace-2', 'account-2');
  await insertNotebook(db, 'notebook-1', 'workspace-1');
  return db;
};

describe('section repository', () => {
  it('creates, lists, renames and deletes sections with sort order', async () => {
    const db = await setup();

    const first = await createSection(db, 'account-1', {
      id: 'section-a',
      notebookId: 'notebook-1',
      title: 'A',
    });
    const second = await createSection(db, 'account-1', {
      id: 'section-b',
      notebookId: 'notebook-1',
      title: 'B',
    });
    const third = await createSection(db, 'account-1', {
      id: 'section-c',
      notebookId: 'notebook-1',
      title: 'C',
    });

    assert.deepEqual([first.sortOrder, second.sortOrder, third.sortOrder], [0, 1, 2]);
    assert.deepEqual(
      (await listSections(db, 'account-1', 'notebook-1')).map((section) => section.id),
      ['section-a', 'section-b', 'section-c'],
    );

    const renamed = await renameSection(db, 'account-1', 'section-b', 'B renamed');
    assert.equal(renamed?.title, 'B renamed');
    assert.equal((await getSection(db, 'account-1', 'section-b'))?.title, 'B renamed');

    assert.equal(await deleteSection(db, 'account-1', 'section-a'), true);
    assert.equal(await deleteSection(db, 'account-1', 'section-a'), false);
    assert.deepEqual(
      (await listSections(db, 'account-1', 'notebook-1')).map((section) => section.id),
      ['section-b', 'section-c'],
    );

    db.close();
  });

  it('persists a swapped order on reorder', async () => {
    const db = await setup();
    for (const id of ['section-a', 'section-b', 'section-c']) {
      await createSection(db, 'account-1', { id, notebookId: 'notebook-1', title: id });
    }

    await reorderSections(db, 'account-1', 'notebook-1', [
      'section-c',
      'section-b',
      'section-a',
    ]);

    const sections = await listSections(db, 'account-1', 'notebook-1');
    assert.deepEqual(
      sections.map((section) => section.id),
      ['section-c', 'section-b', 'section-a'],
    );
    assert.deepEqual(
      sections.map((section) => section.sortOrder),
      [0, 1, 2],
    );

    db.close();
  });

  it('keeps pages when their section is deleted', async () => {
    const db = await setup();
    const section = await createSection(db, 'account-1', {
      id: 'section-a',
      notebookId: 'notebook-1',
      title: 'A',
    });
    await db.runAsync(
      `INSERT INTO pages (id, notebook_id, section_id, title, page_number, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      ['page-1', 'notebook-1', section.id, 'Page', 1, TIMESTAMP, TIMESTAMP],
    );

    assert.equal(await deleteSection(db, 'account-1', section.id), true);

    const page = await db.getFirstAsync<{ section_id: string | null }>(
      'SELECT section_id FROM pages WHERE id = ?',
      ['page-1'],
    );
    assert.ok(page);
    assert.equal(page.section_id, null);

    db.close();
  });

  it('isolates sections by account', async () => {
    const db = await setup();
    const section = await createSection(db, 'account-1', {
      id: 'section-a',
      notebookId: 'notebook-1',
      title: 'A',
    });

    await assert.rejects(
      () =>
        createSection(db, 'account-2', {
          id: 'section-x',
          notebookId: 'notebook-1',
          title: 'X',
        }),
      /not owned/,
    );
    assert.equal(await getSection(db, 'account-2', section.id), null);
    assert.equal(await renameSection(db, 'account-2', section.id, 'Stolen'), null);
    assert.equal(await deleteSection(db, 'account-2', section.id), false);
    await assert.rejects(
      () => reorderSections(db, 'account-2', 'notebook-1', [section.id]),
      /not owned/,
    );

    assert.equal((await getSection(db, 'account-1', section.id))?.title, 'A');

    db.close();
  });
});
