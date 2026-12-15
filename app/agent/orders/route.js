export const runtime = "nodejs";
export const dynamic = "force-dynamic";
import { agentHtml, esc, inr } from '@backend/lib/agent-html.js';
import { recordSale } from '@backend/lib/services.js';
export const POST = agentHtml(async (req, agent) => {
  const f = Object.fromEntries(await req.formData());
  const s = await recordSale(agent, { sku: f.sku, quantity: f.quantity, channel: f.channel || 'Agent', city: f.city }, 'agent-html');
  const back = String(f.return_to || '/agent');
  return { title: 'Order recorded', body: `<p role="status" data-result="success" data-sale-id="${s.id}">Recorded ${s.quantity} × ${esc(s.product_title)} (SKU ${esc(s.sku)}) for ${inr(s.total)}. Remaining stock: ${s.remaining_stock}.</p><p><a href="${esc(back.startsWith('/agent') ? back : '/agent')}">Back</a></p>` };
});
