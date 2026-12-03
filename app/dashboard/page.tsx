import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { getCurrentUser } from '@/lib/supabase/user';
import { todayIn } from '@/lib/dates';
import { isMyTask, type MyTask } from '@/lib/my-tasks';
import { fmtDay, initials, pct } from '@/lib/format';
import { IconArrowRight, IconPeople, IconPlus, IconTemplate } from '@/components/icons';
import Logo from '@/components/logo';
import CreateCompany from './create-company';
import SignOut from './sign-out';

export const dynamic = 'force-dynamic';

type OnbRow = {
  id: string;
  person_name: string;
  role_title: string | null;
  start_date: string;
  onboarding_tasks: { status: string }[] | null;
};

export default async function Dashboard() {
  const supabase = await createClient();
  const user = await getCurrentUser();
  if (!user) redirect('/login');

  const { data: mem, error } = await supabase
    .from('members')
    .select('id, company_id, role, full_name, companies(name, timezone)')
    .eq('user_id', user.id)
    .order('created_at', { ascending: true })
    .limit(1)
    .maybeSingle();

  if (!mem) {
    return (
      <main className="auth">
        <div className="logo-wrap"><Logo /></div>
        <h1>Welcome to Rampup</h1>
        <p className="sub">
          {error ? 'Could not load your account. Refresh to try again.' : "Let's set up your company. It takes ten seconds."}
        </p>
        {!error && <CreateCompany />}
        <div style={{ textAlign: 'center', marginTop: 16 }}>
          <span className="muted" style={{ fontSize: '.85rem' }}>Signed in as {user.email}</span>
          <div><SignOut /></div>
        </div>
      </main>
    );
  }

  const co = (Array.isArray(mem.companies) ? mem.companies[0] : mem.companies) as { name: string; timezone: string | null } | null;
  const today = todayIn(co?.timezone);
  const canManage = mem.role === 'admin' || mem.role === 'manager';

  const [onbRes, taskRes] = await Promise.all([
    supabase
      .from('onboardings')
      .select('id, person_name, role_title, start_date, onboarding_tasks(status)')
      .eq('company_id', mem.company_id)
      .eq('status', 'active')
      .order('start_date', { ascending: true }),
    supabase
      .from('onboarding_tasks')
      .select('id, title, task_type, owner_type, owner_member_id, due_date, status, onboardings!inner(id, person_name, status, manager_member_id)')
      .eq('company_id', mem.company_id)
      .neq('status', 'done')
      .eq('onboardings.status', 'active')
      .order('due_date', { ascending: true, nullsFirst: false }),
  ]);

  const active = (onbRes.data ?? []) as unknown as OnbRow[];
  const mine = ((taskRes.data ?? []) as unknown as MyTask[]).filter((t) => isMyTask(t, mem.id));
  const overdue = mine.filter((t) => t.due_date !== null && t.due_date < today);
  const dueToday = mine.filter((t) => t.due_date === today);
  const firstName = (mem.full_name || '').split(' ')[0];
  const hour = Number(new Intl.DateTimeFormat('en-US', { hour: 'numeric', hourCycle: 'h23', timeZone: co?.timezone || 'UTC' }).format(new Date()));
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';

  return (
    <main className="wide">
      <div className="page-head">
        <div>
          <h1>{greeting}{firstName ? `, ${firstName}` : ''}</h1>
          <p>Here&apos;s what&apos;s happening at {co?.name ?? 'your company'} today.</p>
        </div>
        {canManage && (
          <Link href="/dashboard/onboardings/new" className="btn"><IconPlus size={16} /> Start an onboarding</Link>
        )}
      </div>

      {(onbRes.error || taskRes.error) && <p className="error" role="alert">Some information could not be loaded. Refresh to try again.</p>}

      <div className="stats">
        <div className="stat">
          <div className="label">Active onboardings</div>
          <div className="value">{active.length}</div>
          <div className="hint">people starting now</div>
        </div>
        <div className="stat">
          <div className="label">My open tasks</div>
          <div className="value">{mine.length}</div>
          <div className="hint">{dueToday.length} due today</div>
        </div>
        <div className="stat">
          <div className="label">My overdue tasks</div>
          <div className={`value${overdue.length ? ' danger' : ''}`}>{overdue.length}</div>
          <div className="hint">{overdue.length ? 'need attention' : 'all on track'}</div>
        </div>
      </div>

      <div className="section-title">
        <h2>Needs your attention</h2>
        <Link href="/dashboard/tasks" style={{ fontSize: '.875rem' }}>All my tasks &rarr;</Link>
      </div>
      {mine.length === 0 ? (
        <div className="list"><div className="empty" style={{ padding: 28 }}><p style={{ margin: 0 }}>You&apos;re all caught up. Nothing is waiting on you.</p></div></div>
      ) : (
        <div className="list">
          {mine.slice(0, 5).map((t) => {
            const onb = Array.isArray(t.onboardings) ? t.onboardings[0] : t.onboardings;
            const late = t.due_date !== null && t.due_date < today;
            return (
              <Link key={t.id} href={`/dashboard/onboardings/${onb.id}`} className="list-row">
                <div className="main">
                  <div className="title">{t.title}</div>
                  <div className="meta">For {onb.person_name}</div>
                </div>
                {t.due_date && (
                  <span className={`badge ${late ? 'red' : t.due_date === today ? 'amber' : ''}`}>
                    {late ? 'Overdue · ' : t.due_date === today ? 'Today · ' : 'Due '}
                    {fmtDay(t.due_date, today)}
                  </span>
                )}
              </Link>
            );
          })}
        </div>
      )}

      <div className="section-title">
        <h2>People onboarding now</h2>
        <Link href="/dashboard/onboardings" style={{ fontSize: '.875rem' }}>All onboardings &rarr;</Link>
      </div>
      {active.length === 0 ? (
        <div className="list">
          <div className="empty">
            <div className="icon-wrap"><IconPeople size={22} /></div>
            <h3>No one is onboarding right now</h3>
            <p>Start an onboarding for a new employee, contractor, client or vendor. Their tasks and dates are filled in from a template.</p>
            <div className="cta-row">
              {canManage && <Link href="/dashboard/onboardings/new" className="btn"><IconPlus size={16} /> Start an onboarding</Link>}
              <Link href="/dashboard/templates" className="btn secondary"><IconTemplate size={16} /> See templates</Link>
            </div>
          </div>
        </div>
      ) : (
        <div className="list">
          {active.slice(0, 6).map((o) => {
            const tasks = o.onboarding_tasks ?? [];
            const done = tasks.filter((t) => t.status === 'done').length;
            const p = pct(done, tasks.length);
            return (
              <Link key={o.id} href={`/dashboard/onboardings/${o.id}`} className="list-row">
                <div className="avatar">{initials(o.person_name)}</div>
                <div className="main">
                  <div className="title">{o.person_name}</div>
                  <div className="meta">
                    {o.role_title ? `${o.role_title} · ` : ''}
                    {o.start_date > today ? 'Starts' : 'Started'} {fmtDay(o.start_date, today)}
                  </div>
                </div>
                <div className="side">
                  <div className="meta" style={{ marginBottom: 6 }}>{done} of {tasks.length} tasks · {p}%</div>
                  <div className="progress sm"><span style={{ width: `${p}%` }} /></div>
                </div>
                <IconArrowRight size={16} className="muted" />
              </Link>
            );
          })}
        </div>
      )}
    </main>
  );
}
