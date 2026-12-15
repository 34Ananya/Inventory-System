export const runtime = "nodejs";
export const dynamic = "force-dynamic";
import { handler, json, readBody } from '@backend/lib/http.js';
import { requireHuman } from '@backend/lib/auth.js';
import { listSales, recordSale } from '@backend/lib/services.js';
export const GET = handler(async (req) => json({ ok: true, ...(await listSales(await requireHuman(req), Object.fromEntries(req.nextUrl.searchParams))) }));
export const POST = handler(async (req) => json({ ok: true, data: await recordSale(await requireHuman(req), await readBody(req)) }, 201));
