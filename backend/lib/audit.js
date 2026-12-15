import { q } from '../db/client.js';

export async function audit(principal, action, { allowed = true, channel = 'ui', details = {} } = {}) {
  try {
    await q(`INSERT INTO audit_log (actor_type,actor,action,channel,allowed,details) VALUES ($1,$2,$3,$4,$5,$6)`, [
      principal?.type || 'system',
      principal ? `${principal.name} (${principal.role})` : 'anonymous',
      action,
      channel,
      allowed,
      JSON.stringify(details),
    ]);
  } catch (e) {
    console.error('audit failed', e.message);
  }
}
