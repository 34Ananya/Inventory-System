// Domain services. EVERY interface (admin UI, prompt console, agent JSON API, agent HTML site, MCP)
// calls these functions, so RBAC + audit logging are enforced in exactly one place.
import { q, getDb } from '../db/client.js';
import { can, HttpError } from './rbac.js';
import { audit } from './audit.js';
import { slugify } from './brand.js';

export async function authorize(principal, perm, action, channel, details = {}) {
  if (!can(principal, perm)) {
    await audit(principal, action, { allowed: false, channel, details: { ...details, missing_permission: perm } });
    throw new HttpError(403, `Forbidden: role "${principal?.role || 'anonymous'}" lacks permission "${perm}"`, { required_permission: perm });
  }
}

const clampInt = (v, d, min, max) => {
  const n = parseInt(v, 10);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : d;
};
const num = (v) => (v === undefined || v === null || v === '' ? undefined : Number(v));

// ---------------- Products ----------------
const PRODUCT_SORTS = {
  newest: 'p.updated_at DESC',
  title: 'p.title ASC',
  price_asc: 'price ASC',
  price_desc: 'price DESC',
  stock_asc: 'total_stock ASC',
  stock_desc: 'total_stock DESC',
};

export async function listProducts(principal, args = {}, channel = 'ui') {
  await authorize(principal, 'products:read', 'products.list', channel);
  const where = [];
  const having = [];
  const params = [];
  const p = (v) => (params.push(v), '$' + params.length);
  if (args.q) {
    const t = p(`%${args.q}%`);
    where.push(`(p.title ILIKE ${t} OR p.handle ILIKE ${t} OR p.product_type ILIKE ${t} OR p.tags ILIKE ${t} OR EXISTS (SELECT 1 FROM variants vv WHERE vv.product_id=p.id AND vv.sku ILIKE ${t}))`);
  }
  if (args.category) where.push(`p.product_type ILIKE ${p(`%${args.category}%`)}`);
  if (args.status) where.push(`p.status = ${p(args.status)}`);
  if (num(args.min_price) !== undefined) having.push(`MIN(v.price) >= ${p(num(args.min_price))}`);
  if (num(args.max_price) !== undefined) having.push(`MIN(v.price) <= ${p(num(args.max_price))}`);
  if (args.low_stock === true || args.low_stock === 'true' || args.low_stock === '1') having.push('COUNT(v.id) FILTER (WHERE v.stock <= v.reorder_level) > 0');
  const limit = clampInt(args.limit, 50, 1, 500);
  const offset = clampInt(args.offset, 0, 0, 100000);
  const rows = await q(
    `SELECT p.id, p.title, p.handle, p.product_type, p.vendor, p.status, p.image_url, p.tags,
            COALESCE(MIN(v.price),0)::float8 AS price, COALESCE(MAX(v.price),0)::float8 AS max_price,
            COALESCE(SUM(v.stock),0)::int AS total_stock, COUNT(v.id)::int AS variant_count,
            (COUNT(v.id) FILTER (WHERE v.stock <= v.reorder_level))::int AS low_stock_variants,
            p.updated_at, (COUNT(*) OVER())::int AS total_count
     FROM products p LEFT JOIN variants v ON v.product_id = p.id
     ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
     GROUP BY p.id ${having.length ? 'HAVING ' + having.join(' AND ') : ''}
     ORDER BY ${PRODUCT_SORTS[args.sort] || PRODUCT_SORTS.title} LIMIT ${limit} OFFSET ${offset}`,
    params
  );
  const total = rows[0]?.total_count || 0;
  return { items: rows.map(({ total_count, ...r }) => r), total, limit, offset };
}

/** Resolve a product from an id, SKU, handle or (fuzzy) title. */
export async function resolveProduct(ref) {
  if (ref === undefined || ref === null || ref === '') throw new HttpError(400, 'Product reference (id, SKU, handle or title) is required');
  const s = String(ref).trim();
  if (/^\d{1,9}$/.test(s)) {
    const [r] = await q('SELECT id FROM products WHERE id=$1', [Number(s)]);
    if (r) return r.id;
  }
  const [bySku] = await q('SELECT product_id AS id FROM variants WHERE lower(sku)=lower($1)', [s]);
  if (bySku) return bySku.id;
  const [byHandle] = await q('SELECT id FROM products WHERE handle=$1', [s.toLowerCase()]);
  if (byHandle) return byHandle.id;
  const matches = await q(
    `SELECT id, title FROM products WHERE title ILIKE $1 OR title ILIKE $2 ORDER BY length(title) LIMIT 5`,
    [`%${s}%`, `%${s.split(/\s+/).join('%')}%`]
  );
  if (matches.length === 1) return matches[0].id;
  if (matches.length > 1) {
    const exact = matches.find((m) => m.title.toLowerCase() === s.toLowerCase());
    if (exact) return exact.id;
    throw new HttpError(409, `"${s}" matches ${matches.length} products, be more specific`, { candidates: matches });
  }
  throw new HttpError(404, `No product found for "${s}"`);
}

