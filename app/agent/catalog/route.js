export const runtime = "nodejs";
export const dynamic = "force-dynamic";
import { agentHtml, table, esc, inr } from '@backend/lib/agent-html.js';
import { listProducts } from '@backend/lib/services.js';
export const GET = agentHtml(async (req, agent) => {
  const sp = Object.fromEntries(req.nextUrl.searchParams);
  const limit = 50;
  const page = Math.max(1, parseInt(sp.page || '1', 10));
  const r = await listProducts(agent, { ...sp, limit, offset: (page - 1) * limit }, 'agent-html');
  const qs = new URLSearchParams({ ...sp, page: String(page + 1) });
  return {
    title: 'Product catalog',
    jsonHref: '/api/agent/v1/catalog?' + new URLSearchParams(sp),
    body: `<form method="get" action="/agent/catalog"><fieldset><legend>Filter</legend>
<label>Search <input name="q" value="${esc(sp.q)}"></label> <label>Category <input name="category" value="${esc(sp.category)}"></label>
<label>Max price <input name="max_price" type="number" value="${esc(sp.max_price)}"></label>
<label><input type="checkbox" name="low_stock" value="1" ${sp.low_stock ? 'checked' : ''}> Low stock only</label> <button type="submit">Apply</button></fieldset></form>
<p data-total="${r.total}">Total matching products: ${r.total}. Page ${page}.</p>
${table('Products', [
  { label: 'ID', key: 'id' },
  { label: 'Title', html: (p) => `<a href="/agent/products/${p.id}" itemprop="name">${esc(p.title)}</a>` },
  { label: 'Category', key: 'product_type' },
  { label: 'Price (INR)', html: (p) => `<span itemprop="offers" itemscope itemtype="https://schema.org/Offer"><meta itemprop="priceCurrency" content="INR"><span itemprop="price" content="${p.price}">${inr(p.price)}</span><link itemprop="availability" href="https://schema.org/${p.total_stock > 0 ? 'InStock' : 'OutOfStock'}"></span>` },
  { label: 'Total stock', key: 'total_stock' },
  { label: 'Sizes', key: 'variant_count' },
  { label: 'Low-stock sizes', key: 'low_stock_variants' },
  { label: 'Status', key: 'status' },
], r.items, (p) => ` itemscope itemtype="https://schema.org/Product" data-product-id="${p.id}" data-stock="${p.total_stock}"`)}
${r.total > page * limit ? `<p><a rel="next" href="/agent/catalog?${qs}">Next page</a></p>` : ''}`,
  };
});
