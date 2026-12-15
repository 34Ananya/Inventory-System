export const runtime = "nodejs";
export const dynamic = "force-dynamic";
import { agentHtml, table, esc } from '@backend/lib/agent-html.js';
import { listInventory } from '@backend/lib/services.js';
export const GET = agentHtml(async (req, agent) => {
  const sp = Object.fromEntries(req.nextUrl.searchParams);
  const r = await listInventory(agent, { ...sp, limit: 500 }, 'agent-html');
  return {
    title: sp.low_stock ? 'Low-stock SKUs (at or below reorder level)' : 'Inventory by SKU',
    jsonHref: '/api/agent/v1/inventory?' + new URLSearchParams(sp),
    body: `<p data-total="${r.total}">${r.total} SKU(s).</p>${table('Inventory', [
      { label: 'SKU', key: 'sku' }, { label: 'Product', html: (v) => `<a href="/agent/products/${v.product_id}">${esc(v.title)}</a>` }, { label: 'Size', key: 'size' },
      { label: 'Category', key: 'product_type' }, { label: 'Stock', key: 'stock' }, { label: 'Reorder level', key: 'reorder_level' }, { label: 'Low stock', get: (v) => (v.low_stock ? 'yes' : 'no') }, { label: 'Location', key: 'location' },
    ], r.items, (v) => ` data-sku="${esc(v.sku)}" data-stock="${v.stock}"`)}`,
  };
});