export async function getProduct(principal, ref, channel = 'ui') {
  await authorize(principal, 'products:read', 'products.get', channel);
  const id = await resolveProduct(ref);
  const [p] = await q('SELECT id,external_id,title,handle,product_type,vendor,tags,image_url,description,status,created_at,updated_at FROM products WHERE id=$1', [id]);
  const variants = await q('SELECT id,sku,size,price::float8 AS price,stock,reorder_level,location,(stock<=reorder_level) AS low_stock,updated_at FROM variants WHERE product_id=$1 ORDER BY id', [id]);
  const [s] = await q(`SELECT COALESCE(SUM(quantity),0)::int AS units_30d, COALESCE(SUM(total),0)::float8 AS revenue_30d FROM sales s JOIN variants v ON v.id=s.variant_id WHERE v.product_id=$1 AND s.sold_at >= now() - interval '30 days'`, [id]);
  return { ...p, variants, total_stock: variants.reduce((a, v) => a + v.stock, 0), sales_30d: s };
}

export async function createProduct(principal, input = {}, channel = 'ui') {
  await authorize(principal, 'products:write', 'products.create', channel, { title: input.title });
  const title = String(input.title || '').trim();
  if (!title) throw new HttpError(400, 'title is required');
  const price = Number(input.price ?? 0);
  if (!(price >= 0)) throw new HttpError(400, 'price must be a non-negative number');
  let sizes = input.sizes;
  if (typeof sizes === 'string') sizes = sizes.split(/[,/|]/).map((s) => s.trim()).filter(Boolean);
  if (!Array.isArray(sizes) || !sizes.length) sizes = [input.size || 'One Size'];
  const stock = clampInt(input.stock, 0, 0, 1e7);
  let handle = slugify(input.handle || title);
  const [dupe] = await q('SELECT 1 FROM products WHERE handle=$1', [handle]);
  if (dupe) handle = `${handle}-${Date.now().toString(36)}`;
  const db = await getDb();
  const id = await db.tx(async (tx) => {
    const { rows } = await tx.query(
      `INSERT INTO products (title,handle,product_type,vendor,tags,image_url,description,status) VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id`,
      [title, handle, input.product_type || input.category || 'General', input.vendor || 'Blackberrys', input.tags || '', input.image_url || null, input.description || '', ['active', 'draft', 'archived'].includes(input.status) ? input.status : 'active']
    );
    const pid = rows[0].id;
    for (const [i, size] of sizes.entries()) {
      const sku = sizes.length === 1 && input.sku ? String(input.sku) : `${input.sku || 'BB-' + pid}-${slugify(size).toUpperCase()}`;
      const exists = await tx.query('SELECT 1 FROM variants WHERE sku=$1', [sku]);
      if (exists.rows.length) throw new HttpError(409, `SKU ${sku} already exists`);
      await tx.query('INSERT INTO variants (product_id,sku,size,price,stock,reorder_level) VALUES ($1,$2,$3,$4,$5,$6)', [pid, sku, String(size), price, stock, clampInt(input.reorder_level, 5, 0, 1e6)]);
      void i;
    }
    return pid;
  });
  await audit(principal, 'products.create', { channel, details: { id, title, sizes, price, stock } });
  return getProduct({ ...principal, role: principal.role }, id, channel);
}

const PRODUCT_FIELDS = ['title', 'product_type', 'vendor', 'tags', 'image_url', 'description', 'status'];

