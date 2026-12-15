// Prompt layer: natural language -> validated action plan -> service call (with the caller's RBAC).
// 1) An LLM (Gemini / OpenAI / Anthropic / Groq) turns the prompt into a JSON plan, if a key is set.
// 2) Otherwise (or if the LLM fails) a deterministic rule parser produces the plan.
// The plan is ALWAYS executed through services.js, so a prompt can never exceed the user's role.
import { completeJson, llmProvider } from './llm.js';
import * as svc from './services.js';
import { signShort, verifyToken } from './auth.js';
import { HttpError } from './rbac.js';

export const INTENTS = [
  'list_products', 'get_product', 'create_product', 'update_product', 'delete_product',
  'list_inventory', 'update_stock', 'list_sales', 'record_sale', 'dashboard', 'export', 'import', 'help',
];

const SYSTEM = (categories) => `You convert an e-commerce admin's request into ONE JSON action plan for an inventory database.
Brand: Blackberrys (Indian menswear D2C). Currency INR. Product categories in DB: ${categories.join(', ')}.
Return ONLY JSON: {"intent": <one of ${INTENTS.join('|')}>, "params": {...}, "reply": "<one short sentence describing what you will do>"}
Params by intent:
- list_products: {q?, category?, min_price?, max_price?, low_stock?:bool, sort?: title|price_asc|price_desc|stock_asc|stock_desc|newest, limit?}
- get_product: {ref}   (ref = product id, SKU, handle or title words)
- create_product: {title, product_type, price, sizes?: string[], stock?: int, sku?, description?}
- update_product: {ref, changes: {title?, product_type?, status?: active|draft|archived, price?, description?, tags?}}
- delete_product: {ref}
- list_inventory: {low_stock?:bool, out_of_stock?:bool, category?, q?, limit?}
- update_stock: {sku? , ref?, size?, set?: int (absolute), delta?: int (+add / -remove), all_sizes?: bool, reorder_level?}
- list_sales: {days?, sku?, channel?, city?, category?, limit?}
- record_sale: {sku, quantity, channel?, city?}
- dashboard: {title?, days?, category?, widgets?: [{metric: revenue|units|orders|aov|stock|stock_value|low_stock|skus, group_by: day|week|month|category|product|channel|city|sku|size|location|status, days?, chart?: bar|line|pie|table, limit?, title?}]}
   (omit widgets for a full overview dashboard; stock/stock_value/low_stock/skus metrics group by category|product|size|location|status)
- export: {dataset: inventory|sales|products, format: xlsx|csv, filters?: {low_stock?:bool, category?, days?}}
- import: {dataset?: inventory|sales}   (the user attaches a file)
- help: {}
Never invent SKUs or ids; pass the user's words as ref. Use category substrings like "Shirt", "Trouser", "Suit".`;

// ---------------- rule-based fallback parser ----------------
const lower = (s) => s.toLowerCase();
const money = (s) => Number(String(s).replace(/[,₹\s]|rs\.?|inr/gi, ''));

function detectCategory(text, categories) {
  const t = lower(text);
  const tokens = new Set();
  for (const c of categories) for (const w of lower(c).split(/[^a-z]+/)) if (w.length > 3 && !['and', 'with', 'formal', 'casual', 'piece', 'three', 'accessories'].includes(w)) tokens.add(w.replace(/s$/, ''));
  for (const extra of ['shirt', 'trouser', 'suit', 'blazer', 'khaki', 'jean', 'polo', 'belt', 'boot', 'shoe', 'jacket', 'sweater', 'footwear', 't-shirt']) tokens.add(extra);
  for (const tok of [...tokens].sort((a, b) => b.length - a.length)) if (new RegExp(`\\b${tok}s?\\b`).test(t)) return tok.replace(/^./, (c) => c.toUpperCase());
  return undefined;
}

function parseDays(t) {
  const m = t.match(/(?:last|past|previous)\s+(\d+)\s*(day|week|month|year)s?/);
  if (m) return Number(m[1]) * { day: 1, week: 7, month: 30, year: 365 }[m[2]];
  if (/\b(today)\b/.test(t)) return 1;
  if (/(this|last|past)\s+week/.test(t)) return 7;
  if (/(this|last|past)\s+month/.test(t)) return 30;
  if (/quarter/.test(t)) return 90;
  if (/(this|last|past)\s+year/.test(t)) return 365;
  return undefined;
}

