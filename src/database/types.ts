export type SqliteBindValue = string | number | null | Uint8Array;

export interface SqliteRunResult {
  changes: number;
  lastInsertRowId: number;
}

/**
 * The subset of the expo-sqlite async API the data layer depends on.
 * Keeping it narrow lets repositories run against expo-sqlite in the app and
 * against a Node SQLite driver in integration tests.
 */
export interface SqliteDatabase {
  execAsync(source: string): Promise<void>;
  runAsync(source: string, params?: SqliteBindValue[]): Promise<SqliteRunResult>;
  getFirstAsync<T>(source: string, params?: SqliteBindValue[]): Promise<T | null>;
  getAllAsync<T>(source: string, params?: SqliteBindValue[]): Promise<T[]>;
  withTransactionAsync(task: () => Promise<void>): Promise<void>;
}
