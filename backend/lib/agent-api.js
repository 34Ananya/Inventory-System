// Agent-facing JSON envelope: stable, typed, self-describing responses for AI agents.
import { handler, json } from './http.js';
import { requireAgent } from './auth.js';

export function agentRoute(fn) {
  return handler(async (req, params) => {
    const agent = await requireAgent(req);
    const data = await fn(req, agent, params);
    return json(
      { ok: true, data, meta: { agent: { client_id: agent.client_id, role: agent.role }, generated_at: new Date().toISOString(), currency: 'INR', docs: '/api/agent/v1' } },
      200,
      { 'cache-control': 'no-store', 'x-served-for': 'agent' }
    );
  });
}

export const spParams = (req) => Object.fromEntries(req.nextUrl.searchParams);
