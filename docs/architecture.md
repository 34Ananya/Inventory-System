# Architecture

```mermaid
flowchart LR
  subgraph Clients
    H[Human admin<br/>browser]
    A[AI agent / crawler<br/>reads raw HTML]
    J[API agent<br/>JSON over HTTP]
    M[MCP client<br/>Claude, Cursor, etc.]
  end

  subgraph Vercel["Next.js app on Vercel (one deployment)"]
    MW{{middleware.js<br/>human vs agent routing<br/>User-Agent / Accept / ?view=}}
    UI[/admin UI<br/>React pages: dashboards,<br/>products, Excel, prompt console/]
    HAPI[/Human API<br/>/api/products, /api/inventory,<br/>/api/excel/*, /api/prompt, /api/agents/]
    AH[/Agent HTML site<br/>/agent/*: no CSS, no JS,<br/>tables + microdata + forms/]
    AJ[/Agent JSON API<br/>/api/agent/v1/*/]
    MCP[/MCP server<br/>/api/mcp: JSON-RPC 2.0<br/>12 tools/]
    AUTH[[auth.js<br/>human JWT cookie<br/>agent client-credentials JWT / API key]]
    PE[[prompt-engine.js<br/>prompt -> JSON plan]]
    LLM[(LLM provider<br/>Gemini / OpenAI /<br/>Anthropic / Groq)]
    RULES[[rule parser<br/>fallback]]
    SVC[[services.js<br/>business logic + RBAC check + audit log]]
    XL[[excel.js<br/>xlsx / csv]]
    BR[[brand.js<br/>Shopify catalog ingest]]
  end

  DB[(PostgreSQL<br/>Neon / Supabase<br/>or PGlite locally)]
  SHOP[(Brand storefront<br/>blackberrys.com/products.json)]
  SDEV[(Optional: your Shopify store<br/>Admin GraphQL productSet)]

  H --> MW --> UI --> HAPI
  A --> MW --> AH
  J --> AJ
  M --> MCP
  HAPI --> AUTH
  AH --> AUTH
  AJ --> AUTH
  MCP --> AUTH
  HAPI --> PE
  MCP -- run_admin_prompt --> PE
  PE --> LLM
  PE --> RULES
  PE --> SVC
  HAPI --> SVC
  AH --> SVC
  AJ --> SVC
  MCP --> SVC
  HAPI --> XL --> SVC
  SVC --> DB
  BR --> SHOP
  BR --> DB
  BR -. setup-brand.mjs --shopify .-> SDEV
```

## Key design decisions

1. **One service layer, many faces.** The admin UI, the prompt console, the agent HTML site, the agent JSON API and the MCP tools all call the same functions in `backend/lib/services.js`. RBAC (`authorize(principal, permission)`) and audit logging live there, so no interface can bypass them, and a prompt or an MCP tool can never do more than its caller's role allows.
2. **Prompt to plan to service.** The LLM never writes SQL. It only produces a JSON plan from a fixed list of intents. The plan is validated and run through `services.js`. Destructive plans (delete) return a short-lived signed `confirm_token` and run only after an explicit confirmation.
3. **Human vs computer views.** Humans get a rich React UI. Agents get pages that work with *no CSS and no JS*: semantic tables with `<caption>` and `<th scope>`, schema.org `Product`/`Offer` microdata, `data-*` attributes holding raw values, plain `<form method="post">` actions, `<link rel="alternate" type="application/json">` on every page, and `/llms.txt`. `middleware.js` routes `/` by User-Agent and Accept header.
4. **Serverless-friendly MCP.** The MCP server is stateless Streamable HTTP: one POST per JSON-RPC message or batch, with JSON responses. It needs no sessions or long-lived SSE, so it runs as a normal Vercel function.
5. **Zero-config database.** With `DATABASE_URL` set, it uses Postgres (Neon). Without it, it uses PGlite, the same SQL dialect and the same code path. The schema is applied idempotently on boot. Seeding is guarded by `app_meta.seeded`.

## Data model

```mermaid
erDiagram
  products ||--o{ variants : has
  variants ||--o{ sales : sold_as
  products { int id PK  text title  text handle UK  text product_type  text vendor  text image_url  text status }
  variants { int id PK  int product_id FK  text sku UK  text size  numeric price  int stock  int reorder_level  text location }
  sales { int id PK  int variant_id FK  text sku  int quantity  numeric unit_price  numeric total  text channel  text city  timestamptz sold_at }
  users { int id PK  text email UK  text password_hash  text role }
  agents { int id PK  text client_id UK  text secret_hash  text role  bool active }
  audit_log { int id PK  text actor_type  text actor  text action  text channel  bool allowed  jsonb details }
```
