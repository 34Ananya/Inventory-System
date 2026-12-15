export const runtime = "nodejs";
export const dynamic = "force-dynamic";
import { agentRoute } from '@backend/lib/agent-api.js';
import { getProduct, updateProduct, deleteProduct } from '@backend/lib/services.js';
import { readBody } from '@backend/lib/http.js';
export const GET = agentRoute((req, a, p) => getProduct(a, decodeURIComponent(p.ref), 'agent-api'));
export const PATCH = agentRoute(async (req, a, p) => updateProduct(a, decodeURIComponent(p.ref), await readBody(req), 'agent-api'));
export const DELETE = agentRoute((req, a, p) => deleteProduct(a, decodeURIComponent(p.ref), 'agent-api'));
