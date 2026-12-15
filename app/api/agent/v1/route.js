export const runtime = "nodejs";
export const dynamic = "force-dynamic";
import { TOOLS } from '@mcp/tools.js';
export async function GET(req) {
  const base = new URL(req.url).origin;
  return Response.json({
    name: 'Blackberrys Inventory – Agent API',
    version: 'v1',
    description: 'JSON API for AI agents. Every call except this index and /auth/token requires an agent credential.',
    auth: {
      token_endpoint: base + '/api/agent/v1/auth/token',
      grant: 'client_credentials (JSON or form: client_id, client_secret)',
      use: 'Authorization: Bearer <access_token>  (or Bearer <client_id>.<client_secret>, or X-API-Key)',
      roles: { agent_reader: 'read catalog, inventory, sales, analytics', agent_inventory: '+ update stock, create/update products, record sales', agent_admin: '+ delete products, export' },
    },
    endpoints: [
      { method: 'GET', path: '/api/agent/v1/me', permission: null },
      { method: 'GET', path: '/api/agent/v1/catalog?q=&category=&min_price=&max_price=&low_stock=&limit=&offset=', permission: 'products:read' },
      { method: 'GET', path: '/api/agent/v1/products/{id|sku|handle}', permission: 'products:read' },
      { method: 'POST', path: '/api/agent/v1/products', permission: 'products:write' },
      { method: 'PATCH', path: '/api/agent/v1/products/{ref}', permission: 'products:write' },
      { method: 'DELETE', path: '/api/agent/v1/products/{ref}', permission: 'products:delete' },
      { method: 'GET', path: '/api/agent/v1/inventory?low_stock=true&category=&q=', permission: 'inventory:read' },
      { method: 'PATCH', path: '/api/agent/v1/inventory/{sku}  body {set|delta|reorder_level}', permission: 'inventory:write' },
      { method: 'GET', path: '/api/agent/v1/sales?days=30', permission: 'sales:read' },
      { method: 'POST', path: '/api/agent/v1/orders  body {sku, quantity, channel?, city?}', permission: 'sales:write' },
      { method: 'GET', path: '/api/agent/v1/analytics?metric=revenue&group_by=category&days=30', permission: 'dashboard:read' },
    ],
    mcp: { endpoint: base + '/api/mcp', transport: 'streamable-http', tools: TOOLS.map((t) => t.name) },
    html_for_agents: base + '/agent',
  }, { headers: { 'x-served-for': 'agent' } });
}
