export const runtime = "nodejs";
export const dynamic = "force-dynamic";
import { agentHtml, table, inr, esc } from '@backend/lib/agent-html.js';
import { listSales } from '@backend/lib/services.js';
export const GET = agentHtml(async (req, agent) => {
  const sp = Object.fromEntries(req.nextUrl.searchParams);
  const r = await listSales(agent, { days: sp.days || 30, limit: 200, ...sp }, 'agent-html');
  return {
    title: `Sales, last ${r.summary.days} days`,
    jsonHref: '/api/agent/v1/sales?' + new URLSearchParams(sp),
    body: `<dl><dt>Orders</dt><dd>${r.summary.orders}</dd><dt>Units</dt><dd>${r.summary.units}</dd><dt>Revenue</dt><dd data-revenue="${r.summary.revenue}">${inr(r.summary.revenue)}</dd></dl>
<form method="get" action="/agent/sales"><label>Days <input name="days" type="number" min="1" value="${esc(r.summary.days)}"></label> <button type="submit">Apply</button></form>
${table('Most recent 200 sales lines', [{ label: 'Sold at', get: (s) => new Date(s.sold_at).toISOString() }, { label: 'SKU', key: 'sku' }, { label: 'Product', key: 'product_title' }, { label: 'Qty', key: 'quantity' }, { label: 'Total (INR)', get: (s) => s.total }, { label: 'Channel', key: 'channel' }, { label: 'City', key: 'city' }], r.items)}`,
  };
});
