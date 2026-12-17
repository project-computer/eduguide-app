/**
 * Lazily opened app database for the examination screens. Opening runs the
 * migrations, and the promise is shared so two screens never open (and
 * migrate) the same file concurrently.
 */

import { openAppDatabase } from '@/database';
import type { SqliteDatabase } from '@/database/types';

let databasePromise: Promise<SqliteDatabase> | null = null;

export const getExaminationDatabase = (): Promise<SqliteDatabase> => {
  databasePromise ??= openAppDatabase();
  return databasePromise;
};
