export const runtime = "nodejs";
export const dynamic = "force-dynamic";
import { handler, json, readBody } from '@backend/lib/http.js';
import { issueAgentToken } from '@backend/lib/auth.js';
import { audit } from '@backend/lib/audit.js';
export const POST = handler(async (req) => {
  const b = await readBody(req);
  let { client_id, client_secret } = b;
  const basic = req.headers.get('authorization') || '';
  if (!client_id && basic.toLowerCase().startsWith('basic ')) [client_id, client_secret] = Buffer.from(basic.slice(6), 'base64').toString().split(':');
  try {
    const t = await issueAgentToken(client_id, client_secret);
    await audit({ type: 'agent', name: t.agent.client_id, role: t.agent.role }, 'agent.token', { channel: 'agent-api' });
    return json(t, 200, { 'cache-control': 'no-store' });
  } catch (e) {
    await audit({ type: 'agent', name: String(client_id || 'unknown'), role: 'unknown' }, 'agent.token', { allowed: false, channel: 'agent-api' });
    throw e;
  }
});
