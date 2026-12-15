'use client';
import { useState } from 'react';
import { api } from '@frontend/components/api';
import { useCan } from '@frontend/components/UserContext';

const EXPORTS = [
  ['Inventory (all SKUs)', 'dataset=inventory'],
  ['Low-stock inventory', 'dataset=inventory&low_stock=1'],
  ['Products', 'dataset=products'],
  ['Sales · 90 days', 'dataset=sales&days=90'],
];

export default function Excel() {
  const can = useCan();
  const [file, setFile] = useState(null);
  const [dataset, setDataset] = useState('auto');
  const [over, setOver] = useState(false);
  const [res, setRes] = useState(null);
  const [busy, setBusy] = useState(false);
  async function upload() {
    setBusy(true);
    setRes(null);
    const fd = new FormData();
    fd.append('file', file);
    if (dataset !== 'auto') fd.append('dataset', dataset);
    try { setRes({ ok: (await api('/api/excel/import', { method: 'POST', body: fd })).data }); } catch (e) { setRes({ err: e.message }); }
    setBusy(false);
  }
  return (
    <>
      <div className="head"><div><h1>Excel import & export</h1><p className="muted">Upload .xlsx or .csv files to update stock or load sales, and download any dataset.</p></div></div>
      <div className="grid g2">
        <div className="card">
          <h2>Upload</h2>
          {!can('inventory:import') ? <div className="alert">Your role can download but not upload.</div> : (
            <div className="grid" style={{ gap: 12 }}>
              <label className={`drop ${over ? 'on' : ''}`} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); setFile(e.dataTransfer.files[0]); }}>
                <input type="file" accept=".xlsx,.xls,.csv" hidden onChange={(e) => setFile(e.target.files[0])} />
                <div style={{ fontSize: 28 }}>⇪</div>
                <b>{file ? file.name : 'Drop a file here or click to choose'}</b>
                <div className="muted small">Inventory columns: sku, title, product_type, size, price, stock, reorder_level, location. Sales columns: sku, quantity, unit_price, sold_at, channel, city</div>
              </label>
              <div className="row"><select value={dataset} onChange={(e) => setDataset(e.target.value)}><option value="auto">Detect type automatically</option><option value="inventory">Inventory</option><option value="sales">Sales</option></select>
                <button className="btn" disabled={!file || busy} onClick={upload}>{busy ? 'Importing…' : 'Import'}</button></div>
              {res?.err && <div className="alert err">{res.err}</div>}
              {res?.ok && <div className="alert ok">Imported {res.ok.rows} {res.ok.dataset} rows: {res.ok.created_products} new products, {res.ok.created_variants} new SKUs, {res.ok.updated_variants} SKUs updated, {res.ok.sales_imported} sales.{res.ok.errors.length > 0 && ` ${res.ok.errors.length} row errors: ` + res.ok.errors.slice(0, 5).map((e) => `row ${e.row}: ${e.error}`).join('; ')}</div>}
              <div className="small muted">Sample files: <a href="/samples/inventory-update.xlsx">inventory-update.xlsx</a> · <a href="/samples/inventory-update.csv">inventory-update.csv</a> · <a href="/samples/new-products.csv">new-products.csv</a> · <a href="/samples/sales-import.csv">sales-import.csv</a></div>
            </div>
          )}
        </div>
        <div className="card">
          <h2>Download</h2>
          {!can('data:export') ? <div className="alert">Your role cannot export.</div> : (
            <table className="t"><tbody>{EXPORTS.map(([l, q]) => (
              <tr key={q}><td>{l}</td><td style={{ textAlign: 'right' }}><a className="btn sm" href={`/api/excel/export?${q}&format=xlsx`}>Excel</a> <a className="btn ghost sm" href={`/api/excel/export?${q}&format=csv`}>CSV</a></td></tr>
            ))}</tbody></table>
          )}
          <p className="muted small" style={{ marginTop: 12 }}>Tip: you can also type a prompt like <i>“download low stock trousers as excel”</i> on the Ask page.</p>
        </div>
      </div>
    </>
  );
}
