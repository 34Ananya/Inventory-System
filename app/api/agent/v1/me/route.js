export const runtime = "nodejs";
export const dynamic = "force-dynamic";
import { agentRoute } from '@backend/lib/agent-api.js';
export const GET = agentRoute(async (req, a) => ({ client_id: a.client_id, name: a.name, role: a.role, permissions: a.permissions }));
