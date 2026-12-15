export const runtime = "nodejs";
export const dynamic = "force-dynamic";
import { handler, json } from '@backend/lib/http.js';
import { requireHuman } from '@backend/lib/auth.js';
import { buildDashboard } from '@backend/lib/services.js';
export const GET = handler(async (req) => {
  const days = req.nextUrl.searchParams.get('days');
  return json({ ok: true, data: await buildDashboard(await requireHuman(req), { days: days ? Number(days) : 30 }) });
});
