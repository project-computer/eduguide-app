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

/**
 * Opens the app database, enables the pragmas the schema relies on and brings
 * the schema up to date. Foreign keys are what make deletes cascade correctly,
 * so they are enabled before any migration runs.
 */
export const openAppDatabase = async (): Promise<SqliteDatabase> => {
  const nativeDatabase = await SQLite.openDatabaseAsync(DATABASE_NAME);
  await nativeDatabase.execAsync(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
  `);
  const database = toSqliteDatabase(nativeDatabase);
  await runMigrations(database);
  return database;
};
