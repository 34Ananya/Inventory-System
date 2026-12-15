import { NextResponse } from 'next/server';
import { HttpError } from './rbac.js';

export const json = (data, status = 200, headers = {}) => NextResponse.json(data, { status, headers });

/** Wrap a route handler: consistent JSON envelope + error mapping */
export function handler(fn) {
  return async (req, ctx) => {
    try {
      const params = ctx?.params ? await ctx.params : {};
      return await fn(req, params);
    } catch (e) {
      if (e instanceof HttpError) return json({ ok: false, error: { status: e.status, message: e.message, ...e.extra } }, e.status);
      console.error(e);
      return json({ ok: false, error: { status: 500, message: e.message || 'Internal error' } }, 500);
    }
  };
}

export async function readBody(req) {
  const ct = req.headers.get('content-type') || '';
  if (ct.includes('application/json')) return req.json().catch(() => ({}));
  if (ct.includes('form')) {
    const f = await req.formData();
    return Object.fromEntries([...f.entries()].filter(([, v]) => typeof v === 'string'));
  }
  return {};
}
