'use client';
import { useEffect, useState } from 'react';
import { api } from '@frontend/components/api';

const ROLES = { agent_reader: 'Reader: read catalog, inventory, sales', agent_inventory: 'Inventory: + stock, product and order writes', agent_admin: 'Admin: + delete products, export' };

export default function Agents() {
  const [items, setItems] = useState([]);
  const [form, setForm] = useState({ name: '', role: 'agent_reader' });
  const [created, setCreated] = useState(null);
  const [err, setErr] = useState('');
  const [origin, setOrigin] = useState('');
  const load = () => api('/api/agents').then((r) => setItems(r.items)).catch((e) => setErr(e.message));
  useEffect(() => { load(); setOrigin(window.location.origin); }, []);
  async function create(e) {
    e.preventDefault();
    try { const r = await api('/api/agents', { method: 'POST', body: form }); setCreated(r.data); setForm({ name: '', role: 'agent_reader' }); load(); } catch (x) { setErr(x.message); }
  }
  async function toggle(a) { await api(`/api/agents/${a.id}`, { method: 'PATCH', body: { active: !a.active } }); load(); }
  const key = created?.api_key || 'agt_inventory.sk_inventory_demo_2026';
  return (
    <>
      <div className="head"><div><h1>AI agents & keys</h1><p className="muted">Agents sign in with their own client credentials. Each gets a role, and every action is checked against it and written to the audit log.</p></div></div>
      {err && <div className="alert err">{err}</div>}
      <div className="grid g2">
        <div className="card">
          <h2>Issue a new agent key</h2>
          <form onSubmit={create} className="grid" style={{ gap: 10 }}>
            <label className="f">Agent name<input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Restock bot" /></label>
            <label className="f">Role<select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>{Object.entries(ROLES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
            <button className="btn">Create key</button>
          </form>
          {created && <div className="alert ok" style={{ marginTop: 12 }}>Copy this secret now. It won't be shown again.<br /><code style={{ wordBreak: 'break-all' }}>{created.api_key}</code></div>}
        </div>
        <div className="card small">
          <h2>Connect an agent</h2>
          <p><b>1. Token (OAuth2 client credentials)</b></p>
          <div className="plan">{`curl -X POST ${origin}/api/agent/v1/auth/token \\
  -H 'content-type: application/json' \\
  -d '{"client_id":"${key.split('.')[0]}","client_secret":"${key.split('.').slice(1).join('.')}"}'`}</div>
          <p><b>2. JSON API</b></p>
          <div className="plan">{`curl ${origin}/api/agent/v1/inventory?low_stock=true \\
  -H 'authorization: Bearer <access_token or ${key.split('.')[0]}.…>'`}</div>
          <p><b>3. MCP client config</b></p>
          <div className="plan">{JSON.stringify({ mcpServers: { blackberrys: { type: 'http', url: `${origin}/api/mcp`, headers: { Authorization: `Bearer ${key}` } } } }, null, 2)}</div>
        </div>
      </div>
      <div className="card" style={{ marginTop: 16 }}>
        <table className="t"><thead><tr><th>Name</th><th>Client ID</th><th>Role</th><th>Status</th><th>Last used</th><th></th></tr></thead>
          <tbody>{items.map((a) => (
            <tr key={a.id}><td>{a.name}</td><td><code>{a.client_id}</code></td><td>{a.role}</td><td><span className={`pill ${a.active ? 'ok' : 'bad'}`}>{a.active ? 'active' : 'revoked'}</span></td><td className="muted small">{a.last_used_at ? new Date(a.last_used_at).toLocaleString('en-IN') : 'never'}</td>
              <td><button className={`btn sm ${a.active ? 'danger' : 'ghost'}`} onClick={() => toggle(a)}>{a.active ? 'Revoke' : 'Re-activate'}</button></td></tr>))}</tbody></table>
      </div>
    </>
  );
}
