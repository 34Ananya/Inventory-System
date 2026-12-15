// MCP tool definitions. Each tool declares the RBAC permission it needs; the handler runs the
// shared service layer with the authenticated agent as principal (so RBAC is enforced twice).
import * as svc from '../backend/lib/services.js';
import { runPrompt } from '../backend/lib/prompt-engine.js';

const str = (description) => ({ type: 'string', description });
const int = (description) => ({ type: 'integer', description });
const bool = (description) => ({ type: 'boolean', description });

export const TOOLS = [
  {
    name: 'whoami', title: 'Who am I', permission: null, readOnly: true,
    description: 'Return the authenticated agent identity, role and granted permissions.',
    inputSchema: { type: 'object', properties: {} },
    run: async (agent) => ({ client_id: agent.client_id, name: agent.name, role: agent.role, permissions: agent.permissions }),
  },
  {
    name: 'search_products', title: 'Search products', permission: 'products:read', readOnly: true,
    description: 'Search the Blackberrys catalog. Returns products with min price (INR), total stock and low-stock counts.',
    inputSchema: { type: 'object', properties: { query: str('Free text: title, SKU, tag'), category: str('Category substring e.g. "Shirt", "Trouser", "Suit"'), min_price: { type: 'number' }, max_price: { type: 'number' }, low_stock: bool('Only products with at least one low-stock SKU'), sort: { type: 'string', enum: ['title', 'price_asc', 'price_desc', 'stock_asc', 'stock_desc', 'newest'] }, limit: int('Max results (default 20)') } },
    run: (a, x) => svc.listProducts(a, { q: x.query, category: x.category, min_price: x.min_price, max_price: x.max_price, low_stock: x.low_stock, sort: x.sort, limit: x.limit ?? 20 }, 'mcp'),
  },
  {
    name: 'get_product', title: 'Get product', permission: 'products:read', readOnly: true,
    description: 'Full product record with every variant (SKU, size, price, stock, reorder level) and 30-day sales.',
    inputSchema: { type: 'object', properties: { ref: str('Product id, SKU, handle or title') }, required: ['ref'] },
    run: (a, x) => svc.getProduct(a, x.ref, 'mcp'),
  },
  {
    name: 'list_inventory', title: 'List inventory', permission: 'inventory:read', readOnly: true,
    description: 'Variant-level stock levels. Use low_stock=true for SKUs at/below reorder level.',
    inputSchema: { type: 'object', properties: { low_stock: { type: 'boolean' }, out_of_stock: { type: 'boolean' }, category: { type: 'string' }, query: { type: 'string' }, limit: int('default 50') } },
    run: (a, x) => svc.listInventory(a, { low_stock: x.low_stock, out_of_stock: x.out_of_stock, category: x.category, q: x.query, limit: x.limit ?? 50 }, 'mcp'),
  },
  {
    name: 'update_stock', title: 'Update stock', permission: 'inventory:write', readOnly: false,
    description: 'Set (absolute) or adjust (delta) stock for a SKU, or for a product+size. Stock can never go negative.',
    inputSchema: { type: 'object', properties: { sku: str('Variant SKU (preferred)'), product: str('Product id/title if no SKU'), size: str('Size when using product'), set: int('Absolute stock value'), delta: int('Units to add (+) or remove (-)'), reorder_level: int('New reorder level'), all_sizes: bool('Apply to every size of the product') } },
    run: (a, x) => svc.updateStock(a, { sku: x.sku, ref: x.product, size: x.size, set: x.set, delta: x.delta, reorder_level: x.reorder_level, all_sizes: x.all_sizes }, 'mcp'),
  },
  {
    name: 'create_product', title: 'Create product', permission: 'products:write', readOnly: false,
    description: 'Create a product with one SKU per size.',
    inputSchema: { type: 'object', properties: { title: { type: 'string' }, product_type: { type: 'string' }, price: { type: 'number' }, sizes: { type: 'array', items: { type: 'string' } }, stock: int('Initial stock per size'), sku: str('SKU prefix (optional)'), description: { type: 'string' } }, required: ['title', 'price'] },
    run: (a, x) => svc.createProduct(a, x, 'mcp'),
  },
  {
    name: 'update_product', title: 'Update product', permission: 'products:write', readOnly: false,
    description: 'Update product fields. price applies to all variants. status: active|draft|archived.',
    inputSchema: { type: 'object', properties: { ref: { type: 'string' }, changes: { type: 'object', properties: { title: { type: 'string' }, product_type: { type: 'string' }, status: { type: 'string', enum: ['active', 'draft', 'archived'] }, price: { type: 'number' }, description: { type: 'string' }, tags: { type: 'string' } } } }, required: ['ref', 'changes'] },
    run: (a, x) => svc.updateProduct(a, x.ref, x.changes || {}, 'mcp'),
  },
  {
    name: 'delete_product', title: 'Delete product', permission: 'products:delete', readOnly: false, destructive: true,
    description: 'Permanently delete a product and its variants. Requires products:delete (agent_admin only).',
    inputSchema: { type: 'object', properties: { ref: { type: 'string' } }, required: ['ref'] },
    run: (a, x) => svc.deleteProduct(a, x.ref, 'mcp'),
  },
  {
    name: 'list_sales', title: 'List sales', permission: 'sales:read', readOnly: true,
    description: 'Recent sales lines plus totals for the period.',
    inputSchema: { type: 'object', properties: { days: int('Look-back window, default 30'), sku: { type: 'string' }, category: { type: 'string' }, channel: { type: 'string' }, city: { type: 'string' }, limit: int('default 50') } },
    run: (a, x) => svc.listSales(a, { ...x, limit: x.limit ?? 50 }, 'mcp'),
  },
  {
    name: 'record_sale', title: 'Record sale', permission: 'sales:write', readOnly: false,
    description: 'Record an order line and decrement stock atomically.',
    inputSchema: { type: 'object', properties: { sku: { type: 'string' }, quantity: { type: 'integer' }, channel: { type: 'string' }, city: { type: 'string' } }, required: ['sku', 'quantity'] },
    run: (a, x) => svc.recordSale(a, x, 'mcp'),
  },
  {
    name: 'sales_dashboard', title: 'Sales / inventory analytics', permission: 'dashboard:read', readOnly: true,
    description: 'Aggregate a metric by a dimension. Sales metrics: revenue|units|orders|aov by day|week|month|category|product|channel|city|sku. Inventory metrics: stock|stock_value|low_stock|skus by category|product|size|location|status.',
    inputSchema: { type: 'object', properties: { metric: { type: 'string' }, group_by: { type: 'string' }, days: { type: 'integer' }, category: { type: 'string' }, limit: { type: 'integer' } } },
    run: async (a, x) => (await svc.buildDashboard(a, { widgets: [{ metric: x.metric || 'revenue', group_by: x.group_by || 'day', days: x.days, category: x.category, limit: x.limit }] }, 'mcp')).widgets[0],
  },
  {
    name: 'run_admin_prompt', title: 'Natural-language admin prompt', permission: 'products:read', readOnly: false,
    description: 'Run a natural-language admin instruction (same engine as the human prompt console) under this agent\'s permissions. Deletes return a confirm_token; call again with it to confirm.',
    inputSchema: { type: 'object', properties: { prompt: { type: 'string' }, confirm_token: { type: 'string' } } },
    run: async (a, x) => {
      const r = await runPrompt(a, { prompt: x.prompt, confirmToken: x.confirm_token });
      if (r.kind === 'download') r.data.url = '(exports are human-only downloads; use list_inventory / list_sales for JSON)';
      return r;
    },
  },
];
