'use client';
export async function api(path, opts = {}) {
  const init = { ...opts, headers: { ...(opts.body && !(opts.body instanceof FormData) ? { 'content-type': 'application/json' } : {}), ...(opts.headers || {}) } };
  if (opts.body && !(opts.body instanceof FormData) && typeof opts.body !== 'string') init.body = JSON.stringify(opts.body);
  const r = await fetch(path, init);
  if (r.status === 401 && typeof window !== 'undefined' && !path.includes('/auth/login')) window.location.href = '/login';
  const j = await r.json().catch(() => ({ ok: false, error: { message: 'Bad response' } }));
  if (!r.ok || j.ok === false) throw new Error(j.error?.message || `HTTP ${r.status}`);
  return j;
}
export const inr = (n) => '₹' + Math.round(Number(n || 0)).toLocaleString('en-IN');
export const num = (n) => Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 1 });
