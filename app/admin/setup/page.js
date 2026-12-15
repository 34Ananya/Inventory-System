'use client';
import { useState } from 'react';
import { api } from '@frontend/components/api';

export default function Setup() {
  const [f, setF] = useState({ url: 'https://www.blackberrys.com', max: 60, replace: false });
  const [res, setRes] = useState(null);
  const [busy, setBusy] = useState(false);
  async function run(e) {
    e.preventDefault();
    setBusy(true);
    setRes(null);
    try { setRes({ ok: (await api('/api/setup/brand', { method: 'POST', body: f })).data }); } catch (x) { setRes({ err: x.message }); }
    setBusy(false);
  }
  return (
    <>
      <div className="head"><div><h1>Brand setup</h1><p className="muted">Enter a Shopify-based D2C brand URL. The app imports its live catalog, creates sample stock and sales, and the agent HTML, JSON and MCP views update straight away.</p></div></div>
      <div className="grid g2">
        <form className="card grid" style={{ gap: 12 }} onSubmit={run}>
          <label className="f">Brand URL<input value={f.url} onChange={(e) => setF({ ...f, url: e.target.value })} required /></label>
          <label className="f">Max products<input type="number" min="1" max="250" value={f.max} onChange={(e) => setF({ ...f, max: Number(e.target.value) })} /></label>
          <label className="row small"><input type="checkbox" checked={f.replace} onChange={(e) => setF({ ...f, replace: e.target.checked })} /> Replace the current catalog and sales (otherwise merge)</label>
          <button className="btn" disabled={busy}>{busy ? 'Importing…' : 'Run setup'}</button>
          {res?.err && <div className="alert err">{res.err}</div>}
          {res?.ok && <div className="alert ok">Imported {res.ok.products} products / {res.ok.variants} SKUs from {res.ok.source}, plus {res.ok.sales_generated} sample sales.<br />Agent views: <a href="/agent">/agent</a> · <a href="/api/agent/v1">/api/agent/v1</a> · <code>/api/mcp</code></div>}
        </form>
        <div className="card small">
          <h2>What this does</h2>
          <ol>
            <li>Reads <code>{'{brand}'}/products.json</code>, the public Shopify catalog feed.</li>
            <li>Normalises each product and variant: title, category, size, SKU, price and image.</li>
            <li>Upserts everything into Postgres, with sample stock levels and sales history.</li>
            <li>The agent-facing version comes from the same database: the <a href="/agent">HTML agent site</a>, the <a href="/api/agent/v1">JSON API</a> and the MCP tools.</li>
            <li>Optional: <code>npm run setup:brand -- {'<url>'} --shopify</code> also pushes the catalog to your own Shopify dev store (see docs/setup-prompt.md).</li>
          </ol>
          <p className="muted">Works for Shopify storefronts such as blackberrys.com, gymshark.com and allbirds.com.</p>
        </div>
      </div>
    </>
  );
}
