import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { createTestDatabase, type TestDatabase } from '@/database/__tests__/helpers/test-database';
import { runMigrations } from '@/database/migrations';

import {
  createPage,
  deletePage,
  getPage,
  listPages,
  renamePage,
  reorderPages,
} from '../repositories/page-repository';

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

const insertSection = async (db: TestDatabase, id: string, notebookId: string): Promise<void> => {
  await db.runAsync(
    `INSERT INTO sections (id, notebook_id, title, sort_order, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [id, notebookId, 'Section', 0, TIMESTAMP, TIMESTAMP],
  );
};

const setup = async (): Promise<TestDatabase> => {
  const db = createTestDatabase();
  await runMigrations(db);
  await insertWorkspace(db, 'workspace-1', 'account-1');
  await insertWorkspace(db, 'workspace-2', 'account-2');
  await insertNotebook(db, 'notebook-1', 'workspace-1');
  await insertNotebook(db, 'notebook-2', 'workspace-1');
  return db;
};

describe('page repository', () => {
  it('assigns increasing page numbers and lists pages in order', async () => {
    const db = await setup();

    const first = await createPage(db, 'account-1', {
      id: 'page-a',
      notebookId: 'notebook-1',
      title: 'A',
    });
    const second = await createPage(db, 'account-1', {
      id: 'page-b',
      notebookId: 'notebook-1',
      title: 'B',
    });
    const third = await createPage(db, 'account-1', {
      id: 'page-c',
      notebookId: 'notebook-1',
      title: 'C',
    });

    assert.deepEqual([first.pageNumber, second.pageNumber, third.pageNumber], [1, 2, 3]);
    assert.equal(first.documentVersion, 1);
    assert.equal(first.sectionId, null);

    const pages = await listPages(db, 'account-1', 'notebook-1');
    assert.deepEqual(
      pages.map((page) => page.id),
      ['page-a', 'page-b', 'page-c'],
    );
    assert.deepEqual(
      pages.map((page) => page.pageNumber),
      [1, 2, 3],
    );

    db.close();
  });

  it('reorders pages without violating the unique page number', async () => {
    const db = await setup();
    for (const id of ['page-a', 'page-b', 'page-c']) {
      await createPage(db, 'account-1', { id, notebookId: 'notebook-1', title: id });
    }

    await reorderPages(db, 'account-1', 'notebook-1', ['page-c', 'page-a', 'page-b']);

    const pages = await listPages(db, 'account-1', 'notebook-1');
    assert.deepEqual(
      pages.map((page) => page.id),
      ['page-c', 'page-a', 'page-b'],
    );
    assert.deepEqual(
      pages.map((page) => page.pageNumber),
      [1, 2, 3],
    );
    assert.equal((await getPage(db, 'account-1', 'page-c'))?.pageNumber, 1);
    assert.equal((await getPage(db, 'account-1', 'page-a'))?.pageNumber, 2);
    assert.equal((await getPage(db, 'account-1', 'page-b'))?.pageNumber, 3);

    await assert.rejects(
      () => reorderPages(db, 'account-1', 'notebook-1', ['page-c', 'page-c', 'page-a']),
      /duplicate/,
    );
    assert.deepEqual(
      (await listPages(db, 'account-1', 'notebook-1')).map((page) => page.id),
      ['page-c', 'page-a', 'page-b'],
    );

    db.close();
  });

  it('renames and deletes a page', async () => {
    const db = await setup();
    await createPage(db, 'account-1', { id: 'page-a', notebookId: 'notebook-1', title: 'A' });

    const renamed = await renamePage(db, 'account-1', 'page-a', 'Renamed');
    assert.equal(renamed?.title, 'Renamed');
    assert.equal((await getPage(db, 'account-1', 'page-a'))?.title, 'Renamed');

    assert.equal(await deletePage(db, 'account-1', 'page-a'), true);
    assert.equal(await deletePage(db, 'account-1', 'page-a'), false);
    assert.equal(await getPage(db, 'account-1', 'page-a'), null);

    db.close();
  });

  it('rejects sections from another notebook and foreign notebooks', async () => {
    const db = await setup();
    await insertSection(db, 'section-2', 'notebook-2');

    await assert.rejects(
      () =>
        createPage(db, 'account-1', {
          id: 'page-x',
          notebookId: 'notebook-1',
          sectionId: 'section-2',
          title: 'X',
        }),
      /does not belong/,
    );
    await assert.rejects(
      () => createPage(db, 'account-2', { id: 'page-y', notebookId: 'notebook-1', title: 'Y' }),
      /not owned/,
    );

    db.close();
  });

  it('isolates pages by account', async () => {
    const db = await setup();
    const page = await createPage(db, 'account-1', {
      id: 'page-a',
      notebookId: 'notebook-1',
      title: 'A',
    });

    assert.equal(await getPage(db, 'account-2', page.id), null);
    assert.equal(await renamePage(db, 'account-2', page.id, 'Stolen'), null);
    assert.equal(await deletePage(db, 'account-2', page.id), false);
    await assert.rejects(
      () => reorderPages(db, 'account-2', 'notebook-1', [page.id]),
      /not owned/,
    );

    assert.equal((await getPage(db, 'account-1', page.id))?.title, 'A');

    db.close();
  });

  it('keeps pages after the database is closed and reopened', async () => {
    const directory = mkdtempSync(join(tmpdir(), 'eduguide-pages-'));
    const path = join(directory, 'test.db');

    const first = createTestDatabase(path);
    await runMigrations(first);
    await insertWorkspace(first, 'workspace-1', 'account-1');
    await insertNotebook(first, 'notebook-1', 'workspace-1');
    await createPage(first, 'account-1', { id: 'page-a', notebookId: 'notebook-1', title: 'Durable' });
    first.close();

    const second = createTestDatabase(path);
    await runMigrations(second);
    const pages = await listPages(second, 'account-1', 'notebook-1');

    assert.deepEqual(
      pages.map((page) => page.id),
      ['page-a'],
    );
    assert.equal(pages[0]?.title, 'Durable');
    second.close();
  });
});
