import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { humanFromToken, HUMAN_COOKIE } from '@backend/lib/auth.js';
import Sidebar from '@frontend/components/Sidebar';
import { UserProvider } from '@frontend/components/UserContext';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export default async function AdminLayout({ children }) {
  const user = await humanFromToken((await cookies()).get(HUMAN_COOKIE)?.value);
  if (!user) redirect('/login');
  return (
    <UserProvider user={user}>
      <div className="shell">
        <Sidebar />
        <main className="main">{children}</main>
      </div>
    </UserProvider>
  );
}