function refAndSize(raw) {
  let ref = raw.trim().replace(/^(the\s+|product\s+|sku\s+)/i, '').replace(/[.?!]+$/, '');
  let size;
  const sm = ref.match(/\s*(?:,\s*)?(?:in\s+)?size\s+([a-z0-9]+)\s*$/i) || ref.match(/\s*\(([a-z0-9]+)\)\s*$/i);
  if (sm) (size = sm[1].toUpperCase(), (ref = ref.slice(0, sm.index).trim()));
  const allSizes = /\b(all sizes|every size)\b/i.test(ref);
  ref = ref.replace(/\b(for|in|across)?\s*(all sizes|every size)\b/i, '').trim();
  const looksSku = /^[A-Za-z0-9_-]{6,}$/.test(ref) && /\d/.test(ref) && !/\s/.test(ref);
  return { ...(looksSku ? { sku: ref } : { ref }), ...(size ? { size } : {}), ...(allSizes ? { all_sizes: true } : {}) };
}

function parseDashboard(t, categories) {
  const days = parseDays(t);
  const category = detectCategory(t, categories);
  let metric = 'revenue';
  if (/stock value|inventory value/.test(t)) metric = 'stock_value';
  else if (/low.?stock/.test(t)) metric = 'low_stock';
  else if (/\b(stock|inventory)\b/.test(t)) metric = 'stock';
  else if (/\b(units|quantity|qty|pieces)\b/.test(t)) metric = 'units';
  else if (/\borders?\b/.test(t)) metric = 'orders';
  else if (/average order|aov/.test(t)) metric = 'aov';
  let group_by;
  const by = t.match(/\b(?:by|per|across|for each)\s+(day|week|month|category|categories|product|products|channel|channels|city|cities|sku|size|sizes|location|warehouse|status)/);
  if (by) group_by = { categories: 'category', products: 'product', channels: 'channel', cities: 'city', sizes: 'size', warehouse: 'location' }[by[1]] || by[1];
  else if (/\btop\b.*\bproducts?\b|best.?sell/.test(t)) group_by = 'product';
  else if (/daily|over time|trend|per day/.test(t)) group_by = 'day';
  else if (/weekly/.test(t)) group_by = 'week';
  else if (/monthly/.test(t)) group_by = 'month';
  const chart = /\bpie|donut\b/.test(t) ? 'pie' : /\bline\b/.test(t) ? 'line' : /\bbar\b/.test(t) ? 'bar' : /\btable\b/.test(t) ? 'table' : undefined;
  const lim = t.match(/\btop\s+(\d+)/);
  const generic = /dashboard|overview|summary|report/.test(t) && !group_by && !chart;
  if (generic) return { title: undefined, days, category };
  if (['stock', 'stock_value', 'low_stock'].includes(metric) && (!group_by || ['day', 'week', 'month', 'channel', 'city', 'sku'].includes(group_by))) group_by = /status|health/.test(t) ? 'status' : group_by && !['day', 'week', 'month', 'channel', 'city', 'sku'].includes(group_by) ? group_by : 'category';
  return { days, category, widgets: [{ metric, group_by: group_by || 'day', chart, days, limit: lim ? Number(lim[1]) : undefined }] };
}

