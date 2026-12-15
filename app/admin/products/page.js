'use client';
import { useCallback, useEffect, useState } from 'react';
import { api, inr } from '@frontend/components/api';
import { ProductsTable } from '@frontend/components/Tables';
import { useCan } from '@frontend/components/UserContext';

function ProductModal({ id, onClose, onChanged }) {
  const can = useCan();
  const [p, setP] = useState(null);
  const [form, setForm] = useState({});
  const [msg, setMsg] = useState(null);
  const load = useCallback(() => api(`/api/products/${id}`).then((r) => { setP(r.data); setForm({ title: r.data.title, product_type: r.data.product_type, status: r.data.status, price: r.data.variants[0]?.price ?? 0 }); }), [id]);
  useEffect(() => { load().catch((e) => setMsg({ err: e.message })); }, [load]);
  const editable = can('products:write');
  async function save() {
    try {
      const changes = { title: form.title, product_type: form.product_type, status: form.status };
      if (Number(form.price) !== p.variants[0]?.price) changes.price = Number(form.price);
      await api(`/api/products/${id}`, { method: 'PATCH', body: changes });
      setMsg({ ok: 'Saved' });
      load();
      onChanged();
    } catch (e) { setMsg({ err: e.message }); }
  }
  async function remove() {
    if (!window.confirm(`Delete "${p.title}" and all its SKUs permanently?`)) return;
    try { await api(`/api/products/${id}`, { method: 'DELETE' }); onChanged(); onClose(); } catch (e) { setMsg({ err: e.message }); }
  }
  async function adjust(v, delta) {
    try { await api('/api/inventory', { method: 'PATCH', body: { sku: v.sku, delta } }); load(); onChanged(); } catch (e) { setMsg({ err: e.message }); }
  }
  return (
    <div className="modal" onClick={onClose}>
      <div className="card" onClick={(e) => e.stopPropagation()}>
        {!p ? <p className="muted">{msg?.err || 'Loading…'}</p> : (
          <div className="grid" style={{ gap: 12 }}>
            <div className="row" style={{ alignItems: 'flex-start' }}>
              {p.image_url && <img src={p.image_url} alt="" style={{ width: 72, height: 90, objectFit: 'cover', borderRadius: 10 }} />}
              <div style={{ flex: 1 }}><h2 style={{ marginBottom: 2 }}>{p.title}</h2><div className="muted small">#{p.id} · {p.handle} · 30d: {p.sales_30d.units_30d} units / {inr(p.sales_30d.revenue_30d)}</div></div>
              <button className="btn ghost sm" onClick={onClose}>Close</button>
            </div>
            <div className="grid g2">
              <label className="f">Title<input value={form.title || ''} disabled={!editable} onChange={(e) => setForm({ ...form, title: e.target.value })} /></label>
              <label className="f">Category<input value={form.product_type || ''} disabled={!editable} onChange={(e) => setForm({ ...form, product_type: e.target.value })} /></label>
              <label className="f">Price, all sizes (₹)<input type="number" min="0" value={form.price} disabled={!editable} onChange={(e) => setForm({ ...form, price: e.target.value })} /></label>
              <label className="f">Status<select value={form.status} disabled={!editable} onChange={(e) => setForm({ ...form, status: e.target.value })}>{['active', 'draft', 'archived'].map((s) => <option key={s}>{s}</option>)}</select></label>
            </div>
            {msg?.err && <div className="alert err">{msg.err}</div>}{msg?.ok && <div className="alert ok">{msg.ok}</div>}
            <div className="row">{editable && <button className="btn" onClick={save}>Save changes</button>}{can('products:delete') && <button className="btn danger" onClick={remove}>Delete</button>}{!editable && <span className="muted small">Read-only for your role.</span>}</div>
            <table className="t"><thead><tr><th>SKU</th><th>Size</th><th>Price</th><th>Stock</th>{can('inventory:write') && <th></th>}</tr></thead>
              <tbody>{p.variants.map((v) => (
                <tr key={v.sku}><td><code>{v.sku}</code></td><td>{v.size}</td><td>{inr(v.price)}</td><td><b>{v.stock}</b> {v.low_stock && <span className="pill warn">low</span>}</td>
                  {can('inventory:write') && <td className="row" style={{ gap: 4 }}><button className="btn ghost sm" onClick={() => adjust(v, -1)}>−</button><button className="btn ghost sm" onClick={() => adjust(v, 1)}>+</button><button className="btn ghost sm" onClick={() => adjust(v, 10)}>+10</button></td>}</tr>))}</tbody></table>
          </div>
        )}
      </div>
    </div>
  );
}

