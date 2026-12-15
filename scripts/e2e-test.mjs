// End-to-end smoke test against a running instance: humans, RBAC, Excel, prompts, agent JSON, agent HTML, MCP.
//   BASE=http://localhost:3000 node scripts/e2e-test.mjs
import fs from 'node:fs';
const BASE = process.env.BASE || 'http://localhost:3000';
let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => { cond ? pass++ : fail++; console.log(`${cond ? '✔' : '✘'} ${name}${extra ? ' — ' + extra : ''}`); };

async function login(email, password) {
  const r = await fetch(BASE + '/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password }) });
  return (r.headers.get('set-cookie') || '').split(';')[0];
}
const H = (cookie) => ({ cookie, 'content-type': 'application/json' });
const prompt = async (cookie, p) => (await fetch(BASE + '/api/prompt', { method: 'POST', headers: H(cookie), body: JSON.stringify({ prompt: p }) })).json();

const health = await (await fetch(BASE + '/api/health')).json();
ok('health + seed', health.ok && health.products > 0 && health.sales > 0, JSON.stringify(health));

const admin = await login('admin@demo.com', 'Admin@123');
const manager = await login('manager@demo.com', 'Manager@123');
const analyst = await login('analyst@demo.com', 'Analyst@123');
ok('human logins (3 roles)', admin && manager && analyst);
ok('bad password rejected', !(await login('admin@demo.com', 'nope')));

const list = await (await fetch(BASE + '/api/products?limit=5', { headers: H(analyst) })).json();
ok('analyst can read products', list.ok && list.items.length > 0);
const sku = (await (await fetch(BASE + '/api/inventory?limit=1&sort=title', { headers: H(admin) })).json()).items[0].sku;
const r403 = await fetch(BASE + '/api/inventory', { method: 'PATCH', headers: H(analyst), body: JSON.stringify({ sku, delta: 1 }) });
ok('analyst blocked from stock write (403)', r403.status === 403);
const upd = await (await fetch(BASE + '/api/inventory', { method: 'PATCH', headers: H(manager), body: JSON.stringify({ sku, set: 33 }) })).json();
ok('manager sets stock', upd.ok && upd.data.items[0].stock === 33);
const delMgr = await fetch(BASE + '/api/products/' + list.items[0].id, { method: 'DELETE', headers: H(manager) });
ok('manager blocked from delete (403)', delMgr.status === 403);

// Excel
const fd = new FormData();
fd.append('file', new Blob([fs.readFileSync('sample-data/new-products.csv')]), 'new-products.csv');
const imp = await (await fetch(BASE + '/api/excel/import', { method: 'POST', headers: { cookie: manager }, body: fd })).json();
ok('csv import creates products', imp.ok && imp.data.created_variants >= 1, JSON.stringify(imp.data || imp.error));
const fd2 = new FormData();
fd2.append('file', new Blob([fs.readFileSync('sample-data/inventory-update.xlsx')]), 'inventory-update.xlsx');
const imp2 = await (await fetch(BASE + '/api/excel/import', { method: 'POST', headers: { cookie: admin }, body: fd2 })).json();
ok('xlsx inventory update', imp2.ok && imp2.data.updated_variants + imp2.data.created_variants === 15, JSON.stringify(imp2.data || imp2.error));
const fd3 = new FormData();
fd3.append('file', new Blob([fs.readFileSync('sample-data/sales-import.csv')]), 'sales-import.csv');
const imp3 = await (await fetch(BASE + '/api/excel/import', { method: 'POST', headers: { cookie: admin }, body: fd3 })).json();
ok('sales csv import', imp3.ok && imp3.data.sales_imported === 10, JSON.stringify(imp3.data || imp3.error));
const ex = await fetch(BASE + '/api/excel/export?dataset=inventory&format=xlsx&low_stock=1', { headers: { cookie: analyst } });
ok('xlsx export', ex.ok && (ex.headers.get('content-type') || '').includes('spreadsheet'));

// Prompts
const tests = [
  ['Show formal shirts under ₹3300', (r) => r.kind === 'table' && r.data.length > 0 && r.data.every((p) => p.price <= 3300)],
  ['Show low stock items', (r) => r.kind === 'table' && r.table === 'inventory'],
  ['Add 15 units to Black Solid Trouser - Quaf size 32', (r) => r.kind === 'table' && r.data[0]?.stock === r.data[0]?.previous_stock + 15],
  [`Set stock of ${sku} to 12`, (r) => r.data?.[0]?.stock === 12],
  ['Set the price of Navy Three Piece Textured Suit - Liston to 16999', (r) => r.kind === 'product' && r.data.variants[0].price === 16999],
  ['Add a new product "Prompt Test Shirt - Alpha" price ₹2499 category Formal Shirts sizes 38,40 stock 7', (r) => r.kind === 'product' && r.data.variants.length === 2],
  ['Archive Prompt Test Shirt - Alpha', (r) => r.data?.status === 'archived'],
  ['Build a sales dashboard for the last 60 days', (r) => r.kind === 'dashboard' && r.data.widgets.length >= 4],
  ['Revenue by category as a pie chart for last 90 days', (r) => r.kind === 'dashboard' && r.data.widgets[0].chart === 'pie' && r.data.widgets[0].group_by === 'category'],
  ['Top 5 products by units sold this month', (r) => r.data?.widgets?.[0]?.labels.length <= 5 && r.data.widgets[0].metric === 'units'],
  ['Stock value by location', (r) => r.data?.widgets?.[0]?.metric === 'stock_value'],
  ['Download low stock inventory as Excel', (r) => r.kind === 'download' && r.data.url.includes('low_stock=1')],
  ['Show sales for last 7 days', (r) => r.kind === 'table' && r.table === 'sales'],
];
for (const [p, check] of tests) {
  const r = await prompt(admin, p);
  ok('prompt: ' + p, r.ok && check(r), r.ok ? `${r.plan.source} → ${r.plan.intent}` : r.error?.message);
}
const del = await prompt(admin, 'Delete product Prompt Test Shirt - Alpha');
ok('prompt delete asks confirmation', del.kind === 'confirm' && del.confirm_token);
const conf = await (await fetch(BASE + '/api/prompt', { method: 'POST', headers: H(admin), body: JSON.stringify({ confirm_token: del.confirm_token }) })).json();
ok('prompt delete confirmed', conf.ok && conf.data.deleted);
const blocked = await prompt(analyst, 'Add 5 units to Black Solid Trouser - Quaf size 32');
ok('analyst prompt write blocked', !blocked.ok && blocked.error.status === 403);
const pf = new FormData();
pf.append('prompt', 'upload this inventory file');
pf.append('file', new Blob([fs.readFileSync('sample-data/inventory-update.csv')]), 'inventory-update.csv');
const pimp = await (await fetch(BASE + '/api/prompt', { method: 'POST', headers: { cookie: admin }, body: pf })).json();
ok('prompt upload', pimp.ok && pimp.kind === 'import', pimp.message || pimp.error?.message);

// Agents: JSON
await fetch(BASE + '/api/inventory', { method: 'PATCH', headers: H(admin), body: JSON.stringify({ sku, set: 12 }) });
const tokRes = await (await fetch(BASE + '/api/agent/v1/auth/token', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ client_id: 'agt_reader', client_secret: 'sk_reader_demo_2026' }) })).json();
ok('agent token', !!tokRes.access_token);
const AH = (t) => ({ authorization: 'Bearer ' + t, 'content-type': 'application/json' });
ok('agent unauth → 401', (await fetch(BASE + '/api/agent/v1/catalog')).status === 401);
const cat = await (await fetch(BASE + '/api/agent/v1/catalog?limit=3', { headers: AH(tokRes.access_token) })).json();
ok('agent catalog json', cat.ok && cat.data.items.length === 3 && 'price_inr' in cat.data.items[0]);
ok('reader blocked from stock write', (await fetch(BASE + `/api/agent/v1/inventory/${sku}`, { method: 'PATCH', headers: AH(tokRes.access_token), body: JSON.stringify({ delta: 1 }) })).status === 403);
const invAgent = await (await fetch(BASE + `/api/agent/v1/inventory/${sku}`, { method: 'PATCH', headers: AH('agt_inventory.sk_inventory_demo_2026'), body: JSON.stringify({ delta: 2 }) })).json();
ok('inventory agent writes via API key', invAgent.ok && invAgent.data.items[0].stock === 14);
const order = await (await fetch(BASE + '/api/agent/v1/orders', { method: 'POST', headers: AH('agt_inventory.sk_inventory_demo_2026'), body: JSON.stringify({ sku, quantity: 1 }) })).json();
ok('agent records order', order.ok && order.data.remaining_stock === 13);
const an = await (await fetch(BASE + '/api/agent/v1/analytics?metric=revenue&group_by=channel', { headers: AH(tokRes.access_token) })).json();
ok('agent analytics', an.ok && an.data.labels.length > 0);

