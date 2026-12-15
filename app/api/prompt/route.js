export const runtime = "nodejs";
export const dynamic = "force-dynamic";
import { handler, json } from '@backend/lib/http.js';
import { requireHuman } from '@backend/lib/auth.js';
import { runPrompt } from '@backend/lib/prompt-engine.js';
import { parseUploadedFile } from '@backend/lib/upload.js';
export const POST = handler(async (req) => {
  const u = await requireHuman(req);
  let prompt, confirmToken, file;
  if ((req.headers.get('content-type') || '').includes('multipart/form-data')) {
    const f = await req.formData();
    prompt = f.get('prompt');
    confirmToken = f.get('confirm_token') || undefined;
    const up = f.get('file');
    file = up && typeof up === 'object' && up.size ? up : undefined;
  } else {
    ({ prompt, confirm_token: confirmToken } = await req.json());
  }
  return json({ ok: true, ...(await runPrompt(u, { prompt, confirmToken, file, parseFile: parseUploadedFile })) });
});
