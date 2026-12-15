'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useUser } from './UserContext';

const ITEMS = [
  { href: '/admin', label: 'Overview', icon: '◎' },
  { href: '/admin/prompt', label: 'Ask (Prompt)', icon: '✦' },
  { href: '/admin/products', label: 'Products', icon: '▤' },
  { href: '/admin/inventory', label: 'Inventory', icon: '▦' },
  { href: '/admin/excel', label: 'Excel Import / Export', icon: '⇅' },
  { href: '/admin/agents', label: 'AI Agents & Keys', icon: '⌘', perm: 'agents:manage' },
  { href: '/admin/audit', label: 'Audit Log', icon: '☰', perm: 'audit:read' },
  { href: '/admin/setup', label: 'Brand Setup', icon: '⚙', perm: 'setup:run' },
];
const ROLE = { admin: 'Admin', inventory_manager: 'Inventory Manager', analyst: 'Analyst (read-only)' };

export default function Sidebar() {
  const path = usePathname();
  const user = useUser();
  return (
    <aside className="side">
      <div className="brand">Blackberrys Admin<small>Agentic Inventory System</small></div>
      <nav className="nav">
        {ITEMS.filter((i) => !i.perm || user.permissions.includes(i.perm)).map((i) => (
          <Link key={i.href} href={i.href} className={(i.href === '/admin' ? path === i.href : path.startsWith(i.href)) ? 'on' : ''}>
            <span aria-hidden>{i.icon}</span>{i.label}
          </Link>
        ))}
        <a href="/agent" target="_blank" rel="noreferrer"><span aria-hidden>↗</span>Agent view (HTML)</a>
      </nav>
      <div className="who">
        <b>{user.name}</b>
        <span className="muted">{user.email}</span><br />
        <span className="pill" style={{ marginTop: 6 }}>{ROLE[user.role] || user.role}</span>
        <form action="/api/auth/logout" method="post" style={{ marginTop: 10 }}><button className="btn ghost sm" type="submit">Sign out</button></form>
      </div>
    </aside>
  );
}
