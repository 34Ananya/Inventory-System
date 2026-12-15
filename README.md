# Agentic E-Commerce Admin & Inventory Management System

An admin-only inventory system for **Blackberrys**, an Indian D2C menswear brand, built on its **real Shopify catalog**. It is prompt-ready, agent-ready and comes with its own MCP server. There is no public storefront.

The same product has **two faces**:

| Who | Where | What they get |
|---|---|---|
| **Human admins** | `/admin` | A styled admin UI: dashboards, product and inventory screens, Excel upload/download, a prompt console, agent key management and an audit log |
| **AI agents / computers** | `/agent`, `/api/agent/v1`, `/api/mcp` | **Plain semantic HTML** with no CSS and no JavaScript, where every action is a normal `<form>`. Also a **JSON API** and an **MCP server**. Agents have their own login and RBAC |

Opening `/` detects who is asking. Browsers go to the human login. AI user agents (ClaudeBot, GPTBot, PerplexityBot, curl, python-requests, headless browsers …) get the agent HTML. `Accept: application/json` gets the JSON index. You can override this with `?view=agent` or `?view=human`.

## Live links (fill in after deploying)

| | URL |
|---|---|
| Admin app | `https://YOUR-APP.vercel.app/admin` |
| Agent HTML site | `https://YOUR-APP.vercel.app/agent` |
| Agentic JSON base URL | `https://YOUR-APP.vercel.app/api/agent/v1` |
| MCP server | `https://YOUR-APP.vercel.app/api/mcp` |
| Health | `https://YOUR-APP.vercel.app/api/health` |

## Test credentials

| Type | Login | Secret | Can do |
|---|---|---|---|
| Human · Admin | `admin@demo.com` | `Admin@123` | Everything: delete, agent keys, brand setup, audit |
| Human · Inventory Manager | `manager@demo.com` | `Manager@123` | Products and stock CRUD, Excel import/export, record sales |
| Human · Analyst | `analyst@demo.com` | `Analyst@123` | Read-only, dashboards, export |
| Agent · Reader | `agt_reader` | `sk_reader_demo_2026` | Read catalog, inventory, sales, analytics |
| Agent · Inventory | `agt_inventory` | `sk_inventory_demo_2026` | Reader permissions plus stock and product writes and orders |
| Agent · Admin | `agt_admin` | `sk_admin_demo_2026` | Inventory permissions plus delete and export |

An agent's API key is `client_id.client_secret`, for example `agt_reader.sk_reader_demo_2026`.

## Tech stack

- **Next.js 15 (App Router) + React 19**: one deployable that holds the admin UI, the APIs, the agent HTML site and the MCP endpoint. It runs on Vercel with no extra configuration.
- **PostgreSQL**: Neon, Supabase or Vercel Postgres in production, connected through `pg`. When `DATABASE_URL` is not set, **PGlite** (Postgres compiled to WASM) runs locally with zero setup.
- **Auth**: `jose` HS256 JWTs and `bcryptjs`. Humans use an httpOnly session cookie. Agents use OAuth2-style client credentials that return a short-lived Bearer token, or a direct API key.
- **Excel**: SheetJS (`xlsx`) for .xlsx, .xls and .csv, both import and export.
- **Prompt layer**: Gemini, OpenAI, Anthropic or Groq, called with plain `fetch` (no SDKs). It turns a prompt into a validated JSON action plan, which then runs through the shared service layer under the caller's RBAC. A deterministic **rule parser** handles prompts when no LLM key is set or when the LLM call fails.
- **MCP**: Streamable HTTP transport (stateless JSON-RPC 2.0) at `/api/mcp`, with Bearer auth and 12 tools. A stdio bridge is included for desktop clients.

## Repository layout

