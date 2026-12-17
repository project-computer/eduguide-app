import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { migrations, runMigrations, type Migration } from '@/database/migrations';
import { createTestDatabase } from './helpers/test-database';

// Kept after the last real migration so this test never collides with one.
const NEXT_VERSION = (migrations.at(-1)?.version ?? 0) + 1;

const addSyncState: Migration = {
  version: NEXT_VERSION,
  name: 'add-sync-state',
  up: async (db) => {
    await db.execAsync('CREATE TABLE sync_state (id TEXT PRIMARY KEY NOT NULL)');
  },
};

const insertWorkspace = (db: ReturnType<typeof createTestDatabase>, id: string) =>
  db.runAsync(
    `INSERT INTO workspaces (id, account_id, name, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?)`,
    [id, 'account-1', 'Personal', '2026-12-17T00:00:00Z', '2026-12-17T00:00:00Z'],
  );

describe('runMigrations', () => {
  it('applies the schema and records the schema version', async () => {
    const db = createTestDatabase();
    const version = await runMigrations(db);

    assert.equal(version, migrations.at(-1)?.version);
    const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
    assert.equal(row?.user_version, version);
    const tables = await db.getAllAsync<{ name: string }>(
      "SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name",
    );
    const names = tables.map((table) => table.name);
    for (const table of [
      'workspaces',
      'folders',
      'notebooks',
      'sections',
      'pages',
      'practice_attempts',
      'practice_answers',
      'examination_attempts',
      'examination_answers',
    ]) {
      assert.ok(names.includes(table), `missing table ${table}`);
    }
    db.close();
  });

  it('preserves existing documents when upgrading an older schema', async () => {
    const db = createTestDatabase();
    await runMigrations(db, migrations.filter((migration) => migration.version <= 1));
    await insertWorkspace(db, 'workspace-1');

    const version = await runMigrations(db, [...migrations, addSyncState]);

    assert.equal(version, addSyncState.version);
    const workspace = await db.getFirstAsync<{ id: string }>('SELECT id FROM workspaces');
    assert.equal(workspace?.id, 'workspace-1');
    const syncState = await db.getFirstAsync<{ name: string }>(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'sync_state'",
    );
    assert.equal(syncState?.name, 'sync_state');
    db.close();
  });

  it('does not re-run already applied migrations', async () => {
    const db = createTestDatabase();
    await runMigrations(db);
    await insertWorkspace(db, 'workspace-1');

    await runMigrations(db);

    const count = await db.getFirstAsync<{ count: number }>(
      'SELECT COUNT(*) AS count FROM workspaces',
    );
    assert.equal(count?.count, 1);
    db.close();
  });

  it('keeps rows after the database is closed and reopened', async () => {
    const directory = mkdtempSync(join(tmpdir(), 'eduguide-db-'));
    const path = join(directory, 'test.db');

    const first = createTestDatabase(path);
    await runMigrations(first);
    await insertWorkspace(first, 'workspace-1');
    first.close();

    const second = createTestDatabase(path);
    const version = await runMigrations(second);
    const workspace = await second.getFirstAsync<{ id: string }>('SELECT id FROM workspaces');

    assert.equal(version, migrations.at(-1)?.version);
    assert.equal(workspace?.id, 'workspace-1');
    second.close();
  });

  it('rolls back a failed migration', async () => {
    const db = createTestDatabase();
    const failing: Migration = {
      version: 1,
      name: 'failing',
      up: async (migrationDb) => {
        await migrationDb.execAsync('CREATE TABLE half_done (id TEXT PRIMARY KEY NOT NULL)');
        throw new Error('boom');
      },
    };

    await assert.rejects(() => runMigrations(db, [failing]), /boom/);

    const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
    assert.equal(row?.user_version, 0);
    const table = await db.getFirstAsync<{ name: string }>(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'half_done'",
    );
    assert.equal(table, null);
    db.close();
  });

  it('refuses a database from a newer schema version', async () => {
    const db = createTestDatabase();
    await db.execAsync('PRAGMA user_version = 99');

    await assert.rejects(() => runMigrations(db), /newer than this app supports/);
    db.close();
  });

  it('rejects a migration list with gaps or duplicates', async () => {
    const db = createTestDatabase();
    const duplicate: Migration = { version: 1, name: 'duplicate', up: async () => {} };

    await assert.rejects(() => runMigrations(db, [...migrations, duplicate]), /contiguous/);
    db.close();
  });
});
