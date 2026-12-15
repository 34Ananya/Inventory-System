export const runtime = "nodejs";
export const dynamic = "force-dynamic";
import { handler, json, readBody } from '@backend/lib/http.js';
import { loginHuman, HUMAN_COOKIE, cookieOptions } from '@backend/lib/auth.js';
import { audit } from '@backend/lib/audit.js';
import { permissionsFor } from '@backend/lib/rbac.js';

export const POST = handler(async (req) => {
  const { email, password } = await readBody(req);
  const { token, user } = await loginHuman(email, password);
  await audit({ type: 'human', name: user.email, role: user.role }, 'auth.login', { channel: 'ui' });
  const res = json({ ok: true, user: { ...user, permissions: permissionsFor(user.role) } });
  res.cookies.set(HUMAN_COOKIE, token, cookieOptions(8 * 3600));
  return res;
});