export function rulePlan(prompt, categories = []) {
  const raw = prompt.trim();
  const t = lower(raw);
  let m;
  if (!t || /^(help|\?|what can (you|i) do|commands)/.test(t)) return { intent: 'help', params: {} };

  if (/\b(download|export)\b/.test(t)) {
    const dataset = /\b(sales|orders)\b/.test(t) ? 'sales' : /\bproducts?\b/.test(t) && !/inventory|stock/.test(t) ? 'products' : 'inventory';
    return { intent: 'export', params: { dataset, format: /\bcsv\b/.test(t) ? 'csv' : 'xlsx', filters: { low_stock: /low.?stock/.test(t) || undefined, category: detectCategory(t, categories), days: parseDays(t) } } };
  }
  if (/\b(upload|import)\b/.test(t)) return { intent: 'import', params: { dataset: /\b(sales|orders)\b/.test(t) ? 'sales' : undefined } };
  if (/\b(dashboard|chart|graph|plot|visuali[sz]e|trend|breakdown|pie|overview)\b/.test(t) || /\b(revenue|units|sold|orders|stock value|inventory value|aov)\b.*\b(by|per)\b/.test(t) || /\btop\s+\d+\b.*\bby\b/.test(t) || /\b(best.?sellers?|best.?selling)\b/.test(t)) return { intent: 'dashboard', params: parseDashboard(t, categories) };

  if ((m = raw.match(/^(?:please\s+)?(?:delete|remove)\s+(?:the\s+)?(?:product\s+)?(.+)$/i)) && !/\bunits?\b/i.test(raw)) return { intent: 'delete_product', params: { ref: m[1].replace(/[.?!]+$/, '').trim() } };

  if ((m = raw.match(/(?:set|update|change|make)\s+(?:the\s+)?(?:stock|inventory|quantity)\s+(?:of|for|on)\s+(.+?)\s+(?:to|=)\s*(\d+)/i)) || (m = raw.match(/(?:set|update)\s+(.+?)\s+stock\s+to\s+(\d+)/i)))
    return { intent: 'update_stock', params: { ...refAndSize(m[1]), set: Number(m[2]) } };
  if ((m = raw.match(/(?:add|restock|increase(?:\s+stock)?(?:\s+by)?|receive)\s+(\d+)\s*(?:units?|pcs|pieces)?\s+(?:to|of|for|into)\s+(.+)/i)))
    return { intent: 'update_stock', params: { ...refAndSize(m[2]), delta: Number(m[1]) } };
  if ((m = raw.match(/(?:reduce|decrease|subtract|remove|deduct)\s+(\d+)\s*(?:units?|pcs|pieces)?\s+(?:from|of|for)\s+(.+)/i)))
    return { intent: 'update_stock', params: { ...refAndSize(m[2]), delta: -Number(m[1]) } };

  if ((m = raw.match(/(?:set|update|change|make)\s+(?:the\s+)?price\s+(?:of|for)\s+(.+?)\s+(?:to|=)\s*((?:₹|rs\.?|inr)?\s*[\d,]+(?:\.\d+)?)/i)))
    return { intent: 'update_product', params: { ref: m[1].trim(), changes: { price: money(m[2]) } } };
  if ((m = raw.match(/(?:set|change|update|move)\s+(?:the\s+)?(?:category|type|product type)\s+(?:of|for)\s+(.+?)\s+to\s+(.+)/i)))
    return { intent: 'update_product', params: { ref: m[1].trim(), changes: { product_type: m[2].replace(/[.?!]+$/, '').trim() } } };
  if ((m = raw.match(/^rename\s+(.+?)\s+to\s+(.+)$/i))) return { intent: 'update_product', params: { ref: m[1].trim(), changes: { title: m[2].replace(/[.?!]+$/, '').trim() } } };
  if ((m = raw.match(/^(archive|activate|publish|unpublish|draft)\s+(?:the\s+)?(?:product\s+)?(.+)$/i)))
    return { intent: 'update_product', params: { ref: m[2].replace(/[.?!]+$/, '').trim(), changes: { status: { archive: 'archived', activate: 'active', publish: 'active', unpublish: 'draft', draft: 'draft' }[lower(m[1])] } } };

  if ((m = raw.match(/^(?:please\s+)?(?:add|create|insert)\s+(?:a\s+)?(?:new\s+)?product\s*(?:called|named|:)?\s*(.+)$/i))) {
    const rest = m[1];
    const quoted = rest.match(/["“']([^"”']+)["”']/);
    const title = (quoted ? quoted[1] : rest.split(/\s+(?:priced|price|at\s+(?:₹|rs)|for\s+(?:₹|rs)|in\s+(?:the\s+)?category|category|sizes?|with|stock|qty|,)\b/i)[0]).trim();
    const price = rest.match(/(?:price[d]?\s*(?:at|of|=|:)?|at|for|@)\s*((?:₹|rs\.?|inr)?\s*[\d,]+(?:\.\d+)?)/i) || rest.match(/((?:₹|rs\.?)\s*[\d,]+)/i);
    const cat = rest.match(/(?:in\s+(?:the\s+)?)?category\s+["“']?([a-z][\w\s-]*?)["”']?(?=\s*(?:,|$|\s+(?:with|price|priced|sizes?|stock|at)\b))/i) || rest.match(/in\s+(?:the\s+)?([a-z][\w\s-]*?)\s+category/i);
    const sizes = rest.match(/sizes?\s*[:=]?\s*([a-z0-9]+(?:\s*[,/]\s*[a-z0-9]+)*)/i);
    const stock = rest.match(/(\d+)\s*(?:units?|pcs|pieces)\b/i) || rest.match(/stock\s*(?:of|=|:)?\s*(\d+)/i);
    return { intent: 'create_product', params: { title, price: price ? money(price[1]) : 0, product_type: cat ? cat[1].trim() : detectCategory(rest, categories) || 'General', sizes: sizes ? sizes[1].split(/\s*[,/]\s*/) : undefined, stock: stock ? Number(stock[1]) : 0 } };
  }

  if ((m = raw.match(/(?:record|log|register)\s+(?:a\s+)?(?:sale|order)\s+(?:of\s+)?(\d+)?\s*(?:units?|pcs|x)?\s*(?:of|for)?\s*(?:sku\s+)?([A-Za-z0-9_-]+)(?:.*?\b(?:via|on|channel)\s+([A-Za-z ]+?))?(?:.*?\bin\s+([A-Za-z]+))?\s*$/i)))
    return { intent: 'record_sale', params: { quantity: Number(m[1] || 1), sku: m[2], channel: m[3]?.trim(), city: m[4] } };

  if (/\b(sales|orders|transactions)\b/.test(t)) return { intent: 'list_sales', params: { days: parseDays(t) || 30, category: detectCategory(t, categories), limit: 50 } };
  if (/(low.?stock|out of stock|reorder|stock levels?|inventory)/.test(t))
    return { intent: 'list_inventory', params: { low_stock: /low.?stock|reorder/.test(t) || undefined, out_of_stock: /out of stock/.test(t) || undefined, category: detectCategory(t, categories) } };

  if ((m = raw.match(/(?:details?|info|information|tell me about|describe|show me)\s+(?:of|for|about|on)?\s*(?:product|sku)\s+(.+)/i)) || (m = raw.match(/^(?:product|sku)\s+(.+)/i)))
    return { intent: 'get_product', params: { ref: m[1].replace(/[.?!]+$/, '').trim() } };

  const params = { category: detectCategory(t, categories) };
  if ((m = t.match(/(?:under|below|less than|cheaper than|<)\s*((?:₹|rs\.?)?\s*[\d,]+)/))) params.max_price = money(m[1]);
  if ((m = t.match(/(?:over|above|more than|greater than|>)\s*((?:₹|rs\.?)?\s*[\d,]+)/))) params.min_price = money(m[1]);
  if (/cheapest|lowest price/.test(t)) params.sort = 'price_asc';
  if (/expensive|highest price|premium/.test(t)) params.sort = 'price_desc';
  if (/low.?stock/.test(t)) params.low_stock = true;
  if ((m = t.match(/\btop\s+(\d+)|\bfirst\s+(\d+)/))) params.limit = Number(m[1] || m[2]);
  if (!params.category && !/\b(all|every|list|show)\b/.test(t)) params.q = raw.replace(/^(find|search( for)?|look up|show|get)\s+/i, '').trim();
  return { intent: 'list_products', params };
}

// ---------------- plan + execute ----------------
export async function planPrompt(prompt) {
  const categories = (await svc.getCategories()).map((c) => c.name);
  let plan = null;
  let source = 'rules';
  if (llmProvider()) {
    const out = await completeJson(SYSTEM(categories), prompt);
    if (out && INTENTS.includes(out.intent)) {
      plan = { intent: out.intent, params: out.params || {}, reply: out.reply };
      source = `llm:${llmProvider()}`;
    }
  }
  if (!plan) plan = rulePlan(prompt, categories);
  return { ...plan, source };
}

const HELP = [
  'Show all formal shirts under ₹3500',
  'Show low stock items in trousers',
  'Add 20 units to Black Unwrinkle Textured Shirt - Pine size 40',
  'Set stock of 8909520548714 to 15',
  'Set the price of Navy Three Piece Textured Suit - Liston to 16999',
  'Add a new product "Olive Linen Shirt - Coast" price ₹2999 category Formal Shirts sizes 38,40,42 stock 12',
  'Archive Grey Solid Trouser - Glide',
  'Delete product Khaki Solid Khakis - Sinai',
  'Build a sales dashboard for the last 60 days',
  'Revenue by category as a pie chart for last 90 days',
  'Top 5 products by units sold this month',
  'Stock value by location',
  'Download low stock inventory as Excel',
  'Export sales for last 30 days as CSV',
  'Upload this inventory file (attach .xlsx / .csv)',
];

export async function executePlan(principal, plan, { file, confirmToken, parseFile } = {}) {
  const p = plan.params || {};
  const ch = 'prompt';
  switch (plan.intent) {
    case 'help':
      return { kind: 'help', message: 'Try one of these prompts:', data: HELP };
    case 'list_products': {
      const r = await svc.listProducts(principal, p, ch);
      return { kind: 'table', table: 'products', message: `${r.total} product(s) found${r.total > r.items.length ? `, showing ${r.items.length}` : ''}.`, data: r.items };
    }
    case 'get_product': {
      const r = await svc.getProduct(principal, p.ref ?? p.sku ?? p.id, ch);
      return { kind: 'product', message: `${r.title} · ${r.variants.length} variant(s) · ${r.total_stock} units in stock.`, data: r };
    }
    case 'create_product': {
      const r = await svc.createProduct(principal, p, ch);
      return { kind: 'product', message: `Created "${r.title}" with ${r.variants.length} SKU(s).`, data: r };
    }
    case 'update_product': {
      const r = await svc.updateProduct(principal, p.ref ?? p.sku ?? p.id, p.changes || {}, ch);
      return { kind: 'product', message: `Updated "${r.title}".`, data: r };
    }
    case 'delete_product': {
      if (!confirmToken) {
        await svc.authorize(principal, 'products:delete', 'products.delete', ch, { ref: p.ref });
        const target = await svc.getProduct(principal, p.ref ?? p.id, ch);
        const token = await signShort({ typ: 'confirm', sub: `${principal.type}:${principal.id}`, plan: { intent: 'delete_product', params: { ref: String(target.id) } } });
        return { kind: 'confirm', message: `This permanently deletes "${target.title}" and its ${target.variants.length} SKU(s). Confirm?`, confirm_token: token, data: target };
      }
      const r = await svc.deleteProduct(principal, p.ref, ch);
      return { kind: 'text', message: `Deleted "${r.title}".`, data: r };
    }
    case 'list_inventory': {
      const r = await svc.listInventory(principal, p, ch);
      return { kind: 'table', table: 'inventory', message: `${r.total} SKU(s)${p.low_stock ? ' at or below reorder level' : ''}${r.total > r.items.length ? `, showing ${r.items.length}` : ''}.`, data: r.items };
    }
    case 'update_stock': {
      const r = await svc.updateStock(principal, p, ch);
      return { kind: 'table', table: 'stock_update', message: `Updated stock for ${r.updated} SKU(s).`, data: r.items };
    }
    case 'list_sales': {
      const r = await svc.listSales(principal, p, ch);
      return { kind: 'table', table: 'sales', message: `${r.summary.orders} orders · ${r.summary.units} units · ₹${Math.round(r.summary.revenue).toLocaleString('en-IN')} in the last ${r.summary.days} days.`, data: r.items };
    }
    case 'record_sale': {
      const r = await svc.recordSale(principal, p, ch);
      return { kind: 'text', message: `Recorded sale of ${r.quantity} × ${r.product_title} (₹${r.total}). Remaining stock: ${r.remaining_stock}.`, data: r };
    }
    case 'dashboard': {
      const r = await svc.buildDashboard(principal, p, ch);
      return { kind: 'dashboard', message: r.title, data: r };
    }
    case 'export': {
      await svc.authorize(principal, 'data:export', 'data.export', ch);
      const f = p.filters || {};
      const qs = new URLSearchParams({ dataset: p.dataset || 'inventory', format: p.format === 'csv' ? 'csv' : 'xlsx' });
      if (f.low_stock) qs.set('low_stock', '1');
      if (f.category) qs.set('category', f.category);
      if (f.days) qs.set('days', String(f.days));
      return { kind: 'download', message: `Your ${qs.get('dataset')} export (${qs.get('format').toUpperCase()}) is ready.`, data: { url: `/api/excel/export?${qs}`, filename: `${qs.get('dataset')}.${qs.get('format')}` } };
    }
    case 'import': {
      await svc.authorize(principal, 'inventory:import', 'data.import', ch);
      if (!file) return { kind: 'text', message: 'Attach an .xlsx or .csv file with the 📎 button and send the prompt again.' };
      const { rows, dataset } = await parseFile(file, p.dataset);
      const r = await svc.importRows(principal, rows, dataset, ch);
      return { kind: 'import', message: `Imported ${r.rows} ${dataset} row(s): ${r.created_products} new products, ${r.created_variants} new SKUs, ${r.updated_variants} updated, ${r.sales_imported} sales, ${r.errors.length} error(s).`, data: r };
    }
    default:
      throw new HttpError(400, `Unsupported intent ${plan.intent}`);
  }
}

export async function runPrompt(principal, { prompt, confirmToken, file, parseFile }) {
  if (confirmToken) {
    const t = await verifyToken(confirmToken, 'confirm');
    if (!t || t.sub !== `${principal.type}:${principal.id}`) throw new HttpError(400, 'Confirmation expired or invalid; run the prompt again');
    const result = await executePlan(principal, t.plan, { confirmToken });
    return { plan: { ...t.plan, source: 'confirmed' }, ...result };
  }
  if (!prompt || !String(prompt).trim()) throw new HttpError(400, 'prompt is required');
  const plan = await planPrompt(String(prompt).slice(0, 2000));
  const result = await executePlan(principal, plan, { file, parseFile });
  return { plan, ...result };
}
