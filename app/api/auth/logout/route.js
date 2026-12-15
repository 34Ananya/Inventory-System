export const runtime = "nodejs";
export const dynamic = "force-dynamic";
import { NextResponse } from 'next/server';
import { HUMAN_COOKIE } from '@backend/lib/auth.js';
export async function POST(req) {
  const res = NextResponse.redirect(new URL('/login', req.url), 303);
  res.cookies.delete(HUMAN_COOKIE);
  return res;
}
