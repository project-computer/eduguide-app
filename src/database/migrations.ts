import type { SqliteDatabase } from './types';

export interface Migration {
  version: number;
  name: string;
  up: (db: SqliteDatabase) => Promise<void>;
}

/**
 * Schema v1: workspace hierarchy. Every child table hangs off a workspace
 * (directly or through a notebook), so account scoping is enforced by joining
 * back to `workspaces.account_id`. Large binaries never live in these tables.
 */
const workspaceFoundation: Migration = {
  version: 1,
  name: 'workspace-foundation',
  up: async (db) => {
    await db.execAsync(`
      CREATE TABLE workspaces (
        id TEXT PRIMARY KEY NOT NULL,
        account_id TEXT NOT NULL,
        name TEXT NOT NULL,
        type TEXT NOT NULL DEFAULT 'personal',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE INDEX workspaces_account_idx ON workspaces (account_id);

      CREATE TABLE folders (
        id TEXT PRIMARY KEY NOT NULL,
        workspace_id TEXT NOT NULL REFERENCES workspaces (id) ON DELETE CASCADE,
        parent_folder_id TEXT REFERENCES folders (id) ON DELETE CASCADE,
        name TEXT NOT NULL,
        sort_order INTEGER NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE INDEX folders_parent_idx ON folders (workspace_id, parent_folder_id, sort_order);

      CREATE TABLE notebooks (
        id TEXT PRIMARY KEY NOT NULL,
        workspace_id TEXT NOT NULL REFERENCES workspaces (id) ON DELETE CASCADE,
        folder_id TEXT REFERENCES folders (id) ON DELETE SET NULL,
        title TEXT NOT NULL,
        cover TEXT,
        sort_order INTEGER NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE INDEX notebooks_folder_idx ON notebooks (workspace_id, folder_id, sort_order);

      CREATE TABLE sections (
        id TEXT PRIMARY KEY NOT NULL,
        notebook_id TEXT NOT NULL REFERENCES notebooks (id) ON DELETE CASCADE,
        title TEXT NOT NULL,
        sort_order INTEGER NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE INDEX sections_notebook_idx ON sections (notebook_id, sort_order);

      CREATE TABLE pages (
        id TEXT PRIMARY KEY NOT NULL,
        notebook_id TEXT NOT NULL REFERENCES notebooks (id) ON DELETE CASCADE,
        section_id TEXT REFERENCES sections (id) ON DELETE SET NULL,
        title TEXT NOT NULL,
        page_number INTEGER NOT NULL,
        document_version INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        UNIQUE (notebook_id, page_number)
      );
      CREATE INDEX pages_section_idx ON pages (section_id, page_number);
    `);
  },
};

export const migrations: Migration[] = [workspaceFoundation];

const assertOrdered = (list: Migration[]): Migration[] => {
  const ordered = [...list].sort((a, b) => a.version - b.version);
  ordered.forEach((migration, index) => {
    if (migration.version !== index + 1) {
      throw new Error(
        `Migration list must be contiguous starting at 1 (got ${ordered.map((entry) => entry.version).join(', ')})`,
      );
    }
  });
  return ordered;
};

/**
 * Applies every pending migration inside its own transaction and records the
 * schema version in `PRAGMA user_version`. Already-applied migrations are
 * never re-run, so existing documents survive upgrades.
 */
export const runMigrations = async (
  db: SqliteDatabase,
  list: Migration[] = migrations,
): Promise<number> => {
  const ordered = assertOrdered(list);
  const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  const currentVersion = row?.user_version ?? 0;
  const latestVersion = ordered.at(-1)?.version ?? 0;

  if (currentVersion > latestVersion) {
    throw new Error(
      `Database schema v${currentVersion} is newer than this app supports (v${latestVersion})`,
    );
  }

  for (const migration of ordered.filter((entry) => entry.version > currentVersion)) {
    await db.withTransactionAsync(async () => {
      await migration.up(db);
      await db.execAsync(`PRAGMA user_version = ${migration.version}`);
    });
  }

  return latestVersion;
};
