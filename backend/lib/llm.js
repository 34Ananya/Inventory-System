// Minimal multi-provider LLM client (no SDKs). Pick with LLM_PROVIDER or by whichever key is set.
// Supported: gemini, openai, anthropic, groq (OpenAI-compatible). Returns parsed JSON or null.
const DEFAULT_MODELS = { gemini: 'gemini-2.5-flash', openai: 'gpt-4o-mini', anthropic: 'claude-haiku-4-5', groq: 'llama-3.3-70b-versatile' };

export function llmProvider() {
  const p = (process.env.LLM_PROVIDER || '').toLowerCase();
  if (p && p !== 'none') return p;
  if (p === 'none') return null;
  if (process.env.GEMINI_API_KEY) return 'gemini';
  if (process.env.OPENAI_API_KEY) return 'openai';
  if (process.env.ANTHROPIC_API_KEY) return 'anthropic';
  if (process.env.GROQ_API_KEY) return 'groq';
  return null;
}

function extractJson(text) {
  if (!text) return null;
  const t = text.replace(/```json|```/g, '').trim();
  try {
    return JSON.parse(t);
  } catch {
    const s = t.indexOf('{');
    const e = t.lastIndexOf('}');
    if (s >= 0 && e > s) {
      try {
        return JSON.parse(t.slice(s, e + 1));
      } catch {}
    }
  }
  return null;
}

async function post(url, headers, body) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), Number(process.env.LLM_TIMEOUT_MS || 15000));
  try {
    const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body), signal: ctrl.signal });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(`LLM HTTP ${r.status}: ${JSON.stringify(j).slice(0, 300)}`);
    return j;
  } finally {
    clearTimeout(timer);
  }
}

export async function completeJson(system, user) {
  const provider = llmProvider();
  if (!provider) return null;
  const model = process.env.LLM_MODEL || DEFAULT_MODELS[provider];
  try {
    if (provider === 'gemini') {
      const j = await post(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, { 'x-goog-api-key': process.env.GEMINI_API_KEY }, {
        systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: 'user', parts: [{ text: user }] }],
        generationConfig: { temperature: 0, responseMimeType: 'application/json' },
      });
      return extractJson(j.candidates?.[0]?.content?.parts?.map((p) => p.text).join(''));
    }
    if (provider === 'anthropic') {
      const j = await post('https://api.anthropic.com/v1/messages', { 'x-api-key': process.env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01' }, {
        model, max_tokens: 1000, temperature: 0, system, messages: [{ role: 'user', content: user }],
      });
      return extractJson(j.content?.map((c) => c.text || '').join(''));
    }
    const base = provider === 'groq' ? 'https://api.groq.com/openai/v1' : process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1';
    const key = provider === 'groq' ? process.env.GROQ_API_KEY : process.env.OPENAI_API_KEY;
    const j = await post(`${base}/chat/completions`, { authorization: `Bearer ${key}` }, {
      model, temperature: 0, response_format: { type: 'json_object' },
      messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
    });
    return extractJson(j.choices?.[0]?.message?.content);
  } catch (e) {
    console.warn('[llm] falling back to rule parser:', e.message);
    return null;
  }
}
