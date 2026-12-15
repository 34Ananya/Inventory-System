export const runtime = "nodejs";
export const dynamic = "force-dynamic";
import { NextResponse } from 'next/server';
import { AGENT_COOKIE } from '@backend/lib/auth.js';
export async function POST(req) {
  const res = NextResponse.redirect(new URL('/agent', req.url), 303);
  res.cookies.delete(AGENT_COOKIE);
  return res;
}
export const GET = POST;
