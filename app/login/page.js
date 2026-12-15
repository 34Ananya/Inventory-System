'use client';
import { useState } from 'react';
import { api } from '@frontend/components/api';

const DEMO = [
  ['Admin', 'admin@demo.com', 'Admin@123'],
  ['Inventory Manager', 'manager@demo.com', 'Manager@123'],
  ['Analyst (read-only)', 'analyst@demo.com', 'Analyst@123'],
];

export default function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(e, creds) {
    e?.preventDefault();
    setBusy(true);
    setErr('');
    try {
      await api('/api/auth/login', { method: 'POST', body: creds || { email, password } });
      window.location.href = '/admin';
    } catch (x) {
      setErr(x.message);
      setBusy(false);
    }
  }
  return (
    <div className="login">
      <div style={{ width: '100%', maxWidth: 860 }}>
        <div style={{ textAlign: 'center', marginBottom: 24 }}>
          <h1>Blackberrys Admin</h1>
          <p className="muted">Agentic inventory management. Admin access only, no public storefront.</p>
        </div>
        <div className="doors">
          <div className="card" style={{ padding: 26 }}>
            <h2>I'm a person</h2>
            <form onSubmit={submit} className="grid" style={{ gap: 12 }}>
              <label className="f">Email<input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="username" /></label>
              <label className="f">Password<input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required autoComplete="current-password" /></label>
              {err && <div className="alert err">{err}</div>}
              <button className="btn" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
            </form>
            <div className="demo" style={{ marginTop: 18 }}>
              <div className="muted small">Demo accounts (one tap):</div>
              {DEMO.map(([r, e, p]) => (
                <button key={e} className="btn ghost sm" disabled={busy} onClick={() => submit(null, { email: e, password: p })}>{r} · <span className="muted">{e}</span></button>
              ))}
            </div>
          </div>
          <div className="card" style={{ padding: 26 }}>
            <h2>I'm an AI agent</h2>
            <p className="muted small">Agents get a separate interface: plain semantic HTML with no CSS or JavaScript, a JSON API and an MCP server. Each one has its own login and role-based permissions.</p>
            <div className="grid" style={{ gap: 8 }}>
              <a className="btn ghost" href="/agent">Open the agent HTML site →</a>
              <a className="btn ghost" href="/api/agent/v1">Agent JSON API index →</a>
              <a className="btn ghost" href="/api/mcp">MCP server info →</a>
            </div>
            <div className="small muted" style={{ marginTop: 14 }}>
              Demo agent keys:<br />
              <code>agt_reader.sk_reader_demo_2026</code><br />
              <code>agt_inventory.sk_inventory_demo_2026</code><br />
              <code>agt_admin.sk_admin_demo_2026</code>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
