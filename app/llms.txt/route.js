export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function GET(req) {
  const b = new URL(req.url).origin;
  return new Response(`# Blackberrys Inventory Admin (agent-ready)

> Admin-only inventory system for the Blackberrys D2C menswear brand. Humans use /admin. AI agents use the agent HTML site, the JSON API or the MCP server.

## For agents
- [Agent HTML site (no CSS/JS, plain forms)](${b}/agent)
- [Agent JSON API index](${b}/api/agent/v1)
- [Get a token: POST client_id + client_secret](${b}/api/agent/v1/auth/token)
- MCP endpoint (streamable HTTP, Bearer auth): ${b}/api/mcp

## Auth
Agents need credentials issued by an admin. Send Authorization: Bearer <access_token> or Bearer <client_id>.<client_secret>.
Roles: agent_reader (read only), agent_inventory (stock, product and order writes), agent_admin (+ delete, export).
`, { headers: { 'content-type': 'text/plain; charset=utf-8' } });
}
