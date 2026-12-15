// "Computer view": the agent-facing HTML site. Pure semantic HTML: no CSS, no JavaScript, no
// client-side rendering. Every fact is in the markup (tables with <caption>/<th scope>, schema.org
// microdata, data-* attributes) and every action is a plain <form> POST, so an AI agent / browser
// agent / crawler can read and operate it from the raw HTML alone.
import { getAgent } from './auth.js';
import { HttpError, ROLE_LABELS, can } from './rbac.js';

export const esc = (v) =>
  String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const inr = (n) => '₹' + Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });

function nav(agent) {
  const links = [
    ['/agent', 'Home'],
    ['/agent/catalog', 'Catalog'],
    ['/agent/inventory', 'Inventory'],
    ['/agent/inventory?low_stock=1', 'Low stock'],
    ['/agent/sales', 'Sales'],
    ['/agent/analytics', 'Analytics'],
  ];
  return `<nav aria-label="Agent site navigation"><ul>${links.map(([h, t]) => `<li><a href="${h}">${t}</a></li>`).join('')}
<li>${agent ? `<form method="post" action="/agent/logout"><button type="submit">Sign out agent ${esc(agent.client_id)}</button></form>` : '<a href="/agent/login">Agent sign in</a>'}</li></ul></nav>`;
}

export function htmlPage({ title, description = '', body, jsonHref, agent, status = 200 }) {
  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>${esc(title)} · Blackberrys Inventory (agent view)</title>
<meta name="description" content="${esc(description || title)}">
<meta name="robots" content="noindex">
<meta name="agent-view" content="true">
${jsonHref ? `<link rel="alternate" type="application/json" href="${esc(jsonHref)}" title="Same data as JSON">` : ''}
<link rel="alternate" type="application/json" href="/api/agent/v1" title="Agent API index">
<link rel="help" href="/llms.txt" type="text/plain">
</head>
<body>
<header>
<p>Agent view of the Blackberrys admin. Human admins use <a href="/admin">/admin</a>. Machine-readable JSON: <a href="/api/agent/v1">/api/agent/v1</a>. MCP: <code>/api/mcp</code>.</p>
${nav(agent)}
<p data-auth-state="${agent ? 'signed-in' : 'signed-out'}">${agent ? `Signed in as agent <strong data-client-id="${esc(agent.client_id)}">${esc(agent.client_id)}</strong>, role <strong data-role="${esc(agent.role)}">${esc(ROLE_LABELS[agent.role] || agent.role)}</strong>. Permissions: <code>${esc(agent.permissions.join(' '))}</code>` : 'Not signed in.'}</p>
</header>
<main>
<h1>${esc(title)}</h1>
${body}
</main>
<footer><p>Generated ${new Date().toISOString()} · Currency INR${jsonHref ? ` · <a href="${esc(jsonHref)}">View as JSON</a>` : ''}</p></footer>
</body>
</html>`;
  return new Response(html, {
    status,
    headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-served-for': 'agent', ...(jsonHref ? { link: `<${jsonHref}>; rel="alternate"; type="application/json"` } : {}) },
  });
}

export function table(caption, cols, rows, rowAttrs = () => '') {
  if (!rows.length) return `<p>No rows for: ${esc(caption)}.</p>`;
  return `<table>
<caption>${esc(caption)} (${rows.length} rows)</caption>
<thead><tr>${cols.map((c) => `<th scope="col">${esc(c.label)}</th>`).join('')}</tr></thead>
<tbody>
${rows.map((r) => `<tr${rowAttrs(r)}>${cols.map((c) => `<td>${c.html ? c.html(r) : esc(c.get ? c.get(r) : r[c.key])}</td>`).join('')}</tr>`).join('\n')}
</tbody>
</table>`;
}

const loginBody = (msg) => `<p>${esc(msg)}</p>
<form method="post" action="/agent/login">
<fieldset><legend>Agent sign in (client credentials)</legend>
<p><label for="client_id">Client ID</label> <input id="client_id" name="client_id" required autocomplete="username"></p>
<p><label for="client_secret">Client secret</label> <input id="client_secret" name="client_secret" type="password" required autocomplete="current-password"></p>
<p><button type="submit">Sign in as agent</button></p>
</fieldset>
</form>
<p>API agents can skip this form and send <code>Authorization: Bearer &lt;client_id&gt;.&lt;client_secret&gt;</code> on every request.</p>`;

/** Wrap an agent HTML route. fn(req, agent, params) => { title, body, jsonHref, description } */
export function agentHtml(fn, { requireAuth = true } = {}) {
  return async (req, ctx) => {
    const params = ctx?.params ? await ctx.params : {};
    let agent = null;
    try {
      agent = await getAgent(req);
      if (requireAuth && !agent) return htmlPage({ title: 'Agent authentication required', body: loginBody('Sign in with your agent client credentials to view this page.'), status: 401 });
      const out = await fn(req, agent, params);
      if (out instanceof Response) return out;
      return htmlPage({ ...out, agent });
    } catch (e) {
      const status = e instanceof HttpError ? e.status : 500;
      const title = status === 403 ? 'Forbidden for this agent role' : status === 404 ? 'Not found' : 'Request failed';
      return htmlPage({ title, agent, status, body: `<p role="alert" data-status="${status}">${esc(e.message)}</p><p><a href="/agent">Back to agent home</a></p>` });
    }
  };
}

export { can, loginBody };
