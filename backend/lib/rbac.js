// Role-Based Access Control shared by humans (UI + prompt) and agents (JSON API, agent HTML, MCP).
export const PERMISSIONS = [
  'products:read', 'products:write', 'products:delete',
  'inventory:read', 'inventory:write', 'inventory:import',
  'sales:read', 'sales:write',
  'dashboard:read', 'data:export',
  'agents:manage', 'setup:run', 'audit:read',
];

export const ROLE_PERMISSIONS = {
  // Humans
  admin: [...PERMISSIONS],
  inventory_manager: ['products:read', 'products:write', 'inventory:read', 'inventory:write', 'inventory:import', 'sales:read', 'sales:write', 'dashboard:read', 'data:export'],
  analyst: ['products:read', 'inventory:read', 'sales:read', 'dashboard:read', 'data:export'],
  // AI agents (least privilege; agents can never manage agents, run setup or read the audit log)
  agent_reader: ['products:read', 'inventory:read', 'sales:read', 'dashboard:read'],
  agent_inventory: ['products:read', 'products:write', 'inventory:read', 'inventory:write', 'sales:read', 'sales:write', 'dashboard:read'],
  agent_admin: ['products:read', 'products:write', 'products:delete', 'inventory:read', 'inventory:write', 'sales:read', 'sales:write', 'dashboard:read', 'data:export'],
};

export const ROLE_LABELS = {
  admin: 'Admin',
  inventory_manager: 'Inventory Manager',
  analyst: 'Analyst (read-only)',
  agent_reader: 'Agent · Reader',
  agent_inventory: 'Agent · Inventory',
  agent_admin: 'Agent · Admin',
};

export class HttpError extends Error {
  constructor(status, message, extra = {}) {
    super(message);
    this.status = status;
    this.extra = extra;
  }
}

export function permissionsFor(role) {
  return ROLE_PERMISSIONS[role] || [];
}

export function can(principal, perm) {
  return !!principal && permissionsFor(principal.role).includes(perm);
}

export function principalFrom(kind, rec) {
  return { type: kind, id: rec.id, name: rec.name || rec.email || rec.client_id, email: rec.email, client_id: rec.client_id, role: rec.role, permissions: permissionsFor(rec.role) };
}
