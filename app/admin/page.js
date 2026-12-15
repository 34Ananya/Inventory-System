'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { api } from '@frontend/components/api';
import { Dashboard } from '@frontend/components/Charts';
import { useUser } from '@frontend/components/UserContext';

export default function Overview() {
  const user = useUser();
  const [days, setDays] = useState(30);
  const [d, setD] = useState(null);
  const [err, setErr] = useState('');
  useEffect(() => {
    setD(null);
    api(`/api/dashboard?days=${days}`).then((r) => setD(r.data)).catch((e) => setErr(e.message));
  }, [days]);
  return (
    <>
      <div className="head">
        <div><h1>Good to see you, {user.name.split(' ')[0]}</h1><p className="muted">Sales and inventory at a glance.</p></div>
        <span className="spacer" />
        <select value={days} onChange={(e) => setDays(Number(e.target.value))} aria-label="period">{[7, 30, 60, 90].map((n) => <option key={n} value={n}>Last {n} days</option>)}</select>
        <Link className="btn" href="/admin/prompt">✦ Ask for a dashboard</Link>
      </div>
      {err && <div className="alert err">{err}</div>}
      {!d ? <div className="card muted">Loading dashboard…</div> : <Dashboard d={d} />}
    </>
  );
}
