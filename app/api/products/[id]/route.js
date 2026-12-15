export const runtime = "nodejs";
export const dynamic = "force-dynamic";
import { handler, json, readBody } from '@backend/lib/http.js';
import { requireHuman } from '@backend/lib/auth.js';
import { getProduct, updateProduct, deleteProduct } from '@backend/lib/services.js';
export const GET = handler(async (req, p) => json({ ok: true, data: await getProduct(await requireHuman(req), p.id) }));
export const PATCH = handler(async (req, p) => json({ ok: true, data: await updateProduct(await requireHuman(req), p.id, await readBody(req)) }));
export const DELETE = handler(async (req, p) => json({ ok: true, data: await deleteProduct(await requireHuman(req), p.id) }));
