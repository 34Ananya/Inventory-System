export const runtime = "nodejs";
export const dynamic = "force-dynamic";
import { NextResponse } from 'next/server';
import { agentHtml, htmlPage, loginBody } from '@backend/lib/agent-html.js';
import { issueAgentToken, AGENT_COOKIE, cookieOptions } from '@backend/lib/auth.js';
import { audit } from '@backend/lib/audit.js';
export const GET = agentHtml(async () => ({ title: 'Agent sign in', body: loginBody('Use the client ID and secret issued by a human admin.') }), { requireAuth: false });
export async function POST(req) {
  const f = await req.formData();
  try {
    const t = await issueAgentToken(f.get('client_id'), f.get('client_secret'));
    await audit({ type: 'agent', name: t.agent.client_id, role: t.agent.role }, 'agent.html_login', { channel: 'agent-html' });
    const res = NextResponse.redirect(new URL('/agent', req.url), 303);
    res.cookies.set(AGENT_COOKIE, t.access_token, cookieOptions(t.expires_in));
    return res;
  } catch {
    return htmlPage({ title: 'Agent sign in failed', status: 401, body: '<p role="alert" data-status="401">Invalid agent credentials or agent revoked.</p>' + loginBody('Try again.') });
  }
}
