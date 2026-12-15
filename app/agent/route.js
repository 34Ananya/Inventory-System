export const runtime = "nodejs";
export const dynamic = "force-dynamic";
import { agentHtml, esc } from '@backend/lib/agent-html.js';
import { TOOLS } from '@mcp/tools.js';
export const GET = agentHtml(async (req, agent) => ({
  title: 'Blackberrys inventory: agent home',
  description: 'Entry point for AI agents: how to authenticate, what you can read and which actions you can take.',
  jsonHref: '/api/agent/v1',
  body: `
<section aria-labelledby="h-start"><h2 id="h-start">How to use this site</h2>
<ol>
<li>Authenticate: sign in at <a href="/agent/login">/agent/login</a> (HTML), or POST <code>client_id</code> + <code>client_secret</code> to <code>/api/agent/v1/auth/token</code> and send <code>Authorization: Bearer &lt;access_token&gt;</code>.</li>
<li>Read: <a href="/agent/catalog">catalog</a>, <a href="/agent/inventory">inventory</a>, <a href="/agent/inventory?low_stock=1">low-stock SKUs</a>, <a href="/agent/sales">sales</a>, <a href="/agent/analytics">analytics</a>. Every page links to the same data as JSON.</li>
<li>Act: product pages contain plain HTML forms to set or adjust stock and record orders. Forms only appear if your role allows the action; the server re-checks permissions on every submit.</li>
<li>Tools: connect an MCP client to <code>/api/mcp</code>.</li>
</ol></section>
<section aria-labelledby="h-roles"><h2 id="h-roles">Agent roles</h2>
<dl>
<dt>agent_reader</dt><dd>Read catalog, inventory, sales and analytics.</dd>
<dt>agent_inventory</dt><dd>Reader, plus update stock, create and update products, and record orders.</dd>
<dt>agent_admin</dt><dd>Inventory, plus delete products and export data.</dd>
</dl></section>
<section aria-labelledby="h-mcp"><h2 id="h-mcp">MCP tools</h2>
<ul>${TOOLS.map((t) => `<li><code>${t.name}</code>: ${esc(t.description)} ${t.permission ? `(requires <code>${t.permission}</code>)` : ''}</li>`).join('')}</ul></section>`,
}), { requireAuth: false });
