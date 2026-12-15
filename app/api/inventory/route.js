export const runtime = "nodejs";
export const dynamic = "force-dynamic";
import { handler, json, readBody } from '@backend/lib/http.js';
import { requireHuman } from '@backend/lib/auth.js';
import { listInventory, updateStock } from '@backend/lib/services.js';
export const GET = handler(async (req) => json({ ok: true, ...(await listInventory(await requireHuman(req), Object.fromEntries(req.nextUrl.searchParams))) }));
export const PATCH = handler(async (req) => json({ ok: true, data: await updateStock(await requireHuman(req), await readBody(req)) }));