// Agents: HTML
const home = await fetch(BASE + '/', { headers: { 'user-agent': 'Mozilla/5.0 (compatible; ClaudeBot/1.0)' }, redirect: 'manual' });
const homeHtml = await home.text();
ok('bot on / gets agent HTML', home.status === 200 && homeHtml.includes('agent home') && !homeHtml.includes('<script') && !homeHtml.includes('<style'));
const human = await fetch(BASE + '/', { headers: { 'user-agent': 'Mozilla/5.0 (Macintosh) Safari/605.1.15', accept: 'text/html' }, redirect: 'manual' });
ok('human on / redirected to /login', human.status === 307 && human.headers.get('location').endsWith('/login'));
const jsonRoot = await fetch(BASE + '/', { headers: { accept: 'application/json' } });
ok('Accept: json on / gets API index', (await jsonRoot.json()).version === 'v1');
const hl = await fetch(BASE + '/agent/login', { method: 'POST', body: new URLSearchParams({ client_id: 'agt_inventory', client_secret: 'sk_inventory_demo_2026' }), redirect: 'manual' });
const acookie = (hl.headers.get('set-cookie') || '').split(';')[0];
ok('agent HTML login', hl.status === 303 && acookie.startsWith('agent_session='));
const prodPage = await (await fetch(BASE + '/agent/products/' + list.items[1].id, { headers: { cookie: acookie } })).text();
ok('agent product page has forms', prodPage.includes('action="/agent/inventory/update"') && prodPage.includes('itemtype="https://schema.org/Product"'));
const formPost = await fetch(BASE + '/agent/inventory/update', { method: 'POST', headers: { cookie: acookie }, body: new URLSearchParams({ sku, set: '20' }) });
ok('agent HTML form updates stock', formPost.status === 200 && (await formPost.text()).includes('data-result="success"'));
const rl = await fetch(BASE + '/agent/login', { method: 'POST', body: new URLSearchParams({ client_id: 'agt_reader', client_secret: 'sk_reader_demo_2026' }), redirect: 'manual' });
const rcookie = (rl.headers.get('set-cookie') || '').split(';')[0];
const rPost = await fetch(BASE + '/agent/inventory/update', { method: 'POST', headers: { cookie: rcookie }, body: new URLSearchParams({ sku, set: '1' }) });
ok('reader HTML form blocked (403)', rPost.status === 403);