export async function updateProduct(principal, ref, changes = {}, channel = 'ui') {
  await authorize(principal, 'products:write', 'products.update', channel, { ref });
  const id = await resolveProduct(ref);
  if (changes.category && !changes.product_type) changes.product_type = changes.category;
  const sets = [];
  const params = [];
  for (const f of PRODUCT_FIELDS) {
    if (changes[f] !== undefined && changes[f] !== null) {
      if (f === 'status' && !['active', 'draft', 'archived'].includes(changes[f])) throw new HttpError(400, 'status must be active, draft or archived');
      params.push(changes[f]);
      sets.push(`${f}=$${params.length}`);
    }
  }
  if (sets.length) {
    params.push(id);
    await q(`UPDATE products SET ${sets.join(',')}, updated_at=now() WHERE id=$${params.length}`, params);
  }
  if (changes.price !== undefined && changes.price !== null) {
    const price = Number(changes.price);
    if (!(price >= 0)) throw new HttpError(400, 'price must be a non-negative number');
    await q('UPDATE variants SET price=$1, updated_at=now() WHERE product_id=$2', [price, id]);
    await q('UPDATE products SET updated_at=now() WHERE id=$1', [id]);
  }
  if (!sets.length && changes.price === undefined) throw new HttpError(400, 'No updatable fields supplied (title, product_type, status, price, description, tags, image_url)');
  await audit(principal, 'products.update', { channel, details: { id, changes } });
  return getProduct(principal, id, channel);
}

export async function deleteProduct(principal, ref, channel = 'ui') {
  await authorize(principal, 'products:delete', 'products.delete', channel, { ref });
  const id = await resolveProduct(ref);
  const [p] = await q('SELECT id,title FROM products WHERE id=$1', [id]);
  await q('DELETE FROM products WHERE id=$1', [id]);
  await audit(principal, 'products.delete', { channel, details: p });
  return { deleted: true, id: p.id, title: p.title };
}

// ---------------- Inventory ----------------
export async function listInventory(principal, args = {}, channel = 'ui') {
  await authorize(principal, 'inventory:read', 'inventory.list', channel);
  const where = [];
  const params = [];
  const p = (v) => (params.push(v), '$' + params.length);
  if (args.low_stock === true || args.low_stock === 'true' || args.low_stock === '1') where.push('v.stock <= v.reorder_level');
  if (args.out_of_stock === true || args.out_of_stock === 'true') where.push('v.stock = 0');
  if (args.category) where.push(`p.product_type ILIKE ${p(`%${args.category}%`)}`);
  if (args.q) {
    const t = p(`%${args.q}%`);
    where.push(`(p.title ILIKE ${t} OR v.sku ILIKE ${t})`);
  }
  if (args.sku) where.push(`v.sku = ${p(String(args.sku))}`);
  if (args.location) where.push(`v.location ILIKE ${p(`%${args.location}%`)}`);
  const limit = clampInt(args.limit, 100, 1, 2000);
  const rows = await q(
    `SELECT v.sku, p.id AS product_id, p.title, p.product_type, v.size, v.price::float8 AS price, v.stock, v.reorder_level,
            (v.stock <= v.reorder_level) AS low_stock, v.location, v.updated_at, (COUNT(*) OVER())::int AS total_count
     FROM variants v JOIN products p ON p.id = v.product_id
     ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
     ORDER BY ${args.sort === 'stock_desc' ? 'v.stock DESC' : args.sort === 'title' ? 'p.title, v.id' : 'v.stock ASC, p.title'} LIMIT ${limit}`,
    params
  );
  return { items: rows.map(({ total_count, ...r }) => r), total: rows[0]?.total_count || 0 };
}

async function resolveVariants(args) {
  if (args.sku) {
    const rows = await q('SELECT v.id,v.sku,v.size,v.stock,p.title FROM variants v JOIN products p ON p.id=v.product_id WHERE lower(v.sku)=lower($1)', [String(args.sku)]);
    if (rows.length) return rows;
  }
  const ref = args.ref || args.product || args.title || args.sku;
  const pid = await resolveProduct(ref);
  let rows = await q('SELECT v.id,v.sku,v.size,v.stock,p.title FROM variants v JOIN products p ON p.id=v.product_id WHERE v.product_id=$1 ORDER BY v.id', [pid]);
  if (args.size) {
    rows = rows.filter((r) => r.size.toLowerCase() === String(args.size).toLowerCase());
    if (!rows.length) throw new HttpError(404, `Size ${args.size} not found for that product`);
  } else if (rows.length > 1 && !args.all_sizes) {
    throw new HttpError(409, `This product has ${rows.length} sizes (${rows.map((r) => r.size).join(', ')}). Specify a size or SKU, or set all_sizes=true.`, { variants: rows });
  }
  return rows;
}

