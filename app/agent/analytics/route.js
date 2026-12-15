export const runtime = "nodejs";
export const dynamic = "force-dynamic";
import { agentHtml, table, esc } from '@backend/lib/agent-html.js';
import { buildDashboard } from '@backend/lib/services.js';
const opt = (vals, cur) => vals.map((v) => `<option value="${v}"${v === cur ? ' selected' : ''}>${v}</option>`).join('');
export const GET = agentHtml(async (req, agent) => {
  const sp = Object.fromEntries(req.nextUrl.searchParams);
  const metric = sp.metric || 'revenue';
  const group_by = sp.group_by || 'category';
  const d = await buildDashboard(agent, { widgets: [{ metric, group_by, days: sp.days || 30, limit: 50 }] }, 'agent-html');
  const w = d.widgets[0];
  const k = d.kpis;
  return {
    title: 'Analytics',
    jsonHref: '/api/agent/v1/analytics?' + new URLSearchParams({ metric, group_by, days: sp.days || '30' }),
    body: `<section><h2>Key figures</h2><dl>${Object.entries(k).map(([a, b]) => `<dt>${esc(a)}</dt><dd data-kpi="${esc(a)}">${typeof b === 'number' ? Math.round(b * 100) / 100 : esc(b)}</dd>`).join('')}</dl></section>
<form method="get" action="/agent/analytics"><fieldset><legend>Query</legend>
<label>Metric <select name="metric">${opt(['revenue', 'units', 'orders', 'aov', 'stock', 'stock_value', 'low_stock', 'skus'], metric)}</select></label>
<label>Group by <select name="group_by">${opt(['day', 'week', 'month', 'category', 'product', 'channel', 'city', 'sku', 'size', 'location', 'status'], group_by)}</select></label>
<label>Days <input name="days" type="number" value="${esc(sp.days || 30)}"></label> <button type="submit">Run</button></fieldset></form>
<h2>${esc(w.title)} (${esc(w.subtitle)})</h2>
${table(w.title, [{ label: w.group_by, key: 'label' }, { label: w.metric_label, key: 'value' }], w.labels.map((l, i) => ({ label: l, value: Math.round(w.values[i] * 100) / 100 })))}`,
  };
});
