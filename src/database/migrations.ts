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

/**
 * Schema v2: practice attempts. Attempts are account-scoped rows; answers hang
 * off their attempt, so account scoping for answers is a join away. An answer
 * is written locally as `pending` first and only becomes `saved` after the LMS
 * acknowledged the exact value.
 */
const practiceAttempts: Migration = {
  version: 2,
  name: 'practice-attempts',
  up: async (db) => {
    await db.execAsync(`
      CREATE TABLE practice_attempts (
        id TEXT PRIMARY KEY NOT NULL,
        account_id TEXT NOT NULL,
        practice_set_id TEXT NOT NULL,
        practice_set_title TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'in-progress'
          CHECK (status IN ('in-progress', 'completed')),
        started_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        completed_at TEXT,
        score REAL,
        max_score REAL,
        correct_count INTEGER,
        question_count INTEGER
      );
      CREATE INDEX practice_attempts_account_idx
        ON practice_attempts (account_id, practice_set_id, status, started_at);

      CREATE TABLE practice_answers (
        attempt_id TEXT NOT NULL REFERENCES practice_attempts (id) ON DELETE CASCADE,
        question_id TEXT NOT NULL,
        question_index INTEGER NOT NULL,
        value_kind TEXT NOT NULL CHECK (value_kind IN ('choice', 'text')),
        choice_id TEXT,
        text_value TEXT,
        status TEXT NOT NULL DEFAULT 'pending'
          CHECK (status IN ('pending', 'saved', 'failed')),
        updated_at TEXT NOT NULL,
        saved_at TEXT,
        error_message TEXT,
        PRIMARY KEY (attempt_id, question_id),
        CHECK (
          (value_kind = 'choice' AND choice_id IS NOT NULL AND text_value IS NULL)
          OR (value_kind = 'text' AND text_value IS NOT NULL AND choice_id IS NULL)
        )
      );
      CREATE INDEX practice_answers_attempt_idx
        ON practice_answers (attempt_id, question_index);
    `);
  },
};

/**
 * Schema v3: examination attempts and their answers. Both tables are
 * account-scoped, and answers cascade with their attempt so a deleted attempt
 * can never leave orphaned student work behind. The server timestamps and the
 * device time at capture are stored together so the timer survives a restart
 * without trusting the device clock.
 */
const examinationPersistence: Migration = {
  version: 3,
  name: 'examination-persistence',
  up: async (db) => {
    await db.execAsync(`
      CREATE TABLE examination_attempts (
        id TEXT PRIMARY KEY NOT NULL,
        account_id TEXT NOT NULL,
        examination_id TEXT NOT NULL,
        examination_title TEXT NOT NULL DEFAULT '',
        status TEXT NOT NULL,
        started_at TEXT NOT NULL,
        expires_at TEXT NOT NULL,
        server_time TEXT NOT NULL,
        device_time_ms INTEGER NOT NULL,
        offline_answering TEXT NOT NULL DEFAULT 'forbidden',
        submission_id TEXT,
        revision INTEGER NOT NULL DEFAULT 0,
        result_json TEXT,
        updated_at TEXT NOT NULL
      );
      CREATE INDEX examination_attempts_account_idx
        ON examination_attempts (account_id, examination_id, updated_at);

      CREATE TABLE examination_answers (
        attempt_id TEXT NOT NULL REFERENCES examination_attempts (id) ON DELETE CASCADE,
        account_id TEXT NOT NULL,
        question_id TEXT NOT NULL,
        answer_json TEXT,
        revision INTEGER NOT NULL,
        save_state TEXT NOT NULL,
        operation_id TEXT,
        updated_at TEXT NOT NULL,
        PRIMARY KEY (attempt_id, question_id)
      );
      CREATE INDEX examination_answers_pending_idx
        ON examination_answers (account_id, save_state, updated_at);
    `);
  },
};

export const migrations: Migration[] = [workspaceFoundation, practiceAttempts, examinationPersistence];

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
