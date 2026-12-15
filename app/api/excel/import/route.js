export const runtime = "nodejs";
export const dynamic = "force-dynamic";
import { handler, json } from '@backend/lib/http.js';
import { requireHuman } from '@backend/lib/auth.js';
import { importRows } from '@backend/lib/services.js';
import { parseUploadedFile } from '@backend/lib/upload.js';
export const POST = handler(async (req) => {
  const u = await requireHuman(req);
  const form = await req.formData();
  const { rows, dataset } = await parseUploadedFile(form.get('file'), form.get('dataset'));
  return json({ ok: true, data: await importRows(u, rows, dataset) });
});
