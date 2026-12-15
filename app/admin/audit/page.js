'use client';
import { useEffect, useState } from 'react';
import { api } from '@frontend/components/api';

export default function Audit() {
  const [type, setType] = useState('');
  const [items, setItems] = useState([]);
  useEffect(() => { api('/api/audit' + (type ? `?actor_type=${type}` : '')).then((r) => setItems(r.items)); }, [type]);
  return (
    <>
      <div className="head"><div><h1>Audit log</h1><p className="muted">Every action by people and AI agents, including the ones that were blocked.</p></div><span className="spacer" />
        <select value={type} onChange={(e) => setType(e.target.value)}><option value="">Everyone</option><option value="human">Humans</option><option value="agent">Agents</option><option value="system">System</option></select></div>
      <div className="card"><div className="tw" style={{ maxHeight: 700 }}><table className="t"><thead><tr><th>When</th><th>Who</th><th>Action</th><th>Channel</th><th>Result</th><th>Details</th></tr></thead>
        <tbody>{items.map((a) => (
          <tr key={a.id}><td className="small">{new Date(a.created_at).toLocaleString('en-IN')}</td><td><span className={`pill ${a.actor_type === 'agent' ? '' : 'grey'}`}>{a.actor_type}</span> {a.actor}</td><td><code>{a.action}</code></td><td>{a.channel}</td>
            <td>{a.allowed ? <span className="pill ok">allowed</span> : <span className="pill bad">blocked</span>}</td><td className="small muted" style={{ maxWidth: 360, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={JSON.stringify(a.details)}>{JSON.stringify(a.details)}</td></tr>))}</tbody></table></div></div>
    </>
  );
}