/** set: absolute stock; delta: +/- adjustment; reorder_level optional */
export async function updateStock(principal, args = {}, channel = 'ui') {
  await authorize(principal, 'inventory:write', 'inventory.update', channel, { sku: args.sku, ref: args.ref });
  const set = num(args.set ?? args.stock);
  const delta = num(args.delta);
  const reorder = num(args.reorder_level);
  if (set === undefined && delta === undefined && reorder === undefined) throw new HttpError(400, 'Provide set (absolute stock), delta (+/- units) or reorder_level');
  const targets = await resolveVariants(args);
  const results = [];
  for (const v of targets) {
    let next = v.stock;
    if (set !== undefined) next = set;
    if (delta !== undefined) next = v.stock + delta;
    if (!Number.isInteger(next) || next < 0) throw new HttpError(400, `Resulting stock for ${v.sku} would be ${next}; stock cannot be negative`);
    const [r] = await q(
      `UPDATE variants SET stock=$1, reorder_level=COALESCE($2, reorder_level), updated_at=now() WHERE id=$3
       RETURNING sku, size, stock, reorder_level, (stock<=reorder_level) AS low_stock`,
      [next, reorder ?? null, v.id]
    );
    results.push({ title: v.title, previous_stock: v.stock, ...r });
  }
  await audit(principal, 'inventory.update', { channel, details: { args, results } });
  return { updated: results.length, items: results };
}

// ---------------- Sales ----------------
export async function listSales(principal, args = {}, channel = 'ui') {
  await authorize(principal, 'sales:read', 'sales.list', channel);
  const days = clampInt(args.days, 30, 1, 3650);
  const params = [days];
  const where = ['s.sold_at >= now() - make_interval(days => $1::int)'];
  if (args.sku) (params.push(args.sku), where.push(`s.sku = $${params.length}`));
  if (args.channel) (params.push(`%${args.channel}%`), where.push(`s.channel ILIKE $${params.length}`));
  if (args.city) (params.push(`%${args.city}%`), where.push(`s.city ILIKE $${params.length}`));
  if (args.category) (params.push(`%${args.category}%`), where.push(`s.product_type ILIKE $${params.length}`));
  const limit = clampInt(args.limit, 100, 1, 5000);
  const rows = await q(
    `SELECT s.id, s.sold_at, s.sku, s.product_title, s.product_type, s.quantity, s.unit_price::float8 AS unit_price, s.total::float8 AS total, s.channel, s.city
     FROM sales s WHERE ${where.join(' AND ')} ORDER BY s.sold_at DESC LIMIT ${limit}`,
    params
  );
  const [t] = await q(`SELECT COUNT(*)::int AS orders, COALESCE(SUM(quantity),0)::int AS units, COALESCE(SUM(total),0)::float8 AS revenue FROM sales s WHERE ${where.join(' AND ')}`, params);
  return { items: rows, summary: { days, ...t } };
}

export async function recordSale(principal, args = {}, channel = 'ui') {
  await authorize(principal, 'sales:write', 'sales.create', channel, { sku: args.sku });
  const qty = clampInt(args.quantity, 1, 1, 10000);
  const [v] = await q('SELECT v.id,v.sku,v.price::float8 AS price,v.stock,p.title,p.product_type FROM variants v JOIN products p ON p.id=v.product_id WHERE lower(v.sku)=lower($1)', [String(args.sku || '')]);
  if (!v) throw new HttpError(404, `SKU ${args.sku} not found`);
  if (v.stock < qty) throw new HttpError(409, `Insufficient stock for ${v.sku}: ${v.stock} available, ${qty} requested`);
  const price = num(args.unit_price) ?? v.price;
  const db = await getDb();
  const sale = await db.tx(async (tx) => {
    await tx.query('UPDATE variants SET stock=stock-$1, updated_at=now() WHERE id=$2', [qty, v.id]);
    const { rows } = await tx.query(
      `INSERT INTO sales (variant_id,sku,product_title,product_type,quantity,unit_price,total,channel,city) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
       RETURNING id, sold_at, sku, quantity, unit_price::float8 AS unit_price, total::float8 AS total, channel, city`,
      [v.id, v.sku, v.title, v.product_type, qty, price, qty * price, args.channel || 'Website', args.city || 'Delhi']
    );
    return rows[0];
  });
  await audit(principal, 'sales.create', { channel, details: sale });
  return { ...sale, product_title: v.title, remaining_stock: v.stock - qty };
}

