import pg from 'pg';
import env from '../config/env.js';
import logger from '../utils/logger.js';
import { memoryStore } from './memoryStore.js';

const { Pool } = pg;

let pool = null;
let activeMode = env.DB_MODE === 'memory' || !env.DATABASE_URL ? 'memory' : 'uninitialized';

export function getPool() {
  if (!pool && env.DATABASE_URL && env.DB_MODE !== 'memory') {
    pool = new Pool({
      connectionString: env.DATABASE_URL,
      max: 20,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 2_500,
    });
    pool.on('error', (err) => {
      logger.error('PostgreSQL pool error:', err.message);
    });
  }
  return pool;
}

/**
 * Initialize database connectivity.
 * In 'auto' mode, uses PostgreSQL when reachable and falls back to the in-memory parity store otherwise.
 */
export async function initDb() {
  if (env.DB_MODE === 'memory' || !env.DATABASE_URL) {
    activeMode = 'memory';
    return activeMode;
  }

  const pgPool = getPool();
  try {
    const client = await pgPool.connect();
    try {
      await client.query('SELECT 1');
    } finally {
      client.release();
    }
    activeMode = 'postgres';
    logger.info('Connected to PostgreSQL database pool.');
    return activeMode;
  } catch (err) {
    if (env.DB_MODE === 'postgres') {
      throw err;
    }
    logger.warn(`PostgreSQL unavailable (${err.message}). Using in-memory parity store.`);
    activeMode = 'memory';
    try {
      await pgPool.end();
    } catch {
      // ignore cleanup error
    }
    pool = null;
    return activeMode;
  }
}

export function getDbMode() {
  if (activeMode === 'uninitialized') {
    return env.DB_MODE === 'memory' || !env.DATABASE_URL ? 'memory' : 'memory';
  }
  return activeMode;
}

export function isPostgresMode() {
  return activeMode === 'postgres';
}

export async function query(text, params = []) {
  if (activeMode !== 'postgres') {
    throw new Error('query() called while in memory mode');
  }
  return getPool().query(text, params);
}

/**
 * Execute a callback inside a database transaction (PostgreSQL BEGIN/COMMIT or MemoryStore atomic lock).
 */
export async function withTransaction(fn) {
  if (activeMode === 'postgres') {
    const client = await getPool().connect();
    try {
      await client.query('BEGIN');
      const result = await fn({ mode: 'postgres', client });
      await client.query('COMMIT');
      return result;
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      throw err;
    } finally {
      client.release();
    }
  }

  return memoryStore.runTransaction((store) => fn({ mode: 'memory', store }));
}

export async function closeDb() {
  if (pool) {
    await pool.end();
    pool = null;
  }
  activeMode = 'uninitialized';
}
