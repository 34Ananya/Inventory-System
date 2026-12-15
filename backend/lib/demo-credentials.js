// Demo credentials for evaluators. Override any of them with env vars in production.
const env = (k, d) => process.env[k] || d;

export const DEMO_USERS = [
  { email: env('DEMO_ADMIN_EMAIL', 'admin@demo.com'), password: env('DEMO_ADMIN_PASSWORD', 'Admin@123'), name: 'Aarav Admin', role: 'admin' },
  { email: env('DEMO_MANAGER_EMAIL', 'manager@demo.com'), password: env('DEMO_MANAGER_PASSWORD', 'Manager@123'), name: 'Meera Inventory', role: 'inventory_manager' },
  { email: env('DEMO_ANALYST_EMAIL', 'analyst@demo.com'), password: env('DEMO_ANALYST_PASSWORD', 'Analyst@123'), name: 'Kabir Analyst', role: 'analyst' },
];

export const DEMO_AGENTS = [
  { name: 'Read-only catalog agent', client_id: 'agt_reader', client_secret: env('DEMO_AGENT_READER_SECRET', 'sk_reader_demo_2026'), role: 'agent_reader' },
  { name: 'Inventory ops agent', client_id: 'agt_inventory', client_secret: env('DEMO_AGENT_INVENTORY_SECRET', 'sk_inventory_demo_2026'), role: 'agent_inventory' },
  { name: 'Full admin agent', client_id: 'agt_admin', client_secret: env('DEMO_AGENT_ADMIN_SECRET', 'sk_admin_demo_2026'), role: 'agent_admin' },
];
