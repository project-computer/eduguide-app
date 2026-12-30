import * as SQLite from 'expo-sqlite';

import { runMigrations } from './migrations';
import type { SqliteDatabase } from './types';

export const DATABASE_NAME = 'eduguide.db';

/**
 * Narrows the expo-sqlite API to the interface the data layer depends on, so
 * the same repositories can run against expo-sqlite on device and a Node
 * SQLite driver in integration tests.
 */
const toSqliteDatabase = (database: SQLite.SQLiteDatabase): SqliteDatabase => ({
  execAsync: (source) => database.execAsync(source),
  runAsync: (source, params = []) => database.runAsync(source, params),
  getFirstAsync: <T>(source: string, params = []) => database.getFirstAsync<T>(source, params),
  getAllAsync: <T>(source: string, params = []) => database.getAllAsync<T>(source, params),
  withTransactionAsync: (task) => database.withTransactionAsync(task),
});

let databasePromise: Promise<SqliteDatabase> | null = null;

const openAndMigrate = async (): Promise<SqliteDatabase> => {
  const nativeDatabase = await SQLite.openDatabaseAsync(DATABASE_NAME);
  await nativeDatabase.execAsync(`
    PRAGMA journal_mode = WAL;
    PRAGMA synchronous = NORMAL;
    PRAGMA busy_timeout = 5000;
    PRAGMA foreign_keys = ON;
  `);
  const database = toSqliteDatabase(nativeDatabase);
  await runMigrations(database);
  return database;
};

/**
 * Opens the app database once per process: pragmas and migrations run on the
 * first call and every caller shares the same handle. A failed open is not
 * cached so the next call can retry.
 */
export const openAppDatabase = (): Promise<SqliteDatabase> => {
  if (databasePromise === null) {
    databasePromise = openAndMigrate().catch((error: unknown) => {
      databasePromise = null;
      throw error;
    });
  }
  return databasePromise;
};
