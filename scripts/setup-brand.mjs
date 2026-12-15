#!/usr/bin/env node
// Reusable setup workflow: brand URL -> (1) base e-commerce site on Shopify (optional) and
// (2) the agentic version (admin DB + agent HTML + JSON API + MCP) on the deployed app.
//
//   node scripts/setup-brand.mjs https://www.blackberrys.com \
//        [--max 60] [--out sample-data] \
//        [--app https://your-app.vercel.app --email admin@demo.com --password Admin@123 [--replace]] \
//        [--shopify]   (needs SHOPIFY_STORE_DOMAIN + SHOPIFY_ADMIN_TOKEN env vars)
import fs from 'node:fs';
import path from 'node:path';
import * as XLSX from 'xlsx';

const args = process.argv.slice(2);
const flag = (n) => args.includes('--' + n);
const opt = (n, d) => { const i = args.indexOf('--' + n); return i >= 0 ? args[i + 1] : d; };
const brandUrl = args.find((a) => !a.startsWith('--') && !args[args.indexOf(a) - 1]?.startsWith('--')) || process.env.BRAND_URL;
if (!brandUrl) { console.error('usage: node scripts/setup-brand.mjs <brand-url> [--max 60] [--app URL --email E --password P] [--shopify]'); process.exit(1); }
const origin = new URL(/^https?:/.test(brandUrl) ? brandUrl : 'https://' + brandUrl).origin;
const max = Number(opt('max', 60));
const outDir = opt('out', 'sample-data');
const slug = new URL(origin).hostname.replace(/^www\./, '').split('.')[0];

// STEP 1: pull the live catalog (Shopify public products.json)
console.log(`\n[1/4] Fetching catalog from ${origin}/products.json …`);
const products = [];
for (let page = 1; products.length < max && page <= 10; page++) {
  const r = await fetch(`${origin}/products.json?limit=250&page=${page}`, { headers: { 'user-agent': 'Mozilla/5.0 AgenticAdminSetup/1.0' } });
  if (!r.ok) throw new Error(`HTTP ${r.status}: ${origin} does not expose /products.json (not a Shopify storefront?)`);
  const j = await r.json();
  if (!j.products?.length) break;
  products.push(...j.products.slice(0, max - products.length));
}
console.log(`      ${products.length} products, ${products.reduce((a, p) => a + p.variants.length, 0)} variants`);

// STEP 2: write the database upload files (JSON catalog + Excel inventory sheet)
fs.mkdirSync(outDir, { recursive: true });
const rows = products.flatMap((p) => p.variants.map((v) => ({ sku: v.sku || `${p.handle}-${v.option1}`, title: p.title, product_type: p.product_type || 'General', size: v.option1 || 'One Size', price: Number(v.price), stock: v.available === false ? 0 : 10 + Math.floor(Math.random() * 30), reorder_level: 5, location: 'Main WH', image_url: p.images?.[0]?.src || '' })));
fs.writeFileSync(path.join(outDir, `${slug}-catalog.json`), JSON.stringify({ brand: products[0]?.vendor || slug, source: origin, products }, null, 2));
const wb = XLSX.utils.book_new();
XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), 'inventory');
fs.writeFileSync(path.join(outDir, `${slug}-inventory.xlsx`), XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }));
console.log(`[2/4] Wrote ${outDir}/${slug}-catalog.json and ${outDir}/${slug}-inventory.xlsx (${rows.length} rows)`);

// STEP 3 (optional): create the base e-commerce site on Shopify via the Admin GraphQL API
if (flag('shopify')) {
  const shop = process.env.SHOPIFY_STORE_DOMAIN;
  const token = process.env.SHOPIFY_ADMIN_TOKEN;
  const ver = process.env.SHOPIFY_API_VERSION || '2025-01';
  if (!shop || !token) throw new Error('Set SHOPIFY_STORE_DOMAIN (xxx.myshopify.com) and SHOPIFY_ADMIN_TOKEN (shpat_…) for --shopify');
  console.log(`[3/4] Creating ${products.length} products on ${shop} (Admin API ${ver}) …`);
  const M = `mutation productSet($input: ProductSetInput!) { productSet(synchronous: true, input: $input) { product { id handle } userErrors { field message } } }`;
  let okCount = 0;
  for (const p of products) {
    const sizes = [...new Set(p.variants.map((v) => v.option1 || 'Default'))];
    const input = {
      title: p.title, handle: p.handle, productType: p.product_type, vendor: p.vendor, descriptionHtml: p.body_html || '', status: 'ACTIVE', tags: p.tags,
      productOptions: [{ name: 'Size', values: sizes.map((name) => ({ name })) }],
      variants: p.variants.map((v) => ({ optionValues: [{ optionName: 'Size', name: v.option1 || 'Default' }], price: String(v.price), inventoryItem: { sku: v.sku || undefined, tracked: true } })),
      files: (p.images || []).slice(0, 3).map((im) => ({ originalSource: im.src, contentType: 'IMAGE' })),
    };
    const r = await fetch(`https://${shop}/admin/api/${ver}/graphql.json`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-shopify-access-token': token }, body: JSON.stringify({ query: M, variables: { input } }) });
    const j = await r.json();
    const errs = j.errors || j.data?.productSet?.userErrors;
    if (errs?.length) console.warn('      ✘', p.title, JSON.stringify(errs).slice(0, 200));
    else okCount++;
    await new Promise((s) => setTimeout(s, 350)); // stay under Shopify rate limits
  }
  console.log(`      ${okCount}/${products.length} products created on Shopify`);
} else console.log('[3/4] Skipped Shopify push (add --shopify with SHOPIFY_STORE_DOMAIN + SHOPIFY_ADMIN_TOKEN)');

// STEP 4 (optional): load the deployed admin app -> agentic version goes live
const app = opt('app');
if (app) {
  console.log(`[4/4] Loading ${origin} into ${app} …`);
  const login = await fetch(`${app}/api/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: opt('email', 'admin@demo.com'), password: opt('password', 'Admin@123') }) });
  if (!login.ok) throw new Error('Admin login failed: ' + (await login.text()));
  const cookie = login.headers.get('set-cookie').split(';')[0];
  const r = await fetch(`${app}/api/setup/brand`, { method: 'POST', headers: { 'content-type': 'application/json', cookie }, body: JSON.stringify({ url: origin, max, replace: flag('replace') }) });
  const j = await r.json();
  if (!j.ok) throw new Error(JSON.stringify(j.error));
  console.log(`      imported ${j.data.products} products / ${j.data.variants} SKUs + ${j.data.sales_generated} sample sales`);
  console.log(`\nAgentic version is live:\n  Human admin  ${app}/admin\n  Agent HTML   ${app}/agent\n  Agent JSON   ${app}/api/agent/v1/catalog\n  MCP server   ${app}/api/mcp`);
} else console.log(`[4/4] Skipped app load (add --app https://your-app.vercel.app). You can also upload ${outDir}/${slug}-inventory.xlsx on /admin/excel.`);
