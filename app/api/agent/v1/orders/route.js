export const runtime = "nodejs";
export const dynamic = "force-dynamic";
import { agentRoute } from '@backend/lib/agent-api.js';
import { recordSale } from '@backend/lib/services.js';
import { readBody } from '@backend/lib/http.js';
export const POST = agentRoute(async (req, a) => recordSale(a, await readBody(req), 'agent-api'));
