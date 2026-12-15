export const runtime = "nodejs";
export const dynamic = "force-dynamic";
import { agentHtml, table, esc, inr, can } from '@backend/lib/agent-html.js';
import { getProduct } from '@backend/lib/services.js';
export const GET = agentHtml(async (req, agent, params) => {
  const p = await getProduct(agent, decodeURIComponent(params.id), 'agent-html');
  const canStock = can(agent, 'inventory:write');
  const canSell = can(agent, 'sales:write');
  return {
    title: p.title,
    jsonHref: '/api/agent/v1/products/' + p.id,
    body: `<article itemscope itemtype="https://schema.org/Product" data-product-id="${p.id}">
<dl>
<dt>Product ID</dt><dd>${p.id}</dd><dt>Handle</dt><dd itemprop="productID">${esc(p.handle)}</dd>
<dt>Brand</dt><dd itemprop="brand">${esc(p.vendor)}</dd><dt>Category</dt><dd itemprop="category">${esc(p.product_type)}</dd>
<dt>Status</dt><dd>${esc(p.status)}</dd><dt>Total stock</dt><dd data-total-stock="${p.total_stock}">${p.total_stock}</dd>
<dt>Units sold (30 days)</dt><dd>${p.sales_30d.units_30d}</dd><dt>Revenue (30 days)</dt><dd>${inr(p.sales_30d.revenue_30d)}</dd>
${p.image_url ? `<dt>Image URL</dt><dd><a itemprop="image" href="${esc(p.image_url)}">${esc(p.image_url)}</a></dd>` : ''}
${p.description ? `<dt>Description</dt><dd itemprop="description">${esc(p.description)}</dd>` : ''}
</dl>
${table('Variants (one row per SKU/size)', [
  { label: 'SKU', key: 'sku' }, { label: 'Size', key: 'size' }, { label: 'Price (INR)', get: (v) => v.price },
  { label: 'Stock', key: 'stock' }, { label: 'Reorder level', key: 'reorder_level' }, { label: 'Low stock', get: (v) => (v.low_stock ? 'yes' : 'no') }, { label: 'Location', key: 'location' },
  ...(canStock ? [{ label: 'Set stock', html: (v) => `<form method="post" action="/agent/inventory/update"><input type="hidden" name="sku" value="${esc(v.sku)}"><input type="hidden" name="return_to" value="/agent/products/${p.id}"><label>New stock for ${esc(v.sku)} <input name="set" type="number" min="0" required value="${v.stock}"></label> <button type="submit">Set stock</button></form>` },
                  { label: 'Adjust', html: (v) => `<form method="post" action="/agent/inventory/update"><input type="hidden" name="sku" value="${esc(v.sku)}"><input type="hidden" name="return_to" value="/agent/products/${p.id}"><label>Add/remove units for ${esc(v.sku)} <input name="delta" type="number" required value="10"></label> <button type="submit">Adjust stock</button></form>` }] : []),
  ...(canSell ? [{ label: 'Record order', html: (v) => `<form method="post" action="/agent/orders"><input type="hidden" name="sku" value="${esc(v.sku)}"><input type="hidden" name="return_to" value="/agent/products/${p.id}"><label>Quantity <input name="quantity" type="number" min="1" value="1" required></label> <button type="submit">Record order for ${esc(v.sku)}</button></form>` }] : []),
], p.variants, (v) => ` data-sku="${esc(v.sku)}" data-stock="${v.stock}" data-low-stock="${v.low_stock}"`)}
${canStock ? '' : '<p>Your agent role is read-only for inventory, so no stock forms are shown.</p>'}
</article>`,
  };
});
