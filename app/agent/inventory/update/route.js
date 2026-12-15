export const runtime = "nodejs";
export const dynamic = "force-dynamic";
import { agentHtml, table, esc } from '@backend/lib/agent-html.js';
import { updateStock } from '@backend/lib/services.js';
export const POST = agentHtml(async (req, agent) => {
  const f = Object.fromEntries(await req.formData());
  const r = await updateStock(agent, { sku: f.sku, set: f.set, delta: f.delta }, 'agent-html');
  const back = String(f.return_to || '/agent/inventory');
  return {
    title: 'Stock updated',
    body: `<p role="status" data-result="success">Updated ${r.updated} SKU(s).</p>${table('Result', [{ label: 'SKU', key: 'sku' }, { label: 'Previous stock', key: 'previous_stock' }, { label: 'New stock', key: 'stock' }, { label: 'Low stock', get: (v) => (v.low_stock ? 'yes' : 'no') }], r.items)}
<p><a href="${esc(back.startsWith('/agent') ? back : '/agent')}">Back</a></p>`,
  };
});
