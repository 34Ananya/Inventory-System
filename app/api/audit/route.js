export const runtime = "nodejs";
export const dynamic = "force-dynamic";
import { handler, json } from '@backend/lib/http.js';
import { requireHuman } from '@backend/lib/auth.js';
import { authorize } from '@backend/lib/services.js';
import { q } from '@backend/db/client.js';
export const GET = handler(async (req) => {
  const u = await requireHuman(req);
  await authorize(u, 'audit:read', 'audit.list', 'ui');
  const only = req.nextUrl.searchParams.get('actor_type');
  const rows = await q(`SELECT id,actor_type,actor,action,channel,allowed,details,created_at FROM audit_log ${only ? 'WHERE actor_type=$1' : ''} ORDER BY id DESC LIMIT 200`, only ? [only] : []);
  return json({ ok: true, items: rows });
});
