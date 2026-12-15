# Auth & RBAC

## Permissions

`products:read · products:write · products:delete · inventory:read · inventory:write · inventory:import · sales:read · sales:write · dashboard:read · data:export · agents:manage · setup:run · audit:read`

| Role | Type | Permissions |
|---|---|---|
| `admin` | human | all |
| `inventory_manager` | human | products read/write, inventory read/write/import, sales read/write, dashboard, export |
| `analyst` | human | products/inventory/sales read, dashboard, export (read-only) |
| `agent_reader` | agent | products/inventory/sales read, dashboard |
| `agent_inventory` | agent | reader + products write, inventory write, sales write |
| `agent_admin` | agent | inventory + products delete, export |

Agents can **never** manage agent keys, run brand setup, import files or read the audit log. Only humans can.

The roles are defined in `backend/lib/rbac.js`. Every service function begins with `authorize(principal, '<permission>')`. A denied call throws a 403 and is written to `audit_log` with `allowed=false`, so blocked attempts can be reviewed under **Admin → Audit Log**.

## Human login

1. `POST /api/auth/login {email, password}` checks the bcrypt hash and sets an **httpOnly, SameSite=Lax, Secure** cookie `session` holding an HS256 JWT (`typ=human`, 8 h).
2. `middleware.js` sends unauthenticated `/admin/*` requests to `/login`. `app/admin/layout.js` verifies the JWT on the server and loads the user. The UI hides controls the role cannot use, but the **server enforces RBAC regardless**.
3. Prompts run as the logged-in user. An analyst's "add 5 units…" prompt is rejected by the service layer.

## Agent login and token flow

```
Admin (human) ──issues──▶ client_id + client_secret   (Admin → AI Agents & Keys; secret shown once, bcrypt-hashed at rest)

Agent ──POST /api/agent/v1/auth/token {grant_type: client_credentials, client_id, client_secret}──▶
      ◀── {access_token: JWT(typ=agent, client_id, role, scope), token_type: Bearer, expires_in: 3600, scope}

Agent ──GET /api/agent/v1/inventory   Authorization: Bearer <access_token>──▶ verify JWT → load agent → active? → role → permission check
```

- An agent can authenticate in three ways: `Authorization: Bearer <JWT>`, `Authorization: Bearer <client_id>.<client_secret>` (API key), or `X-API-Key: <client_id>.<client_secret>`. HTTP Basic is also accepted on the token endpoint.
- **Revocation is immediate.** Even with a valid JWT, the agent row is reloaded on every request, and a revoked (`active=false`) agent gets a 401.
- **Agent HTML site.** `/agent/login` is a plain HTML form. It stores the same agent JWT in an httpOnly `agent_session` cookie, so browser agents can operate the site using forms only. Forms are only rendered when the role allows them, and each submission is authorized again on the server.

## MCP authentication

- `/api/mcp` requires an agent credential on **every** JSON-RPC request (`Authorization: Bearer <JWT or client_id.client_secret>`). Without one it returns HTTP 401 with `WWW-Authenticate: Bearer`.
- `initialize` reports the agent identity and permissions in `instructions`.
- `tools/list` shows every tool along with the permission it requires. `tools/call` checks the tool's permission first, then the service layer checks again. A denied call returns `isError: true` with `{"error":"forbidden", …}` and is audited.
- Sample client config: `mcp-server/mcp.json`. For stdio-only clients, `mcp-server/stdio-bridge.mjs` forwards stdio to HTTP and adds the Bearer key from `MCP_API_KEY`.

## Other safeguards

- Passwords and agent secrets are stored as bcrypt hashes. JWTs are signed with `JWT_SECRET`.
- Prompt deletes need a signed, 5-minute `confirm_token` bound to the same principal.
- Queries are parameterised. Sort and group-by fields come from whitelists. The LLM only chooses intents and never sees or writes SQL.
- Uploads are limited to .xlsx, .xls and .csv, at most 4 MB and 5000 rows, validated row by row with per-row error reporting.
