export const runtime = "nodejs";
export const dynamic = "force-dynamic";
import { agentRoute, spParams } from '@backend/lib/agent-api.js';
import { listProducts } from '@backend/lib/services.js';
export const GET = agentRoute(async (req, a) => {
  const r = await listProducts(a, spParams(req), 'agent-api');
  return { ...r, items: r.items.map((p) => ({ id: p.id, title: p.title, handle: p.handle, category: p.product_type, vendor: p.vendor, status: p.status, price_inr: p.price, max_price_inr: p.max_price, in_stock: p.total_stock > 0, total_stock: p.total_stock, variant_count: p.variant_count, low_stock_variants: p.low_stock_variants, image_url: p.image_url, url: '/api/agent/v1/products/' + p.id })) };
});
