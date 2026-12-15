export const runtime = "nodejs";
export const dynamic = "force-dynamic";
import { agentRoute } from '@backend/lib/agent-api.js';
import { updateStock } from '@backend/lib/services.js';
import { readBody } from '@backend/lib/http.js';
export const PATCH = agentRoute(async (req, a, p) => updateStock(a, { ...(await readBody(req)), sku: decodeURIComponent(p.sku) }, 'agent-api'));