// ---------------- Dashboards ----------------
const SALES_METRICS = {
  revenue: { sql: 'COALESCE(SUM(s.total),0)::float8', label: 'Revenue (₹)' },
  units: { sql: 'COALESCE(SUM(s.quantity),0)::int', label: 'Units sold' },
  orders: { sql: 'COUNT(*)::int', label: 'Orders' },
  aov: { sql: 'COALESCE(AVG(s.total),0)::float8', label: 'Avg order value (₹)' },
};
const SALES_GROUPS = {
  day: { sql: "to_char(date_trunc('day', s.sold_at),'YYYY-MM-DD')", time: true },
  week: { sql: "to_char(date_trunc('week', s.sold_at),'YYYY-MM-DD')", time: true },
  month: { sql: "to_char(date_trunc('month', s.sold_at),'YYYY-MM')", time: true },
  category: { sql: 's.product_type' },
  product: { sql: 's.product_title' },
  channel: { sql: 's.channel' },
  city: { sql: 's.city' },
  sku: { sql: 's.sku' },
};
const STOCK_METRICS = {
  stock: { sql: 'COALESCE(SUM(v.stock),0)::int', label: 'Units in stock' },
  stock_value: { sql: 'COALESCE(SUM(v.stock*v.price),0)::float8', label: 'Stock value (₹)' },
  low_stock: { sql: '(COUNT(*) FILTER (WHERE v.stock<=v.reorder_level))::int', label: 'Low-stock SKUs' },
  skus: { sql: 'COUNT(*)::int', label: 'SKUs' },
};
const STOCK_GROUPS = {
  category: 'p.product_type',
  product: 'p.title',
  size: 'v.size',
  location: 'v.location',
  status: "CASE WHEN v.stock=0 THEN 'Out of stock' WHEN v.stock<=v.reorder_level THEN 'Low stock' ELSE 'Healthy' END",
};

/** One chart widget. spec: { metric, group_by, days, chart, limit, category, title } */
export async function buildWidget(spec = {}) {
  const metric = String(spec.metric || 'revenue').toLowerCase();
  const limit = clampInt(spec.limit, 10, 1, 60);
  if (STOCK_METRICS[metric]) {
    const gkey = STOCK_GROUPS[spec.group_by] ? spec.group_by : 'category';
    const params = [];
    let where = '';
    if (spec.category) (params.push(`%${spec.category}%`), (where = 'WHERE p.product_type ILIKE $1'));
    const rows = await q(
      `SELECT ${STOCK_GROUPS[gkey]} AS label, ${STOCK_METRICS[metric].sql} AS value FROM variants v JOIN products p ON p.id=v.product_id ${where}
       GROUP BY 1 ORDER BY 2 DESC LIMIT ${limit}`,
      params
    );
    return finishWidget(spec, rows, { metric, group_by: gkey, metricLabel: STOCK_METRICS[metric].label, time: false, scope: 'Current inventory' });
  }
  const m = SALES_METRICS[metric] ? metric : 'revenue';
  const gkey = SALES_GROUPS[spec.group_by] ? spec.group_by : 'day';
  const g = SALES_GROUPS[gkey];
  const days = clampInt(spec.days, 30, 1, 3650);
  const params = [days];
  let extra = '';
  if (spec.category) (params.push(`%${spec.category}%`), (extra = ` AND s.product_type ILIKE $${params.length}`));
  if (spec.channel) (params.push(`%${spec.channel}%`), (extra += ` AND s.channel ILIKE $${params.length}`));
  const rows = await q(
    `SELECT ${g.sql} AS label, ${SALES_METRICS[m].sql} AS value FROM sales s
     WHERE s.sold_at >= now() - make_interval(days => $1::int)${extra}
     GROUP BY 1 ORDER BY ${g.time ? '1 ASC' : '2 DESC'} ${g.time ? '' : 'LIMIT ' + limit}`,
    params
  );
  return finishWidget(spec, rows, { metric: m, group_by: gkey, metricLabel: SALES_METRICS[m].label, time: !!g.time, scope: `Last ${days} days`, days });
}

