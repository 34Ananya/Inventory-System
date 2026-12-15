// npm run seed  -> creates schema + seeds (uses DATABASE_URL if set, else local PGlite at ./.data)
// npm run seed -- --reset  -> drops all tables first
import pg from 'pg';
import fs from 'node:fs';
const schema = fs.readFileSync(new URL('../backend/db/schema.sql', import.meta.url), 'utf8');
const reset = process.argv.includes('--reset');
const DROP = 'DROP TABLE IF EXISTS audit_log, sales, variants, products, agents, users, app_meta CASCADE;';

let db;
if (process.env.DATABASE_URL) {
  const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, ssl: /localhost|127\.0\.0\.1/.test(process.env.DATABASE_URL) ? undefined : { rejectUnauthorized: false } });
  db = { query: (t, p) => pool.query(t, p), end: () => pool.end() };
} else {
  const { PGlite } = await import('@electric-sql/pglite');
  const l = new PGlite(process.env.PGLITE_DIR || './.data/pglite');
  db = { query: (t, p) => (p ? l.query(t, p) : l.exec(t)), end: () => l.close() };
}
if (reset) await db.query(DROP);
await db.query(schema);
console.log(`schema ready${reset ? ' (reset)' : ''}. The app seeds users, agents, the live brand catalog and sales on first request (BRAND_URL=${process.env.BRAND_URL || 'https://www.blackberrys.com'}).`);
console.log('Start the app (npm run dev) and open /api/health to trigger + verify seeding.');
await db.end();
