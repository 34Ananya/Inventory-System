// Database client: real PostgreSQL (Neon / Supabase / Vercel Postgres) when DATABASE_URL is set,
// otherwise PGlite (Postgres compiled to WASM) so the app runs with zero setup.
import { SCHEMA } from './schema.js';
import { seedDatabase } from './seed.js';

const g = globalThis;

async function createClient() {
  const url = process.env.DATABASE_URL;
  if (url) {
    const pg = (await import('pg')).default;
    const local = /localhost|127\.0\.0\.1/.test(url);
    const pool = new pg.Pool({
      connectionString: url,
      max: Number(process.env.DB_POOL_MAX || 3),
      ssl: local || /sslmode=disable/.test(url) ? undefined : { rejectUnauthorized: false },
    });
    return {
      kind: 'postgres',
      query: (text, params = []) => pool.query(text, params),
      exec: (text) => pool.query(text),
      async tx(fn) {
        const c = await pool.connect();
        try {
          await c.query('BEGIN');
          const r = await fn({ query: (t, p = []) => c.query(t, p) });
          await c.query('COMMIT');
          return r;
        } catch (e) {
          await c.query('ROLLBACK').catch(() => {});
          throw e;
        } finally {
          c.release();
        }
      },
    };
  }
  const { PGlite } = await import('@electric-sql/pglite');
  // On Vercel the filesystem is read-only, so PGlite runs in memory (re-seeded on cold start).
  // Set DATABASE_URL in production for persistent data.
  const dir = process.env.VERCEL ? null : process.env.PGLITE_DIR || './.data/pglite';
  const db = dir ? new PGlite(dir) : new PGlite();
  await db.waitReady;
  return {
    kind: process.env.VERCEL ? 'pglite-memory' : 'pglite-file',
    query: (text, params = []) => db.query(text, params),
    exec: (text) => db.exec(text),
    tx: (fn) => db.transaction((t) => fn({ query: (q, p = []) => t.query(q, p) })),
  };
}

async function init() {
  const db = await createClient();
  await db.exec(SCHEMA);
  const { rows } = await db.query("SELECT value FROM app_meta WHERE key='seeded'");
  if (!rows.length) await seedDatabase(db);
  return db;
}

export function getDb() {
  if (!g.__ecomDb) {
    g.__ecomDb = init().catch((e) => {
      g.__ecomDb = null;
      throw e;
    });
  }
  return g.__ecomDb;
}

export async function q(text, params) {
  const db = await getDb();
  return (await db.query(text, params)).rows;
}