function finishWidget(spec, rows, meta) {
  const values = rows.map((r) => Number(r.value));
  let chart = spec.chart;
  if (!['bar', 'line', 'pie', 'table'].includes(chart)) chart = meta.time ? 'line' : rows.length <= 6 ? 'pie' : 'bar';
  const pretty = (s) => String(s).replace(/_/g, ' ');
  return {
    title: spec.title || `${meta.metricLabel} by ${pretty(meta.group_by)}`,
    subtitle: meta.scope + (spec.category ? ` · ${spec.category}` : ''),
    chart,
    metric: meta.metric,
    metric_label: meta.metricLabel,
    group_by: meta.group_by,
    days: meta.days,
    labels: rows.map((r) => String(r.label ?? '—')),
    values,
    total: values.reduce((a, b) => a + b, 0),
  };
}

export async function getKpis() {
  const [s] = await q(`SELECT COALESCE(SUM(total),0)::float8 AS revenue_30d, COALESCE(SUM(quantity),0)::int AS units_30d, COUNT(*)::int AS orders_30d FROM sales WHERE sold_at >= now() - interval '30 days'`);
  const [p] = await q(`SELECT COUNT(*)::int AS products FROM products`);
  const [v] = await q(`SELECT COUNT(*)::int AS skus, COALESCE(SUM(stock),0)::int AS units_in_stock, COALESCE(SUM(stock*price),0)::float8 AS stock_value, (COUNT(*) FILTER (WHERE stock<=reorder_level))::int AS low_stock_skus, (COUNT(*) FILTER (WHERE stock=0))::int AS out_of_stock_skus FROM variants`);
  return { ...s, aov_30d: s.orders_30d ? s.revenue_30d / s.orders_30d : 0, ...p, ...v };
}

export async function buildDashboard(principal, spec = {}, channel = 'ui') {
  await authorize(principal, 'dashboard:read', 'dashboard.build', channel, { spec });
  const widgets = Array.isArray(spec.widgets) && spec.widgets.length
    ? spec.widgets.slice(0, 8)
    : [
        { metric: 'revenue', group_by: 'day', days: spec.days || 30 },
        { metric: 'revenue', group_by: 'category', days: spec.days || 30, chart: 'bar' },
        { metric: 'units', group_by: 'product', days: spec.days || 30, limit: 8, chart: 'bar' },
        { metric: 'revenue', group_by: 'channel', days: spec.days || 30, chart: 'pie' },
        { metric: 'stock', group_by: 'status', chart: 'pie' },
        { metric: 'low_stock', group_by: 'category', chart: 'bar' },
      ];
  const built = [];
  for (const w of widgets) built.push(await buildWidget({ days: spec.days, category: spec.category, ...w }));
  await audit(principal, 'dashboard.build', { channel, details: { title: spec.title, widgets: widgets.length } });
  return { title: spec.title || 'Sales & Inventory Dashboard', kpis: await getKpis(), widgets: built, generated_at: new Date().toISOString() };
}

export async function getCategories() {
  return (await q('SELECT product_type AS name, COUNT(*)::int AS products FROM products GROUP BY 1 ORDER BY 2 DESC')).map((r) => r);
}

// ---------------- Export datasets ----------------
export async function exportDataset(principal, dataset = 'inventory', filters = {}, channel = 'ui') {
  await authorize(principal, 'data:export', 'data.export', channel, { dataset, filters });
  let rows;
  if (dataset === 'sales') {
    rows = (await listSales({ ...principal }, { days: filters.days || 90, limit: 5000, category: filters.category }, channel)).items.map((s) => ({
      sold_at: new Date(s.sold_at).toISOString(), sku: s.sku, product_title: s.product_title, product_type: s.product_type, quantity: s.quantity, unit_price: s.unit_price, total: s.total, channel: s.channel, city: s.city,
    }));
  } else if (dataset === 'products') {
    rows = (await listProducts(principal, { limit: 500, category: filters.category, low_stock: filters.low_stock }, channel)).items.map(({ updated_at, ...p }) => p);
  } else {
    rows = (await listInventory(principal, { limit: 2000, low_stock: filters.low_stock, category: filters.category, sort: 'title' }, channel)).items.map((v) => ({
      sku: v.sku, title: v.title, product_type: v.product_type, size: v.size, price: v.price, stock: v.stock, reorder_level: v.reorder_level, location: v.location,
    }));
  }
  await audit(principal, 'data.export', { channel, details: { dataset, filters, rows: rows.length } });
  return rows;
}

