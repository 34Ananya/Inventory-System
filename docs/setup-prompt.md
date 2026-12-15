# Setup prompt & workflow

**Goal:** take a **brand URL**, a **backend** and a **database upload**, and produce two things:
1. the **base e-commerce site**, with the catalog created on Shopify, and
2. its **agentic version**: an admin database plus agent HTML, a JSON API and an MCP server serving the same data.

This can be done in three equivalent ways.

---

## A. One-command script (repeatable)

```bash
# 0) Prerequisites: the app is deployed (see README) and you have an admin login.
#    For the Shopify step: a Shopify dev store + custom app with write_products scope.
export SHOPIFY_STORE_DOMAIN=your-dev-store.myshopify.com
export SHOPIFY_ADMIN_TOKEN=shpat_xxx

npm run setup:brand -- https://www.blackberrys.com \
  --max 60 \
  --shopify \
  --app https://YOUR-APP.vercel.app --email admin@demo.com --password Admin@123 --replace
```

What `scripts/setup-brand.mjs` does:

| Step | Action | Output |
|---|---|---|
| 1 | `GET {brand}/products.json?limit=250&page=N` (public Shopify catalog feed) | products, variants, sizes, SKUs, prices, images |
| 2 | Writes the **database upload** files | `sample-data/{brand}-catalog.json`, `sample-data/{brand}-inventory.xlsx` |
| 3 | `--shopify`: creates each product on your store with the Admin GraphQL `productSet` mutation (Size option, variants with SKU and price, images) | **Base e-commerce site** on Shopify |
| 4 | `--app`: logs in as admin and calls `POST /api/setup/brand {url}`, which upserts into Postgres and generates sample stock and sales | **Agentic version** live at `/agent`, `/api/agent/v1`, `/api/mcp` |

Leave out `--shopify` to skip the Shopify store, or `--app` to only generate the upload files. You can then upload the `.xlsx` at **Admin → Excel**.

> The Shopify step uses the documented `productSet` mutation (Admin API 2024-07 and later). Check it against your store's API version (`SHOPIFY_API_VERSION`, default `2025-01`) before relying on it in the demo.

## B. In the app (no terminal)

**Admin → Brand Setup**: enter any Shopify storefront URL and click **Run setup**. It runs steps 1 and 4 on the server. The agent site, JSON API and MCP tools serve the new catalog straight away, because they read from the same database.

## C. Reusable LLM prompt (Claude, ChatGPT or any coding agent with shell + HTTP tools)

Copy this prompt, fill in the four variables, and give it to an agent:

```text
You are setting up an admin-only, agent-ready e-commerce inventory system for a D2C brand.

INPUTS
- BRAND_URL = {{https://www.blackberrys.com}}
- APP_URL   = {{https://your-app.vercel.app}}            # deployed repo: agentic-ecommerce-admin
- ADMIN     = {{admin@demo.com}} / {{Admin@123}}
- SHOPIFY   = {{your-dev-store.myshopify.com}} / {{shpat_... or "skip"}}

DO, IN ORDER, AND REPORT EACH RESULT
1. Catalog: GET {BRAND_URL}/products.json?limit=250&page=1..N until empty (max 60 products).
   If it is not a Shopify store, stop and say so. Normalise each product to
   {title, handle, product_type, vendor, image, variants:[{sku, size(option1), price}]}.
2. Database upload: write <brand>-inventory.xlsx with columns
   sku,title,product_type,size,price,stock,reorder_level,location (stock = sample 10–40, reorder_level = 5).
3. Base e-commerce site (skip if SHOPIFY = skip): for each product call Shopify Admin GraphQL
   productSet(synchronous:true) with productOptions [{name:"Size"}], one variant per size
   (price, inventoryItem.sku) and up to 3 image files. Wait 350 ms between calls. Report created/failed counts.
4. Agentic version: POST {APP_URL}/api/auth/login with ADMIN, keep the session cookie, then
   POST {APP_URL}/api/setup/brand {"url": BRAND_URL, "max": 60, "replace": true}.
   (Alternative: upload the .xlsx to POST {APP_URL}/api/excel/import as multipart "file".)
5. Verify the agentic version:
   a) POST {APP_URL}/api/agent/v1/auth/token {"client_id":"agt_reader","client_secret":"sk_reader_demo_2026"}
   b) GET {APP_URL}/api/agent/v1/catalog?limit=3 with Bearer token → must return the new brand's products as JSON
   c) GET {APP_URL}/agent/catalog with the same token → plain HTML table of the same products
   d) POST {APP_URL}/api/mcp {"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"search_products","arguments":{"limit":3}}}
   e) RBAC check: PATCH {APP_URL}/api/agent/v1/inventory/<sku> {"delta":1} with agt_reader → must be 403
6. Output a summary table: products imported, SKUs, Shopify created, and the four live URLs
   (admin, agent HTML, agent JSON, MCP).
Never print secrets in the summary.
```

Equivalent script for step 4 onwards (no Shopify):

```bash
APP=https://YOUR-APP.vercel.app
curl -s -c jar -X POST $APP/api/auth/login -H 'content-type: application/json' -d '{"email":"admin@demo.com","password":"Admin@123"}'
curl -s -b jar -X POST $APP/api/setup/brand -H 'content-type: application/json' -d '{"url":"https://www.blackberrys.com","max":60,"replace":true}'
curl -s $APP/api/agent/v1/catalog?limit=3 -H 'authorization: Bearer agt_reader.sk_reader_demo_2026'
```
