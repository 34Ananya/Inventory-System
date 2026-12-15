export const runtime = "nodejs";
export const dynamic = "force-dynamic";
import { handler, json, readBody } from '@backend/lib/http.js';
import { requireHuman } from '@backend/lib/auth.js';
import { listProducts, createProduct } from '@backend/lib/services.js';
export const GET = handler(async (req) => {
  const u = await requireHuman(req);
  return json({ ok: true, ...(await listProducts(u, Object.fromEntries(req.nextUrl.searchParams))) });
});
export const POST = handler(async (req) => {
  const u = await requireHuman(req);
  return json({ ok: true, data: await createProduct(u, await readBody(req)) }, 201);
});
