#!/usr/bin/env node
// Zero-dependency stdio <-> HTTP bridge so desktop MCP clients that only speak stdio
// (e.g. Claude Desktop) can use the hosted MCP server.
//   MCP_URL=https://<your-app>.vercel.app/api/mcp MCP_API_KEY=agt_inventory.sk_inventory_demo_2026 node mcp-server/stdio-bridge.mjs
import readline from 'node:readline';

const URL_ = process.env.MCP_URL || 'http://localhost:3000/api/mcp';
const KEY = process.env.MCP_API_KEY || '';
if (!KEY) process.stderr.write('[mcp-bridge] MCP_API_KEY is not set; requests will be rejected (401)\n');

const rl = readline.createInterface({ input: process.stdin });
rl.on('line', async (line) => {
  if (!line.trim()) return;
  let msg;
  try {
    msg = JSON.parse(line);
  } catch {
    return process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }) + '\n');
  }
  try {
    const res = await fetch(URL_, {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream', authorization: `Bearer ${KEY}` },
      body: JSON.stringify(msg),
    });
    if (res.status === 202) return;
    const text = await res.text();
    if (text) process.stdout.write(text.replace(/\n/g, ' ') + '\n');
  } catch (e) {
    if (msg.id !== undefined) process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id: msg.id, error: { code: -32603, message: 'Bridge error: ' + e.message } }) + '\n');
  }
});
