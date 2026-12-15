#!/usr/bin/env node
// Sample MCP client: initialize -> tools/list -> a few tools/call (incl. an RBAC-blocked one).
//   node mcp-server/test-client.mjs https://YOUR-APP.vercel.app agt_reader sk_reader_demo_2026
const [base = 'http://localhost:3000', id = 'agt_reader', secret = 'sk_reader_demo_2026'] = process.argv.slice(2);

const tok = await (await fetch(`${base}/api/agent/v1/auth/token`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ grant_type: 'client_credentials', client_id: id, client_secret: secret }) })).json();
if (!tok.access_token) throw new Error('login failed: ' + JSON.stringify(tok));
console.log('agent token ok, scope =', tok.scope);
let n = 0;
const rpc = async (method, params) => {
  const r = await fetch(`${base}/api/mcp`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${tok.access_token}` }, body: JSON.stringify({ jsonrpc: '2.0', id: ++n, method, params }) });
  return r.json();
};
console.log('initialize ->', (await rpc('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '1' } })).result.serverInfo);
console.log('tools ->', (await rpc('tools/list')).result.tools.map((t) => t.name).join(', '));
const low = await rpc('tools/call', { name: 'list_inventory', arguments: { low_stock: true, limit: 3 } });
console.log('list_inventory(low_stock) ->', JSON.stringify(low.result.structuredContent).slice(0, 300));
const upd = await rpc('tools/call', { name: 'update_stock', arguments: { sku: low.result.structuredContent.items?.[0]?.sku, delta: 5 } });
console.log('update_stock ->', upd.result.isError ? 'BLOCKED: ' + upd.result.structuredContent.message : 'ok ' + JSON.stringify(upd.result.structuredContent.items));
