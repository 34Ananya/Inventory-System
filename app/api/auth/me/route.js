export const runtime = "nodejs";
export const dynamic = "force-dynamic";
import { handler, json } from '@backend/lib/http.js';
import { requireHuman } from '@backend/lib/auth.js';
export const GET = handler(async (req) => json({ ok: true, user: await requireHuman(req) }));