```
app/                 Next.js routes (thin): pages for /admin and /login, route handlers for /api/*, /agent/*, /api/mcp
frontend/components/ Admin UI components: charts, tables, sidebar, user/RBAC context, API client
backend/
  db/                schema.sql (+ inline schema.js), client.js (Postgres | PGlite), seed.js, brand-snapshot.json
  lib/               auth.js (human + agent auth), rbac.js, services.js (ALL business logic + RBAC + audit),
                     prompt-engine.js, llm.js, excel.js, upload.js, brand.js (Shopify ingest), agent-html.js, agent-api.js
mcp-server/          server.js (JSON-RPC + auth middleware), tools.js (tool definitions), stdio-bridge.mjs,
                     mcp.json (sample client config), test-client.mjs
sample-data/         inventory-update.xlsx/.csv, new-products.xlsx/.csv, sales-import.xlsx/.csv, brand snapshot
scripts/             setup-brand.mjs (setup workflow), seed.mjs, e2e-test.mjs (51 checks), make-sample-data.mjs
docs/                architecture.md, auth-rbac.md, setup-prompt.md, demo-script.md
middleware.js        Human vs agent routing on "/"
```

## Deploy to Vercel (about 5 minutes)

1. Push this folder to a **public** GitHub repo.
2. Create a free Postgres database at **neon.tech** (or add the Neon integration from the Vercel Marketplace, which sets `DATABASE_URL` for you). Copy the connection string.
3. Go to vercel.com → **Add New Project** → import the repo. The framework preset is detected as Next.js automatically.
4. Under **Environment Variables**, set at least:
   - `DATABASE_URL`: your Neon connection string
   - `JWT_SECRET`: a long random string (`openssl rand -hex 32`)
   - `GEMINI_API_KEY` (free at aistudio.google.com), **or** `OPENAI_API_KEY`, `ANTHROPIC_API_KEY` or `GROQ_API_KEY`. This is optional; prompts still work through the rule parser without one.
   - `BRAND_URL=https://www.blackberrys.com` (the default)
5. Click **Deploy**, then open `https://YOUR-APP.vercel.app/api/health`. The first request creates the schema and seeds the demo users, the demo agents, the **live Blackberrys catalog**, sample stock and 90 days of sample sales. If the live pull fails, it falls back to the bundled snapshot.
6. Put your URLs into the "Live links" table above and into `mcp-server/mcp.json`.

> Without `DATABASE_URL`, Vercel runs PGlite in memory. It works for a quick look, but each serverless instance has its own copy and resets on cold start. **Use Neon for the submission.**

## Run locally

```bash
npm install
cp .env.example .env.local     # optional; it works with no env at all
npm run dev                    # http://localhost:3000  (PGlite file DB in ./.data)
npm run test:e2e               # in a 2nd terminal: 51 end-to-end checks (BASE=http://localhost:3000)
```

The backend, frontend and MCP server all run in that single process. For desktop MCP clients that only speak stdio:

```bash
MCP_URL=http://localhost:3000/api/mcp MCP_API_KEY=agt_inventory.sk_inventory_demo_2026 npm run mcp
node mcp-server/test-client.mjs http://localhost:3000 agt_reader sk_reader_demo_2026
```

To reset the local database, delete `./.data` (or run `npm run seed -- --reset` against `DATABASE_URL`).

## Example prompts (Ask page, `/admin/prompt`)

**CRUD**
- `Show formal shirts under ₹3300`
- `Product Navy Three Piece Textured Suit - Liston`
- `Add a new product "Olive Linen Shirt - Coast" price ₹2999 category Formal Shirts sizes 38,40,42 stock 12`
- `Add 15 units to Black Solid Trouser - Quaf size 32`
- `Set stock of 8909520548714 to 15`
- `Set the price of Navy Three Piece Textured Suit - Liston to 16999`
- `Archive Grey Solid Trouser - Glide`
- `Delete product Khaki Solid Khakis - Sinai` (shows a **confirmation step** before deleting)

**Uploads and downloads**
- Attach `sample-data/inventory-update.xlsx` with 📎 and type `Upload this inventory file`
- `Download low stock inventory as Excel`
- `Export sales for last 30 days as CSV`

**Dashboards**
- `Build a sales dashboard for the last 60 days`
- `Revenue by category as a pie chart for last 90 days`
- `Top 5 products by units sold this month`
- `Stock value by location`
- `Daily orders trend last 2 weeks`

**RBAC check**: sign in as the analyst and try `Add 5 units to Black Solid Trouser - Quaf size 32`. It is blocked with a 403, and the attempt appears in the audit log.

