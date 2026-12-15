// Authentication for humans (email+password -> httpOnly JWT cookie) and agents
// (client credentials -> short-lived bearer JWT, or direct API key "client_id.client_secret").
import bcrypt from 'bcryptjs';
import { SignJWT, jwtVerify } from 'jose';
import { q } from '../db/client.js';
import { HttpError, principalFrom } from './rbac.js';

export const HUMAN_COOKIE = 'session';
export const AGENT_COOKIE = 'agent_session';
const ISSUER = 'agentic-ecommerce-admin';

function secret() {
  const s = process.env.JWT_SECRET || 'dev-only-insecure-secret-change-me-please-32chars';
  if (!process.env.JWT_SECRET && process.env.NODE_ENV === 'production') console.warn('JWT_SECRET is not set; using an insecure default');
  return new TextEncoder().encode(s);
}

async function sign(payload, ttl) {
  return new SignJWT(payload).setProtectedHeader({ alg: 'HS256' }).setIssuer(ISSUER).setIssuedAt().setExpirationTime(ttl).sign(secret());
}

export async function verifyToken(token, typ) {
  try {
    const { payload } = await jwtVerify(token, secret(), { issuer: ISSUER });
    if (typ && payload.typ !== typ) return null;
    return payload;
  } catch {
    return null;
  }
}

export const signShort = (payload, ttl = '5m') => sign(payload, ttl);

// ---------- Humans ----------
export async function loginHuman(email, password) {
  const [u] = await q('SELECT id,email,name,role,password_hash FROM users WHERE lower(email)=lower($1)', [String(email || '').trim()]);
  if (!u || !bcrypt.compareSync(String(password || ''), u.password_hash)) throw new HttpError(401, 'Invalid email or password');
  const token = await sign({ typ: 'human', sub: String(u.id), email: u.email, name: u.name, role: u.role }, '8h');
  return { token, user: { id: u.id, email: u.email, name: u.name, role: u.role } };
}

export async function humanFromToken(token) {
  const p = token && (await verifyToken(token, 'human'));
  if (!p) return null;
  const [u] = await q('SELECT id,email,name,role FROM users WHERE id=$1', [Number(p.sub)]);
  return u ? principalFrom('human', u) : null;
}

export async function getHuman(req) {
  return humanFromToken(req.cookies?.get?.(HUMAN_COOKIE)?.value);
}

// ---------- Agents ----------
async function findAgent(clientId) {
  const [a] = await q('SELECT id,name,client_id,secret_hash,role,active FROM agents WHERE client_id=$1', [String(clientId || '')]);
  return a;
}

export async function verifyAgentCredentials(clientId, clientSecret) {
  const a = await findAgent(clientId);
  if (!a || !a.active || !bcrypt.compareSync(String(clientSecret || ''), a.secret_hash)) throw new HttpError(401, 'Invalid agent credentials or agent revoked');
  await q('UPDATE agents SET last_used_at=now() WHERE id=$1', [a.id]);
  return a;
}

export async function issueAgentToken(clientId, clientSecret) {
  const a = await verifyAgentCredentials(clientId, clientSecret);
  const p = principalFrom('agent', a);
  const ttl = Number(process.env.AGENT_TOKEN_TTL_SECONDS || 3600);
  const token = await sign({ typ: 'agent', sub: String(a.id), client_id: a.client_id, role: a.role, scope: p.permissions.join(' ') }, `${ttl}s`);
  return { access_token: token, token_type: 'Bearer', expires_in: ttl, scope: p.permissions.join(' '), agent: { client_id: a.client_id, name: a.name, role: a.role } };
}

export async function agentFromCredential(raw) {
  if (!raw) return null;
  const cred = raw.trim();
  if (cred.split('.').length === 3) {
    const p = await verifyToken(cred, 'agent');
    if (!p) return null;
    const a = await findAgent(p.client_id);
    return a && a.active ? principalFrom('agent', a) : null; // revocation is enforced on every call
  }
  const i = cred.indexOf('.');
  const sep = i > 0 ? i : cred.indexOf(':');
  if (sep <= 0) return null;
  try {
    const a = await verifyAgentCredentials(cred.slice(0, sep), cred.slice(sep + 1));
    return principalFrom('agent', a);
  } catch {
    return null;
  }
}

/** Agents authenticate with Authorization: Bearer <jwt|api_key>, X-API-Key, or the agent HTML login cookie. */
export async function getAgent(req) {
  const h = req.headers.get('authorization') || '';
  const bearer = h.toLowerCase().startsWith('bearer ') ? h.slice(7) : null;
  return agentFromCredential(bearer || req.headers.get('x-api-key') || req.cookies?.get?.(AGENT_COOKIE)?.value);
}

export async function requireAgent(req) {
  const a = await getAgent(req);
  if (!a) throw new HttpError(401, 'Agent authentication required. POST /api/agent/v1/auth/token with client_id and client_secret, then send Authorization: Bearer <access_token>.');
  return a;
}

export async function requireHuman(req) {
  const u = await getHuman(req);
  if (!u) throw new HttpError(401, 'Login required');
  return u;
}

export function cookieOptions(maxAge) {
  return { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', maxAge };
}
