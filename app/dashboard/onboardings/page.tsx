import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { getCurrentUser } from '@/lib/supabase/user';
import { fmtDay, initials, onboardingBadge, pct } from '@/lib/format';
import { IconPeople, IconPlus } from '@/components/icons';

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
  const user = await getCurrentUser();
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
      <div className="page-head">
        <div>
          <h1>Onboardings</h1>
          <p>Everyone going through onboarding, newest first.</p>
        </div>
        {canStart && (
          <Link href="/dashboard/onboardings/new" className="btn"><IconPlus size={16} /> Start an onboarding</Link>
        )}
      </div>
      {error && <p className="error" role="alert">Could not load onboardings. Refresh to try again.</p>}
      {rows.length === 0 && !error && (
        <div className="list">
          <div className="empty">
            <div className="icon-wrap"><IconPeople size={22} /></div>
            <h3>No onboardings yet</h3>
            <p>{canStart ? 'Start one from a template: the tasks and due dates are filled in for you.' : 'When a manager starts an onboarding, it shows up here.'}</p>
            {canStart && <Link href="/dashboard/onboardings/new" className="btn"><IconPlus size={16} /> Start an onboarding</Link>}
          </div>
        </div>
      )}
      {rows.length > 0 && (
        <div className="list">
          {rows.map((r) => {
            const tasks = r.onboarding_tasks ?? [];
            const done = tasks.filter((t) => t.status === 'done').length;
            const tpl = Array.isArray(r.templates) ? r.templates[0] : r.templates;
            const p = pct(done, tasks.length);
            const b = onboardingBadge(r.status);
            return (
              <Link key={r.id} href={`/dashboard/onboardings/${r.id}`} className="list-row">
                <div className="avatar">{initials(r.person_name)}</div>
                <div className="main">
                  <div className="title">
                    {r.person_name} <span className={`badge ${b.cls}`}>{b.label}</span>
                  </div>
                  <div className="meta">
                    {r.role_title ? `${r.role_title} · ` : ''}
                    {tpl?.name ?? 'Template removed'} · starts {fmtDay(r.start_date)}
                  </div>
                </div>
                <div className="side">
                  <div className="meta" style={{ marginBottom: 6 }}>{done} of {tasks.length} tasks · {p}%</div>
                  <div className="progress sm"><span style={{ width: `${p}%` }} /></div>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </main>
  );
}