## Agent requests (curl)

```bash
APP=https://YOUR-APP.vercel.app

# 1) Agent login (OAuth2 client-credentials style)
TOKEN=$(curl -s -X POST $APP/api/agent/v1/auth/token -H 'content-type: application/json' \
  -d '{"client_id":"agt_inventory","client_secret":"sk_inventory_demo_2026"}' | jq -r .access_token)

# 2) Read
curl -s "$APP/api/agent/v1/catalog?category=Shirt&max_price=3500&limit=5" -H "authorization: Bearer $TOKEN"
curl -s "$APP/api/agent/v1/inventory?low_stock=true" -H "authorization: Bearer $TOKEN"
curl -s "$APP/api/agent/v1/products/8909520548714" -H "authorization: Bearer $TOKEN"
curl -s "$APP/api/agent/v1/analytics?metric=revenue&group_by=category&days=30" -H "authorization: Bearer $TOKEN"

# 3) Write (allowed for agt_inventory, 403 for agt_reader)
curl -s -X PATCH "$APP/api/agent/v1/inventory/8909520548714" -H "authorization: Bearer $TOKEN" \
  -H 'content-type: application/json' -d '{"delta": 10}'
curl -s -X POST "$APP/api/agent/v1/orders" -H "authorization: Bearer $TOKEN" \
  -H 'content-type: application/json' -d '{"sku":"8909520548714","quantity":1,"channel":"Agent"}'

# 4) RBAC block demo
curl -s -X PATCH "$APP/api/agent/v1/inventory/8909520548714" -H "authorization: Bearer agt_reader.sk_reader_demo_2026" \
  -H 'content-type: application/json' -d '{"delta": 10}'      # -> 403 forbidden

# 5) MCP
curl -s -X POST $APP/api/mcp -H "authorization: Bearer $TOKEN" -H 'content-type: application/json' \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'
curl -s -X POST $APP/api/mcp -H "authorization: Bearer $TOKEN" -H 'content-type: application/json' \
  -d '{"jsonrpc":"2.0","id":2,"method":"tools/call","params":{"name":"list_inventory","arguments":{"low_stock":true,"limit":5}}}'

# 6) The "computer view": same URL, different audience
curl -s -A "ClaudeBot/1.0" $APP/            # -> plain HTML agent home (no CSS/JS)
curl -s -H 'accept: application/json' $APP/ # -> JSON API index
```

**MCP clients**: see `mcp-server/mcp.json`. Clients that support remote HTTP servers can use the URL and an `Authorization` header directly. Stdio-only clients can use `stdio-bridge.mjs`.

## Setup prompt / workflow

`docs/setup-prompt.md` contains the reusable prompt and the script. One command takes a brand URL and does everything:

```bash
npm run setup:brand -- https://www.blackberrys.com --app https://YOUR-APP.vercel.app --shopify
```

It pulls the catalog, writes the database upload files, optionally creates the products on a Shopify store, and loads the deployed app so the agentic version (agent HTML, JSON and MCP) goes live. The same import is available in the UI at **Admin → Brand Setup**.

## Data notes

- **Products** are the real Blackberrys catalog from `https://www.blackberrys.com/products.json`: titles, categories, sizes, SKUs/barcodes, INR prices and Shopify CDN images.
- **Stock levels and sales history** are *sample data* generated deterministically, because the brief asks for sample sales and inventory data. Real stock and sales are not public.

## Docs

- [docs/architecture.md](docs/architecture.md): system diagram and request flows
- [docs/auth-rbac.md](docs/auth-rbac.md): human roles, agent token flow, MCP authentication
- [docs/setup-prompt.md](docs/setup-prompt.md): reusable setup prompt and workflow
- [docs/demo-script.md](docs/demo-script.md): a 5-minute demo video script

## Screenshots

| Human view | Agent (computer) view |
|---|---|
| ![Admin overview](docs/screenshots/human-admin-overview.png) | ![Agent HTML](docs/screenshots/agent-html-product.png) |
| ![Prompt dashboard](docs/screenshots/human-prompt-dashboard.png) | Plain HTML: no CSS, no JS, schema.org microdata, `data-*` values and plain forms |
