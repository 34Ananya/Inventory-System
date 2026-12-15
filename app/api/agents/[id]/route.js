export const runtime = "nodejs";
export const dynamic = "force-dynamic";
import { handler, json, readBody } from '@backend/lib/http.js';
import { requireHuman } from '@backend/lib/auth.js';
import { authorize } from '@backend/lib/services.js';
import { q } from '@backend/db/client.js';
import { audit } from '@backend/lib/audit.js';
export const PATCH = handler(async (req, p) => {
  const u = await requireHuman(req);
  await authorize(u, 'agents:manage', 'agents.update', 'ui');
  const { active } = await readBody(req);
  await q('UPDATE agents SET active=$1 WHERE id=$2', [!!active, Number(p.id)]);
  await audit(u, active ? 'agents.activate' : 'agents.revoke', { details: { id: p.id } });
  return json({ ok: true });
});
