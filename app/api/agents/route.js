export const runtime = "nodejs";
export const dynamic = "force-dynamic";
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { handler, json, readBody } from '@backend/lib/http.js';
import { requireHuman } from '@backend/lib/auth.js';
import { authorize } from '@backend/lib/services.js';
import { q } from '@backend/db/client.js';
import { audit } from '@backend/lib/audit.js';
import { HttpError } from '@backend/lib/rbac.js';
export const GET = handler(async (req) => {
  const u = await requireHuman(req);
  await authorize(u, 'agents:manage', 'agents.list', 'ui');
  return json({ ok: true, items: await q('SELECT id,name,client_id,role,active,created_by,last_used_at,created_at FROM agents ORDER BY id') });
});
export const POST = handler(async (req) => {
  const u = await requireHuman(req);
  await authorize(u, 'agents:manage', 'agents.create', 'ui');
  const { name, role } = await readBody(req);
  if (!name || !['agent_reader', 'agent_inventory', 'agent_admin'].includes(role)) throw new HttpError(400, 'name and a valid agent role are required');
  const client_id = 'agt_' + crypto.randomBytes(5).toString('hex');
  const client_secret = 'sk_' + crypto.randomBytes(18).toString('base64url');
  await q('INSERT INTO agents (name,client_id,secret_hash,role,created_by) VALUES ($1,$2,$3,$4,$5)', [name, client_id, bcrypt.hashSync(client_secret, 8), role, u.email]);
  await audit(u, 'agents.create', { details: { client_id, role } });
  return json({ ok: true, data: { name, role, client_id, client_secret, api_key: `${client_id}.${client_secret}` } }, 201);
});