// MCP
let id = 0;
const mcp = async (method, params, key = 'agt_reader.sk_reader_demo_2026') => (await fetch(BASE + '/api/mcp', { method: 'POST', headers: AH(key), body: JSON.stringify({ jsonrpc: '2.0', id: ++id, method, params }) })).json();
ok('mcp unauth 401', (await fetch(BASE + '/api/mcp', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' })).status === 401);
const init = await mcp('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'e2e', version: '1' } });
ok('mcp initialize', init.result?.serverInfo?.name === 'blackberrys-inventory-mcp');
const tl = await mcp('tools/list');
ok('mcp tools/list', tl.result.tools.length >= 10);
const call = await mcp('tools/call', { name: 'search_products', arguments: { category: 'Shirt', limit: 3 } });
ok('mcp search_products', !call.result.isError && call.result.structuredContent.items.length > 0);
const denied = await mcp('tools/call', { name: 'update_stock', arguments: { sku, delta: 1 } });
ok('mcp reader update_stock blocked', denied.result.isError && denied.result.structuredContent.error === 'forbidden');
const allowed = await mcp('tools/call', { name: 'update_stock', arguments: { sku, delta: 1 } }, 'agt_inventory.sk_inventory_demo_2026');
ok('mcp inventory agent update_stock', !allowed.result.isError && allowed.result.structuredContent.items[0].stock === 21);
const np = await mcp('tools/call', { name: 'run_admin_prompt', arguments: { prompt: 'revenue by channel last 30 days' } });
ok('mcp run_admin_prompt', !np.result.isError && np.result.structuredContent.kind === 'dashboard');

const audit = await (await fetch(BASE + '/api/audit?actor_type=agent', { headers: H(admin) })).json();
ok('audit records blocked agent actions', audit.items.some((a) => !a.allowed));
ok('analyst cannot read audit', (await fetch(BASE + '/api/audit', { headers: H(analyst) })).status === 403);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
