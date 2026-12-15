'use client';
import { useCallback, useEffect, useState } from 'react';
import { api } from '@frontend/components/api';
import { InventoryTable, SalesTable } from '@frontend/components/Tables';
import { useCan } from '@frontend/components/UserContext';

export default function Inventory() {
  const can = useCan();
  const [f, setF] = useState({ q: '', low_stock: false });
  const [inv, setInv] = useState(null);
  const [sales, setSales] = useState(null);
  const [err, setErr] = useState('');
  const load = useCallback(() => {
    const qs = new URLSearchParams({ limit: '500', ...(f.q && { q: f.q }), ...(f.low_stock && { low_stock: 'true' }) });
    return api('/api/inventory?' + qs).then(setInv).catch((e) => setErr(e.message));
  }, [f]);
  useEffect(() => { const t = setTimeout(load, 200); return () => clearTimeout(t); }, [load]);
  useEffect(() => { api('/api/sales?days=7&limit=50').then(setSales).catch(() => {}); }, []);
  async function adjust(v, delta) {
    setErr('');
    try { await api('/api/inventory', { method: 'PATCH', body: { sku: v.sku, delta } }); load(); } catch (e) { setErr(e.message); }
  }
  return (
    <>
      <div className="head"><div><h1>Inventory</h1><p className="muted">{inv ? `${inv.total} SKUs` : 'Loading…'}{!can('inventory:write') && ' · read-only for your role'}</p></div></div>
      <div className="card" style={{ marginBottom: 16 }}>
        <div className="row"><input placeholder="Search SKU or product…" value={f.q} onChange={(e) => setF({ ...f, q: e.target.value })} style={{ flex: 1 }} />
          <label className="row small"><input type="checkbox" checked={f.low_stock} onChange={(e) => setF({ ...f, low_stock: e.target.checked })} /> At or below reorder level</label></div>
      </div>
      {err && <div className="alert err" style={{ marginBottom: 12 }}>{err}</div>}
      <div className="card">{inv && <InventoryTable rows={inv.items} onAdjust={can('inventory:write') ? adjust : null} />}</div>
      {sales && <div className="card" style={{ marginTop: 16 }}><h2>Recent sales · 7 days <span className="muted small">{sales.summary.orders} orders</span></h2><SalesTable rows={sales.items} /></div>}
    </>
  );
}
