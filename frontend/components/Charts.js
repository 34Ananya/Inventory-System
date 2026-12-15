'use client';
import { useState } from 'react';
import { inr, num } from './api';

const COLORS = ['var(--c1)', 'var(--c4)', 'var(--c3)', 'var(--c5)', 'var(--c6)', 'var(--c2)', 'var(--c8)', 'var(--c7)'];
const isMoney = (m) => ['revenue', 'stock_value', 'aov'].includes(m);
const fmtFor = (m) => (isMoney(m) ? inr : num);

export function BarChart({ labels, values, metric }) {
  const max = Math.max(1, ...values);
  const f = fmtFor(metric);
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      {labels.map((l, i) => (
        <div key={l + i} title={`${l}: ${f(values[i])}`}>
          <div className="row small" style={{ justifyContent: 'space-between' }}>
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: '70%' }}>{l}</span>
            <b>{f(values[i])}</b>
          </div>
          <div style={{ height: 8, background: '#f0f0f3', borderRadius: 99, marginTop: 3 }}>
            <div style={{ width: `${(values[i] / max) * 100}%`, height: '100%', borderRadius: 99, background: 'var(--c1)', transition: 'width .4s' }} />
          </div>
        </div>
      ))}
    </div>
  );
}

export function LineChart({ labels, values, metric }) {
  const W = 640, H = 200, P = 28;
  const max = Math.max(1, ...values);
  const f = fmtFor(metric);
  const x = (i) => P + (i * (W - 2 * P)) / Math.max(1, values.length - 1);
  const y = (v) => H - P - (v / max) * (H - 2 * P);
  const pts = values.map((v, i) => `${x(i)},${y(v)}`).join(' ');
  if (!values.length) return <p className="muted">No data</p>;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label="line chart">
      <defs><linearGradient id="lg" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#0071e3" stopOpacity=".25" /><stop offset="1" stopColor="#0071e3" stopOpacity="0" /></linearGradient></defs>
      {[0, 0.5, 1].map((t) => (
        <g key={t}><line x1={P} x2={W - P} y1={y(max * t)} y2={y(max * t)} stroke="#eee" /><text x={P - 4} y={y(max * t) + 4} fontSize="10" textAnchor="end" fill="#888">{isMoney(metric) ? (max * t >= 1000 ? Math.round((max * t) / 1000) + 'k' : Math.round(max * t)) : Math.round(max * t)}</text></g>
      ))}
      <polygon points={`${x(0)},${H - P} ${pts} ${x(values.length - 1)},${H - P}`} fill="url(#lg)" />
      <polyline points={pts} fill="none" stroke="#0071e3" strokeWidth="2.2" strokeLinejoin="round" />
      {values.map((v, i) => (
        <circle key={i} cx={x(i)} cy={y(v)} r="3" fill="#0071e3"><title>{`${labels[i]}: ${f(v)}`}</title></circle>
      ))}
      {[0, Math.floor((labels.length - 1) / 2), labels.length - 1].filter((v, i, a) => a.indexOf(v) === i).map((i) => (
        <text key={i} x={x(i)} y={H - 8} fontSize="10" textAnchor="middle" fill="#888">{labels[i]}</text>
      ))}
    </svg>
  );
}

export function PieChart({ labels, values, metric }) {
  const total = values.reduce((a, b) => a + b, 0) || 1;
  const f = fmtFor(metric);
  let acc = 0;
  const R = 70, r = 44, C = 90;
  const arc = (a0, a1) => {
    const p = (a, rad) => [C + rad * Math.sin(a), C - rad * Math.cos(a)];
    const large = a1 - a0 > Math.PI ? 1 : 0;
    const [x0, y0] = p(a0, R), [x1, y1] = p(a1, R), [x2, y2] = p(a1, r), [x3, y3] = p(a0, r);
    return `M${x0},${y0} A${R},${R} 0 ${large} 1 ${x1},${y1} L${x2},${y2} A${r},${r} 0 ${large} 0 ${x3},${y3} Z`;
  };
  return (
    <div className="row" style={{ alignItems: 'center' }}>
      <svg viewBox="0 0 180 180" width="160" role="img" aria-label="pie chart">
        {values.length === 1 ? <circle cx={C} cy={C} r={(R + r) / 2} fill="none" stroke={COLORS[0]} strokeWidth={R - r} /> : values.map((v, i) => {
          const a0 = (acc / total) * 2 * Math.PI;
          acc += v;
          const a1 = (acc / total) * 2 * Math.PI;
          return <path key={i} d={arc(a0, Math.max(a0 + 0.0001, a1 - 0.002))} fill={COLORS[i % COLORS.length]}><title>{`${labels[i]}: ${f(v)}`}</title></path>;
        })}
        <text x={C} y={C + 4} textAnchor="middle" fontSize="13" fontWeight="700">{isMoney(metric) && total >= 1e5 ? '₹' + (total / 1e5).toFixed(1) + 'L' : f(total)}</text>
      </svg>
      <div className="legend" style={{ flexDirection: 'column', flex: 1 }}>
        {labels.map((l, i) => (
          <span key={l + i}><i style={{ background: COLORS[i % COLORS.length] }} />{l} · <b>{f(values[i])}</b> ({Math.round((values[i] / total) * 100)}%)</span>
        ))}
      </div>
    </div>
  );
}

export function Widget({ w }) {
  const [mode, setMode] = useState(w.chart);
  const f = fmtFor(w.metric);
  return (
    <div className="card">
      <div className="row" style={{ alignItems: 'flex-start' }}>
        <div><h3 style={{ marginBottom: 2 }}>{w.title}</h3><div className="muted small">{w.subtitle} · total {f(w.total)}</div></div>
        <span className="spacer" />
        <select value={mode} onChange={(e) => setMode(e.target.value)} className="small" style={{ padding: '4px 8px' }} aria-label="chart type">
          {['line', 'bar', 'pie', 'table'].map((c) => <option key={c}>{c}</option>)}
        </select>
      </div>
      <div style={{ marginTop: 14 }}>
        {!w.values.length ? <p className="muted">No data for this query.</p> : mode === 'line' ? <LineChart {...w} /> : mode === 'pie' ? <PieChart {...w} /> : mode === 'table' ? (
          <div className="tw" style={{ maxHeight: 260 }}><table className="t"><thead><tr><th>{w.group_by}</th><th>{w.metric_label}</th></tr></thead><tbody>{w.labels.map((l, i) => <tr key={l + i}><td>{l}</td><td>{f(w.values[i])}</td></tr>)}</tbody></table></div>
        ) : <BarChart {...w} />}
      </div>
    </div>
  );
}

export function Kpis({ k }) {
  const items = [
    ['Revenue · 30d', inr(k.revenue_30d)], ['Orders · 30d', num(k.orders_30d)], ['Units sold · 30d', num(k.units_30d)], ['Avg order value', inr(k.aov_30d)],
    ['Products', num(k.products)], ['SKUs', num(k.skus)], ['Stock value', inr(k.stock_value)], ['Low / out of stock', `${k.low_stock_skus} / ${k.out_of_stock_skus}`],
  ];
  return <div className="grid g4">{items.map(([l, v]) => <div key={l} className="card kpi"><div className="l">{l}</div><div className="v">{v}</div></div>)}</div>;
}

export function Dashboard({ d }) {
  return (
    <div className="grid" style={{ gap: 16 }}>
      {d.kpis && <Kpis k={d.kpis} />}
      <div className={`grid ${d.widgets.length > 1 ? "g2" : ""}`}>{d.widgets.map((w, i) => <Widget key={i + w.title} w={w} />)}</div>
    </div>
  );
}
