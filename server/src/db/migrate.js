import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getPool, initDb, isPostgresMode, closeDb } from './pool.js';
import logger from '../utils/logger.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const MIGRATIONS_DIR = path.resolve(__dirname, 'migrations');

/**
 * Run all SQL migrations in server/src/db/migrations/ against PostgreSQL.
 * Records applied filenames in schema_migrations so reruns are idempotent.
 */
export async function runMigrations() {
  await initDb();
  if (!isPostgresMode()) {
    logger.info('Skipping SQL migration runner in memory parity mode.');
    return { mode: 'memory', applied: [] };
  }

  const pool = getPool();
  const files = (await fs.readdir(MIGRATIONS_DIR))
    .filter((f) => f.endsWith('.sql'))
    .sort();

  const client = await pool.connect();
  const applied = [];

  try {
    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        filename   text PRIMARY KEY,
        applied_at timestamptz NOT NULL DEFAULT now()
      );
    `);

    const { rows } = await client.query('SELECT filename FROM schema_migrations');
    const existing = new Set(rows.map((r) => r.filename));

    for (const file of files) {
      if (existing.has(file)) continue;

      const sql = await fs.readFile(path.join(MIGRATIONS_DIR, file), 'utf8');
      await client.query('BEGIN');
      try {
        await client.query(sql);
        await client.query('INSERT INTO schema_migrations (filename) VALUES ($1)', [file]);
        await client.query('COMMIT');
        applied.push(file);
        logger.info(`Applied migration: ${file}`);
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      }
    }
  } finally {
    client.release();
  }

  return { mode: 'postgres', applied };
}

// Allow direct CLI execution: `node src/db/migrate.js`
if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  runMigrations()
    .then(async (res) => {
      logger.info('Migration check complete:', res);
      await closeDb();
      process.exit(0);
    })
    .catch(async (err) => {
      logger.error('Migration failed:', err);
      await closeDb();
      process.exit(1);
    });
}
