export const runtime = "nodejs";
export const dynamic = "force-dynamic";
import { handler } from '@backend/lib/http.js';
import { requireHuman } from '@backend/lib/auth.js';
import { exportDataset } from '@backend/lib/services.js';
import { toFile } from '@backend/lib/excel.js';
export const GET = handler(async (req) => {
  const u = await requireHuman(req);
  const sp = req.nextUrl.searchParams;
  const dataset = ['sales', 'products', 'inventory'].includes(sp.get('dataset')) ? sp.get('dataset') : 'inventory';
  const rows = await exportDataset(u, dataset, { low_stock: sp.get('low_stock') === '1', category: sp.get('category') || undefined, days: sp.get('days') ? Number(sp.get('days')) : undefined });
  const f = toFile(rows, { format: sp.get('format') === 'csv' ? 'csv' : 'xlsx', sheet: dataset });
  const name = `blackberrys-${dataset}${sp.get('low_stock') === '1' ? '-low-stock' : ''}-${new Date().toISOString().slice(0, 10)}.${f.ext}`;
  return new Response(f.body, { headers: { 'content-type': f.type, 'content-disposition': `attachment; filename="${name}"`, 'cache-control': 'no-store' } });
});
