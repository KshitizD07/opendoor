import env from '../config/env.js';
import { initDb, getDbMode, isPostgresMode, query, withTransaction, closeDb, getPool } from './pool.js';
import { memoryStore } from './memoryStore.js';
import { runMigrations } from './migrate.js';
import { seedDatabase, SEED_IDS } from './seed.js';

let _bootstrapped = false;

/**
 * Ensure DB is initialized and seeded once (safe to call from app boot or tests).
 */
export async function bootstrapDb() {
  if (_bootstrapped) return { mode: getDbMode() };
  const mode = await initDb();
  if (mode === 'postgres') {
    await runMigrations();
  }
  if (env.SEED_ON_BOOT) {
    await seedDatabase();
  }
  _bootstrapped = true;
  return { mode };
}

export {
  initDb,
  getDbMode,
  isPostgresMode,
  query,
  withTransaction,
  closeDb,
  getPool,
  memoryStore,
  runMigrations,
  seedDatabase,
  SEED_IDS,
};
