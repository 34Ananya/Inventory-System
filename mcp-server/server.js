// MCP server (Streamable HTTP transport, stateless JSON-RPC 2.0) mounted at /api/mcp.
// Auth middleware: every request must carry an agent credential (Bearer JWT or API key).
import { TOOLS } from './tools.js';
import { getAgent } from '../backend/lib/auth.js';
import { can } from '../backend/lib/rbac.js';
import { audit } from '../backend/lib/audit.js';

const SUPPORTED = ['2025-06-18', '2025-03-26', '2024-11-05'];
const SERVER_INFO = { name: 'blackberrys-inventory-mcp', title: 'Blackberrys Inventory MCP', version: '1.0.0' };

const rpcResult = (id, result) => ({ jsonrpc: '2.0', id, result });
const rpcError = (id, code, message, data) => ({ jsonrpc: '2.0', id: id ?? null, error: { code, message, ...(data ? { data } : {}) } });

function toolDescriptor(t) {
  return {
    name: t.name,
    title: t.title,
    description: `${t.description}${t.permission ? ` [requires ${t.permission}]` : ''}`,
    inputSchema: t.inputSchema,
    annotations: { title: t.title, readOnlyHint: !!t.readOnly, destructiveHint: !!t.destructive, openWorldHint: false },
  };
}

async function handleOne(msg, agent) {
  const { id, method, params = {} } = msg || {};
  if (!msg || msg.jsonrpc !== '2.0' || typeof method !== 'string') return rpcError(id, -32600, 'Invalid Request');
  const isNotification = id === undefined || id === null;
  switch (method) {
    case 'initialize':
      return rpcResult(id, {
        protocolVersion: SUPPORTED.includes(params.protocolVersion) ? params.protocolVersion : SUPPORTED[0],
        capabilities: { tools: { listChanged: false }, resources: {}, prompts: {} },
        serverInfo: SERVER_INFO,
        instructions: `Authenticated as ${agent.client_id} (${agent.role}). Tools act on the Blackberrys admin inventory database. Prices are INR. Permissions: ${agent.permissions.join(', ')}.`,
      });
    case 'ping':
      return rpcResult(id, {});
    case 'tools/list':
      return rpcResult(id, { tools: TOOLS.map(toolDescriptor) });
    case 'resources/list':
      return rpcResult(id, { resources: [] });
    case 'resources/templates/list':
      return rpcResult(id, { resourceTemplates: [] });
    case 'prompts/list':
      return rpcResult(id, { prompts: [] });
    case 'tools/call': {
      const tool = TOOLS.find((t) => t.name === params.name);
      if (!tool) return rpcError(id, -32602, `Unknown tool: ${params.name}`);
      if (tool.permission && !can(agent, tool.permission)) {
        await audit(agent, `mcp.${tool.name}`, { allowed: false, channel: 'mcp', details: { missing_permission: tool.permission } });
        const err = { error: 'forbidden', message: `Agent role "${agent.role}" lacks permission "${tool.permission}" required by ${tool.name}` };
        return rpcResult(id, { content: [{ type: 'text', text: JSON.stringify(err) }], structuredContent: err, isError: true });
      }
      try {
        const out = await tool.run(agent, params.arguments || {});
        const structured = Array.isArray(out) ? { items: out } : out;
        return rpcResult(id, { content: [{ type: 'text', text: JSON.stringify(structured, null, 2) }], structuredContent: structured, isError: false });
      } catch (e) {
        const err = { error: e.status === 403 ? 'forbidden' : 'tool_error', status: e.status || 500, message: e.message, ...(e.extra || {}) };
        return rpcResult(id, { content: [{ type: 'text', text: JSON.stringify(err) }], structuredContent: err, isError: true });
      }
    }
    default:
      if (method.startsWith('notifications/')) return null;
      return isNotification ? null : rpcError(id, -32601, `Method not found: ${method}`);
  }
}

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'authorization, content-type, x-api-key, mcp-protocol-version, mcp-session-id',
  'access-control-allow-methods': 'GET, POST, DELETE, OPTIONS',
};

export async function mcpHandler(req) {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  if (req.method === 'GET') {
    // Stateless server: no server-initiated SSE stream. Return discovery info for humans/curl.
    return Response.json({ server: SERVER_INFO, transport: 'streamable-http (stateless, JSON responses)', endpoint: '/api/mcp', auth: 'Authorization: Bearer <agent access_token or client_id.client_secret>', tools: TOOLS.map((t) => ({ name: t.name, permission: t.permission })) }, { status: 200, headers: CORS });
  }
  if (req.method === 'DELETE') return new Response(null, { status: 204, headers: CORS });
  const agent = await getAgent(req);
  if (!agent) {
    return Response.json(rpcError(null, -32001, 'Unauthorized: send Authorization: Bearer <agent token or client_id.client_secret>'), {
      status: 401,
      headers: { ...CORS, 'www-authenticate': 'Bearer realm="mcp", error="invalid_token"' },
    });
  }
  let body;
  try {
    body = await req.json();
  } catch {
    return Response.json(rpcError(null, -32700, 'Parse error'), { status: 400, headers: CORS });
  }
  const batch = Array.isArray(body);
  const msgs = batch ? body : [body];
  const out = (await Promise.all(msgs.map((m) => handleOne(m, agent)))).filter(Boolean);
  if (!out.length) return new Response(null, { status: 202, headers: CORS });
  return Response.json(batch ? out : out[0], { headers: { ...CORS, 'content-type': 'application/json' } });
}
