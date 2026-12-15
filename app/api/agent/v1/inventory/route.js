export const runtime = "nodejs";
export const dynamic = "force-dynamic";
import { agentRoute, spParams } from '@backend/lib/agent-api.js';
import { listInventory } from '@backend/lib/services.js';
export const GET = agentRoute((req, a) => listInventory(a, spParams(req), 'agent-api'));
