'use client';
import { useEffect, useRef, useState } from 'react';
import { api } from '@frontend/components/api';
import { Dashboard } from '@frontend/components/Charts';
import { ProductsTable, InventoryTable, SalesTable, ProductCard } from '@frontend/components/Tables';
import { useUser } from '@frontend/components/UserContext';

const STARTERS = [
  'Build a sales dashboard for the last 60 days',
  'Revenue by category as a pie chart',
  'Show low stock items',
  'Show formal shirts under ₹3300',
  'Add 15 units to Black Solid Trouser - Quaf size 32',
  'Set the price of Navy Three Piece Textured Suit - Liston to 16999',
  'Download low stock inventory as Excel',
  'Upload this inventory file',
];

function Result({ r, onConfirm, onSend }) {
  if (r.error) return <div className="alert err">{r.error}</div>;
  return (
    <div className="grid" style={{ gap: 10 }}>
      <div className="row"><b>{r.message}</b><span className="spacer" /><span className={`pill ${r.plan?.source?.startsWith('llm') ? '' : 'grey'}`} title="How the prompt was understood">{r.plan?.source?.startsWith('llm') ? 'AI · ' + r.plan.source.slice(4) : r.plan?.source === 'confirmed' ? 'confirmed' : 'rule parser'}</span></div>
      {r.kind === 'table' && r.table === 'products' && <div className="card"><ProductsTable rows={r.data} /></div>}
      {r.kind === 'table' && (r.table === 'inventory' || r.table === 'stock_update') && <div className="card"><InventoryTable rows={r.data} /></div>}
      {r.kind === 'table' && r.table === 'sales' && <div className="card"><SalesTable rows={r.data} /></div>}
      {r.kind === 'product' && <ProductCard p={r.data} />}
      {r.kind === 'dashboard' && <Dashboard d={r.data} />}
      {r.kind === 'download' && <div><a className="btn" href={r.data.url}>⬇ Download {r.data.filename}</a></div>}
      {r.kind === 'import' && <div className="card small"><pre className="plan">{JSON.stringify(r.data, null, 2)}</pre></div>}
      {r.kind === 'help' && <div className="chips">{r.data.map((h) => <button key={h} className="chip" onClick={() => onSend(h)}>{h}</button>)}</div>}
      {r.kind === 'confirm' && !r.done && (
        <div className="row"><button className="btn danger" onClick={() => onConfirm(r)}>Yes, delete permanently</button><button className="btn ghost" onClick={() => onConfirm(r, true)}>Cancel</button></div>
      )}
      {r.plan && <details><summary className="muted small">Interpreted action</summary><div className="plan">{JSON.stringify({ intent: r.plan.intent, params: r.plan.params }, null, 2)}</div></details>}
    </div>
  );
}

export default function PromptPage() {
  const user = useUser();
  const [items, setItems] = useState([]);
  const [text, setText] = useState('');
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const fileRef = useRef();
  const endRef = useRef();
  useEffect(() => { endRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [items]);

  async function send(prompt, extra = {}) {
    const p = (prompt ?? text).trim() || (file && !extra.confirm_token ? `Upload this file (${file.name})` : '');
    if (!p && !extra.confirm_token) return;
    setBusy(true);
    const attached = extra.confirm_token ? null : file;
    if (!extra.confirm_token) setItems((x) => [...x, { me: true, text: p, file: attached?.name }]);
    setText('');
    setFile(null);
    if (fileRef.current) fileRef.current.value = '';
    try {
      let r;
      if (attached) {
        const fd = new FormData();
        fd.append('prompt', p);
        fd.append('file', attached);
        r = await api('/api/prompt', { method: 'POST', body: fd });
      } else {
        r = await api('/api/prompt', { method: 'POST', body: extra.confirm_token ? { confirm_token: extra.confirm_token } : { prompt: p } });
      }
      setItems((x) => [...x, { bot: true, r }]);
    } catch (e) {
      setItems((x) => [...x, { bot: true, r: { error: e.message } }]);
    }
    setBusy(false);
  }
  function confirm(r, cancel) {
    r.done = true;
    setItems((x) => [...x]);
    if (cancel) return setItems((x) => [...x, { bot: true, r: { kind: 'text', message: 'Cancelled. Nothing was deleted.' } }]);
    send('', { confirm_token: r.confirm_token });
  }

  return (
    <>
      <div className="head"><div><h1>Ask</h1><p className="muted">Type what you want: read, add, update or delete products and stock, upload or download Excel files, or build dashboards. Everything runs with your {user.role.replace('_', ' ')} permissions.</p></div></div>
      <div className="chat">
        {!items.length && (
          <div className="card"><h3>Try one of these</h3><div className="chips">{STARTERS.map((s) => <button key={s} className="chip" onClick={() => (s.startsWith('Upload') ? (setText(s), fileRef.current?.click()) : send(s))}>{s}</button>)}</div></div>
        )}
        {items.map((m, i) => m.me ? (
          <div key={i} className="bubble me">{m.text}{m.file && <div className="small" style={{ opacity: 0.85 }}>📎 {m.file}</div>}</div>
        ) : (
          <div key={i} className="bubble bot card"><Result r={m.r} onConfirm={confirm} onSend={send} /></div>
        ))}
        {busy && <div className="muted small">Working…</div>}
        <div ref={endRef} />
      </div>
      <form className="composer" onSubmit={(e) => { e.preventDefault(); send(); }}>
        <div className="box">
          <button type="button" className="btn ghost sm" title="Attach .xlsx or .csv" onClick={() => fileRef.current?.click()}>📎</button>
          <input ref={fileRef} type="file" accept=".xlsx,.xls,.csv" hidden onChange={(e) => setFile(e.target.files?.[0] || null)} />
          <input type="text" value={text} onChange={(e) => setText(e.target.value)} placeholder={file ? `Attached ${file.name}. Say "upload this inventory file"` : 'e.g. Show low stock trousers'} aria-label="Prompt" autoFocus />
          <button className="btn" disabled={busy || (!text.trim() && !file)}>Send</button>
        </div>
        {file && <div className="small muted" style={{ marginTop: 6 }}>📎 {file.name} <button type="button" className="chip" onClick={() => { setFile(null); fileRef.current.value = ''; }}>remove</button></div>}
      </form>
    </>
  );
}
