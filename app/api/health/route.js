export const runtime = "nodejs";
export const dynamic = "force-dynamic";
import { getDb, q } from '@backend/db/client.js';
import { llmProvider } from '@backend/lib/llm.js';
export async function GET() {
  const db = await getDb();
  const [c] = await q('SELECT (SELECT COUNT(*) FROM products)::int AS products, (SELECT COUNT(*) FROM variants)::int AS skus, (SELECT COUNT(*) FROM sales)::int AS sales');
  const meta = Object.fromEntries((await q('SELECT key,value FROM app_meta')).map((r) => [r.key, r.value]));
  return Response.json({ ok: true, database: db.kind, llm: llmProvider() || 'rules-only', ...c, brand: meta.brand, brand_source: meta.brand_source, seeded_at: meta.seeded });
}