function NewProduct({ onClose, onCreated }) {
  const [f, setF] = useState({ title: '', product_type: 'Formal Shirts', price: '', sizes: '38,40,42,44', stock: 10 });
  const [err, setErr] = useState('');
  async function create(e) {
    e.preventDefault();
    try { const r = await api('/api/products', { method: 'POST', body: { ...f, price: Number(f.price), stock: Number(f.stock) } }); onCreated(r.data); } catch (x) { setErr(x.message); }
  }
  return (
    <div className="modal" onClick={onClose}>
      <form className="card grid" style={{ gap: 12 }} onClick={(e) => e.stopPropagation()} onSubmit={create}>
        <h2>New product</h2>
        <label className="f">Title<input required value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="Olive Linen Shirt - Coast" /></label>
        <div className="grid g2">
          <label className="f">Category<input value={f.product_type} onChange={(e) => setF({ ...f, product_type: e.target.value })} /></label>
          <label className="f">Price (₹)<input required type="number" min="0" value={f.price} onChange={(e) => setF({ ...f, price: e.target.value })} /></label>
          <label className="f">Sizes (comma separated)<input value={f.sizes} onChange={(e) => setF({ ...f, sizes: e.target.value })} /></label>
          <label className="f">Opening stock per size<input type="number" min="0" value={f.stock} onChange={(e) => setF({ ...f, stock: e.target.value })} /></label>
        </div>
        {err && <div className="alert err">{err}</div>}
        <div className="row"><button className="btn">Create</button><button type="button" className="btn ghost" onClick={onClose}>Cancel</button></div>
      </form>
    </div>
  );
}

export default function Products() {
  const can = useCan();
  const [filters, setFilters] = useState({ q: '', category: '', low_stock: false, sort: 'title' });
  const [data, setData] = useState(null);
  const [cats, setCats] = useState([]);
  const [open, setOpen] = useState(null);
  const [creating, setCreating] = useState(false);
  const load = useCallback(() => {
    const qs = new URLSearchParams({ limit: '200', sort: filters.sort, ...(filters.q && { q: filters.q }), ...(filters.category && { category: filters.category }), ...(filters.low_stock && { low_stock: 'true' }) });
    return api('/api/products?' + qs).then(setData);
  }, [filters]);
  useEffect(() => { const t = setTimeout(load, 200); return () => clearTimeout(t); }, [load]);
  useEffect(() => { api('/api/products?limit=500').then((r) => setCats([...new Set(r.items.map((p) => p.product_type))].sort())); }, []);
  return (
    <>
      <div className="head"><div><h1>Products</h1><p className="muted">{data ? `${data.total} products` : 'Loading…'}</p></div><span className="spacer" />{can('products:write') && <button className="btn" onClick={() => setCreating(true)}>+ New product</button>}</div>
      <div className="card" style={{ marginBottom: 16 }}>
        <div className="row">
          <input placeholder="Search title, SKU, tag…" value={filters.q} onChange={(e) => setFilters({ ...filters, q: e.target.value })} style={{ flex: 1, minWidth: 220 }} />
          <select value={filters.category} onChange={(e) => setFilters({ ...filters, category: e.target.value })}><option value="">All categories</option>{cats.map((c) => <option key={c}>{c}</option>)}</select>
          <select value={filters.sort} onChange={(e) => setFilters({ ...filters, sort: e.target.value })}><option value="title">A–Z</option><option value="price_asc">Price ↑</option><option value="price_desc">Price ↓</option><option value="stock_asc">Stock ↑</option><option value="newest">Recently updated</option></select>
          <label className="row small"><input type="checkbox" checked={filters.low_stock} onChange={(e) => setFilters({ ...filters, low_stock: e.target.checked })} /> Low stock only</label>
        </div>
      </div>
      <div className="card">{data && <ProductsTable rows={data.items} onOpen={(p) => setOpen(p.id)} />}</div>
      {open && <ProductModal id={open} onClose={() => setOpen(null)} onChanged={load} />}
      {creating && <NewProduct onClose={() => setCreating(false)} onCreated={(p) => { setCreating(false); load(); setOpen(p.id); }} />}
    </>
  );
}
