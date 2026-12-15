// Brand ingestion: pulls a real D2C catalog from any Shopify storefront (<brand>/products.json),
// normalises it, and upserts it into the database. Used by seeding, the admin "Brand setup"
// screen, the setup-brand CLI and the setup prompt workflow.
import snapshot from '../db/brand-snapshot.json';

export function rng(seed = 42) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const slugify = (s) =>
  String(s || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
    .slice(0, 80) || 'item';

const stripHtml = (h) =>
  String(h || '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 500);

function normalizeShopifyProduct(p, vendorFallback) {
  const variants = (p.variants || []).map((v, i) => ({
    sku: String(v.sku || `${p.handle}-${slugify(v.option1 || v.title || i)}`).trim(),
    size: String(v.option1 || v.title || 'One Size'),
    price: Number(v.price || 0),
  }));
  return {
    external_id: String(p.id || ''),
    title: p.title,
    handle: p.handle || slugify(p.title),
    product_type: p.product_type || 'General',
    vendor: p.vendor || vendorFallback,
    tags: Array.isArray(p.tags) ? p.tags.slice(0, 12).join(', ') : String(p.tags || ''),
    image_url: p.images?.[0]?.src || p.image?.src || null,
    description: stripHtml(p.body_html),
    variants: variants.length ? variants : [{ sku: `${p.handle}-os`, size: 'One Size', price: 0 }],
  };
}

export function normalizeBrandUrl(url) {
  let u = String(url || '').trim();
  if (!u) throw new Error('Brand URL is required');
  if (!/^https?:\/\//i.test(u)) u = 'https://' + u;
  const parsed = new URL(u);
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') throw new Error('Only http(s) URLs');
  return parsed.origin;
}

/** Fetch a live Shopify catalog. Returns { brand, source, products[] } */
export async function fetchShopifyCatalog(brandUrl, max = 60) {
  const origin = normalizeBrandUrl(brandUrl);
  const host = new URL(origin).hostname.replace(/^www\./, '');
  const vendorFallback = host.split('.')[0].replace(/^./, (c) => c.toUpperCase());
  const out = [];
  for (let page = 1; out.length < max && page <= 10; page++) {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 9000);
    let res;
    try {
      res = await fetch(`${origin}/products.json?limit=250&page=${page}`, {
        signal: ctrl.signal,
        headers: { 'user-agent': 'Mozilla/5.0 (compatible; AgenticAdminImporter/1.0)', accept: 'application/json' },
        cache: 'no-store',
      });
    } finally {
      clearTimeout(t);
    }
    if (!res.ok) throw new Error(`${origin}/products.json returned HTTP ${res.status} (is it a Shopify store?)`);
    const json = await res.json();
    const items = json.products || [];
    if (!items.length) break;
    for (const p of items) {
      if (out.length >= max) break;
      out.push(normalizeShopifyProduct(p, vendorFallback));
    }
  }
  if (!out.length) throw new Error('No products found at ' + origin);
  return { brand: out[0].vendor || vendorFallback, source: `${origin}/products.json`, products: out };
}

export function snapshotCatalog() {
  return {
    brand: snapshot.brand,
    source: snapshot.source + ' (bundled snapshot)',
    products: snapshot.products.map((p) => ({
      external_id: String(p.id),
      title: p.title,
      handle: p.handle,
      product_type: p.product_type,
      vendor: snapshot.brand,
      tags: '',
      image_url: p.image,
      description: '',
      variants: p.sizes.map((s, i) => ({
        sku: i === 0 ? p.sku : `${p.sku}-${slugify(s)}`,
        size: s,
        price: Number(p.price),
      })),
    })),
  };
}

/** Upsert a normalised catalog. Stock levels are sample data (deterministic per SKU). */
export async function importCatalog(db, catalog, { replace = false, seed = 7 } = {}) {
  const r = rng(seed);
  let products = 0;
  let variants = 0;
  await db.tx(async (tx) => {
    if (replace) {
      await tx.query('DELETE FROM sales');
      await tx.query('DELETE FROM products');
    }
    for (const p of catalog.products) {
      const { rows } = await tx.query(
        `INSERT INTO products (external_id,title,handle,product_type,vendor,tags,image_url,description)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
         ON CONFLICT (handle) DO UPDATE SET title=EXCLUDED.title, product_type=EXCLUDED.product_type,
           vendor=EXCLUDED.vendor, image_url=EXCLUDED.image_url, updated_at=now()
         RETURNING id`,
        [p.external_id, p.title, p.handle, p.product_type, p.vendor, p.tags, p.image_url, p.description]
      );
      products++;
      for (const v of p.variants) {
        const stock = r() < 0.12 ? Math.floor(r() * 4) : 5 + Math.floor(r() * 45);
        await tx.query(
          `INSERT INTO variants (product_id,sku,size,price,stock,reorder_level,location)
           VALUES ($1,$2,$3,$4,$5,$6,$7)
           ON CONFLICT (sku) DO UPDATE SET price=EXCLUDED.price, size=EXCLUDED.size, product_id=EXCLUDED.product_id, updated_at=now()`,
          [rows[0].id, v.sku, v.size, v.price, stock, 5, r() < 0.7 ? 'Gurugram WH' : 'Mumbai WH']
        );
        variants++;
      }
    }
  });
  return { brand: catalog.brand, source: catalog.source, products, variants };
}

const CHANNELS = ['Website', 'Website', 'Website', 'Mobile App', 'Myntra', 'Retail Store'];
const CITIES = ['Delhi', 'Mumbai', 'Bengaluru', 'Gurugram', 'Hyderabad', 'Pune', 'Chennai', 'Kolkata', 'Jaipur', 'Chandigarh'];

/** Sample sales history (synthetic, deterministic) over the real catalog. */
export async function generateSales(db, { days = 90, perDay = 18, seed = 99 } = {}) {
  const r = rng(seed);
  const { rows: vs } = await db.query(
    `SELECT v.id, v.sku, v.price::float8 AS price, p.title, p.product_type FROM variants v JOIN products p ON p.id=v.product_id`
  );
  if (!vs.length) return 0;
  const now = Date.now();
  const batch = [];
  for (let d = days; d >= 0; d--) {
    const weekend = new Date(now - d * 864e5).getDay() % 6 === 0;
    const n = Math.round(perDay * (0.6 + r() * 0.8) * (weekend ? 1.4 : 1));
    for (let i = 0; i < n; i++) {
      const v = vs[Math.floor(Math.pow(r(), 1.6) * vs.length)];
      const qty = r() < 0.85 ? 1 : 2;
      const ts = new Date(now - d * 864e5 - Math.floor(r() * 864e5 * 0.9));
      batch.push([v.id, v.sku, v.title, v.product_type, qty, v.price, qty * v.price, CHANNELS[Math.floor(r() * CHANNELS.length)], CITIES[Math.floor(r() * CITIES.length)], ts.toISOString()]);
    }
  }
  for (let i = 0; i < batch.length; i += 200) {
    const chunk = batch.slice(i, i + 200);
    const vals = chunk.map((_, j) => `(${Array.from({ length: 10 }, (_, k) => '$' + (j * 10 + k + 1)).join(',')})`).join(',');
    await db.query(
      `INSERT INTO sales (variant_id,sku,product_title,product_type,quantity,unit_price,total,channel,city,sold_at) VALUES ${vals}`,
      chunk.flat()
    );
  }
  return batch.length;
}
