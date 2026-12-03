import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

type TaskLite = { status: string };
type Row = {
  id: string;
  person_name: string;
  role_title: string | null;
  start_date: string;
  status: string;
  templates: { name: string } | { name: string }[] | null;
  onboarding_tasks: TaskLite[] | null;
};

export default async function OnboardingsPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const { data: mem } = await supabase.from('members').select('role').eq('user_id', user.id).limit(1).maybeSingle();
  const canStart = mem?.role === 'admin' || mem?.role === 'manager';

  const { data, error } = await supabase
    .from('onboardings')
    .select('id, person_name, role_title, start_date, status, templates(name), onboarding_tasks(status)')
    .order('created_at', { ascending: false });
  const rows = (data ?? []) as unknown as Row[];

  return (
    <main className="wide">
      <Link href="/dashboard" className="back">&larr; Dashboard</Link>
      <h1>Onboardings</h1>
      <p className="sub">Everyone currently going through onboarding.</p>
      {canStart && (
        <p>
          <Link href="/dashboard/onboardings/new" className="btn" style={{ color: '#fff', textDecoration: 'none', background: 'var(--accent)', borderRadius: 8 }}>
            + Start an onboarding
          </Link>
        </p>
      )}
      {error && <p className="error">Could not load onboardings. Refresh to try again.</p>}
      {rows.length === 0 && !error && (
        <div className="card">
          <p>No onboardings yet.{canStart ? ' Start one from a template.' : ''}</p>
        </div>
      )}
      {rows.length > 0 && (
        <div className="card">
          {rows.map((r) => {
            const tasks = r.onboarding_tasks ?? [];
            const done = tasks.filter((t) => t.status === 'done').length;
            const tpl = Array.isArray(r.templates) ? r.templates[0] : r.templates;
            const pct = tasks.length ? Math.round((done / tasks.length) * 100) : 0;
            return (
              <Link key={r.id} href={`/dashboard/onboardings/${r.id}`} className="tpl">
                <strong>{r.person_name}</strong>{' '}
                <small>
                  {r.role_title ? `${r.role_title} - ` : ''}
                  {tpl?.name ?? 'Template removed'} - starts {r.start_date} - {r.status}
                </small>
                <small>{done} of {tasks.length} tasks done ({pct}%)</small>
              </Link>
            );
          })}
        </div>
      )}
    </main>
  );
}
