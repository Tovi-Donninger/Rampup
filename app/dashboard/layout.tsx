import { createClient } from '@/lib/supabase/server';
import { getCurrentUser } from '@/lib/supabase/user';
import Logo from '@/components/logo';
import { roleLabel } from '@/lib/invites';
import { SideNav, MobileNav } from './nav';
import SignOut from './sign-out';

// The signed-in app shell: sidebar on desktop, a top bar with scrolling tabs on phones.
// Each page still checks sign-in itself; without a company yet, pages render without the shell.
export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient();
  const user = await getCurrentUser();
  if (!user) return <>{children}</>;

  const { data: mem } = await supabase
    .from('members')
    .select('role, companies(name)')
    .eq('user_id', user.id)
    .order('created_at', { ascending: true })
    .limit(1)
    .maybeSingle();
  if (!mem) return <div className="app-content solo">{children}</div>;

  const co = (Array.isArray(mem.companies) ? mem.companies[0] : mem.companies) as { name: string } | null;
  const company = co?.name ?? 'Your company';
  const role = mem.role as string;

  return (
    <div className="app">
      <aside className="sidebar">
        <Logo href="/dashboard" />
        <div className="company-chip">
          <div className="avatar">{company.slice(0, 1).toUpperCase()}</div>
          <div style={{ minWidth: 0 }}>
            <div className="name" title={company}>{company}</div>
            <div className="role">{roleLabel(role)}</div>
          </div>
        </div>
        <SideNav role={role} />
        <div className="sidebar-foot">
          <div className="who" title={user.email ?? ''}>{user.email}</div>
          <SignOut />
        </div>
      </aside>
      <header className="mobile-bar">
        <div className="top">
          <Logo href="/dashboard" size={24} />
          <SignOut compact />
        </div>
        <MobileNav role={role} />
      </header>
      <div className="app-content">{children}</div>
    </div>
  );
}
