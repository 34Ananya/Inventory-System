'use client';
import { inr } from './api';

const stockPill = (v) => (v.stock === 0 ? <span className="pill bad">Out</span> : v.low_stock ? <span className="pill warn">Low</span> : <span className="pill ok">OK</span>);

export function ProductsTable({ rows, onOpen }) {
  return (
    <div className="tw"><table className="t"><thead><tr><th></th><th>Product</th><th>Category</th><th>Price</th><th>Stock</th><th>Sizes</th><th>Status</th></tr></thead>
      <tbody>{rows.map((p) => (
        <tr key={p.id} onClick={() => onOpen?.(p)} style={{ cursor: onOpen ? 'pointer' : 'default' }}>
          <td>{p.image_url ? <img className="thumb" src={p.image_url} alt="" loading="lazy" /> : <div className="thumb" />}</td>
          <td><b>{p.title}</b><div className="muted small">#{p.id} · {p.handle}</div></td>
          <td>{p.product_type}</td><td>{inr(p.price)}{p.max_price > p.price ? '+' : ''}</td>
          <td>{p.total_stock} {p.low_stock_variants > 0 && <span className="pill warn">{p.low_stock_variants} low</span>}</td>
          <td>{p.variant_count}</td><td><span className={`pill ${p.status === 'active' ? 'ok' : 'grey'}`}>{p.status}</span></td>
        </tr>))}
      </tbody></table></div>
  );
}

export function InventoryTable({ rows, onAdjust }) {
  return (
    <div className="tw"><table className="t"><thead><tr><th>SKU</th><th>Product</th><th>Size</th><th>Price</th><th>Stock</th><th>Reorder</th><th>Health</th><th>Location</th>{onAdjust && <th></th>}</tr></thead>
      <tbody>{rows.map((v) => (
        <tr key={v.sku}><td><code>{v.sku}</code></td><td>{v.title}</td><td>{v.size}</td><td>{inr(v.price)}</td><td><b>{v.stock}</b>{v.previous_stock !== undefined && <span className="muted small"> (was {v.previous_stock})</span>}</td><td>{v.reorder_level}</td><td>{stockPill(v)}</td><td>{v.location}</td>
          {onAdjust && <td className="row" style={{ gap: 4, flexWrap: 'nowrap' }}><button className="btn ghost sm" onClick={() => onAdjust(v, -1)}>−</button><button className="btn ghost sm" onClick={() => onAdjust(v, 1)}>+</button><button className="btn ghost sm" onClick={() => onAdjust(v, 10)}>+10</button></td>}
        </tr>))}
      </tbody></table></div>
  );
}

export function SalesTable({ rows }) {
  return (
    <div className="tw"><table className="t"><thead><tr><th>Date</th><th>SKU</th><th>Product</th><th>Qty</th><th>Total</th><th>Channel</th><th>City</th></tr></thead>
      <tbody>{rows.map((s) => (<tr key={s.id}><td>{new Date(s.sold_at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}</td><td><code>{s.sku}</code></td><td>{s.product_title}</td><td>{s.quantity}</td><td>{inr(s.total)}</td><td>{s.channel}</td><td>{s.city}</td></tr>))}</tbody></table></div>
  );
}

export function ProductCard({ p }) {
  return (
    <div className="card">
      <div className="row" style={{ alignItems: 'flex-start' }}>
        {p.image_url && <img src={p.image_url} alt="" style={{ width: 84, height: 104, objectFit: 'cover', borderRadius: 10 }} />}
        <div style={{ flex: 1 }}>
          <h3>{p.title}</h3>
          <div className="muted small">#{p.id} · {p.product_type} · {p.vendor} · <span className={`pill ${p.status === 'active' ? 'ok' : 'grey'}`}>{p.status}</span></div>
          <div className="small" style={{ marginTop: 6 }}>Total stock <b>{p.total_stock}</b> · 30-day sales <b>{p.sales_30d?.units_30d ?? 0}</b> units / <b>{inr(p.sales_30d?.revenue_30d)}</b></div>
        </div>
      </div>
      <div style={{ marginTop: 12 }}><InventoryTable rows={p.variants.map((v) => ({ ...v, title: p.title }))} /></div>
    </div>
  );
}
