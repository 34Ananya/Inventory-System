# 5-minute demo video script

Record with Cap, OBS or Screenity at 1080p. Keep two tabs ready: the **admin app** and a **terminal**.

| Time | Show | Say |
|---|---|---|
| 0:00–0:25 | `/login` with both doors | "An admin-only inventory system for Blackberrys, using their real Shopify catalog. People get this UI. AI agents get a separate plain-HTML site, a JSON API and an MCP server, each with its own login and RBAC." |
| 0:25–0:55 | Sign in as **Admin** → Overview | KPIs, revenue trend, category split, top products, stock health. "Products are pulled live from blackberrys.com/products.json. Stock and sales are sample data." |
| 0:55–1:35 | **Excel** page | Upload `sample-data/inventory-update.xlsx`, then show the import report. Download "Low-stock inventory" as Excel and open it. |
| 1:35–2:35 | **Ask** page | `Show formal shirts under ₹3300` → `Add 15 units to Black Solid Trouser - Quaf size 32` → `Set the price of Navy Three Piece Textured Suit - Liston to 16999` → `Delete product Khaki Solid Khakis - Sinai` (point out the confirmation step) → attach a file + `Upload this inventory file` → `Download low stock inventory as Excel`. Open "Interpreted action" once to show the JSON plan. |
| 2:35–3:05 | **Ask** dashboards | `Build a sales dashboard for the last 60 days`, `Revenue by category as a pie chart`, `Top 5 products by units sold this month`. Switch one chart from pie to bar. |
| 3:05–3:30 | RBAC (humans) | Sign in as **Analyst**: no write buttons, and the prompt `Add 5 units…` returns 403. Back as Admin, open the **Audit Log** and show the blocked entry. |
| 3:30–4:10 | Agents (terminal) | `curl -A ClaudeBot $APP/` → plain HTML. Get a token, `GET /api/agent/v1/inventory?low_stock=true` → JSON. `PATCH` with `agt_reader` → 403, then with `agt_inventory` → 200. Open `/agent/products/1` in the browser and use *view-source* to show there is no CSS or JS, just tables and forms. |
| 4:10–4:45 | MCP | `node mcp-server/test-client.mjs $APP agt_reader sk_reader_demo_2026` (initialize → tools/list → list_inventory → update_stock **blocked**). Optionally show Claude Desktop or Cursor calling `search_products` through `mcp.json`. |
| 4:45–5:00 | Setup workflow | Admin → Brand Setup (or `npm run setup:brand -- <url> --app $APP`). "Any Shopify brand URL becomes an admin system plus its agentic version in one step." End on the README links. |
