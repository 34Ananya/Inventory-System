export const runtime = "nodejs";
export const dynamic = "force-dynamic";
import { agentRoute, spParams } from '@backend/lib/agent-api.js';
import { listSales } from '@backend/lib/services.js';
export const GET = agentRoute((req, a) => listSales(a, spParams(req), 'agent-api'));