// ---------------- Import (Excel / CSV rows) ----------------
const pick = (r, ...keys) => {
  for (const k of keys) if (r[k] !== undefined && r[k] !== null && String(r[k]).trim() !== '') return r[k];
  return undefined;
};

export async function importRows(principal, rows, dataset, channel = 'ui') {
  await authorize(principal, 'inventory:import', 'data.import', channel, { dataset, rows: rows.length });
  const report = { dataset, rows: rows.length, created_products: 0, created_variants: 0, updated_variants: 0, sales_imported: 0, errors: [] };
  for (const [i, r] of rows.entries()) {
    const line = i + 2;
    try {
      const sku = String(pick(r, 'sku', 'variant_sku', 'barcode') ?? '').trim();
      if (!sku) throw new Error('missing sku');
      if (dataset === 'sales') {
        const qty = parseInt(pick(r, 'quantity', 'qty', 'units'), 10);
        if (!(qty > 0)) throw new Error('quantity must be > 0');
        const [v] = await q('SELECT v.id,v.price::float8 AS price,p.title,p.product_type FROM variants v JOIN products p ON p.id=v.product_id WHERE v.sku=$1', [sku]);
        const unit = Number(pick(r, 'unit_price', 'price') ?? v?.price ?? 0);
        const when = pick(r, 'sold_at', 'date', 'order_date');
        const d = when ? new Date(typeof when === 'number' ? Math.round((when - 25569) * 864e5) : when) : new Date();
        if (isNaN(d)) throw new Error('invalid sold_at date');
        await q(`INSERT INTO sales (variant_id,sku,product_title,product_type,quantity,unit_price,total,channel,city,sold_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`, [
          v?.id || null, sku, pick(r, 'product_title', 'title') || v?.title || sku, pick(r, 'product_type', 'category') || v?.product_type || 'General', qty, unit, qty * unit, pick(r, 'channel') || 'Website', pick(r, 'city') || 'Delhi', d.toISOString(),
        ]);
        report.sales_imported++;
        continue;
      }
      const stock = pick(r, 'stock', 'quantity', 'qty', 'inventory');
      const price = pick(r, 'price', 'mrp');
      const reorder = pick(r, 'reorder_level', 'reorder');
      if (stock !== undefined && !(parseInt(stock, 10) >= 0)) throw new Error('stock must be >= 0');
      const [existing] = await q('SELECT id FROM variants WHERE sku=$1', [sku]);
      if (existing) {
        await q(
          `UPDATE variants SET stock=COALESCE($1,stock), price=COALESCE($2,price), reorder_level=COALESCE($3,reorder_level), size=COALESCE($4,size), location=COALESCE($5,location), updated_at=now() WHERE id=$6`,
          [stock !== undefined ? parseInt(stock, 10) : null, price !== undefined ? Number(price) : null, reorder !== undefined ? parseInt(reorder, 10) : null, pick(r, 'size', 'option1') ?? null, pick(r, 'location', 'warehouse') ?? null, existing.id]
        );
        report.updated_variants++;
      } else {
        const title = String(pick(r, 'title', 'product_title', 'name') ?? '').trim();
        if (!title) throw new Error(`new SKU ${sku} needs a title column`);
        const handle = slugify(pick(r, 'handle') || title);
        let [prod] = await q('SELECT id FROM products WHERE handle=$1', [handle]);
        if (!prod) {
          [prod] = await q(`INSERT INTO products (title,handle,product_type,image_url) VALUES ($1,$2,$3,$4) RETURNING id`, [title, handle, pick(r, 'product_type', 'category') || 'General', pick(r, 'image_url') || null]);
          report.created_products++;
        }
        await q('INSERT INTO variants (product_id,sku,size,price,stock,reorder_level,location) VALUES ($1,$2,$3,$4,$5,$6,$7)', [
          prod.id, sku, String(pick(r, 'size', 'option1') || 'One Size'), Number(price || 0), parseInt(stock || 0, 10), parseInt(reorder ?? 5, 10), pick(r, 'location', 'warehouse') || 'Gurugram WH',
        ]);
        report.created_variants++;
      }
    } catch (e) {
      if (report.errors.length < 50) report.errors.push({ row: line, error: e.message });
    }
  }
  await audit(principal, 'data.import', { channel, details: { ...report, errors: report.errors.length } });
  return report;
}
