-- Agentic E-Commerce Admin: PostgreSQL schema (idempotent; runs on boot and via `npm run seed`)
CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  email TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('admin','inventory_manager','analyst')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS agents (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  client_id TEXT UNIQUE NOT NULL,
  secret_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('agent_reader','agent_inventory','agent_admin')),
  active BOOLEAN NOT NULL DEFAULT true,
  created_by TEXT,
  last_used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS products (
  id SERIAL PRIMARY KEY,
  external_id TEXT,
  title TEXT NOT NULL,
  handle TEXT UNIQUE NOT NULL,
  product_type TEXT NOT NULL DEFAULT 'General',
  vendor TEXT NOT NULL DEFAULT 'Blackberrys',
  tags TEXT NOT NULL DEFAULT '',
  image_url TEXT,
  description TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','draft','archived')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS variants (
  id SERIAL PRIMARY KEY,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  sku TEXT UNIQUE NOT NULL,
  size TEXT NOT NULL DEFAULT 'One Size',
  price NUMERIC(12,2) NOT NULL DEFAULT 0,
  stock INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0),
  reorder_level INTEGER NOT NULL DEFAULT 5,
  location TEXT NOT NULL DEFAULT 'Gurugram WH',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_variants_product ON variants(product_id);
CREATE TABLE IF NOT EXISTS sales (
  id SERIAL PRIMARY KEY,
  variant_id INTEGER REFERENCES variants(id) ON DELETE SET NULL,
  sku TEXT NOT NULL,
  product_title TEXT NOT NULL,
  product_type TEXT NOT NULL DEFAULT 'General',
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  unit_price NUMERIC(12,2) NOT NULL,
  total NUMERIC(14,2) NOT NULL,
  channel TEXT NOT NULL DEFAULT 'Website',
  city TEXT NOT NULL DEFAULT 'Delhi',
  sold_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_sales_sold_at ON sales(sold_at);
CREATE TABLE IF NOT EXISTS audit_log (
  id SERIAL PRIMARY KEY,
  actor_type TEXT NOT NULL CHECK (actor_type IN ('human','agent','system')),
  actor TEXT NOT NULL,
  action TEXT NOT NULL,
  channel TEXT NOT NULL DEFAULT 'ui',
  allowed BOOLEAN NOT NULL DEFAULT true,
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS app_meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
