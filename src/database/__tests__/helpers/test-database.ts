import { DatabaseSync } from 'node:sqlite';

import type { SqliteBindValue, SqliteDatabase } from '@/database/types';

export interface TestDatabase extends SqliteDatabase {
  close: () => void;
}

/**
 * Node-backed implementation of the data layer's SqliteDatabase interface.
 * Pass a file path to test durability across close/reopen, or omit it for an
 * in-memory database.
 */
export const createTestDatabase = (location = ':memory:'): TestDatabase => {
  const database = new DatabaseSync(location);
  database.exec('PRAGMA foreign_keys = ON');

  const bind = (params: SqliteBindValue[] = []): SqliteBindValue[] => params;

  return {
    execAsync: async (source) => {
      database.exec(source);
    },
    runAsync: async (source, params) => {
      const result = database.prepare(source).run(...bind(params));
      return {
        changes: Number(result.changes),
        lastInsertRowId: Number(result.lastInsertRowid),
      };
    },
    getFirstAsync: async <T>(source: string, params?: SqliteBindValue[]) => {
      const row = database.prepare(source).get(...bind(params));
      return (row as T | undefined) ?? null;
    },
    getAllAsync: async <T>(source: string, params?: SqliteBindValue[]) =>
      database.prepare(source).all(...bind(params)) as T[],
    withTransactionAsync: async (task) => {
      database.exec('BEGIN');
      try {
        await task();
        database.exec('COMMIT');
      } catch (error) {
        database.exec('ROLLBACK');
        throw error;
      }
    },
    close: () => {
      database.close();
    },
  };
};
