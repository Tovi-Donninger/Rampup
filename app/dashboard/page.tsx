import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import CreateCompany from './create-company';
import SignOut from './sign-out';

export const dynamic = 'force-dynamic';

type Row = { id: string; role: string; companies: { id: string; name: string } | { id: string; name: string }[] | null };

export default async function Dashboard() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const { data, error } = await supabase.from('members').select('id, role, companies(id, name)');
  const rows = (data ?? []) as unknown as Row[];

  return (
    <main>
      <h1>Dashboard</h1>
      <div className="row" style={{ justifyContent: 'space-between', marginBottom: 24 }}>
        <p className="sub" style={{ margin: 0 }}>Signed in as {user.email}</p>
        <SignOut />
      </div>
      {error && <p className="error">Could not load your companies. Refresh to try again.</p>}
      {rows.length === 0 && !error ? (
        <>
          <p>Create your company to get started.</p>
          <CreateCompany />
        </>
      ) : (
        <div className="card">
          <strong>Your companies</strong>
          <ul>
            {rows.map((r) => {
              const c = Array.isArray(r.companies) ? r.companies[0] : r.companies;
              return <li key={r.id}>{c?.name ?? 'Company'} ({r.role})</li>;
            })}
          </ul>
          <p><Link href="/dashboard/tasks">My tasks &rarr;</Link></p>
          <p><Link href="/dashboard/reports">Reports &rarr;</Link></p>
          <p><Link href="/dashboard/onboardings">Onboardings &rarr;</Link></p>
          <p><Link href="/dashboard/templates">Onboarding templates &rarr;</Link></p>
          <p><Link href="/dashboard/team">Team &rarr;</Link></p>
          {rows.some((r) => r.role === 'admin') && <p><Link href="/dashboard/settings/email">Email settings &rarr;</Link></p>}
          <p><Link href="/dashboard/billing">Plan and billing &rarr;</Link></p>
        </div>
      )}
    </main>
  );
}
