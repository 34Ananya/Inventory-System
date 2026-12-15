export const runtime = "nodejs";
export const dynamic = "force-dynamic";
import { agentRoute, spParams } from '@backend/lib/agent-api.js';
import { buildDashboard } from '@backend/lib/services.js';
export const GET = agentRoute(async (req, a) => {
  const s = spParams(req);
  if (!s.metric) return buildDashboard(a, { days: s.days ? Number(s.days) : 30 }, 'agent-api');
  return (await buildDashboard(a, { widgets: [{ metric: s.metric, group_by: s.group_by, days: s.days, category: s.category, limit: s.limit }] }, 'agent-api')).widgets[0];
});
